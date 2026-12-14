import test from 'node:test';
import assert from 'node:assert/strict';
import { HOME_KEY, homeScene, sceneKey, readScenes } from '../public/2.5d/js/home-look.js';

test('a legacy outfit only overrides the night scene', () => {
  const old = {outfit:'olive',pin:'btc'};
  const storage = {getItem:key => key === HOME_KEY ? JSON.stringify(old) : null};
  const {day,night} = readScenes({}, storage);
  assert.equal(day.outfit,'flight');
  assert.equal(day.pose,'idle');
  assert.deepEqual(night,homeScene(old));
});

test('scene storage and exported defaults preserve independent clothing and pose', () => {
  const day = homeScene({outfit:'cream', pose:'wave', hair:'black'});
  const night = homeScene({outfit:'burgundy', pose:'thinking', pin:'moon'});
  const values = new Map([[sceneKey('day'),JSON.stringify(day)],[sceneKey('night'),JSON.stringify(night)]]);
  const restored = readScenes({}, {getItem:key => values.get(key)});
  assert.deepEqual(restored,{day,night});
  const exported = JSON.parse(JSON.stringify(restored));
  assert.deepEqual(readScenes(exported,{getItem(){throw Error('no storage')}}),restored);
});

test('retired clothes keep the saved pose and accessories without re-exporting the hood', () => {
  for (const color of ['ink','oat','pine','blue','orange']) {
    const old = {outfit:'hoodie_'+color,hood:'up',pin:'btc',pose:'heart',shirt:'navy_tee'};
    const {day,night} = readScenes({}, {getItem:() => JSON.stringify(old)});
    assert.deepEqual(day,homeScene({...old,outfit:'flight'}));
    assert.deepEqual(night,homeScene({...old,outfit:'original'}));
    assert.ok(!('hood' in day) && !('hood' in night));
  }
});

test('flight jacket is available for every studio pose', async () => {
  const {catalog} = await import('../public/2.5d/js/catalog.js');
  const {readFileSync} = await import('node:fs');
  const {poses} = JSON.parse(readFileSync(new URL('../public/2.5d/assets/manifest_v4.json',import.meta.url)));
  assert.ok(!Object.keys(catalog.outfit).some(key => key.startsWith('hoodie_')));
  for(const {id} of poses) {
    const look = homeScene({outfit:'flight',pose:id,shirt:'black_tee'});
    assert.equal(look.outfit,'flight');
    assert.equal(look.pose,id);
    assert.equal(look.shirt,'black_tee');
  }
});

test('clapping and shrugging keep neighbouring mesh vertices continuous', async () => {
  const { Live2DMeshStage } = await import('../public/2.5d/js/mesh_rig.js');
  const rig = Object.create(Live2DMeshStage.prototype);
  rig.params = {breath:0.5,angleX:0,angleZ:0};
  rig.phys = {scaleZ:0,shiftX:0,torsoX:0,torsoY:0,torsoZ:0,hpX:0,hpY:0};
  rig.poses = {clap:{}, shrug:{}};
  for (const [id,x,y] of [['clap',288,385],['shrug',200,320],['shrug',376,320]]) {
    rig.setPose(id);
    for (const t of [0, .12, .22, .5, 1]) {
      rig.poseTime = t;
      const [lx,ly] = rig.deformTorsoPoint(x-.5,y);
      const [rx,ry] = rig.deformTorsoPoint(x+.5,y);
      assert.ok(rx > lx && Math.hypot(rx-lx,ry-ly) < 1.5);
    }
  }
});
