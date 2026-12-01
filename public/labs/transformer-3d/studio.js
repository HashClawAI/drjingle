(() => {
  "use strict";
  const model = DenseModel;
  const $ = id => document.getElementById(id);
  const groups = ["输入","Q·K·V","注意力","残差合并","前馈","层输出","解码"];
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
    if(tourTimer)clearTimeout(tourTimer);tourState="idle";stage.setFlow(false);$("tour").textContent="▷ 导览";$("tour").setAttribute("aria-pressed","false");
  }
  function scheduleTour(){
    clearTimeout(tourTimer);
    if(tourState!=="playing"||document.hidden)return;
    tourTimer=setTimeout(()=>{if(++tourIndex>=order.length){stopTour();return}tourStep();scheduleTour()},6200);
  }
  function tourStep(){const [g,b]=order[tourIndex];block=b;inspect(preferred(g,b,head),undefined,undefined,true);}
  $("tour").onclick=()=>{
    if(tourState==="playing"){clearTimeout(tourTimer);tourState="paused";stage.setFlow(false);$("tour").textContent="▷ 继续";$("tour").setAttribute("aria-pressed","false");return}
    if(tourState!=="paused"){tourIndex=0;tourStep()}
    tourState="playing";stage.setFlow(true);$("tour").textContent="Ⅱ 暂停";$("tour").setAttribute("aria-pressed","true");scheduleTour();
  };
  document.addEventListener("visibilitychange",scheduleTour);
  function chooseGroup(g){stopTour();inspect(preferred(g,block,head),undefined,undefined,true)}
  groups.forEach((g,i)=>{
    const b=document.createElement("button");b.type="button";b.textContent=g;b.onclick=()=>chooseGroup(i);$("route").append(b);
  });
  function options(){
    const list=$("tensor");list.replaceChildren();
    for(const b of [-1,0,1]){
      const opt=document.createElement("optgroup");opt.label=b<0?"输入与输出":"Block "+(b+1);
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
    canvas.setAttribute("aria-label",chosen.name+"平面点阵，第 "+(row+1)+" 行、第 "+(col+1)+" 列。方向键选相邻数值。");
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
      el.className="token"+(i>=base?" new":"");el.textContent=t;small.textContent=model.vocab.indexOf(t);small.title="词元编号";el.append(small);return el;
    }));
    const capped=sequence.length>=model.info.context;
    $("status").textContent=ended?"模型选中了结束标记，本次续写完成。":capped?"已达到本模型的上下文长度上限。":sequence.length+" 个词元 · 小号数字为词表编号 · 每步取最高概率";
    $("generate").disabled=ended||capped;$("prob-heading").textContent=ended?"停止时的候选概率":"下一词元概率";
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
  $("param-count").textContent=model.info.parameters.toLocaleString()+" 个参数";
  const dialog=$("guide");
  $("guide-body").innerHTML='<h3>从点阵看一次乘法</h3><p>拖动旋转，按住 Shift 拖动平移，滚轮或双指缩放。点选矩阵里的一个单元，再点「聚焦张量」看细节。计算显微镜会列出生成这个数所用的操作数。对查询投影等矩阵乘法，可以逐项播放乘积的累加。</p><h3>读懂结构</h3><p>每个计算块都有 4 个注意力头；每个头分别生成自己的权重并读取值，然后拼接结果。淡紫点阵表示学得的参数，薄荷色表示当前输入产生的中间数值。屏蔽的未来位置无法参与注意力。各矩阵的显示宽度和层间距经过调整，以便并排比较。</p><h3>这次计算的范围</h3><p>英文教学模型有 2 个计算块，表示宽度 32，前馈中间层宽度 64。训练语料由 864 个不同的英文例句组成，计入重复共 3,456 条。78 个词元组成模型的词表。每个英文词或标点按这份词表编码。三维图同时展示参数与中间结果，因此点的总数随输入长度变化。数值检查器中的近似值经过舍入。</p><p>三维展示受 <a href="https://bbycroft.net/llm" target="_blank" rel="noopener">Brendan Bycroft 的 LLM Visualization</a> 启发。本页的英文模型、点阵绘制与运算检查器为独立实现。</p>';
  $("help").onclick=()=>dialog.showModal();$("close").onclick=()=>dialog.close();
  const wide=$("wide"),studio=$("studio"),anchor=document.createComment("model viewport");studio.before(anchor);
  $("expand-btn").onclick=()=>{if(wide.open){wide.close();return}wide.append(studio);wide.showModal();$("expand-btn").setAttribute("aria-label","退出放大视图");$("expand-btn").title="退出放大视图"};
  wide.addEventListener("close",()=>{anchor.after(studio);$("expand-btn").setAttribute("aria-label","放大模型空间");$("expand-btn").title="放大模型空间";$("expand-btn").focus({preventScroll:true})});
  [wide,dialog].forEach(d=>d.addEventListener("click",e=>{if(e.target!==d)return;const b=d.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)d.close()}));
  reset();
})();
