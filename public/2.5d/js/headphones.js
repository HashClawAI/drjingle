// Replace the earcup faceplates while retaining the painted headband,
// cushions and mounting points from the original character art.
const models = {
  studio:["#20242a","#737c86","#c1c8cf","grille"],
  cream:["#c2a783","#f9e9d0","#bc8d58","plain"],
  walnut:["#57382b","#b98352","#deaa72","wood"],
  titanium:["#687480","#dbe4ec","#8e9ba8","brushed"],
  retro:["#764725","#dec6a0","#eabb72","badge"],
  violet:["#352552","#7557a0","#ea9bff","ring"],
  ember:["#372328","#86524b","#ff8c65","ring"],
  mint:["#234b49","#70b5a2","#b9f4d7","badge"],
  copper:["#543731","#bb795c","#f9bd94","brushed"],
};

export function paintHeadphones(ctx, model) {
  if (model === "original") return;
  const [dark,light,rim,finish] = models[model];
  for (const side of [-1,1]) {
    ctx.save();
    ctx.translate(288+side*49.6,303.3);
    ctx.rotate(side*.245);
    const shell=ctx.createLinearGradient(-11,-20,13,19);
    shell.addColorStop(0,light);
    shell.addColorStop(.54,dark);
    shell.addColorStop(1,light);
    ctx.beginPath();
    ctx.ellipse(0,0,11.6,24.5,0,0,Math.PI*2);
    ctx.fillStyle=dark;ctx.fill();
    ctx.strokeStyle="#171820";ctx.lineWidth=1.45;ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0,0,9.8,21.7,0,0,Math.PI*2);
    ctx.fillStyle=shell;ctx.fill();
    ctx.strokeStyle=rim;ctx.lineWidth=finish==="ring"?1.55:.85;ctx.stroke();

    ctx.save();ctx.clip();
    if (finish==="grille") {
      ctx.fillStyle="#181d25";
      for(let y=-18;y<=18;y+=2.7)for(let x=-8;x<=8;x+=2.45){
        ctx.beginPath();ctx.arc(x+Math.abs(y%2)*.25,y,.57,0,Math.PI*2);ctx.fill();
      }
    }
    if (finish==="wood"||finish==="brushed") {
      ctx.strokeStyle=rim;ctx.globalAlpha=finish==="wood"?.35:.26;ctx.lineWidth=.5;
      for(let i=-13;i<14;i+=2.15){
        ctx.beginPath();ctx.moveTo(i,-25);
        ctx.bezierCurveTo(i+4,-11,i-3,11,i+2,25);ctx.stroke();
      }
    }
    ctx.restore();
    if (finish==="badge") {
      ctx.strokeStyle=rim;ctx.lineWidth=.8;
      ctx.beginPath();ctx.roundRect(-4,-5,8,10,1.4);ctx.stroke();
      ctx.beginPath();ctx.moveTo(-2,0);ctx.lineTo(2,0);ctx.stroke();
    }
    ctx.restore();
  }
}
