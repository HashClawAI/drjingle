/* Numerical workbench for the decoder lesson. Every displayed quantity is derived
   from the same fixed set of trained parameters. Position labels start at 1. */
(() => {
  "use strict";
  const model = globalThis.WordModel;
  const state = {
    weather: 0, position: 5, key: 0, dimension: 0, temperature: 1, mode: "greedy",
    continuation: [], ended: false, target: "雨伞", compare: 2, probe: "雨伞"
  };
  const gold = ["雨伞", "帽子", "围巾"];
  let host, chapter;
  const prompt = () => model.prompts[state.weather];
  const f = (n, d = 3) => n.toFixed(d);
  const pc = n => n === 0 ? "0%" : n < 0.0001 ? "<0.01%" : f(n*100,2)+"%";
  const signed = n => (n >= 0 ? "+" : "−") + f(Math.abs(n),2);
  const labelToken = t => t === model.eos ? "结束标记" : t;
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
    row.append(select("输入条件",model.prompts.map((p,i)=>[i,p.label]),state.weather,v=>{
      state.weather=+v;state.continuation=[];state.ended=false;state.target=gold[state.weather];
      if(state.compare===state.weather)state.compare=(state.weather+1)%model.prompts.length;
    },"weather"));
    row.append(el("span","ax-sentence",prompt().text+"…"));
    return row;
  }
  function summary(list, trace) {
    const grid=el("div","ax-metrics");
    const top=trace.predictions[0];
    [["输入序列",list.length+" 块"],["隐状态矩阵",list.length+" × 12"],["注意力矩阵",list.length+" × "+list.length],["候选词元","22 种"]].forEach(([label,value])=>{
      const tile=el("div","ax-metric");tile.append(el("span","",label),el("strong","",value));grid.append(tile);
    });
    return [grid,heading("一次前向计算的结果"),output("最高概率的下一词元是“"+labelToken(top.token)+"”，概率 "+pc(top.prob)+"。"),note("“带”在三种开头里都位于第六个位置。换一种天气，再比较预测。模型每次都使用相同的参数，改变的是输入。")];
  }
  function embeddings(list, r) {
    const i=state.position;
    const c=group();c.append(tokenSelector(list,i,"检查位置","position"));
    const rows=r.inputs[i].map((x,k)=>[k+1,f(r.embeddings[i][k]),f(r.positions[i][k]),f(x)]);
    return [chips(list),c,output("第 "+(i+1)+" 个词元是“"+list[i]+"”，词表编号为 "+r.ids[i]+"。这次查表得到 12 个数。"),
      table(["分量","词元向量 e","位置向量 p","和 e + p"],rows.slice(0,3),"输入向量的前三个分量"),
      disclosure("查看其余 9 个分量",table(["分量","e","p","e + p"],rows.slice(3),"其余输入分量")),
      note("每一行横着相加。编号用来查表，向量才参与后续运算；具体编号随词表而定。数值均由完整精度计算后再显示。")];
  }
  function qkv(list, r) {
    const i=state.position,j=state.key,visible=j<=i;
    const c=group();c.append(tokenSelector(list,i,"查询位置 i","position"),tokenSelector(list,j,"来源位置 j","key"));
    const products=r.queries[i].map((q,k)=>q*r.keys[j][k]);
    const dot=products.reduce((a,b)=>a+b,0),weight=r.attention[i][j];
    const rows=products.map((v,k)=>[k+1,f(r.queries[i][k]),f(r.keys[j][k]),f(v),f(r.values[j][k])]);
    return [c,table(["分量","qᵢ","kⱼ","两数乘积","vⱼ"],rows.slice(0,3),"查询、键和值的前三个分量"),
      disclosure("展开其余 9 项乘积",table(["分量","qᵢ","kⱼ","两数乘积","vⱼ"],rows.slice(3),"完整点积还需计入以下各项")),
      output("12 项乘积之和为 "+f(dot)+"。除以 √12，得到未加遮罩的匹配分数 "+f(r.scores[i][j])+"。"),
      note(visible ? "第 "+(i+1)+" 行中，这个来源的归一化权重为 "+pc(weight)+"。它对混合向量第一个分量的贡献约为 "+f(weight,4)+" × "+f(r.values[j][0],4)+" ≈ "+f(weight*r.values[j][0],4)+"；所有可见来源的贡献加在一起约为 "+f(r.attended[i][0],4)+"。"
        : "来源位于查询右侧。因果遮罩把它的有效分数置为负无穷，权重恰为 0，对混合向量的贡献也为 0。")];
  }
  function attention(list, r) {
    const i=state.position,c=group();c.append(tokenSelector(list,i,"高亮查询行","position"));
    const rows=r.attention.map((row,ri)=>[list[ri]+" · "+(ri+1),...row.map((a,j)=>{
      const span=el("span",j>ri?"ax-cell ax-mask":"ax-cell",j>ri?"遮罩":pc(a));
      if(j<=ri){span.style.setProperty("--ax-cell-alpha",String(.06+a*.82));if(a>.62)span.classList.add("ax-bright");}
      if(ri===i)span.classList.add("ax-active-cell");
      span.title="查询 "+(ri+1)+"，来源 "+(j+1)+"，"+(j>ri?"被遮罩，权重为零":"权重 "+f(a,6));return span;
    })]);
    const t=table(["查询 ↓ ／ 来源 →",...list.map((s,k)=>s+" · "+(k+1))],rows,"因果注意力矩阵 A；每一行独立归一化","ax-heat");
    t.querySelectorAll("tbody tr")[i].className="ax-chosen";
    const peak=r.attention[i].indexOf(Math.max(...r.attention[i]));
    return [c,t,output("第 "+(i+1)+" 行共 "+(i+1)+" 个可见位置，未取整的权重和为 1。最大权重 "+pc(r.attention[i][peak])+" 位于“"+list[peak]+"”。"),
      note("横读一行，便能看到一个位置怎样从前文聚合信息。遮罩表示结构上不可见；颜色较浅的数字仍然参与计算。")];
  }
  function residual(list,r) {
    const i=state.position,k=state.dimension,c=group();
    c.append(tokenSelector(list,i,"位置","position"),select("向量分量",Array.from({length:model.info.dModel},(_,x)=>[x,x+1]),k,v=>state.dimension=+v,"dimension"));
    const active=r.activated[i].filter(x=>x>0).length;
    const row=(name,value,meaning)=>[name,f(value,4),meaning];
    return [c,table(["计算节点","分量值","读法"],[
      row("输入 x",r.inputs[i][k],"词元表示加上位置信息"),
      row("注意力更新 u",r.projectedAttention[i][k],"加权混合经输出投影"),
      row("残差 r = x + u",r.attentionResidual[i][k],"原输入与更新相加"),
      row("LN(r)",r.normResidual[i][k],"在本位置的 12 个分量内归一化"),
      row("前馈更新 f",r.mlpUpdate[i][k],"扩至 24 维，经 ReLU，再投回 12 维"),
      row("层输出 h = r + f",r.hidden[i][k],"第二次残差相加"),
      row("最终 LN(h)",r.outputStates[i][k],"输出头读取的表示")
    ],"“"+list[i]+"”的第 "+(k+1)+" 个分量"),
    output("本位置的 24 个中间分量中，有 "+active+" 个经过 ReLU 后大于零，其余输出为零。"),
    note("表中跟踪一个分量，但矩阵乘法和层归一化都会使用同一位置的多个分量。前馈网络在每个位置应用同一组参数。")];
  }
  function generate(list) {
    const ctx=list.concat(state.continuation),r=model.run(ctx);
    const atCap=ctx.length>=model.info.context,done=atCap||state.ended;
    const slider=el("input","ax-range");slider.type="range";slider.min="0.4";slider.max="2";slider.step=".1";
    slider.value=state.temperature;slider.setAttribute("aria-label","解码温度");slider.dataset.axId="temperature";
    const val=el("output","",f(state.temperature,1));
    const sliderLabel=el("label","ax-field");sliderLabel.append(el("span","","温度 τ"),slider,val);
    const controls=group();
    controls.append(sliderLabel,select("解码策略",[["greedy","取最高概率"],["sample","按概率采样"]],state.mode,v=>state.mode=v,"mode"));
    // The range input stays mounted while dragged, retaining pointer capture and focus.
    const result=el("div","ax-generation");
    const makeTable=arr=>table(["候选词元","原始分数 z","调整后概率"],arr.map(x=>[labelToken(x.token),f(x.z),pc(x.p)]),"当前候选的输出分布");
    function updateDistribution(){
      const arr=predictions(r.logits,state.temperature);
      val.textContent=f(state.temperature,1);
      result.replaceChildren(makeTable(arr.slice(0,3)),
        disclosure("查看完整词表（22 项）",makeTable(arr)),
        note("提高温度会让概率更分散。温度为正时，原始分数的排序保持一致，因此只会影响采样的机会。"));
    }
    slider.addEventListener("input",()=>{state.temperature=+slider.value;updateDistribution();document.dispatchEvent(new Event("atlas:experiment-change"));});
    updateDistribution();
    const advance=button("生成一个词元",()=>{
      const candidates=predictions(r.logits,state.temperature);let chosen=candidates[0].token;
      if(state.mode==="sample"){
        let n=Math.random();chosen=candidates[candidates.length-1].token;
        for(const item of candidates){n-=item.p;if(n<=0){chosen=item.token;break;}}
      }
      if(chosen===model.eos)state.ended=true;else state.continuation.push(chosen);
      render(state.ended||list.length+state.continuation.length>=model.info.context?"reset":"advance");
    },"ax-btn ax-primary","advance");
    advance.disabled=done;
    const reset=button("回到原句",()=>{state.continuation=[];state.ended=false;render("advance");},"ax-btn","reset");
    const actions=group();actions.append(advance,reset);
    const sentence=el("div","ax-generated");sentence.append(el("span","",list.join("")),el("mark","",state.continuation.join("")));
    const message=state.ended?"已选到结束标记，生成停止。":atCap?"已到 16 个词元的上下文上限，生成停止。":"每按一次只选一块，选出的词元会加入下一次计算的输入。";
    if(done)return [sentence,output(message),actions];
    return [controls,sentence,result,actions,note(message)];
  }
  function training(list) {
    const seq=list.concat(state.target,"。",model.eos);
    const given=seq.slice(0,-1),targets=seq.slice(1),r=model.run(given);
    const losses=targets.map((token,i)=>{
      const p=r.positionProbabilities[i][model.vocab.indexOf(token)];
      return {token,p,loss:-Math.log(p)};
    });
    const mean=losses.reduce((s,x)=>s+x.loss,0)/losses.length;
    const c=group();c.append(select("参考句中的物品",gold.map(x=>[x,x]),state.target,v=>state.target=v,"target"));
    return [c,table(["位置","已给到的词元","下一块真值","模型给真值的概率","−ln p"],
      losses.map((x,i)=>[i+1,given[i],labelToken(x.token),pc(x.p),f(x.loss,4)]),
      "逐位置核对整句的下一词元目标"),
      output("这 "+losses.length+" 个目标的平均负对数似然为 "+f(mean,4)+" nat／词元；困惑度 exp(L) ≈ "+f(Math.exp(mean),3)+"。"),
      note("每一行都以截至该位置的参考前缀为条件。模型即使预测错了，下一行仍给它参考句里的词元，这叫教师强制。试着替换物品并比较平均损失。这里仅评估这一句，权重保持固定。")];
  }
  function compare(list,r) {
    const other=model.prompts[state.compare],s=model.run(other.tokens);
    const c=group();c.append(select("对照开头",model.prompts.flatMap((p,i)=>i===state.weather?[]:[[i,p.label]]),state.compare,v=>state.compare=+v,"compare"),
      select("跟踪候选词元",model.vocab.map(t=>[t,labelToken(t)]),state.probe,v=>state.probe=v,"probe"));
    const id=model.vocab.indexOf(state.probe),i=list.length-1;
    const records=[[prompt(),r],[other,s]].map(([x,y])=>({x,y,prob:y.positionProbabilities[i][id]}));
    const diff=(records[1].prob-records[0].prob)*100;
    return [c,table(["首词元","“带”分给首位的注意力","P（"+labelToken(state.probe)+"｜前文）"],records.map(a=>[a.x.label,pc(a.y.attention[i][0]),pc(a.prob)]),"同一模型、同一后缀，只替换开头的天气"),
      output("把“"+prompt().label+"”换成“"+other.label+"”，候选“"+labelToken(state.probe)+"”的概率变化为 "+signed(diff)+" 个百分点。"),
      note("第二列衡量单个注意力头从首位取值的比例。第三列经过值向量、残差、前馈网络及输出头等后续计算。这个差值检验整个模型对输入替换的响应，单个注意力系数不足以给出相同的解释。")];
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
