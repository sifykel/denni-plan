// OLYL – PWA. Preact + htm, bez build kroku.
import { html, Component } from './vendor/htm-preact.js';
import { modeFor, toMin, timeline as profileTimeline, validatePlan, calendarFile } from './plan.js';
import { screen, player, tabs } from './views.js?v=30';
import { GuidedMorning } from './guided.js';
import { drawAthlete } from './motion.js';
import { BreathGuide, PREP, rhythms, phaseAt, suggestedPattern } from './breath.js?v=29';
const GOAL = 0.75; // den se počítá do série od 3/4 splněných návyků
export class App extends Component {
  constructor(props) {
    super(props);
    this.store=props.store;
    this.profile=validatePlan(JSON.parse(this.store.getItem('dp-plan')));
    const day = this.key(new Date());
    let cfg = { snd: true, hap: true, level: 1 };
    try { cfg = Object.assign(cfg, JSON.parse(this.store.getItem('dp-settings') || '{}')); } catch (e) {}
    this.state = { tab: 'dnes', day: day, name: typeof cfg.name === 'string' ? cfg.name.slice(0,18) : '', done: this.loadDone(day), level: [1, 2, 3].indexOf(cfg.level) >= 0 ? cfg.level : 1, snd: cfg.snd, hap: cfg.hap, closing: false,
      motto: cfg.motto !== false,
      pOn: false, pIdx: 0, pLeft: 0, pDur: 1, pRun: false, pDone: false, pEl: 0, reps: 0, log: {},
      bPat: 'koh', bOn: false, bLeft: 300, bPh: 0, bPhLeft: 0, dataMsg: '',
      bSound: !!cfg.snd, bPreview: false, bDim: false, bListen: false,
      min: this.nowMin(), bPaused: false, bFinished: false, cele: false, showPast: false, monthOff: 0, selDay: null, selBar: null, planMode: modeFor(new Date()), snooze: cfg.snooze || 0 };
    this.am=new GuidedMorning(this,cfg.guided,day);
    this.logVer = 0;
    // Časovače běží podle skutečného času (Date.now), ne podle počtu tiků.
    this.pEnd = null; this.pRem = null; this.elAcc = 0; this.elSince = null; this.saved = false; this.guide = new BreathGuide(this.store);
    let ts = '', tl = '';
    for (let i = 0; i < 60; i++) {
      const a = (i * 6 - 90) * Math.PI / 180, long = i % 5 === 0, r1 = long ? 92 : 98, r2 = 106;
      const seg = 'M' + (135 + r1 * Math.cos(a)).toFixed(1) + ' ' + (135 + r1 * Math.sin(a)).toFixed(1) + 'L' + (135 + r2 * Math.cos(a)).toFixed(1) + ' ' + (135 + r2 * Math.sin(a)).toFixed(1);
      if (long) tl += seg; else ts += seg;
    }
    this.tickS = ts; this.tickL = tl;
  }
  habitsFor(d) { return this.profile.habits[modeFor(d)]; }
  key(d) { return 'dp-done-' + d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  iso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  nowMin() { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); }
  loadDone(k) { try { const o = JSON.parse(this.store.getItem(k) || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch (e) { return {}; } }
  // Po půlnoci (nebo po návratu do appky druhý den) načti odškrtnutí nového dne.
  syncDay() {
    const k=this.key(new Date());
    if (k===this.state.day) return;
    if (this.am.active) this.am.leave();
    this.am.resetDay();
    this.setState({day:k,done:this.loadDone(k),lastChk:null,showPast:false,bFinished:false,
      guiding:false,classic:false,recap:false,forceMorning:false});
  }
  componentDidMount() {
    this.iv = setInterval(() => this.tick(), 250);
    this.onVis = () => {
      if (document.hidden) {
        if (this.state.pOn && this.state.pRun) this.setRun(false);
        if (this.state.bOn) this.pauseBreath();
        this.stopMixPreview();
        this.am.checkpoint(true);
      } else this.syncDay();
    };
    this.onHide = () => { if (this.state.bOn) this.pauseBreath(); this.stopMixPreview(); };
    window.addEventListener('pagehide', this.onHide);
    document.addEventListener('visibilitychange', this.onVis);
  }
  componentDidUpdate(_, previous) {
    const scene=this.am.id || (this.state.recap ? 'recap' : '');
    if (previous.tab!==this.state.tab || scene!==this.scene) {
      this.scrollContentTop();
      if (scene!==this.scene) document.querySelector('.guide-title h1,.am-end h1,.am-start')?.focus({preventScroll:true});
      this.scene=scene;
    }
    const b = this.state;
    if (b.bDim !== previous.bDim) {
      const target = document.querySelector(b.bDim ? '.breath-shade' : '.breath-actions button');
      target?.focus({ preventScroll: true });
    }
    if (b.tab === 'dech' && b.bSound &&
        (previous.tab !== b.tab || previous.bPat !== b.bPat || !previous.bSound)) this.guide.prepare(b.bPat);
    if (previous.tab === 'dech' && b.tab !== 'dech') this.guide.discard();
    if (b.tab === 'dech' && b.bPaused && (!previous.bPaused || previous.tab !== b.tab)) this.breathFrame(this.reduced(), this.bElapsed);
    this.queueFrame();
    const s = this.state, want = (s.pOn && s.pRun) || s.bOn || this.am.id==='voice';
    if (want && !this.wl && !this.wlBusy && navigator.wakeLock) {
      this.wlBusy = true;
      navigator.wakeLock.request('screen').then((l) => {
        if (this.disposed || (!this.state.bOn && !(this.state.pOn && this.state.pRun) && this.am.id!=='voice')) return l.release();
        this.wl = l; l.addEventListener('release', () => { if (this.wl === l) this.wl = null; });
      }).catch(() => {}).finally(() => { this.wlBusy = false; });
    } else if (!want && this.wl) { try { this.wl.release(); } catch (e) {} this.wl = null; }
    const sh = s.pOn ? document.getElementById('dp-sheet') : null;
    if (sh && !this.sheetInit) { this.sheetInit = true; this.opener = document.activeElement; this.openSheet(sh); const b = sh.querySelector('button'); if (b) try { b.focus({ preventScroll: true }); } catch (e) {} }
    if (!s.pOn && this.sheetInit) { this.sheetInit = false; this.sheetY = 0; cancelAnimationFrame(this.spRaf); this.spRaf = 0; const o = this.opener; this.opener = null; if (o && o.isConnected) try { o.focus({ preventScroll: true }); } catch (e) {} }
  }
  scrollContentTop(smooth = false) {
    const content = document.getElementById('dp-content');
    if (!content) return;
    if (smooth && !this.reduced() && content.scrollTo) content.scrollTo({top: 0, behavior: 'smooth'});
    else content.scrollTop = 0;
  }
  componentWillUnmount() {
    this.am.checkpoint(true); this.disposed=true;
    clearInterval(this.iv); cancelAnimationFrame(this.raf);
    document.removeEventListener('visibilitychange', this.onVis); window.removeEventListener('pagehide', this.onHide);
    clearTimeout(this.previewTimer); clearTimeout(this.celeT); clearTimeout(this.msgT);
    cancelAnimationFrame(this.spRaf); this.guide.stop(); this.guide.discard(); this.wl?.release(); this.ac?.close?.().catch(()=>{});
  }
  queueFrame() {
    const s = this.state;
    if (!this.raf && ((s.pOn && !s.pDone) || (s.tab === 'dech' && s.bOn))) {
      this.raf = requestAnimationFrame(() => this.figLoop());
    }
  }
  figLoop() {
    this.raf = null;
    const s = this.state, reduce = this.reduced();
    const canvas = s.pOn && !s.pDone && document.getElementById('dp-athlete');
    const moving = canvas && drawAthlete(canvas, this.pElapsed() - this.poseStart, reduce);
    if (s.bOn && s.tab === 'dech' && this.guide.session) {
      const t = this.guide.elapsed();
      this.updateBreath(t);
      if (this.guide.session) this.breathFrame(reduce, t);
    }
    if ((s.bOn && s.tab === 'dech') || (moving && s.pRun)) this.queueFrame();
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
  waveY(id, t) { return 44 - 36 * phaseAt(id, t).level; }
  wavePath(id) {
    this.waves ||= {};
    if (!this.waves[id]) {
      const T = 3 * rhythms[id].cycle;
      this.waves[id] = Array.from({length: 151}, (_, i) =>
        (i ? 'L' : 'M') + (2 * i) + ' ' + this.waveY(id, T * i / 150).toFixed(1)).join('');
    }
    return this.waves[id];
  }
  breathFrame(reduce, t) {
    const c = document.getElementById('dp-bc'), ring = document.getElementById('dp-br'); if (!c) return;
    const id = this.state.bPat, C = rhythms[id].cycle;
    const { level: sc, f } = phaseAt(id, t);
    c.style.transform = 'scale(' + (reduce ? 1 : .79 + .21 * sc).toFixed(4) + ')';
    c.style.opacity = (.6 + .4 * sc).toFixed(3);
    const bead = document.getElementById('dp-bead');
    if (bead) bead.style.transform = 'rotate(' + (f * 360).toFixed(2) + 'deg)';
    if (ring) ring.setAttribute('stroke-dasharray', (766.5 * f).toFixed(1) + ' 767');
    const wc = document.getElementById('dp-wc'), wd = document.getElementById('dp-wd');
    t = Math.max(0, t);
    if (wc && wd) { const x = 300 * ((t % (3 * C)) / (3 * C)); wc.setAttribute('width', x.toFixed(1)); wd.setAttribute('cx', x.toFixed(1)); wd.setAttribute('cy', this.waveY(id, t).toFixed(1)); }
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
      if (this.am.id==='trenink') return this.am.leave();
      if (this.state.pOn && !this.state.pDone && !this.saved) this.saveSession(false);
      this.pEnd = null; this.pRem = null; this.elSince = null;
      this.setState(Object.assign({ pOn: false, pRun: false, closing: false }, this.closeAfter || {}));
    };
    if (this.am.id==='trenink') this.setRun(false);
    this.setState({ closing: true });
    if (!el || this.reduced()) { finish(); return; }
    const H = el.offsetHeight || 800;
    this.spring(el, H, Math.max(v || 0, 0), 0.34, 1, () => { if (this.state.closing) finish(); });
  }
  audio() {
    try {
      if (!this.ac || this.ac.state === 'closed') { const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; this.ac = new A(); }
      if (this.ac.state !== 'running') this.ac.resume().catch(() => {});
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
    if (k === 'check') { if (S) { this.tone(880, 0.08, 0.12); this.tone(1320, 0.14, 0.1, 0.07); } this.buzz(15); }
    else if (k === 'uncheck') { this.buzz(8); }
    else if (k === 'count') { if (S) this.tone(660, 0.12, 0.14); this.buzz(20); }
    else if (k === 'go') { if (S) this.tone(880, 0.22, 0.2); this.buzz([30, 40, 30]); }
    else if (k === 'rest') { if (S) this.tone(523, 0.3, 0.16); this.buzz(40); }
    else if (k === 'log') { if (S) { this.tone(660, 0.09, 0.15); this.tone(990, 0.18, 0.15, 0.08); } this.buzz(25); }
    else if (k === 'done') { if (S) [660, 880, 1175, 1568].forEach((f, i) => this.tone(f, 0.32, 0.15, i * 0.12)); this.buzz([40, 60, 40, 60, 80]); }
  }
  saveCfg(o) { this.setState('snd' in o ? { ...o, bSound: o.snd } : o); try { this.store.setItem('dp-settings', JSON.stringify({ name: this.state.name, motto: this.state.motto, snd: this.state.snd, hap: this.state.hap, level: this.state.level, snooze: this.state.snooze, guided: this.am.flow, ...o })); } catch (e) {} }
  setDone(id, v, quiet = false) {
    // Vždy zapisuj do dnešního dne – i když appka zůstala otevřená přes půlnoc.
    const k = this.key(new Date()), done = Object.assign({}, k === this.state.day ? this.state.done : {}, this.loadDone(k)); done[id] = v;
    try { this.store.setItem(k, JSON.stringify(done)); } catch (e) {}
    const H = this.habitsFor(new Date()), was = H.every(([h]) => (k === this.state.day ? this.state.done : {})[h]), all = H.every(([h]) => done[h]);
    this.setState({ day: k, done: done, lastChk: v ? id : null });
    if (all && !was && v) { this.celebrate(quiet); return true; }
    return false;
  }
  // Historie tréninků: dp-log = pole { date, t, lvl, sec, done, sets: { 'Dřepy-1': 12, … } }.
  // Načtení historie s očištěním: vadné záznamy (např. z ruční úpravy nebo staré zálohy) se přeskočí, aby appka nespadla.
  loadLog() {
    let a = []; try { a = JSON.parse(this.store.getItem('dp-log') || '[]'); } catch (e) {}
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
    try { this.store.setItem('dp-log', JSON.stringify(a.slice(-500))); } catch (e) {}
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
  async shareFile(file) {
    try {
      if (navigator.canShare?.({files:[file]})) {
        await navigator.share({files:[file]});
        return;
      }
    } catch (e) { if (e.name==='AbortError') return; }
    const a=document.createElement('a');
    a.href=URL.createObjectURL(file); a.download=file.name;
    document.body.appendChild(a); a.click();
    setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); },5000);
  }
  async exportData() {
    try {
      await this.store.flush();
      await this.shareFile(new File([this.store.backup()], 'olyl-'+this.iso(new Date())+'.json', {type:'application/json'}));
    } catch { this.flash('Zálohu se nepodařilo vytvořit.'); }
  }
  exportCalendar() {
    if (!window.confirm('Kalendář dostane názvy návyků a časy v čitelné podobě. Pokračovat?')) return;
    this.shareFile(new File([calendarFile(this.profile)],'olyl.ics',{type:'text/calendar'}));
  }
  // Oslava splněného dne: kroužek se dovře, jemná vlna, zvuk a vibrace ve stejný okamžik.
  celebrate(quiet) {
    clearTimeout(this.celeT);
    this.setState({ cele: true });
    if (!quiet) this.fx('done');
    this.celeT = setTimeout(() => this.setState({ cele: false }), 1800);
  }
  startPlayerFn(resume=null) {
    if (this.state.bOn) this.pauseBreath();
    this.elAcc=resume?.ms||0; this.elSince=Date.now(); this.saved=false;
    this.setState({pOn:true,pRun:true,pDone:false,pEl:Math.floor(this.elAcc/1000),log:resume?.log||{}});
    this.enterStep(resume?.i||0);
    if (resume) {
      const o={reps:resume.reps};
      if (this.pEnd!==null) {
        this.pEnd=this.elSince+resume.left;
        o.pLeft=Math.ceil(resume.left/1000);
        o.pDur=Math.max(o.pLeft,this.plan(this.state.level)[resume.i].d);
      }
      this.setState(o);
    }
  }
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
      const celebrated = this.setDone('trenink', true); this.saveSession(true); if (!celebrated) this.fx('done');
      if (this.am.id==='trenink') this.am.advance(this.am.flow.step,true);
      return;
    }
    const x = st[i];
    if (!quiet) this.fx(x.kind === 'rest' ? 'rest' : 'go');
    this.pEnd = null; this.pRem = null;
    if (x.d) { if (this.elSince != null) this.pEnd = Date.now() + x.d * 1000; else this.pRem = x.d * 1000; }
    this.poseStart = this.pElapsed();
    this.setState({ pIdx: i, pLeft: x.d || 0, pDur: x.d || 1, reps: x.target || 0 });
  }
  breathDuration() {
    const r = rhythms[this.state.bPat];
    return this.state.bPreview ? r.preview : r.full;
  }
  pauseBreath() {
    if (!this.guide.session) return;
    this.bElapsed = this.guide.elapsed();
    if (this.bElapsed >= this.breathDuration()) return this.updateBreath(this.bElapsed);
    this.guide.stop();
    const p = phaseAt(this.state.bPat, this.bElapsed);
    this.setState({ bOn: false, bPaused: true, bDim: false, bPh: p.index, bPhLeft: p.left,
      bLeft: this.breathDuration() - Math.floor(Math.max(0, this.bElapsed)) });
  }
  resetBreath(pattern = this.state.bPat, preview = this.state.bPreview) {
    this.guide.stop();
    this.bElapsed = 0;
    this.setState({ bOn: false, bPaused: false, bFinished: false, bPat: pattern, bPreview: preview, bDim: false,
      bPh: 0, bPhLeft: 0, bLeft: preview ? rhythms[pattern].preview : rhythms[pattern].full });
  }
  toggleBreath() {
    const s = this.state;
    if (s.bOn) return this.pauseBreath();
    const from = s.bPaused ? this.bElapsed : -PREP;
    if (!s.bPaused) {
      this.autoDim = s.bPat === 'calm' && !s.bPreview && (s.min >= 21 * 60 || s.min < 5 * 60);
    }
    this.guide.play(s.bPat, this.breathDuration(), from, s.bSound ? this.audio() : null, () => this.pauseBreath());
    const phase = phaseAt(s.bPat, from);
    this.setState({ bOn: true, bPaused: false, bFinished: false, bDim: false,
      bPh: phase.index, bPhLeft: phase.left, bLeft: this.breathDuration() - Math.floor(Math.max(from, 0)) });
  }
  openMixer() {
    // Aktivní úprava mixu nemá spustit večerní ztmavení.
    this.autoDim = false;
    document.getElementById('dp-mixer').showModal();
  }
  stopMixPreview() {
    if (!this.previewTimer) return;
    clearTimeout(this.previewTimer); this.previewTimer = null;
    this.guide.stop();
    this.setState({ bListen: false });
  }
  listenMix() {
    const s = this.state;
    if (this.previewTimer) return this.stopMixPreview();
    if (s.bOn || !s.bSound) return this.toggleBreathSound();
    // Poslech v panelu nikdy nemění čas pozastaveného dechu ani stav návyků.
    const duration = rhythms[s.bPat].preview;
    this.guide.play(s.bPat, duration, 0, this.audio(), () => this.stopMixPreview());
    this.previewTimer = setTimeout(() => this.stopMixPreview(), duration * 1000);
    this.setState({ bListen: true });
  }
  toggleBreathSound() {
    const s = this.state;
    // Dočasná změna jen pro dech. Zvuky návyků a tréninku zůstanou beze změny.
    if (s.bOn) this.guide.play(s.bPat, this.breathDuration(), this.guide.elapsed(),
      s.bSound ? null : this.audio(), () => this.pauseBreath());
    this.setState({ bSound: !s.bSound, bDim: false });
  }
  updateBreath(t) {
    const s = this.state, total = this.breathDuration();
    if (t >= total) {
      this.guide.stop();
      this.setState({ bOn: false, bPaused: false, bFinished: true, bLeft: 0 });
      if (!s.bPreview) {
        this.setDone(s.bPat === 'calm' ? 'dech2' : 'dech1', true, true);
        if (s.bPat !== 'calm') this.buzz([20, 70, 20]);
        if (this.am.id==='dech1') this.am.advance(this.am.flow.step,true);
      }
      return;
    }
    const p = phaseAt(s.bPat, t), left = total - Math.floor(Math.max(0, t));
    if (p.index !== s.bPh && p.kind !== 'prep') {
      this.guide.cue(p.kind);
      this.buzz(p.kind === 'hold' ? [8, 70, 8] : 10);
    }
    if (this.autoDim && t >= rhythms[s.bPat].preview && this.guide.session?.clock && s.bSound && this.guide.mix.guide > 0) {
      this.autoDim = false;
      this.setState({ bDim: true });
    }
    if (p.index !== s.bPh || p.left !== s.bPhLeft || left !== s.bLeft)
      this.setState({ bPh: p.index, bPhLeft: p.left, bLeft: left });
  }
  // Běží 4× za sekundu; stav se mění jen při změně zobrazené sekundy nebo fáze.
  tick() {
    if (this.state.day!==this.key(new Date())) return this.syncDay();
    this.am.checkpoint();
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
    // Záloha pro případ, že prohlížeč omezí obnovovací frekvenci snímků.
    if (s.bOn && this.guide.session) this.updateBreath(this.guide.elapsed());
  }
  // ---- Přehled: podíl splněných návyků, série, měsíc, tréninky ----
  dayFrac(d) {
    const k = this.key(d), o = k === this.state.day ? this.state.done : this.loadDone(k), H = this.habitsFor(d);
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
    try { for (let i = 0; i < this.store.length; i++) { const k = this.store.key(i), m = k && /^dp-done-(\d+)-(\d+)-(\d+)$/.exec(k); if (m) { const x = new Date(+m[1], +m[2] - 1, +m[3], 12); if (this.dayFrac(x) >= GOAL) good.push(x.getTime()); } } } catch (e) {}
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
    const W = '#F2F2F2', M = '#b7bcc7', F = '#a6adbb';
    // habits – rozvrh podle dne (pracovní den / víkend), zmeškané = 30 min po čase a neodškrtnuté
    const now = new Date(), nowM = s.min, am=this.am.model, H=am.schedule;
    const habits = H.map(([id, t, n]) => { const d = !!s.done[id], late = !d && toMin(t) + 30 < nowM; return { id, t: t, n: n, pressed: d ? 'true' : 'false',
      col: d ? F : W, deco: d ? 'line-through' : 'none', on: d, off: !d, anim: d && s.lastChk === id, tcol: late ? W : M, tw: late ? '700' : '400', late: late,
      label: n + ', ' + t + (d ? ', splněno' : late ? ', zmeškáno' : ''),
      toggle: () => { if (!this.setDone(id, !d)) this.fx(d ? 'uncheck' : 'check'); } }; });
    const doneN = H.filter(([id]) => s.done[id]).length, lateN = habits.filter((h) => h.late).length;
    const plural = (n, a, b, c) => n === 1 ? a : n >= 2 && n <= 4 ? b : c;
    const nx = H.find(([id, t]) => !s.done[id] && toMin(t) + 30 >= nowM), firstLate = H.find(([id, t]) => !s.done[id] && toMin(t) + 30 < nowM);
    const pick = nx || firstLate;
    let nowLabel = 'DNES';
    if (pick) {
      const diff = toMin(pick[1]) - nowM;
      nowLabel = !nx ? 'ZMEŠKANÉ' : diff > 0 ? 'ZA ' + (diff >= 60 ? Math.floor(diff / 60) + ' H' + (diff % 60 ? ' ' + (diff % 60) + ' MIN' : '') : diff + ' MIN') : 'TEĎ';
    }
    // Časová osa dne: návyky podle času, mezery ≥ 3 h jako přerušovaná čára, bílá čára „teď“ a zvýrazněný další návyk.
    const hm = (x) => { const h = Math.floor(x / 60), m = x % 60; return h ? h + ' h' + (m ? ' ' + m + ' min' : '') : m + ' min'; };
    const nowTxt = String(Math.floor(nowM / 60)) + ':' + String(nowM % 60).padStart(2, '0');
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
        doAct: act === 'start' ? () => this.startPlayerFn() : act === 'breath' ? () => { const pat = id === 'dech2' ? 'calm' : 'koh'; if (pat !== s.bPat || s.bFinished || s.bPreview) this.resetBreath(pat, false); this.setState({ tab: 'dech' }); } : () => { if (!this.setDone(id, true)) this.fx('check'); } }));
    });
    if (!nowPut) tl.push({ kind: 'now', key: 'now' });
    const bars = H.map(([id], i) => ({ c: s.done[id] ? 'd' : habits[i].late ? 'm' : '', delay: i * 45 + 'ms' }));
    // week strip – kroužek kolem dne = podíl splněných návyků
    const dn = ['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne'], wC = 2 * Math.PI * 18.5;
    const mon = new Date(now); mon.setDate(now.getDate() - ((now.getDay() + 6) % 7));
    const week = dn.map((n, i) => { const d = new Date(mon); d.setDate(mon.getDate() + i); d.setHours(12, 0, 0, 0); const today = d.toDateString() === now.toDateString();
      const future = !today && d > now, fr = future ? 0 : (today ? doneN / H.length : this.dayFrac(d));
      return { n: n, fr, today, future, d: d.getDate(), bg: today ? W : 'transparent', fg: today ? '#101114' : (future ? F : W), lc: today ? W : M,
        track: future ? 'transparent' : '#263142', arcOp: fr > 0 ? 1 : 0, dash: (wC * fr).toFixed(1) + ' ' + wC.toFixed(1),
        label: dn[i] + ' ' + d.getDate() + '.' + (future ? '' : ', splněno ' + Math.round(fr * 100) + ' %') }; });
    const st = this.stats();
    // měsíční přehled
    const mDate = new Date(now.getFullYear(), now.getMonth() + s.monthOff, 1, 12);
    const mDays = new Date(mDate.getFullYear(), mDate.getMonth() + 1, 0).getDate(), lead = (mDate.getDay() + 6) % 7, cells = [];
    for (let i = 0; i < lead; i++) cells.push({ empty: true });
    for (let dd = 1; dd <= mDays; dd++) {
      const d = new Date(mDate.getFullYear(), mDate.getMonth(), dd, 12), iso = this.iso(d), today = d.toDateString() === now.toDateString(), future = !today && d > now;
      const fr = future ? 0 : this.dayFrac(d), tr = !future && (st.trainDays[iso] || !!(today ? s.done : this.loadDone(this.key(d))).trenink);
      cells.push({ d: dd, fr: future ? null : fr, today, tr, sel: s.selDay === iso,
        label: dd + '. ' + (future ? '' : Math.round(fr * 100) + ' %' + (tr ? ', trénink' : '')),
        pick: () => { if (future) return; this.setState({ selDay: s.selDay === iso ? null : iso }); },
        info: ['Neděle', 'Pondělí', 'Úterý', 'Středa', 'Čtvrtek', 'Pátek', 'Sobota'][d.getDay()] + ' ' + dd + '. · ' + Math.round(fr * this.habitsFor(d).length) + '/' + this.habitsFor(d).length + ' návyků' + (tr ? ' · trénink' : '') });
    }
    const selCell = cells.find((c) => c.sel);
    const trMonth = cells.filter(c => c.tr).length;
    // Podíl splněných návyků v zobrazeném měsíci (jen dny do dneška).
    const pastCells = cells.filter((c) => !c.empty && c.fr != null);
    const monthPct = pastCells.length ? Math.round(100 * pastCells.reduce((a, c) => a + c.fr, 0) / pastCells.length) : 0;
    // graf tréninků – posledních 10 dokončených, opakování za trénink
    const recent = st.done.slice(-10), Lc = L;
    const series = [['Dřepy', 'Dřepy-', Lc.r * Lc.sq], ['Kliky', 'Kliky-', Lc.r * Lc.pu]].map(([name, pre, goal]) => {
      const vals = recent.map((x) => Object.keys(x.sets).filter((k) => k.indexOf(pre) === 0).reduce((a, k) => a + (x.sets[k] || 0), 0));
      const sel = s.selBar != null && s.selBar < vals.length ? s.selBar : vals.length - 1;
      return { name, goal,
        bars: vals.map((value, i) => ({ value, active: i === sel, pick: () => this.setState({ selBar: i }) })),
        selVal: vals.length ? vals[sel] : 0, selDate: recent.length ? (() => { const p = recent[sel].date.split('-'); return +p[2] + '. ' + +p[1] + '.'; })() : '' };
    });

    const days = ['Neděle', 'Pondělí', 'Úterý', 'Středa', 'Čtvrtek', 'Pátek', 'Sobota'];
    const months = ['ledna', 'února', 'března', 'dubna', 'května', 'června', 'července', 'srpna', 'září', 'října', 'listopadu', 'prosince'];
    const go = (tab) => () => {
      if (s.lastChk) this.setState({ lastChk: null });
      if (tab === s.tab) { this.scrollContentTop(true); return; }
      if (s.bOn && tab !== 'dech') this.pauseBreath();
      if (tab === 'dech' && !s.bPaused && !s.bOn) this.resetBreath(suggestedPattern(this.nowMin()), false);
      this.setState({ tab });
    };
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
    const setRows = [];
    if (cur.kind === 'reps') {
      for (let r = 1; r <= L.r; r++) {
        const k = cur.n + '-' + r, v = s.log[k], isCur = r === cur.round;
        setRows.push({ n: r, v: v != null ? v : (isCur ? s.reps : '–') });
      }
    }
    const pattern = rhythms[s.bPat], phases = pattern.ph;
    const curPh = s.bPh < 0 ? ['Připrav se'] : phases[s.bPh % phases.length];
    const nextPh = phases[(s.bPh + 1) % phases.length];
    const lastPhase = s.bPh >= 0 && s.bLeft <= s.bPhLeft;
    // Stejných pět návyků i o víkendu, kdy se liší pořadí snídaně a klidu.
    const morningIds = ['voda', 'trenink', 'dech1', 'napoj', 'klid'];
    const morningN = morningIds.filter(id => s.done[id]).length;
    const next = tl.find(h => h.kind === 'next');
    const upcoming = next ? habits.slice(habits.findIndex(h => h.id === next.key) + 1).filter(h => !h.on).slice(0, 3) : [];
    const morningView = nowM < 12*60;
    const timeOfDay = nowM < 5*60 || nowM >= 18*60 ? 'night' : morningView ? 'morning' : 'noon';
    const greeting = nowM < 5*60 ? 'Dobrou noc' : nowM < 10*60 ? 'Dobré ráno' : nowM < 12*60 ? 'Dobré dopoledne' : nowM < 18*60 ? 'Dobré odpoledne' : 'Dobrý večer';
    const schedule=profileTimeline(this.profile,s.planMode);
    const when = nowLabel[0] + nowLabel.slice(1).toLowerCase();
    return {
      am, showPlayer: s.pOn, tab: s.tab, name: s.name, motto: s.motto, greeting, timeOfDay, morningN, morningView,
      when, next, upcoming, lateN,
      running: s.pRun,
      segments: steps.map((step,i) => i <= s.pIdx || s.pDone),
      bPaused: s.bPaused, bFinished: s.bFinished, bPat: s.bPat, bReset: () => this.resetBreath(),
      dragDown: (e) => this.dragDown(e), dragMove: (e) => this.dragMove(e), dragUp: (e) => this.dragUp(e),
      pFig: cur.fig || 'rest', pFigLabel: 'Ukázka provedení: ' + cur.n, isRest: cur.kind === 'rest', isHold: cur.kind === 'time',
      holdPct: (100 * (1 - f)).toFixed(1),
      isDnes: s.tab === 'dnes', isTrenink: s.tab === 'trenink', isDech: s.tab === 'dech', isPrehled: s.tab === 'prehled', isPlan: s.tab === 'plan',
      goDnes: go('dnes'), goTrenink: go('trenink'), goDech: go('dech'), goPlan: go('plan'), goPrehled: go('prehled'),
      dateLabel: days[now.getDay()] + ' ' + now.getDate() + '. ' + months[now.getMonth()], week: week,
      tl: tl, nowTxt: nowTxt, bars: bars, nextLabel: nowLabel, cele: s.cele, habits: habits, doneN: doneN, totalN: H.length,
      monthPct, goal: GOAL, goalDays: pastCells.filter(c => c.fr >= GOAL).length, goalN: Math.ceil(GOAL * H.length),
      streak: st.cur, streakTxt: plural(st.cur, 'den', 'dny', 'dní'), best: st.best, bestTxt: plural(st.best, 'den', 'dny', 'dní'), trMonth: trMonth,
      monthTitle: ['Leden', 'Únor', 'Březen', 'Duben', 'Květen', 'Červen', 'Červenec', 'Srpen', 'Září', 'Říjen', 'Listopad', 'Prosinec'][mDate.getMonth()] + ' ' + mDate.getFullYear(),
      cells: cells, selInfo: selCell ? selCell.info : 'Klepni na den pro detail.', canNext: s.monthOff < 0,
      monthPrev: T(() => this.setState({ monthOff: s.monthOff - 1, selDay: null })), monthNext: () => { if (s.monthOff < 0) { this.setState({ monthOff: s.monthOff + 1, selDay: null }); } },
      series: series, hasRuns: recent.length > 0,
      runsTxt: !recent.length ? 'Zatím žádný dokončený trénink' : 'Opakování · ' + (recent.length === 1 ? 'poslední trénink' : recent.length <= 4 ? 'poslední ' + recent.length + ' tréninky' : 'posledních ' + recent.length + ' tréninků') + ' · čistá rána ' + (st.last2.length ? st.last2.map((x) => this.isClean(x) ? '✓' : '–').join(' ') : '–'),
      cleanN, lvlInfo: lvlInfo, lastTxt: lastTxt, isMax: lvl >= 3, roundsN: L.r, perRound: [['squat', 'Dřepy', L.slow ? '3 s dolů, paty na zemi' : 'Boky dozadu, paty na zemi', String(L.sq)], ['pushup', 'Kliky', L.slow ? 'Na madlech, lokty 45°' : 'Tělo jako prkno, lokty 45°', String(L.pu)], ['plank', 'Plank', 'Pánev podsadit, dýchat', L.pl + ' s']],
      lvlReady: st.ready, nextLvl: LN[Math.min(3, lvl + 1)],
      lvlUp: T(() => { this.saveCfg({ level: Math.min(3, lvl + 1) }); }), lvlLater: T(() => { this.saveCfg({ snooze: st.last2.length ? st.last2[1].t : 0 }); }),
      planModes: [['prace', 'Pracovní den'], ['vikend', 'Víkend']].map(([k, n]) => ({ n: n, pressed: s.planMode === k ? 'true' : 'false', fg: s.planMode === k ? '#101114' : '#C9CBD0', pick: T(() => this.setState({ planMode: k })) })),
      wMin: Math.round(estSec / 60), restClock: fmt(L.rest),
      levels: [1, 2, 3].map((k) => ({ n: LN[k], sub: this.cfg(k).r + ' × ' + this.cfg(k).sq + ' / ' + this.cfg(k).pu, pressed: k === lvl ? 'true' : 'false', fg: k === lvl ? '#101114' : '#C9CBD0', pick: T(() => this.saveCfg({ level: k })) })),
      startPlayer: () => this.startPlayerFn(),
      stopPlayer: () => { if (this.justDragged) return; this.closeSheet(0); },
      togglePlayer: () => { if (this.justDragged) return; this.setRun(!s.pRun); },
      pauseLabel: s.pRun ? 'Pozastavit' : 'Pokračovat',
      elapsed: fmt2(s.pEl),
      pDone: s.pDone, isReps: !s.pDone && cur.kind === 'reps', isTimed: !s.pDone && cur.kind !== 'reps',
      pLabel: s.pDone ? 'Hotovo' : cur.kind === 'rest' ? 'Pauza mezi koly' : cur.lab || '', pName: cur.n, pCue: cur.cue,
      reps: s.reps, roundNow: cur.round || 1, roundsAll: L.r, target: cur.target,
      repMinus: T(() => this.setState({ reps: Math.max(0, s.reps - 1) })), repPlus: T(() => this.setState({ reps: s.reps + 1 })),
      setRows: setRows,
      logSet: () => { this.fx('log'); const log = Object.assign({}, s.log); log[cur.n + '-' + cur.round] = s.reps; this.setState({ log: log }); this.enterStep(s.pIdx + 1, true); },
      pClock: fmt(s.pLeft), pDurClock: fmt(s.pDur), arcDash: (C * f).toFixed(1) + ' ' + C.toFixed(1),
      tickShort: this.tickS, tickLong: this.tickL,
      minus15: T(() => this.adjust(-15)), plus15: T(() => this.adjust(15)),
      nextName: nxt ? nxt.n : 'Konec tréninku', nextSub: nxt ? (nxt.kind === 'reps' ? nxt.target + ' opakování' : nxt.d + ' s') : 'Pak 5 minut dechu',
      skipLabel: cur.kind === 'rest' ? 'Přeskočit pauzu' : 'Hotovo, další',
      nextStep: () => this.enterStep(s.pIdx + 1),
      toBreath: T(() => { if (s.bPat !== 'koh' || s.bFinished || s.bPreview) this.resetBreath('koh', false); this.closeSheet(0, { pDone: false, tab: 'dech', bPat: 'koh' }); }),
      bTitle: pattern.t, waveY: this.waveY(s.bPat, pattern.cycle * 1.55), wavePath: this.wavePath(s.bPat),
      bRate: (Math.round(600 / pattern.cycle) / 10).toString().replace('.', ',') + ' dechů / min',
      pats: Object.keys(rhythms).map(k => ({ n: rhythms[k].n, pressed: k === s.bPat ? 'true' : 'false',
        pick: () => { if (k !== s.bPat) this.resetBreath(k); } })),
      bOn: s.bOn, bPhLeft: s.bPhLeft, bPhase: curPh[0], bClock: fmt(s.bLeft),
      bCurrent: curPh[0] + (curPh[1] ? ' ' + curPh[1] + ' s' : ''),
      bNext: lastPhase ? 'Hotovo' : nextPh[0] + ' ' + nextPh[1] + ' s',
      bTip: s.bPat === 'box' ? 'Dvě klepnutí značí zadržení' : 'Tóny stoupají při nádechu a klesají při výdechu',
      mix: this.guide.mix, setLevel: (key, value) => this.guide.setVolume(key, value),
      openMix: () => this.openMixer(), closeMix: () => this.stopMixPreview(),
      bListen: s.bListen, listenMix: () => this.listenMix(),
      bSound: s.bSound, bToggleSound: () => this.toggleBreathSound(),
      bPreview: s.bPreview, bSampleTime: pattern.preview, bTogglePreview: () => this.resetBreath(s.bPat, !s.bPreview),
      bDim: s.bDim, bToggleDim: () => { this.autoDim = false; this.setState({ bDim: !s.bDim }); },
      toggleBreath: () => this.toggleBreath(),
      setName: (e) => this.saveCfg({ name: e.currentTarget.value.trim().slice(0,18) }),
      settings: [
        ['snd', 'volume-2', 'Zvuky', 'Odškrtnutí, odpočet 3–2–1 a vedení dechu'],
        ['hap', 'watch', 'Vibrace', 'Odškrtnutí, pokyny tréninku a dechu'],
        ['motto', 'sunrise', 'Motto místo pozdravu', 'One Life Your Life']
      ].map(([k, icon, n, t]) => ({ icon, n, s: t,
        pressed: s[k] ? 'true' : 'false',
        toggle: () => { const o = {}; o[k] = !s[k]; this.saveCfg(o); if (k === 'hap' && !s[k]) this.buzz(20, true); else if (k === 'snd' && !s[k]) { this.state.snd = true; this.fx('check'); } } })),
      exportData: T(() => this.exportData()), exportCalendar: () => this.exportCalendar(),
      privacy: this.props.privacy, importData: (e) => this.props.privacy.importFile(e),
      pickImport: T(() => { const i = document.getElementById('dp-import'); if (i) i.click(); }),
      dataInfo: (() => { let d = 0; try { for (let i = 0; i < this.store.length; i++) { const k = this.store.key(i); if (k && k.indexOf('dp-done-') === 0) d++; } } catch (e) {}
        const t = this.loadLog().filter((x) => x.done).length; return d + ' ' + (d === 1 ? 'den' : d >= 2 && d <= 4 ? 'dny' : 'dní') + ' · ' + t + ' ' + (t === 1 ? 'trénink' : t >= 2 && t <= 4 ? 'tréninky' : 'tréninků'); })(),
      dataMsg: s.dataMsg,
      morning: schedule.morning, evening: schedule.evening, supps: schedule.supps, summary: this.profile.summary, food: this.profile.food || []
    };
  }
  render() {
    const v = this.renderVals();
    return html`<div class=${"app tab-" + v.tab + " mood-" + v.bPat + (v.am.active?' guiding':'')} data-time=${v.timeOfDay}>
<label id="dp-hap" aria-hidden="true" style="position: fixed; left: 50%; top: 50%; width: 1px; height: 1px; overflow: hidden; opacity: 0; pointer-events: none; z-index: -1"><input type="checkbox" switch="" tabindex="-1" /></label>
      ${v.showPlayer && player(v)}
      <main inert=${v.showPlayer || v.bDim || undefined} aria-hidden=${v.showPlayer || v.bDim ? 'true' : null} class=${v.showPlayer ? 'behind' : ''}>
        <div id="dp-content" onScroll=${e => {
          const content = e.currentTarget;
          content.classList.toggle('scrolled', content.scrollTop > 12);
        }}>${screen(v, timeline)}</div>
        ${!v.am.active && tabs(v)}
      </main>
      <button class="breath-shade" aria-label="Rozjasnit obrazovku" aria-hidden=${!v.bDim}
        tabindex=${v.bDim ? 0 : -1} disabled=${!v.bDim} onClick=${v.bToggleDim}
        onKeyDown=${e => { if (e.key === 'Escape' && v.bDim) v.bToggleDim(); }}></button>
    </div>`;
  }
}

function timeline(v) {
  return html`<div class="timeline">
<div class="tl">
${(v.tl || []).map((h) => h.kind === 'past' ? html`
<button type="button" class="tl-row tl-past" onClick=${h.toggle} aria-expanded=${h.open ? 'true' : 'false'}>
<span></span><span class="nd nd-done"></span><span class="nm" style="color: #b7bcc7">${h.label}</span><span class="ck" style="font-size: 13px; color: #b7bcc7">${h.open ? 'Skrýt' : 'Zobrazit'}</span>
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
<span class="mono tm" style="color: ${h.late ? '#F2F2F2' : '#a6adbb'}; font-weight: ${h.late ? 700 : 400}">${h.t}</span>
<span class=${'nd' + (h.on ? ' nd-done' : h.late ? ' nd-late' : '')}></span>
<span class="nm" style="color: ${h.on ? '#a6adbb' : '#F2F2F2'}">${h.n}${h.hint ? html`<small>zmeškané · klepni a odškrtni</small>` : null}</span>
<span class="ck">${h.on ? html`<span class=${h.anim ? 'pop' : ''} style="width: 22px; height: 22px; border-radius: 50%; background: #F2F2F2; display: flex; align-items: center; justify-content: center"><svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path class=${h.anim ? 'draw' : ''} d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#101114" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"></path></svg></span>` : null}</span>
</button>
`)}
</div>
</div>`;
}
