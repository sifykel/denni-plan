// Společná časová osa pro kruh, vlnu, navigaci, zvuk a zápis návyku.
export const PREP = 3;
export const rhythms = {
  koh:  { n: 'Ráno', t: 'Koherence', ph: [['Nádech', 5, 'in'], ['Výdech', 5, 'out']] },
  calm: { n: 'Večer', t: 'Zklidnění', ph: [['Nádech', 4, 'in'], ['Výdech', 6, 'out']] },
  box:  { n: 'Box', t: 'Box dýchání', ph: [['Nádech', 4, 'in'], ['Zadrž', 4, 'hold'], ['Výdech', 4, 'out'], ['Zadrž', 4, 'hold']] }
};
for (const r of Object.values(rhythms)) {
  r.cycle = r.ph.reduce((n, p) => n + p[1], 0);
  r.full = Math.ceil(300 / r.cycle) * r.cycle;
  r.preview = 2 * r.cycle;
}

export function suggestedPattern(minutes) {
  return minutes < 5 * 60 || minutes >= 18 * 60 ? 'calm' : minutes < 11 * 60 ? 'koh' : 'box';
}

export function phaseAt(id, t) {
  const { ph, cycle } = rhythms[id];
  // Při přípravě se kruh pomalu usadí do počáteční polohy nádechu.
  if (t < 0) {
    const f = Math.max(0, 1 + t / PREP);
    return { index: -1, kind: 'prep', left: Math.ceil(-t), f, level: .5 + .5 * Math.cos(Math.PI * f) };
  }
  let u = t % cycle, j = 0;
  while (j < ph.length - 1 && u >= ph[j][1]) u -= ph[j++][1];
  const [, seconds, kind] = ph[j], f = u / seconds, ease = .5 - .5 * Math.cos(Math.PI * f);
  const level = kind === 'in' ? ease : kind === 'out' ? 1 - ease : ph[j - 1][2] === 'in' ? 1 : 0;
  return { index: Math.floor(t / cycle) * ph.length + j, kind, left: Math.ceil(seconds - u), f, level };
}

// Podklady se spouštějí nezávisle na dechu a mají různě dlouhé smyčky.
// Posuvníky jsou v procentech. Nulu zachováme i při obnově ze zálohy.
export const defaultMix = { guide: 100, forest: 44, birds: 30, rain: 36 };
export const layers = { koh: ['forest', 'birds'], calm: ['rain'], box: [] };
const files = { forest: 'les', birds: 'ptaci', rain: 'dest' };
const volume = value => (value / 100) ** 1.5;
export function readMix(store) {
  const values = { ...defaultMix };
  try {
    const saved = JSON.parse(store?.getItem('dp-breath-mix'));
    for (const k of Object.keys(values)) {
      if (Number.isFinite(saved?.[k])) values[k] = Math.max(0, Math.min(100, Math.round(saved[k])));
    }
  } catch {}
  return values;
}

// Vynecháme výplň MP3. Poslední dvě sekundy překryjeme se začátkem
// nahrávky. Po návratu na začátek bude následovat sousední vzorek.
function loopPoints(buffer) {
  const {sampleRate, length, numberOfChannels} = buffer;
  const trim = Math.round(.2 * sampleRate), n = 2 * sampleRate, end = length - trim;
  if (end < 2 * n + trim) throw new Error('Krátká nahrávka');
  for (let ch = 0; ch < numberOfChannels; ch++) {
    const pcm = buffer.getChannelData(ch);
    for (let i = 0; i < n; i++) {
      const t = Math.PI / 2 * i / (n - 1), j = end - n + i;
      pcm[j] = pcm[j] * Math.cos(t) + pcm[trim + i] * Math.sin(t);
    }
  }
  return { buffer, start: (trim + n) / sampleRate, end: end / sampleRate };
}

// Zvuk se připraví po otevření záložky, AudioContext se odemkne až klepnutím.
// V paměti zůstává jediná dvoucyklová smyčka. Její začátek i konec plánuje
// přímo zvuková karta, takže běh JS ani vynechaný snímek neposunou další nádech.
export class BreathGuide {
  constructor(store) {
    this.store = store;
    this.mix = readMix(store);
    this.tracks = new Map();
  }
  setVolume(key, value) {
    if (!Object.hasOwn(defaultMix, key) || !Number.isFinite(value)) return;
    this.mix[key] = Math.round(Math.max(0, Math.min(100, value)));
    const s = this.session;
    if (s?.clock) {
      const node = s.levels[key];
      if (node) node.gain.setTargetAtTime(volume(this.mix[key]), s.ac.currentTime, .035);
      else if (this.mix[key] && layers[s.id].includes(key)) this.startLayer(s, key);
    }
    try { this.store?.setItem('dp-breath-mix', JSON.stringify(this.mix)); } catch {}
  }
  channel(s, key) {
    const node = s.ac.createGain();
    node.gain.value = volume(this.mix[key]);
    node.connect(s.out);
    s.levels[key] = node;
    return node;
  }
  async startLayer(s, key) {
    if (s.loading.has(key) || s.levels[key]) return;
    s.loading.add(key);
    const {ac} = s;
    let track = this.tracks.get(key);
    try {
      if (!track) {
        const controller = new AbortController();
        const ready = fetch(new URL('./assets/' + files[key] + '.mp3', import.meta.url), {signal: controller.signal})
          .then(res => { if (!res.ok) throw new Error('Nedostupná nahrávka'); return res.arrayBuffer(); })
          .then(bytes => ac.decodeAudioData(bytes))
          .then(loopPoints);
        track = { controller, ready };
        this.tracks.set(key, track);
      }
      const {buffer, start, end} = await track.ready;
      if (this.session !== s || this.mix[key] === 0) return;
      const at = ac.currentTime + .02, finish = s.origin + s.duration, left = finish - at;
      if (left < .3) return;
      const src = ac.createBufferSource(), envelope = ac.createGain();
      src.buffer = buffer; src.loop = true; src.loopStart = start; src.loopEnd = end;
      src.connect(envelope); envelope.connect(this.channel(s, key));
      // Hlasitost uživatele a plynulý náběh či doznění jsou dvě samostatné obálky.
      const fade = s.id === 'calm' ? 3.6 : 1.8;
      const level = Math.min(1, left / fade);
      const rise = Math.min(left / 2, at < s.origin ? 1.4 : .38);
      envelope.gain.setValueAtTime(0, at);
      envelope.gain.linearRampToValueAtTime(level, at + rise);
      envelope.gain.setValueAtTime(level, Math.max(at + rise, finish - fade));
      envelope.gain.linearRampToValueAtTime(0, finish);
      src.start(at, start + ((at - s.origin + PREP) % (end - start)));
      src.stop(finish);
      s.ambient.push(src);
    } catch {
      // Chybějící zvuk neomezí ostatní vrstvy. Při dalším spuštění pokus opakujeme.
      if (this.tracks.get(key) === track) this.tracks.delete(key);
    } finally { s.loading.delete(key); }
  }
  prepare(id) {
    if (this.id === id && (this.worker || this.samples || this.buffer)) return;
    this.discard();
    this.id = id;
    try {
      const worker = this.worker = new Worker(new URL('./breath-score.js', import.meta.url));
      worker.onerror = () => { if (this.worker === worker) this.worker = null; };
      worker.onmessage = ({ data }) => {
        if (worker !== this.worker) return;
        this.worker = null;
        this.samples = data;
        this.schedule();
      };
      worker.postMessage({id, cycle: rhythms[id].cycle});
    } catch { this.discard(); } // Při nedostupnosti workeru zůstanou krátké zvukové pokyny.
  }
  discard() {
    for (const track of this.tracks.values()) track.controller.abort();
    this.tracks.clear();
    this.worker?.terminate();
    this.worker = this.samples = this.buffer = null;
  }
  elapsed() {
    const s = this.session;
    if (!s) return 0;
    return s.clock ? s.ac.currentTime - s.origin : (Date.now() - s.wall) / 1000;
  }
  play(id, duration, offset, ac, onInterrupt) {
    this.stop();
    const s = this.session = { id, duration, ac, wall: Date.now() - offset * 1000,
      levels: {}, loading: new Set(), ambient: [] };
    if (!ac) return;
    this.prepare(id);
    const connect = () => {
      if (s !== this.session) return;
      if (ac.state !== 'running') {
        if (s.clock) { onInterrupt(); return; }
        if (ac.state === 'interrupted') {
          // Při klepnutí během hovoru může být kontext přerušen už při vytvoření.
          setTimeout(() => { if (this.session === s && ac.state !== 'running') onInterrupt(); }, 0);
        }
        return;
      }
      if (s.clock) return;
      const pos = this.elapsed();
      s.origin = ac.currentTime - pos;
      s.clock = true;
      s.out = ac.createGain();
      s.out.connect(ac.destination);
      this.channel(s, 'guide');
      for (const key of layers[id]) if (this.mix[key]) this.startLayer(s, key);
      // Jeden klesající tón před nádechem, bez tikání jednotlivých sekund.
      if (pos < -1.6) {
        const f = { koh: 293.66, calm: 196, box: 261.63 }[id];
        this.note(f * 1.5, 0, .048, 1.7);
        this.note(f, .47, .046, 1.65);
      }
      this.schedule();
    };
    s.connect = connect;
    ac.addEventListener('statechange', connect);
    connect();
  }
  note(hz, delay, level, seconds) {
    const s = this.session;
    if (!s?.out) return;
    const {ac} = s, t = ac.currentTime + delay;
    const osc = ac.createOscillator(), gain = ac.createGain();
    osc.frequency.value = hz;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(level, t + .045);
    gain.gain.exponentialRampToValueAtTime(.0001, t + seconds);
    osc.connect(gain); gain.connect(s.levels.guide);
    osc.start(t); osc.stop(t + seconds);
  }
  cue(kind) {
    const s = this.session;
    if (!s?.out || s.source || kind === 'prep') return;
    if (kind === 'hold') {
      this.note(330, 0, .06, .23); this.note(330, .24, .05, .23);
    } else {
      const up = kind === 'in', root = s.id === 'calm' ? 196 : 294;
      this.note(root * (up ? 1 : 1.5), 0, .09, 1.6);
      this.note(root * (up ? 1.5 : 1), .32, .06, 1.55);
    }
  }
  schedule() {
    const s = this.session;
    if (!s?.clock || s.source || s.id !== this.id || (!this.buffer && !this.samples)) return;
    const { ac, origin, duration, id } = s;
    if (this.samples) {
      const { left, right, rate } = this.samples;
      const buffer = ac.createBuffer(2, left.length, rate);
      buffer.copyToChannel(left, 0); buffer.copyToChannel(right, 1);
      this.buffer = buffer; this.samples = null;
    }
    const source = ac.createBufferSource(), gain = ac.createGain();
    source.buffer = this.buffer; source.loop = true;
    source.connect(gain); gain.connect(s.levels.guide);
    // I při pomalé přípravě nebo zapnutí zvuku v průběhu navážeme uprostřed fáze.
    const start = Math.max(ac.currentTime + .016, origin), end = origin + duration;
    if (end - start < .12) { source.disconnect(); gain.disconnect(); return; }
    const offset = (start - origin) % source.buffer.duration;
    const fade = id === 'calm' ? 3 : 1.6;
    const level = Math.min(1, (end - start) / fade);
    gain.gain.setValueAtTime(0, start);
    const attack = Math.min((end - start) / 2, start === origin ? .028 : .22);
    gain.gain.linearRampToValueAtTime(level, start + attack);
    gain.gain.setValueAtTime(level, Math.max(start + attack, end - fade));
    gain.gain.linearRampToValueAtTime(0, end);
    source.start(start, offset);
    source.stop(end);
    s.source = source;
  }
  stop() {
    const s = this.session;
    if (!s) return;
    this.session = null;
    if (s.connect) s.ac.removeEventListener('statechange', s.connect);
    if (!s.out) return;
    const now = s.ac.currentTime;
    s.out.gain.setValueAtTime(1, now);
    s.out.gain.linearRampToValueAtTime(0, now + .045);
    if (s.source) s.source.stop(now + .05);
    for (const src of s.ambient) src.stop(now + .05);
    // Odpojit i v případě, že se při přechodu na pozadí zastavily hodiny audia.
    setTimeout(() => s.out.disconnect(), 70);
  }
}
