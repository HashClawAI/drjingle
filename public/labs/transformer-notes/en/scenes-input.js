/* The first four chapters share the actual model trace with the numerical workbench. */
(() => {
  "use strict";
  const ink="#36324d", violet="#62509d", pale="#ebe6f8", edge="#b3a7cc";
  const green="#34736a", mint="#d4e9e0", orange="#ad663e", peach="#f4dec9";
  const clamp=x=>Math.max(0,Math.min(1,x));
  const ease=x=>{const u=clamp(x);return u*u*(3-2*u);};
  const interval=(t,a,b)=>ease((t-a)/(b-a));
  const n=(x,d=3)=>x.toFixed(d);
  const pct=x=>(100*x).toFixed(2)+"%";
  function txt(g,x,y,value,size=12,color=ink,align="left",bold=false){
    g.text(x,y,String(value),{size,color,align,bold});
  }
  function pulse(g,a,b,t,color=violet){
    g.line([a,b],edge,1,[3,3]);
    const u=ease(t);g.dot(a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u,3.4,color);
  }
  function chip(g,x,y,w,text,active=true){
    g.rect(x,y,w,24,active?pale:"#faf9fc",active?edge:"#d4cfdd",4);
    g.text(x+w/2,y+16,text,{size:13,color:active?violet:ink,align:"center",bold:active,maxWidth:w-5});
  }
  function strip(g,x,y,list,focus=-1,count=list.length){
    list.forEach((word,i)=>{if(i<count)chip(g,x+52*i,y,47,word,focus<0||i===focus)});
  }
  function vector(g,x,y,v,progress,color=violet,background=pale){
    const max=Math.max(0.01,...v.map(Math.abs));
    v.forEach((a,i)=>{
      const xx=x+i*14.3;g.rect(xx,y,12.2,23,"#faf9fc","#d6d0e0",2);
      const u=interval(progress,i*.035,.6+i*.035);
      if(u){g.rect(xx+1,y+1,10.2,21,background,null,1);
        const height=9*Math.abs(a)/max*u;
        g.rect(xx+2,y+11.5-(a>=0?height:0),8.2,Math.max(.6,height),color,null,0);
      }
    });
    g.line([[x,y+11.5],[x+169,y+11.5]],"#615a764a",.6);
  }
  function scalar(g,x,y,w,label,value,bg=pale){
    g.rect(x,y,w,43,bg,edge,4);txt(g,x+w/2,y+14,label,11,ink,"center");
    txt(g,x+w/2,y+33,value,16,violet,"center",true);
  }
  const step=(label,explain)=>({label,explain});

  const overview={
    title:"Follow a forward pass",
    steps:[
      step("Input tokens",s=>s.tokens.join(" / ")+" —  "+s.tokens.length+" tokens. Each position starts with a 12-dimensional input vector."),
      step("Gather context",s=>"Each row reads its visible prefix, then passes through the feed-forward network. The input and block output both have shape "+s.tokens.length+" × 12."),
      step("Read probabilities",s=>"Project the last row onto 22 vocabulary entries. The most likely is “"+s.trace.predictions[0].token+",” at "+pct(s.trace.predictions[0].prob)+".")
    ],
    draw(g,s,k,t){
      const baseX=108,levels=[43,101,158],active=["#b5a4df","#a0cdbd","#d8b292"];
      const names=["Input X","Hidden states H","Next-token p"];
      const dims=["6 × 12","6 × 12","1 × 22"];
      for(let l=2;l>=0;l--){
        const y=levels[l],cols=l===2?22:12,rows=l===2?1:6,cell=l===2?4.5:6.9;
        const c=l===k?active[l]:"#d9d5e0";
        g.block(baseX,y,cols,rows,cell,6,c);
        g.line([[baseX+cols*cell,y+cols*cell*.4],[210,y+12],[216,y+12]],edge,1);
        txt(g,220,y+13,names[l],14,l===k?violet:ink,"left",l===k);
        txt(g,220,y+30,dims[l],12,"#686077");
      }
      for(const [a,b] of [[0,1],[1,2]]){
        const x=89;
        if(k===b)pulse(g,[x,levels[a]+36],[x,levels[b]+12],t);
        else g.line([[x,levels[a]+36],[x,levels[b]+12]],edge,1,[3,3]);
      }
      if(k===0){
        strip(g,24,9,s.tokens,-1,Math.min(6,1+Math.floor(t*6)));
        pulse(g,[120,34],[116,52],t);
      }else if(k===1){
        const idx=Math.min(5,Math.floor(t*6));
        txt(g,24,24,"Active query position",12);chip(g,163,7,72,(idx+1)+" · "+s.tokens[idx]);
      }else{
        txt(g,24,24,"Final token “"+s.tokens.at(-1)+"” scores the vocabulary",13,ink,"left",true);
      }
      g.line([[22,211],[338,211]],"#d0c9dc",1);
      if(k===2){
        const pred=s.trace.predictions[0];
        txt(g,23,233,pred.token,13,violet,"left",true);
        g.rect(79,223,176,10,"#e6e0ed",null,3);
        g.rect(79,223,176*pred.prob*ease(t),10,violet,null,3);
        txt(g,334,233,pct(pred.prob),14,violet,"right",true);
      }else txt(g,23,234,k===0?"Each row represents one position.":"Attention mixes rows. The feed-forward network processes each row.",13);
    }
  };

  const embedding={
    title:"Look up a token and add its position",
    steps:[
      step("Look up the ID",s=>"“"+s.tokens[s.position]+"” has vocabulary ID "+s.trace.ids[s.position]+". Read the 12 numbers in that embedding row."),
      step("Read the position row",s=>"Selected position: "+(s.position+1)+". The position table supplies 12 coordinates aligned with the token embedding."),
      step("Add coordinate by coordinate",s=>"For coordinate one, the token embedding is "+n(s.trace.embeddings[s.position][0])+" and the position value is "+n(s.trace.positions[s.position][0])+". Their sum is approximately "+n(s.trace.inputs[s.position][0])+".")
    ],
    draw(g,s,k,t){
      const i=s.position,r=s.trace;
      strip(g,24,11,s.tokens,i);
      const rows=[r.embeddings[i],r.positions[i],r.inputs[i]],labels=["Token e","Position p","Input x"];
      const ys=[65,118,174],colors=[violet,green,orange],bgs=[pale,mint,peach];
      rows.forEach((v,j)=>{
        const y=ys[j],opacity=j>k?.30:1;g.ctx.save();g.ctx.globalAlpha=opacity;
        txt(g,17,y+15,labels[j],12,ink,"left",true);
        vector(g,96,y,v,j===k?t:1,colors[j],bgs[j]);txt(g,337,y+15,n(v[0]),13,colors[j],"right",true);
        g.ctx.restore();
      });
      txt(g,337,55,"First coordinate",11,"#686077","right");
      if(k<=1){pulse(g,[47+i*52,36],[105,k===0?61:114],t,colors[k]);}
      else{
        for(let j=0;j<12;j++){
          const x=102+j*14.3,u=interval(t,j*.032,.62+j*.032);
          g.line([[x,142],[x,171]],"#b6afb8",.65,[2,2]);
          if(u>0)g.dot(x,144+27*u,2.1,orange);
        }
      }
      txt(g,17,229,"Xᵢ = E[idᵢ] + Pᵢ",15,violet,"left",true);
      txt(g,338,229,"12 coordinates per row",12,ink,"right");
    }
  };

  const matching={
    title:"From matching to retrieval",
    steps:[
      step("Project to Q, K and V",s=>"Normalize each row and apply three projections. Match the query for “"+s.tokens[s.position]+"” with the key for “"+s.tokens[s.key]+".” The value carries the content to retrieve."),
      step("Multiply paired coordinates",s=>"Multiply the 12 pairs of coordinates and sum the products. Their dot product is "+n(s.trace.scores[s.position][s.key]*Math.sqrt(12))+"."),
      step("Scale and normalize",s=>s.key>s.position?"The selected source is in the future. The mask gives it zero weight regardless of its original score.":"The scaled score is "+n(s.trace.scores[s.position][s.key])+". After softmax over visible sources in this row, the weight is "+pct(s.trace.attention[s.position][s.key])+"."),
      step("Read the weighted value",s=>"The source value’s first coordinate is "+n(s.trace.values[s.key][0])+". Multiplying by its weight contributes "+n(s.trace.attention[s.position][s.key]*s.trace.values[s.key][0])+". Summing all sources gives "+n(s.trace.attended[s.position][0])+".")
    ],
    draw(g,s,k,t){
      const i=s.position,j=s.key,r=s.trace,w=r.attention[i][j];
      const data=[r.queries[i],r.keys[j],r.values[j]],labels=["Query q","Key k","Value v"];
      const colors=[violet,green,orange],bgs=[pale,mint,peach];
      [36,79,122].forEach((y,row)=>{
        txt(g,17,y+15,labels[row],13,colors[row],"left",true);
        vector(g,84,y,data[row],k===0?t:1,colors[row],bgs[row]);
        txt(g,340,y+16,"“"+s.tokens[row===0?i:j]+"”",13,ink,"right");
      });
      txt(g,84,24,"12 coordinates per vector",11);
      if(k===1)for(let m=0;m<12;m++){
        const x=90+m*14.3,u=interval(t,m*.03,.62+m*.03);
        g.line([[x,60],[x,77]],edge,.8);g.dot(x,60+17*u,2.1,violet);
      }
      if(k===0){g.line([[17,158],[342,158]],edge);txt(g,17,186,"Every position shares the three projection matrices.",13);return;}
      const score=r.scores[i][j],dot=score*Math.sqrt(12);
      if(k===1){
        const count=Math.min(12,1+Math.floor(12*t));
        const partial=r.queries[i].slice(0,count).reduce((a,x,m)=>a+x*r.keys[j][m],0);
        scalar(g,20,169,134,"Products included",count+" / 12");
        scalar(g,177,169,161,"Partial sum",n(partial));
      }else if(k===2){
        scalar(g,13,167,90,"Dot product",n(dot));scalar(g,128,167,90,"Divide by √12",n(score));
        scalar(g,241,167,105,"Attention weight",pct(w),mint);
        pulse(g,[104,187],[127,187],interval(t,0,.55));pulse(g,[219,187],[240,187],interval(t,.45,1));
        txt(g,20,235,j>i?"Future source → zero weight":"Softmax normalizes over all visible sources in this row.",12);
      }else{
        scalar(g,14,168,87,"weight",pct(w),mint);txt(g,110,196,"×",17);
        scalar(g,131,168,81,"Value coordinate 1",n(r.values[j][0]),peach);txt(g,221,196,"≈",17);
        scalar(g,243,168,103,"Contribution",n(w*r.values[j][0]));
        pulse(g,[32,225],[328,225],t,green);
      }
    }
  };

  const causal={
    title:"Mask the future and read the prefix",
    steps:[
      step("Compare position pairs",s=>"Six query rows meet six source columns. Dot size shows the magnitude of a scaled score. Green marks positive values and purple marks negative ones."),
      step("Mask future positions",s=>"Keep the diagonal and the cells to its left. Row "+(s.position+1)+" can read "+(s.position+1)+" sources. Future scores become negative infinity."),
      step("Normalize each row",s=>"Position "+(s.position+1)+" has a total weight of one. A darker cell means a larger share of that source’s value enters the mixture."),
      step("Sum the weighted values",s=>"Read across the row for “"+s.tokens[s.position]+".” Multiply each source’s value by its weight and sum. The first coordinate of the mixture is approximately "+n(s.trace.attended[s.position][0])+".")
    ],
    draw(g,s,k,t){
      const r=s.trace,i=s.position,sz=24,left=45,top=45;
      const max=Math.max(...r.scores.flat().map(Math.abs),.001);
      txt(g,19,16,"Query ↓",11);txt(g,82,16,"Source position →",11);
      s.tokens.forEach((token,j)=>{
        txt(g,left+sz*j+12,top-5,j+1,10.5,ink,"center");
        txt(g,left-5,top+sz*j+16,token,11,j===i?violet:ink,"right",j===i);
      });
      for(let row=0;row<6;row++)for(let col=0;col<6;col++){
        const x=left+col*sz,y=top+row*sz,masked=col>row;
        const locked=masked&&(k>1||k===1&&t>=(row+col*.18)/7);
        const prob=r.attention[row][col],score=r.scores[row][col];
        const normalized=k>=2&&(k>2||t>=(row+col*.12)/7);
        const fill=locked?"#e4e1e6":normalized?'rgba(106,79,159,'+(.12+.85*prob)+')':"#f9f7fc";
        g.rect(x,y,sz-2,sz-2,fill,"#c1b8cd",1);
        if(locked){
          g.line([[x+3,y+15],[x+15,y+3]],"#bab3c1",.8);
          g.line([[x+8,y+19],[x+19,y+8]],"#bab3c1",.8);
        }else if(!normalized){
          const amt=k===0?interval(t,(row*6+col)*.012,.54+(row*6+col)*.012):1;
          if(amt)g.dot(x+11,y+11,(1.5+6*Math.sqrt(Math.abs(score)/max))*amt,score<0?violet:green);
        }
      }
      g.line([[left-2,top+i*sz-2],[left+6*sz,top+i*sz-2],[left+6*sz,top+(i+1)*sz-1],[left-2,top+(i+1)*sz-1],[left-2,top+i*sz-2]],violet,1.6);
      if(k<2){txt(g,207,71,k===0?"Match scores":"Causal mask",14,violet,"left",true);
        txt(g,207,97,k===0?"S = QKᵀ / √12":"j > i",15);
        txt(g,207,121,k===0?"6 × 6 position pairs":"Masked score −∞",12);
      }else{
        txt(g,205,49,"Weights in selected row",13,violet,"left",true);
        s.tokens.forEach((token,col)=>{
          const y=65+col*19;txt(g,205,y+8,token,10.5);
          g.rect(232,y,65,8,"#e6e1ed",null,2);
          const fraction=r.attention[i][col];
          const progress=k===2?interval(t,i*.085,.55+i*.085):1;
          if(fraction>0)g.rect(232,y,Math.max(.7,65*fraction*progress),8,violet,null,2);
          txt(g,344,y+8,(100*fraction).toFixed(1)+"%",10.5,ink,"right");
        });
      }
      if(k===3){
        const u=ease(t);
        const y=top+i*sz+11;
        for(let col=0;col<=i;col++){
          const x=left+col*sz+11;g.line([[x,y],[143,207]],"#afa6ba",.7,[2,3]);
          g.dot(x+(143-x)*u,y+(207-y)*u,1.8+2.5*r.attention[i][col],green);
        }
        txt(g,30,234,"First coordinate of Cᵢ",13);
        txt(g,316,234,n(r.attended[i][0]),17,green,"right",true);
      }else txt(g,25,226,k===0?"Each cell pairs one query with one source.":k===1?"Hatching masks the future. The diagonal is visible.":"Normalize across sources. Each row sums to one.",12);
    }
  };
  globalThis.AtlasInputScenes=[overview,embedding,matching,causal];
})();
