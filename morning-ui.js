import { html, Component } from './vendor/htm-preact.js';
import { steps, at } from './morning.js';
import { toMin } from './plan.js';
import { icons } from './vendor/icons.js?v=29';

// Doplňkové ikony Lucide, viz vendor/lucide-LICENSE.
const symbols={
  'sparkles':'<path d="M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z" /> <path d="M20 2v4" /> <path d="M22 4h-4" /> <circle cx="4" cy="20" r="2" />',
  'arrow-up-right':'<path d="M7 7h10v10" /> <path d="M7 17 17 7" />',
  'arrow-down-right':'<path d="m7 7 10 10" /> <path d="M17 7v10H7" />',
  'calendar-days':'<path d="M8 2v3" /> <path d="M16 2v3" /> <rect x="3" y="3" width="18" height="18" rx="2" /> <path d="M3 9h18" /> <path d="M8 13h.01" /> <path d="M12 13h.01" /> <path d="M16 13h.01" /> <path d="M8 17h.01" /> <path d="M12 17h.01" /> <path d="M16 17h.01" />',
  'history':'<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" /> <path d="M3 3v5h5" /> <path d="M12 7v5l4 2" />',
  'info':'<circle cx="12" cy="12" r="10" /> <path d="M12 16v-4" /> <path d="M12 8h.01" />',
  'arrow-up-down':'<path d="m21 16-4 4-4-4" /> <path d="M17 20V4" /> <path d="m3 8 4-4 4 4" /> <path d="M7 4v16" />',
  droplet:'<path d="M12 2C10 6 5 10 5 15a7 7 0 0 0 14 0c0-5-5-9-7-13Z"/>',
  more:'<path stroke-width="4" d="M4 12h.01M12 12h.01M20 12h.01"/>',
  close:'<path d="M6 6l12 12M6 18 18 6"/>',
  next:'<path fill="currentColor" d="M3 5l9 7-9 7zM12 5l9 7-9 7z"/>',
  shift:'<path d="M21 5v5h-5M21 10A9 9 0 1 0 20 16M12 7v5l4 2"/>'
};
export const icon = (id,size=22) => html`<span class=${'ico i-'+id} aria-hidden="true"
  style=${{width:size,height:size}} dangerouslySetInnerHTML=${{__html:icons[id] ||
    '<svg width="100%" height="100%" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">'+symbols[id]+'</svg>'}} />`;
const dismiss=e=>{if(e.target===e.currentTarget)e.target.close()};
const show=e=>e.currentTarget.nextElementSibling.showModal();
const close=e=>e.currentTarget.closest('dialog').close();
const shift=delta=>{
  if (!delta) return 'Podle plánu';
  const d=Math.abs(delta);
  const duration=[d>=60?Math.floor(d/60)+' h':'',d%60?d%60+' min':''].filter(Boolean).join(' ');
  return 'Dnes o '+duration+(delta>0?' později':'dřív');
};
const row=r=>html`<div key=${r.id} class=${'am-row'+(r.done?' checked':'')}>
  ${icon(r.icon,23)}<strong>${r.title}</strong>${r.done?icon('check',19):html`<time>${r.time}</time>`}
</div>`;
const clockInput=n=>at(n).padStart(5,'0');

class TodaySheet extends Component {
  state={chosen:null};
  render({am},{chosen}) {
    const plan=chosen===null ? am.plan : am.preview(chosen);
    const {rows, original,start,end,breakfast}=plan;
    const valid=start>=am.now && end<1440;
    const overlap=start<toMin(breakfast) && end>toMin(breakfast);
    return html`<dialog class="mixer am-sheet" aria-labelledby="am-detail" onClick=${dismiss} onClose=${()=>this.setState({chosen:null})}>
      <div class="mix-body">
        <header><h2 id="am-detail">Dnešní ráno</h2>
          <button class="round glass" onClick=${close} aria-label="Zavřít">${icon('close')}</button>
        </header>
        <div class="am-shift">
          <div>Původně<time>${at(original)}</time></div>${icon('arrow-right',32)}
          <div>Dnes<time>${at(start)}</time></div>
        </div>
        ${rows.map(row)}
        <p class="am-fixed">${icon('lock',17)}Snídaně zůstává v ${breakfast}</p>
        ${overlap && html`<p class="am-note" role="status">Ráno vychází až do ${at(end)}. Čas snídaně se překrývá.</p>`}
        ${chosen!==null && html`<label class="am-choose">Začátek
          <input type="time" value=${clockInput(chosen)} min=${clockInput(am.now)}
            onInput=${e=>{ if(e.currentTarget.value)this.setState({chosen:toMin(e.currentTarget.value)}); }}/>
        </label>`}
        ${!valid && !am.ready && html`<p class="am-note" role="alert">Vyber dnešní čas od ${at(am.now)} tak, aby ráno skončilo před půlnocí.</p>`}
        <button class="primary am-gold" disabled=${!am.ready&&!valid} onClick=${e=>{close(e);am.open(start)}}>
          ${am.ready?'Pokračovat':(start>am.now?'Uložit na ':'Spustit v ')+at(start)}
        </button>
        ${!am.ready && html`<button class="am-link" onClick=${()=>this.setState({chosen:chosen===null?start:am.now})}>
          ${chosen===null?'Upravit čas':'Použít aktuální čas'}</button>`}
        <button class="am-link subtle" onClick=${e=>{
          if (am.ready&&!window.confirm('Ukončit vedení? Splněné návyky zůstanou, rozpracovaný krok se zruší.'))return;
          close(e);am.reset();
        }}>${am.ready?'Ukončit vedení a vrátit rozvrh':'Vrátit původní rozvrh'}</button>
      </div>
    </dialog>`;
  }
}
export function morningCard(v) {
  const am=v.am,{plan,ready,later}=am;
  const upcoming=plan.rows.filter((r,i)=>!r.done&&i>=am.i).slice(0,3);
  return html`<div class="am-home">
    <div class="focus glass am-card">
      <div>${icon('sunrise',42)}<div>
        <strong>Vedené ráno</strong>
        <span class="detail">${ready ? 'Pokračuj · '+(upcoming[0]?.title||'Závěr') :
          '5 kroků · '+plan.duration+' min · do '+at(plan.end)}</span>
      </div></div>
      <button class="primary am-gold am-start" onClick=${()=>am.open()}>
        ${icon('play',21)}${ready?'Pokračovat':later?'Začít hned':html`<span lang="en">Start my day</span>`}
      </button>
    </div>
    <button class="am-row am-open" aria-haspopup="dialog" onClick=${show}>
      ${icon('shift',23)}<strong>${later?'Začátek v '+at(plan.start):shift(plan.delta)}</strong>${icon('chevron-right',20)}
    </button>
    <${TodaySheet} am=${am}/>
    ${upcoming.map(row)}
    <button class="am-link" onClick=${am.classic}>Klasický režim ${icon('chevron-right',15)}</button>
  </div>`;
}
export function guideHeader(am, progress=0) {
  const step=steps[am.i];
  return html`<header class="guide-head">
    <div class="guide-title">
      <button class="round glass" aria-label="Zpět na Dnes" onClick=${am.leave}>${icon('chevron-down',23)}</button>
      <div><h1 tabindex="-1">${step.title}</h1><p>Krok ${am.i+1} z 5</p></div>
      <button class="round glass" aria-label="Možnosti rána" aria-haspopup="dialog" onClick=${show}>${icon('more')}</button>
      <dialog class="mixer" aria-label="Možnosti rána" onClick=${dismiss}>
        <div class="mix-body"><header><h2>Vedené ráno</h2><button class="round glass" onClick=${close} aria-label="Zavřít">${icon('close')}</button></header>
          ${am.plan.rows.map(row)}
          ${am.id==='voice' && html`<p class="am-fixed">AI hlas a úryvky z podcastu</p>`}
          <button class="secondary" onClick=${e=>{close(e);am.leave()}}>Pokračovat později</button>
          <button class="am-link" onClick=${e=>{close(e);am.skip()}}>Přeskočit bez splnění</button>
        </div>
      </dialog>
    </div>
    <div class="am-progress" aria-hidden="true">${steps.map((x,j)=>html`<i class=${j===am.i?'current':''}>
      <b style=${{transform:'scaleX('+(j===am.i?Math.max(.06,progress):am.plan.rows[j].done?1:0)+')'}}></b>
    </i>`)}</div>
  </header>`;
}
export function guideNext(am) {
  const n=am.next;
  return html`<button class="am-next glass" onClick=${()=>{
    if (window.confirm('Přeskočit tento krok bez zaznamenání splnění?')) am.skip();
  }} aria-label=${'Přeskočit bez splnění. Dál následuje '+(n?.title||'souhrn')}>
    ${icon(n?.icon||'circle-check')}<span>${n?'Další · '+n.title:'Přejít na souhrn'}</span>${icon('next',20)}
  </button>`;
}
export function drink(am) {
  const water=am.id==='voda';
  return html`<section class=${'am-scene am-drink '+(water?'water':'tea')} key=${am.id}>
    ${guideHeader(am)}
    <div class="drink-view" aria-hidden="true"><div class="drink-art"></div>
      ${water && html`<div class="ripples"><i/><i/></div>`}
    </div>
    <div class="drink-copy">
      ${water ? html`<h2>0,5 l</h2><p>Sklenice vody</p>` : html`<h2>Teplý nápoj</h2><p>Poslední krok rána</p>`}
    </div>
    <button class="primary am-gold" onClick=${am.advance}>${icon('check',23)}Hotovo</button>
    ${water ? guideNext(am) : html`<button class="am-link" onClick=${am.leave}>Dokončit později</button>`}
  </section>`;
}
export function morningEnd(v,habitIcons,workoutReview) {
  const {am}=v, {count,rows}=am.plan, all=count===steps.length;
  const fixed=v.habits.filter(h=>!h.on&&toMin(h.t)>=am.now&&!steps.some(r=>r.id===h.id)).slice(0,2);
  return html`<section class="page am-end" key="recap">
    <header class="am-mountain">
      <div class="landscape"></div>
      <div class="salutation"><p>${v.dateLabel}</p>
        <button class="streak-link glass" aria-label="Série v přehledu" onClick=${v.goPrehled}>${icon('flame',18)}${v.streak}</button>
      </div>
      <div class="am-sun">${icon(all?'check':'sunrise',55)}</div>
      <h1 tabindex="-1">${all?'Ráno splněno':'Souhrn rána'}</h1>
      <p>${count} z 5 kroků · ${am.elapsed||'< 1'} min</p>
    </header>
    <div class="am-marks">${rows.map((r,j)=>html`<span class=${r.done?'lit':''} style=${{animationDelay:j*90+'ms'}} role="img"
      aria-label=${r.title+(r.done?', splněno':', přeskočeno')}>${icon(r.icon)}</span>`)}</div>
    ${workoutReview}
    ${!all && html`<button class="am-link" onClick=${am.retry}>Doplnit vynechané kroky</button>`}
    <div class="am-upcoming">
      ${fixed.length>0&&html`<h2>Dál podle plánu</h2>`}
      ${fixed.map(h=>html`<div class="am-row"><i class="medal">${icon(habitIcons[h.id])}</i>
        <strong>${h.n}</strong>${icon('lock',15)}<time>${h.t}</time></div>`)}
    </div>
    <button class="am-next glass" onClick=${()=>{am.classic();requestAnimationFrame(()=>{
      const day=document.querySelector('.today .day');if(day)day.open=true;
    })}}>Zobrazit celý den ${icon('chevron-right')}</button>
  </section>`;
}
