/* A tensor is an oriented cuboid in world space. Its front face carries a
   scalar-addressable texture. Projection, picking and inspection all use that
   same face basis, even when viewed from below or behind. */
(() => {
  "use strict";
  const palette = {
    weight:[197,159,240], activation:[125,228,196],
    attention:[244,177,135], output:[130,193,247]
  };
  const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
  const plus=(a,b)=>a.map((v,i)=>v+b[i]);
  const times=(a,s)=>a.map(v=>v*s);
  const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const css=(c,k=1)=>"rgb("+c.map(v=>Math.round(clamp(v*k,0,255))).join(",")+")";
  const pretty=x=>Number.isFinite(x)?(Math.abs(x)>0&&Math.abs(x)<.001?x.toExponential(2):x.toFixed(4)):(x<0?"−∞":"∞");
  const blockY=b=>b===0?5.40:-3.72;
  const headX=h=>-3.85+h*2.14;
  const homeYaw=.44,homePitch=.48;

  // Projected banks follow the actual graph: four heads fan out in parallel,
  // then rejoin; the feed-forward branch occupies the right-hand column.
  function placement(node,cols,rows){
    const id=node.id,b=node.block,h=node.head,y=blockY(b),s=id.replace(/^b[01]\./,"");
    const flat=(x,y,z,w,d,th=.13)=>({c:[x,y,z],u:[w,0,0],v:[0,0,d],n:[0,th,0]});
    const upright=(x,y,z,w,height,th=.15)=>({c:[x,y,z],u:[w,0,0],v:[0,-height,0],n:[0,0,th]});
    if(id==="token_table")return upright(-4.9,11.25,-1.25,4.25,2.22,.28);
    if(id==="position_table")return upright(4.7,11.15,-1.25,3.48,1.91,.22);
    if(id==="embedding")return flat(-1.95,11.75,1.25,3.2,1.6);
    if(id==="position")return flat(1.95,11.75,1.25,3.2,1.6);
    if(id==="input")return flat(-.55,10.08,.28,5.48,2.07,.22);
    if(id==="norm.gain"||id==="norm.bias")return flat(-5.75,-8.72+(id.endsWith("gain")?.3:0),-.9,2.7,.3);
    if(id==="norm")return flat(-.75,-8.70,0,4.75,1.40);
    if(id==="unembed")return upright(-4.80,-10.15,-1.75,5.05,1.85,.28);
    if(id==="logits")return flat(.65,-9.75,.65,7.0,1.08);
    if(id==="prob")return flat(.65,-11.08,1,7.0,rows===1?.55:1.08,.21);
    if(h>=0 && /^h[0-3]\./.test(s)){
      const kind=s.slice(3),x=headX(h);
      if(["q","k","v"].includes(kind)){
        const slot=["q","k","v"].indexOf(kind);
        return flat(x+(slot-1)*.59,y+1.48,.16,.49,1.55,.10);
      }
      if(kind==="score")return flat(x,y+.70,.1,1.68,1.8);
      if(kind==="mask")return flat(x,y+.03,.1,1.68,1.8,.105);
      if(kind==="attn")return flat(x,y-.61,.1,1.68,1.8);
      if(kind==="mix")return flat(x,y-1.38,.2,1.64,1.65);
    }
    if(s==="n1.gain"||s==="n1.bias")return flat(-5.65,y+3.52,-.2+(s.endsWith("gain")?0:.68),2.58,.42);
    if(s==="n1")return flat(-.55,y+3.53,.10,4.72,1.43);
    if(["wq","wk","wv"].includes(s)){
      const i=["wq","wk","wv"].indexOf(s);
      return flat(-6.72,y+2.37-i*.95,-.18,3.28,2.96,.33);
    }
    if(["q","k","v"].includes(s)){
      const i=["q","k","v"].indexOf(s);
      return flat(-3.08+i*2.52,y+2.43,-.2,2.18,1.61);
    }
    if(s==="concat")return flat(-.63,y-2.14,.10,5.62,1.80,.18);
    if(s==="wo")return flat(-6.55,y-1.72,-.18,3.28,2.96,.34);
    if(s==="proj")return flat(-2.75,y-3.03,.10,2.57,1.63);
    if(s==="residual")return flat(.84,y-3.03,.10,3.16,1.65);
    if(s==="n2.gain"||s==="n2.bias")return flat(5.7,y+3.30,-.5+(s.endsWith("gain")?0:.7),2.7,.43);
    if(s==="n2")return flat(5.65,y+2.65,.45,3.28,1.48);
    if(s==="w1")return upright(5.77,y+1.31,-1.75,4.00,1.72,.23);
    if(s==="up")return flat(5.77,y+1.35,1.23,4.04,1.37);
    if(s==="relu")return flat(5.77,y+.24,1.23,4.04,1.37);
    if(s==="w2")return upright(5.77,y-1.10,-1.75,3.85,1.77,.23);
    if(s==="down")return flat(5.77,y-1.12,1.23,3.55,1.42);
    if(s==="out")return flat(-.52,y-4.21,.08,4.85,1.48,.22);
    return flat(0,y,0,clamp(cols*.1,1,4),clamp(rows*.1,.35,2));
  }

  function makeTexture(node,rows,cols,colour){
    const tex=document.createElement("canvas");
    const cell=clamp(Math.floor(1000/Math.max(rows,cols)),1,9);
    tex.width=cols*cell;tex.height=rows*cell;
    const brush=tex.getContext("2d"),image=brush.createImageData(tex.width,tex.height),pixels=image.data;
    let max=1e-8,min=0;
    for(const row of node.values)for(const value of row)if(Number.isFinite(value)&&value>-1e8){
      max=Math.max(max,value);min=Math.min(min,value);
    }
    const absMax=Math.max(max,-min),mask=/\.(attn|mask)$/.test(node.id);
    // A fine dark seam and a single lit bevel per scalar remain discernible
    // when magnified. At overview, bicubic texture sampling integrates them.
    const light=new Float32Array(cell*cell);
    for(let y=0;y<cell;y++)for(let x=0;x<cell;x++){
      let k=1;
      if(cell>=4){if(x===0||y===cell-1)k=.27;else if(x===cell-1||y===0)k=1.16;else if(x===1||y===cell-2)k=.83}
      light[y*cell+x]=k;
    }
    for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
      const value=node.values[r][c],blank=!Number.isFinite(value)||value<=-1e8||(mask&&c>r);
      const raw=blank?0:min<0?.52+.48*value/absMax:Math.pow(clamp(value/max,0,1),.54);
      const k=blank?.19:.25+.83*clamp(raw,0,1);
      for(let py=0;py<cell;py++){
        let idx=((r*cell+py)*tex.width+c*cell)*4;
        for(let px=0;px<cell;px++,idx+=4){
          const mult=k*light[py*cell+px]*(blank&&cell>=5&&Math.abs(px+py-cell)<1?.52:1);
          pixels[idx]=5+colour[0]*mult;pixels[idx+1]=8+colour[1]*mult;pixels[idx+2]=12+colour[2]*mult;pixels[idx+3]=255;
        }
      }
    }
    brush.putImageData(image,0,0);return tex;
  }
  function geometry(node){
    const rows=node.values.length,cols=node.values[0]?.length||0;
    if(!rows||!cols)return null;
    const box=placement(node,cols,rows),{c,u,v,n}=box;
    const corner=plus(plus(c,times(u,-.5)),times(v,-.5));
    const a=plus(corner,times(n,.5)),b=plus(a,u),d=plus(a,v),e=plus(b,v);
    const back=[a,b,e,d].map(p=>plus(p,times(n,-1)));
    const colour=palette[node.kind]||palette.activation;
    return {node,id:node.id,rows,cols,c,u,v,n,corner,front:[a,b,e,d],back,colour,texture:makeTexture(node,rows,cols,colour)};
  }
  function graph(nodes){
    const edges=[];
    const add=(from,to,weight=false)=>{if(nodes.has(from)&&nodes.has(to))edges.push({from,to,weight})};
    add("token_table","embedding",true);add("position_table","position",true);add("embedding","input");add("position","input");
    for(let b=0;b<2;b++){
      const p="b"+b+".",x=b?"b0.out":"input";
      add(x,p+"n1");add(x,p+"residual");add(p+"n1.gain",p+"n1",true);add(p+"n1.bias",p+"n1",true);
      for(const q of ["q","k","v"]){add(p+"n1",p+q);add(p+"w"+q,p+q,true)}
      for(let h=0;h<4;h++){
        const hp=p+"h"+h+".";
        for(const q of ["q","k","v"])add(p+q,hp+q);
        add(hp+"q",hp+"score");add(hp+"k",hp+"score");add(hp+"score",hp+"mask");
        add(hp+"mask",hp+"attn");add(hp+"attn",hp+"mix");add(hp+"v",hp+"mix");add(hp+"mix",p+"concat");
      }
      add(p+"concat",p+"proj");add(p+"wo",p+"proj",true);add(p+"proj",p+"residual");
      add(p+"residual",p+"n2");add(p+"n2.gain",p+"n2",true);add(p+"n2.bias",p+"n2",true);
      add(p+"n2",p+"up");add(p+"w1",p+"up",true);add(p+"up",p+"relu");
      add(p+"relu",p+"down");add(p+"w2",p+"down",true);add(p+"down",p+"out");add(p+"residual",p+"out");
    }
    add("b1.out","norm");add("norm.gain","norm",true);add("norm.bias","norm",true);
    add("norm","logits");add("unembed","logits",true);add("logits","prob");return edges;
  }

  function create(canvas,callbacks={}){
    const ctx=canvas.getContext("2d"),media=matchMedia("(prefers-reduced-motion: reduce)");
    let width=1,height=1,density=1,visible=true,destroyed=false,request=null,last=0,phase=0;
    let yaw=homeYaw,pitch=homePitch,scale=1,panX=0,panY=0,target=[0,.25,0],flight=null;
    let boxes=[],byId=new Map(),edges=[],projector,hitFaces=[],focusId=null,sources=[];
    let selection={id:"input",row:0,col:0},hover=null,hoverPos=null,flow=false,labels=true,zoomReport=100;
    let drag=null,pointers=new Map();
    const reportZoom=()=>{const p=Math.round(scale*100);if(p!==zoomReport){zoomReport=p;callbacks.onZoom?.(p)}};
    const fit=()=>Math.min(height*.886/22.9,width*.85/18.7);
    function camera(){
      const a=Math.cos(yaw),b=Math.sin(yaw),d=Math.cos(pitch),e=Math.sin(pitch);
      const factor=fit()*scale,ox=width*.493+panX,oy=height*.501+panY,dir=[b*d,e,a*d];
      return {factor,dir,project(p){
        const x=p[0]-target[0],y=p[1]-target[1],z=p[2]-target[2],r=x*b+z*a;
        return {x:ox+(x*a-z*b)*factor,y:oy+(r*e-y*d)*factor,d:r*d+y*e};
      }};
    }
    function line(p,color,weight=1,dash=[]){
      ctx.beginPath();p.forEach((v,i)=>i?ctx.lineTo(v.x,v.y):ctx.moveTo(v.x,v.y));
      ctx.strokeStyle=color;ctx.lineWidth=weight;ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([]);
    }
    function polygon(p,fill,stroke=null,width=1){
      ctx.beginPath();p.forEach((v,i)=>i?ctx.lineTo(v.x,v.y):ctx.moveTo(v.x,v.y));ctx.closePath();
      if(fill){ctx.fillStyle=fill;ctx.fill()}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke()}
    }
    function label(x,y,s,color,size=11,align="left",mono=false){
      ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline="alphabetic";
      ctx.font="500 "+size+"px "+(mono?'Menlo,Consolas,monospace':'"PingFang SC","Microsoft YaHei",system-ui,sans-serif');ctx.fillText(s,x,y);
    }
    function grid(){
      if(focusId)return;
      const y=-11.8;
      for(let i=-22;i<=22;i+=2){
        const color=i%8?"rgba(131,168,187,.09)":"rgba(143,183,203,.16)";
        line([[-22,y,i],[22,y,i]].map(projector.project),color,.75);
        line([[i,y,-22],[i,y,22]].map(projector.project),color,.75);
      }
      for(let b=0;b<2;b++){
        const y=blockY(b);
        for(const x of [-8.63,8.08]){
          const points=[[x,y+4,-2.35],[x,y-4.53,-2.35],[x,y-4.53,-1.9]];
          line(points.map(projector.project),"rgba(170,192,214,.26)",.8,[2,4]);
        }
      }
    }
    function cellPoint(box,row,col){
      return plus(plus(box.front[0],times(box.u,(clamp(col,0,box.cols-1)+.5)/box.cols)),times(box.v,(clamp(row,0,box.rows-1)+.5)/box.rows));
    }
    function visibleBox(b){
      if(!focusId)return 1;
      if(b.id===focusId||b.id===selection.id)return 1;
      if(sources.some(s=>s.id===b.id))return .79;
      return .12;
    }
    function connectors(){
      for(const edge of edges){
        const A=byId.get(edge.from),B=byId.get(edge.to),active=edge.to===selection.id;
        if(focusId&&!active)continue;
        const start=A.c,end=B.c;
        // Keep residual bypasses outside the central head bank.
        const skip=(edge.to.endsWith(".residual")&&!edge.from.endsWith(".proj"))||
          (edge.from.endsWith(".residual")&&edge.to.endsWith(".out"));
        const transfer=edge.from.endsWith(".residual")&&edge.to.endsWith(".n2");
        let coords;
        if(skip){const side=-4.97;coords=[start,[side,start[1]-.19,-.29],[side,end[1]+.20,-.29],end]}
        else if(transfer){coords=[start,[3.77,start[1]+.09,1.3],[3.77,end[1]-.3,1.3],end]}
        else coords=[start,end];
        const pts=coords.map(projector.project);
        line(pts,active?"rgba(227,241,176,.84)":edge.weight?"rgba(209,169,249,.25)":"rgba(157,212,195,.29)",active?1.35:.8,skip?[3,2]:[]);
        if(flow&&active){
          const f=phase*(pts.length-1),idx=Math.min(Math.floor(f),pts.length-2),p=pts[idx],q=pts[idx+1],t=f-idx;
          const x=p.x+(q.x-p.x)*t,y=p.y+(q.y-p.y)*t;
          ctx.beginPath();ctx.arc(x,y,2.6,0,Math.PI*2);ctx.fillStyle="#f3fbc3";ctx.fill();
        }
      }
    }
    const affine=(p,u,v)=>({x:p[0].x+(p[1].x-p[0].x)*u+(p[3].x-p[0].x)*v,
      y:p[0].y+(p[1].y-p[0].y)*u+(p[3].y-p[0].y)*v});
    function renderFaces(){
      const faces=[],project=projector.project,dir=projector.dir;
      function append(box,pts,type,back,axis=-1,far=false){
        if(pts.every(p=>p.x<-8)||pts.every(p=>p.x>width+8)||pts.every(p=>p.y<-8)||pts.every(p=>p.y>height+8))return;
        faces.push({box,pts,type,back,axis,far,depth:pts.reduce((s,v)=>s+v.d,0)/4});
      }
      for(const box of boxes){
        const front=box.front.map(project),back=box.back.map(project);
        const reverse=dot(box.n,dir)<0;
        append(box,reverse?back:front,"face",reverse);
        for(const axis of [0,1]){
          const far=dot(axis===0?box.u:box.v,dir)>0;
          const i=axis===0?(far?1:0):(far?3:0),j=axis===0?(far?2:3):(far?2:1);
          append(box,[front[i],front[j],back[j],back[i]],"side",false,axis,far);
        }
      }
      faces.sort((a,b)=>a.depth-b.depth);
      hitFaces=faces;
      for(const f of faces){
        const B=f.box,p=f.pts,active=B.id===selection.id;
        ctx.globalAlpha=visibleBox(B);
        if(f.type==="face"){
          const tex=B.texture;
          ctx.save();ctx.transform((p[1].x-p[0].x)/tex.width,(p[1].y-p[0].y)/tex.width,
            (p[3].x-p[0].x)/tex.height,(p[3].y-p[0].y)/tex.height,p[0].x,p[0].y);
          ctx.imageSmoothingEnabled=projector.factor<95;ctx.drawImage(tex,0,0);ctx.restore();
          if(f.back)polygon(p,"rgba(0,5,15,.20)");
          polygon(p,null,active?"#eff9c5":css(B.colour,.67),active?1.4:.68);
        }else{
          const col=css(B.colour,f.axis===0?.40:.52);
          polygon(p,col,active?"#b8cca2":css(B.colour,.49),active?1:.53);
          const size=f.axis===0?B.rows:B.cols,edgeLength=Math.hypot(p[1].x-p[0].x,p[1].y-p[0].y);
          // Front and side seams represent physical rows/columns only.
          const stride=Math.max(1,Math.ceil(size/Math.max(1,edgeLength/1.4)));
          for(let i=stride;i<size;i+=stride){
            const t=i/size;line([affine(p,t,0),affine(p,t,1)],"rgba(10,16,30,.38)",.7);
          }
        }
      }
      ctx.globalAlpha=1;
    }
    function marker(ref,color,major){
      const box=byId.get(ref.id);if(!box)return null;
      const row=clamp(ref.row||0,0,box.rows-1),col=clamp(ref.col||0,0,box.cols-1);
      const face=(dot(box.n,projector.dir)<0?box.back:box.front).map(projector.project);
      const u=col/box.cols,v=row/box.rows;
      const bounds=[[u,v],[u+1/box.cols,v],[u+1/box.cols,v+1/box.rows],[u,v+1/box.rows]].map(([a,b])=>affine(face,a,b));
      const center=affine(face,u+.5/box.cols,v+.5/box.rows);
      if(center.x<0||center.y<0||center.x>width||center.y>height)return center;
      polygon(bounds,major?"rgba(255,243,160,.56)":"rgba(255,218,144,.47)",color,major?1.5:1);
      if(major){
        line([{x:center.x-6,y:center.y},{x:center.x-3,y:center.y}],color,1.2);
        line([{x:center.x+3,y:center.y},{x:center.x+6,y:center.y}],color,1.2);
        line([{x:center.x,y:center.y-6},{x:center.x,y:center.y-3}],color,1.2);
        line([{x:center.x,y:center.y+3},{x:center.x,y:center.y+6}],color,1.2);
      }
      return center;
    }
    function selectionDetail(){
      const main=marker(selection,"#fff4a8",true);
      if(!main)return;
      const refs=focusId?sources.slice(0,64):[];
      for(const s of refs){
        const p=marker(s,"#ffca8e",false);
        if(!p||!flow)continue;
        line([p,main],"rgba(247,211,132,.34)",.85,[3,4]);
      }
      if(hover&&(!selection||hover.id!==selection.id||hover.row!==selection.row||hover.col!==selection.col))
        marker(hover,"#e5f4ff",false);
    }
    function callout(coordinate,title,subtitle,side="right"){
      const p=projector.project(coordinate),compact=width<530;
      if(p.y<17||p.y>height-22)return;
      const w=compact?49:88,d=side==="right"?1:-1;
      const x = d>0?Math.min(width-w-6,p.x+(compact?11:20)):Math.max(w+6,p.x-(compact?11:20));
      if((x-p.x)*d<5)return;
      line([p,{x:x-d*3,y:p.y-4}],"rgba(171,199,206,.58)",.75);
      label(x,p.y-2,title,"#c4d4d8",compact?8.5:10.5,side==="right"?"left":"right",true);
      if(!compact)label(x,p.y+11,subtitle,"#82969f",9.5,side==="right"?"left":"right");
    }
    function annotations(){
      if(!labels)return;
      if(!focusId && scale<2.75){
        callout([-7.07,11.64,0],"INPUT","Tokens and positions","left");
        callout([-8.38,blockY(0)+2.3,-.4],"BLOCK 01","Decoder block","left");
        callout([-8.38,blockY(1)+2.3,-.4],"BLOCK 02","Decoder block","left");
        callout([4.28,-10.8,.8],"OUTPUT","Vocabulary distribution");
        if(width>575){
          callout([7.87,blockY(0)+1.52,-1.5],"FFN","Feed-forward network");
          for(let b=0;b<2;b++)for(let h=0;h<4;h++){
            const p=projector.project([headX(h),blockY(b)-.65,1.24]);
            if(p.y<10||p.y>height-10)continue;
            label(p.x,p.y+4,"h"+(h+1),"#f3d6c5",8.5,"center",true);
          }
        }
      }else{
        const b=byId.get(focusId||selection.id);if(!b)return;
        const corners=b.front.map(projector.project);
        const p=corners.reduce((a,p)=>p.x>a.x?p:a);
        const x=clamp(p.x+11,10,width-127),y=clamp(p.y,20,height-27);
        label(x,y,b.node.symbol||b.id,"#e3ecca",13,"left",true);
        label(x,y+16,b.rows+" × "+b.cols,"#c4d4d4",11,"left",true);
      }
    }
    function tooltip(){
      if(!hoverPos||!hover||pointers.size)return;
      const b=byId.get(hover.id);if(!b)return;
      const s=(b.node.symbol||b.id)+"["+ (hover.row+1)+", "+(hover.col+1)+"]  "+pretty(b.node.values[hover.row][hover.col]);
      ctx.font="11px Menlo,Consolas,monospace";const tw=ctx.measureText(s).width+16;
      const x=clamp(hoverPos.x+12,4,width-tw-4),y=clamp(hoverPos.y+16,4,height-27);
      ctx.fillStyle="#111b27";ctx.fillRect(x,y,tw,23);ctx.strokeStyle="#617683";ctx.lineWidth=1;ctx.strokeRect(x+.5,y+.5,tw-1,22);
      label(x+8,y+15,s,"#ecf6ed",11,"left",true);
    }
    function advanceFlight(now){
      if(!flight)return;
      const {a,b,start}=flight,raw=media.matches?1:clamp((now-start)/480,0,1),t=raw*raw*(3-2*raw);
      yaw=a.yaw+(b.yaw-a.yaw)*t;pitch=a.pitch+(b.pitch-a.pitch)*t;scale=Math.exp(Math.log(a.scale)+(Math.log(b.scale)-Math.log(a.scale))*t);
      target=mix(a.target,b.target,t);panX=a.panX*(1-t);panY=a.panY*(1-t);reportZoom();
      if(raw>=1)flight=null;
    }
    function render(now){
      request=null;if(!visible||document.hidden||destroyed)return;
      advanceFlight(now);
      if(flow&&!media.matches&&last)phase=(phase+Math.min(80,now-last)/1550)%1;
      last=now;projector=camera();ctx.setTransform(density,0,0,density,0,0);
      const grad=ctx.createRadialGradient(width*.49,height*.44,0,width*.49,height*.44,Math.max(width,height)*.74);
      grad.addColorStop(0,"#1a252d");grad.addColorStop(.55,"#121921");grad.addColorStop(1,"#0c1119");
      ctx.fillStyle=grad;ctx.fillRect(0,0,width,height);
      grid();connectors();renderFaces();selectionDetail();annotations();tooltip();
      if(flight||(flow&&!media.matches))invalidate();
    }
    function invalidate(){if(!destroyed&&visible&&!document.hidden&&request===null)request=requestAnimationFrame(render)}
    function resize(){
      const r=canvas.getBoundingClientRect();if(!r.width||!r.height)return;
      width=r.width;height=r.height;density=Math.min(2.5,devicePixelRatio||1);
      canvas.width=Math.round(width*density);canvas.height=Math.round(height*density);invalidate();
    }
    function fly(toYaw,toPitch,toScale,toTarget){
      hover=null;
      const delta=Math.atan2(Math.sin(toYaw-yaw),Math.cos(toYaw-yaw));
      flight={a:{yaw,pitch,scale,target:target.slice(),panX,panY},b:{yaw:yaw+delta,pitch:toPitch,scale:toScale,target:toTarget},start:performance.now()};
      invalidate();
    }
    function focus(id=selection.id){
      const b=byId.get(id);if(!b)return;
      focusId=id;
      const upright=b.n[2]!==0;
      const full=Math.min(width*.65/(fit()*Math.hypot(...b.u)),height*.56/(fit()*Math.hypot(...b.v)));
      const s=clamp(Math.max(2.5,full),1,35);
      const cell=id===selection.id?cellPoint(b,selection.row,selection.col):b.c;
      fly(upright?.17:.29,upright?.12:1.04,s,mix(b.c,cell,.28));
    }
    function home(){focusId=null;fly(homeYaw,homePitch,1,[0,.25,0])}
    function zoom(factor){if(!(factor>0&&Number.isFinite(factor)))return;flight=null;scale=clamp(scale*factor,.35,65);hover=null;reportZoom();invalidate()}
    function orbit(dx,dy){flight=null;yaw+=dx*.008;pitch=clamp(pitch+dy*.0075,-1.34,1.42);hover=null;invalidate()}
    function pick(p){
      for(let i=hitFaces.length-1;i>=0;i--){
        const f=hitFaces[i],b=f.box;
        if(focusId&&visibleBox(b)<.3)continue;
        const [a,b1,,d]=f.pts,ux=b1.x-a.x,uy=b1.y-a.y,vx=d.x-a.x,vy=d.y-a.y,det=ux*vy-uy*vx;
        if(Math.abs(det)<.035)continue;
        const dx=p.x-a.x,dy=p.y-a.y,u=(dx*vy-dy*vx)/det,v=(ux*dy-uy*dx)/det;
        if(u<0||v<0||u>1||v>1)continue;
        let row,col;
        if(f.type==="face"){row=Math.floor(v*b.rows);col=Math.floor(u*b.cols)}
        else if(f.axis===0){row=Math.floor(u*b.rows);col=f.far?b.cols-1:0}
        else{row=f.far?b.rows-1:0;col=Math.floor(u*b.cols)}
        return {id:b.id,row:clamp(row,0,b.rows-1),col:clamp(col,0,b.cols-1)};
      }
      return null;
    }
    const position=e=>{const r=canvas.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top}};
    const pinch=()=>{const [a,b]=[...pointers.values()];return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)}};
    function down(e){
      if(e.button!==0&&e.button!==1&&e.button!==2)return;
      const p=position(e);pointers.set(e.pointerId,p);canvas.setPointerCapture?.(e.pointerId);flight=null;hover=null;
      drag={start:p,moved:pointers.size>=2,pan:e.shiftKey||e.button!==0,pinch:pointers.size>=2};
      canvas.style.cursor="grabbing";invalidate();
    }
    function move(e){
      const p=position(e),old=pointers.get(e.pointerId);
      if(!old){hover=pick(p);hoverPos=p;canvas.style.cursor=hover?"pointer":"grab";invalidate();return}
      if(pointers.size>=2){
        const a=pinch();pointers.set(e.pointerId,p);const b=pinch();
        if(a.d>3)zoom(b.d/a.d);panX+=b.x-a.x;panY+=b.y-a.y;invalidate();return;
      }
      pointers.set(e.pointerId,p);if(drag.pinch)return;
      const was=drag.moved;if(Math.hypot(p.x-drag.start.x,p.y-drag.start.y)>3)drag.moved=true;
      if(!drag.moved)return;
      const prev=was?old:drag.start,dx=p.x-prev.x,dy=p.y-prev.y;
      if(drag.pan){panX+=dx;panY+=dy;invalidate()}else orbit(dx,dy);
    }
    function up(e){
      if(!pointers.has(e.pointerId))return;
      const hit=e.type==="pointerup"&&!drag.moved&&!drag.pan&&pointers.size===1?pick(position(e)):null;
      pointers.delete(e.pointerId);
      if(hit){selection=hit;callbacks.onPick?.(hit.id,hit.row,hit.col)}
      if(!pointers.size){drag=null;canvas.style.cursor="grab"}else{drag.pinch=true;drag.moved=true}invalidate();
    }
    const abort=new AbortController(),listen=(o,n,f,opts={})=>o.addEventListener(n,f,{signal:abort.signal,...opts});
    canvas.style.touchAction="none";canvas.style.cursor="grab";
    listen(canvas,"pointerdown",down);listen(canvas,"pointermove",move);listen(canvas,"pointerup",up);
    listen(canvas,"pointercancel",up);listen(canvas,"lostpointercapture",up);
    listen(canvas,"pointerleave",()=>{hover=null;invalidate()});listen(canvas,"contextmenu",e=>e.preventDefault());
    listen(canvas,"wheel",e=>{e.preventDefault();zoom(Math.exp(-clamp(e.deltaY*(e.deltaMode===1?15:e.deltaMode===2?height:1),-220,220)*.0018))},{passive:false});
    listen(document,"visibilitychange",()=>{last=0;invalidate()});listen(media,"change",invalidate);
    const ro=new ResizeObserver(resize);ro.observe(canvas);
    const io=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;last=0;if(visible)invalidate()});io.observe(canvas);
    resize();
    return {
      setData(nodes){
        // Static parameters keep their cached scalar textures across inference steps.
        const old=byId;
        boxes=nodes.map(node=>{
          const cached=old.get(node.id);
          if(cached&&cached.node.values===node.values){cached.node=node;return cached}
          return geometry(node);
        }).filter(Boolean);byId=new Map(boxes.map(b=>[b.id,b]));edges=graph(byId);hitFaces=[];hover=null;invalidate();
      },
      select(id,row=0,col=0,src=[]){
        if(!byId.has(id))return;
        selection={id,row,col};sources=src.filter(s=>byId.has(s.id));hover=null;invalidate();
      },
      focus,home,zoom,orbit,
      setFlow(on){flow=!!on;last=0;invalidate()},
      setLabels(on){labels=!!on;invalidate()},
      destroy(){destroyed=true;abort.abort();ro.disconnect();io.disconnect();if(request!==null)cancelAnimationFrame(request)}
    };
  }
  globalThis.DenseStage={create};
})();
