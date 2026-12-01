/* Orthographic, depth-sorted tensor renderer. Picking uses the same projected
   faces the camera draws, so rotation, panning and magnification share one view. */
(() => {
  "use strict";
  const palette = ["#7de3c3","#bca4f1","#a8acf9","#8ed3e1","#e8b38f","#78cfbe","#f3c58b"];
  const defaults = { yaw: .64, pitch: .44 };
  const clamp = (x,min,max) => Math.max(min,Math.min(max,x));
  function rgb(hex,fallback) {
    const valid = /^#([0-9a-f]{6}|[0-9a-f]{3})$/i.test(hex||"") ? hex : fallback;
    const s = valid.length === 4 ? valid.slice(1).split("").map(x=>x+x).join("") : valid.slice(1);
    return [0,2,4].map(i=>parseInt(s.slice(i,i+2),16));
  }
  const tint = (base,k,lift=0) => "rgb("+base.map(v=>Math.round(clamp(v*k+lift,0,255))).join(",")+")";
  const number = x => Math.abs(x)>0 && Math.abs(x)<.001 ? x.toExponential(2) : x.toFixed(3);
  function inside(p,polygon) {
    let sign=0;
    for(let i=0;i<polygon.length;i++){
      const a=polygon[i],b=polygon[(i+1)%polygon.length];
      const cross=(b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x);
      if(Math.abs(cross)<.0001)continue;
      if(sign && Math.sign(cross)!==sign)return false;
      sign=Math.sign(cross);
    }
    return !!sign;
  }
  function create(canvas,callbacks={}) {
    const ctx=canvas.getContext("2d");
    const reduced=matchMedia("(prefers-reduced-motion: reduce)");
    let width=1,height=1,dpr=1,layers=[],tiles=[],groups=[],hits=[];
    let yaw=defaults.yaw,pitch=defaults.pitch,magnification=1,panX=0,panY=0,target=[0,0,0];
    let current={layer:0,key:"",row:0,col:0},hover=null,hoverPoint=null,labels=true,flow=false;
    let frameId=null,phase=0,lastTime=0,visible=true,destroyed=false;
    let projection, pointers=new Map(),drag=null;
    const anchors = [];
    const point=(x,y,z)=>[x,y,z];

    function buildGeometry() {
      tiles=[];groups=[];anchors.length=0;
      const spacing=1.57,mid=(layers.length-1)*.5;
      layers.forEach((layer,index)=>{
        const y=(mid-index)*spacing, base=rgb(layer.color,palette[index%palette.length]);
        const tensors=layer.tensors, multiple=tensors.length>1;
        anchors[index]=[];
        tensors.forEach((tensor,ti)=>{
          const matrix=tensor.values,rows=matrix.length,cols=matrix[0]?.length||0;
          if(!rows||!cols)return;
          const output=index===layers.length-1;
          const w=multiple?2.47:output?7.0:cols>=20?7.2:index===2?4.9:6.05;
          const depth=multiple?2.04:output?Math.max(.72,Math.min(2.65,rows*.23)):index===2?3.05:2.7;
          const x=multiple?(ti-(tensors.length-1)/2)*2.85:0;
          const cw=w/cols,cd=depth/rows;
          const gap=Math.min(cw,cd)*.045;
          const flat=matrix.flat(),min=Math.min(...flat),max=Math.max(...flat);
          const scale=Math.max(Math.abs(min),Math.abs(max),1e-10);
          const corners=[point(x-w/2,y,-depth/2),point(x+w/2,y,-depth/2),point(x+w/2,y,depth/2),point(x-w/2,y,depth/2)];
          groups.push({layer:index,key:tensor.key,symbol:tensor.symbol||tensor.key,x,y,depth,w,rows,cols,base,corners});
          anchors[index].push(...corners);
          for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
            const value=matrix[row][col],masked=index===2&&col>row;
            const x0=x-w/2+col*cw+gap,x1=x-w/2+(col+1)*cw-gap;
            const z0=-depth/2+row*cd+gap,z1=-depth/2+(row+1)*cd-gap;
            const normalization=min>=0?Math.sqrt(Math.max(0,value)/Math.max(max,1e-10)):clamp(.5+.5*value/scale,0,1);
            const top=y+(masked?-.07:.02+.095*normalization);
            const bottom=y-(multiple?.13:.15);
            const topMix=masked?.26:.50+.50*normalization;
            tiles.push({layer:index,key:tensor.key,symbol:tensor.symbol||tensor.key,row,col,rows,cols,value,masked,base,
              color:tint(base,topMix,masked?2:7),bottomColor:tint(base,.31),side1:tint(base,topMix*.62),side2:tint(base,topMix*.42),
              top:[point(x0,top,z0),point(x1,top,z0),point(x1,top,z1),point(x0,top,z1)],
              bottom:[point(x0,bottom,z0),point(x1,bottom,z0),point(x1,bottom,z1),point(x0,bottom,z1)]});
          }
        });
      });
    }
    function camera() {
      const cos=Math.cos(yaw),sin=Math.sin(yaw),up=Math.cos(pitch),tilt=Math.sin(pitch);
      const s=Math.min((height*.84)/11.85,(width*(labels?.77:.87))/9)*magnification;
      const originX=width*(labels?.45:.5)+panX, originY=height*.50+panY;
      return {
        dir:[sin*up,tilt,cos*up],scale:s,
        project(v) {
          const x=v[0]-target[0],y=v[1]-target[1],z=v[2]-target[2],h=x*sin+z*cos;
          return {x:originX+s*(x*cos-z*sin),y:originY+s*(h*tilt-y*up),d:h*up+y*tilt};
        }
      };
    }
    function strokePath(points,color,lineWidth=1,dash=[]) {
      ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));
      ctx.strokeStyle=color;ctx.lineWidth=lineWidth;ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([]);
    }
    function face(poly,fill,edge,lineWidth=.55) {
      ctx.beginPath();poly.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();
      ctx.fillStyle=fill;ctx.fill();
      if(edge){ctx.strokeStyle=edge;ctx.lineWidth=lineWidth;ctx.stroke()}
    }
    function text(x,y,str,color,size=11,align="left",mono=false) {
      ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline="alphabetic";
      ctx.font=(mono?"500 ":"550 ")+size+"px "+(mono?'Menlo,Consolas,monospace':'"PingFang SC","Microsoft YaHei",system-ui,sans-serif');
      ctx.fillText(str,x,y);
    }
    const screenLine=(pts,color,w,dash)=>strokePath(pts.map(projection.project),color,w,dash);
    function grid() {
      const y=-5.9;
      for(let k=-12;k<=12;k++){
        const color=k%4===0?"rgba(141,169,189,.18)":"rgba(141,169,189,.08)";
        screenLine([point(k,y,-12),point(k,y,12)],color,.8);
        screenLine([point(-12,y,k),point(12,y,k)],color,.8);
      }
      // Light construction lines place the separated tensor planes on one axis.
      for(const [x,z] of [[-3.55,-1.7],[3.55,-1.7],[3.55,1.7],[-3.55,1.7]]){
        screenLine([point(x,-5.55,z),point(x,5.0,z)],"rgba(163,187,197,.17)",.8,[2,5]);
      }
    }
    function links() {
      if(layers.length!==7)return;
      const byLayer=i=>groups.filter(g=>g.layer===i);
      const [input]=byLayer(0),[q,k,v]=byLayer(1),[attention]=byLayer(2),[residual]=byLayer(3);
      const [ff]=byLayer(4),[hidden]=byLayer(5),[output]=byLayer(6);
      if(![input,q,k,v,attention,residual,ff,hidden,output].every(Boolean))return;
      function port(g,offset=0,z=0){return point(g.x+offset,g.y,z)}
      const routes=[];
      function wire(from,to,points,skip=false){routes.push({from:from.layer,to:to.layer,points,skip})}
      for(const dest of [q,k,v])wire(input,dest,[port(input,dest.x*.76),port(dest)]);
      wire(q,attention,[port(q),port(attention,-1.3)]);
      wire(k,attention,[port(k),port(attention,.4)]);
      // V joins the attention result when the weighted values are projected.
      // The two residual skips carry X into R, and R into H.
      wire(v,residual,[port(v,.7,.6),point(4.23,v.y-.2,.6),point(4.23,residual.y+.5,.6),port(residual,2.55,.6)],true);
      wire(input,residual,[port(input,-2.5,-.65),point(-4.22,input.y-.12,-.65),point(-4.22,residual.y+.45,-.65),port(residual,-2.5,-.65)],true);
      wire(attention,residual,[port(attention),port(residual)]);
      wire(residual,ff,[port(residual),port(ff)]);
      wire(residual,hidden,[port(residual,-2.55,.91),point(-4.02,residual.y-.16,.91),point(-4.02,hidden.y+.42,.91),port(hidden,-2.45,.91)],true);
      wire(ff,hidden,[port(ff),port(hidden)]);
      wire(hidden,output,[port(hidden),port(output)]);
      for(const r of routes){
        const active=current.layer===0?r.from===0:r.to===current.layer;
        const color=active?"rgba(154,232,208,.75)":r.skip?"rgba(154,188,203,.32)":"rgba(142,179,188,.42)";
        screenLine(r.points,color,active?1.4:.9,r.skip?[4,3]:[]);
        if(!flow||!active)continue;
        const lengths=r.points.slice(1).map((p,i)=>Math.hypot(...p.map((v,j)=>v-r.points[i][j])));
        let distance=phase*lengths.reduce((n,x)=>n+x,0);
        for(let i=0;i<lengths.length;i++){
          if(distance<=lengths[i]||i===lengths.length-1){
            const a=r.points[i],b=r.points[i+1],part=clamp(distance/(lengths[i]||1),0,1);
            const p=projection.project(a.map((v,d)=>v+(b[d]-v)*part));
            ctx.beginPath();ctx.arc(p.x,p.y,5.4,0,Math.PI*2);ctx.fillStyle="rgba(150,255,218,.25)";ctx.fill();
            ctx.beginPath();ctx.arc(p.x,p.y,2.4,0,Math.PI*2);ctx.fillStyle="#e0ffef";ctx.fill();break;
          }
          distance-=lengths[i];
        }
      }
    }
    const same=(tile,sel)=>sel && tile.layer===sel.layer&&tile.key===sel.key&&tile.row===sel.row&&tile.col===sel.col;
    function drawTensors(){
      const faces=[],dir=projection.dir;
      function add(poly,tile,color,rim=false,top=false){
        if(poly.every(p=>p.x<0)||poly.every(p=>p.x>width)||poly.every(p=>p.y<0)||poly.every(p=>p.y>height))return;
        faces.push({poly,tile,color,rim,top,depth:poly.reduce((n,p)=>n+p.d,0)/poly.length});
      }
      for(const tile of tiles){
        const top=tile.top.map(projection.project),base=tile.bottom.map(projection.project);
        const selected=same(tile,current),highlight=selected||same(tile,hover);
        if(dir[1]>=0)add(top,tile,selected?"#fff2bb":tile.color,highlight,true);
        else add(base,tile,selected?"#e3c888":tile.bottomColor,highlight);
        const side=(i,j,color)=>add([top[i],top[j],base[j],base[i]],tile,selected?"#d0ac62":color,highlight);
        if(dir[0]>=0)side(1,2,tile.side1);else side(3,0,tile.side1);
        if(dir[2]>=0)side(2,3,tile.side2);else side(0,1,tile.side2);
      }
      faces.sort((a,b)=>a.depth-b.depth);
      hits=faces;
      for(const f of faces){
        face(f.poly,f.color,f.rim?"#fff8cf":null,f.rim?1.2:.5);
        if(f.top && f.tile.layer===current.layer){
          const t=f.tile, p=f.poly;
          const rim="rgba(225,251,233,.91)";
          if(t.row===0)strokePath([p[0],p[1]],rim,1.3);
          if(t.row===t.rows-1)strokePath([p[3],p[2]],rim,1.3);
          if(t.col===0)strokePath([p[0],p[3]],rim,1.3);
          if(t.col===t.cols-1)strokePath([p[1],p[2]],rim,1.3);
        }
        if(f.top && f.tile.masked && projection.scale>13){
          const [a,b,c,d]=f.poly;
          const p={x:a.x*.76+d.x*.24,y:a.y*.76+d.y*.24},q={x:b.x*.24+c.x*.76,y:b.y*.24+c.y*.76};
          strokePath([p,q],"rgba(190,196,222,.4)",.75);
        }
      }
    }
    function drawLabels() {
      if(!labels)return;
      const compact=width<440;
      const railWidth=compact?63:Math.min(125,width*.18);
      const visibleLabels=layers.map((layer,i)=>{
        const pts=anchors[i].map(projection.project);
        if(!pts.length)return null;
        const tip=pts.reduce((a,p)=>a.x>p.x?a:p);
        const centerY=pts.reduce((sum,p)=>sum+p.y,0)/pts.length;
        return {layer,i,tip,wantedY:centerY,y:centerY};
      }).filter(e=>e&&e.y>22&&e.y<height-22&&e.tip.x>-25&&e.tip.x<width-36).sort((a,b)=>a.y-b.y);
      const gap=compact?23:30;
      visibleLabels.forEach((e,k)=>{if(k)e.y=Math.max(e.y,visibleLabels[k-1].y+gap)});
      for(let k=visibleLabels.length-1;k>=0;k--){
        const e=visibleLabels[k];e.y=Math.min(e.y,k===visibleLabels.length-1?height-22:visibleLabels[k+1].y-gap);
      }
      for(const {layer,i,tip,y} of visibleLabels){
        const g=groups.find(o=>o.layer===i);if(!g)continue;
        const active=i===current.layer,accent=active?"#e6fff2":tint(g.base,1.04);
        const labelX=clamp(Math.max(tip.x+13,width-railWidth-7),8,width-railWidth);
        strokePath([tip,{x:tip.x+5,y:tip.y},{x:labelX-6,y:y-2}],"rgba(171,192,204,.44)",.85);
        ctx.fillStyle=accent;ctx.fillRect(labelX-2,y-4,3,3);
        const name=compact?(layer.short||g.symbol):(layer.short||layer.name||g.symbol);
        text(labelX+5,y+1,name,accent,compact?10:12);
        if(!compact)text(labelX+5,y+15,(layer.tensors.length>1?"3 × (":"")+g.rows+" × "+g.cols+(layer.tensors.length>1?")":""),"#a0aebc",9,"left",true);
      }
      for(const g of groups.filter(g=>layers[g.layer].tensors.length>1)){
        const p=projection.project(point(g.x,g.y+.12,0));
        if(projection.scale<16||p.x<10||p.x>width-10||p.y<10||p.y>height-10)continue;
        ctx.fillStyle="rgba(20,21,38,.8)";ctx.fillRect(p.x-8,p.y-8,16,14);
        text(p.x,p.y+3,g.symbol,"#f2edff",10,"center",true);
      }
    }
    function triad(){
      const ox=26,oy=height-24,u=[1,0,0],v=[0,1,0],w=[0,0,1],origin=projection.project([0,0,0]);
      for(const [axis,name,color] of [[u,"x","#b2d9c8"],[v,"y","#d3bcf3"],[w,"z","#f0ba96"]]){
        const p=projection.project(axis),dx=(p.x-origin.x)/projection.scale*13,dy=(p.y-origin.y)/projection.scale*13;
        strokePath([{x:ox,y:oy},{x:ox+dx,y:oy+dy}],color,1.15);
        text(ox+dx*1.45,oy+dy*1.45+3,name,color,9,"center",true);
      }
    }
    function drawTip(){
      if(!hover||!hoverPoint||pointers.size)return;
      const label=hover.symbol+"["+(hover.row+1)+", "+(hover.col+1)+"]  "+number(hover.value);
      ctx.font="11px Menlo,Consolas,monospace";
      const w=ctx.measureText(label).width+16,x=clamp(hoverPoint.x+13,4,width-w-4),y=clamp(hoverPoint.y+14,4,height-26);
      ctx.fillStyle="#182132";ctx.fillRect(x,y,w,23);ctx.strokeStyle="#7a929c";ctx.strokeRect(x+.5,y+.5,w-1,22);
      text(x+8,y+15,label,"#f3f6ee",11,"left",true);
    }
    function draw(now){
      frameId=null;
      if(destroyed||!visible||document.hidden)return;
      if(flow&&!reduced.matches&&lastTime)phase=(phase+Math.min(80,now-lastTime)/3400)%1;
      lastTime=now;projection=camera();
      ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,width,height);
      const gradient=ctx.createRadialGradient(width*.44,height*.46,0,width*.44,height*.46,Math.max(width,height)*.72);
      gradient.addColorStop(0,"#1b2836");gradient.addColorStop(.62,"#121d2a");gradient.addColorStop(1,"#101926");
      ctx.fillStyle=gradient;ctx.fillRect(0,0,width,height);
      grid();links();drawTensors();drawLabels();triad();drawTip();
      if(flow&&!reduced.matches)invalidate();
    }
    function invalidate(){if(!destroyed&&visible&&!document.hidden&&frameId===null)frameId=requestAnimationFrame(draw)}
    function resize(){
      const box=canvas.getBoundingClientRect();
      if(!box.width||!box.height)return;
      width=box.width;height=box.height;dpr=Math.min(2.5,devicePixelRatio||1);
      canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);invalidate();
    }
    function pick(pos) {
      for(let i=hits.length-1;i>=0;i--)if(inside(pos,hits[i].poly))return hits[i].tile;
      return null;
    }
    const position=e=>{const r=canvas.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top}};
    function orbit(dx,dy){yaw+=dx*.009;pitch=clamp(pitch+dy*.008,-.75,1.23);hover=null;invalidate()}
    function zoom(factor){
      if(!Number.isFinite(factor)||factor<=0)return;
      magnification=clamp(magnification*factor,.45,5);hover=null;
      callbacks.onZoom?.(Math.round(magnification*100));invalidate();
    }
    function home(){
      yaw=defaults.yaw;pitch=defaults.pitch;target=[0,0,0];panX=panY=0;magnification=1;hover=null;
      callbacks.onZoom?.(100);invalidate();
    }
    function focus(){
      const g=groups.find(x=>x.layer===current.layer&&x.key===current.key)||groups.find(x=>x.layer===current.layer);
      if(!g)return;
      target=[g.x,g.y,0];panX=panY=0;magnification=g.w<3?2.35:1.6;
      pitch=clamp(Math.max(pitch,.71),.71,1.15);
      callbacks.onZoom?.(Math.round(magnification*100));hover=null;invalidate();
    }
    const pinch=()=>{
      const [a,b]=[...pointers.values()];return {cx:(a.x+b.x)/2,cy:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)};
    };
    function down(e){
      if(e.button!==0&&e.button!==1&&e.button!==2)return;
      const p=position(e);pointers.set(e.pointerId,p);canvas.setPointerCapture?.(e.pointerId);
      hover=null;drag={start:p,moved:false,pan:e.shiftKey||e.button!==0,pinch:pointers.size>=2};
      if(drag.pinch)drag.moved=true;
      canvas.style.cursor="grabbing";invalidate();
    }
    function move(e){
      const p=position(e),old=pointers.get(e.pointerId);
      if(!old){
        hover=pick(p);hoverPoint=p;canvas.style.cursor=hover?"pointer":"grab";invalidate();return;
      }
      if(pointers.size>=2){
        const was=pinch();pointers.set(e.pointerId,p);const next=pinch();
        if(was.d>3)zoom(next.d/was.d);
        panX+=next.cx-was.cx;panY+=next.cy-was.cy;invalidate();return;
      }
      pointers.set(e.pointerId,p);
      if(drag.pinch)return;
      const already=drag.moved;
      if(Math.hypot(p.x-drag.start.x,p.y-drag.start.y)>3)drag.moved=true;
      if(!drag.moved)return;
      const prev=already?old:drag.start,dx=p.x-prev.x,dy=p.y-prev.y;
      if(drag.pan){panX+=dx;panY+=dy;invalidate()}else orbit(dx,dy);
    }
    function up(e){
      if(!pointers.has(e.pointerId))return;
      const hit=e.type==="pointerup"&&!drag.moved&&!drag.pan&&pointers.size===1?pick(position(e)):null;
      pointers.delete(e.pointerId);
      if(hit){current={layer:hit.layer,key:hit.key,row:hit.row,col:hit.col};callbacks.onPick?.(hit.layer,hit.key,hit.row,hit.col)}
      if(!pointers.size){drag=null;canvas.style.cursor="grab"}else{drag.pinch=true;drag.moved=true}
      invalidate();
    }
    const abort=new AbortController(),options={signal:abort.signal};
    const listen=(obj,event,fn,opts={})=>obj.addEventListener(event,fn,{...options,...opts});
    canvas.style.touchAction="none";canvas.style.cursor="grab";
    listen(canvas,"pointerdown",down);listen(canvas,"pointermove",move);listen(canvas,"pointerup",up);listen(canvas,"pointercancel",up);listen(canvas,"lostpointercapture",up);
    listen(canvas,"pointerleave",()=>{hover=null;invalidate()});listen(canvas,"contextmenu",e=>e.preventDefault());
    listen(canvas,"wheel",e=>{e.preventDefault();zoom(Math.exp(-clamp(e.deltaY*(e.deltaMode===1?15:e.deltaMode===2?height:1),-200,200)*.0018))},{passive:false});
    listen(document,"visibilitychange",()=>{lastTime=0;invalidate()});listen(reduced,"change",invalidate);
    const observer=new ResizeObserver(resize);observer.observe(canvas);
    const intersection=new IntersectionObserver(es=>{visible=es[0].isIntersecting;lastTime=0;if(visible)invalidate()});intersection.observe(canvas);
    resize();
    return {
      setData(next){layers=next;hover=null;hits=[];buildGeometry();invalidate()},
      select(layer,key,row,col){current={layer,key,row,col};hover=null;invalidate()},
      setFlow(on){flow=!!on;lastTime=0;invalidate()},
      setLabels(on){labels=!!on;invalidate()},
      orbit,zoom,home,focus,
      destroy(){destroyed=true;abort.abort();observer.disconnect();intersection.disconnect();if(frameId!==null)cancelAnimationFrame(frameId)}
    };
  }
  globalThis.TensorStage={create};
})();
