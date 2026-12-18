// Dva plynule navazující cykly na pozadí. Zvuk vzniká v telefonu i bez sítě.
// Výsledné stereo předáme bez kopírování a worker se ukončí.
const rate = 22050,
  TAU = 2 * Math.PI;
const { sin, cos, exp, sqrt } = Math;
const pitch = (n) => 440 * 2 ** ((n - 69) / 12);
const clamp = (t) => Math.max(0, Math.min(1, t));
function smooth(t) {
  t = clamp(t);
  return t * t * (3 - 2 * t);
}
function make(id, cycle) {
  const sun = id === 'koh',
    moon = id === 'calm',
    box = id === 'box',
    length = 2 * cycle,
    N = rate * length;
  let seed = 280178;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2147483648 - 1;
  }
  let l = new Float32Array(N),
    r = new Float32Array(N),
    dryL = new Float32Array(N),
    dryR = new Float32Array(N);
  // Delší dozvuky přes konec smyčky přičteme k jejímu začátku.
  function tone(start, f, dur, attack, dec, amp, pan, bright = 0, kick = 0) {
    const pos = Math.round(start * rate),
      end = Math.ceil(dur * rate);
    const a = amp * sqrt(1 - pan),
      b = amp * sqrt(1 + pan);
    const w = (TAU * f) / rate;
    for (let i = 0; i < end; i++) {
      const j = (pos + i + N) % N,
        t = i / rate;
      let v = (1 - exp(-t / attack)) * exp(-t / dec) * smooth((dur - t) / Math.max(0.15, 0.16 * dur));
      const phase = w * i + kick * (1 - exp(-t / 0.033));
      const x =
        v *
        (sin(phase) +
          bright *
            (0.58 * sin(2.001 * phase + 0.3) * exp(-t / (dec * 0.65)) +
              0.33 * sin(3.008 * phase + 0.14) * exp(-t / (dec * 0.38)) +
              0.12 * sin(5.013 * phase) * exp(-t / (dec * 0.17))));
      dryL[j] += a * x;
      dryR[j] += b * x;
    }
  }
  function key(at, note, level, pan, soft = 1) {
    const hz = pitch(note);
    let dur = (moon ? 1.38 : sun ? 1.04 : 0.56) * soft;
    tone(at, hz, dur * 5, 0.019 * soft, dur, level, pan, moon ? 0.28 : sun ? 0.66 : 0.39, 0.07);
    tone(at + 0.009, hz * 1.00165, dur * 4.6, 0.044 * soft, dur * 0.86, level * 0.29, -pan, 0.21);
    tone(at + 0.003, hz * 0.9985, dur * 5, 0.12 * soft, dur * 1.3, level * 0.18, pan, 0.05);
    tone(at + 0.006, hz * 2.013, dur * 2.4, 0.025, dur * 0.45, level * (moon ? 0.032 : 0.081), -0.43 * pan);
    tone(at + 0.001, hz * 3.97, 0.24, 0.006, 0.054, level * (moon ? 0.015 : 0.048), pan);
  }
  function swell(at, note, dur, level, pan) {
    let hz = pitch(note);
    for (const [delta, weight, p] of [
      [-0.0019, 0.45, pan - 0.27],
      [0.0009, 0.52, pan + 0.27],
      [0, 0.65, pan],
    ]) {
      const f = hz * (1 + delta),
        phase = random() * Math.PI,
        drift = 2.8 + random() * 1.28;
      const a = level * weight * sqrt(1 - p),
        b = level * weight * sqrt(1 + p);
      const from = Math.round(at * rate);
      for (let i = 0; i < dur * rate; i++) {
        const t = i / rate,
          q = t / dur,
          k = (i + from + N) % N;
        let u = TAU * f * t + phase + 0.07 * sin(drift * t + phase);
        let s = (0.5 - 0.5 * cos(TAU * q)) * (sin(u) + 0.165 * sin(2 * u + 0.6) + 0.036 * sin(3 * u + 0.2));
        dryL[k] += a * s;
        dryR[k] += b * s;
      }
    }
  }
  function pauseCue(at, high) {
    const base = high ? 392 : 261.626;
    for (let i = 0; i < 2; i++) {
      const f = base * (i ? 1.001 : 1);
      tone(at + i * 0.235, f, 0.86, 0.011, 0.16, i ? 0.13 : 0.19, i ? 0.09 : -0.09, 0.32, 0.4);
      tone(at + i * 0.235, f * 2.7, 0.3, 0.004, 0.046, 0.023, 0, 0.03, 0.5);
    }
  }
  for (let c = 0; c < 2; c++) {
    const s = c * cycle;
    if (sun) {
      // D4–F#4–A4, answering with A4–E4–D4.
      [
        [0, 62, 0.44, -0.06],
        [0.32, 66, 0.19, 0.19],
        [1.35, 69, 0.15, 0.25],
        [2.65, 74, 0.089, -0.23],
        [4.0, c ? 76 : 78, 0.042, 0.4],
        [5, 69, 0.38, 0.06],
        [5.36, 64, 0.19, -0.22],
        [6.58, 62, 0.148, 0.22],
        [8.29, c ? 54 : 57, 0.089, -0.14],
      ].forEach(([t, n, v, p]) => key(s + t, n, v, p));
      [
        [-2.7, 50, 12, 0.1, -0.04],
        [-0.65, 57, 9, 0.087, 0.33],
        [0.4, 66, 8, 0.057, -0.38],
        [1.9, c ? 76 : 73, 5.8, 0.026, 0.26],
        [3.1, c ? 47 : 43, 11, 0.068, 0.025],
        [4.8, 62, 7.1, 0.069, -0.2],
        [5.4, c ? 57 : 59, 6.6, 0.046, 0.35],
      ].forEach((a) => swell(s + a[0], ...a.slice(1)));
    } else if (moon) {
      // G3–B3–D4, returning to G3 on the long exhale.
      [
        [0, 55, 0.41, -0.09],
        [0.43, 59, 0.145, 0.16],
        [1.74, 62, 0.157, 0.21],
        [2.94, c ? 67 : 69, 0.052, -0.28],
        [4, 62, 0.34, 0.06],
        [4.55, 59, 0.152, -0.17],
        [6.08, 55, 0.126, 0.19],
        [7.95, 50, 0.061, -0.12],
      ].forEach(([t, n, v, p]) => key(s + t, n, v, p, 1.14));
      [
        [-3.5, 43, 13.2, 0.117, 0.04],
        [-2.8, 50, 11, 0.097, -0.17],
        [-1.28, 59, 9, 0.051, 0.23],
        [0.5, 62, 7.2, 0.061, -0.27],
        [2, 67, 5.4, 0.018, 0.34],
        [2.76, c ? 40 : 48, 11, 0.07, 0.07],
        [3, 55, 10, 0.072, 0.16],
        [4.16, c ? 50 : 52, 9, 0.043, -0.19],
      ].forEach((a) => swell(s + a[0], ...a.slice(1)));
    } else {
      [
        [0, 60, 0.37, -0.04],
        [0.32, 65, 0.13, 0.11],
        [1.56, 67, 0.12, 0.16],
        [2.68, 72, 0.084, -0.12],
        [8, 67, 0.36, 0.04],
        [8.36, 65, 0.144, -0.19],
        [9.54, 60, 0.138, 0.18],
        [10.78, 55, 0.067, 0.1],
      ].forEach(([t, n, v, p]) => key(s + t, n, v, p));
      pauseCue(s + 4, true);
      pauseCue(s + 12, false);
      [
        [-2, 48, 13, 0.074, -0.1],
        [0.48, 55, 8, 0.053, 0.29],
        [0.68, 67, 6, 0.037, -0.22],
        [4, 53, 12, 0.05, 0.15],
        [6.88, 60, 8, 0.035, -0.29],
        [8, 48, 11, 0.059, 0.12],
      ].forEach((a) => swell(s + a[0], ...a.slice(1)));
    }
  }
  // Jemný šum vede i mezi jednotlivými tóny. Při nádechu se rozjasní,
  // při výdechu ztmavne a vydechne do ticha. Během zádrže zůstane jen podkres.
  for (let c = 0; c < 2; c++) {
    const out = c ? dryR : dryL;
    let lo = 0,
      hi = 0,
      silk = 0;
    for (let i = 0; i < N; i++) {
      const t = i / rate,
        u = t % cycle,
        inhale = sun ? 5 : 4,
        exhale = box ? 8 : inhale;
      const up = u < inhale,
        down = u >= exhale && (!box || u < 12);
      const p = up ? u / inhale : down ? (u - exhale) / (box ? 4 : cycle - exhale) : 0;
      const flow = sin(Math.PI * p) * (up ? 0.52 + 0.64 * p : 1 - 0.56 * p);
      const air = random();
      lo += 0.052 * (air - lo);
      hi += (up ? 0.21 + 0.2 * p : 0.226 - 0.115 * p) * (moon ? 0.83 : 1) * (air - hi);
      silk += 0.48 * (hi - lo - silk);
      out[i] += silk * (0.006 + flow * (sun ? 0.072 : moon ? 0.057 : 0.048)) * smooth(Math.min(t, length - t) * 4);
    }
  }
  // Tlumené odrazy, rozptyl a přirozeně delší dozvuk večer.
  for (let ch = 0; ch < 2; ch++) {
    const src = ch ? dryR : dryL,
      other = ch ? dryL : dryR,
      out = ch ? r : l;
    for (let j = 0; j < N; j++) out[j] = src[j];
    const wet = new Float32Array(N);
    const delays = [0.0437, 0.0509, 0.0611, 0.0719, 0.0791, 0.0937, 0.10831, 0.12253];
    for (let d = 0; d < delays.length; d++) {
      const samples = Math.round((delays[d] + (ch ? 0.00041 * (d + 1) : 0)) * rate),
        pred = Math.round((0.022 + d * 0.0042) * rate);
      const delay = new Float32Array(samples),
        gain = 10 ** ((-3 * samples) / rate / (moon ? 3.77 : box ? 1.44 : 2.9));
      let low = 0;
      for (let i = 0; i < N * 2; i++) {
        let j = i % N,
          p = i % samples,
          x = delay[p];
        low += 0.58 * (x - low);
        delay[p] = 0.68 * src[(j + N - pred) % N] + 0.32 * other[(j + N - pred) % N] + low * gain;
        if (i >= N) wet[j] += x * (moon ? 0.091 : box ? 0.062 : 0.081);
      }
    }
    for (const tap of [0.01213, 0.00631, 0.00373, 0.00213]) {
      const len = Math.round((tap + ch * 0.00046) * rate),
        buf = new Float32Array(len),
        input = wet.slice();
      for (let i = 0; i < N * 2; i++) {
        const pos = i % len,
          j = i % N,
          x = input[j],
          v = buf[pos] - 0.58 * x;
        buf[pos] = x + 0.58 * v;
        if (i >= N) wet[j] = v;
      }
    }
    for (let i = 0; i < N; i++) out[i] += wet[i];
  }
  let peak = 0,
    power = 0;
  for (let j = 0; j < N; j++) {
    peak = Math.max(peak, Math.abs(l[j]), Math.abs(r[j]));
    power += l[j] ** 2 + r[j] ** 2;
  }
  let rms = sqrt(power / (2 * N)),
    gain = Math.min((moon ? 0.051 : box ? 0.056 : 0.063) / rms, 0.71 / peak);

  for (let j = 0; j < N; j++) {
    l[j] *= gain;
    r[j] *= gain;
  }
  return [l, r];
}
self.onmessage = ({ data: { id, cycle } }) => {
  const [left, right] = make(id, cycle);
  self.postMessage({ rate, left, right }, [left.buffer, right.buffer]);
  self.close();
};
