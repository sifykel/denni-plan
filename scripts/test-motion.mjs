// node scripts/test-motion.mjs – bez prohlížeče a bez instalace závislostí
import assert from 'node:assert/strict';
import { drawAthlete } from '../motion.js';
import { phaseAt } from '../trainer.js';

const near = (a, b) => assert.ok(Math.abs(a-b) < 1e-8, a+' ≠ '+b);
for (const [circle, turns] of [[1500,10], [3000,5]]) {
  const pos = ms => phaseAt({circle}, ms);
  near(pos(0), 0);
  near(pos(15000), 2*Math.PI*turns);
  near(pos(30000), 0);
  for (let ms = 0; ms < 15000; ms += 10) {
    assert.ok(pos(ms+10) > pos(ms));
    near(pos(ms), pos(30000-ms));
  }
  assert.ok(pos(15000)-pos(14999) < .00001);
}

// Zaznamenat posun a natočení jednotlivých dílů, nikoliv barvy pixelů.
let cuts = 0;
globalThis.Path2D = class {};
globalThis.document = {
  createElement: () => ({ getContext: () => ({ translate(){}, clip(){}, drawImage(){ cuts++; } }) })
};
globalThis.window = { Image: class { complete = true; naturalWidth = 1254; } };

function demo(pose) {
  const ctx = {
    save(){}, restore(){}, fillRect(){}, scale(){},
    createRadialGradient(){ return { addColorStop(){} }; },
    clearRect(){ this.parts = []; this.paints++; },
    translate(x,y){ this.point = [x,y]; },
    rotate(angle){ this.angle = angle; },
    drawImage(img,...rect){ this.parts.push([...this.point, this.angle || 0, ...rect]); },
    paints: 0
  };
  const canvas = { dataset: {pose}, isConnected: true, getContext: () => ctx };
  return { canvas, ctx, draw: (ms,reduce=false) => drawAthlete(canvas,ms,reduce) };
}

const cycles = {
  arms: [30000,0], hips: [30000,2], catcow: [3800,0], light: [1650,1],
  squat: [2470,1], squatSlow: [4200,1], pushup: [2180,3]
};
for (const [pose, [period, support]] of Object.entries(cycles)) {
  const {draw,ctx} = demo(pose);
  assert.equal(draw(0),true);
  const start = ctx.parts, made = cuts;
  assert.ok(start.length > 1, pose);
  let last = start;
  for (let n=1; n<=120; n++) {
    draw(n*1000/120);
    assert.deepEqual(ctx.parts[support], start[support], pose+' – stabilní opora');
    for (const part of ctx.parts) assert.ok(part.every(Number.isFinite));
    assert.notDeepEqual(ctx.parts, last, pose+' – plynulý pohyb');
    last = ctx.parts;
  }
  const paints = ctx.paints;
  draw(1000);
  assert.equal(ctx.paints, paints, 'Stejný čas během pauzy');
  draw(period);
  assert.deepEqual(ctx.parts, start, pose+' – návrat do výchozí polohy');
  assert.equal(cuts, made, 'Díly se vyříznou jen jednou');
  assert.equal(draw(700,true),false);
  assert.equal(ctx.parts.length,1);
  assert.equal(draw(1000),true);
  assert.deepEqual(ctx.parts,last);
}

const bottom = (pose, ms) => {
  const {draw,ctx} = demo(pose);
  draw(ms);
  return ctx.parts;
};
const fullSquat = bottom('squat',1420);
assert.deepEqual(bottom('squatSlow',3000),fullSquat);
assert.notDeepEqual(bottom('light',900),fullSquat);
for (const pose of ['plank','deep']) {
  const {draw,ctx} = demo(pose);
  assert.equal(draw(0,true),false);
  assert.equal(draw(14000),false);
  assert.equal(ctx.paints,1);
}

// Starší prohlížeč nebo nedostatek paměti na pomocná plátna.
const paths = globalThis.Path2D;
for (const unsupported of [undefined, class { constructor() { throw new Error('Path2D'); } }]) {
  globalThis.Path2D = unsupported;
  const {draw,ctx} = demo('arms');
  assert.equal(draw(0),true);
  const initial = ctx.parts;
  draw(400);
  assert.equal(ctx.parts.length,1);
  assert.notDeepEqual(ctx.parts,initial);
}
globalThis.Path2D = paths;

// Načtení obrázků v obráceném pořadí při rychlé změně cviku.
const pending = [];
window.Image = class {
  constructor() { pending.push(this); }
  load() { this.complete = true; this.naturalWidth = 1254; this.onload(); }
};
const {canvas,draw,ctx} = demo('arms');
draw(0);
canvas.dataset.pose = 'squat';
draw(0);
draw(1420);
pending[1].load();
assert.equal(ctx.paints,1);
assert.deepEqual(ctx.parts,fullSquat);
pending[0].load();
assert.equal(ctx.paints,1);
draw(1420);
assert.deepEqual(ctx.parts,fullSquat);
assert.equal(ctx.paints,1);
console.log('PASS 7 pohybů, pevné opory, načítání, směr, pauza, výdrže a omezení pohybu');
