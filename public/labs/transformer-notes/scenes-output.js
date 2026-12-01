/* Model-trace animations for the four chapters following causal attention. */
(() => {
  "use strict";
  const M = globalThis.WordModel;
  const purple = "#6451a2", pale = "#e9e4f5", ink = "#393349", green = "#427b71", gold = "#ae7548";
  const clean = x => x === M.eos ? "结束" : x;
  const pct = x => x > 0 && x < 0.0001 ? "<0.01%" : (x*100).toFixed(2)+"%";
  const num = x => x.toFixed(3);
  const clamp = x => Math.max(0,Math.min(1,x));
  const ease = x => { const a=clamp(x); return a*a*(3-2*a); };
  function label(g,x,y,txt,opts={}) {g.text(x,y,txt,{color:ink,...opts});}
  function badge(g,x,y,w,txt,fill=pale,edge="#c4badb") {
    g.rect(x,y,w,29,fill,edge,5);
    label(g,x+w/2,y+19,txt,{align:"center",bold:true,size:13});
  }
  function signal(g,points,t,color=purple) {
    g.line(points,"#b7abc9",1.4);
    const lens=points.slice(1).map((p,i)=>Math.hypot(p[0]-points[i][0],p[1]-points[i][1]));
    let distance=clamp(t)*lens.reduce((a,b)=>a+b,0);
    for(let i=0;i<lens.length;i++){
      if(distance<=lens[i]||i===lens.length-1){
        const d=clamp(distance/(lens[i]||1)),p=points[i],q=points[i+1];
        g.dot(p[0]+d*(q[0]-p[0]),p[1]+d*(q[1]-p[1]),4,color);return;
      }
      distance-=lens[i];
    }
  }
  function vector(g,x,y,width,values,t,active=-1) {
    const scale=Math.max(.01,...values.map(Math.abs)),cell=width/values.length;
    g.line([[x,y],[x+width,y]],"#b8b0c7");
    values.forEach((v,j)=>{
      const height=(v/scale)*22*ease(t);
      if(Math.abs(height)>.05)g.rect(x+j*cell+1,Math.min(y,y-height),cell-2,Math.abs(height),j===active?gold:(v<0?green:purple),null,1);
    });
  }
  function bars(g,labels,vals,t,top=66,space=38) {
    labels.forEach((txt,i)=>{
      const y=top+i*space;
      label(g,17,y+3,txt,{size:13});
      g.rect(77,y-10,187,14,"#e3dfed",null,3);
      const width=187*vals[i]*ease(t*1.4-i*.12);
      if(width>.01)g.rect(77,y-10,width,14,i===0?purple:green,null,3);
      label(g,345,y+3,pct(vals[i]),{align:"right",size:13,mono:true});
    });
  }
  function distribution(s){
    return M.softmax(s.decodeTrace.logits.map(x=>x/s.temperature))
      .map((prob,id)=>({prob,token:M.vocab[id],z:s.decodeTrace.logits[id]})).sort((a,b)=>b.prob-a.prob);
  }
  const residual = {
    title:"两次残差更新",
    steps:[
      {label:"写回注意力",explain:s=>"观察“"+s.tokens[s.position]+"”的第 "+(s.dimension+1)+" 个分量。原输入与注意力输出相加，得到残差流中的新值。"},
      {label:"展开与激活",explain:s=>"把归一化后的 12 维行向量投影到 24 维，再令负值归零。这个位置有 "+s.trace.activated[s.position].filter(x=>x>0).length+" 个分量通过 ReLU。"},
      {label:"加回残差",explain:s=>"24 维激活投回 12 维。把这个前馈更新加回第一次的残差，得到“"+s.tokens[s.position]+"”的层输出。最后的归一化为词表投影准备输入。"}
    ],
    draw(g,s,k,t){
      const tr=s.trace,i=s.position,d=s.dimension;
      label(g,17,24,"位置 "+(i+1)+" · "+s.tokens[i],{bold:true});
      if(k===1){
        const expanded=tr.expanded[i],activated=tr.activated[i];
        label(g,17,59,"线性展开 · 24 个分量");
        vector(g,19,94,321,expanded,1);
        signal(g,[[180,114],[180,148]],ease(t));
        label(g,192,136,"ReLU",{color:purple,mono:true});
        label(g,17,174,"激活后 · 24 个分量");
        vector(g,19,208,321,activated,ease(t));
        return;
      }
      const a=k===0?tr.inputs[i]:tr.attentionResidual[i];
      const b=k===0?tr.projectedAttention[i]:tr.mlpUpdate[i];
      const c=k===0?tr.attentionResidual[i]:tr.hidden[i];
      label(g,19,62,k===0?"原输入 X":"残差 R"); label(g,204,62,k===0?"注意力更新":"前馈更新");
      vector(g,18,94,133,a,1,d);vector(g,204,94,136,b,1,d);
      signal(g,[[84,120],[84,140],[177,140]],ease(t*1.6));
      signal(g,[[272,120],[272,140],[188,140]],ease(t*1.6),green);
      g.dot(182,140,10,purple);label(g,182,145,"+",{align:"center",color:"#fff",bold:true});
      signal(g,[[182,151],[182,179]],ease(t*1.6-.6));
      label(g,19,183,k===0?"R":"H",{bold:true});vector(g,65,193,232,c,ease(t*1.7-.65),d);
      label(g,180,236,"第 "+(d+1)+" 项　"+num(a[d])+" + ("+num(b[d])+") ≈ "+num(c[d]),{align:"center",size:12,mono:true});
    }
  };
  const done=s=>s.ended||s.tokens.length+s.continuation.length>=M.info.context;
  const decoding={
    title:"从分数到下一块",
    steps:[
      {label:"词表投影",explain:s=>done(s)?"本轮续写已经停止。可在数值实验中回到原句。":"当前位置有 12 个归一化分量。输出矩阵把它们投影成词表中 22 个候选的原始分数。"},
      {label:"调整概率",explain:s=>done(s)?"可以回到原句，重新观察这个分布。":"把每个分数除以温度 "+s.temperature.toFixed(1)+"，再对 22 个候选做 softmax。条形显示概率最高的三项。"},
      {label:"选择与反馈",explain:s=>done(s)?"生成已停在"+(s.ended?"结束标记。":"长度上限。"):s.mode==="greedy"?"当前策略会选中“"+clean(distribution(s)[0].token)+"”。在数值实验中生成一个词元，即可改变当前前缀。":"彩色区段按概率分配。指针用固定分位 0.50 演示抽取规则；数值实验中的采样会重新抽取随机数。"}
    ],
    draw(g,s,k,t){
      const context=s.tokens.concat(s.continuation),last=context.at(-1);
      if(done(s)){
        badge(g,112,73,136,s.ended?"结束标记":"长度上限");
        signal(g,[[180,104],[180,151]],ease(t));label(g,180,178,"本轮生成停止",{align:"center",size:18,bold:true});
        return;
      }
      const data=distribution(s),top=data.slice(0,3);
      if(k===0){
        label(g,16,28,"最后位置 · "+clean(last),{bold:true});
        vector(g,18,75,322,s.decodeTrace.outputStates.at(-1),1);
        signal(g,[[180,103],[180,130]],ease(t));label(g,195,118,"W：12 × 22",{mono:true});
        vector(g,18,172,322,s.decodeTrace.logits,ease(t));
        label(g,180,222,"22 个原始分数  z",{align:"center",bold:true});
      } else if(k===1){
        label(g,17,28,"词表概率　τ = "+s.temperature.toFixed(1),{bold:true});
        bars(g,top.map(x=>clean(x.token)),top.map(x=>x.prob),t,85,48);
        label(g,19,235,"其余 "+(data.length-3)+" 项合计 "+pct(data.slice(3).reduce((v,a)=>v+a.prob,0)),{size:12});
      } else {
        const colors=[purple,green,gold,"#a4a0ae"];let q=0,pick=data[0].token;
        label(g,17,30,s.mode==="greedy"?"取最高概率项":"逆累积分布采样示意",{bold:true});
        data.forEach((a,i)=>{
          const start=q;q+=a.prob;
          if(s.mode==="sample"&&start<.5&&q>=.5)pick=a.token;
          g.rect(19+322*start,65,Math.max(.01,322*a.prob),22,colors[Math.min(i,3)],null,0);
        });
        const x=19+322*(s.mode==="greedy"?data[0].prob/2:.5);
        signal(g,[[19,98],[x,98],[x,88]],ease(t));label(g,19,123,"0",{mono:true});label(g,340,123,"1",{mono:true,align:"right"});
        badge(g,19,152,112,"当前前缀");badge(g,218,152,122,"选中 "+clean(pick));
        signal(g,[[132,167],[214,167]],ease(t));
        label(g,180,216,pick===M.eos?"遇到结束标记，停止":s.mode==="sample"?"示例抽取 · 接入下一轮前缀":"接上所选词元，再算一轮",{align:"center",size:13});
      }
    }
  };
  function targets(s){return s.tokens.concat(s.target,"。",M.eos).slice(1);}
  function losses(s){return targets(s).map((v,i)=>-Math.log(s.trainingTrace.positionProbabilities[i][M.vocab.indexOf(v)]));}
  const training={
    title:"对齐下一块真值",
    steps:[
      {label:"错位对齐",explain:s=>"输入和目标错开一格。读到“带”的位置时，参考句给出的下一块是“"+s.target+"”。"},
      {label:"取出真值概率",explain:s=>"在“带”的 22 项输出中，找到参考词元“"+s.target+"”那一项，然后计算它的负自然对数。"},
      {label:"汇总损失",explain:s=>"八个有效目标各贡献一个负对数概率，取平均得到每词元损失。这里用固定参数计算参考句的得分。"}
    ],
    draw(g,s,k,t){
      const target=targets(s),i=s.tokens.length-1;
      if(k===0){
        const input=s.tokens.concat(s.target,"。"),start=3,dx=52;
        label(g,17,29,"参考句后五个输入位置",{bold:true});
        label(g,17,68,"输入");label(g,17,174,"目标");
        for(let j=0;j<5;j++){
          const x=60+dx*j;
          badge(g,x,44,48,input[start+j],j===2?"#e0d9f0":"#f7f6fb");
          badge(g,x,151,48,clean(target[start+j]),j===2?"#d9ece8":"#f7f6fb");
          signal(g,[[x+24,75],[x+24,148]],ease(t*1.5-j*.12),j===2?green:purple);
        }
        label(g,180,222,"第 6 个输入“带”对应第 7 个词元",{align:"center"});
      } else if(k===1){
        const p=s.trainingTrace.positionProbabilities[i][M.vocab.indexOf(s.target)];
        label(g,17,29,"检查“带”所在位置",{bold:true});badge(g,95,59,170,"参考目标 · "+s.target);
        signal(g,[[180,90],[180,116]],ease(t));
        label(g,180,145,"p = "+pct(p),{align:"center",size:20,bold:true});
        signal(g,[[180,156],[180,178]],ease(t*1.6-.6));
        label(g,180,215,"−ln p ≈ "+num(-Math.log(p)),{align:"center",size:18,mono:true});
      } else {
        const all=losses(s),max=Math.max(...all),mean=all.reduce((a,b)=>a+b,0)/all.length;
        label(g,17,28,"八个目标的逐位置损失",{bold:true});
        g.line([[18,168],[342,168]],"#afa6c1");
        all.forEach((v,j)=>{
          const h=v/max*99*ease(t*1.8-j*.1);
          if(h>.01)g.rect(23+j*40,168-h,24,h,j===i?gold:purple,null,2);
          label(g,35+j*40,189,clean(target[j]),{align:"center",size:12});
        });
        const my=168-99*mean/max;g.line([[18,my],[342,my]],green,1.5,[3,3]);
        label(g,180,232,"平均损失 ≈ "+mean.toFixed(4)+" nat／词元",{align:"center",bold:true});
      }
    }
  };
  function comparison(s){
    const n=s.tokens.length-1,id=M.vocab.indexOf(s.probe);
    return [s.trace,s.compareTrace].map(r=>({a:r.attention[n][0],p:r.positionProbabilities[n][id]}));
  }
  const comparisonScene={
    title:"只替换一个输入",
    steps:[
      {label:"配对输入",explain:s=>"原句和对照句只在首个词元不同。其余五个词元、位置和模型参数相同。"},
      {label:"追踪输出",explain:s=>"在固定模型和原始温度下，分别计算同一候选“"+clean(s.probe)+"”在两个前缀后的概率。"},
      {label:"比较差值",explain:s=>"概率差衡量输入替换引起的整体响应；单个注意力系数只描述本层混合值向量的比例。"}
    ],
    draw(g,s,k,t){
      const alt=M.prompts[s.compare],data=comparison(s),delta=(data[1].p-data[0].p)*100;
      if(k===0){
        label(g,17,26,"只改变首词元",{bold:true});
        [s.tokens,alt.tokens].forEach((ts,i)=>{
          const y=58+i*70;
          ts.forEach((v,j)=>badge(g,10+j*57,y,53,v,j===0?(i?"#e1eeeb":pale):"#f7f6fa"));
        });
        signal(g,[[36,88],[36,125]],ease(t),green);
        label(g,180,215,"共同后缀　了，出门记得带",{align:"center",bold:true});
      }else if(k===1){
        label(g,16,30,"候选词元 · "+clean(s.probe),{bold:true});
        bars(g,[s.tokens[0],alt.tokens[0]],data.map(x=>x.p),t,95,55);
        label(g,180,221,"相同词表 · τ = 1",{align:"center"});
      }else{
        label(g,17,28,"注意力与候选概率",{bold:true});
        label(g,12,69,"条件");label(g,146,69,"A₆₁",{align:"center",mono:true});label(g,267,69,"P("+clean(s.probe)+")",{align:"center"});
        data.forEach((v,j)=>{
          const y=108+45*j;label(g,12,y,j?alt.tokens[0]:s.tokens[0]);
          label(g,146,y,pct(v.a),{align:"center",mono:true});label(g,267,y,pct(v.p),{align:"center",mono:true,color:purple});
        });
        signal(g,[[267,164],[267,185],[181,185]],ease(t));
        label(g,180,218,"Δp ≈ "+(delta>=0?"+":"")+delta.toFixed(2)+" 个百分点",{align:"center",bold:true,size:16});
      }
    }
  };
  globalThis.AtlasOutputScenes=[residual,decoding,training,comparisonScene];
})();
