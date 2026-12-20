// OLYL — údaje a ovládací prvky z App.renderVals().
import { html, Component } from './vendor/htm-preact.js';
import { defaultMix, layers, rhythms } from './breath.js?v=29';
import { drawAthlete } from './motion.js';
import { Speech } from './speech.js?v=30';
import { icon, morningCard, morningEnd, drink, guideHeader, guideNext } from './morning-ui.js';
const habitIcons = { voda:'glass-water', trenink:'dumbbell', dech1:'wind', napoj:'coffee',
  klid:'smartphone', snidane:'utensils', mag2:'pill', chuze:'footprints', zinek:'utensils', mg:'pill', dech2:'moon' };

export function tabs(v) {
  const links = [['dnes', 'Dnes', 'house', v.goDnes], ['trenink', 'Trénink', 'dumbbell', v.goTrenink],
    ['dech', 'Dech', 'wind', v.goDech], ['prehled', 'Přehled', 'chart-no-axes-column-increasing', v.goPrehled]];
  const idx = v.isPlan ? 3 : links.findIndex(x => x[0] === v.tab);
  return html`<div class="dock"><nav class="glass" aria-label="Navigace">
    ${links.map(([key, title, symbol, go], i) => html`<button class="tab" key=${key}
      aria-current=${idx === i ? 'page' : null} onClick=${go}>${icon(symbol, 25)}${title}</button>`)}
  </nav></div>`;
}
function segments(items, title) {
  const selected = items.findIndex(x => x.pressed === 'true');
  return html`<div class="segments" role="group" aria-label=${title}>
    <i style=${{transform:'translateX('+selected*100+'%)'}} aria-hidden="true"></i>
    ${items.map(i => html`<button class="seg" key=${i.n} aria-pressed=${i.pressed} onClick=${i.pick}>
      ${i.n}${i.sub && html`<small>${i.sub}</small>`}</button>`)}
  </div>`;
}
function week(v) {
  return html`<div class="week">
    <svg class="week-palette" width="0" height="0" aria-hidden="true">
      <defs><linearGradient id="week-grad" x1="0" x2="1" y1="0" y2="1"><stop stop-color="var(--shine)"/><stop offset="1" stop-color="var(--accent)"/></linearGradient></defs>
    </svg>
    ${v.week.map(w => html`<div key=${w.n} class=${w.today ? "current" : w.future ? "later" : ""}>
    <span>${w.n}</span><div class="week-ring" role="img" aria-label=${w.label}>
      <svg viewBox="0 0 42 42" aria-hidden="true">
        <circle cx="21" cy="21" r="18.5" stroke="var(--track)" fill="none" stroke-width="3.6"/>
        <circle cx="21" cy="21" r="18.5" class="arc" stroke="url(#week-grad)" fill="none" stroke-width="3.6"
          stroke-linecap="round" stroke-dasharray=${w.dash} opacity=${w.arcOp} transform="rotate(-90 21 21)"/>
      </svg>${w.d}
    </div>
  </div>`)}</div>`;
}

const habitNames = { dech1:'Ranní dech', dech2:'Večerní dech', trenink:'Ranní okruh' };
const actName = h => habitNames[h.id] || h.n;
function horizon(v){
 const n=v.am.show?v.am.plan.count:v.morningView?v.morningN:v.doneN,total=v.am.show||v.morningView?5:v.totalN;
 // Pozice slunce a délka vyplněné části kvadratické křivky.
 const ratio=n/total, loc=.05+ratio*.9, y=t=>87-300*t*(1-t);
 const len=x=>Math.asinh(x)+x*Math.sqrt(1+x*x);
 const length=(1-len(.9375*(1-2*loc))/len(.9375))*50;
 return html`<header class="horizon">
  <div class="landscape dawn"></div>
  <div class="salutation">
    <p>${v.dateLabel}</p>
    ${v.motto
      ? html`<h1 lang="en">One Life <br/>Your Life</h1>`
      : html`<h1 class=${v.greeting.length>11||v.name.length>9?'long':''}>${v.greeting}${v.name&&html`,<br/><span>${v.name}</span>`}</h1>`}
    <button class="streak-link glass" aria-label=${'Série '+v.streak+' '+v.streakTxt+', otevřít přehled'} onClick=${v.goPrehled}>${icon('flame',18)}${v.streak}</button>
    ${!v.am.show && html`<${Speech} mode=${v.morningView ? 'full' : 'short'} icon=${icon} start=${v.startPlayer} />`}
  </div>
  <div class="orbit" aria-hidden="true">
   <svg viewBox="0 0 320 96" preserveAspectRatio="none">
    <path d="M0 87 Q160 -63 320 87" pathLength="100" />
    <path class="arc" d="M0 87 Q160 -63 320 87" pathLength="100" stroke-dasharray=${length+' 102'} />
    ${Array.from({length:total+1},(_,i)=>{const a=.05+i/total*.9;return html`<circle cx=${320*a} cy=${y(a)} r="2.15" fill=${i<=n?'var(--shine)':'#ffffffae'}/>`})}
    <circle class="solar" cx=${320*loc} cy=${y(loc)} r="5.6"/>
   </svg>
  </div>
  ${!v.am.show && html`<div class="progress-label" aria-live="polite">${n===total?html`<span class="pop">${icon('check',18)}${v.morningView?'Ráno splněno':'Den splněn'}</span>`:html`<b>${n} z ${total}</b> ${v.morningView?'ranních návyků':'návyků' }`}</div>`}
 </header>`;
}
function focus(v) {
 const h=v.next;
 if(!h)return html`<button class="focus glass" onClick=${v.goPrehled}><span class="focus-copy"><small class="when">${icon('check',16)} Hotovo</small><strong>Všechny návyky</strong><span class="detail">Zobrazit přehled</span></span><i class="play">${icon('arrow-right',24)}</i></button>`;
 const tr=h.act==='start',br=h.act==='breath',action=tr?'Začít trénink':br?'Otevřít dech':'Označit jako splněné';
 const desc=tr?v.wMin+' min  ·  '+v.roundsN+' kola  ·  Vlastní váha':br?'5 min  ·  '+(h.key==='dech2'?'Zklidnění  ·  4–6':'Koherence  ·  5–5'):'Klepnutím potvrdíš splnění';
 return html`<button class="focus glass" aria-label=${action+', '+actName(h)+', '+h.t} onClick=${h.doAct}>
   <span class="focus-copy" aria-live="polite" key=${h.key}><small class="when"><i></i>${v.when}  ·  ${h.t}</small>
   <strong class=${actName(h).length>17?'long':''}>${actName(h)}</strong>
   <span class="detail">${desc}</span></span>
   <i class="play">${icon(h.act==='check'?'check':'play',26)}</i>
 </button>`;
}
function revealTimeline(e) {
  const panel = e.currentTarget;
  if (panel.open) panel.scrollIntoView?.({block:'start',
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
}
function today(v,timeline) {
 if(v.am.recap)return morningEnd(v,habitIcons);
 if(v.am.show)return html`<section class="today page fade am-today" key="guidedHome">
   ${horizon(v)}${morningCard(v)}
 </section>`;
 const list=v.upcoming;
 return html`<section class="today page fade" key="today">
 ${horizon(v)}${focus(v)}
 <section class="after">
  ${list.length>0&&html`<h2>Následuje</h2>`}
  ${list.map(h=>html`<button class="upcoming" key=${h.id} onClick=${h.toggle} aria-label=${'Označit jako splněné: '+actName(h)+', '+h.t}>
   <i class="medal">${icon(habitIcons[h.id],21)}</i>
   <span>${actName(h)}</span><time>${h.t}</time><i class="empty-check"></i>
  </button>`)}
 </section>
 ${v.am.plan.end<1440 && html`<button class="am-link am-reveal" onClick=${v.am.reveal}>${icon('sunrise',20)}
  ${v.am.ready?'Pokračovat ve vedeném ránu':'Vedené ráno'} ${icon('chevron-right',16)}</button>`}
 <details class="day" onToggle=${revealTimeline}>
   <summary><span>Celý den</span>${v.lateN>0&&html`<small class="missed">${v.lateN} po termínu</small>`}<span class="day-count">${v.doneN} z ${v.totalN}</span>${icon('chevron-down',17)}</summary>
   <div class=${v.cele?'bars bars-cele':'bars'}>${v.bars.map(b=>html`<i class=${b.c} style=${{animationDelay:b.delay}}></i>`)}</div>
   ${timeline(v)}
   <p class="footnote">Klepnutím na návyk změníš jeho stav. Tučný čas označuje zmeškaný návyk.</p>
   <button class="week-link" onClick=${v.goPrehled} aria-label="Tento týden, otevřít přehled">${week(v)}</button>
 </details>
 </section>`;
}

function drawStill(canvas) {
  if (canvas) drawAthlete(canvas, 0, true);
}
function exercise(id, title, cue, qty) {
  const preview = id !== 'rest'
    ? html`<canvas width="820" height="640" data-pose=${id} ref=${drawStill}></canvas>`
    : icon('timer',23);
  return html`<div class="exercise">
    <span class=${'thumbnail '+id} aria-hidden="true">${preview}</span>
    <div><strong>${title}</strong><small>${cue}</small></div><b>${qty}</b></div>`;
}
function workout(v) {
  return html`<section class="training page fade" key="training">
    <header class="training-cover">
  <div class="landscape sprint"><img class="coach" alt="Trenér v černém tričku s nápisem One Life Your Life" src="assets/coach.webp" /></div>
  <div class="eyebrow">${icon('dumbbell',19)} Trénink</div>
  <h1>Ranní<br/>okruh</h1>
  <div class="spec">${icon('clock-3',16)} ${v.wMin} min <i></i> ${v.roundsN} kola</div>
  <${Speech} mode="full" training icon=${icon} start=${v.startPlayer} />
</header>
    ${segments(v.levels, 'Úroveň')}
    ${v.lvlReady ? html`<div class="upgrade glass"><h2>Čas na další úroveň</h2>
      <p>Dvě čistá rána za sebou. Přejít na ${v.nextLvl}?</p>
      <div><button class="secondary" onClick=${v.lvlLater}>Později</button>
      <button class="primary" onClick=${v.lvlUp}>Přejít výš</button></div></div>` : null}
    <button class="primary" onClick=${v.startPlayer}>${icon('play')}Začít trénink</button>
    <h2>Rozcvička</h2>${exercise('arms','Kroužení a lehké dřepy','Paže, boky, záda a nohy','4 × 30 s')}
    <h2>Hlavní část <small>${v.roundsN} kola</small></h2>${v.perRound.map(x => exercise(...x))}
    ${exercise('rest','Odpočinek','Mezi koly',v.restClock)}
    <h2>Závěr</h2>${exercise('deep','Hluboký dřep','Paty dole, lokty tlačí kolena ven','45 s')}
    <p class="last-run">${icon("clock-3",14)}${v.lastTxt}</p>
    ${!v.lvlReady && html`<div class="level-note">
      <strong>${v.isMax ? 'Nejvyšší úroveň' : 'Čistá rána · '+v.cleanN+' ze 2'}</strong>
      <p>${v.lvlInfo} Čisté ráno znamená splnit cíl každé série dřepů a kliků.</p></div>`}
    <p class="footnote">Každou sérii konči dvě opakování před selháním. Při bolesti kloubů skonči.</p>
  </section>`;
}

const parts = {
  guide: ['audio-lines', 'Tóny dechu'], forest: ['trees', 'Šumění lesa'],
  birds: ['bird', 'Zpěv ptáků'], rain: ['cloud-rain', 'Jemný déšť']
};
// Posuvník překresluje pouze panel. Na časovač, vlnu ani kruh nesahá.
class SoundMixer extends Component {
  render({v}) {
    const keys = ['guide', ...layers[v.bPat]];
    const muted = !v.bSound, playing = v.bListen || (v.bOn && !muted);
    const action = muted ? 'Zapnout zvuk' : v.bListen ? 'Zastavit ukázku' : v.bOn ? 'Ztlumit vše' : 'Přehrát ukázku';
    const closing = e => { if (e.target === e.currentTarget) e.target.close(); };
    const reset = () => { for (const k of keys) v.setLevel(k, defaultMix[k]); this.setState({}); };
    return html`<dialog class="mixer" id="dp-mixer" aria-labelledby="mix-title"
      onClick=${closing} onClose=${v.closeMix}>
      <div class="mix-body">
        <header><h2 id="mix-title">Zvuk <span>· ${rhythms[v.bPat].n}</span></h2>
          <button class="mix-done" onClick=${e => e.currentTarget.closest('dialog').close()}>Hotovo</button>
        </header>
        <div class="mix-rows">
          ${keys.map(key => {
            const [symbol, title] = parts[key], value = v.mix[key];
            return html`<label class="mix-row" key=${key}>
              <span class="mix-title">${icon(symbol,20)}${title}<span aria-hidden="true">${value} %</span></span>
              <input type="range" min="0" max="100" step="1" value=${value} aria-label=${title}
                aria-valuetext=${value ? value+' %' : 'Vypnuto'} style=${'--fill:'+value+'%'}
                onInput=${e => { v.setLevel(key, Number(e.currentTarget.value)); this.setState({}); }} />
            </label>`;
          })}
        </div>
        <div class="mix-actions">
          <button class="round glass" aria-label="Obnovit výchozí hlasitost" onClick=${reset}>${icon('rotate-ccw',20)}</button>
          <button class=${playing ? 'secondary glass' : 'primary'} onClick=${v.listenMix}>
            ${icon(muted ? 'volume-2' : v.bListen ? 'pause' : v.bOn ? 'volume-x' : 'play',20)}${action}
          </button>
        </div>
      </div>
    </dialog>`;
  }
}

function breathing(v) {
  const guided=v.am.id==='dech1';
  const started = v.bOn || v.bPaused;
  const action = v.bOn ? 'Pozastavit' : v.bPaused ? 'Pokračovat' : v.bFinished ? 'Zopakovat' : v.bPreview ? 'Přehrát ukázku' : 'Spustit';
  const rhythm = {koh:'5 s nádech  ·  5 s výdech', calm:'4 s nádech  ·  6 s výdech', box:'4 s nádech · 4 s zadrž · 4 s výdech · 4 s zadrž'};
  return html`<section class=${'breathing page fade' + (guided?' am-scene am-breath':'') + (v.bPat === 'calm' && started ? ' evening' : '') + (v.bPaused ? ' paused' : '')} key="breathing">
    <div class="breath-head">
      ${guided ? guideHeader(v.am,1-v.bLeft/300) : html`<div class="breath-tools">
        <h1>Dech</h1>
        <button class="round glass speaker" aria-label="Zvuk dechu" aria-pressed=${String(v.bSound)}
          onClick=${v.bToggleSound}>${icon('volume-2',21)}${icon('volume-x',21)}</button>
        <button class="round glass mixer-open" aria-label="Hlasitost zvuků" aria-haspopup="dialog"
          aria-controls="dp-mixer" onClick=${v.openMix}>${icon('sliders-horizontal',20)}</button>
        ${v.bOn && html`<button class="round glass" aria-label="Ztlumit obrazovku" onClick=${v.bToggleDim}>${icon('moon',20)}</button>`}
        ${!started && html`<button class="round glass sample" aria-label="Informace a krátká ukázka" aria-haspopup="dialog"
          aria-controls="breath-info" onClick=${e=>e.currentTarget.ownerDocument.getElementById('breath-info').showModal()}>
          ${v.bPreview ? v.bSampleTime+' s' : html`<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/>
            <path d="M12 16v-5m0-3.5v-.1"/></svg>`}
        </button>`}
      </div>`}
      <${SoundMixer} v=${v} />
      <dialog class="mixer breath-info" id="breath-info" aria-labelledby="breath-info-title"
        onClick=${e=>{ if(e.target===e.currentTarget) e.target.close(); }}>
        <div class="mix-body">
          <header><h2 id="breath-info-title">${v.bTitle}</h2>
            <button class="mix-done" onClick=${e=>e.currentTarget.closest('dialog').close()}>Hotovo</button>
          </header>
          <p>${rhythm[v.bPat]}</p>
          <p>S nádechem se kruh zvětšuje, s výdechem se zmenšuje. ${v.bTip}.</p>
          <p>Ukázka trvá dva cykly a nezapočítá se do návyků.</p>
          <button class="primary" onClick=${e=>{ e.currentTarget.closest('dialog').close(); v.bTogglePreview(); }}>
            ${v.bPreview ? 'Zpět na celé cvičení' : 'Zvolit ukázku · ' + v.bSampleTime + ' s'}
          </button>
        </div>
      </dialog>
      ${!guided && segments(v.pats,'Rytmus dechu')}
    </div>
    <div class="breath-scene">
      <div class="breath-sky"></div><div class="breath-stars" aria-hidden="true"></div>
      <div class="dial">
        <div class="halo" id="dp-bc" key=${started ? 'active' : 'idle'} aria-hidden="true">
          <svg viewBox="0 0 270 270">
            <defs>
            <linearGradient id="light" x1="0" y1=".1" x2="1" y2=".82">
             <stop stop-color="var(--shine)"/><stop offset=".33" stop-color="var(--pool)"/><stop offset=".63" stop-color="#48edff"/><stop offset="1" stop-color="var(--ice)"/>
            </linearGradient>
            <radialGradient id="water"><stop stop-color="var(--ink)" stop-opacity=".96"/><stop offset=".55" stop-color="var(--ink)" stop-opacity=".9"/><stop offset=".76" stop-color="var(--pool)" stop-opacity=".14"/><stop offset="1" stop-color="var(--warm)" stop-opacity=".04"/></radialGradient>
            </defs>
            <circle cx="135" cy="135" r="119" fill="url(#water)"/>
            <g class="silk" fill="none" stroke="url(#light)">
             ${Array.from({length:30},(_,i)=>html`<ellipse cx="135" cy="135" rx=${117-i*.045} ry=${84+8*Math.sin(i*Math.PI/15*4)} transform=${'rotate('+i*6+' 135 135)'} opacity=${.46+i*.008} stroke-width=".78"/>`)}
            </g>
            <circle cx="135" cy="135" r="122" fill="none" stroke="var(--warm)" stroke-width=".9" opacity=".36"/>
            <circle id="dp-br" transform="rotate(-90 135 135)" cx="135" cy="135" r="122" fill="none"
              stroke="var(--shine)" stroke-width="2" stroke-linecap="round" stroke-dasharray=${started ? '0 767' : '105 767'}/>
            <g id="dp-bead" style=${started ? '' : 'transform:rotate(49.3deg)'}>
              <circle cx="135" cy="13" r="4.3" fill="#ffffec"/></g>
          </svg>
        </div>
        <div class="phase">
          <div aria-live="polite">${v.bFinished ? 'Hotovo' : v.bPaused ? 'Pauza' : started ? v.bPhase : v.bTitle}
          <b aria-hidden=${started ? 'true' : null}>${v.bFinished ? icon('check',62) : started ? v.bPhLeft : v.bClock}</b></div>
          ${started && !v.bFinished && html`<span class="left">Zbývá ${v.bClock}</span>`}</div>
      </div>
      ${!v.bFinished && !v.bPreview ? html`<button class="soundtrack" aria-haspopup="dialog" aria-controls="dp-mixer" onClick=${v.openMix}>
        ${icon(v.bSound ? "audio-waveform" : "volume-x",18)}
        ${!v.bSound ? "Bez zvuku" : v.bPat==="koh" ? "Les a ptáci" : v.bPat==="calm" ? "Jemný déšť" : "Tóny dechu"}
      </button>` : html`<p class="sample-status">${v.bFinished ? (v.bPreview ? 'Ukázka dokončena' : 'Cvičení dokončeno') :
        'Ukázka · '+v.bSampleTime+' s'}</p>`}
    </div>
    <div class="rhythm" key=${v.bPat+started}>
      <svg viewBox="0 0 300 52" width="100%" height="52" preserveAspectRatio="none" aria-hidden="true">
        <defs><clipPath id="dp-wclip"><rect id="dp-wc" x="0" y="-10" width=${started ? 0 : 155} height="72"/></clipPath></defs>
        <path d=${v.wavePath} fill="none" stroke="#557e93" stroke-width="2" vector-effect="non-scaling-stroke" />
        <path d=${v.wavePath} fill="none" stroke="var(--warm)" stroke-width="2.6" stroke-linecap="round" clip-path="url(#dp-wclip)" vector-effect="non-scaling-stroke"/>
        <circle id="dp-wd" cx=${started ? 0 : 155} cy=${started ? 44 : v.waveY} r="3.9" fill="#ffffff"/>
      </svg>
      ${started ? html`<p class=${'breath-next' + (v.bOn && v.bPhLeft === 1 ? ' soon' : '')}><span>${v.bCurrent}</span>${icon('arrow-right',18)}
        <span>${v.bNext}</span></p>` : html`<p>${v.bPreview && v.bSound ? v.bTip : rhythm[v.bPat]}</p>`}
    </div>
    <div class="breath-actions">
      <button class="primary" onClick=${v.toggleBreath} aria-label=${action}>${icon(v.bOn ? 'pause' : 'play')}${!guided && action}</button>
      ${!guided && v.bPaused && html`<button class="round glass" onClick=${v.bReset} aria-label="Ukončit a vynulovat">${icon('rotate-ccw')}</button>`}
    </div>
    ${guided && guideNext(v.am)}
  </section>`;
}

// Vodorovné tečny u každého bodu brání překmitu mimo naměřené hodnoty.
function chartCurve(pts){
 let str='M'+pts[0].join(' ');
 for(let i=1;i<pts.length;i++){
  const [x0,y0]=pts[i-1],[x1,y1]=pts[i],d=(x1-x0)*.39;
  str+=' C'+(x0+d)+' '+y0+' '+(x1-d)+' '+y1+' '+x1+' '+y1;
 }
 return str;
}
function charts(v) {
 if(!v.hasRuns)return html`<button class="empty-chart" onClick=${v.goTrenink}>Začít první trénink ${icon('chevron-right')}</button>`;
 const [a,b]=v.series, n=a.bars.length;
 const max=Math.max(1,...v.series.flatMap(g=>g.bars.map(x=>x.value)))*1.12;
 const x=i=>n===1?150:6+288*i/(n-1),y=t=>107-101*t/max,sel=a.bars.findIndex(d=>d.active);
 return html`<div class="graph">
   <header><h2>Tréninky</h2><small>${a.selDate}</small></header>
   <div class="chart-labels" aria-live="polite">${v.series.map(g=>html`<span><i></i>${g.name}<b>${g.selVal}</b></span>`)}</div>
   <svg viewBox="0 0 300 113" preserveAspectRatio="none" role="group" aria-label="Počty opakování">
    ${[17,47,77,107].map(y0=>html`<path d=${'M0 '+y0+'H300'} stroke="#ffffff22" stroke-width=".8" stroke-dasharray="2 4"/>`)}
    <path d=${'M'+x(sel)+' 4V107'} stroke="#ffffff60" stroke-width="1" stroke-dasharray="2 2"/>
    ${v.series.map((g,j)=>{
     const pts=g.bars.map((r,i)=>[x(i),y(r.value)]),curve=chartCurve(pts),col=j?'var(--ice)':'var(--warm)';
     return html`<defs><linearGradient id=${'wash'+j} x1="0" x2="0" y1="0" y2="1"><stop stop-color=${col} stop-opacity=".32"/><stop offset="1" stop-color=${col} stop-opacity="0"/></linearGradient></defs>
     <path d=${curve+' L'+x(n-1)+' 108H'+x(0)+'Z'} fill=${'url(#wash'+j+')'}/>
     <path d=${curve} fill="none" stroke=${col} stroke-width="2.1" stroke-linecap="round"/>
     ${pts.map(([xx,yy],i)=>html`<circle cx=${xx} cy=${yy} r=${i===sel?4.7:2.1} fill=${col} stroke=${i===sel?'#fff':col} stroke-width=${i===sel?1.9:0}/>`)}`;
    })}
    ${a.bars.map((z,i)=>html`<rect role="button" aria-label=${'Trénink '+(i+1)+', dřepy '+z.value+', kliky '+b.bars[i].value} aria-pressed=${z.active} tabindex="0" x=${x(i)-(n===1?150:144/(n-1))} y="0" height="113" width=${n===1?300:288/(n-1)} fill="transparent" onClick=${z.pick} onKeyDown=${e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();z.pick()}}}/>`)}
   </svg>
   <div class="graph-caption"><span>${n===1?'Poslední trénink':n<5?'Poslední '+n+' tréninky':'Posledních '+n+' tréninků'}</span><span>Cíl ${a.goal} / ${b.goal}</span></div>
 </div>`;
}
function overview(v) {
 return html`<section class="overview page fade" key="overview">
 <header class="overview-hero">
   <div class="landscape summit"></div>
   <div class="title-row"><h1>Přehled</h1><button class="round glass" onClick=${v.goPlan} aria-label="Nastavení">${icon('settings',23)}</button></div>
   <div class="streak"><strong>${v.streak}</strong> <span>${icon('flame',29)}${v.streakTxt} v řadě</span></div>
   <p>${!v.best ? 'První den získáš po splnění '+v.goalN+' návyků' : v.streak>=v.best?'Tvoje nejdelší série': 'Osobní rekord  ·  '+v.best+' '+v.bestTxt}</p>
 </header>
 <section class="this-week" aria-label="Tento týden">${week(v)}</section>
 <section class="monthly"><h2>${v.monthTitle}</h2>
  <div class="kpis">
    <div>${icon('circle-check',19)}<b>${v.monthPct} %</b>Splněno</div>
    <div>${icon('dumbbell',19)}<b>${v.trMonth}</b>Tréninků</div>
    <div>${icon('trophy',19)}<b>${v.goalDays}</b>Dní v cíli</div>
  </div>
 </section>
 ${charts(v)}
 <section class="calendar"><h2>Kalendář</h2>${calendar(v)}
 <p class="footnote">Den se započítá do série od ${v.goalN} z ${v.totalN} návyků.</p></section>
 </section>`;
}
function calendar(v){
 const monthColor=f=>f===1?'var(--shine)':f>=v.goal?'var(--warm)':f>=.4?'#754d2e':f>0?'#38312d':'transparent';
 return html`<div class="month-grid panel">
 <header><button aria-label="Předchozí měsíc" onClick=${v.monthPrev}>${icon('chevron-left',20)}</button>
 <b>${v.monthTitle}</b><button aria-label="Další měsíc" disabled=${!v.canNext} onClick=${v.monthNext}>${icon('chevron-right',20)}</button></header>
 <div class="days">${v.week.map(w=>html`<span>${w.n}</span>`)}
 ${v.cells.map(c=>c.empty?html`<i></i>`:html`<button class=${c.today?'is-today':''} aria-label=${v.monthTitle+", "+c.label} aria-current=${c.today?"date":null} disabled=${c.fr==null} aria-pressed=${String(c.sel)} onClick=${c.pick}><span style=${{background:monthColor(c.fr),color:c.fr>=v.goal?'#12100e':''}}>${c.d}</span>${c.tr&&html`<i></i>`}</button>`)}
 </div><p aria-live="polite">${v.selInfo}</p><small>Bod pod datem značí trénink.</small></div>`;
}

function settings(v) {
 const list=(title,rows,extra=null)=>html`<details class="sub"><summary>${title}${icon('chevron-down',18)}</summary>${rows.map(a=>html`<div class="plan-row">${a.t&&a.a&&html`<time>${a.t}</time>`}<div><b>${a.a||a.n}</b><p>${a.b??a.t}</p></div></div>`)}${extra}</details>`;
 return html`<section class="settings page fade" key="settings">
 <button class="back" onClick=${v.goPrehled}>${icon('chevron-left',20)} Přehled</button><h1>Nastavení</h1>
 <div class="panel prefs">
  ${v.settings.map(s=>html`<button class="pref row" onClick=${s.toggle} aria-pressed=${s.pressed}>${icon(s.icon,21)}<span><b>${s.n}</b><small>${s.s}</small></span><i></i></button>`)}
  ${!v.motto&&html`<label class="salute">Oslovení<input type="text" autocomplete="off" placeholder="Tvoje jméno" maxlength="18" key=${v.name} defaultValue=${v.name} onChange=${v.setName} /></label>`}
 </div>
 <h2>Rozvrh</h2><div class="panel schedule">
 ${segments(v.planModes,'Rozvrh')}
 ${list('Ráno',v.morning)}${list('Večer',v.evening)}${v.supps.length>0&&list('Doplňky',v.supps,v.summary&&html`<div class="supp-total">
   <b>${v.summary[0]}</b><span>${v.summary[1]}</span><div aria-hidden="true"></div>
   <small>${v.summary[2]}</small><small>${v.summary[3]}</small></div>`)}${v.food.length>0&&list('Jídlo',v.food)}
 </div>
 <h2>Soukromí</h2>
 <div class="panel prefs">
  <button class="pref" onClick=${v.privacy.lock}>${icon('lock',20)}<span><b>Zamknout OLYL</b><small>Data v tomto zařízení jsou zašifrovaná</small></span>${icon('chevron-right',16)}</button>
  ${v.privacy.passkeys && html`<button class="pref" onClick=${v.privacy.passkey}>${icon('key',20)}<span><b>Přístupový klíč</b><small>${v.privacy.hasKey?'Spravovat odemykání':'Nastavit Face ID'}</small></span>${icon('chevron-right',16)}</button>`}
 </div>
 <h2>Data a připomínky</h2>
 <div class="panel prefs"><button class="pref" onClick=${v.exportData}>${icon('upload',20)}<span><b>Šifrovaná záloha</b><small>${v.dataInfo}</small></span>${icon('chevron-right',16)}</button>
 <button class="pref" onClick=${v.pickImport}>${icon('download',20)}<span>Obnovit ze zálohy<small>Vyber uložený soubor .json</small></span>${icon('chevron-right',16)}</button>
   <input id="dp-import" type="file" accept="application/json,.json" onChange=${v.importData} hidden />
   <button class="pref" onClick=${v.exportCalendar}>
     ${icon('calendar-plus',20)}<span>Přidat do Kalendáře<small>Samostatný soubor bez šifrování</small></span>${icon('chevron-right',16)}
   </button>
 </div>
 <p class="footnote" role="status">${v.dataMsg || 'Data zůstávají v tomto zařízení. Pro obnovu zálohy potřebuješ heslo platné při jejím vytvoření.'}</p>
 </section>`;
}

export function screen(v, timeline) {
  if (v.am.active) {
    if (v.am.id==='trenink') return null;
    if (v.am.id==='dech1') return breathing(v);
    if (v.am.id==='voice') return html`<${Speech} mode="full" icon=${icon} guided=${v.am} />`;
    return drink(v.am);
  }
  if (v.isDnes) return today(v, timeline);
  if (v.isTrenink) return workout(v);
  if (v.isDech) return breathing(v);
  if (v.isPrehled) return overview(v);
  return settings(v);
}

// Stejné ovládání jako v záhlaví. Samostatné tlačítko nechává čtečkám popis cviku i čas.
function pauseTarget(v) {
  return html`<button type="button" class="tap-pause" onClick=${v.togglePlayer}
    aria-label=${v.running ? 'Pozastavit trénink' : 'Pokračovat v tréninku'}>
    ${!v.running && html`<span class="resume-hint glass">${icon('play',15)}Pokračovat</span>`}
  </button>`;
}

function exercisePreview(v) {
  return html`<div class="demo-frame">
    <div class="moving" key=${v.pFig}>
      <canvas id="dp-athlete" width="820" height="640" data-pose=${v.pFig}
        role="img" aria-label=${v.pFigLabel}></canvas>
      <span class="demo-error">Ukázku se nepodařilo načíst</span>
    </div>
    ${pauseTarget(v)}
  </div>`;
}

export function player(v) {
  const guided=v.am.id==='trenink';
  const label = v.pLabel === 'ROZCVIČKA' ? 'Rozcvička' : v.pLabel === 'ZÁVĚR' ? 'Závěr' : v.pLabel;
  // Rozcvička má čtyři kroky, hlavní část po jednom dílku na kolo.
  const steps = v.pFig === 'deep' || v.pDone ? [true] : v.pLabel === 'ROZCVIČKA'
    ? v.segments.slice(0,4)
    : Array.from({length:v.roundsAll}, (_,i)=>i < v.roundNow);
  return html`<div id="dp-sheet" role="dialog" aria-modal="true" aria-label="Trénink" class="sheet"
    onKeyDown=${e => { if (e.key === 'Escape') v.stopPlayer(); }}>
    <div class="player">
      <header onPointerDown=${v.dragDown} onPointerMove=${v.dragMove} onPointerUp=${v.dragUp} onPointerCancel=${v.dragUp}>
        <div class="controls">
          <button class="round glass" onClick=${v.stopPlayer} aria-label="Zavřít trénink">${icon('chevron-down',26)}</button>
          <div><b>${v.elapsed}</b><span>${!v.running && !v.pDone ? 'Pozastaveno' : label}${guided?' · 3/5':''}</span></div>
          ${!v.pDone && html`<button class="round glass" onClick=${v.togglePlayer} aria-label=${v.pauseLabel}>${icon(v.running ? 'pause':'play')}</button>`}
        </div>
        <div class="steps" aria-hidden="true">${steps.map(active => html`<i class=${active ? 'lit' : ''}></i>`)}</div>
      </header>
      ${v.pDone ? html`<div class="finished fade">
        ${icon('circle-check',64)}<h1>Trénink splněn</h1><p>Čas ${v.elapsed}  ·  ${v.roundsAll} kola</p>
        <button class="primary" onClick=${v.toBreath}>${icon('wind')}Přejít na dech</button>
        <button class="secondary glass" onClick=${v.stopPlayer}>Zavřít</button>
      </div>` : html`
        ${v.isRest ? html`<div class="rest-dial">
          <svg viewBox="0 0 270 270" aria-hidden="true">
            <circle cx="135" cy="135" r="122" fill="none" stroke="#464441" stroke-width="7"/>
            <circle cx="135" cy="135" r="122" fill="none" stroke="var(--warm)" stroke-width="7"
              stroke-linecap="round" stroke-dasharray=${v.arcDash} transform="rotate(-90 135 135)"/>
            <path d=${v.tickShort} fill="none" stroke="#9b8b73" stroke-width="1.4"/>
            <path d=${v.tickLong} fill="none" stroke="var(--shine)" stroke-width="2"/>
          </svg><b>${v.pClock}</b>${pauseTarget(v)}</div>` : exercisePreview(v)}
        <section class="p-info" aria-live="polite"><h1>${v.pName}</h1><p>${v.pCue}</p></section>
        ${v.isReps ? html`<section class="counter">
          <button class="round glass" onClick=${v.repMinus} aria-label="Ubrat opakování">${icon('minus',26)}</button>
          <b aria-live="polite">${v.reps}</b>
          <button class="round glass" onClick=${v.repPlus} aria-label="Přidat opakování">${icon('plus',26)}</button>
        </section>
        <div class="sets"><span>Cíl ${v.target}</span>${v.setRows.map(r => html`<span class=${r.n === v.roundNow ? 'now' : ''}>${r.v}</span>`)}</div>`
        : html`<div class=${v.isRest ? 'counter timing rest' : 'counter timing'}>
          <button class="round glass" onClick=${v.minus15} aria-label="Ubrat 15 sekund">−15 s</button>
          ${v.isRest ? html`<span>z ${v.pDurClock}</span>` : html`<b>${v.pClock}</b>`}
          <button class="round glass" onClick=${v.plus15} aria-label="Přidat 15 sekund">+15 s</button>
        </div>
        ${v.isHold && html`<div class="timebar"><i key=${v.pName} style=${{width:v.holdPct+'%'}}></i></div>`}`}
        <footer><button class="primary" onClick=${v.isReps ? v.logSet : v.nextStep}>${v.isReps ? 'Zapsat sérii' : v.skipLabel}</button>
          <p>Další <strong>${v.nextName}</strong> · ${v.nextSub}</p>
          ${guided && html`<button class="am-link am-skip" onClick=${()=>{
            if(window.confirm('Přeskočit celý trénink bez splnění?'))v.am.skip();
          }}>Přeskočit trénink</button>`}</footer>`}
    </div>
  </div>`;
}
