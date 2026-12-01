/* The player and the numerical workbench share a single model and input state. */
(() => {
  "use strict";
  const scenes = [...AtlasInputScenes, ...AtlasOutputScenes];
  const byId = id => document.getElementById(id);
  const panel = byId("motion");
  const slot = panel.parentElement;
  const dialog = byId("motion-dialog");
  const canvas = byId("motion-canvas");
  const ctx = canvas.getContext("2d");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const stageDuration = 5800;
  let chapter = -1, step = 0, elapsed = 0, lastTime = null, request = null;
  let playing = !reduced.matches, finished = false, visible = false;
  let state, signature = "", speed = 1;
  let width = 360, height = 252, density = 1;
  const currentScene = () => scenes[chapter];

  function polygon(points, fill, stroke) {
    ctx.beginPath();
    points.forEach(([x,y],i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = .8; ctx.stroke(); }
  }
  const graphics = {
    ctx,
    text(x,y,value,{size=13,color="#393649",align="left",bold=false,mono=false,maxWidth=Infinity}={}) {
      ctx.save();
      ctx.font = (bold?"600 ":"400 ")+size+"px "+(mono?'Menlo,Consolas,monospace':'"PingFang SC","Microsoft YaHei",system-ui,sans-serif');
      ctx.fillStyle=color; ctx.textAlign=align; ctx.textBaseline="alphabetic";
      const available = align === "center" ? 2*Math.min(x,360-x) : align === "right" ? x : 360-x;
      ctx.fillText(String(value),x,y,Math.min(maxWidth,Math.max(16,available-6))); ctx.restore();
    },
    line(points,color="#a6a0bc",width=1,dash=[]) {
      ctx.save();ctx.strokeStyle=color;ctx.lineWidth=width;ctx.setLineDash(dash);
      ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke();ctx.restore();
    },
    rect(x,y,w,h,fill,stroke,r=3) {
      ctx.beginPath();ctx.roundRect(x,y,w,h,r);
      if(fill){ctx.fillStyle=fill;ctx.fill()}
      if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke()}
    },
    poly:polygon,
    dot(x,y,r,fill){ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill()},
    block(x,y,cols,rows,cell,height,fill,activeRow=-1) {
      const p=(i,j)=>[x+(i-j)*cell,y+(i+j)*cell*.4];
      const lower=([px,py])=>[px,py+height];
      const a=p(0,0),b=p(cols,0),c=p(cols,rows),d=p(0,rows);
      polygon([b,c,lower(c),lower(b)],fill,"#625778");
      polygon([b,c,lower(c),lower(b)],"rgba(41,32,65,.30)");
      polygon([d,c,lower(c),lower(d)],fill,"#625778");
      polygon([d,c,lower(c),lower(d)],"rgba(41,32,65,.16)");
      polygon([a,b,c,d],fill,"#6e6481");
      if(activeRow>=0 && activeRow<rows)polygon([p(0,activeRow),p(cols,activeRow),p(cols,activeRow+1),p(0,activeRow+1)],"rgba(100,66,157,.35)");
      for(let i=1;i<cols;i++)graphics.line([p(i,0),p(i,rows)],"rgba(68,55,92,.38)",.65);
      for(let j=1;j<rows;j++)graphics.line([p(0,j),p(cols,j)],"rgba(68,55,92,.38)",.65);
    }
  };

  function capture() {
    const input = AtlasExperiments.getState();
    const key = JSON.stringify(input);
    if(key===signature)return false;
    signature=key;
    const tokens=WordModel.prompts[input.weather].tokens;
    const trace=WordModel.run(tokens);
    state={...input,tokens,trace,
      decodeTrace:input.continuation.length?WordModel.run(tokens.concat(input.continuation)):trace,
      trainingTrace:WordModel.run(tokens.concat(input.target,".")),
      compareTrace:WordModel.run(WordModel.prompts[input.compare].tokens)};
    return true;
  }
  function paint() {
    if(chapter<0||!ctx)return;
    ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,canvas.width,canvas.height);
    const fit=Math.min(width/360,height/252);
    ctx.setTransform(fit*density,0,0,fit*density,(width-360*fit)*density/2,(height-252*fit)*density/2);
    ctx.save();
    const t=reduced.matches?1:Math.min(1,elapsed/(stageDuration*.72));
    currentScene().draw(graphics,state,step,t);
    ctx.restore();
    const bar=byId("motion-stages").children[step];
    if(bar)bar.style.setProperty("--fill",String(elapsed/stageDuration));
  }
  function sizeCanvas() {
    const rect=canvas.getBoundingClientRect();
    if(!rect.width||!rect.height)return;
    width=rect.width;height=rect.height;density=Math.min(3,devicePixelRatio||1);
    canvas.width=Math.round(width*density);canvas.height=Math.round(height*density);
    paint();
  }
  function describe() {
    const scene=currentScene(),part=scene.steps[step],desc=part.explain(state);
    byId("motion-title").textContent=scene.title;
    byId("motion-step").textContent=part.label;
    byId("motion-count").textContent=(step+1)+" / "+scene.steps.length;
    byId("motion-caption").textContent=desc;
    canvas.setAttribute("aria-label",scene.title+", "+part.label);
    byId("motion-prev").disabled=step===0;
    byId("motion-next").disabled=step===scene.steps.length-1;
    const play=byId("motion-play");play.textContent=finished?"↺ Replay":playing?"Ⅱ Pause":"▶ Play";
    play.setAttribute("aria-label",finished?"Replay this chapter’s animation":playing?"Pause animation":"Play animation");
    [...byId("motion-stages").children].forEach((b,i)=>{
      if(i===step)b.setAttribute("aria-current","step");else b.removeAttribute("aria-current");
      b.style.setProperty("--fill",i<step?"1":"0");
    });
    paint();
  }
  function canRun(){return chapter>=0&&playing&&!document.hidden&&(visible||dialog.open)}
  function schedule() {
    if(request!==null)cancelAnimationFrame(request);
    request=null;lastTime=null;
    if(canRun())request=requestAnimationFrame(frame);
  }
  function frame(now) {
    request=null;if(!canRun()){lastTime=null;return}
    if(lastTime!==null)elapsed+=Math.min(now-lastTime,100)*speed;
    lastTime=now;
    if(elapsed>=stageDuration){
      if(step===currentScene().steps.length-1){elapsed=stageDuration;playing=false;finished=true}
      else{elapsed=0;step++}
      describe();
    }else paint();
    if(canRun())request=requestAnimationFrame(frame);
  }
  function jump(next) {
    if(next<0||next>=currentScene().steps.length)return;
    step=next;elapsed=stageDuration;finished=false;playing=false;
    describe();schedule();
  }
  function showChapter(index) {
    const changed=capture();
    if(index===chapter){if(changed)describe();return}
    const wasFinished=finished;
    chapter=index;step=0;finished=false;
    if(wasFinished)playing=!reduced.matches;
    elapsed=playing?0:stageDuration;
    const bars=byId("motion-stages");bars.replaceChildren();
    currentScene().steps.forEach((part,i)=>{
      const b=document.createElement("button");b.type="button";b.title=part.label;
      b.setAttribute("aria-label","Animation step "+(i+1)+" : "+part.label);b.onclick=()=>jump(i);bars.append(b);
    });
    describe();sizeCanvas();schedule();
  }
  byId("motion-prev").onclick=()=>jump(step-1);
  byId("motion-next").onclick=()=>jump(step+1);
  byId("motion-play").onclick=()=>{
    if(finished){step=0;elapsed=0;finished=false;playing=true}
    else{playing=!playing;if(playing&&elapsed>=stageDuration)elapsed=0}
    describe();schedule();
  };
  byId("motion-rate").onchange=e=>{speed=Number(e.target.value)};
  const expand=byId("motion-expand");
  expand.onclick=()=>{
    if(dialog.open){dialog.close();return}
    dialog.append(panel);dialog.showModal();expand.textContent="Collapse";expand.setAttribute("aria-label","Close expanded animation");expand.title="Close expanded animation";
    sizeCanvas();schedule();
  };
  dialog.addEventListener("close",()=>{
    slot.append(panel);expand.textContent="⛶ Expand";expand.setAttribute("aria-label","Expand animation");expand.title="Expand animation";
    sizeCanvas();expand.focus({preventScroll:true});schedule();
  });
  dialog.addEventListener("click",e=>{if(e.target!==dialog)return;const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()});
  const observer=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;schedule()},{threshold:.05});
  observer.observe(panel);new ResizeObserver(sizeCanvas).observe(canvas);
  document.addEventListener("visibilitychange",schedule);
  reduced.addEventListener("change",()=>{if(reduced.matches){playing=false;elapsed=stageDuration}if(chapter>=0)describe();schedule()});
  document.addEventListener("atlas:experiment-change",()=>{if(chapter>=0&&capture()){describe();schedule()}});
  globalThis.AtlasMotion={showChapter};
})();
