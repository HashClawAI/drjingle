(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const model = WordModel;
  let example = 0, added = [], ended = false, data;
  let layer = 0, key = "X", row = 0, col = 0, labels = true;
  let timer = null, touring = false, tourPaused = false;
  const tokens = () => model.prompts[example].tokens.concat(added);
  const showToken = t => t === model.eos ? "end token" : t;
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
      btn.setAttribute("aria-label",t.symbol+" Position "+(a+1)+", column "+(b+1)+", value "+Number(x.toPrecision(5)));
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
    $("result-status").textContent=message||(ended?"End token selected. Generation is complete.":atLimit?"The sequence has reached the 16-token context limit.":"Sequence: "+list.length+" tokens · greedy decoding");
    $("generate").disabled=ended||atLimit;
    $("cand-title").textContent=ended?"Probabilities before stopping":"Next-token probabilities";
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
    const action=tourPaused?"Resume guided tour":"Play guided tour";$("tour").querySelector("span").textContent=action;$("tour").setAttribute("aria-label",action);$("tour").setAttribute("aria-pressed","false");
  }
  function schedule() {
    clearTimeout(timer);
    if(!touring||document.hidden)return;
    timer=setTimeout(()=>{if(layer===data.layers.length-1){stopTour();return}select(layer+1);schedule()},4800);
  }
  $("tour").onclick=()=>{
    if(touring){stopTour(true);return}
    touring=true;if(!tourPaused){scene.home();select(0)}tourPaused=false;scene.setFlow(true);
    $("tour").querySelector("span").textContent="Pause tour";$("tour").setAttribute("aria-label","Pause tour");$("tour").setAttribute("aria-pressed","true");schedule();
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
  const zoomDialog=$("zoom-dialog"),viewer=$("viewer"),placeholder=document.createComment("Model space");
  viewer.before(placeholder);
  $("enlarge").onclick=()=>{if(zoomDialog.open){zoomDialog.close();return}zoomDialog.append(viewer);zoomDialog.showModal();$("enlarge").setAttribute("aria-label","Exit expanded view");$("enlarge").title="Exit expanded view"};
  zoomDialog.addEventListener("close",()=>{placeholder.after(viewer);$("enlarge").setAttribute("aria-label","Expand model view");$("enlarge").title="Expand model view";$("enlarge").focus({preventScroll:true})});
  const dialog=$("dialog");dialog.setAttribute("aria-labelledby","dialog-title");
  function open(title,html){$("dialog-title").textContent=title;$("dialog-text").innerHTML=html;dialog.showModal();dialog.scrollTop=0}
  $("help").onclick=()=>open("Explore the model",'<h3>Rotate, pan and zoom</h3><p>Drag to rotate. Shift-drag or right-drag to pan. Scroll or pinch to zoom. Focus moves the camera to the current tensor, and Overview restores the starting view.</p><h3>Inspect one number</h3><p>Click a model cell to see its row, column, value and calculation. You can also choose a stage, then select a cell on its heatmap. Hatching marks positions hidden by the causal mask.</p><h3>Keyboard controls</h3><p>Tab to the 3D canvas. Use arrow keys to rotate, plus and minus to zoom, and Home to restore the overview. In the heatmap, arrow keys move to adjacent cells.</p><h3>Follow a prediction</h3><p>Play the guided tour to move from input to output. Select any stage to pause and inspect it. Generate one token appends the most likely candidate and computes the next distribution.</p>');
  $("about").onclick=()=>open("About this Transformer",'<p>Each floating matrix comes from the current forward pass in your browser. Each cell holds one scalar. The scene follows seven stages through a single decoder block. English glosses identify the original Chinese tokens.</p><h3>Model size and training</h3><p>This model has 1,944 parameters, one block and one head, with representation width 12 and feed-forward width 24. It has 22 vocabulary entries and accepts up to 16 positions. Training used 81 distinct Chinese weather sentences, repeated to give 324 examples.</p><h3>Reading the scene</h3><p>Colors identify stages. Brightness varies with the range of values inside each matrix. Use the inspector for numerical comparisons. Layer spacing and matrix dimensions in the scene are adjusted for readability.</p><p>The 3D interaction was inspired by <a href="https://bbycroft.net/llm" target="_blank" rel="noopener">Brendan Bycroft’s LLM Visualization</a>. The accompanying derivations are in the<a href="/labs/transformer-notes/en/" target="_blank" rel="noopener">Interactive Transformer Notes</a>.</p>');
  $("close").onclick=()=>dialog.close();
  [dialog,zoomDialog].forEach(d=>d.addEventListener("click",e=>{if(e.target!==d)return;const b=d.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)d.close()}));
  rebuild(location.hash==="#attention"?2:0);
})();
