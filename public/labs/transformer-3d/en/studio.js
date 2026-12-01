(() => {
  "use strict";
  const model = DenseModel;
  const $ = id => document.getElementById(id);
  const groups = ["Input","Q·K·V","Attention","Residual","FFN","Block output","Decode"];
  const colors={weight:"#bbacf2",activation:"#a9e9c4",attention:"#edb88e",output:"#9ec8ed"};
  const preferred = (g,b,h) => ["input","b"+b+".q","b"+b+".h"+h+".attn","b"+b+".residual","b"+b+".relu","b"+b+".out","prob"][g];
  let promptIndex=0,sequence=[],ended=false,result,nodes,nodeById,chosen,row=0,col=0,block=0,head=0,ranked;
  let showLabels=true,tourState="idle",tourIndex=0,tourTimer;
  const order=[[0,0],...[0,1].flatMap(b=>[1,2,3,4,5].map(g=>[g,b])),[6,1]];
  const stage=DenseStage.create($("scene"),{
    onPick(id,r,c){stopTour();inspect(id,r,c,false)},
    onZoom(p){$("zoom-level").value=Math.round(p)+"%"}
  });
  const viewToken=t=>t===model.eos?"EOS":t;
  const percent=x=>x>0&&x<.0001?"<0.01%":(100*x).toFixed(2)+"%";
  const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
  function stopTour(){
    if(tourTimer)clearTimeout(tourTimer);tourState="idle";stage.setFlow(false);$("tour").textContent="▷ Tour";$("tour").setAttribute("aria-pressed","false");
  }
  function scheduleTour(){
    clearTimeout(tourTimer);
    if(tourState!=="playing"||document.hidden)return;
    tourTimer=setTimeout(()=>{if(++tourIndex>=order.length){stopTour();return}tourStep();scheduleTour()},6200);
  }
  function tourStep(){const [g,b]=order[tourIndex];block=b;inspect(preferred(g,b,head),undefined,undefined,true);}
  $("tour").onclick=()=>{
    if(tourState==="playing"){clearTimeout(tourTimer);tourState="paused";stage.setFlow(false);$("tour").textContent="▷ Resume";$("tour").setAttribute("aria-pressed","false");return}
    if(tourState!=="paused"){tourIndex=0;tourStep()}
    tourState="playing";stage.setFlow(true);$("tour").textContent="Ⅱ Pause";$("tour").setAttribute("aria-pressed","true");scheduleTour();
  };
  document.addEventListener("visibilitychange",scheduleTour);
  function chooseGroup(g){stopTour();inspect(preferred(g,block,head),undefined,undefined,true)}
  groups.forEach((g,i)=>{
    const b=document.createElement("button");b.type="button";b.textContent=g;b.onclick=()=>chooseGroup(i);$("route").append(b);
  });
  function options(){
    const list=$("tensor");list.replaceChildren();
    for(const b of [-1,0,1]){
      const opt=document.createElement("optgroup");opt.label=b<0?"Input and output":"Block "+(b+1);
      nodes.filter(n=>n.block===b).forEach(n=>{opt.append(new Option(n.name+" · "+n.symbol,n.id))});
      if(opt.children.length)list.append(opt);
    }
  }
  function inspect(id,r,c,fly=false){
    const n=nodeById.get(id);if(!n)return;
    MicroProbe.unmount($("micro"));
    chosen=n;if(n.block>=0)block=n.block;if(n.head>=0)head=n.head;
    const rows=n.values.length,cols=n.values[0].length;
    const defaultRow=n.kind==="weight"?0:rows-1;
    row=clamp(Number.isInteger(r)?r:defaultRow,0,rows-1);
    col=clamp(Number.isInteger(c)?c:(n.id==="prob"?ranked[0].id:0),0,cols-1);
    $("row").max=rows;$("col").max=cols;$("row").value=row+1;$("col").value=col+1;
    $("tensor").value=n.id;$("block").value=block;$("head").value=head;
    $("node-shape").textContent=rows+" × "+cols;
    $("node-name").textContent=n.name;$("node-symbol").textContent=n.symbol;
    $("keylamp").style.background=colors[n.kind]||colors.activation;
    $("coord-hint").textContent=n.id==="prob"?viewToken(model.vocab[col]):(n.kind!=="weight"&&rows===sequence.length?viewToken(sequence[row]):"");
    Array.from($("route").children).forEach((btn,i)=>{if(i===n.group)btn.setAttribute("aria-current","step");else btn.removeAttribute("aria-current")});
    const inspection=result.inspect(n.id,row,col);
    stage.select(n.id,row,col,inspection.sources||[]);
    if(fly)stage.focus(n.id);
    drawHeat();
    MicroProbe.mount($("micro"),{node:n,row,col,inspection,onSource(a,b){stage.select(n.id,row,col,a||b?[a,b].filter(Boolean):(inspection.sources||[]))}});
  }
  function drawHeat(){
    if(!chosen)return;
    const canvas=$("heat"),bounds=canvas.getBoundingClientRect();if(!bounds.width||!bounds.height)return;
    const dpr=Math.min(3,devicePixelRatio||1);canvas.width=Math.round(bounds.width*dpr);canvas.height=Math.round(bounds.height*dpr);
    const ctx=canvas.getContext("2d"),w=canvas.width/dpr,h=canvas.height/dpr;ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
    const v=chosen.values,rows=v.length,cols=v[0].length,cellW=w/cols,cellH=h/rows;
    let lo=Infinity,hi=-Infinity;for(const line of v)for(const val of line)if(Number.isFinite(val)){lo=Math.min(lo,val);hi=Math.max(hi,val)}
    ctx.fillStyle=colors[chosen.kind]||colors.activation;
    v.forEach((line,i)=>line.forEach((x,j)=>{
      if(!Number.isFinite(x))return;
      if(chosen.id.endsWith(".attn")&&j>i)return;
      const power=hi===lo?.6:Math.sqrt(clamp((x-lo)/(hi-lo),0,1));
      ctx.globalAlpha=.16+.84*power;
      const inset=Math.min(.7,cellW*.09,cellH*.09);
      ctx.fillRect(j*cellW+inset,i*cellH+inset,Math.max(.5,cellW-2*inset),Math.max(.5,cellH-2*inset));
    }));
    ctx.globalAlpha=1;ctx.strokeStyle="#fff4c9";ctx.lineWidth=1.8;
    ctx.strokeRect(col*cellW+.9,row*cellH+.9,Math.max(1,cellW-1.8),Math.max(1,cellH-1.8));
    canvas.setAttribute("aria-label",chosen.name+" grid, row "+(row+1)+", column "+(col+1)+". Use the arrow keys to inspect neighboring cells.");
  }
  new ResizeObserver(drawHeat).observe($("heat"));
  $("heat").onclick=e=>{const b=$("heat").getBoundingClientRect();stopTour();inspect(chosen.id,Math.floor((e.clientY-b.top)*chosen.values.length/b.height),Math.floor((e.clientX-b.left)*chosen.values[0].length/b.width));};
  const arrows={ArrowLeft:[0,-1],ArrowRight:[0,1],ArrowUp:[-1,0],ArrowDown:[1,0]};
  $("heat").onkeydown=e=>{const a=arrows[e.key];if(a){e.preventDefault();stopTour();inspect(chosen.id,row+a[0],col+a[1])}};
  $("row").onchange=()=>{stopTour();inspect(chosen.id,Math.round(Number($("row").value)||1)-1,col)};
  $("col").onchange=()=>{stopTour();inspect(chosen.id,row,Math.round(Number($("col").value)||1)-1)};
  $("tensor").onchange=()=>{stopTour();inspect($("tensor").value,undefined,undefined,true)};
  $("block").onchange=()=>{stopTour();block=Number($("block").value);const next=chosen.block>=0?chosen.id.replace(/^b\d/,"b"+block):preferred(1,block,head);inspect(next,row,col,true)};
  $("head").onchange=()=>{stopTour();head=Number($("head").value);const next=chosen.head>=0?chosen.id.replace(/\.h\d+\./,".h"+head+"."):preferred(2,block,head);inspect(next,row,col,true)};
  $("home").onclick=()=>stage.home();$("focus").onclick=()=>stage.focus(chosen.id);$("out").onclick=()=>stage.zoom(1/1.25);$("in").onclick=()=>stage.zoom(1.25);
  $("toggle-labels").onclick=()=>{showLabels=!showLabels;stage.setLabels(showLabels);$("toggle-labels").setAttribute("aria-pressed",String(showLabels))};
  $("scene").onkeydown=e=>{
    const a=arrows[e.key];if(a){e.preventDefault();stage.orbit(a[1]*11,-a[0]*9)}
    else if(e.key==="+"||e.key==="="){e.preventDefault();stage.zoom(1.25)}
    else if(e.key==="-"){e.preventDefault();stage.zoom(.8)}
    else if(e.key==="Home"){e.preventDefault();stage.home()}
  };
  function showPrediction(){
    const base=model.prompts[promptIndex].tokens.length;
    $("tokens").replaceChildren(...sequence.map((t,i)=>{
      const el=document.createElement("span"),small=document.createElement("small");
      el.className="token"+(i>=base?" new":"");el.textContent=t;small.textContent=model.vocab.indexOf(t);small.title="Token ID";el.append(small);return el;
    }));
    const capped=sequence.length>=model.info.context;
    $("status").textContent=ended?"End token selected. Generation is complete.":capped?"The model has reached its context limit.":sequence.length+" tokens · small numbers are vocabulary IDs · greedy decoding";
    $("generate").disabled=ended||capped;$("prob-heading").textContent=ended?"Probabilities at stopping":"Next-token probabilities";
    $("probs").replaceChildren(...ranked.slice(0,3).map(({id,p})=>{
      const el=document.createElement("div"),name=document.createElement("span"),bar=document.createElement("div"),fill=document.createElement("i"),value=document.createElement("span");
      el.className="probrow";name.textContent=viewToken(model.vocab[id]);bar.className="track";fill.style.width=(p*100)+"%";bar.append(fill);value.textContent=percent(p);el.append(name,bar,value);return el;
    }));
  }
  function compute(which){
    result=model.run(sequence);nodes=result.nodes;nodeById=new Map(nodes.map(n=>[n.id,n]));
    ranked=nodeById.get("prob").values[0].map((p,id)=>({p,id})).sort((a,b)=>b.p-a.p);
    stage.setData(nodes);options();inspect(which);showPrediction();
  }
  function reset(){stopTour();sequence=model.prompts[promptIndex].tokens.slice();ended=false;block=0;head=0;compute(location.hash==="#attention"?"b0.h0.attn":"b0.q");stage.home()}
  model.prompts.forEach((p,i)=>$("prompt").append(new Option(p.text,i)));
  $("prompt").onchange=()=>{promptIndex=Number($("prompt").value);reset()};$("reset").onclick=reset;
  $("generate").onclick=()=>{stopTour();if(ended||sequence.length>=model.info.context)return;const next=model.vocab[ranked[0].id];if(next===model.eos){ended=true;inspect("prob");showPrediction();return}sequence.push(next);compute("prob")};
  $("param-count").textContent=model.info.parameters.toLocaleString()+" parameters";
  const dialog=$("guide");
  $("guide-body").innerHTML='<h3>Inspect a multiplication</h3><p>Drag to rotate, Shift-drag to pan, and scroll or pinch to zoom. Select a matrix cell and use “Focus tensor” to bring it closer. The microscope shows the operands behind that number. For a matrix product such as the query projection, play the terms to watch the partial sum build.</p><h3>Read the structure</h3><p>Each block contains four attention heads. Each head computes its own weights and reads values before their outputs are concatenated. Lavender grids represent learned parameters and mint grids show intermediate activations. Masked future positions receive zero attention. Display widths and spacing are adjusted for legibility.</p><h3>About the model</h3><p>This English teaching model has two blocks, width 32 and feed-forward width 64. It was trained on 864 distinct English sentences, or 3,456 examples with repetitions. Its vocabulary contains 78 tokens for words, punctuation and the end marker. The scene includes both parameters and intermediate results, so the cell count depends on input length. Inspector values are rounded for display.</p><p>The 3D presentation was inspired by <a href="https://bbycroft.net/llm" target="_blank" rel="noopener">Brendan Bycroft’s LLM Visualization</a>. The English model, tensor renderer and arithmetic inspector were developed independently.</p>';
  $("help").onclick=()=>dialog.showModal();$("close").onclick=()=>dialog.close();
  const wide=$("wide"),studio=$("studio"),anchor=document.createComment("model viewport");studio.before(anchor);
  $("expand-btn").onclick=()=>{if(wide.open){wide.close();return}wide.append(studio);wide.showModal();$("expand-btn").setAttribute("aria-label","Exit expanded view");$("expand-btn").title="Exit expanded view"};
  wide.addEventListener("close",()=>{anchor.after(studio);$("expand-btn").setAttribute("aria-label","Expand model view");$("expand-btn").title="Expand model view";$("expand-btn").focus({preventScroll:true})});
  [wide,dialog].forEach(d=>d.addEventListener("click",e=>{if(e.target!==d)return;const b=d.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)d.close()}));
  reset();
})();
