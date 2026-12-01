/* Numerical workbench for the decoder lesson. Every displayed quantity is derived
   from the same fixed set of trained parameters. Position labels start at 1. */
(() => {
  "use strict";
  const model = globalThis.WordModel;
  const state = {
    weather: 0, position: 5, key: 0, dimension: 0, temperature: 1, mode: "greedy",
    continuation: [], ended: false, target: "umbrella", compare: 2, probe: "umbrella"
  };
  const gold = ["umbrella", "hat", "scarf"];
  let host, chapter;
  const prompt = () => model.prompts[state.weather];
  const f = (n, d = 3) => n.toFixed(d);
  const pc = n => n === 0 ? "0%" : n < 0.0001 ? "<0.01%" : f(n*100,2)+"%";
  const signed = n => (n >= 0 ? "+" : "−") + f(Math.abs(n),2);
  const labelToken = t => t === model.eos ? "end token" : t;
  function el(tag, cls, value) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (value !== undefined) node.textContent = value;
    return node;
  }
  const note = s => el("p", "ax-note", s);
  const heading = s => el("h4", "ax-h", s);
  const output = s => { const n=el("div","ax-out",s);n.setAttribute("role","status");return n; };
  const group = () => el("div", "ax-controls");
  function button(name, onClick, cls = "ax-btn", id = "") {
    const b=el("button",cls,name); b.type="button"; if(id) b.dataset.axId=id;
    b.addEventListener("click",onClick);return b;
  }
  function select(name, options, val, onChange, id) {
    const wrapper=el("label","ax-field");wrapper.append(el("span","",name));
    const s=el("select","ax-select");s.dataset.axId=id;
    options.forEach(([v,txt])=>{const o=el("option","",txt);o.value=v;s.append(o);});
    s.value=val;
    s.addEventListener("change",()=>{onChange(s.value);render(id);});
    wrapper.append(s);return wrapper;
  }
  function tokenSelector(list, current, label, field) {
    return select(label, list.map((t,i)=>[i,(i+1)+" · "+t]),current,v=>state[field]=+v,field);
  }
  function table(headers, rows, description, classes = "") {
    const scroll=el("div","ax-scroll"),t=el("table","ax-table "+classes);
    t.append(el("caption","",description));
    const h=t.createTHead().insertRow();
    headers.forEach(title=>{const th=el("th","",title);th.scope="col";h.append(th);});
    const body=t.createTBody();
    rows.forEach(cells=>{const tr=body.insertRow();cells.forEach((v,i)=>{
      const c=el(i===0?"th":"td");if(i===0)c.scope="row";
      if(v instanceof Node)c.append(v);else c.textContent=String(v);tr.append(c);
    });});
    scroll.append(t);return scroll;
  }
  function disclosure(title, content) {
    const d=el("details","ax-details");d.append(el("summary","",title),content);return d;
  }
  function chips(tokens) {
    const row=el("div","ax-chips");tokens.forEach(t=>row.append(el("span","ax-chip",labelToken(t))));return row;
  }
  function predictions(logits, temperature) {
    return model.softmax(logits.map(x=>x/temperature)).map((p,id)=>({p,id,token:model.vocab[id],z:logits[id]})).sort((a,b)=>b.p-a.p);
  }
  function weatherControls() {
    const row=group();
    row.append(select("Weather prompt",model.prompts.map((p,i)=>[i,p.label]),state.weather,v=>{
      state.weather=+v;state.continuation=[];state.ended=false;state.target=gold[state.weather];
      if(state.compare===state.weather)state.compare=(state.weather+1)%model.prompts.length;
    },"weather"));
    row.append(el("span","ax-sentence",prompt().text+"…"));
    return row;
  }
  function summary(list, trace) {
    const grid=el("div","ax-metrics");
    const top=trace.predictions[0];
    [["Input sequence",list.length+" tokens"],["Hidden states",list.length+" × 12"],["Attention matrix",list.length+" × "+list.length],["Vocabulary","22 entries"]].forEach(([label,value])=>{
      const tile=el("div","ax-metric");tile.append(el("span","",label),el("strong","",value));grid.append(tile);
    });
    return [grid,heading("One forward pass"),output("The most likely next token is “"+labelToken(top.token)+",” with probability "+pc(top.prob)+"."),note("“Bring” occupies position six in all three prompts. Switch the weather and compare the predictions. Each run uses the same parameters.")];
  }
  function embeddings(list, r) {
    const i=state.position;
    const c=group();c.append(tokenSelector(list,i,"Inspect position","position"));
    const rows=r.inputs[i].map((x,k)=>[k+1,f(r.embeddings[i][k]),f(r.positions[i][k]),f(x)]);
    return [chips(list),c,output("Position "+(i+1)+" contains “"+list[i]+",” with vocabulary ID "+r.ids[i]+". The lookup returns 12 numbers."),
      table(["Coordinate","Token embedding e","Position embedding p","Sum e + p"],rows.slice(0,3),"First three coordinates of the input"),
      disclosure("Show the remaining nine coordinates",table(["Coordinate","e","p","e + p"],rows.slice(3),"Remaining input coordinates")),
      note("Add across each row. The ID selects an embedding. Its coordinates participate in later calculations. IDs depend on the vocabulary. The model computes with full precision before rounding for display.")];
  }
  function qkv(list, r) {
    const i=state.position,j=state.key,visible=j<=i;
    const c=group();c.append(tokenSelector(list,i,"Query position i","position"),tokenSelector(list,j,"Source position j","key"));
    const products=r.queries[i].map((q,k)=>q*r.keys[j][k]);
    const dot=products.reduce((a,b)=>a+b,0),weight=r.attention[i][j];
    const rows=products.map((v,k)=>[k+1,f(r.queries[i][k]),f(r.keys[j][k]),f(v),f(r.values[j][k])]);
    return [c,table(["Coordinate","qᵢ","kⱼ","Product","vⱼ"],rows.slice(0,3),"First three coordinates of the query, key and value"),
      disclosure("Show the remaining nine products",table(["Coordinate","qᵢ","kⱼ","Product","vⱼ"],rows.slice(3),"Remaining terms in the dot product")),
      output("The 12 products sum to "+f(dot)+". Dividing by √12 gives an unmasked score of "+f(r.scores[i][j])+"."),
      note(visible ? "Position "+(i+1)+" assigns this source a normalized weight of "+pc(weight)+". Its contribution to the first coordinate of the mixture is approximately "+f(weight,4)+" × "+f(r.values[j][0],4)+" ≈ "+f(weight*r.values[j][0],4)+". Summing over all visible sources gives approximately "+f(r.attended[i][0],4)+"."
        : "This source lies to the right of the query. Its masked score is negative infinity, giving it zero weight and zero contribution to the mixture.")];
  }
  function attention(list, r) {
    const i=state.position,c=group();c.append(tokenSelector(list,i,"Highlight query row","position"));
    const rows=r.attention.map((row,ri)=>[list[ri]+" · "+(ri+1),...row.map((a,j)=>{
      const span=el("span",j>ri?"ax-cell ax-mask":"ax-cell",j>ri?"Masked":pc(a));
      if(j<=ri){span.style.setProperty("--ax-cell-alpha",String(.06+a*.82));if(a>.62)span.classList.add("ax-bright");}
      if(ri===i)span.classList.add("ax-active-cell");
      span.title="Query "+(ri+1)+", source "+(j+1)+", "+(j>ri?"masked, zero weight":"weight "+f(a,6));return span;
    })]);
    const t=table(["Query ↓ / Source →",...list.map((s,k)=>s+" · "+(k+1))],rows,"Causal attention A, normalized independently by row","ax-heat");
    t.querySelectorAll("tbody tr")[i].className="ax-chosen";
    const peak=r.attention[i].indexOf(Math.max(...r.attention[i]));
    return [c,t,output("Position "+(i+1)+" has "+(i+1)+" visible positions. Their unrounded weights sum to 1. The largest weight, "+pc(r.attention[i][peak])+", belongs to “"+list[peak]+".”"),
      note("Read across a row to see how a position gathers information. Masked cells are inaccessible. Lightly shaded visible cells still participate in the calculation.")];
  }
  function residual(list,r) {
    const i=state.position,k=state.dimension,c=group();
    c.append(tokenSelector(list,i,"Position","position"),select("Coordinate",Array.from({length:model.info.dModel},(_,x)=>[x,x+1]),k,v=>state.dimension=+v,"dimension"));
    const active=r.activated[i].filter(x=>x>0).length;
    const row=(name,value,meaning)=>[name,f(value,4),meaning];
    return [c,table(["Operation","Value","Interpretation"],[
      row("Input x",r.inputs[i][k],"Token and position embeddings added"),
      row("Attention update u",r.projectedAttention[i][k],"Weighted mixture after output projection"),
      row("Residual r = x + u",r.attentionResidual[i][k],"Add the update to the input"),
      row("LN(r)",r.normResidual[i][k],"Normalize across this position’s 12 coordinates"),
      row("Feed-forward update f",r.mlpUpdate[i][k],"Expand to 24, apply ReLU, project to 12"),
      row("Block output h = r + f",r.hidden[i][k],"Second residual addition"),
      row("Final LN(h)",r.outputStates[i][k],"Representation read by the output head")
    ],"“"+list[i]+"” · coordinate "+(k+1)+" of 12"),
    output("Of 24 intermediate coordinates at this position, "+active+" are positive after ReLU. The others are zero."),
    note("The table follows one coordinate. Matrix multiplication and LayerNorm use several coordinates at the same position. Every position shares the feed-forward parameters.")];
  }
  function generate(list) {
    const ctx=list.concat(state.continuation),r=model.run(ctx);
    const atCap=ctx.length>=model.info.context,done=atCap||state.ended;
    const slider=el("input","ax-range");slider.type="range";slider.min="0.4";slider.max="2";slider.step=".1";
    slider.value=state.temperature;slider.setAttribute("aria-label","Decoding temperature");slider.dataset.axId="temperature";
    const val=el("output","",f(state.temperature,1));
    const sliderLabel=el("label","ax-field");sliderLabel.append(el("span","","Temperature τ"),slider,val);
    const controls=group();
    controls.append(sliderLabel,select("Decoding rule",[["greedy","Greedy"],["sample","Sample"]],state.mode,v=>state.mode=v,"mode"));
    // The range input stays mounted while dragged, retaining pointer capture and focus.
    const result=el("div","ax-generation");
    const makeTable=arr=>table(["Vocabulary","Raw logit z","Adjusted probability"],arr.map(x=>[labelToken(x.token),f(x.z),pc(x.p)]),"Current output distribution");
    function updateDistribution(){
      const arr=predictions(r.logits,state.temperature);
      val.textContent=f(state.temperature,1);
      result.replaceChildren(makeTable(arr.slice(0,3)),
        disclosure("Show the full vocabulary (22 entries)",makeTable(arr)),
        note("Raising the temperature spreads probability across candidates. Positive temperatures preserve the ranking and change the odds when sampling."));
    }
    slider.addEventListener("input",()=>{state.temperature=+slider.value;updateDistribution();document.dispatchEvent(new Event("atlas:experiment-change"));});
    updateDistribution();
    const advance=button("Generate one token",()=>{
      const candidates=predictions(r.logits,state.temperature);let chosen=candidates[0].token;
      if(state.mode==="sample"){
        let n=Math.random();chosen=candidates[candidates.length-1].token;
        for(const item of candidates){n-=item.p;if(n<=0){chosen=item.token;break;}}
      }
      if(chosen===model.eos)state.ended=true;else state.continuation.push(chosen);
      render(state.ended||list.length+state.continuation.length>=model.info.context?"reset":"advance");
    },"ax-btn ax-primary","advance");
    advance.disabled=done;
    const reset=button("Reset prompt",()=>{state.continuation=[];state.ended=false;render("advance");},"ax-btn","reset");
    const actions=group();actions.append(advance,reset);
    const sentence=el("div","ax-generated");sentence.append(el("span","",list.join(" / ")),el("mark","",state.continuation.length ? " / " + state.continuation.join(" / ") : ""));
    const message=state.ended?"The model selected the end token. Generation has stopped.":atCap?"The sequence reached the 16-token context limit. Generation has stopped.":"Each click selects one token and adds it to the input for the next prediction.";
    if(done)return [sentence,output(message),actions];
    return [controls,sentence,result,actions,note(message)];
  }
  function training(list) {
    const seq=list.concat(state.target,".",model.eos);
    const given=seq.slice(0,-1),targets=seq.slice(1),r=model.run(given);
    const losses=targets.map((token,i)=>{
      const p=r.positionProbabilities[i][model.vocab.indexOf(token)];
      return {token,p,loss:-Math.log(p)};
    });
    const mean=losses.reduce((s,x)=>s+x.loss,0)/losses.length;
    const c=group();c.append(select("Object in the reference",gold.map(x=>[x,x]),state.target,v=>state.target=v,"target"));
    return [c,table(["Position","Input token","Observed next token","Probability of target","−ln p"],
      losses.map((x,i)=>[i+1,given[i],labelToken(x.token),pc(x.p),f(x.loss,4)]),
      "Check the next-token target at each position"),
      output("Across "+losses.length+" targets, the mean negative log-likelihood is "+f(mean,4)+" nats/token. Perplexity exp(L) ≈ "+f(Math.exp(mean),3)+"."),
      note("Each row conditions on the reference prefix up to that position. Even after an incorrect prediction, the next row receives the reference token. This is teacher forcing. Change the object and compare the mean loss. Only this sentence is evaluated, with weights held fixed.")];
  }
  function compare(list,r) {
    const other=model.prompts[state.compare],s=model.run(other.tokens);
    const c=group();c.append(select("Comparison prompt",model.prompts.flatMap((p,i)=>i===state.weather?[]:[[i,p.label]]),state.compare,v=>state.compare=+v,"compare"),
      select("Candidate to track",model.vocab.map(t=>[t,labelToken(t)]),state.probe,v=>state.probe=v,"probe"));
    const id=model.vocab.indexOf(state.probe),i=list.length-1;
    const records=[[prompt(),r],[other,s]].map(([x,y])=>({x,y,prob:y.positionProbabilities[i][id]}));
    const diff=(records[1].prob-records[0].prob)*100;
    return [c,table(["First token","Attention from “bring” to position 1","P("+labelToken(state.probe)+" | prefix)"],records.map(a=>[a.x.label,pc(a.y.attention[i][0]),pc(a.prob)]),"Same model and suffix, with only the weather changed"),
      output("Replacing “"+prompt().label+"” with “"+other.label+"” changes the probability of “"+labelToken(state.probe)+"” by "+signed(diff)+" percentage points."),
      note("Column two gives the proportion of this head’s read assigned to the first position. Column three includes the effects of values, residuals, the feed-forward network and the output head. The change in probability measures the whole model’s response to the substitution.")];
  }
  const panels=[summary,embeddings,qkv,attention,residual,generate,training,compare];
  function render(focusId) {
    const list=model.tokenize(prompt().text),r=model.run(list);
    const root=el("div","ax-lab");
    root.append(weatherControls(),...panels[chapter](list,r));
    host.replaceChildren(root);
    document.dispatchEvent(new Event("atlas:experiment-change"));
    if(focusId)root.querySelector('[data-ax-id="'+focusId+'"]')?.focus({preventScroll:true});
  }
  globalThis.AtlasExperiments={
    getState() { return {...state, continuation:[...state.continuation]}; },
    mount(element,chapterIndex) {
      if(!element||!Number.isInteger(chapterIndex)||!panels[chapterIndex])throw new Error("Invalid experiment mount");
      host=element;chapter=chapterIndex;render();
    }
  };
})();
