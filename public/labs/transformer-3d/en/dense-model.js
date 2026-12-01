/* Deterministic forward pass. The same matrices drive rendering and arithmetic inspection. */
(() => {
  "use strict";
  const {info,vocab,eos,prompts,weights} = DenseWeights;
  const grid = (rows,cols,fn) => Array.from({length:rows},(_,r)=>Array.from({length:cols},(_,c)=>fn(r,c)));
  const sum = a => a.reduce((s,x)=>s+x,0);
  const dh = info.d / info.heads;
  function run(tokens) {
    const ids=tokens.map(t=>vocab.indexOf(t));
    if (!ids.length || ids.length>info.context || ids.includes(-1)) throw new RangeError("Token sequence outside the model’s supported range");
    const tensors=new Map(), checks=new Map();
    function add(id,name,symbol,group,kind,values,check) {
      const block=id.match(/^b(\d+)\./),head=id.match(/\.h(\d+)\./);
      tensors.set(id,{id,name,symbol,group,kind,block:block?+block[1]:-1,head:head?+head[1]:-1,values});
      checks.set(id,check);
      return id;
    }
    const values=id=>tensors.get(id).values;
    function ref(id,row,col) {
      const {kind,symbol}=tensors.get(id);
      return {id,row,col,kind,symbol,value:values(id)[row][col]};
    }
    function weight(id,name,symbol,g) {
      const matrix=weights[id];
      return add(id,name,symbol,g,"weight",Array.isArray(matrix[0])?matrix:[matrix],()=>({
        formula:"θ",detail:"This cell is a parameter saved after training. Its value stays fixed as you change the prompt or generate tokens."
      }));
    }
    function transform(id,name,symbol,g,kind,from,rows,cols,loc,formula,detail,fn=x=>x) {
      const source=(r,c)=>ref(from,...loc(r,c));
      return add(id,name,symbol,g,kind,grid(rows,cols,(r,c)=>fn(source(r,c).value,r,c)),(r,c)=>({
        formula,detail,sources:[source(r,c)]
      }));
    }
    function residual(id,name,g,a,b) {
      const v=values(a);
      return add(id,name,id,g,"activation",grid(v.length,v[0].length,(r,c)=>v[r][c]+values(b)[r][c]),(r,c)=>({
        formula:tensors.get(a).symbol+" + "+tensors.get(b).symbol,detail:"Add the entries at the same coordinates in the two matrices.",sources:[ref(a,r,c),ref(b,r,c)]
      }));
    }
    function norm(id,name,g,from) {
      const p=weight(id+".gain","LayerNorm gain","γ",g),q=weight(id+".bias","LayerNorm bias","β",g);
      const rows=values(from), means=rows.map(row=>sum(row)/row.length);
      const variances=rows.map((row,r)=>sum(row.map(x=>(x-means[r])**2))/row.length);
      return add(id,name,"LN",g,"activation",rows.map((row,r)=>row.map((x,c)=>(x-means[r])/Math.sqrt(variances[r]+1e-5)*values(p)[0][c]+values(q)[0][c])),(r,c)=>({
        formula:"γ · (x − μ) / √(σ² + 0.00001) + β",
        detail:"Across the 32 coordinates of this token, the mean is "+means[r].toPrecision(5)+" and the variance is "+variances[r].toPrecision(5)+". After standardizing, multiply by the gain for this column and add its bias.",
        sources:[ref(from,r,c),ref(p,0,c),ref(q,0,c)]
      }));
    }
    function product(id,name,symbol,g,kind,a,b,transpose=false,scale=1,last=false) {
      const A=values(a),B=values(b),n=A[0].length,rowOf=r=>last?A.length-1:r,inner=(k,c)=>transpose?B[c][k]:B[k][c];
      const mat=grid(last?1:A.length,transpose?B.length:B[0].length,(r,c)=>sum(A[rowOf(r)].map((x,k)=>x*inner(k,c)))*scale);
      return add(id,name,symbol,g,kind,mat,(r,c)=>{
        const terms=Array.from({length:n},(_,k)=>{
          const left=ref(a,rowOf(r),k),right=transpose?ref(b,c,k):ref(b,k,c);
          return {a:left.value,b:right.value,product:left.value*right.value,left,right};
        });
        return {formula:tensors.get(a).symbol+" · "+tensors.get(b).symbol+(transpose?"ᵀ / √"+dh:""),
          detail:"Multiply matching entries, then sum the "+n+" products."+(transpose?"Each head has eight coordinates, so divide the dot product by √8.":""),
          scale,terms,sources:[terms[0].left,terms[0].right]};
      });
    }
    function softmax(id,name,g,kind,from) {
      const rows=values(from), max=rows.map(row=>Math.max(...row));
      const numerators=rows.map((row,r)=>row.map(x=>Math.exp(x-max[r]))),sums=numerators.map(sum);
      return add(id,name,"softmax",g,kind,numerators.map((row,r)=>row.map(e=>e/sums[r])),(r,c)=>({
        formula:"exp(x − m) / Σ exp(xⱼ − m)",
        detail:"The maximum m in this row is "+max[r].toPrecision(5)+". Subtract m before exponentiating. The sum of the exponentials is "+sums[r].toPrecision(5)+". This cell’s numerator is "+numerators[r][c].toPrecision(5)+".",
        sources:[ref(from,r,c)]
      }));
    }
    const n=ids.length,d=info.d;
    weight("token_table","Token embedding table","E",0);weight("position_table","Position embedding table","P",0);
    transform("embedding","Token embeddings","E[t]",0,"activation","token_table",n,d,(r,c)=>[ids[r],c],"E[token ID]","The token ID selects a row from the embedding table.");
    transform("position","Position embeddings","P[i]",0,"activation","position_table",n,d,(r,c)=>[r,c],"P[position]","The token’s sequence position selects a row from the position table.");
    let x=residual("input","Input representation",0,"embedding","position");
    for(let block=0;block<info.layers;block++){
      const p="b"+block+".";
      const u=norm(p+"n1","Pre-attention LayerNorm",1,x);
      for(const [s,label] of [["q","Query"],["k","Key"],["v","Value"]]){
        weight(p+"w"+s,label+" projection weights","W"+s,1);
        product(p+s,label+" matrix",s.toUpperCase(),1,"activation",u,p+"w"+s);
      }
      const mix=[];
      for(let head=0;head<info.heads;head++){
        const h=p+"h"+head+".",label="Head "+(head+1)+" · ";
        for(const s of ["q","k","v"])
          transform(h+s,label+s.toUpperCase(),s.toUpperCase()+"ₕ",2,"activation",p+s,n,dh,(r,c)=>[r,head*dh+c],"Select eight consecutive columns","This head reads its own eight coordinates of the projection matrix.");
        product(h+"score",label+"Match scores","S",2,"attention",h+"q",h+"k",true,1/Math.sqrt(dh));
        transform(h+"mask",label+"Causal mask","M",2,"attention",h+"score",n,n,(r,c)=>[r,c],"j > i ⇒ −∞","Only the current and earlier positions are visible. A future score becomes negative infinity, so its exponential is zero.",(v,r,c)=>c>r?-Infinity:v);
        softmax(h+"attn",label+"Attention weight",2,"attention",h+"mask");
        mix.push(product(h+"mix",label+"Weighted read","A·V",2,"activation",h+"attn",h+"v"));
      }
      const source=(r,c)=>ref(mix[Math.floor(c/dh)],r,c%dh);
      const cat=add(p+"concat","Concatenate four heads","C",3,"activation",grid(n,d,(r,c)=>source(r,c).value),(r,c)=>({formula:"concat(head₁,…,head₄)",detail:"Place each head’s eight coordinates side by side in head order to make a row of 32.",sources:[source(r,c)]}));
      const wo=weight(p+"wo","Attention output weights","Wₒ",3);
      const proj=product(p+"proj","Attention output projection","O",3,"activation",cat,wo);
      const r=residual(p+"residual","Attention residual",3,x,proj);
      const f=norm(p+"n2","Pre-FFN LayerNorm",4,r);
      const w1=weight(p+"w1","Expansion weights","W₁",4),w2=weight(p+"w2","Down-projection weights","W₂",4);
      const up=product(p+"up","Feed-forward expansion","U",4,"activation",f,w1);
      const relu=transform(p+"relu","ReLU activation","F",4,"activation",up,n,info.ff,(r,c)=>[r,c],"max(0, x)","Apply independently to each coordinate. Keep positive entries and set the rest to zero.",v=>Math.max(0,v));
      const down=product(p+"down","Feed-forward down projection","D",4,"activation",relu,w2);
      x=residual(p+"out","Block output",5,r,down);
    }
    const final=norm("norm","Final LayerNorm",6,x),out=weight("unembed","Vocabulary readout weights","Wᵤ",6);
    product("logits","Last-position logits","logits",6,"output",final,out,false,1,true);
    softmax("prob","Next-token probabilities",6,"output","logits");
    return {nodes:[...tensors.values()],probs:values("prob")[0],inspect:(id,r,c)=>checks.get(id)(r,c)};
  }
  globalThis.DenseModel={info,vocab,eos,prompts,run};
})();
