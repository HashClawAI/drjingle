export const catalog = {
  mask: {original:"不戴口罩",graphite:"石墨黑立体口罩",ivory:"象牙白立体口罩",glacier:"冰川蓝立体口罩",lilac:"丁香紫立体口罩"},
  outfit: {original:"炭灰西服",navy:"海军蓝细条纹",forest:"松绿西服配领带",sand:"沙色亚麻",burgundy:"酒红丝绒",midnight:"午夜蓝礼服",slate:"板岩灰格纹",olive:"橄榄工装风",plum:"梅紫细条纹",cream:"奶油白休闲西装",petrol:"孔雀蓝格纹外套",rust:"赤陶棕细条纹",lavender:"雾紫休闲外套"},
  pants: {original:"经典炭黑西裤",navy:"海军蓝羊毛西裤",grey:"浅灰法兰绒西裤",khaki:"卡其斜纹休闲裤",denim:"原色丹宁牛仔裤",washed:"复古水洗蓝牛仔",corduroy:"暖棕灯芯绒长裤",olive:"橄榄绿休闲长裤",cream:"米白亚麻西裤",coffee:"深咖细格纹西裤",moss:"苔绿灯芯绒裤",ice:"冰蓝水洗牛仔",charcoal:"炭灰窗格长裤",clay:"陶土斜纹裤"},
  shoes: {original:"经典黑白运动鞋",cognac:"干邑双扣鞋",track:"蓝金跑鞋",white:"奶白复古球鞋",sage:"鼠尾草麂皮",oxblood:"酒红皮鞋",gum:"深蓝生胶底",silver:"银灰跑鞋",sand:"沙色街鞋",black:"全黑通勤鞋",berry:"莓红白底球鞋",aqua:"湖蓝白底球鞋",lilac:"芋紫白底球鞋",honey:"蜂蜜黄白底球鞋"},
  pin: {original:"原版金环",btc:"金质 BTC",canton:"Canton Network",star:"珐琅星章",pearl:"珍珠胸针",leaf:"橄榄枝",diamond:"菱形水晶",rose:"红玫瑰",moon:"银月",wave:"蓝海浪",none:"无胸章"},
  headphones: {original:"原版冰蓝灯环",studio:"黑钛监听",cream:"奶油白陶瓷",walnut:"胡桃木纹",titanium:"钛银拉丝",retro:"复古暖棕",violet:"霓虹紫环",ember:"熔橙灯环",mint:"薄荷绿铭牌",copper:"玫瑰铜拉丝"},
  glasses: {original:"经典黑框",aviator:"金丝飞行员",round:"银丝圆框",tortoise:"玳瑁方框",clear:"透明板材",brow:"复古眉框",square:"深蓝粗方框",oval:"咖啡椭圆框",smoke:"烟灰墨镜",blue:"浅蓝镜片",none:"无眼镜"}
};

const frames = {
  aviator:["#c69f54",1.25,15,11,5],round:["#b8bdc7",1.4,14,12,12],
  tortoise:["#795032",3,21,13,5],clear:["#e0ccc1",2.5,20,12,5],
  brow:["#362729",2,20,11,6],square:["#152743",3.2,21,11,3],
  oval:["#6c4335",1.7,17,9,9],smoke:["#28282c",2.7,21,12,5,"#181d2dba"],
  blue:["#586c9b",1.7,20,11,6,"#6dbefa59"]
};

export function framesTexture(style, density) {
  const canvas = document.createElement("canvas");
  canvas.width = 576*density;
  canvas.height = 1024*density;
  if (style === "none") return canvas;
  const ctx = canvas.getContext("2d");
  ctx.scale(density,density);
  const [rim,width,w,h,r,fill] = frames[style];
  ctx.lineWidth = width;
  ctx.strokeStyle = rim;
  ctx.lineCap = "round";
  for (const x of [257,319]) {
    ctx.beginPath(); ctx.roundRect(x-w,170-h,w*2,h*2,r);
    ctx.fillStyle = fill || "#d6ecfd16"; ctx.fill(); ctx.stroke();
    if (style === "brow") {
      ctx.beginPath(); ctx.moveTo(x-w+3,160); ctx.lineTo(x+w-3,160);
      ctx.lineWidth=3.6;ctx.stroke();ctx.lineWidth=width;
    }
  }
  ctx.beginPath(); ctx.moveTo(257+w,169); ctx.quadraticCurveTo(288,161,319-w,169);
  ctx.moveTo(257-w,165); ctx.lineTo(218,163);
  ctx.moveTo(319+w,165); ctx.lineTo(358,163); ctx.stroke();
  return canvas;
}
