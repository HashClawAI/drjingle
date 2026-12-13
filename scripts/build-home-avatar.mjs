// Keep full texture dimensions so the studio rig and wardrobe masks align.
import sharp from 'sharp';
import { mkdir, readFile } from 'node:fs/promises';

const assets = new URL('../public/2.5d/assets/', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('manifest_v4.json', assets)));
const dest = new URL('home/', assets);
await mkdir(new URL('hair/', dest), { recursive: true });
await mkdir(new URL('poses/', dest), { recursive: true });
const files = ['head_bald.png', ...manifest.poses.map(p => `poses/pose_${p.id}.png`), ...manifest.hairstyles.map(h => h.file).filter(Boolean)];
for (const file of files) {
  const image = sharp(new URL(file, assets).pathname);
  await image
    .webp({ quality: 94, effort: 5 })
    .toFile(new URL(file.replace('.png', '.webp'), dest).pathname);
}
// The homepage loads only one pose, so its repair tile always starts at x = 0.
for (const [index, pose] of manifest.poses.entries()) {
  await sharp(new URL('poses/lapel_repairs.png', assets).pathname)
    .extract({ left: index * 80, top: 0, width: 80, height: 64 })
    .png().toFile(new URL(`poses/lapel_${pose.id}.png`, dest).pathname);
}
