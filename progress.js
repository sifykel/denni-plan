import {completed, seriesOf, targetsOf, sum} from './training.js';

// Počítej místní kalendářní dny, i když se mezi nimi mění letní čas.
const ordinal=d=>Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/86400000;
function parsed(text) {
  const match=/^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  if (!match) return null;
  const [y,m,d]=match.slice(1).map(Number);
  const date=new Date(y,m-1,d,12);
  return date.getFullYear()===y && date.getMonth()===m-1 && date.getDate()===d ? date : null;
}
const names='Neděle Pondělí Úterý Středa Čtvrtek Pátek Sobota'.split(' ');
const months='Leden Únor Březen Duben Květen Červen Červenec Srpen Září Říjen Listopad Prosinec'.split(' ');
const gen='ledna února března dubna května června července srpna září října listopadu prosince'.split(' ');
export const stamp=d=>d.date.getDate()+'. '+(d.date.getMonth()+1)+'.';
export const full=d=>names[d.date.getDay()]+' '+d.date.getDate()+'. '+gen[d.date.getMonth()];
export const interval=(a,b)=>a===b?stamp(a):(a.date.getMonth()===b.date.getMonth()?a.date.getDate()+'.–'+stamp(b):stamp(a)+' – '+stamp(b));
export const plural=(n,one,two,many)=>n+' '+(n===1?one:n>=2&&n<=4?two:many);
export const clock=s=>Math.floor(Math.round(s)/60)+':'+String(Math.round(s)%60).padStart(2,'0');
export const signed=n=>n>0?'+'+n:n<0?'−'+(-n):'0';
export const percent=(n,max)=>max?Math.round(n/max*100):null;

function session(run,date) {
  const plan=targetsOf(run);
  const sets=plan.map((_,k)=>seriesOf(run,k));
  return {date,t:run.t,rounds:plan[0].length,sets,goals:plan.map(sum),run,
    totals:sets.map(row=>row.every(Number.isInteger)?sum(row):null)};
}

// V grafu se mění počet kol jen výslovnou volbou. Chybějící výdrž není 0 s.
export function comparable(runs,k,rounds) {
  const measured=runs.filter(r=>r.totals[k]!=null);
  const groups=[...new Set(measured.map(r=>r.rounds))].sort((a,b)=>a-b);
  const count=groups.includes(rounds)?rounds:measured.at(-1)?.rounds;
  return {groups,count,rows:measured.filter(r=>r.rounds===count)};
}

export class Progress {
  constructor(app,log,goal,today=new Date()) {
    this.app=app;
    this.today=today;
    this.days=new Map();
    this.windows=new Map();
    this.catalog=app.habitsFor(today).map(([id,,name])=>({id,name}));
    this.goal=Math.ceil(goal*this.catalog.length);
    this.byDay=new Map();
    const base=ordinal(today);
    this.first=Infinity;
    for(let i=0;i<app.store.length;i++){
      const key=app.store.key(i);
      if(!key?.startsWith('dp-done-'))continue;
      const date=parsed(key.slice(8));
      if(date && ordinal(date)<=base)this.first=Math.min(this.first,ordinal(date)-base);
    }
    const runs=[];
    for (const raw of log) {
      if(!completed(raw))continue;
      const date=parsed(raw.date);
      if(!date || ordinal(date)>base)continue;
      const i=ordinal(date)-base;
      this.first=Math.min(i,this.first);
      const r=session(raw,date);
      r.i=i;
      runs.push(r);
      if(!this.byDay.has(i))this.byDay.set(i,[]);
      this.byDay.get(i).push(r);
    }
    for (const group of this.byDay.values())group.sort((a,b)=>a.t-b.t);
    this.records=[0,1,2].map(k=>runs.reduce((best,r)=>
      r.totals[k]!=null && r.totals[k]>(best?.totals[k]??0)?r:best,null));
    this.week=Array.from({length:7},(_,i)=>this.day(i-(today.getDay()+6)%7));
  }
  day(i) {
    if(this.days.has(i))return this.days.get(i);
    const date=new Date(this.today.getFullYear(),this.today.getMonth(),this.today.getDate()+i,12);
    const active=i>=this.first && i<=0;
    const checks=!active?{}:i===0?this.app.state.done:this.app.loadDone(this.app.key(date));
    const habits=this.app.habitsFor(date).map(([id,,name])=>({id,name,done:!!checks[id]}));
    const score=habits.filter(h=>h.done).length;
    const row={i,date,active,habits,score,met:score>=this.goal,runs:this.byDay.get(i)||[]};
    this.days.set(i,row);
    return row;
  }
  range(start,end) {
    const rows=[];
    for(let i=Math.max(start,this.first);i<=Math.min(0,end);i++)rows.push(this.day(i));
    const runs=rows.flatMap(d=>d.runs);
    const done=sum(rows.map(d=>d.score)),max=rows.length*this.catalog.length;
    const totals=new Map(this.catalog.map(h=>[h.id,0]));
    for(const d of rows)for(const h of d.habits)if(h.done)totals.set(h.id,totals.get(h.id)+1);
    const habits=this.catalog.map(h=>({...h,count:totals.get(h.id)}));
    return {start:this.day(start),end:this.day(end),rows,runs,done,max,pct:percent(done,max),habits,
      goals:rows.filter(d=>d.met).length,seconds:sum(runs.map(r=>Math.round(r.run.sec)))};
  }
  period(span) {
    if(!this.windows.has(span)){
      const p=this.range(1-span,0),q=this.range(1-2*span,-span);
      const compare=q.rows.length===span;
      this.windows.set(span,{p,q,span,compare,summary:describe(p),delta:compare?p.pct-q.pct:null});
    }
    return this.windows.get(span);
  }
  month(offset) {
    const y=this.today.getFullYear(),m=this.today.getMonth()+offset;
    const start=new Date(y,m,1,12),last=new Date(y,m+1,0,12);
    const first=ordinal(start)-ordinal(this.today),end=first+last.getDate()-1;
    return {title:months[start.getMonth()]+' '+start.getFullYear(),lead:(start.getDay()+6)%7,
      earlier:this.first<first, later:offset<0,stats:this.range(first,Math.min(end,0)),
      days:Array.from({length:last.getDate()},(_,k)=>this.day(first+k))};
  }
}

// Porovnávej první a poslední měření stejného cviku ve stejně dlouhé sestavě.
export function changes(runs) {
  return [0,1,2].map(k=>{
    const {rows,count}=comparable(runs,k);
    if(rows.length<2)return null;
    const a=rows[0], b=rows.at(-1);
    return {a,b,count,from:a.totals[k],to:b.totals[k],k};
  });
}
function workoutLine(runs){
  const [squats,pushups,plank]=changes(runs);
  const items=[pushups,squats,plank].filter(Boolean);
  const item=items.find(x=>x.to>x.from) || items.find(x=>x.to!==x.from) || items[0];
  if(!item)return plural(runs.length,'dokončený trénink','dokončené tréninky','dokončených tréninků')+'.';
  const {a,b,count,k,from,to}=item;
  const start=k===2?'plank '+clock(from):k===1?plural(from,'klik','kliky','kliků'):plural(from,'dřep','dřepy','dřepů');
  const end=k===2?clock(to):to;
  if(a.i!==b.i && a.i>=-6){
    const when=['v neděli','v pondělí','v úterý','ve středu','ve čtvrtek','v pátek','v sobotu'];
    const first=when[a.date.getDay()],last=b.i===0?'dnes':when[b.date.getDay()];
    return first[0].toUpperCase()+first.slice(1)+' '+start+', '+last+' '+end+'.';
  }
  return 'Za '+count+' kola jsi dal nejdřív '+start+', naposledy '+end+'.';
}
function describe(p) {
  if(!p.rows.length)return 'Po prvním splněném návyku tu uvidíš, jak se ti daří.';
  const lead=p.runs.length?workoutLine(p.runs):'Zatím máš splněno '+p.done+' z '+p.max+' návyků.';
  if(p.rows.length===1)return lead+' Počítáme ode dne prvního záznamu.';
  // Dnešní večerní návyky nejsou ráno zmeškané.
  const finished=p.rows.slice(0,-1);
  const ranks=p.habits.map(h=>({...h,n:finished.filter(d=>d.habits.some(x=>x.id===h.id && x.done)).length}));
  const low=ranks.sort((a,b)=>a.n-b.n)[0];
  if(low.n===finished.length)return lead+' Všechny předchozí dny máš kompletní.';
  const label=low.name==='Dech 4–6'?'Večerní dech':low.name==='Dech 5–5'?'Ranní dech':low.name;
  const frequency=low.count+'× za '+plural(p.rows.length,'den','dny','dní');
  if(label.length>34)return lead+' Podívej se, které návyky nejčastěji vynecháváš.';
  if(label==='Večerní dech'||label==='Ranní dech')return lead+' '+label+' jsi stihl '+frequency+'.';
  return lead+' '+label+' · '+frequency+'.';
}
