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

// Zvuk se připraví po otevření záložky, AudioContext se odemkne až klepnutím.
// V paměti zůstává jediná dvoucyklová smyčka. Její začátek i konec plánuje
// přímo zvuková karta, takže běh JS ani vynechaný snímek neposunou další nádech.
export class BreathGuide {
  prepare(id) {
    if (this.id === id && (this.worker || this.samples || this.buffer)) return;
    this.discard();
    this.id = id;
    try {
      const worker = this.worker = new Worker(new URL('./breath-score.js', import.meta.url));
      worker.onerror = () => { if (this.worker === worker) this.discard(); };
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
    const s = this.session = { id, duration, ac, wall: Date.now() - offset * 1000 };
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
    const {ac, out} = s, t = ac.currentTime + delay;
    const osc = ac.createOscillator(), gain = ac.createGain();
    osc.frequency.value = hz;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(level, t + .045);
    gain.gain.exponentialRampToValueAtTime(.0001, t + seconds);
    osc.connect(gain); gain.connect(out);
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
    source.connect(gain); gain.connect(s.out);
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
    // Odpojit i v případě, že se při přechodu na pozadí zastavily hodiny audia.
    setTimeout(() => s.out.disconnect(), 70);
  }
}
