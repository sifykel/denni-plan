// Denní plán – PWA. Preact + htm, bez build kroku.
import { html, render, Component } from './vendor/htm-preact.js';
class App extends Component {
  constructor(props) {
    super(props);
    const day = this.key(new Date());
    let cfg = { snd: true, hap: true, level: 1 };
    try { cfg = Object.assign(cfg, JSON.parse(localStorage.getItem('dp-settings') || '{}')); } catch (e) {}
    this.state = { tab: 'dnes', day: day, done: this.loadDone(day), level: [1, 2, 3].indexOf(cfg.level) >= 0 ? cfg.level : 1, snd: cfg.snd, hap: cfg.hap, scrolled: false, closing: false,
      pOn: false, pIdx: 0, pLeft: 0, pDur: 1, pRun: false, pDone: false, pEl: 0, reps: 0, log: {},
      bPat: 'koh', bOn: false, bLeft: 300, bPh: 0, bPhLeft: 0, bScale: 0.6, bDur: 1, dataMsg: '' };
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
  loadDone(k) { try { return JSON.parse(localStorage.getItem(k) || '{}') || {}; } catch (e) { return {}; } }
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
    let reduce = false; try { reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
    const t = reduce ? 1.2 : ts / 1000;
    document.querySelectorAll('svg[data-fig]').forEach((svg) => { try { this.drawFig(svg, svg.getAttribute('data-fig'), t); } catch (e) {} });
    this.raf = requestAnimationFrame((x) => this.figLoop(x));
  }
  dragDown(e) {
    if (e.button > 0) return;
    const el = document.getElementById('dp-sheet'); if (!el) return;
    this.dg = { y0: e.clientY, y: 0, on: false, el: el, id: e.pointerId, tgt: e.currentTarget, h: [{ y: e.clientY, t: performance.now() }] };
  }
  dragMove(e) {
    const d = this.dg; if (!d) return;
    const dy = e.clientY - d.y0;
    if (!d.on) { if (Math.abs(dy) < 10) return; d.on = true; try { d.tgt.setPointerCapture(d.id); } catch (x) {} d.el.style.transition = 'none'; }
    const H = d.el.offsetHeight || 800, up = -dy;
    d.y = dy >= 0 ? dy : -(up * H * 0.55) / (H + 0.55 * up);
    d.el.style.transform = 'translateY(' + d.y + 'px)';
    d.h.push({ y: e.clientY, t: performance.now() }); if (d.h.length > 6) d.h.shift();
  }
  dragUp() {
    const d = this.dg; this.dg = null;
    if (!d || !d.on) return;
    this.justDragged = true; setTimeout(() => { this.justDragged = false; }, 80);
    const a = d.h[0], b = d.h[d.h.length - 1], v = (b.y - a.y) / Math.max(1, b.t - a.t) * 1000;
    const proj = d.y + (v / 1000) * 0.99 / (1 - 0.99), H = d.el.offsetHeight || 800;
    if (proj > H * 0.3 && v > -100) this.closeSheet(v);
    else { d.el.style.transition = 'transform 420ms cubic-bezier(.2,.9,.3,1.04)'; d.el.style.transform = 'translateY(0)'; this.fx('tap'); }
  }
  closeSheet(v, after) {
    const el = document.getElementById('dp-sheet');
    let ms = 360;
    if (el) {
      const H = el.offsetHeight || 800;
      if (v > 300) ms = Math.max(180, Math.min(360, Math.round(H / v * 1000 * 1.4)));
      el.style.transition = 'transform ' + ms + 'ms cubic-bezier(.32,.72,0,1)';
      el.style.transform = 'translateY(100%)';
    }
    if (this.state.pOn && !this.state.pDone && !this.saved) this.saveSession(false);
    this.pEnd = null; this.pRem = null; this.elSince = null;
    this.setState({ closing: true });
    setTimeout(() => { this.setState(Object.assign({ pOn: false, pRun: false, closing: false }, after || {})); }, ms);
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
    const t = a.currentTime + (when || 0), o = a.createOscillator(), g = a.createGain();
    o.type = 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + d + 0.05);
  }
  buzz(p, force) {
    if (!force && !this.state.hap) return;
    try { if (navigator.vibrate && navigator.vibrate(p)) return; } catch (e) {}
    try { const l = document.getElementById('dp-hap'); if (l) { const x = window.scrollX, y = window.scrollY, ae = document.activeElement; l.click(); if (window.scrollY !== y || window.scrollX !== x) window.scrollTo(x, y); if (ae && ae.focus && ae !== document.activeElement) ae.focus({ preventScroll: true }); } } catch (e) {}
  }
  fx(k) {
    const S = this.state.snd;
    if (k === 'tap') { if (S) this.tone(1400, 0.03, 0.04); this.buzz(8); }
    else if (k === 'check') { if (S) { this.tone(880, 0.08, 0.12); this.tone(1320, 0.14, 0.1, 0.07); } this.buzz(15); }
    else if (k === 'uncheck') { if (S) this.tone(520, 0.07, 0.08); this.buzz(8); }
    else if (k === 'count') { if (S) this.tone(660, 0.12, 0.14); this.buzz(20); }
    else if (k === 'go') { if (S) this.tone(880, 0.22, 0.2); this.buzz([30, 40, 30]); }
    else if (k === 'rest') { if (S) this.tone(523, 0.3, 0.16); this.buzz(40); }
    else if (k === 'log') { if (S) { this.tone(660, 0.09, 0.15); this.tone(990, 0.18, 0.15, 0.08); } this.buzz(25); }
    else if (k === 'done') { if (S) [660, 880, 1175, 1568].forEach((f, i) => this.tone(f, 0.32, 0.15, i * 0.12)); this.buzz([40, 60, 40, 60, 80]); }
    else if (k === 'in') { if (S) this.tone(392, 1.1, 0.07); this.buzz(10); }
    else if (k === 'out') { if (S) this.tone(294, 1.1, 0.06); this.buzz(10); }
  }
  saveCfg(o) { this.setState(o); try { localStorage.setItem('dp-settings', JSON.stringify({ snd: this.state.snd, hap: this.state.hap, level: this.state.level, ...o })); } catch (e) {} }
  setDone(id, v) {
    // Vždy zapisuj do dnešního dne – i když appka zůstala otevřená přes půlnoc.
    const k = this.key(new Date()), done = Object.assign({}, k === this.state.day ? this.state.done : {}, this.loadDone(k)); done[id] = v;
    try { localStorage.setItem(k, JSON.stringify(done)); } catch (e) {}
    this.setState({ day: k, done: done });
  }
  // Historie tréninků: dp-log = pole { date, t, lvl, sec, done, sets: { 'Dřepy-1': 12, … } }.
  loadLog() { try { const a = JSON.parse(localStorage.getItem('dp-log') || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  saveSession(done) {
    const s = this.state;
    if (!done && !Object.keys(s.log).length) return;
    this.saved = true;
    const a = this.loadLog(), now = new Date();
    a.push({ date: this.iso(now), t: now.getTime(), lvl: s.level, sec: Math.round(this.pElapsed() / 1000), done: !!done, sets: Object.assign({}, s.log) });
    try { localStorage.setItem('dp-log', JSON.stringify(a.slice(-500))); } catch (e) {}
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
      this.fx('check'); this.flash('Záloha obnovena');
    };
    r.readAsText(file);
  }
  flash(m) { clearTimeout(this.msgT); this.setState({ dataMsg: m }); this.msgT = setTimeout(() => this.setState({ dataMsg: '' }), 3500); }
  cfg(k) { return { 1: { r: 3, sq: 12, pu: 8, pl: 30, rest: 45 }, 2: { r: 3, sq: 15, pu: 11, pl: 40, rest: 40 }, 3: { r: 4, sq: 20, pu: 13, pl: 50, rest: 30, slow: 1 } }[k]; }
  plan(k) {
    const L = this.cfg(k), s = [];
    [['Kroužení paží', '10× dopředu, 10× dozadu'], ['Kroužení boky', 'Pomalu, oběma směry'], ['Kočka–kráva', 'Ve stoje, dlaně nad koleny'], ['Lehké dřepy', 'Polovičním rozsahem']]
      .forEach(([n, c], i) => s.push({ n: n, kind: 'time', d: 30, cue: c, seg: 0, lab: 'ROZCVIČKA', fig: ['arms', 'hips', 'catcow', 'light'][i] }));
    for (let r = 1; r <= L.r; r++) {
      const lab = 'KOLO ' + r + ' / ' + L.r;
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
    this.fx(p[2] === 'hold' ? 'tap' : p[2]);
    this.setState({ bPh: i, bPhLeft: p[1], bScale: sc, bDur: p[1] });
  }
  // Běží 4× za sekundu; stav se mění jen při změně zobrazené sekundy nebo fáze.
  tick() {
    this.syncDay();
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
  renderVals() {
    const s = this.state, lvl = s.level, L = this.cfg(lvl), steps = this.plan(lvl);
    const fmt = (x) => { x = Math.max(0, Math.round(x)); return Math.floor(x / 60) + ':' + String(x % 60).padStart(2, '0'); };
    const fmt2 = (x) => String(Math.floor(x / 60)).padStart(2, '0') + ':' + String(x % 60).padStart(2, '0');
    const estSec = steps.reduce((a, b) => a + (b.d || 45), 0);
    const W = '#F2F2F2', M = '#9A9CA3', F = '#6E7077';
    // habits
    const H = [['voda', '6:20', 'Voda 0,5 l'], ['trenink', '6:25', 'Trénink'], ['dech1', '6:38', 'Dech 5–5'], ['napoj', '6:58', 'Teplý nápoj'],
      ['klid', '7:15', '10 min bez telefonu'], ['snidane', '8:10', 'Snídaně + Magtein + Ginkgo'], ['mag2', '13:30', 'Magtein'],
      ['chuze', '17:30', 'Procházka 15 min'], ['zinek', '18:30', 'Večeře + zinek'], ['mg', '21:30', 'Magtein + bisglycinát 2'], ['dech2', '22:00', 'Dech 4–6']];
    const habits = H.map(([id, t, n]) => { const d = !!s.done[id]; return { t: t, n: n, pressed: d ? 'true' : 'false',
      ring: d ? W : '#4A4C52', fill: d ? W : 'transparent', tick: d ? '#101114' : 'transparent',
      col: d ? F : W, deco: d ? 'line-through' : 'none', on: d, off: !d, toggle: () => { this.fx(d ? 'uncheck' : 'check'); this.setDone(id, !d); } }; });
    const doneN = H.filter(([id]) => s.done[id]).length;
    // week strip
    const now = new Date(), dn = ['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne'];
    const mon = new Date(now); mon.setDate(now.getDate() - ((now.getDay() + 6) % 7));
    const week = dn.map((n, i) => { const d = new Date(mon); d.setDate(mon.getDate() + i); const today = d.toDateString() === now.toDateString();
      let any = false; try { const o = JSON.parse(localStorage.getItem(this.key(d)) || '{}'); any = Object.values(o).some(Boolean); } catch (e) {}
      if (today) any = doneN > 0;
      return { n: n, d: d.getDate(), bg: today ? W : 'transparent', fg: today ? '#101114' : W, lc: today ? W : M, dot: any ? W : 'transparent' }; });
    const days = ['Neděle', 'Pondělí', 'Úterý', 'Středa', 'Čtvrtek', 'Pátek', 'Sobota'];
    const months = ['ledna', 'února', 'března', 'dubna', 'května', 'června', 'července', 'srpna', 'září', 'října', 'listopadu', 'prosince'];
    const go = (t) => () => { if (t === s.tab) { try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (x) {} return; } this.fx('tap'); try { window.scrollTo(0, 0); } catch (x) {} this.setState({ tab: t, scrolled: false }); };
    const T = (fn) => () => { this.fx('tap'); fn(); };
    const LN = { 1: 'Týden 1–2', 2: 'Týden 3–4', 3: 'Týden 5+' };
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
      tabTitle: { dnes: 'Dnes', trenink: 'Ranní okruh', dech: P[s.bPat].t, plan: 'Plán' }[s.tab],
      lvX: (lvl - 1) * 100, bX: Object.keys(P).indexOf(s.bPat) * 100,
      knobDeg: (360 * f).toFixed(1),
      pFig: cur.fig || 'rest', pFigLabel: 'Ukázka provedení: ' + cur.n, isRest: cur.kind === 'rest', isHold: cur.kind === 'time',
      holdPct: (100 * (1 - f)).toFixed(1),
      isDnes: s.tab === 'dnes', isTrenink: s.tab === 'trenink', isDech: s.tab === 'dech', isPlan: s.tab === 'plan',
      c1: s.tab === 'dnes' ? W : F, c2: s.tab === 'trenink' ? W : F, c3: s.tab === 'dech' ? W : F, c4: s.tab === 'plan' ? W : F,
      goDnes: go('dnes'), goTrenink: go('trenink'), goDech: go('dech'), goPlan: go('plan'),
      dateLabel: days[now.getDay()] + ' ' + now.getDate() + '. ' + months[now.getMonth()], week: week,
      habits: habits, doneN: doneN, totalN: H.length,
      lvShort: LN[lvl].toUpperCase(), wMin: Math.round(estSec / 60), restClock: fmt(L.rest),
      levels: [1, 2, 3].map((k) => ({ n: LN[k], pressed: k === lvl ? 'true' : 'false', fg: k === lvl ? '#101114' : '#C9CBD0', pick: T(() => this.saveCfg({ level: k })) })),
      exList: [
        { i: '01', fig: 'catcow', n: 'Rozcvička', s: 'Paže, boky, kočka–kráva, dřepy', v: '4 × 30 s' },
        { i: '02', fig: 'squat', n: 'Dřepy', s: L.slow ? '3 s dolů, paty na zemi' : 'Boky dozadu, paty na zemi', v: L.r + ' × ' + L.sq },
        { i: '03', fig: 'pushup', n: 'Kliky', s: L.slow ? 'Na madlech, lokty 45°' : 'Tělo jako prkno, lokty 45°', v: L.r + ' × ' + L.pu },
        { i: '04', fig: 'plank', n: 'Plank', s: 'Pánev podsadit', v: L.r + ' × ' + L.pl + ' s' },
        { i: '05', fig: 'deep', n: 'Hluboký dřep', s: 'Výdrž na konci', v: '1 × 45 s' }],
      startPlayer: () => { this.elAcc = 0; this.elSince = Date.now(); this.saved = false; this.setState({ pOn: true, pRun: true, pDone: false, pEl: 0, log: {} }); this.enterStep(0); },
      stopPlayer: () => { if (this.justDragged) return; this.fx('tap'); this.closeSheet(0); },
      togglePlayer: () => { if (this.justDragged) return; this.fx('tap'); this.setRun(!s.pRun); },
      pauseLabel: s.pRun ? 'Pozastavit' : 'Pokračovat', pauseIcon: s.pRun ? 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z' : 'M8 5v14l11-7z',
      dotCol: s.pRun ? W : F, elapsed: fmt2(s.pEl),
      segs: Array.from({ length: segN }, (_, i) => ({ c: i <= cur.seg ? W : '#2E3036' })),
      pDone: s.pDone, isReps: !s.pDone && cur.kind === 'reps', isTimed: !s.pDone && cur.kind !== 'reps',
      pLabel: cur.kind === 'rest' ? 'PAUZA MEZI KOLY' : cur.lab, pName: cur.n, pCue: cur.cue,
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
      bTitle: P[s.bPat].t,
      pats: Object.keys(P).map((k) => ({ n: P[k].n, s: P[k].s, pressed: k === s.bPat ? 'true' : 'false', fg: k === s.bPat ? '#101114' : '#C9CBD0',
        pick: T(() => this.setState({ bPat: k, bOn: false, bScale: 0.6, bDur: 1, bLeft: 300 })) })),
      bScale: s.bScale, bDur: s.bDur, bPhase: s.bOn ? curPh[0] : 'Připraveno', bClock: fmt(s.bLeft), bBtn: s.bOn ? 'Zastavit' : 'Spustit',
      toggleBreath: () => { if (s.bOn) { this.fx('tap'); this.setState({ bOn: false, bScale: 0.6, bDur: 1.5, bLeft: 300 }); } else { this.bStart = Date.now(); this.setState({ bOn: true, bLeft: 300 }); this.enterPhase(0); } },
      settings: [['snd', 'Zvuky', 'Pípnutí na konci intervalu, odpočet 3–2–1, tóny dechu'], ['hap', 'Vibrace', 'Odezva tlačítek a timeru']].map(([k, n, t]) => ({ n: n, s: t,
        pressed: s[k] ? 'true' : 'false', bg: s[k] ? W : '#3A3C42', knob: s[k] ? '#101114' : '#F2F2F2', x: s[k] ? 20 : 0,
        toggle: () => { const o = {}; o[k] = !s[k]; this.saveCfg(o); if (k === 'hap' && !s[k]) this.buzz(20, true); else this.fx('tap'); } })),
      exportData: T(() => this.exportData()), importData: (e) => this.importData(e),
      pickImport: T(() => { const i = document.getElementById('dp-import'); if (i) i.click(); }),
      dataInfo: (() => { let d = 0; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.indexOf('dp-done-') === 0) d++; } } catch (e) {}
        const t = this.loadLog().filter((x) => x.done).length; return d + ' ' + (d === 1 ? 'den' : d >= 2 && d <= 4 ? 'dny' : 'dní') + ' · ' + t + ' ' + (t === 1 ? 'trénink' : t >= 2 && t <= 4 ? 'tréninky' : 'tréninků'); })(),
      dataMsg: s.dataMsg,
      morning: [
        { t: '06:20', a: 'Vstávání', b: '0,5 l vlažné vody · rozsvítit' }, { t: '06:25', a: 'Trénink', b: '~10 min podle timeru' },
        { t: '06:38', a: 'Dech 5–5', b: '5 min' }, { t: '06:43', a: 'Sprcha a příprava', b: 'souběh s přítelkyní' },
        { t: '06:58', a: 'Teplý nápoj', b: 'káva nebo čaj, v klidu' }, { t: '07:15', a: '10 min pro sebe', b: 'bez telefonu' },
        { t: '07:50', a: 'Odjezd', b: 'Poděbrady → Velký Osek' }, { t: '08:10', a: 'Snídaně v práci', b: 'Magtein 1 kapsle + Ginkgo' }],
      evening: [
        { t: '17:30', a: 'Procházka 15 min', b: 'hned po příjezdu, telefon v kapse' }, { t: '18:30', a: 'Večeře + zinek', b: 'zinek vždy s jídlem' },
        { t: '21:30', a: 'Hořčík', b: 'Magtein 1 + bisglycinát 2 kapsle' }, { t: '22:00', a: 'Dech 4–6', b: 'obrazovky pryč, 5 min a spát' }],
      supps: [
        { t: '8:15', a: 'Magtein 1 + Ginkgo', b: 'se snídaní v práci' }, { t: '13:30', a: 'Magtein 1 kapsle', b: '(Ashwagandha k jídlu)' },
        { t: '18:30', a: 'Zinek', b: 'k večeři' }, { t: '21:30', a: 'Magtein 1 + bisglycinát 2', b: '30 min před spaním' }],
      food: [
        { n: 'Snídaně v práci', t: 'Řecký jogurt bílý · Emco Super mysli bez cukru · 2 kiwi nebo zralý banán.' },
        { n: 'Svačina', t: 'Celozrnná houska · Leerdammer, šunka ≥ 90 % masa nebo cottage · paprika, okurka, rajčata.' },
        { n: 'Přes den', t: 'Zhruba 2 l tekutin. Bílkovin máš dost, hlídej vlákninu.' }]
    };
  }
  render() {
    const v = this.renderVals();
    return html`<div style="min-height: 100vh; background: #101114; color: #F2F2F2; font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Text', Inter, system-ui, sans-serif; font-size: 16px; line-height: 1.45; display: flex; justify-content: center">
<div style="width: 100%; max-width: 480px; min-height: 100vh; display: flex; flex-direction: column">
<label id="dp-hap" aria-hidden="true" style="position: fixed; left: 50%; top: 50%; width: 1px; height: 1px; overflow: hidden; opacity: 0; pointer-events: none; z-index: -1"><input type="checkbox" switch="" tabindex="-1" /></label>

${v.showPlayer ? html`
<div id="dp-sheet" class="sheet" style="position: fixed; left: 0; right: 0; bottom: 0; top: 10px; z-index: 30; background: #101114; border-radius: 14px 14px 0 0; box-shadow: 0 -10px 40px rgba(0, 0, 0, 0.6); overflow-y: auto; display: flex; justify-content: center">
<div style="width: 100%; max-width: 480px; min-height: 100%; box-sizing: border-box; padding: 8px 20px max(26px, env(safe-area-inset-bottom)); display: flex; flex-direction: column; gap: 16px">
<div onPointerDown=${v.dragDown} onPointerMove=${v.dragMove} onPointerUp=${v.dragUp} onPointerCancel=${v.dragUp} style="touch-action: none; display: flex; flex-direction: column; gap: 10px">
<div style="width: 38px; height: 5px; border-radius: 3px; background: #3A3C42; align-self: center"></div>
<div style="display: grid; grid-template-columns: 48px minmax(0, 1fr) 48px; align-items: center">
<button type="button" onClick=${v.stopPlayer} aria-label="Zavřít trénink" style="width: 48px; height: 48px; border: 0; border-radius: 50%; background: #1A1B1F; display: flex; align-items: center; justify-content: center"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6l6-6" fill="none" stroke="#F2F2F2" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"></path></svg></button>
<div style="display: flex; align-items: center; justify-content: center; gap: 8px; font-size: 24px; font-weight: 600; font-variant-numeric: tabular-nums"><span style="width: 8px; height: 8px; border-radius: 50%; background: ${v.dotCol}"></span>${v.elapsed}</div>
<button type="button" onClick=${v.togglePlayer} aria-label=${v.pauseLabel} style="width: 48px; height: 48px; border: 0; border-radius: 50%; background: #1A1B1F; display: flex; align-items: center; justify-content: center"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d=${v.pauseIcon} fill="#F2F2F2" stroke="none"></path></svg></button>
</div>
</div>
<div style="display: flex; gap: 6px">
${(v.segs || []).map((g, $index) => html`
<div style="flex: 1; height: 5px; border-radius: 3px; background: ${g.c}"></div>
`)}
</div>

${v.isReps ? html`
<div style="display: flex; flex-direction: column; gap: 16px; flex: 1">
<div style="display: grid; grid-template-columns: minmax(0, 1fr) 44px; gap: 12px; align-items: start; margin-top: 6px">
<div><div style="font-size: 13px; font-weight: 700; letter-spacing: 0.12em; color: #9A9CA3">${v.pLabel}</div><div style="font-size: 40px; font-weight: 800; letter-spacing: -0.035em; line-height: 1.05; margin-top: 4px">${v.pName}</div><div style="font-size: 15px; color: #9A9CA3; margin-top: 4px">${v.pCue}</div></div>
</div>
<div style="background: #1A1B1F; border-radius: 18px; overflow: hidden"><svg data-fig=${v.pFig} viewBox="0 -24 200 184" width="100%" height="190" preserveAspectRatio="xMidYMid meet" role="img" aria-label=${v.pFigLabel}><line x1="8" y1="150.5" x2="192" y2="150.5" stroke="#2E3036" stroke-width="1.5" stroke-linecap="round"></line><path class="lf" d="M0 0" fill="none" stroke="#55585F" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"></path><path class="af" d="M0 0" fill="none" stroke="#55585F" stroke-width="7.5" stroke-linecap="round" stroke-linejoin="round"></path><path class="tr" d="M0 0" fill="none" stroke="#F2F2F2" stroke-width="15" stroke-linecap="round"></path><path class="lo" d="M0 0" fill="none" stroke="#1A1B1F" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"></path><path class="ln" d="M0 0" fill="none" stroke="#F2F2F2" stroke-width="10.5" stroke-linecap="round" stroke-linejoin="round"></path><path class="ao" d="M0 0" fill="none" stroke="#1A1B1F" stroke-width="11.5" stroke-linecap="round" stroke-linejoin="round"></path><path class="an" d="M0 0" fill="none" stroke="#F2F2F2" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"></path><circle class="hd" cx="-20" cy="-20" r="9.5" fill="#F2F2F2"></circle></svg></div>
<div style="display: grid; grid-template-columns: minmax(0, 1fr) 1px minmax(0, 1fr); align-items: center; padding: 6px 0">
<div style="display: flex; flex-direction: column; align-items: center; gap: 8px">
<div style="font-size: 15px; color: #9A9CA3">Opakování</div>
<div style="font-size: 64px; font-weight: 800; letter-spacing: -0.04em; line-height: 1; font-variant-numeric: tabular-nums">${v.reps}</div>
<div style="display: flex; gap: 14px">
<button type="button" onClick=${v.repMinus} aria-label="Ubrat opakování" style="width: 48px; height: 48px; border: 0; border-radius: 50%; background: #25262B; font-size: 24px; font-weight: 600">−</button>
<button type="button" onClick=${v.repPlus} aria-label="Přidat opakování" style="width: 48px; height: 48px; border: 0; border-radius: 50%; background: #25262B; font-size: 24px; font-weight: 600">+</button>
</div>
</div>
<div style="width: 1px; height: 120px; background: #2E3036"></div>
<div style="display: flex; flex-direction: column; align-items: center; gap: 8px">
<div style="font-size: 15px; color: #9A9CA3">Kolo</div>
<div style="font-size: 64px; font-weight: 800; letter-spacing: -0.04em; line-height: 1; font-variant-numeric: tabular-nums">${v.roundNow}</div>
<div style="font-size: 15px; color: #9A9CA3; min-height: 48px; display: flex; align-items: center">z ${v.roundsAll} · cíl ${v.target}</div>
</div>
</div>
<div style="border-top: 1px solid #2E3036">
<div style="display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); font-size: 13px; color: #9A9CA3; padding: 10px 12px; border-bottom: 1px solid #2E3036"><span>Kolo</span><span style="text-align: center">Cíl</span><span style="text-align: center">Zapsáno</span><span style="text-align: right">Stav</span></div>
${(v.setRows || []).map((r, $index) => html`
<div style="display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); align-items: center; padding: 11px 12px; border-bottom: 1px solid #25262B; background: ${r.bg}; border-radius: ${r.rad}; font-size: 18px; font-weight: ${r.fw}; color: ${r.col}; font-variant-numeric: tabular-nums">
<span>${r.n}</span><span style="text-align: center">${r.t}</span><span style="text-align: center">${r.v}</span>
<span style="display: flex; justify-content: flex-end"><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d=${r.icon} fill="none" stroke=${r.ic} stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"></path></svg></span>
</div>
`)}
</div>
<div style="flex: 1"></div>
<button type="button" onClick=${v.logSet} style="border: 0; background: #F2F2F2; color: #101114; border-radius: 16px; min-height: 62px; font-size: 18px; font-weight: 800; display: flex; align-items: center; justify-content: center; gap: 10px"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#101114" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"></path></svg>Zapsat sérii</button>
</div>
` : null}

${v.isTimed ? html`
<div style="display: flex; flex-direction: column; gap: 14px; flex: 1; align-items: stretch">
<div style="text-align: center; margin-top: 4px"><div style="font-size: 13px; font-weight: 700; letter-spacing: 0.12em; color: #9A9CA3">${v.pLabel}</div><div style="font-size: 38px; font-weight: 800; letter-spacing: -0.035em; line-height: 1.05; margin-top: 4px">${v.pName}</div><div style="font-size: 15px; color: #9A9CA3; margin-top: 4px">${v.pCue}</div></div>
${v.isHold ? html`
<div style="display: flex; flex-direction: column; gap: 12px">
<div style="background: #1A1B1F; border-radius: 18px; overflow: hidden"><svg data-fig=${v.pFig} viewBox="0 -24 200 184" width="100%" height="210" preserveAspectRatio="xMidYMid meet" role="img" aria-label=${v.pFigLabel}><line x1="8" y1="150.5" x2="192" y2="150.5" stroke="#2E3036" stroke-width="1.5" stroke-linecap="round"></line><path class="lf" d="M0 0" fill="none" stroke="#55585F" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"></path><path class="af" d="M0 0" fill="none" stroke="#55585F" stroke-width="7.5" stroke-linecap="round" stroke-linejoin="round"></path><path class="tr" d="M0 0" fill="none" stroke="#F2F2F2" stroke-width="15" stroke-linecap="round"></path><path class="lo" d="M0 0" fill="none" stroke="#1A1B1F" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"></path><path class="ln" d="M0 0" fill="none" stroke="#F2F2F2" stroke-width="10.5" stroke-linecap="round" stroke-linejoin="round"></path><path class="ao" d="M0 0" fill="none" stroke="#1A1B1F" stroke-width="11.5" stroke-linecap="round" stroke-linejoin="round"></path><path class="an" d="M0 0" fill="none" stroke="#F2F2F2" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"></path><circle class="hd" cx="-20" cy="-20" r="9.5" fill="#F2F2F2"></circle></svg></div>
<div style="display: flex; align-items: baseline; justify-content: center; gap: 10px"><span style="font-size: 64px; font-weight: 800; letter-spacing: -0.04em; line-height: 1; font-variant-numeric: tabular-nums">${v.pClock}</span><span style="font-size: 18px; color: #9A9CA3">z ${v.pDurClock}</span></div>
<div style="height: 6px; background: #25262B; border-radius: 3px; overflow: hidden"><div style="height: 100%; width: ${v.holdPct}%; background: #F2F2F2; transition: width 1s linear"></div></div>
</div>
` : null}
${v.isRest ? html`
<div style="display: flex; justify-content: center">
<div style="position: relative; width: 270px; height: 270px">
<svg width="270" height="270" viewBox="0 0 270 270" aria-hidden="true">
<circle cx="135" cy="135" r="122" fill="none" stroke="#25262B" stroke-width="12"></circle>
<circle cx="135" cy="135" r="122" fill="none" stroke="#F2F2F2" stroke-width="12" stroke-linecap="round" stroke-dasharray=${v.arcDash} transform="rotate(-90 135 135)" style="transition: stroke-dasharray 1s linear"></circle>
<path d=${v.tickShort} fill="none" stroke="#3A3C42" stroke-width="1.4" stroke-linecap="round"></path><path d=${v.tickLong} fill="none" stroke="#6E7077" stroke-width="2.4" stroke-linecap="round"></path>
<g style="transform: rotate(${v.knobDeg}deg); transform-origin: 135px 135px; transition: transform 1s linear"><circle cx="135" cy="13" r="9" fill="#F2F2F2" stroke="#101114" stroke-width="3"></circle></g>
</svg>
<div style="position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center"><div style="font-size: 62px; font-weight: 800; letter-spacing: -0.04em; line-height: 1; font-variant-numeric: tabular-nums">${v.pClock}</div><div style="font-size: 20px; color: #9A9CA3; margin-top: 4px">z ${v.pDurClock}</div></div>
</div>
</div>
` : null}
<div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; padding: 0 20px">
<button type="button" onClick=${v.minus15} style="border: 1px solid #2E3036; background: #1A1B1F; border-radius: 14px; min-height: 48px; font-size: 17px; font-weight: 700">− 15 s</button>
<button type="button" onClick=${v.plus15} style="border: 1px solid #2E3036; background: #1A1B1F; border-radius: 14px; min-height: 48px; font-size: 17px; font-weight: 700">+ 15 s</button>
</div>
<div style="background: #1A1B1F; border: 1px solid #25262B; border-radius: 18px; padding: 16px 18px; display: grid; grid-template-columns: minmax(0, 1fr) 70px; gap: 12px; align-items: center">
<div><div style="font-size: 12px; font-weight: 700; letter-spacing: 0.12em; color: #9A9CA3">DALŠÍ</div><div style="font-size: 22px; font-weight: 800; letter-spacing: -0.02em; margin-top: 2px">${v.nextName}</div><div style="font-size: 15px; color: #9A9CA3">${v.nextSub}</div></div>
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
<div style="display: flex; justify-content: space-between; align-items: flex-start">
<div><div style="font-size: 15px; font-weight: 500; color: #B9BBC1">${v.dateLabel}</div><h1 style="font-size: 44px">Dnes</h1></div>
<div style="width: 48px; height: 48px; border-radius: 50%; background: #1A1B1F; border: 1px solid #2E3036; display: flex; align-items: center; justify-content: center; font-weight: 700">PS</div>
</div>
<div style="display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); text-align: center">
${(v.week || []).map((w, $index) => html`
<div style="display: flex; flex-direction: column; align-items: center; gap: 6px">
<div style="font-size: 13px; color: ${w.lc}; font-weight: 600">${w.n}</div>
<div style="width: 40px; height: 40px; border-radius: 50%; background: ${w.bg}; color: ${w.fg}; display: flex; align-items: center; justify-content: center; font-size: 17px; font-weight: 700">${w.d}</div>
<div style="width: 5px; height: 5px; border-radius: 50%; background: ${w.dot}"></div>
</div>
`)}
</div>
<div style="position: relative; overflow: hidden; background: #1A1B1F; border: 1px solid #25262B; border-radius: 22px; padding: 20px 18px 18px; display: flex; flex-direction: column; gap: 16px">
<svg width="230" height="230" viewBox="0 0 230 230" aria-hidden="true" style="position: absolute; right: -60px; top: -50px"><circle cx="115" cy="115" r="110" fill="none" stroke="#25262B" stroke-width="2"></circle><circle cx="115" cy="115" r="80" fill="none" stroke="#25262B" stroke-width="18"></circle><circle cx="115" cy="115" r="46" fill="none" stroke="#2E3036" stroke-width="2"></circle><circle cx="115" cy="115" r="16" fill="#25262B"></circle></svg>
<div style="position: relative">
<div style="font-size: 13px; font-weight: 700; letter-spacing: 0.14em; color: #9A9CA3">RÁNO / ${v.lvShort}</div>
<div style="font-size: 38px; font-weight: 800; letter-spacing: -0.035em; line-height: 1.02; margin-top: 6px">Ranní<br />okruh</div>
<div style="font-size: 15px; color: #9A9CA3; margin-top: 8px">4 cviky · ${v.wMin} min · vlastní váha</div>
</div>
<button type="button" onClick=${v.startPlayer} style="position: relative; border: 0; background: #F2F2F2; color: #101114; border-radius: 14px; min-height: 56px; font-size: 18px; font-weight: 800; display: flex; align-items: center; justify-content: center; gap: 10px"><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11l9-5.5z" fill="#101114"></path></svg>Začít trénink</button>
</div>
<div style="display: flex; flex-direction: column">
<div style="display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 4px"><h2>Dnešní plán</h2><span style="font-size: 17px; color: #9A9CA3; font-variant-numeric: tabular-nums">${v.doneN}/${v.totalN}</span></div>
<div style="background: #1A1B1F; border-radius: 14px; padding-left: 16px; overflow: hidden">
${(v.habits || []).map((h, $index) => html`
<button type="button" class="row" onClick=${h.toggle} aria-pressed=${h.pressed} style="width: 100%; border: 0; border-bottom: 0.5px solid #2E3036; background: none; min-height: 52px; padding: 8px 16px 8px 0; display: grid; grid-template-columns: 56px minmax(0, 1fr) 28px; gap: 8px; align-items: center; text-align: left">
<span style="font-size: 15px; color: #9A9CA3; font-variant-numeric: tabular-nums">${h.t}</span>
<span style="font-size: 17px; font-weight: 500; color: ${h.col}; text-decoration: ${h.deco}">${h.n}</span>
<span style="display: flex; justify-content: flex-end">${h.on ? html`<span class="pop" style="width: 26px; height: 26px; border-radius: 50%; background: #F2F2F2; display: flex; align-items: center; justify-content: center"><svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#101114" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"></path></svg></span>` : null}${h.off ? html`<span style="width: 26px; height: 26px; border-radius: 50%; box-sizing: border-box; border: 2px solid #4A4C52"></span>` : null}</span>
</button>
`)}
</div>
<p style="font-size: 13px; color: #6E7077; text-align: center; margin-top: 12px">Klepnutím odškrtneš. Tečka pod dnem = něco splněno.</p>
</div>
</div>
` : null}

${v.isTrenink ? html`
<div class="fade" style="display: flex; flex-direction: column; gap: 18px">
<div><div style="font-size: 13px; font-weight: 700; letter-spacing: 0.14em; color: #9A9CA3">RÁNO / VLASTNÍ VÁHA</div><h1 style="margin-top: 4px">Ranní okruh</h1></div>
<div style="position: relative; background: #1A1B1F; border-radius: 10px; padding: 3px; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr))">
<div style="position: absolute; top: 3px; bottom: 3px; left: 3px; width: calc((100% - 6px) / 3); border-radius: 8px; background: #F2F2F2; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.35); transform: translateX(${v.lvX}%); transition: transform 320ms cubic-bezier(.2,.8,.2,1)"></div>
${(v.levels || []).map((l, $index) => html`
<button type="button" class="seg" onClick=${l.pick} aria-pressed=${l.pressed} style="position: relative; border: 0; border-radius: 8px; min-height: 40px; background: none; color: ${l.fg}; font-size: 14px; font-weight: 600; transition: color 200ms">${l.n}</button>
`)}
</div>
<div style="display: flex; flex-direction: column">
<div style="display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 4px"><h2>Cviky</h2><span style="font-size: 17px; color: #9A9CA3">05</span></div>
${(v.exList || []).map((x, $index) => html`
<div style="display: grid; grid-template-columns: 68px minmax(0, 1fr) auto; gap: 12px; align-items: center; min-height: 66px; border-bottom: 0.5px solid #2E3036">
<span style="display: block; width: 68px; height: 52px; border-radius: 10px; background: #1A1B1F; overflow: hidden"><svg data-fig=${x.fig} viewBox="0 -24 200 184" width="68" height="52" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><line x1="8" y1="150.5" x2="192" y2="150.5" stroke="#2E3036" stroke-width="1.5" stroke-linecap="round"></line><path class="lf" d="M0 0" fill="none" stroke="#55585F" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"></path><path class="af" d="M0 0" fill="none" stroke="#55585F" stroke-width="7.5" stroke-linecap="round" stroke-linejoin="round"></path><path class="tr" d="M0 0" fill="none" stroke="#F2F2F2" stroke-width="15" stroke-linecap="round"></path><path class="lo" d="M0 0" fill="none" stroke="#1A1B1F" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"></path><path class="ln" d="M0 0" fill="none" stroke="#F2F2F2" stroke-width="10.5" stroke-linecap="round" stroke-linejoin="round"></path><path class="ao" d="M0 0" fill="none" stroke="#1A1B1F" stroke-width="11.5" stroke-linecap="round" stroke-linejoin="round"></path><path class="an" d="M0 0" fill="none" stroke="#F2F2F2" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"></path><circle class="hd" cx="-20" cy="-20" r="9.5" fill="#F2F2F2"></circle></svg></span>
<span><span style="display: block; font-size: 17px; font-weight: 600">${x.n}</span><span style="display: block; font-size: 13px; color: #9A9CA3">${x.s}</span></span>
<span style="font-size: 17px; font-weight: 600; font-variant-numeric: tabular-nums">${x.v}</span>
</div>
`)}
<div style="display: grid; grid-template-columns: 68px minmax(0, 1fr) auto; gap: 12px; align-items: center; min-height: 54px; border-bottom: 0.5px solid #2E3036">
<svg width="22" height="22" style="justify-self: center" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 8v4l2.5 2.5M9 2h6M12 2v2M20 13a8 8 0 1 1-16 0a8 8 0 1 1 16 0" fill="none" stroke="#9A9CA3" stroke-width="2" stroke-linecap="round"></path></svg>
<span style="font-size: 17px">Pauza mezi koly</span><span style="font-size: 17px; font-variant-numeric: tabular-nums">${v.restClock}</span>
</div>
</div>
<button type="button" onClick=${v.startPlayer} style="border: 0; background: #F2F2F2; color: #101114; border-radius: 16px; min-height: 62px; font-size: 18px; font-weight: 800; display: flex; align-items: center; justify-content: center; gap: 10px"><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11l9-5.5z" fill="#101114"></path></svg>Začít trénink · ${v.wMin} min</button>
<p style="font-size: 13px; color: #9A9CA3">Každou sérii končíš 2 opakování před selháním. Další úroveň až po 2 čistých ránech v řadě. Bolest kloubu = konec.</p>
</div>
` : null}

${v.isDech ? html`
<div class="fade" style="display: flex; flex-direction: column; gap: 18px">
<div><div style="font-size: 13px; font-weight: 700; letter-spacing: 0.14em; color: #9A9CA3">DECH / 5 MINUT</div><h1 style="margin-top: 4px">${v.bTitle}</h1></div>
<div style="position: relative; background: #1A1B1F; border-radius: 10px; padding: 3px; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr))">
<div style="position: absolute; top: 3px; bottom: 3px; left: 3px; width: calc((100% - 6px) / 3); border-radius: 8px; background: #F2F2F2; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.35); transform: translateX(${v.bX}%); transition: transform 320ms cubic-bezier(.2,.8,.2,1)"></div>
${(v.pats || []).map((b, $index) => html`
<button type="button" class="seg" onClick=${b.pick} aria-pressed=${b.pressed} style="position: relative; border: 0; border-radius: 8px; min-height: 48px; background: none; color: ${b.fg}; transition: color 200ms; display: flex; flex-direction: column; align-items: center; justify-content: center; line-height: 1.2"><span style="font-size: 14px; font-weight: 700">${b.n}</span><span style="font-size: 11px; opacity: 0.7">${b.s}</span></button>
`)}
</div>
<div style="display: flex; justify-content: center; padding: 8px 0">
<div style="position: relative; width: 280px; height: 280px; display: flex; align-items: center; justify-content: center">
<svg width="280" height="280" viewBox="0 0 270 270" aria-hidden="true" style="position: absolute; inset: 0"><path d=${v.tickShort} fill="none" stroke="#25262B" stroke-width="1.4" stroke-linecap="round"></path><path d=${v.tickLong} fill="none" stroke="#3A3C42" stroke-width="2.4" stroke-linecap="round"></path></svg>
<div style="position: absolute; width: 196px; height: 196px; border-radius: 50%; background: #25262B; transform: scale(${v.bScale}); transition: transform ${v.bDur}s ease-in-out"></div>
<div style="position: relative; text-align: center"><div style="font-size: 30px; font-weight: 800; letter-spacing: -0.02em">${v.bPhase}</div><div style="font-size: 16px; color: #9A9CA3; font-variant-numeric: tabular-nums">${v.bClock}</div></div>
</div>
</div>
<button type="button" onClick=${v.toggleBreath} style="border: 0; background: #F2F2F2; color: #101114; border-radius: 16px; min-height: 62px; font-size: 18px; font-weight: 800">${v.bBtn}</button>
<p style="font-size: 13px; color: #9A9CA3">Kruh roste s nádechem a klesá s výdechem. Po 5 minutách se dech sám odškrtne.</p>
</div>
` : null}

${v.isPlan ? html`
<div class="fade" style="display: flex; flex-direction: column; gap: 18px">
<div><div style="font-size: 13px; font-weight: 700; letter-spacing: 0.14em; color: #9A9CA3">PONDĚLÍ AŽ PÁTEK</div><h1 style="margin-top: 4px">Plán</h1></div>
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
<div style="display: flex; height: 8px; border-radius: 4px; overflow: hidden; background: #25262B"><div style="width: 41%; background: #F2F2F2"></div><div style="width: 43%; background: #6E7077"></div></div>
<div style="display: flex; gap: 14px; font-size: 12px; color: #9A9CA3; margin-top: 6px"><span>Magtein 144 mg</span><span>Bisglycinát 150 mg</span></div>
</div>
</div>
<div style="background: #1A1B1F; border-radius: 18px; padding: 16px; display: flex; flex-direction: column; gap: 10px">
<h2>Jídlo</h2>
${(v.food || []).map((f, $index) => html`
<div style="padding-top: 10px; border-top: 1px solid #25262B"><div style="font-weight: 600">${f.n}</div><div style="font-size: 14px; color: #9A9CA3">${f.t}</div></div>
`)}
</div>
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
<p role="status" aria-live="polite" style="font-size: 13px; color: ${v.dataMsg ? '#F2F2F2' : '#6E7077'}; padding: 4px 0 10px; transition: color 200ms">${v.dataMsg || 'Data jsou jen v tomto telefonu. Zálohu si ulož do Souborů nebo na iCloud.'}</p>
</div>
</div>
` : null}

</div>
<nav class="glass" aria-label="Navigace" style="position: sticky; bottom: 0; z-index: 10; background: rgba(16, 17, 20, 0.72); -webkit-backdrop-filter: saturate(180%) blur(20px); backdrop-filter: saturate(180%) blur(20px); border-top: 0.5px solid rgba(255, 255, 255, 0.08); display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); padding: 6px 8px max(20px, env(safe-area-inset-bottom))">
<button type="button" class="tab" onClick=${v.goDnes} aria-label="Dnes" style="border: 0; background: none; min-height: 52px; display: flex; flex-direction: column; align-items: center; gap: 3px; color: ${v.c1}"><svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10.5L12 4l8 6.5V20h-5v-6h-6v6H4z" fill="none" stroke=${v.c1} stroke-width="2" stroke-linejoin="round"></path></svg><span style="font-size: 12px; font-weight: 600">Dnes</span></button>
<button type="button" class="tab" onClick=${v.goTrenink} style="border: 0; background: none; min-height: 52px; display: flex; flex-direction: column; align-items: center; gap: 3px; color: ${v.c2}"><svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 7v10M3 9.5v5M18 7v10M21 9.5v5M6 12h12" fill="none" stroke=${v.c2} stroke-width="2" stroke-linecap="round"></path></svg><span style="font-size: 12px; font-weight: 600">Trénink</span></button>
<button type="button" class="tab" onClick=${v.goDech} style="border: 0; background: none; min-height: 52px; display: flex; flex-direction: column; align-items: center; gap: 3px; color: ${v.c3}"><svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h11a3 3 0 1 0-3-3M3 15h15a3 3 0 1 1-3 3" fill="none" stroke=${v.c3} stroke-width="2" stroke-linecap="round"></path></svg><span style="font-size: 12px; font-weight: 600">Dech</span></button>
<button type="button" class="tab" onClick=${v.goPlan} style="border: 0; background: none; min-height: 52px; display: flex; flex-direction: column; align-items: center; gap: 3px; color: ${v.c4}"><svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" fill="none" stroke=${v.c4} stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></path></svg><span style="font-size: 12px; font-weight: 600">Plán</span></button>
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
