// Spusť z kořene projektu pomocí node scripts/test-breath.mjs (Node 22+).
import assert from 'node:assert/strict';
import { BreathGuide, readMix, defaultMix, phaseAt, rhythms, suggestedPattern, PREP } from '../breath.js';

for (const [hour, expected] of [[4, 'calm'], [5, 'koh'], [10, 'koh'], [11, 'box'], [17, 'box'], [18, 'calm']])
  assert.equal(suggestedPattern(60 * hour), expected);

// Stejný zdroj jako ve workeru, včetně syntézy obou kanálů.
let sound;
globalThis.self = { postMessage: (data) => { sound = data; }, close() {} };
await import('../breath-score.js');

function amplitude(start, hz) {
  const { rate, left, right } = sound;
  const n = Math.round(.15 * rate), first = Math.round(start * rate);
  let re = 0, im = 0;
  for (let i = 0; i < n; i++) {
    const v = (left[first + i] + right[first + i]) / 2;
    const a = i * 2 * Math.PI * hz / rate;
    re += v * Math.cos(a); im += v * Math.sin(a);
  }
  return Math.hypot(re, im) / n;
}
const cues = { koh: [294,440], calm: [196,294], box: [262,392,392,262] };
for (const [id, r] of Object.entries(rhythms)) {
  assert.equal(phaseAt(id, -PREP).left, PREP);
  assert.equal(phaseAt(id, -.01).kind, 'prep');
  assert.equal(r.full, id === 'box' ? 304 : 300);
  assert.equal(r.full % r.cycle, 0);
  assert.equal(r.preview, 2 * r.cycle);
  self.onmessage({data: { id, cycle: r.cycle }});
  for (const channel of [sound.left, sound.right]) {
    assert.equal(channel.length, r.preview * sound.rate);
    let peak = 0;
    for (const x of channel) peak = Math.max(peak, Math.abs(x));
    assert.ok(peak >= .1 && peak < .8);
    assert.ok(Math.abs(channel.at(-1) - channel[0]) < .02);
  }
  let t = 0, k = 0;
  while (t < r.full) {
    const j = k % r.ph.length, [, seconds, kind] = r.ph[j];
    const p = phaseAt(id, t), last = phaseAt(id, t + seconds - .001);
    assert.equal(p.index, k); assert.equal(p.kind, kind); assert.equal(p.left, seconds);
    assert.equal(last.left, 1); assert.equal(last.index, k);
    assert.ok(Math.abs(last.level - phaseAt(id, t + seconds).level) < .00001);
    if (kind === 'hold') assert.equal(p.level, last.level);
    if (t < r.preview) assert.ok(amplitude(t + .02, cues[id][j]) > .009, id + ' tón v čase ' + t);
    t += seconds; k++;
  }
  assert.equal(phaseAt(id, r.full).kind, 'in');
  console.log(id, k, 'fází, délka', r.full, 's, oba kanály a navázání smyčky v pořádku');
}

// Simulace pomalého workeru a časování Web Audio bez zvukového zařízení.
const pending = [];
globalThis.Worker = class {
  postMessage() { pending.push(this); }
  terminate() { this.terminated = true; }
  finish() { this.onmessage({data:sound}); }
};
const noop = () => {};
const ac = Object.assign(new EventTarget(), {
  state: 'running', currentTime: 10,
  createGain: () => ({ connect: noop, disconnect: noop, gain: {
    setTargetAtTime(v) { this.value = v; }, setValueAtTime: noop, linearRampToValueAtTime: noop, exponentialRampToValueAtTime: noop
  }}),
  createOscillator: () => ({ connect: noop, start: noop, stop: noop, frequency: {} }),
  createBuffer: (_, n, rate) => ({ duration: n/rate, copyToChannel: noop }),
  createBufferSource: () => ({
    connect: noop, start(at, offset) { this.at=at; this.offset=offset; }, stop(at) { this.end=at; }
  })
});
const guide = new BreathGuide();
guide.prepare('koh');
guide.prepare('box');
assert.equal(pending[0].terminated, true);
guide.play('box', 304, -PREP, ac, () => guide.stop());
pending[0].finish();
assert.equal(guide.session.source, undefined);
pending[1].finish();
const src = guide.session.source;
assert.equal(src.at, 13); assert.equal(src.offset, 0); assert.equal(src.end, 317);
ac.currentTime = 57.125;
const saved = guide.elapsed();
guide.stop();
assert.ok(src.end < 57.2);
ac.currentTime = 190;
guide.play('box', 304, saved, ac, () => guide.stop());
assert.equal(guide.elapsed(), saved);
assert.ok(Math.abs(guide.session.source.offset - saved % 32 - .016) < .001);
ac.state='interrupted'; ac.dispatchEvent(new Event('statechange'));
assert.equal(guide.session,null);
ac.state='running';
guide.discard();
guide.play('box',304,0,ac,noop);
ac.currentTime += 5.2;
pending.at(-1).finish();
assert.ok(Math.abs(guide.session.source.offset - 5.216) < .001);
guide.stop(); guide.discard();
guide.play('box',304,0,ac,noop);
guide.stop(); pending.at(-1).finish();
assert.equal(guide.session, null);
console.log('Časování, pauza, pozdní start, přerušení a změna vzoru v pořádku');

// Mix nesmí při posouvání znovu spustit cvičení ani po pauze dohrát pozdní načtení.
let pref = '{"forest":0,"birds":230,"rain":"n/a","guide":-1}';
globalThis.window = { localStorage: {
  getItem: () => pref,
  setItem: (key, value) => { assert.equal(key, 'dp-breath-mix'); pref = value; }
} };
guide.store=window.localStorage;
assert.deepEqual(readMix(window.localStorage), { forest: 0, birds: 100, rain: 36, guide: 0 });
pref = 'neplatné';
assert.deepEqual(readMix(window.localStorage), defaultMix);
const flush = () => new Promise(resolve => setImmediate(resolve));
const files = [];
const fetchSound = async url => {
  files.push(url.pathname.split('/').pop());
  return {ok: true, arrayBuffer: async () => new ArrayBuffer(16)};
};
globalThis.fetch = fetchSound;
ac.decodeAudioData = async () => {
  const pcm = Float32Array.from({length: 12000}, (_, j) => Math.sin(j * .17));
  return { sampleRate: 1000, numberOfChannels: 1, length: pcm.length, getChannelData: () => pcm };
};
guide.play('koh', 300, -PREP, ac, noop);
await flush();
assert.deepEqual(files, ['les.mp3', 'ptaci.mp3']);
const s = guide.session;
assert.equal(s.ambient.length, 2);
assert.equal(s.ambient[0].loopStart, 2.2);
assert.equal(s.ambient[0].loopEnd, 11.8);
const audio = s.ambient[0].buffer.getChannelData(0);
assert.ok(Math.abs(audio[11799] - audio[2199]) < .00001);
const wind = s.levels.forest.gain.value;
guide.setVolume('birds', 0);
guide.setVolume('guide', 85);
assert.equal(s.levels.guide.gain.value, .85 ** 1.5);
assert.equal(s.levels.birds.gain.value, 0);
assert.equal(s.levels.forest.gain.value, wind);
assert.equal(s.ambient.length, 2);
assert.equal(readMix(window.localStorage).birds, 0);
ac.currentTime += 33.25;
const t = guide.elapsed();
guide.stop();
assert.ok(s.ambient.every(x => x.end <= ac.currentTime + .06));
guide.play('koh', 300, t, ac, noop);
await flush();
assert.equal(guide.session.ambient.length, 1);
guide.setVolume('birds', 80);
await flush();
assert.equal(guide.session.ambient.length, 2);
assert.equal(files.length, 2);
assert.equal(guide.elapsed(), t);
guide.stop();
guide.play('calm', 300, 0, ac, noop);
await flush();
assert.equal(files.at(-1), 'dest.mp3');
assert.deepEqual(Object.keys(guide.session.levels), ['guide','rain']);
guide.stop(); guide.discard();
guide.play('koh', 300, 0, ac, noop);
const old = guide.session;
guide.stop();
await flush();
assert.equal(old.ambient.length, 0);
globalThis.fetch = async () => { throw new Error('offline'); };
guide.play('calm', 300, 0, ac, noop);
await flush();
assert.deepEqual(Object.keys(guide.session.levels), ['guide']);
assert.equal(guide.tracks.size, 0);
guide.stop(); guide.discard();
console.log('Samostatná hlasitost, uložení nuly, prolínání, pauza a výpadek nahrávky v pořádku');
