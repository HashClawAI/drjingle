/* Model-trace animations for the four chapters following causal attention. */
(() => {
  "use strict";
  const M = globalThis.WordModel;
  const purple = "#6451a2", pale = "#e9e4f5", ink = "#393349", green = "#427b71", gold = "#ae7548";
  const clean = x => x === M.eos ? "end" : x;
  const pct = x => x > 0 && x < 0.0001 ? "<0.01%" : (x*100).toFixed(2)+"%";
  const num = x => x.toFixed(3);
  const clamp = x => Math.max(0,Math.min(1,x));
  const ease = x => { const a=clamp(x); return a*a*(3-2*a); };
  function label(g,x,y,txt,opts={}) {g.text(x,y,txt,{color:ink,...opts});}
  function badge(g,x,y,w,txt,fill=pale,edge="#c4badb") {
    g.rect(x,y,w,29,fill,edge,5);
    label(g,x+w/2,y+19,txt,{align:"center",bold:true,size:13,maxWidth:w-5});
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
    title:"Two residual updates",
    steps:[
      {label:"Add the attention update",explain:s=>"Inspect “"+s.tokens[s.position]+"” · coordinate "+(s.dimension+1)+". Add the attention output to the input to obtain the updated residual value."},
      {label:"Expand and activate",explain:s=>"Project the normalized 12-dimensional row to 24 dimensions, then set negative entries to zero. At this position, "+s.trace.activated[s.position].filter(x=>x>0).length+" coordinates are positive after ReLU."},
      {label:"Add the feed-forward update",explain:s=>"Project the 24 activations back to 12 dimensions. Add this update to the first residual to obtain the block output for “"+s.tokens[s.position]+".” The final normalization prepares it for the vocabulary projection."}
    ],
    draw(g,s,k,t){
      const tr=s.trace,i=s.position,d=s.dimension;
      label(g,17,24,"Position "+(i+1)+" · "+s.tokens[i],{bold:true});
      if(k===1){
        const expanded=tr.expanded[i],activated=tr.activated[i];
        label(g,17,59,"Linear expansion · 24 coordinates");
        vector(g,19,94,321,expanded,1);
        signal(g,[[180,114],[180,148]],ease(t));
        label(g,192,136,"ReLU",{color:purple,mono:true});
        label(g,17,174,"After ReLU · 24 coordinates");
        vector(g,19,208,321,activated,ease(t));
        return;
      }
      const a=k===0?tr.inputs[i]:tr.attentionResidual[i];
      const b=k===0?tr.projectedAttention[i]:tr.mlpUpdate[i];
      const c=k===0?tr.attentionResidual[i]:tr.hidden[i];
      label(g,19,62,k===0?"Input X":"Residual R"); label(g,204,62,k===0?"Attention update":"Feed-forward update");
      vector(g,18,94,133,a,1,d);vector(g,204,94,136,b,1,d);
      signal(g,[[84,120],[84,140],[177,140]],ease(t*1.6));
      signal(g,[[272,120],[272,140],[188,140]],ease(t*1.6),green);
      g.dot(182,140,10,purple);label(g,182,145,"+",{align:"center",color:"#fff",bold:true});
      signal(g,[[182,151],[182,179]],ease(t*1.6-.6));
      label(g,19,183,k===0?"R":"H",{bold:true});vector(g,65,193,232,c,ease(t*1.7-.65),d);
      label(g,180,236,"Coordinate "+(d+1)+" · "+num(a[d])+" + ("+num(b[d])+") ≈ "+num(c[d]),{align:"center",size:12,mono:true});
    }
  };
  const done=s=>s.ended||s.tokens.length+s.continuation.length>=M.info.context;
  const decoding={
    title:"From logits to the next token",
    steps:[
      {label:"Project to the vocabulary",explain:s=>done(s)?"Generation has stopped. Reset the prompt in the numerical lab to begin again.":"The current position has 12 normalized coordinates. The output matrix projects them to raw scores for all 22 candidates."},
      {label:"Adjust probabilities",explain:s=>done(s)?"Reset the prompt to examine its distribution again.":"Divide each logit by the temperature, "+s.temperature.toFixed(1)+", then apply softmax over 22 candidates. The bars show the top three."},
      {label:"Select and append",explain:s=>done(s)?"Generation stopped at the"+(s.ended?"end token.":"context limit."):s.mode==="greedy"?"The current rule selects “"+clean(distribution(s)[0].token)+".” Generate a token in the numerical lab to extend the prefix.":"Colored segments represent probability mass. The pointer uses a fixed quantile of 0.50 to illustrate the draw. The numerical lab uses a fresh random draw when sampling."}
    ],
    draw(g,s,k,t){
      const context=s.tokens.concat(s.continuation),last=context.at(-1);
      if(done(s)){
        badge(g,112,73,136,s.ended?"end token":"Context limit");
        signal(g,[[180,104],[180,151]],ease(t));label(g,180,178,"Generation stopped",{align:"center",size:18,bold:true});
        return;
      }
      const data=distribution(s),top=data.slice(0,3);
      if(k===0){
        label(g,16,28,"Last position · "+clean(last),{bold:true});
        vector(g,18,75,322,s.decodeTrace.outputStates.at(-1),1);
        signal(g,[[180,103],[180,130]],ease(t));label(g,195,118,"W: 12 × 22",{mono:true});
        vector(g,18,172,322,s.decodeTrace.logits,ease(t));
        label(g,180,222,"22 raw logits z",{align:"center",bold:true});
      } else if(k===1){
        label(g,17,28,"Vocabulary probabilities · τ = "+s.temperature.toFixed(1),{bold:true});
        bars(g,top.map(x=>clean(x.token)),top.map(x=>x.prob),t,85,48);
        label(g,19,235,"Other "+(data.length-3)+" combined "+pct(data.slice(3).reduce((v,a)=>v+a.prob,0)),{size:12});
      } else {
        const colors=[purple,green,gold,"#a4a0ae"];let q=0,pick=data[0].token;
        label(g,17,30,s.mode==="greedy"?"Greedy selection":"Inverse-CDF sampling",{bold:true});
        data.forEach((a,i)=>{
          const start=q;q+=a.prob;
          if(s.mode==="sample"&&start<.5&&q>=.5)pick=a.token;
          g.rect(19+322*start,65,Math.max(.01,322*a.prob),22,colors[Math.min(i,3)],null,0);
        });
        const x=19+322*(s.mode==="greedy"?data[0].prob/2:.5);
        signal(g,[[19,98],[x,98],[x,88]],ease(t));label(g,19,123,"0",{mono:true});label(g,340,123,"1",{mono:true,align:"right"});
        badge(g,19,152,112,"Current prefix");badge(g,218,152,122,"Selected "+clean(pick));
        signal(g,[[132,167],[214,167]],ease(t));
        label(g,180,216,pick===M.eos?"End token selected. Stop.":s.mode==="sample"?"Example draw · append to prefix":"Append the token and predict again",{align:"center",size:13});
      }
    }
  };
  function targets(s){return s.tokens.concat(s.target,".",M.eos).slice(1);}
  function losses(s){return targets(s).map((v,i)=>-Math.log(s.trainingTrace.positionProbabilities[i][M.vocab.indexOf(v)]));}
  const training={
    title:"Align next-token targets",
    steps:[
      {label:"Shift by one",explain:s=>"Shift the target sequence one place. At “bring,” the next token in the reference is “"+s.target+".”"},
      {label:"Find the target probability",explain:s=>"Among the 22 outputs at “bring,” locate “"+s.target+"” and take the negative natural logarithm of its probability."},
      {label:"Average the loss",explain:s=>"Each of eight valid targets contributes one negative log-probability. Their mean is the loss per token. This evaluation uses fixed parameters."}
    ],
    draw(g,s,k,t){
      const target=targets(s),i=s.tokens.length-1;
      if(k===0){
        const input=s.tokens.concat(s.target,"."),start=3,dx=52;
        label(g,17,29,"Last five input positions in the reference",{bold:true});
        label(g,17,68,"Input");label(g,17,174,"Target");
        for(let j=0;j<5;j++){
          const x=60+dx*j;
          badge(g,x,44,48,input[start+j],j===2?"#e0d9f0":"#f7f6fb");
          badge(g,x,151,48,clean(target[start+j]),j===2?"#d9ece8":"#f7f6fb");
          signal(g,[[x+24,75],[x+24,148]],ease(t*1.5-j*.12),j===2?green:purple);
        }
        label(g,180,222,"Input 6 (“bring”) predicts token 7",{align:"center"});
      } else if(k===1){
        const p=s.trainingTrace.positionProbabilities[i][M.vocab.indexOf(s.target)];
        label(g,17,29,"Inspect the position of “bring”",{bold:true});badge(g,95,59,170,"Reference target · "+s.target);
        signal(g,[[180,90],[180,116]],ease(t));
        label(g,180,145,"p = "+pct(p),{align:"center",size:20,bold:true});
        signal(g,[[180,156],[180,178]],ease(t*1.6-.6));
        label(g,180,215,"−ln p ≈ "+num(-Math.log(p)),{align:"center",size:18,mono:true});
      } else {
        const all=losses(s),max=Math.max(...all),mean=all.reduce((a,b)=>a+b,0)/all.length;
        label(g,17,28,"Loss at each of eight targets",{bold:true});
        g.line([[18,168],[342,168]],"#afa6c1");
        all.forEach((v,j)=>{
          const h=v/max*99*ease(t*1.8-j*.1);
          if(h>.01)g.rect(23+j*40,168-h,24,h,j===i?gold:purple,null,2);
          label(g,35+j*40,189,clean(target[j]),{align:"center",size:12,maxWidth:38});
        });
        const my=168-99*mean/max;g.line([[18,my],[342,my]],green,1.5,[3,3]);
        label(g,180,232,"Mean loss ≈ "+mean.toFixed(4)+" nats/token",{align:"center",bold:true});
      }
    }
  };
  function comparison(s){
    const n=s.tokens.length-1,id=M.vocab.indexOf(s.probe);
    return [s.trace,s.compareTrace].map(r=>({a:r.attention[n][0],p:r.positionProbabilities[n][id]}));
  }
  const comparisonScene={
    title:"Replace a single input",
    steps:[
      {label:"Pair the inputs",explain:s=>"Only the first token changes. The other five tokens, their positions and the model parameters stay fixed."},
      {label:"Track one output",explain:s=>"With fixed weights and the original temperature, calculate the probability of “"+clean(s.probe)+"” after each prefix."},
      {label:"Compare probabilities",explain:s=>"The probability change measures the whole model’s response. A single attention weight describes how much of a value vector this layer mixes in."}
    ],
    draw(g,s,k,t){
      const alt=M.prompts[s.compare],data=comparison(s),delta=(data[1].p-data[0].p)*100;
      if(k===0){
        label(g,17,26,"Change only the first token",{bold:true});
        [s.tokens,alt.tokens].forEach((ts,i)=>{
          const y=58+i*70;
          ts.forEach((v,j)=>badge(g,10+j*57,y,53,v,j===0?(i?"#e1eeeb":pale):"#f7f6fa"));
        });
        signal(g,[[36,88],[36,125]],ease(t),green);
        label(g,180,215,"Shared suffix: now / , / go out / remember / bring",{align:"center",bold:true});
      }else if(k===1){
        label(g,16,30,"Candidate · "+clean(s.probe),{bold:true});
        bars(g,[s.tokens[0],alt.tokens[0]],data.map(x=>x.p),t,95,55);
        label(g,180,221,"Same vocabulary · τ = 1",{align:"center"});
      }else{
        label(g,17,28,"Attention and candidate probability",{bold:true});
        label(g,12,69,"Condition");label(g,146,69,"A₆₁",{align:"center",mono:true});label(g,267,69,"P("+clean(s.probe)+")",{align:"center"});
        data.forEach((v,j)=>{
          const y=108+45*j;label(g,12,y,j?alt.tokens[0]:s.tokens[0]);
          label(g,146,y,pct(v.a),{align:"center",mono:true});label(g,267,y,pct(v.p),{align:"center",mono:true,color:purple});
        });
        signal(g,[[267,164],[267,185],[181,185]],ease(t));
        label(g,180,218,"Δp ≈ "+(delta>=0?"+":"")+delta.toFixed(2)+" percentage points",{align:"center",bold:true,size:16});
      }
    }
  };
  globalThis.AtlasOutputScenes=[residual,decoding,training,comparisonScene];
})();
