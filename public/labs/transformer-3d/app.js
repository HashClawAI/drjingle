(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const model = WordModel;
  let example = 0, added = [], ended = false, data;
  let layer = 0, key = "X", row = 0, col = 0, labels = true;
  let timer = null, touring = false, tourPaused = false;
  const tokens = () => model.prompts[example].tokens.concat(added);
  const showToken = t => t === model.eos ? "结束标记" : t;
  const pct = p => p > 0 && p < .0001 ? "<0.01%" : (p * 100).toFixed(2) + "%";
  const scene = TensorStage.create($("viewport"),{
    onPick(i,k,r,c) { stopTour(); select(i,k,r,c); },
    onZoom(n) { $("zoom").value=n+"%"; }
  });
  function option(value,text) { const node=new Option(text,String(value));return node; }
  model.prompts.forEach((p,i)=>$("example").append(option(i,p.text+"…")));
  function setViewState(){
    const nav=$("stage-nav");
    if(!nav.childElementCount){
      data.layers.forEach((l,i)=>{
        const b=document.createElement("button");b.className="step";b.type="button";
        const index=document.createElement("span");index.className="n";index.textContent=String(i+1).padStart(2,"0");
        const name=document.createElement("span");name.className="stage-name";name.textContent=l.name;
        const en=document.createElement("small");en.textContent=l.english;name.append(en);
        const swatch=document.createElement("i");swatch.className="step-color";swatch.style.background=l.color;
        b.append(index,name,swatch);b.onclick=()=>{stopTour();select(i)};nav.append(b);
      });
    }
    Array.from(nav.children).forEach((b,i)=>{
      b.classList.toggle("active",layer===i);
      if(layer===i)b.setAttribute("aria-current","step");else b.removeAttribute("aria-current");
    });
    $("tour-fill").style.width=((layer+1)/data.layers.length*100)+"%";
  }
  function select(i,k,r,c){
    layer=i;
    const info=data.layers[i],t=info.tensors.find(x=>x.key===k)||info.tensors[0];
    const vals=t.values;key=t.key;
    const defaultCol=i===6?data.trace.predictions[0].id:0;
    row=Math.min(r??(vals.length-1),vals.length-1);col=Math.min(c??defaultCol,vals[0].length-1);
    scene.select(layer,key,row,col);setViewState();
    $("probe-kicker").textContent="STAGE "+String(i+1).padStart(2,"0")+" / 07";
    $("probe-kicker").style.color=info.color;$("probe-title").textContent=info.name;
    $("layer-desc").textContent=info.description;
    $("tensor").replaceChildren(...info.tensors.map(x=>option(x.key,x.symbol+" · "+x.label)));$("tensor").value=key;
    $("shape").textContent=vals.length+" × "+vals[0].length;
    $("row").replaceChildren(...vals.map((_,j)=>option(j,j+1)));$("row").value=row;
    $("col").replaceChildren(...vals[0].map((_,j)=>option(j,j+1)));$("col").value=col;
    const cell=vals[row][col],reading=data.inspect(layer,key,row,col);
    $("value").value=Math.abs(cell)>0&&Math.abs(cell)<.0001?cell.toExponential(4):cell.toFixed(5);
    $("cell-index").textContent=t.symbol+"["+(row+1)+", "+(col+1)+"]";
    $("equation").textContent=reading.equation;$("derivation").textContent=reading.detail;
    const grid=$("mini-grid");grid.style.setProperty("--cols",vals[0].length);
    const max=Math.max(...vals.flat().map(Math.abs),1e-10),min=Math.min(...vals.flat());
    const buttons=vals.flatMap((v,a)=>v.map((x,b)=>{
      const btn=document.createElement("button");btn.type="button";btn.dataset.r=a;btn.dataset.c=b;btn.tabIndex=a===row&&b===col?0:-1;
      btn.setAttribute("aria-label",t.symbol+" 第 "+(a+1)+" 行，第 "+(b+1)+" 列，数值 "+Number(x.toPrecision(5)));
      btn.title=btn.getAttribute("aria-label");
      const normalized=min>=0?Math.sqrt(Math.max(0,x)/max):.5+.5*x/max;
      btn.style.backgroundColor=info.color;btn.style.opacity=.24+.76*normalized;
      if(layer===2&&b>a){btn.style.background="repeating-linear-gradient(-45deg,#2c3344 0 2px,#6a607a 2px 3px)";btn.style.opacity=1}
      if(a===row&&b===col){btn.setAttribute("aria-current","true");btn.style.opacity=1}
      return btn;
    }));
    grid.replaceChildren(...buttons);
  }
  function pickCell(r,c){
    stopTour();select(layer,key,r,c);
    $("mini-grid").querySelector('[aria-current="true"]').focus({preventScroll:true});
  }
  $("mini-grid").onclick=e=>{const b=e.target.closest("button");if(b)pickCell(+b.dataset.r,+b.dataset.c)};
  $("mini-grid").onkeydown=e=>{
    const offsets={ArrowDown:[1,0],ArrowUp:[-1,0],ArrowLeft:[0,-1],ArrowRight:[0,1]};
    if(!offsets[e.key])return;e.preventDefault();
    const [dy,dx]=offsets[e.key],t=data.layers[layer].tensors.find(x=>x.key===key);
    pickCell(Math.max(0,Math.min(t.values.length-1,row+dy)),Math.max(0,Math.min(t.values[0].length-1,col+dx)));
  };
  $("tensor").onchange=()=>{stopTour();select(layer,$("tensor").value,row,col)};
  $("row").onchange=()=>{stopTour();select(layer,key,+$("row").value,col)};
  $("col").onchange=()=>{stopTour();select(layer,key,row,+$("col").value)};
  function results(message) {
    const list=tokens(),baseLength=model.prompts[example].tokens.length;
    $("token-strip").replaceChildren(...list.map((word,i)=>{const t=document.createElement("span");t.className="tok"+(i>=baseLength?" new":"");t.textContent=showToken(word);return t}));
    const atLimit=list.length>=model.info.context;
    $("result-status").textContent=message||(ended?"已选中结束标记，本次生成完成。":atLimit?"已达到 16 个词元的上下文上限。":"当前 "+list.length+" 个词元 · 每次选取概率最高的一块");
    $("generate").disabled=ended||atLimit;
    $("cand-title").textContent=ended?"停止前的候选概率":"下一词元概率";
    $("predictions").replaceChildren(...data.trace.predictions.slice(0,3).map(({token,prob})=>{
      const box=document.createElement("div");box.className="pred";const label=document.createElement("span");label.textContent=showToken(token);
      const bar=document.createElement("i"),fill=document.createElement("b");fill.style.width=prob*100+"%";bar.append(fill);
      const out=document.createElement("output");out.value=pct(prob);box.append(label,bar,out);return box;
    }));
  }
  function rebuild(i=layer) {data=SpaceTrace.build(tokens());scene.setData(data.layers);select(i);results();}
  function resetSentence(){stopTour();added=[];ended=false;rebuild(0);scene.home()}
  $("example").onchange=()=>{example=+$("example").value;resetSentence()};
  $("restart").onclick=resetSentence;
  $("generate").onclick=()=>{
    stopTour();const list=tokens();if(ended||list.length>=model.info.context)return;
    const next=data.trace.predictions[0].token;
    if(next===model.eos){ended=true;select(6);results();return}
    added.push(next);rebuild(6);
  };
  function stopTour(pause=false) {
    tourPaused=pause;
    clearTimeout(timer);timer=null;touring=false;scene.setFlow(false);
    const action=tourPaused?"继续逐层导览":"播放逐层导览";$("tour").querySelector("span").textContent=action;$("tour").setAttribute("aria-label",action);$("tour").setAttribute("aria-pressed","false");
  }
  function schedule() {
    clearTimeout(timer);
    if(!touring||document.hidden)return;
    timer=setTimeout(()=>{if(layer===data.layers.length-1){stopTour();return}select(layer+1);schedule()},4800);
  }
  $("tour").onclick=()=>{
    if(touring){stopTour(true);return}
    touring=true;if(!tourPaused){scene.home();select(0)}tourPaused=false;scene.setFlow(true);
    $("tour").querySelector("span").textContent="暂停导览";$("tour").setAttribute("aria-label","暂停导览");$("tour").setAttribute("aria-pressed","true");schedule();
  };
  document.addEventListener("visibilitychange",schedule);
  $("home").onclick=()=>scene.home();$("focus").onclick=()=>scene.focus();
  $("plus-btn").onclick=()=>scene.zoom(1.2);$("minus-btn").onclick=()=>scene.zoom(1/1.2);
  $("labels").onclick=()=>{labels=!labels;$("labels").setAttribute("aria-pressed",labels);scene.setLabels(labels)};
  $("viewport").onkeydown=e=>{
    const delta={ArrowLeft:[-10,0],ArrowRight:[10,0],ArrowUp:[0,8],ArrowDown:[0,-8]};
    if(delta[e.key]){e.preventDefault();scene.orbit(...delta[e.key])}
    else if(e.key==="+"||e.key==="="){e.preventDefault();scene.zoom(1.2)}
    else if(e.key==="-"){e.preventDefault();scene.zoom(1/1.2)}
    else if(e.key==="Home"){e.preventDefault();scene.home()}
  };
  const zoomDialog=$("zoom-dialog"),viewer=$("viewer"),placeholder=document.createComment("模型空间");
  viewer.before(placeholder);
  $("enlarge").onclick=()=>{if(zoomDialog.open){zoomDialog.close();return}zoomDialog.append(viewer);zoomDialog.showModal();$("enlarge").setAttribute("aria-label","退出放大视图");$("enlarge").title="退出放大视图"};
  zoomDialog.addEventListener("close",()=>{placeholder.after(viewer);$("enlarge").setAttribute("aria-label","放大模型空间");$("enlarge").title="放大模型空间";$("enlarge").focus({preventScroll:true})});
  const dialog=$("dialog");dialog.setAttribute("aria-labelledby","dialog-title");
  function open(title,html){$("dialog-title").textContent=title;$("dialog-text").innerHTML=html;dialog.showModal();dialog.scrollTop=0}
  $("help").onclick=()=>open("怎样探索模型",'<h3>旋转、平移与缩放</h3><p>拖动模型旋转视角，按住 Shift 拖动或用鼠标右键拖动可平移。滚动鼠标滚轮或双指捏合可缩放。「聚焦」拉近当前张量，「全景」恢复初始视角。</p><h3>检查一个数</h3><p>点击模型上的单元格，右侧显示它的行列、数值和计算过程。也可以先选计算阶段，再在热图上点选。斜线表示被因果遮罩屏蔽的位置。</p><h3>使用键盘</h3><p>按 Tab 聚焦三维画布，用方向键旋转、加减键缩放、Home 键回到全景。在右侧热图中，方向键用于移动到相邻单元格。</p><h3>跟随一次推理</h3><p>「播放逐层导览」从输入走到输出；点击任一阶段即可停下来查看。下方的「生成一个词元」将候选概率最高的一块接回输入，再计算下一轮。</p>');
  $("about").onclick=()=>open("关于这台 Transformer",'<p>这是面向中文学习者制作的三维实验台。每一张悬浮矩阵都取自浏览器内这一轮实际计算，每个格子对应一个标量。图中列出一个解码器计算块的七个阶段。</p><h3>模型规模与训练</h3><p>模型有 1,944 个参数、1 个计算层和 1 个注意力头，表示宽度为 12，前馈中间层宽度为 24。词表含 22 个词元，最多接收 16 个位置。训练语料是 81 种自编天气例句，含重复共 324 条。</p><h3>怎样读图</h3><p>颜色区分计算阶段；同一张矩阵内，亮度按该矩阵的数值范围调整。查看数值检查器可比较精确读数。为便于观察，各层间距和矩阵在空间中的尺寸经过调整。</p><p>三维交互的灵感来自 <a href="https://bbycroft.net/llm" target="_blank" rel="noopener">Brendan Bycroft 的 LLM Visualization</a>。配套推导见<a href="/labs/transformer-notes/" target="_blank" rel="noopener">中文学术讲义</a>。</p>');
  $("close").onclick=()=>dialog.close();
  [dialog,zoomDialog].forEach(d=>d.addEventListener("click",e=>{if(e.target!==d)return;const b=d.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)d.close()}));
  rebuild(location.hash==="#attention"?2:0);
})();
