import {html,Component} from './vendor/htm-preact.js';
import {icon} from './morning-ui.js?v=32';
import {Chart,spark,bars,palette,value} from './progress-chart.js';
import {changes,clock,stamp,full,interval,signed,plural,percent} from './progress.js';
import {exercises} from './training.js';

const colors=['#7ddff5','#ffc887','#83e4f1','#ffd0a1','#b0bcfc','#f2bf75','#ffd083','#77dfcc','#ffb986','#c7b1f1','#87c1ff'];
const days='Po Út St Čt Pá So Ne'.split(' ');
const edge=()=>icon('chevron-right',17);
const nav=(label,id,fn)=>html`<button class="pr-round" aria-label=${label} onClick=${fn}>${icon(id,21)}</button>`;
const tag=(id,text)=>html`<p class="pr-tag">${icon(id,20)}${text}</p>`;
const list=(label,val)=>html`<div class="pr-simple"><span>${label}</span><b>${val}</b></div>`;
const title=n=>plural(n,'den','dny','dní');
const relative=n=>n===0?'stejně':n>0?'o '+n+' víc':'o '+(-n)+' méně';
const duration=s=>{
  const min=Math.round(s/60);
  if(min>=60)return Math.floor(min/60)+' h'+(min%60?' '+(min%60)+' min':'');
  return s&&s<60?clock(s):min+' min';
};
const label=d=>full(d)+(d.active?', '+d.score+' z '+d.habits.length+' návyků':'')+(d.runs.length?', dokončený trénink':'');
const pctText=n=>n==null?'–':n+' %';
const detailDate=r=>stamp(r)+' '+r.date.getFullYear();
function compareSection({p,q,compare}){
  const pair=get=>compare?get(q)+' → '+get(p):get(p);
  return [list('Tréninky',pair(x=>x.runs.length)),
    list('Dny v cíli',pair(x=>x.goals)),
    list('Splněné návyky',pair(x=>pctText(x.pct))),
    list('Čas tréninku',pair(x=>duration(x.seconds)))];
}

export class Overview extends Component {
  state={sort:1,month:0,stack:[]};
  show(type,arg){
    const stack=[...this.state.stack,{type,arg}];
    this.setState({stack},()=>{
      if(!this.dialog.open)this.dialog.showModal();
      this.dialog.scrollTop=0;
      this.dialog.querySelector('h2')?.focus({preventScroll:true});
    });
  }
  pop(){
    const stack=this.state.stack.slice(0,-1);
    if(!stack.length)return this.dialog.close();
    this.setState({stack},()=>{
      this.dialog.scrollTop=0;
      this.dialog.querySelector('h2')?.focus({preventScroll:true});
    });
  }
  go(page){
    if(this.dialog?.open)this.dialog.close();
    this.setState({month:0,stack:[]});
    this.props.v.reportPage(page);
  }
  periods(){
    const v=this.props.v;
    return html`<div class="pr-seg" role="group" aria-label="Období">
      ${[7,30,90].map(n=>html`<button onClick=${()=>{this.setState({month:0});v.reportPeriod(n)}}
        aria-pressed=${String(n===v.span)}>${n} dní</button>`)}
    </div>`;
  }
  back(){
    return html`<button class="pr-back" onClick=${()=>this.go('home')}>${icon('chevron-left',21)}Přehled</button>`;
  }
  week(v) {
    return html`<div class="pr-week" role="group" aria-label="Tento týden">
      ${v.progress.week.map((d,j)=>html`<button onClick=${()=>this.show('day',d)} disabled=${d.i>0}
        aria-label=${label(d)} aria-current=${d.i===0?'date':null} class=${d.i===0?'pr-today':''}>
        <small>${days[j]}</small><span><svg viewBox="0 0 42 42" aria-hidden="true">
        <circle cx="21" cy="21" r="18"/><circle pathLength=${d.habits.length*10} cx="21" cy="21" r="18"
          stroke-dasharray=${(10*d.score)+' 150'} opacity=${d.score?1:0}/></svg>${d.date.getDate()}</span>
      </button>`)}
    </div>`;
  }
  home(v,{p,q,compare,summary,delta}){
    return html`<div class="pr-hero pr-summit">
      <div class="pr-head"><h1 tabindex="-1">Přehled</h1>
        ${nav('Kalendář návyků','calendar-days',()=>this.go('habits'))}
        ${nav('Nastavení','settings',v.goPlan)}
      </div>
      <button class="pr-streak" onClick=${()=>this.show('streak')}>
        <span class="pr-big">${v.streak}</span><span>${icon('flame',26)}<b>${v.streakTxt} v řadě</b></span>
      </button>
      <button class="pr-best" onClick=${()=>this.show('streak')}>${icon('trophy',17)}
        ${v.best?'Nejdelší série · '+title(v.best):'Denní cíl · '+v.goalN+' z '+v.totalN+' návyků'}</button>
    </div>
    <div class="pr-inside pr-home">${this.week(v)}${this.periods()}
      <button class="pr-story" onClick=${()=>this.show('story')} aria-haspopup="dialog">
        <strong>${icon('sparkles',19)}${v.span===7?'Týden v kostce':'Posledních '+v.span+' dní'}${edge()}</strong>
        <span>${summary}</span>
      </button>
      <button class="pr-trend pr-fit" onClick=${()=>this.go('training')}>
        <span class="pr-mini">${icon('dumbbell',20)}Tréninky</span>
        <strong>${p.runs.length}<em>${compare?relative(p.runs.length-q.runs.length):'dokončeno'}</em></strong>
        ${spark(p.runs)}${edge()}
      </button>
      <button class="pr-trend pr-regular" onClick=${()=>this.go('habits')}>
        <span class="pr-mini">${icon('circle-check',20)}Návyky</span>
        <strong>${p.pct??'–'}${p.pct!=null&&html`<span> %</span>`}
          <em>${compare?signed(delta)+' p. b.':p.max?p.done+' z '+p.max:'Zatím bez dat'}</em></strong>
        ${bars(p.rows)}${edge()}
      </button>
    </div>`;
  }
  records(){
    const records=this.props.v.progress.records;
    return records.map((r,k)=>html`<button class="pr-item" disabled=${!r} onClick=${()=>this.show('run',r)}>
      <span class="pr-badge" style=${{'--col':palette[k]}}>${icon('trophy',19)}</span>
      <div class="pr-grow">${exercises[k]}<small>${r?stamp(r)+' · '+r.rounds+' kola':'Zatím bez výkonu'}</small></div>
      <b>${value(r?.totals[k],k)}</b>${r&&edge()}</button>`);
  }
  training(v,{p}){
    return html`<div class="pr-hero pr-athlete">
      <div class="pr-head">${this.back()}${nav('Historie tréninků','history',()=>this.show('history'))}</div>
      <h1 tabindex="-1">Tréninky</h1><button class="pr-count" onClick=${()=>this.show('history')}>
      <span class="pr-big">${p.runs.length}</span><span>${icon('clock-3',18)}${duration(p.seconds)}</span></button>
    </div>
    <div class="pr-inside pr-workout">
      ${this.periods()}
      <${Chart} key=${v.span} period=${p} train=${v.goTrenink} show=${(t,r)=>this.show(t,r)}/>
      <button class="pr-heading pr-records" onClick=${()=>this.show('records')}><h2>Osobní rekordy</h2>${edge()}</button>
      ${this.records()}
    </div>`;
  }
  calendar(v){
    const {month}=this.state,m=v.progress.month(month);
    return html`<div class="pr-row pr-cal-heading">
      <button onClick=${()=>this.show('month',m)} aria-label=${'Souhrn za měsíc '+m.title}><h2>${m.title}</h2>${edge()}</button>
      <button aria-label="Předchozí měsíc" disabled=${!m.earlier} onClick=${()=>this.setState({month:month-1})}>${icon('chevron-left',21)}</button>
      <button aria-label="Další měsíc" disabled=${!m.later} onClick=${()=>this.setState({month:month+1})}>${icon('chevron-right',21)}</button>
    </div>
    <div class="pr-calendar">
      ${days.map(d=>html`<small>${d}</small>`)}
      ${Array.from({length:m.lead},()=>html`<span/>`)}
      ${m.days.map(d=>html`<button aria-label=${label(d)} disabled=${d.i>0} aria-current=${d.i===0?'date':null}
       onClick=${()=>this.show('day',d)}
       class=${(d.i===0?'pr-current ':'')+(d.i>0?'pr-future':d.active?'pr-c'+Math.max(0,d.score-v.goalN+2):'pr-none')}>
        <span>${d.date.getDate()}</span>${d.runs.length>0&&html`<i aria-hidden="true"/>`}
      </button>`)}
    </div>
    <div class="pr-key"><span>Méně</span>${[0,1,2,3,4].map(n=>html`<i class=${'pr-c'+n}/>`)}<span>Více</span></div>`;
  }
  habits(v,{p,delta}){
    const {sort}=this.state;
    const order=p.habits.map((h,k)=>({...h,k})).sort((a,b)=>sort*(a.count-b.count));
    return html`<div class="pr-hero pr-lake">
      <div class="pr-head">${this.back()}${nav('Jak se počítají návyky','info',()=>this.show('habits'))}</div>
      <h1 tabindex="-1">Návyky</h1>
      <button class="pr-score" onClick=${()=>this.show('habits')}><b>${p.max?html`${p.done} <em>z ${p.max}</em>`:'–'}</b>
        <small>${delta==null?p.max?'Za '+title(p.rows.length):'Zatím bez záznamů':delta===0?'Stejně jako minule':html`${icon(delta>0?'arrow-up-right':'arrow-down-right',18)}${Math.abs(delta)} p. b. oproti minule`}</small></button>
      <button class="pr-halo" onClick=${()=>this.show('habits')} aria-label=${'Splněno '+pctText(p.pct)}>
        <svg viewBox="0 0 118 118" aria-hidden="true">
          <circle cx="59" cy="59" r="56" fill="none" stroke="#fff9" stroke-width="3" pathLength="120" stroke-dasharray=".46 1.54"/>
          <circle cx="59" cy="59" r="45" fill="none" stroke="#fefbfa30" stroke-width="10"/>
          ${!!p.pct&&html`<circle cx="59" cy="59" r="45" fill="none" stroke="#ffc37c" stroke-linecap="round" stroke-width="10"
            pathLength="100" stroke-dasharray=${p.pct+' 100'} transform="rotate(-90 59 59)"/>`}
        </svg><b>${p.pct??'–'}${p.pct!=null&&html`<span>%</span>`}</b>
      </button>
    </div>
    <div class="pr-inside pr-routines">${this.periods()}${this.calendar(v)}
      <div class="pr-row pr-heading pr-ranks"><h2>Podle návyků</h2>
      <button onClick=${()=>this.setState({sort:-sort})}>${sort===1?'Od nejslabších':'Od nejsilnějších'}${icon('arrow-up-down',16)}</button></div>
      ${order.map(({id,name,k,count})=>html`<button class="pr-item pr-hrow" key=${id} onClick=${()=>this.show('habit',id)} style=${{'--col':colors[k]}}>
        <span class="pr-badge">${icon(this.props.icons[id],21)}</span>
        <div class="pr-grow">${name}<div class="pr-meter"><div style=${{width:(percent(count,p.rows.length)||0)+'%'}}/></div></div>
        <b>${p.max?count:'–'}${p.max>0&&html`<em>/${p.rows.length}</em>`}</b>${edge()}
      </button>`)}
    </div>`;
  }

  runLink(r){
    return html`<button class="pr-link" onClick=${()=>this.show('run',r)}>
      ${full(r)}<b>${r.rounds} kola · ${clock(r.run.sec)}</b>${edge()}</button>`;
  }
  content(v,period,type,arg){
    const {p,q,compare,delta}=period;
    const goal='Do série se počítá den, kdy splníš alespoň '+v.goalN+' z '+v.totalN+' návyků.';
    const action=(n,text)=>html`<button class="primary am-gold" onClick=${()=>this.go(n)}>${text}</button>`;
    const daysText=p.max?interval(p.rows[0],p.end):'Zatím bez záznamů';
    const dayLink=d=>html`<button class="pr-link" onClick=${()=>this.show('day',d)}>${full(d)}<b>${edge()}</b></button>`;
    switch(type){
      case 'day':{
        const d=arg;
        return [full(d),!d.active?html`<p>Pro tento den zatím nejsou žádné záznamy.</p>`:html`
          ${tag('circle-check',d.score+' z '+v.totalN+' návyků · '+(d.met?'Den v cíli':d.i===0?'Dnes ještě zbývá '+(v.goalN-d.score)+' do cíle':'Pod cílem'))}
          ${d.runs.map(r=>this.runLink(r))}
          ${d.habits.map(h=>html`<div class=${'pr-simple'+(h.done?'':' pr-off')}>
            ${icon(this.props.icons[h.id],18)}${h.name}<b>${icon(h.done?'check':'minus',19)}
            <span class="pr-sr">${h.done?'splněno':'nesplněno'}</span></b></div>`)}
          ${!d.runs.length&&d.habits.some(h=>h.id==='trenink'&&h.done)&&html`<p>Trénink je odškrtnutý jako návyk. V historii chybí dokončená sestava.</p>`}`];
      }
      case 'run':{
        const r=arg,bests=exercises.filter((_,k)=>v.progress.records[k]===r);
        const effort={easy:'Lehké',ok:'Akorát',hard:'Těžké'}[r.run.effort];
        return ['Ranní okruh',html`${tag('dumbbell',detailDate(r)+' · '+clock(r.run.sec))}
          <table><thead><tr><th>Cvik</th>${r.sets[0].map((_,i)=>html`<th>${i+1}.</th>`)}<th>Celkem</th></tr></thead>
          <tbody>${r.sets.map((row,k)=>html`<tr><th>${exercises[k]}</th>
            ${row.map(n=>html`<td>${n==null?'–':n+(k===2?' s':'')}</td>`)}<th>${value(r.totals[k],k)}</th></tr>`)}</tbody></table>
          ${bests.length>0&&tag('trophy','Nejlepší výkon · '+bests.join(', ').toLowerCase())}
          ${list('Cíl dřepů a kliků',r.goals[0]+' / '+r.goals[1])}
          ${effort&&list('Náročnost',effort)}
          <p>${r.totals[2]==null?'U tohoto tréninku není čas planku úplný. Do grafu výdrže se nezapočítá.':'Čas planku je součet výdrží bez přestávek.'}</p>`];
      }
      case 'history':return ['Historie tréninků',html`${tag('clock-3',interval(p.start,p.end)+' · '+duration(p.seconds))}
        ${p.runs.length?p.runs.slice().reverse().map(r=>this.runLink(r)):html`<p>V tomto období zatím žádný dokončený trénink nemáš.</p>`}`];
      case 'records':return ['Osobní rekordy',html`<p>Nejvyšší součet za celý trénink v uložené historii. Klepnutím na rekord otevřeš jednotlivá kola.</p>${this.records()}`];
      case 'habits':return ['Plnění návyků',html`${tag('calendar-days',daysText)}
        ${list('Splněné návyky',p.max?p.done+' z '+p.max:'–')}${list('Dny v cíli',p.max?p.goals+' z '+p.rows.length:'–')}
        ${list('Toto období',pctText(p.pct))}
        ${compare&&html`${list('Předchozích '+v.span+' dní',pctText(q.pct))}${list('Rozdíl',signed(delta)+' p. b.')}`}
        <p>${goal} Počítáme od prvního záznamu včetně dneška. Rozdíl v procentních bodech ukážeme po dvou celých obdobích.</p>
        <p>Světlejší barva v kalendáři znamená víc splněných návyků. Tečka označuje dokončený trénink.</p>`];
      case 'streak':return ['Tvoje série',html`${tag('flame',title(v.streak)+' v řadě')}
        ${v.streak>0&&list('Od',stamp(v.progress.day((v.progress.day(0).met?1:0)-v.streak)))}
        ${list('Nejdelší série',title(v.best))}
        ${v.best>v.streak&&list('K vyrovnání rekordu',title(v.best-v.streak))}
        <p>${goal} Pokud dnes ještě nemáš splněno, série do konce dne zůstává stejná.</p>
        ${action('habits','Přejít na návyky')}`];
      case 'month':return [arg.title,html`${compareSection({p:arg.stats})}<p>${goal}</p>`];
      case 'story':{
        const stats=changes(p.runs).filter(Boolean);
        return [compare?'Srovnání období':'Tvoje výsledky',html`
          ${tag('sparkles',compare?interval(q.start,q.end)+' → '+interval(p.start,p.end):daysText)}
          <p>${period.summary}</p>${compareSection(period)}
          ${!compare&&html`<p>Srovnání doplníme, až bude v historii i předchozích ${v.span} dní.</p>`}
          ${stats.length>0&&html`<h4>První a poslední výkon</h4>
            ${stats.map(({k,count,from,to})=>list(exercises[k]+' · '+count+' kola',value(from,k)+' → '+value(to,k)))}`}
          <p>Počítáme jen dokončené sestavy. U každého cviku srovnáváme tréninky se stejným počtem kol.</p>
          ${action('training','Otevřít tréninky')}`];
      }
      case 'habit':{
        const h=p.habits.find(h=>h.id===arg),miss=p.rows.filter(d=>d.i<0&&!d.habits.find(h=>h.id===arg).done).reverse();
        const today=p.rows.at(-1)?.habits.find(h=>h.id===arg);
        return [h.name,html`${tag(this.props.icons[arg],daysText)}
          ${list('Dokončeno',p.max?h.count+' z '+p.rows.length:'–')}
          ${compare&&list('Předchozí období',q.habits.find(h=>h.id===arg).count+' z '+v.span)}
          ${today&&list('Dnes',today.done?'Splněno':'Ještě zbývá')}
          ${miss.length?html`<h4>Vynechané dny</h4>${miss.map(dayLink)}`:today?.done&&tag('check','Splněno každý den.')}`];
      }
    }
  }
  render({v},{stack}){
    const period=v.progress.period(v.span);
    const [heading,body]=stack.length?this.content(v,period,stack.at(-1).type,stack.at(-1).arg):[];
    return html`<section class="pr">
      <div key=${v.report} class="fade">${this[v.report](v,period)}</div>
      <dialog class="mixer pr-sheet" aria-labelledby="pr-title" ref=${el=>this.dialog=el}
        onClick=${e=>{if(e.target===e.currentTarget)e.target.close()}}
        onCancel=${e=>{if(stack.length>1){e.preventDefault();this.pop()}}}
        onClose=${()=>this.setState({stack:[]})}>
        <div class="mix-body">
          <header>${stack.length>1&&nav('Zpět','chevron-left',()=>this.pop())}
            <h2 tabindex="-1" id="pr-title">${heading}</h2>${nav('Zavřít','close',()=>this.dialog.close())}</header>
          ${body}
        </div>
      </dialog>
    </section>`;
  }
}
