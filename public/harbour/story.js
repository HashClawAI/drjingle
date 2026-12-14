// Paint the static portrait and reading links before loading the rig on small screens.
const compact = matchMedia('(max-width: 700px)');
import {readScenes, sceneKey} from '/2.5d/js/home-look.js?v=7';

const $ = selector => document.querySelector(selector);
const canvas = $('#actor');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const story = $('#story'), stage = $('#stage'), intro = $('.intro'), topics = $('.topics');
const night = $('.night'), scan = $('.scan'), down = $('.down');
const objects = [...document.querySelectorAll('.object')];
const clamp = v => Math.min(1,Math.max(0,v));
let cut = 0;
function sync(){
  const bounds = story.getBoundingClientRect();
  const h = stage.offsetHeight;
  const progress = clamp(-bounds.top / Math.max(1, Math.min(h, bounds.height - h)));
  const p = reduced.matches ? Number(progress>.48) : clamp((progress-.08)/.82);
  night.style.opacity=clamp((p-.16)/.62);
  intro.style.opacity=clamp(1-(p-.22)*4);
  topics.style.opacity=clamp((p-.46)*4);
  intro.inert=p>.46;
  topics.inert=p<=.46;
  intro.style.translate='0 '+(-p*50)+'px';
  topics.style.translate='0 '+((1-p)*50)+'px';
  down.hash=p>.5?'writing':'research';
  cut=clamp((p-.1)*1.25);
  scan.style.top=cut*100+'%';
  scan.style.opacity=cut>.19 && cut<.97 && canvas.hasAttribute('data-ready') ? 1 : 0;
  if(!reduced.matches && !compact.matches)objects.forEach((image,i)=>{
    const r=image.getBoundingClientRect();
    const v=clamp((r.top+r.height/2)/innerHeight)-.5;
    image.style.transform='perspective(1100px) rotateY('+v*18+'deg) rotate('+(i?-18:8)*v+'deg)';
  });
}
let queued = false;
window.addEventListener('scroll', () => {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; sync(); });
},{passive:true});
window.addEventListener('resize',sync);
reduced.addEventListener('change',sync);
sync();

// Share the GL context, meshes, face and physics. Each scene owns its dressed
// texture, even when the same pose is used with two different outfits.
function prepareScene(rig, look, SHIRT_PRESETS) {
  const actor = Object.create(rig);
  const pose = Object.hasOwn(rig.poses, look.pose) ? look.pose : 'idle';
  actor.poses = { [pose]: { ...rig.poses[pose] } };
  actor.curPoseId = pose;
  actor.wardrobe = { ...rig.wardrobe };
  actor.setWardrobe(look);
  actor.setHairstyle(Object.hasOwn(rig.hairTextures, look.hair) ? look.hair : 'orig');
  if(Object.hasOwn(SHIRT_PRESETS,look.shirt)) actor.setShirtStyle(look.shirt);
  if(look.shirtHex) actor.setCustomShirtHex(look.shirtHex);
  return actor;
}

async function init(){
  const {Live2DMeshStage, SHIRT_PRESETS} = await import('/2.5d/js/mesh_rig.js?v=21');
  if (compact.matches) {
    canvas.width=432;
    canvas.height=768;
  }
  const rig = new Live2DMeshStage(canvas);
  const looks = readScenes(JSON.parse(canvas.dataset.look));
  rig.bgMode='transparent';
  rig.setFraming('full');
  rig.camera.zoom=1.1;
  await rig.loadAssets('/2.5d/assets', [looks.day, looks.night]);
  const dayActor = prepareScene(rig, looks.day, SHIRT_PRESETS);
  const nightActor = prepareScene(rig, looks.night, SHIRT_PRESETS);
  const samePose = dayActor.curPoseId === nightActor.curPoseId;
  const p=rig.params;
  function render(dt) {
    // A horizontal cut through different arm positions would leave detached hands.
    if (!samePose) {
      (cut < .5 ? dayActor : nightActor).render(dt);
      return;
    }
    if (cut === 1) return nightActor.render(dt);
    dayActor.render(dt);
    if (!cut) return;
    const gl=rig.gl;
    const split=Math.round(canvas.height*(1-cut));
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0,split,canvas.width,canvas.height-split);
    nightActor.poseTime=dayActor.poseTime;
    nightActor.render(0);
    gl.disable(gl.SCISSOR_TEST);
  }
  let x=0,y=0,tx=0,ty=0,last=0,frame,visible=false;
  window.addEventListener('pointermove',e=>{
    if(!visible||reduced.matches)return;
    const r=canvas.getBoundingClientRect();
    tx=Math.tanh((e.clientX-r.left-r.width/2)/r.width);
    ty=Math.tanh((e.clientY-r.top-r.height*.15)/r.height);
  },{passive:true});
  const reset=()=>{tx=ty=0};
  document.documentElement.addEventListener('pointerleave',reset);
  window.addEventListener('blur',reset);
  function draw(now){
    if(!reduced.matches)frame=requestAnimationFrame(draw);
    if(last&&now-last<(compact.matches ? 39 : 30))return;
    const dt=Math.min(.05,(now-last)/1000);
    last=now;
    const ease=1-Math.exp(-10*dt);
    x+=(tx-x)*ease;y+=(ty-y)*ease;
    p.angleX=x*19;p.angleY=-y*13;p.angleZ=x*4;
    p.bodyAngleX=x*7;p.bodyAngleY=-y*4;
    p.eyeBallX=x*.8;p.eyeBallY=y*.75;
    p.breath=reduced.matches ? .5 : .5+.4*Math.sin(now/710);
    p.eyeLOpen=p.eyeROpen=reduced.matches?1:Math.min(1,Math.abs(now%4100-3200)/95);
    render(dt);
    if(!canvas.hasAttribute('data-ready'))canvas.dataset.ready='';
  }
  function refresh(){
    cancelAnimationFrame(frame);
    last=0;
    if(reduced.matches){reset();x=y=0}
    if(visible&&!document.hidden)frame=requestAnimationFrame(draw);
  }
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;refresh()}).observe(canvas);
  window.addEventListener('scroll',()=>{if(reduced.matches)refresh()},{passive:true});
  window.addEventListener('resize',refresh);
  document.addEventListener('visibilitychange',refresh);
  reduced.addEventListener('change',refresh);
  canvas.addEventListener('webglcontextlost',()=>canvas.removeAttribute('data-ready'));
}
// A studio tab can save either scene while the homepage remains open.
window.addEventListener('storage', event => {
  if ([sceneKey('day'),sceneKey('night')].includes(event.key)) location.reload();
});
const start = () => init().catch(error => console.warn('Avatar fallback',error));
if (!compact.matches) start();
else if (!navigator.connection?.saveData && !reduced.matches) {
  const schedule = () => {
    const watch = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      watch.disconnect();
      start();
    });
    watch.observe(canvas);
  };
  if ('requestIdleCallback' in window) window.requestIdleCallback(schedule, {timeout:1200});
  else requestAnimationFrame(() => requestAnimationFrame(schedule));
}
