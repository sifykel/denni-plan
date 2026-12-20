import assert from 'node:assert/strict';
import {App} from '../app.js';
import {basePlan,exercises,readLog} from '../training.js';
import {template} from '../plan.js';
import {Progress,changes,comparable,clock} from '../progress.js';

// Umělé záznamy v paměti. Dny se ukládají bez počátečních nul, tréninky v ISO.
const plan=template();
plan.habits.vikend.reverse();
const ids=plan.habits.prace.map(row=>row[0]);
const nChecks=n=>Object.fromEntries(ids.slice(0,n).map(id=>[id,true]));
const today=new Date(2026,2,30,7);
const date=(i,base=today)=>new Date(base.getFullYear(),base.getMonth(),base.getDate()+i,12);
function profile(days=[],log=[],base=today){
  const values=new Map([['dp-plan',JSON.stringify(plan)]]);
  const store={getItem:k=>values.get(k),get length(){return values.size},key:i=>Array.from(values.keys())[i]};
  const a=new App({store});
  for(const [i,n] of days)values.set(a.key(date(i,base)),JSON.stringify(nChecks(n)));
  a.state.done=a.loadDone(a.key(base));
  return new Progress(a,readLog(JSON.stringify(log)),.75,base);
}
function run(i,level=1,mode='auto',t=1){
  const p=basePlan(level,mode);
  const sets={};
  p.targets.forEach((row,k)=>row.forEach((value,j)=>sets[exercises[k]+'-'+(j+1)]=value));
  return {date:App.prototype.iso(date(i)),lvl:level,plan:p,t,sets,sec:600,done:true};
}
const empty=profile();
assert.equal(empty.month(0).earlier,false);
assert.equal(empty.period(7).p.pct,null);
assert.equal(empty.period(90).delta,null);
assert.equal(empty.period(7).p.max,0);
assert.deepEqual(empty.records,[null,null,null]);
assert.equal(empty.week[0].i,0);
assert.equal(empty.week.at(-1).active,false);
const first=profile([[0,9],[1,11]]);
assert.equal(first.period(7).p.pct,82);
assert.equal(first.period(7).p.max,11);
assert.equal(first.period(7).p.goals,1);
assert.equal(first.period(7).p.runs.length,0); // ručně odškrtnutý trénink
assert.equal(first.period(7).compare,false);

const gaps=profile([[-3,11],[-1,8],[0,9]]);
assert.equal(gaps.period(30).p.max,44);
assert.equal(gaps.period(30).p.goals,2);
assert.equal(gaps.day(-4).active,false);
assert.equal(gaps.day(-2).active,true);
assert.equal(gaps.day(-2).score,0);
assert.equal(gaps.period(7).p.habits.find(h=>h.id==='voda').count,3);
assert.equal(gaps.period(7).p.habits.find(h=>h.id==='dech2').count,1);
assert.equal(gaps.day(-1).date.getDate(),29);
assert.equal(gaps.day(-1).habits[0].id,'dech2');
assert.equal(gaps.day(0).habits[0].id,'voda');

const all=profile(Array.from({length:180},(_,j)=>[-j,j<7?11:9]));
for(const span of [7,30,90]){
  const win=all.period(span);
  assert.equal(win,all.period(span));
  assert.equal(win.compare,true);
  assert.equal(win.p.rows.length,span);
  assert.equal(win.q.max,11*span);
  assert.equal(win.p.start.i,win.q.end.i+1);
}
assert.equal(all.period(7).delta,18);
assert.equal(profile([[-12,11]]).period(7).delta,null);
assert.equal(all.month(0).stats.rows.length,30);
assert.equal(all.month(0).days.length,31);
assert.equal(all.month(-1).days.length,28);
assert.equal(all.month(-1).later,true);
assert.equal(all.month(-3).title,'Prosinec 2025');
assert.equal(profile([[-35,1]],[],new Date(2024,2,1)).month(-1).days.length,29);
assert.equal(profile([[-6,1]],[],new Date(2026,9,26)).period(7).p.rows.length,7);

const old=run(-5);delete old.plan;delete old.sets['Plank-2'];
const custom=run(-1,1,'custom',5);
custom.plan.targets[0][2]=14;
custom.sets['Dřepy-3']=15;
const later=run(-1,1,'auto',12);
const short=run(0,1,'light'),long=run(-9,3);
const ignored=[{...run(0),done:false},{...run(0),date:'2026-02-31'},run(1),{...run(0),sets:{}}];
const stats=profile([], [short,long,later,old,custom,...ignored]);
const p=stats.period(7).p;
assert.equal(p.runs.length,4);
assert.equal(p.seconds,2400);
assert.equal(stats.day(-1).runs.length,2);
assert.equal(p.runs[1].goals[0],38);
assert.equal(p.runs[1].totals[0],39);
assert.equal(p.runs[0].totals[2],null);
assert.equal(clock(p.runs[2].totals[2]),'1:30');
assert.deepEqual(stats.records.map((r,k)=>r.totals[k]),[80,52,200]);
assert.equal(profile([], [old]).records[2],null);
assert.deepEqual(comparable(stats.period(30).p.runs,0).groups,[2,3,4]);
assert.equal(comparable(p.runs,0).rows.length,1);
assert.equal(comparable(p.runs,0,3).rows.length,3);
assert.equal(comparable(p.runs,2,3).rows.length,2);
assert.equal(changes(p.runs)[0],null);
const diff=changes(p.runs.slice(0,2))[0];
assert.deepEqual([diff.count,diff.from,diff.to],[3,36,39]);
assert.equal(changes(p.runs.slice(0,2))[2],null);
assert.equal(stats.month(0).stats.runs.length,5);
console.log('PASS v32 · local dates, history gaps, habit IDs, comparisons, records, goals & missing holds');
