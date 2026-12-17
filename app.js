// Denní plán – PWA. Preact + htm, bez build kroku.
import { html, render, Component } from './vendor/htm-preact.js';
import { habitsFor, modeFor, toMin, TIMELINE, FOOD } from './data.js';
const GOAL = 0.75; // den se počítá do série od 3/4 splněných návyků
class App extends Component {
  constructor(props) {
    super(props);
    const day = this.key(new Date());
    let cfg = { snd: true, hap: true, level: 1 };
    try { cfg = Object.assign(cfg, JSON.parse(localStorage.getItem('dp-settings') || '{}')); } catch (e) {}
    this.state = { tab: 'dnes', day: day, done: this.loadDone(day), level: [1, 2, 3].indexOf(cfg.level) >= 0 ? cfg.level : 1, snd: cfg.snd, hap: cfg.hap, scrolled: false, closing: false,
      pOn: false, pIdx: 0, pLeft: 0, pDur: 1, pRun: false, pDone: false, pEl: 0, reps: 0, log: {},
      bPat: 'koh', bOn: false, bLeft: 300, bPh: 0, bPhLeft: 0, bScale: 0.6, bDur: 1, dataMsg: '',
      min: this.nowMin(), cele: false, showPast: false, monthOff: 0, selDay: null, selBar: null, planMode: modeFor(new Date()), snooze: cfg.snooze || 0 };
    this.logVer = 0;
    // Časovače běží podle skutečného času (Date.now), ne podle počtu tiků.
    this.pEnd = null; this.pRem = null; this.elAcc = 0; this.elSince = null; this.saved = false; this.bStart = 0;
    let ts = '', tl = '';
    for (let i = 0; i < 60; i++) {
      const a = (i * 6 - 90) * Math.PI / 180, long = i % 5 === 0, r1 = long ? 92 : 98, r2 = 106;
      const seg = 'M' + (135 + r1 * Math.cos(a)).toFixed(1) + ' ' + (135 + r1 * Math.sin(a)).toFixed(1) + 'L' + (135 + r2 * Math.cos(a)).toFixed(1) + ' ' + (135 + r2 * Math.sin(a)).toFixed(1);
      if (long) tl += seg; else ts += seg;
    }
    this.tickS = ts; this.tickL = tl;
  }
  key(d) { return 'dp-done-' + d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  iso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  nowMin() { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); }
  loadDone(k) { try { const o = JSON.parse(localStorage.getItem(k) || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch (e) { return {}; } }
  // Po půlnoci (nebo po návratu do appky druhý den) načti odškrtnutí nového dne.
  syncDay() { const k = this.key(new Date()); if (k !== this.state.day) this.setState({ day: k, done: this.loadDone(k) }); }
  componentDidMount() {
    this.iv = setInterval(() => this.tick(), 250);
    this.onScroll = () => { const sc = (window.scrollY || document.documentElement.scrollTop || 0) > 44; if (sc !== this.state.scrolled) this.setState({ scrolled: sc }); };
    window.addEventListener('scroll', this.onScroll, { passive: true });
    this.raf = requestAnimationFrame((x) => this.figLoop(x));
    this.onVis = () => {
      if (document.hidden) {
        if (this.state.pOn && this.state.pRun) this.setRun(false);
        if (this.state.bOn) this.setState({ bOn: false, bScale: 0.6, bLeft: 300 });
      } else this.syncDay();
    };
    document.addEventListener('visibilitychange', this.onVis);
  }
  componentDidUpdate() {
    const s = this.state, want = (s.pOn && s.pRun) || s.bOn;
    if (want && !this.wl && !this.wlBusy && navigator.wakeLock) {
      this.wlBusy = true;
      navigator.wakeLock.request('screen').then((l) => { this.wl = l; l.addEventListener('release', () => { this.wl = null; }); }).catch(() => {}).finally(() => { this.wlBusy = false; });
    } else if (!want && this.wl) { try { this.wl.release(); } catch (e) {} this.wl = null; }
    const sh = s.pOn ? document.getElementById('dp-sheet') : null;
    if (sh && !this.sheetInit) { this.sheetInit = true; this.opener = document.activeElement; this.openSheet(sh); const b = sh.querySelector('button'); if (b) try { b.focus({ preventScroll: true }); } catch (e) {} }
    if (!s.pOn && this.sheetInit) { this.sheetInit = false; this.sheetY = 0; cancelAnimationFrame(this.spRaf); this.spRaf = 0; const o = this.opener; this.opener = null; if (o && o.isConnected) try { o.focus({ preventScroll: true }); } catch (e) {} }
  }
  componentWillUnmount() { clearInterval(this.iv); window.removeEventListener('scroll', this.onScroll); cancelAnimationFrame(this.raf); document.removeEventListener('visibilitychange', this.onVis); }
  figPose(k, t) {
    const per = { arms: 2.2, hips: 3, catcow: 5, light: 2.4, squat: 2.8, squatSlow: 4.2, pushup: 2.6, plank: 4, deep: 4, rest: 4 }[k] || 4;
    const p = (t / per) % 1, E = 0.5 - 0.5 * Math.cos(2 * Math.PI * p), ang = 2 * Math.PI * p, A = [100, 147];
    const P = { ankle: A, hip: [100, 79], T: 0, bend: 0, tilt: 0, kp: [1, 0], ep: [-1, 0], toe: [11, 3], hn: null, hf: null, arm: null, armF: null };
    if (k === 'arms') { P.arm = ang; P.armF = ang + 0.35; }
    else if (k === 'hips') { P.hip = [100 + 6 * Math.sin(ang), 80 + 1.5 * Math.cos(ang)]; P.T = -5 * Math.sin(ang); P.handOnHip = true; }
    else if (k === 'catcow') { P.hip = [86, 86]; P.T = 70; P.bend = 14 - 24 * E; P.tilt = 45 - 80 * E; P.handOnThigh = true; P.ep = [0.3, 1]; }
    else if (k === 'light') { P.hip = [100 - 14 * E, 79 + 17 * E]; P.T = 8 + 20 * E; P.armA = 175 - 80 * E; }
    else if (k === 'squat' || k === 'squatSlow') { const e = k === 'squatSlow' ? (p < 0.65 ? 0.5 - 0.5 * Math.cos(Math.PI * p / 0.65) : 0.5 + 0.5 * Math.cos(Math.PI * (p - 0.65) / 0.35)) : E;
      P.hip = [100 - 28 * e, 79 + 33 * e]; P.T = 6 + 36 * e; P.armA = 172 - 82 * e; }
    else if (k === 'pushup' || k === 'plank') {
      const b = (k === 'pushup' ? 23 - 15 * E : 12 + 0.7 * Math.sin(ang)) * Math.PI / 180, an = [42, 145];
      P.ankle = an; P.hip = [an[0] + 70 * Math.cos(b), an[1] - 70 * Math.sin(b)]; P.T = 90 - b * 180 / Math.PI; P.toe = [1, 5]; P.kp = [0, -1];
      if (k === 'pushup') { P.hn = [148.8, 148]; P.hf = [146.5, 148]; P.ep = [-0.6, -0.8]; }
      else { P.forearm = true; P.ep = [0, 1]; }
      P.straightLegs = true;
    }
    else if (k === 'deep') { P.hip = [73, 128 - 1.2 * E]; P.T = 30 + 2 * E; P.bend = 5; P.tilt = 5; P.handChest = true; P.ep = [0.4, 1]; P.kp = [1, -0.7]; }
    else { P.hip = [100, 79 - 0.8 * E]; P.armA = 178; P.ep = [-0.2, 0]; }
    return P;
  }
  ik(a, b, l1, l2, pref) {
    let dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 0.001;
    const mx = l1 + l2 - 0.01, mn = Math.abs(l1 - l2) + 0.01;
    let e = b; if (d > mx) { e = [a[0] + dx / d * mx, a[1] + dy / d * mx]; d = mx; } if (d < mn) d = mn;
    const th = Math.atan2(dy, dx), al = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))));
    const m1 = [a[0] + l1 * Math.cos(th + al), a[1] + l1 * Math.sin(th + al)], m2 = [a[0] + l1 * Math.cos(th - al), a[1] + l1 * Math.sin(th - al)];
    const dot = (m) => (m[0] - a[0]) * pref[0] + (m[1] - a[1]) * pref[1];
    return { m: dot(m1) >= dot(m2) ? m1 : m2, e: e };
  }
  drawFig(svg, k, t) {
    if (!svg._p) { svg._p = {}; ['lf', 'af', 'tr', 'lo', 'ln', 'ao', 'an', 'hd'].forEach((c) => { svg._p[c] = svg.querySelector('.' + c); }); }
    const el = svg._p; if (!el.tr) return;
    const P = this.figPose(k, t), TH = 36, SH = 34, TO = 46, UA = 26, FA = 24;
    const r = (deg) => deg * Math.PI / 180, f1 = (v) => v.toFixed(1);
    const T = r(P.T), u = [Math.sin(T), -Math.cos(T)], n = [-Math.cos(T), -Math.sin(T)];
    const hip = P.hip, sh = [hip[0] + TO * u[0], hip[1] + TO * u[1]];
    const ctrl = [(hip[0] + sh[0]) / 2 + n[0] * P.bend, (hip[1] + sh[1]) / 2 + n[1] * P.bend];
    const leg = (ank) => { const kn = this.ik(hip, ank, TH, SH, P.kp); const a = kn.e; return 'M' + f1(hip[0]) + ' ' + f1(hip[1]) + 'L' + f1(kn.m[0]) + ' ' + f1(kn.m[1]) + 'L' + f1(a[0]) + ' ' + f1(a[1]) + 'L' + f1(a[0] + P.toe[0]) + ' ' + f1(a[1] + P.toe[1]); };
    let knee = this.ik(hip, P.ankle, TH, SH, P.kp).m;
    const target = (far) => {
      if (P.arm != null) { const a = far ? P.armF : P.arm; return [sh[0] + 49.9 * Math.sin(a), sh[1] - 49.9 * Math.cos(a)]; }
      if (P.armA != null) { const a = r(P.armA + (far ? -6 : 0)); return [sh[0] + 49.5 * Math.sin(a), sh[1] - 49.5 * Math.cos(a)]; }
      if (P.handOnHip) return [hip[0] + 5, hip[1] - 6];
      if (P.handOnThigh) return [hip[0] + 0.78 * (knee[0] - hip[0]) + (far ? -2 : 0), hip[1] + 0.78 * (knee[1] - hip[1]) - 4];
      if (P.handChest) return [sh[0] + 17, sh[1] + 13];
      if (P.hn) return far ? P.hf : P.hn;
      if (P.forearm) return [sh[0] + 22 - (far ? 3 : 0), 148];
      return [sh[0] + 3, sh[1] + 49];
    };
    const arm = (far) => { const res = this.ik(sh, target(far), UA, FA, P.ep); return 'M' + f1(sh[0]) + ' ' + f1(sh[1]) + 'L' + f1(res.m[0]) + ' ' + f1(res.m[1]) + 'L' + f1(res.e[0]) + ' ' + f1(res.e[1]); };
    const ht = r(P.T + P.tilt), hc = [sh[0] + 17 * Math.sin(ht), sh[1] - 17 * Math.cos(ht)];
    const farA = [P.ankle[0] - (P.straightLegs ? 0 : 4), P.ankle[1]];
    const ln = leg(P.ankle), an = arm(false);
    el.lf.setAttribute('d', leg(farA)); el.af.setAttribute('d', arm(true));
    el.tr.setAttribute('d', 'M' + f1(hip[0]) + ' ' + f1(hip[1]) + 'Q' + f1(ctrl[0]) + ' ' + f1(ctrl[1]) + ' ' + f1(sh[0]) + ' ' + f1(sh[1]));
    el.lo.setAttribute('d', ln); el.ln.setAttribute('d', ln); el.ao.setAttribute('d', an); el.an.setAttribute('d', an);
    el.hd.setAttribute('cx', f1(hc[0])); el.hd.setAttribute('cy', f1(hc[1]));
  }
  figLoop(ts) {
    const reduce = this.reduced(), t = reduce ? 1.2 : ts / 1000;
    // Při Omezit pohyb jsou postavy statické: kreslí se jen nově vykreslené (bez data-drawn).
    document.querySelectorAll(reduce ? 'svg[data-fig]:not([data-drawn])' : 'svg[data-fig]').forEach((svg) => { try { this.drawFig(svg, svg.getAttribute('data-fig'), t); if (reduce) svg.setAttribute('data-drawn', ''); } catch (e) {} });
    if (this.state.bOn) { try { this.breathFrame(reduce); } catch (e) {} }
    this.raf = requestAnimationFrame((x) => this.figLoop(x));
  }
  reduced() { if (this.mq === undefined) { try { this.mq = window.matchMedia('(prefers-reduced-motion: reduce)'); } catch (e) { this.mq = null; } } return !!(this.mq && this.mq.matches); }
  // Pružina (Apple: response = rychlost v s, damping = tlumení; 1 = bez překmitu). Vždy startuje z aktuální polohy a rychlosti.
  spring(el, to, v0, response, damping, onDone) {
    cancelAnimationFrame(this.spRaf);
    const k = Math.pow(2 * Math.PI / response, 2), c = 4 * Math.PI * damping / response;
    let x = (this.sheetY || 0) - to, v = v0 || 0, last = performance.now();
    const step = (now) => {
      const dt = Math.min(0.064, (now - last) / 1000), n = Math.max(1, Math.ceil(dt / 0.004)), h = dt / n; last = now;
      for (let i = 0; i < n; i++) { v += (-k * x - c * v) * h; x += v * h; }
      if (Math.abs(x) < 0.5 && Math.abs(v) < 8) { x = 0; v = 0; }
      this.sheetY = to + x; el.style.transform = 'translateY(' + this.sheetY.toFixed(2) + 'px)';
      if (x === 0 && v === 0) { this.spRaf = 0; if (onDone) onDone(); return; }
      this.spRaf = requestAnimationFrame(step);
    };
    this.spRaf = requestAnimationFrame(step);
  }
  openSheet(el) {
    if (this.reduced()) { this.sheetY = 0; el.style.transform = 'none'; return; }
    this.sheetY = el.offsetHeight || window.innerHeight; el.style.transform = 'translateY(' + this.sheetY + 'px)';
    this.spring(el, 0, 0, 0.42, 1);
  }
  // Vlna rytmu dechu: 3 cykly vzoru na šířku 300. Nádech stoupá, výdech klesá, zádrž drží úroveň.
  waveY(P, t) {
    const C = P.reduce((a, p) => a + p[1], 0); let r = ((t % C) + C) % C, j = 0;
    while (j < P.length - 1 && r >= P[j][1]) { r -= P[j][1]; j++; }
    const e = 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, r / P[j][1])), k = P[j][2];
    let lvl = 0; if (k === 'in') lvl = e; else if (k === 'out') lvl = 1 - e; else { let q = j - 1; while (q >= 0 && P[q][2] === 'hold') q--; lvl = q >= 0 && P[q][2] === 'in' ? 1 : 0; }
    return 44 - 36 * lvl;
  }
  wavePath(P) {
    const C = P.reduce((a, p) => a + p[1], 0), T = 3 * C; let d = '';
    for (let i = 0; i <= 150; i++) { const t = T * i / 150; d += (i ? 'L' : 'M') + (300 * i / 150).toFixed(1) + ' ' + this.waveY(P, t).toFixed(1); }
    return d;
  }
  // Dech kreslený každý snímek podle skutečného času – plynulý, bez skoků po sekundách.
  breathFrame(reduce) {
    const c = document.getElementById('dp-bc'), ring = document.getElementById('dp-br'); if (!c) return;
    const P = this.pats()[this.state.bPat].ph, C = P.reduce((a, p) => a + p[1], 0), t = Math.max(0, (Date.now() - this.bStart) / 1000);
    let r = t % C, j = 0; while (j < P.length - 1 && r >= P[j][1]) { r -= P[j][1]; j++; }
    const f = Math.min(1, r / P[j][1]), e = 0.5 - 0.5 * Math.cos(Math.PI * f), kind = P[j][2], prev = P[(j + P.length - 1) % P.length][2];
    const sc = kind === 'in' ? 0.6 + 0.7 * e : kind === 'out' ? 1.3 - 0.7 * e : (prev === 'in' ? 1.3 : 0.6);
    if (reduce) { c.style.transform = 'scale(0.95)'; c.style.opacity = (0.35 + 0.65 * (sc - 0.6) / 0.7).toFixed(3); }
    else { c.style.transform = 'scale(' + sc.toFixed(4) + ')'; c.style.opacity = '1'; }
    if (ring) ring.setAttribute('stroke-dasharray', (766.5 * f).toFixed(1) + ' 767');
    const wc = document.getElementById('dp-wc'), wd = document.getElementById('dp-wd');
    if (wc && wd) { const x = 300 * ((t % (3 * C)) / (3 * C)); wc.setAttribute('width', x.toFixed(1)); wd.setAttribute('cx', x.toFixed(1)); wd.setAttribute('cy', this.waveY(P, t).toFixed(1)); }
  }
  dragDown(e) {
    if (e.button > 0 || this.dg) return; // jen jeden prst
    const el = document.getElementById('dp-sheet'); if (!el) return;
    this.dg = { y0: e.clientY, base: this.sheetY || 0, y: this.sheetY || 0, on: false, el: el, id: e.pointerId, tgt: e.currentTarget, h: [{ y: e.clientY, t: performance.now() }] };
    // Chycení během pohybu: zastav pružinu a pokračuj z aktuální polohy (i když se panel právě zavíral).
    if (this.spRaf) { cancelAnimationFrame(this.spRaf); this.spRaf = 0; this.dg.on = true; try { e.currentTarget.setPointerCapture(e.pointerId); } catch (x) {} }
    if (this.state.closing) { this.closeAfter = null; this.setState({ closing: false }); }
  }
  dragMove(e) {
    const d = this.dg; if (!d || e.pointerId !== d.id) return;
    const dy = e.clientY - d.y0;
    if (!d.on) { if (Math.abs(dy) < 10) return; d.on = true; d.y0 += dy > 0 ? 10 : -10; try { d.tgt.setPointerCapture(d.id); } catch (x) {} }
    const H = d.el.offsetHeight || 800, raw = d.base + (e.clientY - d.y0);
    d.y = raw >= 0 ? raw : -(-raw * H * 0.55) / (H + 0.55 * -raw); // gumový odpor nahoru
    this.sheetY = d.y; d.el.style.transform = 'translateY(' + d.y.toFixed(2) + 'px)';
    d.h.push({ y: e.clientY, t: performance.now() }); if (d.h.length > 6) d.h.shift();
  }
  dragUp(e) {
    const d = this.dg; if (!d || (e && e.pointerId !== d.id)) return; this.dg = null;
    if (!d.on) return;
    this.justDragged = true; setTimeout(() => { this.justDragged = false; }, 80);
    const a = d.h[0], b = d.h[d.h.length - 1], v = (b.y - a.y) / Math.max(1, b.t - a.t) * 1000;
    const proj = d.y + (v / 1000) * 0.99 / (1 - 0.99), H = d.el.offsetHeight || 800;
    if (proj > H * 0.3 && v > -100) this.closeSheet(v);
    else { this.spring(d.el, 0, v, 0.36, Math.abs(v) > 300 ? 0.82 : 1); }
  }
  closeSheet(v, after) {
    const el = document.getElementById('dp-sheet');
    this.closeAfter = after || {};
    const finish = () => {
      if (this.state.pOn && !this.state.pDone && !this.saved) this.saveSession(false);
      this.pEnd = null; this.pRem = null; this.elSince = null;
      this.setState(Object.assign({ pOn: false, pRun: false, closing: false }, this.closeAfter || {}));
    };
    this.setState({ closing: true });
    if (!el || this.reduced()) { finish(); return; }
    const H = el.offsetHeight || 800;
    this.spring(el, H, Math.max(v || 0, 0), 0.34, 1, () => { if (this.state.closing) finish(); });
  }
  audio() {
    try {
      if (!this.ac) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; this.ac = new A(); }
      if (this.ac.state === 'suspended') this.ac.resume();
      return this.ac;
    } catch (e) { return null; }
  }
  tone(f, d, v, when) {
    const a = this.audio(); if (!a) return;
    // Měkký „zvonkový“ tón: sinus + tichý alikvot o oktávu výš, přes dolní propust, s delším dozníváním.
    const t = a.currentTime + (when || 0), g = a.createGain(), lp = a.createBiquadFilter(), tail = Math.max(d, 0.09) * 1.6;
    lp.type = 'lowpass'; lp.frequency.value = Math.min(6000, f * 3); lp.Q.value = 0.3;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + tail);
    [[1, 1], [2, 0.12]].forEach(([m, lv]) => {
      const o = a.createOscillator(), og = a.createGain(); o.type = 'sine'; o.frequency.value = f * m; og.gain.value = lv;
      o.connect(og); og.connect(lp); o.start(t); o.stop(t + tail + 0.05);
    });
    lp.connect(g); g.connect(a.destination);
  }
  buzz(p, force) {
    if (!force && !this.state.hap) return;
    try { if (navigator.vibrate && navigator.vibrate(p)) return; } catch (e) {}
    try { const l = document.getElementById('dp-hap'); if (l) { const x = window.scrollX, y = window.scrollY, ae = document.activeElement; l.click(); if (window.scrollY !== y || window.scrollX !== x) window.scrollTo(x, y); if (ae && ae.focus && ae !== document.activeElement) ae.focus({ preventScroll: true }); } } catch (e) {}
  }
  fx(k) {
    const S = this.state.snd;
    // Zvuk jen tam, kde nese informaci: odškrtnutí, splnění, pokyny při tréninku a dechu. Navigace a běžná tlačítka jsou tichá.
    if (k === 'hold') { if (S) this.tone(1400, 0.03, 0.04); this.buzz(8); }
    else if (k === 'check') { if (S) { this.tone(880, 0.08, 0.12); this.tone(1320, 0.14, 0.1, 0.07); } this.buzz(15); }
    else if (k === 'uncheck') { this.buzz(8); }
    else if (k === 'count') { if (S) this.tone(660, 0.12, 0.14); this.buzz(20); }
    else if (k === 'go') { if (S) this.tone(880, 0.22, 0.2); this.buzz([30, 40, 30]); }
    else if (k === 'rest') { if (S) this.tone(523, 0.3, 0.16); this.buzz(40); }
    else if (k === 'log') { if (S) { this.tone(660, 0.09, 0.15); this.tone(990, 0.18, 0.15, 0.08); } this.buzz(25); }
    else if (k === 'done') { if (S) [660, 880, 1175, 1568].forEach((f, i) => this.tone(f, 0.32, 0.15, i * 0.12)); this.buzz([40, 60, 40, 60, 80]); }
    else if (k === 'in') { if (S) this.tone(392, 1.1, 0.07); this.buzz(10); }
    else if (k === 'out') { if (S) this.tone(294, 1.1, 0.06); this.buzz(10); }
  }
  saveCfg(o) { this.setState(o); try { localStorage.setItem('dp-settings', JSON.stringify({ snd: this.state.snd, hap: this.state.hap, level: this.state.level, snooze: this.state.snooze, ...o })); } catch (e) {} }
  setDone(id, v) {
    // Vždy zapisuj do dnešního dne – i když appka zůstala otevřená přes půlnoc.
    const k = this.key(new Date()), done = Object.assign({}, k === this.state.day ? this.state.done : {}, this.loadDone(k)); done[id] = v;
    try { localStorage.setItem(k, JSON.stringify(done)); } catch (e) {}
    const H = habitsFor(new Date()), was = H.every(([h]) => (k === this.state.day ? this.state.done : {})[h]), all = H.every(([h]) => done[h]);
    this.setState({ day: k, done: done, lastChk: v ? id : null });
    if (all && !was && v) { this.celebrate(); return true; }
    return false;
  }
  // Historie tréninků: dp-log = pole { date, t, lvl, sec, done, sets: { 'Dřepy-1': 12, … } }.
  // Načtení historie s očištěním: vadné záznamy (např. z ruční úpravy nebo staré zálohy) se přeskočí, aby appka nespadla.
  loadLog() {
    let a = []; try { a = JSON.parse(localStorage.getItem('dp-log') || '[]'); } catch (e) {}
    if (!Array.isArray(a)) return [];
    const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
    return a.filter((x) => x && typeof x === 'object' && typeof x.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x.date)).map((x) => {
      const sets = {}; if (x.sets && typeof x.sets === 'object' && !Array.isArray(x.sets)) Object.keys(x.sets).forEach((k) => { if (typeof x.sets[k] === 'number' && isFinite(x.sets[k])) sets[k] = x.sets[k]; });
      const lvl = num(x.lvl, 1);
      return { date: x.date, t: num(x.t, 0), lvl: lvl >= 1 && lvl <= 3 ? Math.round(lvl) : 1, sec: num(x.sec, 0), done: !!x.done, sets: sets };
    });
  }
  saveSession(done) {
    const s = this.state;
    if (!done && !Object.keys(s.log).length) return;
    this.saved = true;
    const a = this.loadLog(), now = new Date();
    a.push({ date: this.iso(now), t: now.getTime(), lvl: s.level, sec: Math.round(this.pElapsed() / 1000), done: !!done, sets: Object.assign({}, s.log) });
    try { localStorage.setItem('dp-log', JSON.stringify(a.slice(-500))); } catch (e) {}
    this.logVer++;
  }
  pElapsed() { return this.elAcc + (this.elSince != null ? Date.now() - this.elSince : 0); }
  setRun(run) {
    const n = Date.now();
    if (!run && this.elSince != null) { if (this.pEnd != null) { this.pRem = Math.max(0, this.pEnd - n); this.pEnd = null; } this.elAcc += n - this.elSince; this.elSince = null; }
    if (run && this.elSince == null) { if (this.pRem != null) { this.pEnd = n + this.pRem; this.pRem = null; } this.elSince = n; }
    this.setState({ pRun: run });
  }
  adjust(ds) {
    const n = Date.now(), cur = this.pEnd != null ? this.pEnd - n : (this.pRem || 0), nv = Math.max(1000, cur + ds * 1000);
    if (this.pEnd != null) this.pEnd = n + nv; else this.pRem = nv;
    const left = Math.ceil(nv / 1000);
    this.setState({ pLeft: left, pDur: Math.max(this.state.pDur, left) });
  }
  // Záloha: všechny klíče dp-* do jednoho JSON souboru.
  async exportData() {
    const o = {};
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.indexOf('dp-') === 0) o[k] = localStorage.getItem(k); }
    const txt = JSON.stringify({ app: 'denni-plan', v: 1, at: new Date().toISOString(), data: o }), name = 'denni-plan-zaloha-' + this.iso(new Date()) + '.json';
    try {
      const f = new File([txt], name, { type: 'application/json' });
      if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f] }); this.flash('Záloha uložena'); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'application/json' })); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    this.flash('Záloha stažena');
  }
  importData(e) {
    const inp = e.currentTarget, file = inp.files && inp.files[0]; if (!file) return;
    const r = new FileReader();
    r.onload = () => {
      inp.value = '';
      let o = null; try { o = JSON.parse(r.result); } catch (x) {}
      if (!o || o.app !== 'denni-plan' || !o.data || typeof o.data !== 'object') { this.flash('Soubor není záloha Denního plánu'); this.fx('uncheck'); return; }
      const keys = Object.keys(o.data).filter((k) => k.indexOf('dp-') === 0 && typeof o.data[k] === 'string');
      const when = o.at ? new Date(o.at).toLocaleDateString('cs-CZ') : '?';
      if (!window.confirm('Obnovit zálohu z ' + when + '? Dny a nastavení ze zálohy přepíšou ty v telefonu.')) return;
      try { keys.forEach((k) => localStorage.setItem(k, o.data[k])); } catch (x) { this.flash('Obnova se nepovedla'); return; }
      let cfg = {}; try { cfg = JSON.parse(localStorage.getItem('dp-settings') || '{}') || {}; } catch (x) {}
      const k = this.key(new Date());
      this.setState({ day: k, done: this.loadDone(k), level: [1, 2, 3].indexOf(cfg.level) >= 0 ? cfg.level : this.state.level,
        snd: cfg.snd != null ? !!cfg.snd : this.state.snd, hap: cfg.hap != null ? !!cfg.hap : this.state.hap });
      this.logVer++; this.fx('check'); this.flash('Záloha obnovena');
    };
    r.readAsText(file);
  }
  // Oslava splněného dne: kroužek se dovře, jemná vlna, zvuk a vibrace ve stejný okamžik.
  celebrate() {
    clearTimeout(this.celeT);
    this.setState({ cele: true });
    this.fx('done');
    this.celeT = setTimeout(() => this.setState({ cele: false }), 1800);
  }
  startPlayerFn() { this.elAcc = 0; this.elSince = Date.now(); this.saved = false; this.setState({ pOn: true, pRun: true, pDone: false, pEl: 0, log: {} }); this.enterStep(0); }
  flash(m) { clearTimeout(this.msgT); this.setState({ dataMsg: m }); this.msgT = setTimeout(() => this.setState({ dataMsg: '' }), 3500); }
  cfg(k) { return { 1: { r: 3, sq: 12, pu: 8, pl: 30, rest: 45 }, 2: { r: 3, sq: 15, pu: 11, pl: 40, rest: 40 }, 3: { r: 4, sq: 20, pu: 13, pl: 50, rest: 30, slow: 1 } }[k]; }
  plan(k) {
    const L = this.cfg(k), s = [];
    [['Kroužení paží', '10× dopředu, 10× dozadu'], ['Kroužení boky', 'Pomalu, oběma směry'], ['Kočka–kráva', 'Ve stoje, dlaně nad koleny'], ['Lehké dřepy', 'Polovičním rozsahem']]
      .forEach(([n, c], i) => s.push({ n: n, kind: 'time', d: 30, cue: c, seg: 0, lab: 'ROZCVIČKA', fig: ['arms', 'hips', 'catcow', 'light'][i] }));
    for (let r = 1; r <= L.r; r++) {
      const lab = 'Kolo ' + r + ' ze ' + L.r;
      s.push({ n: 'Dřepy', kind: 'reps', target: L.sq, cue: 'Boky dozadu, paty na zemi' + (L.slow ? ', 3 s dolů' : ''), fig: L.slow ? 'squatSlow' : 'squat', seg: r, round: r, lab: lab });
      s.push({ n: 'Kliky', kind: 'reps', target: L.pu, cue: 'Tělo jako prkno, lokty 45°', fig: 'pushup', seg: r, round: r, lab: lab });
      s.push({ n: 'Plank', kind: 'time', d: L.pl, cue: 'Pánev podsadit, normálně dýchat', fig: 'plank', seg: r, round: r, lab: lab });
      if (r < L.r) s.push({ n: 'Odpočinek', kind: 'rest', d: L.rest, cue: 'Volně dýchej, napij se', fig: 'rest', seg: r, round: r, lab: lab });
    }
    s.push({ n: 'Hluboký dřep', kind: 'time', d: 45, cue: 'Paty dole, lokty tlačí kolena ven', fig: 'deep', seg: L.r + 1, lab: 'ZÁVĚR' });
    return s;
  }
  enterStep(i, quiet) {
    const st = this.plan(this.state.level);
    if (i >= st.length) {
      if (this.elSince != null) { this.elAcc += Date.now() - this.elSince; this.elSince = null; }
      this.pEnd = null; this.pRem = null;
      this.setState({ pDone: true, pRun: false, pEl: Math.floor(this.elAcc / 1000) });
      this.setDone('trenink', true); this.saveSession(true); this.fx('done'); return;
    }
    const x = st[i];
    if (!quiet) this.fx(x.kind === 'rest' ? 'rest' : 'go');
    this.pEnd = null; this.pRem = null;
    if (x.d) { if (this.elSince != null) this.pEnd = Date.now() + x.d * 1000; else this.pRem = x.d * 1000; }
    this.setState({ pIdx: i, pLeft: x.d || 0, pDur: x.d || 1, reps: x.target || 0 });
  }
  pats() {
    return { koh: { n: 'Ráno', s: '5 – 5', t: 'Koherence', ph: [['Nádech', 5, 'in'], ['Výdech', 5, 'out']] },
      calm: { n: 'Večer', s: '4 – 6', t: 'Zklidnění', ph: [['Nádech', 4, 'in'], ['Výdech', 6, 'out']] },
      box: { n: 'Box', s: '4-4-4-4', t: 'Box dýchání', ph: [['Nádech', 4, 'in'], ['Zadrž', 4, 'hold'], ['Výdech', 4, 'out'], ['Zadrž', 4, 'hold']] } };
  }
  enterPhase(i) {
    const P = this.pats()[this.state.bPat].ph, p = P[i % P.length];
    const sc = p[2] === 'in' ? 1.3 : p[2] === 'out' ? 0.6 : this.state.bScale;
    this.fx(p[2]);
    this.setState({ bPh: i, bPhLeft: p[1], bScale: sc, bDur: p[1] });
  }
  // Běží 4× za sekundu; stav se mění jen při změně zobrazené sekundy nebo fáze.
  tick() {
    this.syncDay();
    const mm = this.nowMin(); if (mm !== this.state.min) this.setState({ min: mm });
    const s = this.state, n = Date.now();
    if (s.pOn && s.pRun && !s.pDone && this.elSince != null) {
      const o = {}, el = Math.floor(this.pElapsed() / 1000);
      if (el !== s.pEl) o.pEl = el;
      if (this.pEnd != null && this.pEnd - n <= 0) { this.setState(o); this.enterStep(s.pIdx + 1); }
      else {
        if (this.pEnd != null) { const left = Math.ceil((this.pEnd - n) / 1000); if (left !== s.pLeft) { o.pLeft = left; if (left <= 3) this.fx('count'); } }
        if (Object.keys(o).length) this.setState(o);
      }
    }
    if (s.bOn) {
      const P = this.pats()[s.bPat].ph, C = P.reduce((a, p) => a + p[1], 0), t = (n - this.bStart) / 1000;
      if (t >= Math.ceil(300 / C) * C) {
        // Konec vždy po dokončeném cyklu (před dalším nádechem).
        this.setState({ bOn: false, bScale: 0.6, bDur: 1.5, bLeft: 300 });
        this.setDone(s.bPat === 'calm' ? 'dech2' : 'dech1', true); this.fx('done'); return;
      }
      const cyc = Math.floor(t / C); let r = t - cyc * C, j = 0;
      while (j < P.length - 1 && r >= P[j][1]) { r -= P[j][1]; j++; }
      const abs = cyc * P.length + j, left = Math.max(0, 300 - Math.floor(t)), phLeft = Math.ceil(P[j][1] - r);
      if (abs !== s.bPh) this.enterPhase(abs);
      const o = {};
      if (left !== s.bLeft) o.bLeft = left;
      if (abs === s.bPh && phLeft !== s.bPhLeft) o.bPhLeft = phLeft;
      if (Object.keys(o).length) this.setState(o);
    }
  }
  // ---- Přehled: podíl splněných návyků, série, měsíc, tréninky ----
  dayFrac(d) {
    const k = this.key(d), o = k === this.state.day ? this.state.done : this.loadDone(k), H = habitsFor(d);
    return H.filter(([id]) => o[id]).length / H.length;
  }
  isClean(x) {
    const L = this.cfg(x.lvl); if (!L || !x.done) return false;
    for (let r = 1; r <= L.r; r++) if ((x.sets['Dřepy-' + r] || 0) < L.sq || (x.sets['Kliky-' + r] || 0) < L.pu) return false;
    return true;
  }
  stats() {
    const s = this.state, mk = s.day + '|' + JSON.stringify(s.done) + '|' + this.logVer + '|' + s.level + '|' + s.snooze;
    if (this.memo && this.memo.k === mk) return this.memo.v;
    const noon = (d) => { const x = new Date(d); x.setHours(12, 0, 0, 0); return x; };
    // Série: od dneška (nebo od včerejška, dokud dnešek ještě není splněný) zpět.
    let cur = 0; const d = noon(new Date());
    if (this.dayFrac(d) < GOAL) d.setDate(d.getDate() - 1);
    while (cur < 3650 && this.dayFrac(d) >= GOAL) { cur++; d.setDate(d.getDate() - 1); }
    // Nejdelší série ze všech uložených dnů.
    const good = [];
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i), m = k && /^dp-done-(\d+)-(\d+)-(\d+)$/.exec(k); if (m) { const x = new Date(+m[1], +m[2] - 1, +m[3], 12); if (this.dayFrac(x) >= GOAL) good.push(x.getTime()); } } } catch (e) {}
    good.sort((a, b) => a - b);
    let best = 0, run = 0;
    good.forEach((t, i) => { run = i && Math.round((t - good[i - 1]) / 864e5) === 1 ? run + 1 : 1; best = Math.max(best, run); });
    best = Math.max(best, cur);
    const log = this.loadLog(), done = log.filter((x) => x.done);
    const trainDays = {}; done.forEach((x) => { trainDays[x.date] = true; });
    // Návrh další úrovně: poslední 2 dokončené tréninky (různé dny) na aktuální úrovni, oba čisté.
    const last2 = done.slice(-2);
    const ready = s.level < 3 && last2.length === 2 && last2.every((x) => x.lvl === s.level && this.isClean(x)) && last2[0].date !== last2[1].date && s.snooze !== last2[1].t;
    const v = { cur: cur, best: best, done: done, trainDays: trainDays, ready: ready, last2: last2 };
    this.memo = { k: mk, v: v };
    return v;
  }
  renderVals() {
    const s = this.state, lvl = s.level, L = this.cfg(lvl), steps = this.plan(lvl);
    const fmt = (x) => { x = Math.max(0, Math.round(x)); return Math.floor(x / 60) + ':' + String(x % 60).padStart(2, '0'); };
    const fmt2 = (x) => String(Math.floor(x / 60)).padStart(2, '0') + ':' + String(x % 60).padStart(2, '0');
    const estSec = steps.reduce((a, b) => a + (b.d || 45), 0);
    const W = '#F2F2F2', M = '#9A9CA3', F = '#85878E';
    // habits – rozvrh podle dne (pracovní den / víkend), zmeškané = 30 min po čase a neodškrtnuté
    const now = new Date(), nowM = s.min, H = habitsFor(now);
    const habits = H.map(([id, t, n]) => { const d = !!s.done[id], late = !d && toMin(t) + 30 < nowM; return { t: t, n: n, pressed: d ? 'true' : 'false',
      col: d ? F : W, deco: d ? 'line-through' : 'none', on: d, off: !d, anim: d && s.lastChk === id, tcol: late ? W : M, tw: late ? '700' : '400', late: late,
      label: n + ', ' + t + (d ? ', splněno' : late ? ', zmeškáno' : ''),
      toggle: () => { if (!this.setDone(id, !d)) this.fx(d ? 'uncheck' : 'check'); } }; });
    const doneN = H.filter(([id]) => s.done[id]).length, lateN = habits.filter((h) => h.late).length;
    const ringC = 2 * Math.PI * 24, dayDash = (ringC * doneN / H.length).toFixed(1) + ' ' + ringC.toFixed(1);
    const plural = (n, a, b, c) => n === 1 ? a : n >= 2 && n <= 4 ? b : c;
    const nx = H.find(([id, t]) => !s.done[id] && toMin(t) + 30 >= nowM), firstLate = H.find(([id, t]) => !s.done[id] && toMin(t) + 30 < nowM);
    const pick = nx || firstLate;
    let nowLabel = 'DNES', nowName = 'Den splněn', nowSub = 'Všech ' + H.length + ' návyků hotovo';
    if (pick) {
      const diff = toMin(pick[1]) - nowM;
      nowLabel = !nx ? 'ZMEŠKANÉ' : diff > 0 ? 'ZA ' + (diff >= 60 ? Math.floor(diff / 60) + ' H' + (diff % 60 ? ' ' + (diff % 60) + ' MIN' : '') : diff + ' MIN') : 'TEĎ';
      nowName = pick[2];
      nowSub = pick[1] + (lateN && nx ? ' · ' + lateN + ' ' + plural(lateN, 'zmeškaný', 'zmeškané', 'zmeškaných') : '');
    }
    // Časová osa dne: návyky podle času, mezery ≥ 3 h jako přerušovaná čára, bílá čára „teď“ a zvýrazněný další návyk.
    const hm = (x) => { const h = Math.floor(x / 60), m = x % 60; return h ? h + ' h' + (m ? ' ' + m + ' min' : '') : m + ' min'; };
    const nowTxt = String(Math.floor(nowM / 60)).padStart(2, '0') + ':' + String(nowM % 60).padStart(2, '0');
    // Hotové návyky před „teď“ se sbalí do jednoho řádku, aby byl další návyk vidět bez posouvání.
    const pastDone = H.filter(([id, t]) => s.done[id] && toMin(t) <= nowM && s.lastChk !== id).length, hidePast = pastDone > 0 && !s.showPast;
    const tl = []; let nowPut = false, prevT = null;
    if (pastDone) tl.push({ kind: 'past', key: 'past', n: pastDone, open: !!s.showPast, label: pastDone + ' ' + plural(pastDone, 'hotový', 'hotové', 'hotových'),
      toggle: () => this.setState({ showPast: !s.showPast }) });
    H.forEach(([id, t], i) => {
      const tm = toMin(t), h = habits[i];
      if (hidePast && h.on && tm <= nowM && s.lastChk !== id) return; // právě odškrtnutý zůstane vidět
      if (!hidePast && prevT != null && tm - prevT >= 180) tl.push({ kind: 'gap', label: hm(tm - prevT), key: 'g' + i });
      prevT = tm;
      if (!nowPut && tm > nowM) { nowPut = true; tl.push({ kind: 'now', key: 'now' }); }
      const isNext = pick && pick[0] === id;
      const act = !isNext ? null : id === 'trenink' ? 'start' : id === 'dech1' || id === 'dech2' ? 'breath' : 'check';
      tl.push(Object.assign({}, h, { kind: isNext ? 'next' : 'row', key: id, act: act, hint: h.late && firstLate && firstLate[0] === id,
        actLabel: act === 'start' ? 'Začít trénink' : act === 'breath' ? 'Spustit dech' : 'Odškrtnout: ' + h.n,
        doAct: act === 'start' ? () => this.startPlayerFn() : act === 'breath' ? () => { try { window.scrollTo(0, 0); } catch (x) {} this.setState({ tab: 'dech', bPat: id === 'dech2' ? 'calm' : 'koh', bOn: false, bLeft: 300 }); } : () => { if (!this.setDone(id, true)) this.fx('check'); } }));
    });
    if (!nowPut) tl.push({ kind: 'now', key: 'now' });
    const bars = H.map(([id], i) => ({ c: s.done[id] ? 'd' : habits[i].late ? 'm' : '', delay: i * 45 + 'ms' }));
    // week strip – kroužek kolem dne = podíl splněných návyků
    const dn = ['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne'], wC = 2 * Math.PI * 18.5;
    const mon = new Date(now); mon.setDate(now.getDate() - ((now.getDay() + 6) % 7));
    const week = dn.map((n, i) => { const d = new Date(mon); d.setDate(mon.getDate() + i); d.setHours(12, 0, 0, 0); const today = d.toDateString() === now.toDateString();
      const future = !today && d > now, fr = future ? 0 : (today ? doneN / H.length : this.dayFrac(d));
      return { n: n, d: d.getDate(), bg: today ? W : 'transparent', fg: today ? '#101114' : (future ? F : W), lc: today ? W : M,
        track: future ? 'transparent' : '#25262B', arcOp: fr > 0 ? 1 : 0, dash: (wC * fr).toFixed(1) + ' ' + wC.toFixed(1),
        label: dn[i] + ' ' + d.getDate() + '.' + (future ? '' : ', splněno ' + Math.round(fr * 100) + ' %') }; });
    const st = this.stats();
    // měsíční přehled
    const mDate = new Date(now.getFullYear(), now.getMonth() + s.monthOff, 1, 12);
    const mDays = new Date(mDate.getFullYear(), mDate.getMonth() + 1, 0).getDate(), lead = (mDate.getDay() + 6) % 7, cells = [];
    for (let i = 0; i < lead; i++) cells.push({ empty: true });
    for (let dd = 1; dd <= mDays; dd++) {
      const d = new Date(mDate.getFullYear(), mDate.getMonth(), dd, 12), iso = this.iso(d), today = d.toDateString() === now.toDateString(), future = !today && d > now;
      const fr = future ? 0 : this.dayFrac(d), tr = !future && (st.trainDays[iso] || !!(today ? s.done : this.loadDone(this.key(d))).trenink);
      const bg = future || fr === 0 ? 'transparent' : fr >= 1 ? W : fr >= GOAL ? '#9A9CA3' : fr >= 0.4 ? '#4A4C52' : '#2E3036';
      cells.push({ d: dd, fr: future ? null : fr, bg: bg, fg: fr >= GOAL && !future ? '#101114' : future ? '#6E7077' : W, ring: today ? W : 'transparent', dot: tr ? W : 'transparent', sel: s.selDay === iso,
        label: dd + '. ' + (future ? '' : Math.round(fr * 100) + ' %' + (tr ? ', trénink' : '')),
        pick: () => { if (future) return; this.setState({ selDay: s.selDay === iso ? null : iso }); },
        info: ['Neděle', 'Pondělí', 'Úterý', 'Středa', 'Čtvrtek', 'Pátek', 'Sobota'][d.getDay()] + ' ' + dd + '. · ' + Math.round(fr * habitsFor(d).length) + '/' + habitsFor(d).length + ' návyků' + (tr ? ' · trénink' : '') });
    }
    const selCell = cells.find((c) => c.sel);
    const trMonth = cells.filter((c) => !c.empty && c.dot === W).length;
    // Podíl splněných návyků v zobrazeném měsíci (jen dny do dneška).
    const pastCells = cells.filter((c) => !c.empty && c.fr != null);
    const monthPct = pastCells.length ? Math.round(100 * pastCells.reduce((a, c) => a + c.fr, 0) / pastCells.length) : 0;
    // graf tréninků – posledních 10 dokončených, opakování za trénink
    const recent = st.done.slice(-10), Lc = L;
    const series = [['Dřepy', 'Dřepy-', Lc.r * Lc.sq], ['Kliky', 'Kliky-', Lc.r * Lc.pu]].map(([name, pre, goal]) => {
      const vals = recent.map((x) => Object.keys(x.sets).filter((k) => k.indexOf(pre) === 0).reduce((a, k) => a + (x.sets[k] || 0), 0));
      const max = Math.max(goal, ...vals, 1) * 1.15, n = Math.max(vals.length, 1), gap = 6, bw = Math.min(28, (300 - gap * (n - 1)) / n), x0 = 300 - (bw + gap) * vals.length + gap;
      const sel = s.selBar != null && s.selBar < vals.length ? s.selBar : vals.length - 1;
      return { name: name, goalY: (96 - 96 * goal / max).toFixed(1), goal: goal,
        bars: vals.map((v, i) => { const h = Math.max(2, 96 * v / max), x = x0 + i * (bw + gap), y = 96 - h, r = Math.min(4, bw / 2, h);
          return { d: 'M' + x.toFixed(1) + ' 96V' + (y + r).toFixed(1) + 'Q' + x.toFixed(1) + ' ' + y.toFixed(1) + ' ' + (x + r).toFixed(1) + ' ' + y.toFixed(1) + 'H' + (x + bw - r).toFixed(1) + 'Q' + (x + bw).toFixed(1) + ' ' + y.toFixed(1) + ' ' + (x + bw).toFixed(1) + ' ' + (y + r).toFixed(1) + 'V96Z',
            fill: i === sel ? W : '#55585F', hx: (x - gap / 2).toFixed(1), hw: (bw + gap).toFixed(1), pick: () => { this.setState({ selBar: i }); } }; }),
        selVal: vals.length ? vals[sel] : 0, selDate: recent.length ? (() => { const p = recent[sel].date.split('-'); return +p[2] + '. ' + +p[1] + '.'; })() : '' };
    });
    const LN0 = { 1: 'Týden 1–2', 2: 'Týden 3–4', 3: 'Týden 5+' };
    const days = ['Neděle', 'Pondělí', 'Úterý', 'Středa', 'Čtvrtek', 'Pátek', 'Sobota'];
    const months = ['ledna', 'února', 'března', 'dubna', 'května', 'června', 'července', 'srpna', 'září', 'října', 'listopadu', 'prosince'];
    const go = (t) => () => { if (s.lastChk) this.setState({ lastChk: null }); if (t === s.tab) { try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (x) {} return; } try { window.scrollTo(0, 0); } catch (x) {} this.setState({ tab: t, scrolled: false }); };
    const T = (fn) => () => fn();
    const LN = { 1: 'Týden 1–2', 2: 'Týden 3–4', 3: 'Týden 5+' };
    // Postup k další úrovni: kolik čistých rán v řadě (různé dny) na aktuální úrovni už je.
    const lastS = st.done[st.done.length - 1], prevS = st.done[st.done.length - 2];
    let cleanN = lastS && lastS.lvl === lvl && this.isClean(lastS) ? 1 : 0;
    if (cleanN && prevS && prevS.lvl === lvl && this.isClean(prevS) && prevS.date !== lastS.date) cleanN = 2;
    const lvlInfo = lvl >= 3 ? 'Nejvyšší úroveň. Drž všechny série na cíli.' : cleanN >= 2 ? 'Návrh další úrovně jsi odložil. Další čisté ráno ho nabídne znovu.'
      : 'Ještě ' + (2 - cleanN) + ' ' + (2 - cleanN === 1 ? 'čisté ráno' : 'čistá rána') + ' a appka nabídne ' + LN[Math.min(3, lvl + 1)] + '.';
    const lastTxt = !lastS ? 'Zatím žádný dokončený trénink' : (() => { const today = this.iso(now), y = new Date(now); y.setDate(now.getDate() - 1); const p = lastS.date.split('-');
      return 'Naposledy ' + (lastS.date === today ? 'dnes' : lastS.date === this.iso(y) ? 'včera' : +p[2] + '. ' + +p[1] + '.') + ' · ' + fmt(lastS.sec) + (this.isClean(lastS) ? ' · čisté ráno' : ''); })();
    // player
    const cur = steps[Math.min(s.pIdx, steps.length - 1)], nxt = steps[s.pIdx + 1];
    const C = 2 * Math.PI * 122, f = Math.max(0, Math.min(1, s.pLeft / (s.pDur || 1)));
    const ang = (-90 + 360 * f) * Math.PI / 180;
    const segN = L.r + 2;
    const setRows = [];
    if (cur.kind === 'reps') {
      for (let r = 1; r <= L.r; r++) {
        const k = cur.n + '-' + r, v = s.log[k], isCur = r === cur.round;
        setRows.push({ n: r, t: cur.target, v: v != null ? v : (isCur ? s.reps : '–'),
          bg: isCur ? '#25262B' : 'transparent', rad: isCur ? '10px' : '0', fw: isCur ? '800' : '500', col: isCur ? W : (v != null ? W : M),
          icon: v != null ? 'M5 12.5l4.5 4.5L19 7.5' : 'M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16', ic: v != null ? W : (isCur ? W : '#4A4C52') });
      }
    }
    const P = this.pats(), curPh = P[s.bPat].ph[s.bPh % P[s.bPat].ph.length];
    const open = s.pOn && !s.closing;
    return {
      showPlayer: s.pOn, showMain: true,
      dragDown: (e) => this.dragDown(e), dragMove: (e) => this.dragMove(e), dragUp: (e) => this.dragUp(e),
      mainTf: open ? 'scale(0.93) translateY(4px)' : 'none', mainBr: open ? 0.5 : 1, mainRad: open ? '14px' : '0px',
      barBg: s.scrolled ? 'rgba(16, 17, 20, 0.72)' : 'rgba(16, 17, 20, 0)', barBlur: s.scrolled ? 'saturate(180%) blur(20px)' : 'none',
      barLine: s.scrolled ? 'rgba(255, 255, 255, 0.08)' : 'transparent', barOp: s.scrolled ? 1 : 0,
      tabTitle: { dnes: 'Dnes', trenink: 'Ranní okruh', dech: P[s.bPat].t, prehled: 'Přehled', plan: 'Nastavení' }[s.tab],
      lvX: (lvl - 1) * 100, bX: Object.keys(P).indexOf(s.bPat) * 100,
      knobDeg: (360 * f).toFixed(1),
      pFig: cur.fig || 'rest', pFigLabel: 'Ukázka provedení: ' + cur.n, isRest: cur.kind === 'rest', isHold: cur.kind === 'time',
      holdPct: (100 * (1 - f)).toFixed(1),
      isDnes: s.tab === 'dnes', isTrenink: s.tab === 'trenink', isDech: s.tab === 'dech', isPrehled: s.tab === 'prehled', isPlan: s.tab === 'plan',
      c1: s.tab === 'dnes' ? W : F, c2: s.tab === 'trenink' ? W : F, c3: s.tab === 'dech' ? W : F, c4: s.tab === 'plan' ? W : F, c5: s.tab === 'prehled' || s.tab === 'plan' ? W : F,
      goDnes: go('dnes'), goTrenink: go('trenink'), goDech: go('dech'), goPlan: go('plan'), goPrehled: go('prehled'),
      dateLabel: days[now.getDay()] + ' ' + now.getDate() + '. ' + months[now.getMonth()], week: week,
      tl: tl, nowTxt: nowTxt, bars: bars, nextLabel: nowLabel, cele: s.cele, habits: habits, doneN: doneN, totalN: H.length, dayDash: dayDash, nowLabel: nowLabel, nowName: nowName, nowSub: nowSub, nowAll: !pick,
      nowDone: pick ? T(() => { if (!this.setDone(pick[0], true)) this.fx('check'); }) : null, nowBtnLabel: pick ? 'Odškrtnout: ' + pick[2] : '',
      monthPct: monthPct, goalN: Math.ceil(GOAL * H.length), totalH: H.length, monthEye: ['Leden', 'Únor', 'Březen', 'Duben', 'Květen', 'Červen', 'Červenec', 'Srpen', 'Září', 'Říjen', 'Listopad', 'Prosinec'][now.getMonth()] + ' ' + now.getFullYear(), goPlan2: go('plan'),
      streak: st.cur, streakTxt: plural(st.cur, 'den', 'dny', 'dní'), best: st.best, bestTxt: plural(st.best, 'den', 'dny', 'dní'), trMonth: trMonth,
      monthTitle: ['Leden', 'Únor', 'Březen', 'Duben', 'Květen', 'Červen', 'Červenec', 'Srpen', 'Září', 'Říjen', 'Listopad', 'Prosinec'][mDate.getMonth()] + ' ' + mDate.getFullYear(),
      cells: cells, selInfo: selCell ? selCell.info : 'Klepni na den pro detail.', canNext: s.monthOff < 0,
      monthPrev: T(() => this.setState({ monthOff: s.monthOff - 1, selDay: null })), monthNext: () => { if (s.monthOff < 0) { this.setState({ monthOff: s.monthOff + 1, selDay: null }); } },
      series: series, hasRuns: recent.length > 0,
      runsTxt: !recent.length ? 'Zatím žádný dokončený trénink' : 'Opakování · ' + (recent.length === 1 ? 'poslední trénink' : recent.length <= 4 ? 'poslední ' + recent.length + ' tréninky' : 'posledních ' + recent.length + ' tréninků') + ' · čistá rána ' + (st.last2.length ? st.last2.map((x) => this.isClean(x) ? '✓' : '–').join(' ') : '–'),
      cleanN: cleanN, cleanDots: [0, 1].map((i) => i < cleanN), lvlInfo: lvlInfo, lastTxt: lastTxt, isMax: lvl >= 3, roundsN: L.r, perRound: [['squat', 'Dřepy', L.slow ? '3 s dolů, paty na zemi' : 'Boky dozadu, paty na zemi', String(L.sq)], ['pushup', 'Kliky', L.slow ? 'Na madlech, lokty 45°' : 'Tělo jako prkno, lokty 45°', String(L.pu)], ['plank', 'Plank', 'Pánev podsadit, dýchat', L.pl + ' s']],
      lvlReady: st.ready, nextLvl: LN0[Math.min(3, lvl + 1)],
      lvlUp: T(() => { this.saveCfg({ level: Math.min(3, lvl + 1) }); }), lvlLater: T(() => { this.saveCfg({ snooze: st.last2.length ? st.last2[1].t : 0 }); }),
      planWork: s.planMode === 'prace', planX: s.planMode === 'prace' ? 0 : 100,
      planModes: [['prace', 'Pracovní den'], ['vikend', 'Víkend']].map(([k, n]) => ({ n: n, pressed: s.planMode === k ? 'true' : 'false', fg: s.planMode === k ? '#101114' : '#C9CBD0', pick: T(() => this.setState({ planMode: k })) })),
      lvShort: LN[lvl].toUpperCase(), wMin: Math.round(estSec / 60), restClock: fmt(L.rest),
      levels: [1, 2, 3].map((k) => ({ n: LN[k], sub: this.cfg(k).r + ' × ' + this.cfg(k).sq + ' / ' + this.cfg(k).pu, pressed: k === lvl ? 'true' : 'false', fg: k === lvl ? '#101114' : '#C9CBD0', pick: T(() => this.saveCfg({ level: k })) })),
      startPlayer: () => this.startPlayerFn(),
      stopPlayer: () => { if (this.justDragged) return; this.closeSheet(0); },
      togglePlayer: () => { if (this.justDragged) return; this.setRun(!s.pRun); },
      pauseLabel: s.pRun ? 'Pozastavit' : 'Pokračovat', pauseIcon: s.pRun ? 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z' : 'M8 5v14l11-7z',
      dotCol: s.pRun ? W : F, elapsed: fmt2(s.pEl),
      segs: Array.from({ length: segN }, (_, i) => ({ c: i <= cur.seg ? W : '#2E3036' })),
      pDone: s.pDone, isReps: !s.pDone && cur.kind === 'reps', isTimed: !s.pDone && cur.kind !== 'reps',
      pLabel: s.pDone ? 'Hotovo' : cur.kind === 'rest' ? 'Pauza mezi koly' : cur.lab || '', pName: cur.n, pCue: cur.cue,
      reps: s.reps, roundNow: cur.round || 1, roundsAll: L.r, target: cur.target,
      repMinus: T(() => this.setState({ reps: Math.max(0, s.reps - 1) })), repPlus: T(() => this.setState({ reps: s.reps + 1 })),
      setRows: setRows,
      logSet: () => { this.fx('log'); const log = Object.assign({}, s.log); log[cur.n + '-' + cur.round] = s.reps; this.setState({ log: log }); this.enterStep(s.pIdx + 1, true); },
      pClock: fmt(s.pLeft), pDurClock: fmt(s.pDur), arcDash: (C * f).toFixed(1) + ' ' + C.toFixed(1),
      tickShort: this.tickS, tickLong: this.tickL, knobX: (135 + 122 * Math.cos(ang)).toFixed(1), knobY: (135 + 122 * Math.sin(ang)).toFixed(1),
      minus15: T(() => this.adjust(-15)), plus15: T(() => this.adjust(15)),
      nextName: nxt ? nxt.n : 'Konec tréninku', nextSub: nxt ? (nxt.kind === 'reps' ? nxt.target + ' opakování' : nxt.d + ' s') : 'Pak 5 minut dechu',
      skipBg: cur.kind === 'rest' ? '#D9DADD' : W, skipLabel: cur.kind === 'rest' ? 'Přeskočit pauzu' : 'Hotovo, další',
      nextStep: () => this.enterStep(s.pIdx + 1),
      toBreath: T(() => { try { window.scrollTo(0, 0); } catch (x) {} this.closeSheet(0, { pDone: false, tab: 'dech', bPat: 'koh' }); }),
      bTitle: P[s.bPat].t, wavePath: this.wavePath(P[s.bPat].ph),
      waveLabels: (() => { const ph = P[s.bPat].ph, C = ph.reduce((a, p) => a + p[1], 0), uniq = [];
        ph.forEach((p) => { const t = p[0].toLowerCase() + ' ' + p[1] + ' s'; if (uniq.indexOf(t) < 0) uniq.push(t); });
        return [uniq.join(' · '), (Math.round(600 / C) / 10).toString().replace('.', ',') + ' dechů / min']; })(),
      pats: Object.keys(P).map((k) => ({ n: P[k].n, s: P[k].s, pressed: k === s.bPat ? 'true' : 'false', fg: k === s.bPat ? '#101114' : '#C9CBD0',
        pick: T(() => this.setState({ bPat: k, bOn: false, bScale: 0.6, bDur: 1, bLeft: 300 })) })),
      bOn: s.bOn, bPhLeft: s.bPhLeft, bScale: s.bScale, bDur: s.bDur, bPhase: s.bOn ? curPh[0] : 'Připraveno', bClock: fmt(s.bLeft), bBtn: s.bOn ? 'Zastavit' : 'Spustit',
      toggleBreath: () => { if (s.bOn) { this.setState({ bOn: false, bScale: 0.6, bDur: 1.5, bLeft: 300 }); } else { this.bStart = Date.now(); this.setState({ bOn: true, bLeft: 300 }); this.enterPhase(0); } },
      settings: [['snd', 'Zvuky', 'Odškrtnutí, odpočet 3–2–1, tóny dechu'], ['hap', 'Vibrace', 'Odškrtnutí, pokyny tréninku a dechu']].map(([k, n, t]) => ({ n: n, s: t,
        pressed: s[k] ? 'true' : 'false', bg: s[k] ? W : '#3A3C42', knob: s[k] ? '#101114' : '#F2F2F2', x: s[k] ? 20 : 0,
        toggle: () => { const o = {}; o[k] = !s[k]; this.saveCfg(o); if (k === 'hap' && !s[k]) this.buzz(20, true); else if (k === 'snd' && !s[k]) { this.state.snd = true; this.fx('check'); } } })),
      exportData: T(() => this.exportData()), importData: (e) => this.importData(e),
      pickImport: T(() => { const i = document.getElementById('dp-import'); if (i) i.click(); }),
      dataInfo: (() => { let d = 0; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.indexOf('dp-done-') === 0) d++; } } catch (e) {}
        const t = this.loadLog().filter((x) => x.done).length; return d + ' ' + (d === 1 ? 'den' : d >= 2 && d <= 4 ? 'dny' : 'dní') + ' · ' + t + ' ' + (t === 1 ? 'trénink' : t >= 2 && t <= 4 ? 'tréninky' : 'tréninků'); })(),
      dataMsg: s.dataMsg,
      morning: TIMELINE[s.planMode].morning, evening: TIMELINE[s.planMode].evening, supps: TIMELINE[s.planMode].supps, food: FOOD
    };
  }
  render() {
    const v = this.renderVals();
    return html`<div style="min-height: 100vh; background: #101114; color: #F2F2F2; font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Text', Inter, system-ui, sans-serif; font-size: 16px; line-height: 1.45; display: flex; justify-content: center">
<div style="width: 100%; max-width: 480px; min-height: 100vh; display: flex; flex-direction: column">
<label id="dp-hap" aria-hidden="true" style="position: fixed; left: 50%; top: 50%; width: 1px; height: 1px; overflow: hidden; opacity: 0; pointer-events: none; z-index: -1"><input type="checkbox" switch="" tabindex="-1" /></label>

${v.showPlayer ? html`
<div id="dp-sheet" class="sheet" role="dialog" aria-modal="true" aria-label="Trénink" style="position: fixed; left: 0; right: 0; bottom: 0; top: 10px; z-index: 30; background: #101114; border-radius: 14px 14px 0 0; box-shadow: 0 -10px 40px rgba(0, 0, 0, 0.6); overflow-y: auto; display: flex; justify-content: center">
<div style="width: 100%; max-width: 480px; min-height: 100%; box-sizing: border-box; padding: 8px 20px max(26px, env(safe-area-inset-bottom)); display: flex; flex-direction: column; gap: 16px">
<div onPointerDown=${v.dragDown} onPointerMove=${v.dragMove} onPointerUp=${v.dragUp} onPointerCancel=${v.dragUp} style="touch-action: none; display: flex; flex-direction: column; gap: 10px">
<div style="width: 38px; height: 5px; border-radius: 3px; background: #3A3C42; align-self: center"></div>
<div style="display: grid; grid-template-columns: 48px minmax(0, 1fr) 48px; align-items: center">
<button type="button" onClick=${v.stopPlayer} aria-label="Zavřít trénink" style="width: 48px; height: 48px; border: 0; border-radius: 50%; background: #1A1B1F; display: flex; align-items: center; justify-content: center"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6l6-6" fill="none" stroke="#F2F2F2" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"></path></svg></button>
<div style="text-align: center"><div class="mono" style="display: flex; align-items: center; justify-content: center; gap: 8px; font-size: 22px; font-weight: 600"><span style="width: 7px; height: 7px; border-radius: 50%; background: ${v.dotCol}"></span>${v.elapsed}</div><div class="eye" style="font-size: 11px; margin-top: 1px">${v.pLabel}</div></div>
<button type="button" onClick=${v.togglePlayer} aria-label=${v.pauseLabel} style="width: 48px; height: 48px; border: 0; border-radius: 50%; background: #1A1B1F; display: flex; align-items: center; justify-content: center"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d=${v.pauseIcon} fill="#F2F2F2" stroke="none"></path></svg></button>
</div>
</div>
<div style="display: flex; gap: 4px">
${(v.segs || []).map((g, $index) => html`
<div style="flex: 1; height: 4px; border-radius: 2px; background: ${g.c}; transition: background-color 300ms"></div>
`)}
</div>

${v.isReps ? html`
<div style="display: flex; flex-direction: column; gap: 16px; flex: 1">
<div style="border-radius: 18px; overflow: hidden"><svg data-fig=${v.pFig} viewBox="0 -24 200 184" width="100%" height="200" preserveAspectRatio="xMidYMid meet" role="img" aria-label=${v.pFigLabel}><line x1="8" y1="150.5" x2="192" y2="150.5" stroke="#2E3036" stroke-width="1.5" stroke-linecap="round"></line><path class="lf" d="M0 0" fill="none" stroke="#55585F" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"></path><path class="af" d="M0 0" fill="none" stroke="#55585F" stroke-width="7.5" stroke-linecap="round" stroke-linejoin="round"></path><path class="tr" d="M0 0" fill="none" stroke="#F2F2F2" stroke-width="15" stroke-linecap="round"></path><path class="lo" d="M0 0" fill="none" stroke="#101114" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"></path><path class="ln" d="M0 0" fill="none" stroke="#F2F2F2" stroke-width="10.5" stroke-linecap="round" stroke-linejoin="round"></path><path class="ao" d="M0 0" fill="none" stroke="#101114" stroke-width="11.5" stroke-linecap="round" stroke-linejoin="round"></path><path class="an" d="M0 0" fill="none" stroke="#F2F2F2" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"></path><circle class="hd" cx="-20" cy="-20" r="9.5" fill="#F2F2F2"></circle></svg></div>
<div style="text-align: center"><div style="font-size: 30px; font-weight: 750; letter-spacing: -0.025em; line-height: 1.1">${v.pName}</div><div style="font-size: 15px; color: #9A9CA3; margin-top: 3px">${v.pCue}</div></div>
<div style="display: grid; grid-template-columns: 64px minmax(0, 1fr) 64px; align-items: center">
<button type="button" onClick=${v.repMinus} aria-label="Ubrat opakování" style="width: 64px; height: 64px; border: 1px solid #25262B; border-radius: 50%; background: #1A1B1F; font-size: 30px; font-weight: 300">−</button>
<div style="text-align: center"><div class="mono" aria-live="polite" style="font-size: 104px; font-weight: 600; letter-spacing: -0.06em; line-height: 0.9">${v.reps}</div><div class="eye" style="margin-top: 8px; color: #85878E">Cíl ${v.target}</div></div>
<button type="button" onClick=${v.repPlus} aria-label="Přidat opakování" style="width: 64px; height: 64px; border: 1px solid #25262B; border-radius: 50%; background: #1A1B1F; font-size: 30px; font-weight: 300">+</button>
</div>
<div style="display: flex; justify-content: center; gap: 8px">
${(v.setRows || []).map((r) => html`<span class="mono" style=${'min-width: 72px; height: 32px; padding: 0 10px; border-radius: 16px; display: inline-flex; align-items: center; justify-content: center; gap: 6px; font-size: 13px; background: ' + r.bg + '; color: ' + r.col + '; box-shadow: inset 0 0 0 1px #2E3036'}><span style="color: #85878E">${r.n}.</span>${r.v}</span>`)}
</div>
<div style="flex: 1"></div>
<div style="display: flex; flex-direction: column; gap: 10px">
<button type="button" onClick=${v.logSet} style="border: 0; background: #F2F2F2; color: #101114; border-radius: 16px; min-height: 62px; font-size: 18px; font-weight: 800; display: flex; align-items: center; justify-content: center; gap: 10px"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#101114" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"></path></svg>Zapsat sérii</button>
<div style="text-align: center; font-size: 13px; color: #85878E">Další: ${v.nextName} · <span class="mono">${v.nextSub}</span></div>
</div>
</div>
` : null}

${v.isTimed ? html`
<div style="display: flex; flex-direction: column; gap: 14px; flex: 1; align-items: stretch">
<div style="text-align: center; margin-top: 4px"><div style="font-size: 30px; font-weight: 750; letter-spacing: -0.025em; line-height: 1.1">${v.pName}</div><div style="font-size: 15px; color: #9A9CA3; margin-top: 4px">${v.pCue}</div></div>
${v.isHold ? html`
<div style="display: flex; flex-direction: column; gap: 12px">
<div style="background: #1A1B1F; border-radius: 18px; overflow: hidden"><svg data-fig=${v.pFig} viewBox="0 -24 200 184" width="100%" height="210" preserveAspectRatio="xMidYMid meet" role="img" aria-label=${v.pFigLabel}><line x1="8" y1="150.5" x2="192" y2="150.5" stroke="#2E3036" stroke-width="1.5" stroke-linecap="round"></line><path class="lf" d="M0 0" fill="none" stroke="#55585F" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"></path><path class="af" d="M0 0" fill="none" stroke="#55585F" stroke-width="7.5" stroke-linecap="round" stroke-linejoin="round"></path><path class="tr" d="M0 0" fill="none" stroke="#F2F2F2" stroke-width="15" stroke-linecap="round"></path><path class="lo" d="M0 0" fill="none" stroke="#1A1B1F" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"></path><path class="ln" d="M0 0" fill="none" stroke="#F2F2F2" stroke-width="10.5" stroke-linecap="round" stroke-linejoin="round"></path><path class="ao" d="M0 0" fill="none" stroke="#1A1B1F" stroke-width="11.5" stroke-linecap="round" stroke-linejoin="round"></path><path class="an" d="M0 0" fill="none" stroke="#F2F2F2" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"></path><circle class="hd" cx="-20" cy="-20" r="9.5" fill="#F2F2F2"></circle></svg></div>
<div style="display: flex; align-items: baseline; justify-content: center; gap: 10px"><span class="mono" style="font-size: 80px; font-weight: 600; letter-spacing: -0.06em; line-height: 1">${v.pClock}</span><span class="mono" style="font-size: 16px; color: #85878E">z ${v.pDurClock}</span></div>
<div style="height: 6px; background: #25262B; border-radius: 3px; overflow: hidden"><div style="height: 100%; width: ${v.holdPct}%; background: #F2F2F2; transition: width 1s linear"></div></div>
</div>
` : null}
${v.isRest ? html`
<div style="display: flex; justify-content: center">
<div style="position: relative; width: 270px; height: 270px">
<svg width="270" height="270" viewBox="0 0 270 270" aria-hidden="true">
<circle cx="135" cy="135" r="122" fill="none" stroke="#25262B" stroke-width="12"></circle>
<circle cx="135" cy="135" r="122" fill="none" stroke="#F2F2F2" stroke-width="12" stroke-linecap="round" stroke-dasharray=${v.arcDash} transform="rotate(-90 135 135)" style="transition: stroke-dasharray 1s linear"></circle>
<path d=${v.tickShort} fill="none" stroke="#3A3C42" stroke-width="1.4" stroke-linecap="round"></path><path d=${v.tickLong} fill="none" stroke="#85878E" stroke-width="2.4" stroke-linecap="round"></path>
<g style="transform: rotate(${v.knobDeg}deg); transform-origin: 135px 135px; transition: transform 1s linear"><circle cx="135" cy="13" r="9" fill="#F2F2F2" stroke="#101114" stroke-width="3"></circle></g>
</svg>
<div style="position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center"><div class="mono" style="font-size: 64px; font-weight: 600; letter-spacing: -0.06em; line-height: 1">${v.pClock}</div><div class="mono" style="font-size: 16px; color: #85878E; margin-top: 6px">z ${v.pDurClock}</div></div>
</div>
</div>
` : null}
<div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; padding: 0 20px">
<button type="button" onClick=${v.minus15} style="border: 1px solid #2E3036; background: #1A1B1F; border-radius: 14px; min-height: 48px; font-size: 17px; font-weight: 700">− 15 s</button>
<button type="button" onClick=${v.plus15} style="border: 1px solid #2E3036; background: #1A1B1F; border-radius: 14px; min-height: 48px; font-size: 17px; font-weight: 700">+ 15 s</button>
</div>
<div style="background: #1A1B1F; border: 1px solid #25262B; border-radius: 18px; padding: 16px 18px; display: grid; grid-template-columns: minmax(0, 1fr) 70px; gap: 12px; align-items: center">
<div><div class="eye">Další</div><div style="font-size: 22px; font-weight: 750; letter-spacing: -0.02em; margin-top: 2px">${v.nextName}</div><div class="mono" style="font-size: 14px; color: #9A9CA3">${v.nextSub}</div></div>
<svg width="70" height="70" viewBox="0 0 70 70" aria-hidden="true"><circle cx="35" cy="35" r="33" fill="none" stroke="#2E3036" stroke-width="2"></circle><circle cx="35" cy="35" r="22" fill="none" stroke="#2E3036" stroke-width="2"></circle><circle cx="35" cy="35" r="8" fill="#25262B"></circle></svg>
</div>
<div style="flex: 1"></div>
<button type="button" onClick=${v.nextStep} style="border: 0; background: ${v.skipBg}; color: #101114; border-radius: 16px; min-height: 62px; font-size: 18px; font-weight: 800; display: flex; align-items: center; justify-content: center; gap: 10px"><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6l7 6l-7 6zM12 6l7 6l-7 6z" fill="none" stroke="#101114" stroke-width="2.2" stroke-linejoin="round"></path></svg>${v.skipLabel}</button>
</div>
` : null}

${v.pDone ? html`
<div style="flex: 1; display: flex; flex-direction: column; justify-content: center; gap: 12px">
<div style="width: 68px; height: 68px; border-radius: 50%; background: #F2F2F2; display: flex; align-items: center; justify-content: center"><svg width="30" height="30" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#101114" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"></path></svg></div>
<div style="font-size: 42px; font-weight: 800; letter-spacing: -0.035em">Hotovo</div>
<div style="font-size: 16px; color: #9A9CA3">Čas ${v.elapsed} · trénink je odškrtnutý. Teď 5 minut dechu.</div>
</div>
<button type="button" onClick=${v.toBreath} style="border: 0; background: #F2F2F2; color: #101114; border-radius: 16px; min-height: 62px; font-size: 18px; font-weight: 800">Pokračovat na dech</button>
` : null}
</div>
</div>
` : null}

<div style="flex: 1; display: flex; flex-direction: column; transform-origin: 50% 0; transform: ${v.mainTf}; filter: brightness(${v.mainBr}); border-radius: ${v.mainRad}; transition: transform 440ms cubic-bezier(.32,.72,0,1), filter 440ms, border-radius 440ms">
<div class="glass" style="position: sticky; top: 0; z-index: 10; min-height: 44px; display: flex; align-items: center; justify-content: center; background: ${v.barBg}; -webkit-backdrop-filter: ${v.barBlur}; backdrop-filter: ${v.barBlur}; border-bottom: 0.5px solid ${v.barLine}; transition: background-color 200ms, border-color 200ms"><div style="font-size: 17px; font-weight: 600; letter-spacing: -0.01em; opacity: ${v.barOp}; transition: opacity 180ms">${v.tabTitle}</div></div>
<div style="flex: 1; box-sizing: border-box; padding: 4px 18px 28px; display: flex; flex-direction: column; gap: 18px">

${v.isDnes ? html`
<div class="fade" style="display: flex; flex-direction: column; gap: 18px">
<div style="display: flex; justify-content: space-between; align-items: flex-end; gap: 12px">
<div><div class="eye">${v.dateLabel}</div><h1 style="margin-top: 3px">Dnes</h1></div>
<button type="button" onClick=${v.goPrehled} aria-label=${'Série ' + v.streak + ' ' + v.streakTxt + ', otevřít přehled'} style="height: 44px; padding: 0 14px; box-sizing: border-box; border-radius: 22px; background: #1A1B1F; border: 1px solid #2E3036; display: flex; align-items: center; gap: 7px; flex-shrink: 0"><svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 1 1-9 9" fill="none" stroke="#F2F2F2" stroke-width="3" stroke-linecap="round"></path></svg><span class="mono" style="font-size: 16px; font-weight: 700">${v.streak}</span><span style="font-size: 13px; color: #9A9CA3">${v.streakTxt} v řadě</span></button>
</div>
<div style="display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); text-align: center">
${(v.week || []).map((w, $index) => html`
<div style="display: flex; flex-direction: column; align-items: center; gap: 5px">
<div style="font-size: 12px; color: ${w.lc}; font-weight: 600">${w.n}</div>
<div role="img" aria-label=${w.label} style="position: relative; width: 38px; height: 38px">
<svg width="38" height="38" viewBox="0 0 42 42" aria-hidden="true" style="position: absolute; inset: 0; transform: rotate(-90deg)"><circle cx="21" cy="21" r="18.5" fill="none" stroke=${w.track} stroke-width="2.5"></circle><circle class="arc" cx="21" cy="21" r="18.5" fill="none" stroke="#F2F2F2" stroke-width="2.5" stroke-linecap="round" stroke-opacity=${w.arcOp} stroke-dasharray=${w.dash}></circle></svg>
<div class="mono" style="position: absolute; inset: 5px; border-radius: 50%; background: ${w.bg}; color: ${w.fg}; display: flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 700">${w.d}</div>
</div>
</div>
`)}
</div>
<div role="img" aria-label=${'Splněno ' + v.doneN + ' z ' + v.totalN} style="display: flex; align-items: center; gap: 14px; padding: 12px 0; border-top: 1px solid #25262B; border-bottom: 1px solid #25262B">
<div class=${'mono' + (v.cele ? ' cele' : '')} style="font-size: 26px; font-weight: 600; letter-spacing: -0.02em">${v.doneN}<span style="color: #85878E">/${v.totalN}</span></div>
<div class=${v.cele ? 'bars bars-cele' : 'bars'} style="flex: 1; display: grid; grid-template-columns: repeat(${v.totalN}, minmax(0, 1fr)); gap: 3px">
${(v.bars || []).map((b) => html`<i class=${b.c} style=${'animation-delay: ' + b.delay}></i>`)}
</div>
</div>
<div class="tl">
${(v.tl || []).map((h) => h.kind === 'past' ? html`
<button type="button" class="tl-row tl-past" onClick=${h.toggle} aria-expanded=${h.open ? 'true' : 'false'}>
<span></span><span class="nd nd-done"></span><span class="nm" style="color: #9A9CA3">${h.label}</span><span class="ck" style="font-size: 13px; color: #9A9CA3">${h.open ? 'Skrýt' : 'Zobrazit'}</span>
</button>
` : h.kind === 'gap' ? html`
<div class="tl-gap" aria-hidden="true"><span></span><span class="dash"></span><span class="mono">${h.label}</span></div>
` : h.kind === 'now' ? html`
<div class="tl-now" aria-label=${'Teď ' + v.nowTxt}><b class="mono">${v.nowTxt}</b><i></i></div>
` : h.kind === 'next' ? html`
<div class="tl-next">
<button type="button" class="tl-row" onClick=${h.toggle} aria-pressed=${h.pressed} aria-label=${h.label}>
<span class="mono tm" style="color: #F2F2F2; font-weight: 600">${h.t}</span><span class="nd nd-next"></span>
<span class="nm" style="font-size: 16px; font-weight: 650">${h.n}<small class="mono">${v.nextLabel}</small></span>
</button>
<button type="button" class="tl-go" onClick=${h.doAct} aria-label=${h.actLabel}>${h.act === 'check' ? html`<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#F2F2F2" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"></path></svg>` : html`<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 2.5v11l9-5.5z" fill="#F2F2F2"></path></svg>`}</button>
</div>
` : html`
<button type="button" class="tl-row" onClick=${h.toggle} aria-pressed=${h.pressed} aria-label=${h.label}>
<span class="mono tm" style="color: ${h.late ? '#F2F2F2' : '#85878E'}; font-weight: ${h.late ? 700 : 400}">${h.t}</span>
<span class=${'nd' + (h.on ? ' nd-done' : h.late ? ' nd-late' : '')}></span>
<span class="nm" style="color: ${h.on ? '#85878E' : '#F2F2F2'}">${h.n}${h.hint ? html`<small>zmeškané · klepni a odškrtni</small>` : null}</span>
<span class="ck">${h.on ? html`<span class=${h.anim ? 'pop' : ''} style="width: 22px; height: 22px; border-radius: 50%; background: #F2F2F2; display: flex; align-items: center; justify-content: center"><svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path class=${h.anim ? 'draw' : ''} d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#101114" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"></path></svg></span>` : null}</span>
</button>
`)}
</div>
<p style="font-size: 13px; color: #85878E; text-align: center">Klepnutím odškrtneš. Tučný čas = zmeškané.</p>
</div>
` : null}

${v.isTrenink ? html`
<div class="fade" style="display: flex; flex-direction: column; gap: 18px">
<div><div class="eye">Ráno · ${v.wMin} min · vlastní váha</div><h1 style="margin-top: 3px">Ranní okruh</h1></div>
<div style="position: relative; background: #1A1B1F; border-radius: 12px; padding: 3px; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr))">
<div style="position: absolute; top: 3px; bottom: 3px; left: 3px; width: calc((100% - 6px) / 3); border-radius: 9px; background: #F2F2F2; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.35); transform: translateX(${v.lvX}%); transition: transform 320ms cubic-bezier(.2,.8,.2,1)"></div>
${(v.levels || []).map((l, $index) => html`
<button type="button" class="seg" onClick=${l.pick} aria-pressed=${l.pressed} style="position: relative; border: 0; border-radius: 9px; min-height: 48px; background: none; color: ${l.fg}; transition: color 200ms; display: flex; flex-direction: column; align-items: center; justify-content: center; line-height: 1.2"><span style="font-size: 14px; font-weight: 600">${l.n}</span><span class="mono" style="font-size: 10px; opacity: 0.75">${l.sub}</span></button>
`)}
</div>
${v.lvlReady ? html`
<div class="fade" style="background: #1A1B1F; border: 1px solid #2E3036; border-radius: 18px; padding: 16px; display: flex; flex-direction: column; gap: 14px">
<div><div class="eye">Další úroveň</div><div style="font-size: 20px; font-weight: 750; letter-spacing: -0.02em; margin-top: 3px">2 čistá rána v řadě</div><div style="font-size: 14px; color: #9A9CA3; margin-top: 2px">Všechny série na cíli. Můžeš přejít na ${v.nextLvl}.</div></div>
<div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px">
<button type="button" onClick=${v.lvlLater} style="border: 1px solid #2E3036; background: #25262B; border-radius: 14px; min-height: 48px; font-size: 16px; font-weight: 700">Zatím ne</button>
<button type="button" onClick=${v.lvlUp} style="border: 0; background: #F2F2F2; color: #101114; border-radius: 14px; min-height: 48px; font-size: 16px; font-weight: 800">Přejít</button>
</div>
</div>
` : html`
<div style="background: #1A1B1F; border: 1px solid #25262B; border-radius: 18px; padding: 14px 16px; display: flex; align-items: center; gap: 14px">
${v.isMax ? null : html`<div role="img" aria-label=${'Čistá rána: ' + v.cleanN + ' ze 2'} style="display: flex; gap: 6px">${v.cleanDots.map((d) => html`<i style=${'width: 10px; height: 10px; border-radius: 50%; ' + (d ? 'background: #F2F2F2' : 'box-shadow: inset 0 0 0 1.5px #85878E')}></i>`)}</div>`}
<p style="font-size: 14px; line-height: 1.35; color: #9A9CA3">${v.lvlInfo} <span style="color: #85878E">Čisté ráno = všechny dřepy a kliky na cíli.</span></p>
</div>
`}
<div style="display: flex; flex-direction: column; gap: 8px">
<button type="button" onClick=${v.startPlayer} style="border: 0; background: #F2F2F2; color: #101114; border-radius: 16px; min-height: 58px; font-size: 18px; font-weight: 750; display: flex; align-items: center; justify-content: center; gap: 10px"><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11l9-5.5z" fill="#101114"></path></svg>Začít trénink</button>
<div style="text-align: center; font-size: 13px; color: #85878E">${v.lastTxt}</div>
</div>
<div style="display: flex; flex-direction: column">
<div class="eye" style="padding: 4px 0 2px">Rozcvička</div>
<div class="ex-row"><span class="ex-f"><svg data-fig='catcow' viewBox="0 -24 200 184" width="60" height="48" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><line x1="8" y1="150.5" x2="192" y2="150.5" stroke="#2E3036" stroke-width="1.5" stroke-linecap="round"></line><path class="lf" d="M0 0" fill="none" stroke="#55585F" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"></path><path class="af" d="M0 0" fill="none" stroke="#55585F" stroke-width="7.5" stroke-linecap="round" stroke-linejoin="round"></path><path class="tr" d="M0 0" fill="none" stroke="#F2F2F2" stroke-width="15" stroke-linecap="round"></path><path class="lo" d="M0 0" fill="none" stroke="#1A1B1F" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"></path><path class="ln" d="M0 0" fill="none" stroke="#F2F2F2" stroke-width="10.5" stroke-linecap="round" stroke-linejoin="round"></path><path class="ao" d="M0 0" fill="none" stroke="#1A1B1F" stroke-width="11.5" stroke-linecap="round" stroke-linejoin="round"></path><path class="an" d="M0 0" fill="none" stroke="#F2F2F2" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"></path><circle class="hd" cx="-20" cy="-20" r="9.5" fill="#F2F2F2"></circle></svg></span><span><span class="ex-n">Kroužení a protažení</span><span class="ex-s">Paže, boky, kočka–kráva, dřepy</span></span><span class="mono ex-v">4 × 30 s</span></div>
<div class="eye" style="padding: 14px 0 2px">${v.roundsN} kola</div>
${(v.perRound || []).map((x) => html`<div class="ex-row"><span class="ex-f"><svg data-fig=${x[0]} viewBox="0 -24 200 184" width="60" height="48" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><line x1="8" y1="150.5" x2="192" y2="150.5" stroke="#2E3036" stroke-width="1.5" stroke-linecap="round"></line><path class="lf" d="M0 0" fill="none" stroke="#55585F" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"></path><path class="af" d="M0 0" fill="none" stroke="#55585F" stroke-width="7.5" stroke-linecap="round" stroke-linejoin="round"></path><path class="tr" d="M0 0" fill="none" stroke="#F2F2F2" stroke-width="15" stroke-linecap="round"></path><path class="lo" d="M0 0" fill="none" stroke="#1A1B1F" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"></path><path class="ln" d="M0 0" fill="none" stroke="#F2F2F2" stroke-width="10.5" stroke-linecap="round" stroke-linejoin="round"></path><path class="ao" d="M0 0" fill="none" stroke="#1A1B1F" stroke-width="11.5" stroke-linecap="round" stroke-linejoin="round"></path><path class="an" d="M0 0" fill="none" stroke="#F2F2F2" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"></path><circle class="hd" cx="-20" cy="-20" r="9.5" fill="#F2F2F2"></circle></svg></span><span><span class="ex-n">${x[1]}</span><span class="ex-s">${x[2]}</span></span><span class="mono ex-v">${x[3]}</span></div>`)}
<div class="ex-row"><span class="ex-f" style="display: flex; align-items: center; justify-content: center"><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 8v4l2.5 2.5M9 2h6M12 2v2M20 13a8 8 0 1 1-16 0a8 8 0 1 1 16 0" fill="none" stroke="#9A9CA3" stroke-width="2" stroke-linecap="round"></path></svg></span><span><span class="ex-n">Pauza mezi koly</span></span><span class="mono ex-v">${v.restClock}</span></div>
<div class="eye" style="padding: 14px 0 2px">Závěr</div>
<div class="ex-row" style="border-bottom: 0"><span class="ex-f"><svg data-fig='deep' viewBox="0 -24 200 184" width="60" height="48" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><line x1="8" y1="150.5" x2="192" y2="150.5" stroke="#2E3036" stroke-width="1.5" stroke-linecap="round"></line><path class="lf" d="M0 0" fill="none" stroke="#55585F" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"></path><path class="af" d="M0 0" fill="none" stroke="#55585F" stroke-width="7.5" stroke-linecap="round" stroke-linejoin="round"></path><path class="tr" d="M0 0" fill="none" stroke="#F2F2F2" stroke-width="15" stroke-linecap="round"></path><path class="lo" d="M0 0" fill="none" stroke="#1A1B1F" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"></path><path class="ln" d="M0 0" fill="none" stroke="#F2F2F2" stroke-width="10.5" stroke-linecap="round" stroke-linejoin="round"></path><path class="ao" d="M0 0" fill="none" stroke="#1A1B1F" stroke-width="11.5" stroke-linecap="round" stroke-linejoin="round"></path><path class="an" d="M0 0" fill="none" stroke="#F2F2F2" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"></path><circle class="hd" cx="-20" cy="-20" r="9.5" fill="#F2F2F2"></circle></svg></span><span><span class="ex-n">Hluboký dřep</span><span class="ex-s">Výdrž na konci</span></span><span class="mono ex-v">45 s</span></div>
</div>
<p style="font-size: 13px; color: #85878E">Každou sérii končíš 2 opakování před selháním. Bolest kloubu = konec.</p>
</div>
` : null}

${v.isDech ? html`
<div class="fade" style="display: flex; flex-direction: column; gap: 18px">
<div><div class="eye">Dech · 5 minut</div><h1 style="margin-top: 3px">${v.bTitle}</h1></div>
<div style="position: relative; background: #1A1B1F; border-radius: 10px; padding: 3px; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr))">
<div style="position: absolute; top: 3px; bottom: 3px; left: 3px; width: calc((100% - 6px) / 3); border-radius: 8px; background: #F2F2F2; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.35); transform: translateX(${v.bX}%); transition: transform 320ms cubic-bezier(.2,.8,.2,1)"></div>
${(v.pats || []).map((b, $index) => html`
<button type="button" class="seg" onClick=${b.pick} aria-pressed=${b.pressed} style="position: relative; border: 0; border-radius: 8px; min-height: 48px; background: none; color: ${b.fg}; transition: color 200ms; display: flex; flex-direction: column; align-items: center; justify-content: center; line-height: 1.2"><span style="font-size: 14px; font-weight: 650">${b.n}</span><span class="mono" style="font-size: 10px; opacity: 0.75">${b.s}</span></button>
`)}
</div>
<div style="display: flex; justify-content: center; padding: 8px 0">
<div style="position: relative; width: 280px; height: 280px; display: flex; align-items: center; justify-content: center">
<svg width="280" height="280" viewBox="0 0 270 270" aria-hidden="true" style="position: absolute; inset: 0"><path d=${v.tickShort} fill="none" stroke="#25262B" stroke-width="1.4" stroke-linecap="round"></path><path d=${v.tickLong} fill="none" stroke="#3A3C42" stroke-width="2.4" stroke-linecap="round"></path><circle id="dp-br" cx="135" cy="135" r="122" fill="none" stroke="#F2F2F2" stroke-width="3" stroke-linecap="round" stroke-dasharray="0 767" transform="rotate(-90 135 135)" style=${v.bOn ? '' : 'opacity: 0; transition: opacity 300ms'}></circle></svg>
<div id="dp-bc" style=${v.bOn ? 'position: absolute; width: 196px; height: 196px; border-radius: 50%; background: #25262B; will-change: transform, opacity' : 'position: absolute; width: 196px; height: 196px; border-radius: 50%; background: #25262B; transform: scale(0.6); transition: transform 700ms cubic-bezier(.23,1,.32,1)'}></div>
<div style="position: relative; text-align: center"><div aria-live="polite" style="font-size: 30px; font-weight: 800; letter-spacing: -0.02em">${v.bPhase}</div>
${v.bOn ? html`<div class="mono" style="font-size: 56px; font-weight: 600; letter-spacing: -0.05em; line-height: 1.05" aria-hidden="true">${v.bPhLeft}</div><div class="mono" style="font-size: 13px; color: #9A9CA3">zbývá ${v.bClock}</div>` : html`<div class="mono" style="font-size: 15px; color: #9A9CA3">${v.bClock}</div>`}</div>
</div>
</div>
<div aria-hidden="true" style="background: #1A1B1F; border: 1px solid #25262B; border-radius: 16px; padding: 12px 14px 10px">
<svg viewBox="0 0 300 52" width="100%" height="52" preserveAspectRatio="none" style="display: block; overflow: visible">
<defs><clipPath id="dp-wclip"><rect id="dp-wc" x="0" y="-10" width="0" height="72"></rect></clipPath></defs>
<path d=${v.wavePath} fill="none" stroke="#4A4C52" stroke-width="2" vector-effect="non-scaling-stroke"></path>
<path d=${v.wavePath} fill="none" stroke="#F2F2F2" stroke-width="2.5" stroke-linecap="round" clip-path="url(#dp-wclip)" vector-effect="non-scaling-stroke" style=${v.bOn ? '' : 'opacity: 0'}></path>
${v.bOn ? html`<circle id="dp-wd" cx="0" cy="44" r="5" fill="#F2F2F2"></circle>` : null}
</svg>
<div class="mono" style="display: flex; justify-content: space-between; font-size: 11px; color: #85878E; margin-top: 6px"><span>${v.waveLabels[0]}</span><span>${v.waveLabels[1]}</span></div>
</div>
<button type="button" onClick=${v.toggleBreath} style="border: 0; background: #F2F2F2; color: #101114; border-radius: 16px; min-height: 62px; font-size: 18px; font-weight: 800">${v.bBtn}</button>
<p style="font-size: 13px; color: #9A9CA3">Kruh roste s nádechem a klesá s výdechem. Vlna ukazuje rytmus dopředu. Po 5 minutách se dech sám odškrtne.</p>
</div>
` : null}

${v.isPrehled ? html`
<div class="fade" style="display: flex; flex-direction: column; gap: 18px">
<div style="display: flex; justify-content: space-between; align-items: flex-end">
<div><div class="eye">${v.monthEye}</div><h1 style="margin-top: 3px">Přehled</h1></div>
<button type="button" onClick=${v.goPlan2} aria-label="Nastavení" style="width: 44px; height: 44px; border-radius: 50%; background: #1A1B1F; border: 1px solid #2E3036; display: flex; align-items: center; justify-content: center"><svg width="21" height="21" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3.2" fill="none" stroke="#F2F2F2" stroke-width="1.8"></circle><path d="M12 2.8v2.6M12 18.6v2.6M2.8 12h2.6M18.6 12h2.6M5.5 5.5l1.8 1.8M16.7 16.7l1.8 1.8M5.5 18.5l1.8-1.8M16.7 7.3l1.8-1.8" stroke="#F2F2F2" stroke-width="1.8" stroke-linecap="round"></path></svg></button>
</div>
<div style="display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 18px; align-items: end; padding-bottom: 16px; border-bottom: 1px solid #25262B">
<div class="mono" style="font-size: 88px; font-weight: 600; letter-spacing: -0.06em; line-height: 0.85">${v.streak}</div>
<div style="font-size: 14px; color: #9A9CA3; line-height: 1.4; padding-bottom: 4px"><div style="font-size: 20px; color: #F2F2F2; font-weight: 650; letter-spacing: -0.01em">${v.streakTxt} v řadě</div>Den se počítá od ${v.goalN} z ${v.totalH} návyků.</div>
</div>
<div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); margin-top: -4px">
<div style="font-size: 12px; color: #85878E"><div class="mono" style="font-size: 22px; color: #F2F2F2; font-weight: 600">${v.best}</div>nejdelší série</div>
<div style="font-size: 12px; color: #85878E"><div class="mono" style="font-size: 22px; color: #F2F2F2; font-weight: 600">${v.trMonth}</div>tréninků v měsíci</div>
<div style="font-size: 12px; color: #85878E"><div class="mono" style="font-size: 22px; color: #F2F2F2; font-weight: 600">${v.monthPct} %</div>návyků splněno</div>
</div>
<div style="background: #1A1B1F; border-radius: 18px; padding: 12px 12px 14px; display: flex; flex-direction: column; gap: 10px">
<div style="display: grid; grid-template-columns: 44px minmax(0, 1fr) 44px; align-items: center">
<button type="button" class="seg" onClick=${v.monthPrev} aria-label="Předchozí měsíc" style="width: 44px; height: 44px; border: 0; background: none; display: flex; align-items: center; justify-content: center"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6l6 6" fill="none" stroke="#F2F2F2" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"></path></svg></button>
<h2 style="text-align: center; font-size: 18px">${v.monthTitle}</h2>
<button type="button" class="seg" onClick=${v.monthNext} aria-label="Další měsíc" aria-disabled=${v.canNext ? 'false' : 'true'} style="width: 44px; height: 44px; border: 0; background: none; display: flex; align-items: center; justify-content: center; opacity: ${v.canNext ? 1 : 0.25}"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6l-6 6" fill="none" stroke="#F2F2F2" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"></path></svg></button>
</div>
<div style="display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); text-align: center; font-size: 12px; font-weight: 600; color: #85878E"><span>Po</span><span>Út</span><span>St</span><span>Čt</span><span>Pá</span><span>So</span><span>Ne</span></div>
<div style="display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); row-gap: 4px">
${(v.cells || []).map((c) => c.empty ? html`<span></span>` : html`
<button type="button" class="seg" onClick=${c.pick} aria-label=${c.label} aria-pressed=${c.sel ? 'true' : 'false'} style="border: 0; background: none; min-height: 46px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; padding: 0">
<span style="width: 34px; height: 34px; box-sizing: border-box; border-radius: 50%; background: ${c.bg}; color: ${c.fg}; border: 1.5px solid ${c.sel ? '#F2F2F2' : c.ring}; outline: ${c.sel ? '2px solid #F2F2F2' : 'none'}; outline-offset: 1px; display: flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 600; font-family: ui-monospace, 'SF Mono', Menlo, monospace; font-variant-numeric: tabular-nums; transition: background-color 200ms">${c.d}</span>
<span style="width: 4px; height: 4px; border-radius: 50%; background: ${c.dot}"></span>
</button>
`)}
</div>
<div style="font-size: 14px; color: ${v.selInfo.indexOf('Klepni') === 0 ? '#85878E' : '#F2F2F2'}; text-align: center; min-height: 20px" aria-live="polite">${v.selInfo}</div>
<div style="display: flex; justify-content: center; align-items: center; gap: 6px; font-size: 12px; color: #9A9CA3; flex-wrap: wrap">
<span>Méně</span><span style="width: 12px; height: 12px; border-radius: 50%; background: #2E3036"></span><span style="width: 12px; height: 12px; border-radius: 50%; background: #4A4C52"></span><span style="width: 12px; height: 12px; border-radius: 50%; background: #9A9CA3"></span><span style="width: 12px; height: 12px; border-radius: 50%; background: #F2F2F2"></span><span>Vše</span>
<span style="margin-left: 10px; width: 4px; height: 4px; border-radius: 50%; background: #F2F2F2"></span><span>trénink</span>
</div>
</div>
<div style="background: #1A1B1F; border-radius: 18px; padding: 16px; display: flex; flex-direction: column; gap: 14px">
<div><h2>Tréninky</h2><div style="font-size: 13px; color: #9A9CA3">${v.runsTxt}</div></div>
${v.hasRuns ? (v.series || []).map((g) => html`
<div style="display: flex; flex-direction: column; gap: 6px">
<div style="display: flex; justify-content: space-between; align-items: baseline"><span style="font-size: 15px; font-weight: 700">${g.name}</span><span class="mono" style="font-size: 12px; color: #9A9CA3"><b style="color: #F2F2F2; font-size: 16px">${g.selVal}</b> · ${g.selDate}</span></div>
<svg viewBox="0 -2 300 100" width="100%" height="100" preserveAspectRatio="none" role="img" aria-label=${g.name + ': ' + g.selVal + ' opakování, ' + g.selDate + ', cíl ' + g.goal}>
<line x1="0" y1="96" x2="300" y2="96" stroke="#2E3036" stroke-width="1"></line>
<line x1="0" y1=${g.goalY} x2="300" y2=${g.goalY} stroke="#85878E" stroke-width="1" stroke-dasharray="3 4"></line>
${g.bars.map((b) => html`<path d=${b.d} fill=${b.fill}></path><rect x=${b.hx} y="-2" width=${b.hw} height="100" fill="transparent" onClick=${b.pick} style="cursor: pointer"></rect>`)}
</svg>
<div style="font-size: 12px; color: #85878E">Čárkovaně cíl úrovně: ${g.goal} · klepni na sloupec</div>
</div>
`) : html`<p style="font-size: 14px; color: #9A9CA3">Po prvním dokončeném tréninku tu uvidíš, jak rosteš.</p>`}
</div>
</div>
` : null}

${v.isPlan ? html`
<div class="fade" style="display: flex; flex-direction: column; gap: 18px">
<div><button type="button" class="back" onClick=${v.goPrehled}><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6l6 6" fill="none" stroke="#F2F2F2" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"></path></svg>Přehled</button><h1 style="margin-top: 2px">Nastavení</h1></div>
<div style="background: #1A1B1F; border-radius: 18px; padding: 8px 16px; display: flex; flex-direction: column">
<h2 style="padding: 8px 0 4px">Zvuk a vibrace</h2>
${(v.settings || []).map((o, $index) => html`
<button type="button" class="row" onClick=${o.toggle} aria-pressed=${o.pressed} style="border: 0; border-top: 0.5px solid #2E3036; background: none; min-height: 60px; display: grid; grid-template-columns: minmax(0, 1fr) 52px; gap: 12px; align-items: center; text-align: left">
<span><span style="display: block; font-size: 16px; font-weight: 600">${o.n}</span><span style="display: block; font-size: 13px; color: #9A9CA3">${o.s}</span></span>
<span style="position: relative; width: 51px; height: 31px; border-radius: 16px; background: ${o.bg}; transition: background-color 250ms"><span style="position: absolute; top: 2px; left: 2px; width: 27px; height: 27px; border-radius: 50%; background: ${o.knob}; box-shadow: 0 2px 4px rgba(0, 0, 0, 0.3); transform: translateX(${o.x}px); transition: transform 260ms cubic-bezier(.2,.8,.2,1), background-color 250ms"></span></span>
</button>
`)}
</div>
<div style="background: #1A1B1F; border-radius: 18px; padding: 8px 16px; display: flex; flex-direction: column">
<h2 style="padding: 8px 0 4px">Připomínky</h2>
<a href="pripominky.ics" target="_blank" rel="noopener" class="row" style="text-decoration: none; color: #F2F2F2; border-top: 0.5px solid #2E3036; min-height: 60px; display: grid; grid-template-columns: minmax(0, 1fr) 24px; gap: 12px; align-items: center">
<span><span style="display: block; font-size: 16px; font-weight: 600">Přidat do Kalendáře</span><span style="display: block; font-size: 13px; color: #9A9CA3">Upozornění na každý návyk · pracovní dny i víkend</span></span>
<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M12 13v5M9.5 15.5h5" fill="none" stroke="#9A9CA3" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></path></svg>
</a>
<p style="font-size: 13px; color: #85878E; padding: 4px 0 10px">Otevře se Kalendář, potvrď „Přidat vše“. Jednotlivé připomínky pak upravíš nebo smažeš přímo v Kalendáři.</p>
</div>
<div style="background: #1A1B1F; border-radius: 18px; padding: 8px 16px; display: flex; flex-direction: column">
<h2 style="padding: 8px 0 4px">Data</h2>
<button type="button" class="row" onClick=${v.exportData} style="border: 0; border-top: 0.5px solid #2E3036; background: none; min-height: 60px; display: grid; grid-template-columns: minmax(0, 1fr) 24px; gap: 12px; align-items: center; text-align: left">
<span><span style="display: block; font-size: 16px; font-weight: 600">Zálohovat data</span><span style="display: block; font-size: 13px; color: #9A9CA3">${v.dataInfo}</span></span>
<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3M7.5 7.5L12 3l4.5 4.5M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" fill="none" stroke="#9A9CA3" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></path></svg>
</button>
<button type="button" class="row" onClick=${v.pickImport} style="border: 0; border-top: 0.5px solid #2E3036; background: none; min-height: 60px; display: grid; grid-template-columns: minmax(0, 1fr) 24px; gap: 12px; align-items: center; text-align: left">
<span><span style="display: block; font-size: 16px; font-weight: 600">Obnovit ze zálohy</span><span style="display: block; font-size: 13px; color: #9A9CA3">Vyber dříve uložený soubor .json</span></span>
<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7.5 10.5L12 15l4.5-4.5M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" fill="none" stroke="#9A9CA3" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></path></svg>
</button>
<input id="dp-import" type="file" accept="application/json,.json" onChange=${v.importData} style="display: none" />
<p role="status" aria-live="polite" style="font-size: 13px; color: ${v.dataMsg ? '#F2F2F2' : '#85878E'}; padding: 4px 0 10px; transition: color 200ms">${v.dataMsg || 'Data jsou jen v tomto telefonu. Zálohu si ulož do Souborů nebo na iCloud.'}</p>
</div>
<h2 style="margin-top: 6px">Rozvrh</h2>
<div style="position: relative; background: #1A1B1F; border-radius: 10px; padding: 3px; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr))">
<div style="position: absolute; top: 3px; bottom: 3px; left: 3px; width: calc((100% - 6px) / 2); border-radius: 8px; background: #F2F2F2; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.35); transform: translateX(${v.planX}%); transition: transform 320ms cubic-bezier(.2,.8,.2,1)"></div>
${(v.planModes || []).map((m) => html`
<button type="button" class="seg" onClick=${m.pick} aria-pressed=${m.pressed} style="position: relative; border: 0; border-radius: 8px; min-height: 44px; background: none; color: ${m.fg}; font-size: 14px; font-weight: 600; transition: color 200ms">${m.n}</button>
`)}
</div>
<div style="display: flex; flex-direction: column">
<h2 style="margin-bottom: 4px">Ráno</h2>
${(v.morning || []).map((m, $index) => html`
<div style="display: grid; grid-template-columns: 56px minmax(0, 1fr); gap: 8px; align-items: center; min-height: 52px; border-bottom: 1px solid #25262B">
<span style="font-size: 15px; color: #9A9CA3; font-variant-numeric: tabular-nums">${m.t}</span>
<span><span style="display: block; font-size: 17px; font-weight: 600">${m.a}</span><span style="display: block; font-size: 13px; color: #9A9CA3">${m.b}</span></span>
</div>
`)}
</div>
<div style="display: flex; flex-direction: column">
<h2 style="margin-bottom: 4px">Večer</h2>
${(v.evening || []).map((e, $index) => html`
<div style="display: grid; grid-template-columns: 56px minmax(0, 1fr); gap: 8px; align-items: center; min-height: 52px; border-bottom: 1px solid #25262B">
<span style="font-size: 15px; color: #9A9CA3; font-variant-numeric: tabular-nums">${e.t}</span>
<span><span style="display: block; font-size: 17px; font-weight: 600">${e.a}</span><span style="display: block; font-size: 13px; color: #9A9CA3">${e.b}</span></span>
</div>
`)}
</div>
<div style="background: #1A1B1F; border-radius: 18px; padding: 16px; display: flex; flex-direction: column; gap: 10px">
<h2>Doplňky</h2>
${(v.supps || []).map((s, $index) => html`
<div style="display: grid; grid-template-columns: 58px minmax(0, 1fr); gap: 12px; align-items: center; padding-top: 10px; border-top: 1px solid #25262B">
<div style="background: #25262B; border-radius: 8px; padding: 4px 0; text-align: center; font-weight: 700; font-size: 13px">${s.t}</div>
<div><div style="font-weight: 600">${s.a}</div><div style="font-size: 13px; color: #9A9CA3">${s.b}</div></div>
</div>
`)}
<div style="margin-top: 6px">
<div style="display: flex; justify-content: space-between; font-size: 13px; margin-bottom: 6px"><span style="font-weight: 700">Hořčík celkem</span><span style="color: #9A9CA3"><b style="color: #F2F2F2">294 mg</b> / limit 350</span></div>
<div style="display: flex; height: 8px; border-radius: 4px; overflow: hidden; background: #25262B"><div style="width: 41%; background: #F2F2F2"></div><div style="width: 43%; background: #85878E"></div></div>
<div style="display: flex; gap: 14px; font-size: 12px; color: #9A9CA3; margin-top: 6px"><span>Magtein 144 mg</span><span>Bisglycinát 150 mg</span></div>
</div>
</div>
<div style="background: #1A1B1F; border-radius: 18px; padding: 16px; display: flex; flex-direction: column; gap: 10px">
<h2>Jídlo</h2>
${(v.food || []).map((f, $index) => html`
<div style="padding-top: 10px; border-top: 1px solid #25262B"><div style="font-weight: 600">${f.n}</div><div style="font-size: 14px; color: #9A9CA3">${f.t}</div></div>
`)}
</div>
</div>
` : null}

</div>
<nav class="glass" aria-label="Navigace" style="position: sticky; bottom: 0; z-index: 10; background: rgba(16, 17, 20, 0.72); -webkit-backdrop-filter: saturate(180%) blur(20px); backdrop-filter: saturate(180%) blur(20px); border-top: 0.5px solid rgba(255, 255, 255, 0.08); display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); padding: 6px 4px max(20px, env(safe-area-inset-bottom))">
<button type="button" class="tab" onClick=${v.goDnes} aria-current=${v.isDnes ? 'page' : null} style="border: 0; background: none; min-height: 52px; display: flex; flex-direction: column; align-items: center; gap: 3px; color: ${v.c1}"><svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10.5L12 4l8 6.5V20h-5v-6h-6v6H4z" fill="none" stroke=${v.c1} stroke-width="2" stroke-linejoin="round"></path></svg><span style="font-size: 12px; font-weight: 600">Dnes</span></button>
<button type="button" class="tab" onClick=${v.goTrenink} aria-current=${v.isTrenink ? 'page' : null} style="border: 0; background: none; min-height: 52px; display: flex; flex-direction: column; align-items: center; gap: 3px; color: ${v.c2}"><svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 7v10M3 9.5v5M18 7v10M21 9.5v5M6 12h12" fill="none" stroke=${v.c2} stroke-width="2" stroke-linecap="round"></path></svg><span style="font-size: 12px; font-weight: 600">Trénink</span></button>
<button type="button" class="tab" onClick=${v.goDech} aria-current=${v.isDech ? 'page' : null} style="border: 0; background: none; min-height: 52px; display: flex; flex-direction: column; align-items: center; gap: 3px; color: ${v.c3}"><svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h11a3 3 0 1 0-3-3M3 15h15a3 3 0 1 1-3 3" fill="none" stroke=${v.c3} stroke-width="2" stroke-linecap="round"></path></svg><span style="font-size: 12px; font-weight: 600">Dech</span></button>
<button type="button" class="tab" onClick=${v.goPrehled} aria-current=${v.isPrehled || v.isPlan ? 'page' : null} style="border: 0; background: none; min-height: 52px; display: flex; flex-direction: column; align-items: center; gap: 3px; color: ${v.c5}"><svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 20V13M10 20V8M15 20V11M20 20V4" fill="none" stroke=${v.c5} stroke-width="2.2" stroke-linecap="round"></path></svg><span style="font-size: 12px; font-weight: 600">Přehled</span></button>
</nav>
</div>

</div>
</div>`;
  }
}

render(html`<${App} />`, document.getElementById('app'));

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => {}); });
}
// Požádej o trvalé úložiště, aby systém historii nesmazal při nedostatku místa.
if (navigator.storage && navigator.storage.persist) {
  navigator.storage.persisted().then((p) => { if (!p) navigator.storage.persist(); }).catch(() => {});
}
