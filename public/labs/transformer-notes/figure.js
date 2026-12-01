(() => {
 const canvas=document.getElementById("attention-art"),ctx=canvas.getContext("2d");
 if(!ctx)return;
 const tokens=WordModel.prompts[0].tokens;
 const weights=WordModel.run(tokens).attention;
 const scale=Math.min(3,Math.max(1,window.devicePixelRatio||1));
 canvas.width=610*scale;canvas.height=267*scale;
 ctx.scale(scale,scale);
 const point=(col,row,h=0)=>[295+col*30-row*27,92+col*9.3+row*13.7-h];
 function route(points){ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y))}
 function line(points,color,width=1,dash=[]){ctx.save();route(points);ctx.setLineDash(dash);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();ctx.restore()}
 function poly(points,color,stroke){route(points);ctx.closePath();ctx.fillStyle=color;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=.8;ctx.stroke()}}
 function textAt(x,y,word,size,ink,align="left",mono=false){ctx.textAlign=align;ctx.font=(mono?'italic ':'')+size+'px '+(mono?'Georgia,serif':'"PingFang SC","Microsoft YaHei",sans-serif');ctx.fillStyle=ink;ctx.fillText(word,x,y)}
 function dot(x,y){ctx.beginPath();ctx.arc(x,y,2.4,0,2*Math.PI);ctx.fillStyle="#645498";ctx.fill()}
 const corners=[point(0,0),point(6,0),point(6,6),point(0,6)];
 poly(corners.map(([x,y])=>[x,y+5]),"#a7a2ba80");
 poly(corners,"#e9e7f2","#968fa7");
 for(let r=0;r<6;r++) for(let c=0;c<6;c++){
  const y=r+.035,x=c+.035,s=.93;
  const w=weights[r][c],h=w*75+2;
  const a=point(x,y,h),b=point(x+s,y,h),d=point(x,y+s,h),end=point(x+s,y+s,h);
  if(c<=r){
   poly([b,end,point(x+s,y+s),point(x+s,y)],'#7765a5',"#544776");
   poly([d,end,point(x+s,y+s),point(x,y+s)],'#9987bf',"#685884");
   poly([a,b,end,d],`hsl(257,34%,${86-w*33}%)`,"#88769f");
  }else{
   poly([point(x,y),point(x+s,y),point(x+s,y+s),point(x,y+s)],"#ecebf3","#c5bfd4");
   for(let k=.23;k<.95;k+=.24){line([point(x+k,y),point(x,y+k)],"#b9b4cb",.7);line([point(x+s,y+k),point(x+k,y+s)],"#b9b4cb",.7)}
  }
 }
 for(let j=0;j<6;j++){
  const [x,y]=point(-.08,j+.48);textAt(x-43,y-1,tokens[j],13,"#49475c","right");
  const [x2,y2]=point(j+.5,6.1);textAt(x2+3,y2+14,tokens[j],13,"#49475c","center");
 }
 const h=point(.44,.45,78);
 line([h,[h[0]-30,h[1]-13],[154,h[1]-13]],"#918aa7");
 dot(...h);textAt(152,h[1]-8,"A₁₁ = 1",18,"#4f4371","right",true);
 const f=point(4.5,1.3);line([f,[458,f[1]-27],[509,f[1]-27]],"#968fa7");dot(...f);textAt(515,f[1]-24,"j > i",16,"#776c89","left",true);
 const last=point(5.55,5.5,weights[5][5]*75+2);line([last,[446,last[1]+11],[465,last[1]+11]],"#817195");dot(...last);textAt(472,last[1]+15,"A₆₆ ≈ "+weights[5][5].toFixed(2),17,"#554474","left",true);
 textAt(90,204,"查询位置 i",13,"#5e5878","center");textAt(379,253,"来源位置 j",13,"#5e5878","center");
})();
