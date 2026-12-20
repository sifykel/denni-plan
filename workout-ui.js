import { html, Component } from './vendor/htm-preact.js';
import { icon } from './morning-ui.js?v=32';
import { exercises, basePlan, sequence, unit, sum, increments, seriesOf } from './training.js';
import { drawAthlete } from './motion.js';

const clock=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
const still=canvas=>{if(canvas)drawAthlete(canvas,0,true)};
const dismiss=e=>{if(e.target===e.currentTarget)e.target.close()};
const close=e=>e.currentTarget.closest('dialog').close();
const xButton=()=>html`<button class="round glass" onClick=${close} aria-label="Zavřít">${icon('close')}</button>`;
const list=(values,i)=>sequence(values.map(v=>v??'–'),i);
const poses=['squat','pushup','plank'];

function explanation({next,p}) {
  return html`<p>${p.mode==='light'?'Lehčí trénink má dvě kola se základními cíli tvé úrovně. Další doporučený trénink naváže na tvé běžné výsledky.':next.why}</p>
   ${next.recent.map(run=>{
     const [,m,d]=run.date.split('-');
     return html`<h3>${+d}. ${+m}. · ${run.plan?.targets[0].length??basePlan(run.lvl).targets[0].length} kola</h3>
      ${exercises.map((name,i)=>html`<div class="wt-stat">${name}<b>${list(seriesOf(run,i),i)}</b></div>`)}`
   })}
   <p>Srovnáváme dvě různá rána na stejné úrovni. Počítají se dokončené doporučené tréninky. Ruční odškrtnutí splní jen návyk. Pomlčka znamená chybějící údaj.</p>
   <button class="primary am-gold" onClick=${close}>Rozumím</button>`;
}

export class WorkoutPlan extends Component {
  state={edit:false,draft:null};
  show(edit) {
    const {p,custom,next}=this.props.v.coach;
    const source=custom || (p.mode==='light'?next.plan:p);
    this.setState({edit,draft:{...source,mode:'custom'}},()=>this.dialog.showModal());
  }
  adjust(i,delta) {
    const {draft}=this.state;
    const targets=draft.targets.map(row=>row.slice());
    const r=targets[i].length-1;
    targets[i][r]+=delta;
    this.setState({draft:{...draft,targets}});
  }
  editor(coach,draft,segments) {
    const options=coach.levelOptions.map(level=>({
      n:'Úroveň '+level,pressed:String(level===draft.level),
      pick:()=>{if(level!==draft.level)this.setState({draft:basePlan(level,'custom')})}
    }));
    return html`${segments(options,'Základní úroveň')}
      <p>Uprav poslední kolo. Zvolená úroveň zůstane i pro další dny.</p>
      ${exercises.map((name,i)=>{
        const row=draft.targets[i], n=row.at(-1), step=increments[i];
        return html`<div class="wt-adjust"><div>${name}<small>${sequence(row,i)}</small></div>
          <button class="round glass" disabled=${n<=step} aria-label=${'Ubrat · '+name} onClick=${()=>this.adjust(i,-step)}>${icon('minus')}</button>
          <b aria-live="polite">${unit(n,i)}</b>
          <button class="round glass" disabled=${n>=step*40} aria-label=${'Přidat · '+name} onClick=${()=>this.adjust(i,step)}>${icon('plus')}</button>
        </div>`
      })}
      <button class="primary am-gold" onClick=${e=>{close(e);coach.select(draft)}}>Použít cíle</button>`;
  }
  render({v,segments},{edit,draft}) {
    const c=v.coach, {p,resume,next}=c, own=p.mode==='custom',light=p.mode==='light';
    const title=resume?'Rozpracovaný trénink':light?'Dnes dvě kola':own?'Tvoje poslední série':next.title;
    const reason=resume?resume.n+' · '+(resume.round?resume.round+'. kolo':resume.lab.toLowerCase())+' · '+clock(c.elapsed/1000):
      light?(next.light?'Minule to bylo těžké. ':'')+'Dvě kola s obvyklými cíli. Běžný plán se tím nezmění.':
      own?'Vlastní cíle platí pro dnešek. Klepnutím je můžeš upravit.':next.why;
    const modes=c.modes.map((item,i)=>i===2?{...item,pick:()=>this.show(true)}:item);
    const base=basePlan(p.level);
    return html`${segments(modes,'Dnešní plán')}
      <button class="wt-note" onClick=${resume?v.startPlayer:()=>this.show(own)} aria-haspopup="dialog">
        <strong>${icon(resume?'timer':own?'sliders-horizontal':light?'sunrise':'chart-no-axes-column-increasing',21)}${title}${icon('chevron-right',17)}</strong>
        <span>${reason}</span>
      </button>
      <h2>Hlavní část <small>${v.roundsN} kola</small></h2>
      ${exercises.map((name,i)=>html`<button class="exercise wt-ex" onClick=${()=>this.show(true)} aria-haspopup="dialog"
        aria-label=${name+', '+sequence(p.targets[i],i)+', upravit plán'}>
        <span class=${'thumbnail '+poses[i]} aria-hidden="true"><canvas width="820" height="640" data-pose=${poses[i]} ref=${still}></canvas></span>
        <strong>${name}</strong><span class="wt-values">${p.targets[i].map((n,r)=>html`${r>0&&html`<i>·</i>`}<b class=${n!==base.targets[i][r]?'changed':''}>${n}</b>`)}${i===2?' s':''}</span>
        ${icon('chevron-right',15)}
      </button>`)}
      <dialog class="mixer wt-options" aria-labelledby="wt-options-title" ref=${el=>this.dialog=el} onClick=${dismiss}>
        <div class="mix-body"><header><h2 id="wt-options-title">${edit?'Vlastní plán':'Proč tento cíl?'}</h2>${xButton()}</header>
          ${edit?this.editor(c,draft,segments):explanation(c)}
        </div>
      </dialog>`;
  }
}

function performance(report) {
  const {run,values,records,rate,advice}=report;
  return html`<div class="wt-performance">
    ${records.length?records.map(r=>html`<div class="wt-stat wt-best">${icon('trophy',22)}Osobní rekord · ${r.name}<b>+${unit(r.delta,r.i)}</b></div>`):
      html`<h2>Dnešní výkon</h2>`}
    ${exercises.map((name,i)=>{
      const row=values[i], total=row.every(Number.isInteger)?sum(row):null;
      return html`<div class="wt-stat">${name}<span>${list(row,i)}</span><b>${total==null?'–':i===2?clock(total):total}</b></div>`
    })}
    <h2>Jaké to bylo?</h2>
    <div class="wt-rating" role="group" aria-label="Náročnost tréninku">
      ${['easy','ok','hard'].map((k,i)=>html`<button aria-pressed=${String(k===run.effort)} onClick=${()=>rate(k)}>${['Lehké','Akorát','Těžké'][i]}</button>`)}
    </div>
    <div class="wt-note wt-next" role="status"><strong>${icon('sunrise',22)}Příště</strong><span>${advice}</span></div>
  </div>`;
}

export function review(report) {
  if (!report) return null;
  return html`<button class="am-link wt-review" aria-haspopup="dialog" onClick=${e=>e.currentTarget.nextElementSibling.showModal()}>
    ${icon('dumbbell',18)}${report.run.effort?'Dnešní výkon':'Zhodnotit trénink'} · ${clock(report.run.sec)}${icon('chevron-right',16)}
  </button>
  <dialog class="mixer wt-options" aria-label="Dnešní výkon" onClick=${dismiss}>
    <div class="mix-body"><header><h2>Trénink · ${clock(report.run.sec)}</h2>${xButton()}</header>
      ${performance(report)}
      <button class="primary am-gold" onClick=${close}>Hotovo</button>
    </div>
  </dialog>`;
}

export function workoutEnd(v) {
  return html`<section class="wt-end fade">
    <div class="am-mountain" onPointerDown=${v.dragDown} onPointerMove=${v.dragMove} onPointerUp=${v.dragUp} onPointerCancel=${v.dragUp}>
      <div class="landscape"></div>
      <button class="round glass" aria-label="Zavřít trénink" onClick=${v.stopPlayer}>${icon('chevron-down',23)}</button>
      <div class="am-sun">${icon('check',48)}</div>
      <h1 tabindex="-1">Trénink splněn</h1>
      <div class="spec">${icon('clock-3',18)}${v.elapsed} · ${v.roundsAll} kola</div>
    </div>
    ${performance(v.coach.report)}
    <button class="primary am-gold" onClick=${v.stopPlayer}>Hotovo</button>
    <button class="am-link" onClick=${v.toBreath}>${icon('wind',19)}Přejít na dech</button>
  </section>`;
}
