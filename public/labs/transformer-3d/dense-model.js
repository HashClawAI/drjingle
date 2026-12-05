/* Deterministic forward pass. The same matrices drive rendering and arithmetic inspection. */
(() => {
  "use strict";
  const {info,vocab,eos,prompts,weights} = DenseWeights;
  const grid = (rows,cols,fn) => Array.from({length:rows},(_,r)=>Array.from({length:cols},(_,c)=>fn(r,c)));
  const sum = a => a.reduce((s,x)=>s+x,0);
  const dh = info.d / info.heads;
  function run(tokens) {
    const ids=tokens.map(t=>vocab.indexOf(t));
    if (!ids.length || ids.length>info.context || ids.includes(-1)) throw new RangeError("词元序列超出模型范围");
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
        formula:"θ",detail:"这一格是训练完成后保存的模型参数。在每一次续写中，模型使用同一组参数。"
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
        formula:tensors.get(a).symbol+" + "+tensors.get(b).symbol,detail:"把两个矩阵同一位置的数相加。",sources:[ref(a,r,c),ref(b,r,c)]
      }));
    }
    function norm(id,name,g,from) {
      const p=weight(id+".gain","归一化增益","γ",g),q=weight(id+".bias","归一化偏置","β",g);
      const rows=values(from), means=rows.map(row=>sum(row)/row.length);
      const variances=rows.map((row,r)=>sum(row.map(x=>(x-means[r])**2))/row.length);
      return add(id,name,"LN",g,"activation",rows.map((row,r)=>row.map((x,c)=>(x-means[r])/Math.sqrt(variances[r]+1e-5)*values(p)[0][c]+values(q)[0][c])),(r,c)=>({
        formula:"γ · (x − μ) / √(σ² + 0.00001) + β",
        detail:"在同一词元的 32 个分量上计算均值 "+means[r].toPrecision(5)+" 与方差 "+variances[r].toPrecision(5)+"。标准化后，按列乘增益再加偏置。",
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
          detail:"逐项相乘，再将 "+n+" 项求和。"+(transpose?"每个头有 8 个分量，点积还要除以 √8。":""),
          scale,terms,sources:[terms[0].left,terms[0].right]};
      });
    }
    function softmax(id,name,g,kind,from) {
      const rows=values(from), max=rows.map(row=>Math.max(...row));
      const numerators=rows.map((row,r)=>row.map(x=>Math.exp(x-max[r]))),sums=numerators.map(sum);
      return add(id,name,"softmax",g,kind,numerators.map((row,r)=>row.map(e=>e/sums[r])),(r,c)=>({
        formula:"exp(x − m) / Σ exp(xⱼ − m)",
        detail:"本行最大值 m 为 "+max[r].toPrecision(5)+"。减去 m 后取指数并求和，分母为 "+sums[r].toPrecision(5)+"。本格分子为 "+numerators[r][c].toPrecision(5)+"。",
        sources:[ref(from,r,c)]
      }));
    }
    const n=ids.length,d=info.d;
    weight("token_table","词元嵌入表","E",0);weight("position_table","位置嵌入表","P",0);
    transform("embedding","词元向量","E[t]",0,"activation","token_table",n,d,(r,c)=>[ids[r],c],"E[token ID]","按照该词元的编号从嵌入表取出一行。");
    transform("position","位置向量","P[i]",0,"activation","position_table",n,d,(r,c)=>[r,c],"P[position]","按照词元在序列中的位置从位置表取出一行。");
    let x=residual("input","输入表示",0,"embedding","position");
    for(let block=0;block<info.layers;block++){
      const p="b"+block+".";
      const u=norm(p+"n1","注意力前归一化",1,x);
      for(const [s,label] of [["q","查询"],["k","键"],["v","值"]]){
        weight(p+"w"+s,label+"投影权重","W"+s,1);
        product(p+s,label+"矩阵",s.toUpperCase(),1,"activation",u,p+"w"+s);
      }
      const mix=[];
      for(let head=0;head<info.heads;head++){
        const h=p+"h"+head+".",label="头 "+(head+1)+" · ";
        for(const s of ["q","k","v"])
          transform(h+s,label+s.toUpperCase(),s.toUpperCase()+"ₕ",2,"activation",p+s,n,dh,(r,c)=>[r,head*dh+c],"取连续的 8 列","这个注意力头读取投影矩阵中属于自己的 8 个分量。");
        product(h+"score",label+"匹配分数","S",2,"attention",h+"q",h+"k",true,1/Math.sqrt(dh));
        transform(h+"mask",label+"因果遮罩","M",2,"attention",h+"score",n,n,(r,c)=>[r,c],"j > i ⇒ −∞","只允许读取当前和此前的位置。未来位置的分数置为负无穷，取指数后为零。",(v,r,c)=>c>r?-Infinity:v);
        softmax(h+"attn",label+"注意力权重",2,"attention",h+"mask");
        mix.push(product(h+"mix",label+"加权读取","A·V",2,"activation",h+"attn",h+"v"));
      }
      const source=(r,c)=>ref(mix[Math.floor(c/dh)],r,c%dh);
      const cat=add(p+"concat","拼接四个头","C",3,"activation",grid(n,d,(r,c)=>source(r,c).value),(r,c)=>({formula:"concat(head₁,…,head₄)",detail:"保留各个头的顺序，将每行的 4 × 8 个分量排成 32 列。",sources:[source(r,c)]}));
      const wo=weight(p+"wo","注意力输出权重","Wₒ",3);
      const proj=product(p+"proj","注意力输出投影","O",3,"activation",cat,wo);
      const r=residual(p+"residual","注意力残差",3,x,proj);
      const f=norm(p+"n2","前馈前归一化",4,r);
      const w1=weight(p+"w1","前馈扩张权重","W₁",4),w2=weight(p+"w2","前馈回投权重","W₂",4);
      const up=product(p+"up","前馈扩张","U",4,"activation",f,w1);
      const relu=transform(p+"relu","ReLU 激活","F",4,"activation",up,n,info.ff,(r,c)=>[r,c],"max(0, x)","每个分量独立运算。正值保留，其余取零。",v=>Math.max(0,v));
      const down=product(p+"down","前馈回投","D",4,"activation",relu,w2);
      x=residual(p+"out","计算块输出",5,r,down);
    }
    const final=norm("norm","最终归一化",6,x),out=weight("unembed","词表读出权重","Wᵤ",6);
    product("logits","末位置候选分数","logits",6,"output",final,out,false,1,true);
    softmax("prob","下一词元概率",6,"output","logits");
    return {nodes:[...tensors.values()],probs:values("prob")[0],inspect:(id,r,c)=>checks.get(id)(r,c)};
  }
  globalThis.DenseModel={info,vocab,eos,prompts,run};
})();
