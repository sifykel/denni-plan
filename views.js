// Svítání — údaje a ovládací prvky z App.renderVals().
import { html, Component } from './vendor/htm-preact.js';
import { defaultMix, layers, rhythms } from './breath.js';
import { icons } from './vendor/icons.js';
// Pouze statická knihovna ikon, nikdy obsah z dat uživatele.
const icon = (id, size = 22) => html`<span class=${'ico i-' + id} aria-hidden="true"
  style=${{width: size, height: size}} dangerouslySetInnerHTML=${{__html: icons[id]}} />`;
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
function week(v, numbers = false) {
  return html`<div class="week">${v.week.map(w => html`<div key=${w.n} class=${w.today ? 'current' : ''}>
    <span>${w.n}</span><div class="week-ring" role="img" aria-label=${w.label}>
      <svg viewBox="0 0 42 42" aria-hidden="true">
        <circle cx="21" cy="21" r="18.5" stroke="var(--track)" fill="none" stroke-width="2.7"/>
        <circle cx="21" cy="21" r="18.5" class="arc" stroke="var(--warm)" fill="none" stroke-width="2.8"
          stroke-linecap="round" stroke-dasharray=${w.dash} opacity=${w.arcOp} transform="rotate(-90 21 21)"/>
      </svg>${numbers ? w.d : w.fr >= v.goalN/v.totalN ? icon('check', 18) : null}
    </div>
  </div>`)}</div>`;
}
function horizon(v) {
  const n = v.morningView ? v.morningN : v.doneN, total = v.morningView ? 5 : v.totalN;
  const fraction = n / total, t = fraction / 2;
  // Délka křivky od úpatí k aktuální poloze slunce.
  const length = x => Math.asinh(x) + x * Math.sqrt(1+x*x);
  const position = (1 - length(.98125 * (1-fraction))/length(.98125))*50;
  return html`<header class="horizon" style=${'--dawn:'+fraction}>
    <div class="scenery" aria-hidden="true"></div>
    <div class="salutation">
      <p>${v.dateLabel}</p>
      <h1 class=${v.name.length > 9 || v.greeting.length > 11 ? 'long' : ''}>${v.greeting}${v.name && html`<span>,<br/>${v.name}</span>`}</h1>
    </div>
    <div class="orbit" aria-hidden="true">
      <svg viewBox="0 0 320 88" preserveAspectRatio="none">
        <path d="M0 85 Q160 -72 320 85" pathLength="100" />
        <path class="arc" d="M0 85 Q160 -72 320 85" pathLength="100" stroke-dasharray=${position+' 101'} />
        <circle class="solar" cx=${320*t} cy=${85-314*t*(1-t)} r=${n === total ? 10 : 7}/>
      </svg>
    </div>
    <p class="progress-label" aria-live="polite">${n === total
      ? html`<span class="pop">${icon('check')}${v.morningView ? 'Ráno splněno' : 'Den splněn'}</span>`
      : n+' z '+total+(v.morningView ? ' kroků' : ' návyků')}</p>
  </header>`;
}
function focus(v) {
  const h = v.next;
  if (!h) return html`<section class="focus glass complete">${icon('circle-check', 38)}
    <h2>Všech ${v.totalN} návyků splněno</h2><button class="primary" onClick=${v.goPrehled}>Zobrazit přehled ${icon('arrow-right')}</button></section>`;
  const workout = h.act === 'start', breath = h.act === 'breath';
  const detail = workout ? v.wMin+' min  ·  '+v.roundsN+' kola' : breath ? '5 min  ·  '+(h.key === 'dech2' ? 'Zklidnění' : 'Koherence') : null;
  const name = workout ? 'Ranní okruh' : h.n;
  return html`<section class="focus glass">
    <div class="focus-copy" key=${h.key} aria-live="polite">
      <p class="when">${h.t}  ·  ${v.when}</p>
      <h2 class=${name.length > 18 ? 'long' : ''}>${name}</h2>
      ${detail && html`<p class="detail">${detail}</p>`}
    </div>
    <button class="primary" onClick=${h.doAct}>${icon(h.act === 'check' ? 'check' : 'play')}
      ${workout ? 'Začít trénink' : breath ? 'Dechové cvičení' : h.key === 'voda' ? 'Vypito' : 'Splněno'}
    </button>
  </section>`;
}
function today(v, timeline) {
  return html`<section class="today page fade" key="today">
    ${horizon(v)}${focus(v)}
    ${v.upcoming.length > 0 && html`<section class="after">
      <h2>Potom</h2>
      ${v.upcoming.map(h => html`<button key=${h.id} class="upcoming" onClick=${h.toggle}
        aria-label=${'Označit jako splněné: '+h.label}>
        ${icon(habitIcons[h.id], 23)}<time>${h.t}</time><span>${h.n}</span>
      </button>`)}
    </section>`}
    <details class="day">
      <summary><span>Celý den</span>${v.lateN > 0 && html`<small class="missed">Zmeškáno ${v.lateN}</small>`}<span class="day-count">${v.doneN} z ${v.totalN}</span>${icon('chevron-down',20)}</summary>
      <div class=${v.cele ? 'bars bars-cele' : 'bars'}>${v.bars.map(b => html`<i class=${b.c} style=${{animationDelay:b.delay}}></i>`)}</div>
      ${timeline(v)}
      <p class="footnote">Klepnutím na návyk změníš jeho stav. Tučný čas označuje zmeškaný návyk.</p>
      <button class="week-link" onClick=${v.goPrehled} aria-label="Tento týden, otevřít přehled">${week(v, true)}</button>
    </details>
  </section>`;
}
function exercise(id, title, cue, qty) {
  return html`<div class="exercise">
    <span class=${'thumbnail photo '+id} aria-hidden="true">${id === 'rest' ? icon('timer',23) : ''}</span>
    <div><strong>${title}</strong><small>${cue}</small></div><b>${qty}</b></div>`;
}
function workout(v) {
  return html`<section class="training page fade" key="training">
    <header class="training-cover">
      <p>${v.wMin} min  ·  Vlastní váha</p><h1>Ranní okruh</h1>
    </header>
    ${segments(v.levels, 'Úroveň')}
    ${v.lvlReady ? html`<div class="upgrade glass"><h2>Čas na další úroveň</h2>
      <p>Dvě čistá rána za sebou. Přejít na ${v.nextLvl}?</p>
      <div><button class="secondary" onClick=${v.lvlLater}>Později</button>
      <button class="primary" onClick=${v.lvlUp}>Přejít výš</button></div></div>` : null}
    <button class="primary" onClick=${v.startPlayer}>${icon('play')}Začít trénink</button>
    <p class="footnote">${v.lastTxt}</p>
    <h2>Rozcvička</h2>${exercise('arms','Kroužení a lehké dřepy','Paže, boky, záda a nohy','4 × 30 s')}
    <h2>${v.roundsN} kola</h2>${v.perRound.map(x => exercise(...x))}
    ${exercise('rest','Odpočinek','Mezi koly',v.restClock)}
    <h2>Závěr</h2>${exercise('deep','Hluboký dřep','Paty dole, kolena ven','45 s')}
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
  const started = v.bOn || v.bPaused;
  const action = v.bOn ? 'Pozastavit' : v.bPaused ? 'Pokračovat' : v.bFinished ? 'Zopakovat' : v.bPreview ? 'Přehrát ukázku' : 'Spustit';
  const rhythm = {koh:'5 s nádech  ·  5 s výdech', calm:'4 s nádech  ·  6 s výdech', box:'4 s nádech · 4 s zadrž · 4 s výdech · 4 s zadrž'};
  return html`<section class=${'breathing page fade' + (v.bPat === 'calm' && started ? ' evening' : '')} key="breathing">
    <div class="breath-head">
      <div class="breath-tools">
        <h1>Dech</h1>
        ${!started && html`<button class="sample glass" aria-pressed=${String(v.bPreview)}
          aria-label=${'Krátká ukázka, ' + v.bSampleTime + ' sekund'} onClick=${v.bTogglePreview}>
          ${v.bPreview && icon('check',15)}Ukázka · ${v.bSampleTime} s</button>`}
        ${v.bOn && html`<button class="round glass" aria-label="Ztlumit obrazovku" onClick=${v.bToggleDim}>${icon('moon',20)}</button>`}
        <button class="round glass mixer-open" aria-label="Hlasitost zvuků" aria-haspopup="dialog"
          aria-controls="dp-mixer" onClick=${v.openMix}>${icon('sliders-horizontal',20)}</button>
        <button class="round glass speaker" aria-label="Zvuk dechu" aria-pressed=${String(v.bSound)}
          onClick=${v.bToggleSound}>${icon('volume-2',21)}${icon('volume-x',21)}</button>
      </div>
      <${SoundMixer} v=${v} />
      ${segments(v.pats,'Rytmus dechu')}
    </div>
    <div class="breath-scene">
      <div class="breath-sky"></div><div class="breath-stars" aria-hidden="true"></div>
      <div class="dial">
        <div class="halo" id="dp-bc" key=${started ? 'active' : 'idle'} aria-hidden="true">
          <svg viewBox="0 0 270 270">
            <defs><linearGradient id="light" x1="0" x2="1" y1="0" y2="0.8">
              <stop offset="0%" stop-color="#ffac5c"/><stop offset="44%" stop-color="#af4824" />
              <stop offset="82%" stop-color="#ff8642"/><stop offset="100%" stop-color="#ffeeb2"/></linearGradient></defs>
            ${Array.from({length:13},(_,i) => html`<circle cx="135" cy="135" r=${122-i*3.35} fill="none" stroke="url(#light)"
              stroke-width=${i === 0 ? 1.65 : .92} opacity=${1-i*.069} />`)}
            <circle id="dp-br" transform="rotate(-90 135 135)" cx="135" cy="135" r="122" fill="none"
              stroke="#ffb766" stroke-width="2" stroke-linecap="round" stroke-dasharray=${started ? '0 767' : '105 767'}/>
            <g id="dp-bead" style=${started ? '' : 'transform:rotate(49.3deg)'}>
              <circle cx="135" cy="13" r="4.3" fill="#ffffec"/></g>
          </svg>
        </div>
        <div class="phase" aria-live="polite">${v.bFinished ? 'Hotovo' : v.bPaused ? 'Pauza' : started ? v.bPhase : v.bTitle}
          <b aria-hidden=${started ? 'true' : null}>${v.bFinished ? icon('check',62) : started ? v.bPhLeft : v.bClock}</b></div>
      </div>
      <p class="left">${v.bFinished ? (v.bPreview ? 'Ukázka dokončena' : 'Cvičení dokončeno') :
        started ? 'Zbývá '+v.bClock : v.bPreview ? (v.bPat === 'box' ? '4 × 4 s' : rhythm[v.bPat]) : v.bRate}</p>
    </div>
    <div class="rhythm" key=${v.bPat+started}>
      <svg viewBox="0 0 300 52" width="100%" height="52" preserveAspectRatio="none" aria-hidden="true">
        <defs><clipPath id="dp-wclip"><rect id="dp-wc" x="0" y="-10" width=${started ? 0 : 155} height="72"/></clipPath></defs>
        <path d=${v.wavePath} fill="none" stroke="#626675" stroke-width="2" vector-effect="non-scaling-stroke" />
        <path d=${v.wavePath} fill="none" stroke="#ffb776" stroke-width="2.6" stroke-linecap="round" clip-path="url(#dp-wclip)" vector-effect="non-scaling-stroke"/>
        <circle id="dp-wd" cx=${started ? 0 : 155} cy=${started ? 44 : v.waveY} r="3.9" fill="#ffddab"/>
      </svg>
      ${started ? html`<p class=${'breath-next' + (v.bOn && v.bPhLeft === 1 ? ' soon' : '')}><span>${v.bCurrent}</span>${icon('arrow-right',18)}
        <span>${v.bNext}</span></p>` : html`<p>${v.bPreview && v.bSound ? v.bTip : rhythm[v.bPat]}</p>`}
    </div>
    <div class="breath-actions">
      <button class=${started ? 'secondary glass' : 'primary'} onClick=${v.toggleBreath}>${icon(v.bOn ? 'pause' : 'play')}${action}</button>
      ${v.bPaused && html`<button class="round glass" onClick=${v.bReset} aria-label="Ukončit a vynulovat">${icon('rotate-ccw')}</button>`}
    </div>
  </section>`;
}

function charts(v) {
  return v.hasRuns ? html`<section class="charts">
    ${v.series.map(g => html`<div class="chart">
      <div><h2>${g.name} za trénink</h2><span>Cíl ${g.goal}</span></div>
      <svg viewBox="0 -2 300 100" width="100%" height="105" preserveAspectRatio="none" role="group" aria-label=${g.name}>
        <line x1="0" y1=${g.goalY} x2="300" y2=${g.goalY} stroke="#bfa18c" stroke-dasharray="4 4"/>
        ${g.bars.map((b,i) => html`<g role="button" aria-pressed=${b.active ? 'true':'false'} tabindex="0"
          aria-label=${'Trénink '+(i+1)+', opakování '+b.value} onClick=${b.pick}
          onKeyDown=${e => { if (['Enter',' '].includes(e.key)) { e.preventDefault(); b.pick(); } }}>
          <path d=${b.d} fill=${b.fill}/>
          <rect x=${b.hx} y="-2" width=${b.hw} height="100" fill="transparent"/></g>`)}
      </svg>
      <p>${g.selDate}  ·  ${g.selVal} opakování</p>
    </div>`)}
    <p class="footnote">${v.runsTxt}</p>
  </section>` : html`<button class="empty-chart" onClick=${v.goTrenink}>
    <span><strong>Tréninky</strong><small>Po prvním tréninku tu uvidíš graf dřepů a kliků.</small></span>${icon('chevron-right')}</button>`;
}

function overview(v, calendar) {
  return html`<section class="overview page fade" key="overview">
    <header class="overview-hero">
      <div class="scenery"></div><i class="sun" aria-hidden="true"></i>
      <div class="title-row"><h1>Přehled</h1>
        <button class="round glass" onClick=${v.goPlan} aria-label="Nastavení">${icon('settings',25)}</button>
      </div>
      <div class="streak"><strong>${v.streak}</strong> ${v.streakTxt} v řadě</div>
      <p>${v.morningN === 5 ? html`<span>${icon('check')}Ráno splněno</span>`
        : html`<span>${icon('sunrise')}Ráno  ·  ${v.morningN} z 5 kroků</span>`}</p>
    </header>
    <section class="this-week"><h2>Tento týden</h2>${week(v)}</section>
    ${charts(v)}
    <section class="month">
      <h2>Statistiky</h2>
      <div class="kpis"><div><b>${v.best}</b>Nejdelší série</div><div><b>${v.trMonth}</b>Tréninky</div>
        <div><b>${v.monthPct} %</b>Splněno</div></div>
      ${calendar(v)}
      <p class="footnote">Den se započítá do série od ${v.goalN} z ${v.totalH} splněných návyků.</p>
    </section>
  </section>`;
}

export function screen(v, timeline, calendar, settings) {
  if (v.isDnes) return today(v, timeline);
  if (v.isTrenink) return workout(v);
  if (v.isDech) return breathing(v);
  if (v.isPrehled) return overview(v, calendar);
  return settings(v);
}

function exercisePreview(v) {
  return html`<div class="demo-frame">
    <div class="moving" key=${v.pFig}>
      <canvas id="dp-athlete" width="820" height="640" data-pose=${v.pFig}
        role="img" aria-label=${v.pFigLabel}></canvas>
      <span class="demo-error">Ukázku se nepodařilo načíst</span>
    </div>
  </div>`;
}

export function player(v) {
  const label = v.pLabel === 'ROZCVIČKA' ? 'Rozcvička' : v.pLabel === 'ZÁVĚR' ? 'Závěr' : v.pLabel;
  return html`<div id="dp-sheet" role="dialog" aria-modal="true" aria-label="Trénink" class="sheet"
    onKeyDown=${e => { if (e.key === 'Escape') v.stopPlayer(); }}>
    <div class="player">
      <header onPointerDown=${v.dragDown} onPointerMove=${v.dragMove} onPointerUp=${v.dragUp} onPointerCancel=${v.dragUp}>
        <div class="controls">
          <button class="round glass" onClick=${v.stopPlayer} aria-label="Zavřít trénink">${icon('chevron-down',26)}</button>
          <div><b>${v.elapsed}</b><span>${!v.running && !v.pDone ? 'Pozastaveno' : label}</span></div>
          ${!v.pDone && html`<button class="round glass" onClick=${v.togglePlayer} aria-label=${v.pauseLabel}>${icon(v.running ? 'pause':'play')}</button>`}
        </div>
        <div class="steps" aria-hidden="true">${v.segments.map(active => html`<i class=${active ? 'lit' : ''}></i>`)}</div>
      </header>
      ${v.pDone ? html`<div class="finished fade">
        ${icon('circle-check',64)}<h1>Trénink splněn</h1><p>Čas ${v.elapsed}  ·  ${v.roundsAll} kola</p>
        <button class="primary" onClick=${v.toBreath}>${icon('wind')}Přejít na dech</button>
        <button class="secondary glass" onClick=${v.stopPlayer}>Zavřít</button>
      </div>` : html`
        ${v.isRest ? html`<div class="rest-dial">
          <svg viewBox="0 0 270 270" aria-hidden="true">
            <circle cx="135" cy="135" r="122" fill="none" stroke="#424452" stroke-width="7"/>
            <circle cx="135" cy="135" r="122" fill="none" stroke="var(--warm)" stroke-width="7"
              stroke-linecap="round" stroke-dasharray=${v.arcDash} transform="rotate(-90 135 135)"/>
            <path d=${v.tickShort} fill="none" stroke="#9c7d69" stroke-width="1.4"/>
            <path d=${v.tickLong} fill="none" stroke="#ffcd9b" stroke-width="2"/>
          </svg><b>${v.pClock}</b></div>` : exercisePreview(v)}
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
          <p>Další: ${v.nextName}  ·  ${v.nextSub}</p></footer>`}
    </div>
  </div>`;
}
