// Narrow portrait screens use the same focal point as object-position:76% 100%.
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
const file = name => fileURLToPath(new URL('../public/harbour/' + name + '.webp', import.meta.url));
for (const name of ['day','night']) {
  const scene = sharp(file(name));
  const {width, height} = await scene.metadata();
  await scene.extract({left:Math.round((width-height)*.76),top:0,width:height,height})
    .webp({quality:83,effort:5}).toFile(file(name+'-portrait'));
}
await sharp(file('satellite')).resize(600).webp({quality:82,effort:5}).toFile(file('satellite-small'));
