import assert from 'node:assert/strict';
import {basePlan,readPlan,readLog,recommend,records,monthlyCount,advice,completed} from '../training.js';
import {App} from '../app.js';
import {template} from '../plan.js';

const sample=(day,pu=8,pl=30)=>({date:'2026-03-'+day,t:day,lvl:1,done:true,
  sets:{'Dřepy-1':12,'Dřepy-2':12,'Dřepy-3':12,'Kliky-1':8,'Kliky-2':8,'Kliky-3':pu,
    'Plank-1':30,'Plank-2':30,'Plank-3':pl}});
const first=sample(11,7,25), second=sample(12);
const history=[first,second];
const next=recommend(history,1).plan;
assert.deepEqual(next.targets,[[12,12,13],[8,8,8],[30,30,30]]);
assert.equal(monthlyCount([...history,{...first,done:false},null].filter(Boolean),'2026-03'),2);
assert.equal(monthlyCount([first,second,{...second,t:13}],'2026-03'),3);
assert.deepEqual(recommend([second,second],1).plan,basePlan(1));
assert.deepEqual(recommend([first,{...second,done:false}],1).plan,basePlan(1));
assert.deepEqual(recommend(history,2).plan,basePlan(2));
const third={...sample(13),plan:next,effort:'ok'};third.sets['Dřepy-3']=13;
// Při nesplněných dřepech a klicích může přidat jen plank.
const plankOnly=[sample(11,7),sample(12,7)];
for(const run of plankOnly)run.sets['Dřepy-3']=11;
const extra=recommend(plankOnly,1).plan;
assert.deepEqual(extra.targets,[[12,12,12],[8,8,8],[30,30,35]]);
const held={...sample(13,8,35),plan:extra,effort:'ok'};
assert.match(advice([...plankOnly,held],held),/30 · 30 · 35 s/);
delete plankOnly[1].sets['Plank-2'];
assert.deepEqual(recommend(plankOnly,1).plan,basePlan(1));
const log=[...history,third];
assert.deepEqual(records(log,third),[{i:0,name:'Dřepy',delta:1}]);
assert.deepEqual(recommend(log,1).plan,next);
assert.match(advice(log,third),/12 · 12 · 13/);
third.effort='easy';
assert.deepEqual(recommend(log,1).plan.targets[1],[8,8,9]);
assert.match(advice(log,third),/8 · 8 · 9/);
third.effort='hard';
assert.ok(recommend(log,1).light);
assert.deepEqual(recommend([...log,{...sample(14),plan:basePlan(1,'light')}],1).plan,next);
assert.deepEqual(next.targets[0],[12,12,13]); // žádné úpravy původního záznamu
assert.deepEqual(readLog('bad'),[]);
assert.equal(readPlan({...next,targets:[[1],[2],[3]]}),null);
assert.equal(readPlan({...next,targets:[[12,-1,12],[8,8,8],[30,30,30]]}),null);
assert.ok(!completed({...second,sets:{}}));
const old=sample(11);
delete old.sets['Plank-3'];
assert.ok(completed(old));
assert.deepEqual(records([old,second],second),[]);
assert.equal(readLog(JSON.stringify(log)).at(-1).effort,'hard');

// Simulované hodiny, žádné osobní údaje ani přístup k úložišti zařízení.
const ActualDate=Date;let time=+new ActualDate(2026,2,14,7,0);
globalThis.Date=class extends ActualDate{constructor(...a){super(...(a.length?a:[time]))}static now(){return time}};
const data=new Map([['dp-plan',JSON.stringify(template())],['dp-log',JSON.stringify(history)]]);
const store={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),get length(){return data.size},key:i=>Array.from(data.keys())[i]};
function create(){
  const a=new App({store});
  a.fx=()=>{};
  a.setState=(patch,cb)=>{Object.assign(a.state,patch);cb?.()};
  return a;
}
let a=create();
a.setDone('trenink',true);
assert.equal(a.renderVals().trMonth,2);
assert.equal(a.stats().trainDays['2026-03-14'],undefined);
a.setDone('trenink',false);
a.startPlayerFn();
for(let i=0;i<4;i++)a.nextTimedStep();
a.renderVals().repPlus();
a.renderVals().logSet();a.renderVals().logSet();
assert.equal(a.renderVals().pName,'Plank');
time+=9000;a.setRun(false);a.work.leave();
time+=3600000;
a=create();assert.equal(a.renderVals().coach.resume.n,'Plank');
a.startPlayerFn();assert.equal(a.state.pLeft,21);assert.equal(a.state.log['Dřepy-1'],13);
time+=21000;a.tick();
assert.equal(a.state.log['Plank-1'],30);
assert.equal(a.pElapsed(),30000);
assert.equal(a.renderVals().coach.previous,undefined); // po planku už následuje pauza
a.nextTimedStep();
while(!a.state.pDone) {
  const v=a.renderVals();
  if (v.isReps)v.logSet();
  else if (v.pFig==='plank'){time+=7000;v.nextStep()}
  else v.nextStep();
}
assert.equal(a.loadLog().length,3);assert.equal(a.renderVals().trMonth,3);
assert.equal(a.loadLog().at(-1).sets['Plank-2'],7);
assert.equal(a.loadLog().at(-1).sets['Dřepy-3'],13);
a.enterStep(16);assert.equal(a.loadLog().length,3);
a.renderVals().coach.report.rate('hard');
a=create();assert.equal(a.loadLog().at(-1).effort,'hard');assert.ok(!a.work.resume);
a.work.select(basePlan(1,'light'));
assert.equal(a.renderVals().roundsN,2);assert.equal(a.plan(1).length,12);
time+=86400000;a.syncDay();assert.equal(a.work.current.mode,'light');
const saved={i:5,ms:70000,left:0,reps:9,level:1,log:{'Dřepy-1':11}};
data.set('dp-settings',JSON.stringify({guided:{day:a.state.day,step:2,start:400,began:1,workout:saved}}));
a=create();assert.equal(a.work.resume.log['Dřepy-1'],11);assert.equal(a.work.current.mode,'auto');
a.work.select(basePlan(1));assert.ok(a.work.resume); // stejný výběr rozpracovaný trénink nezahodí
time+=86400000;a.syncDay();assert.ok(!a.work.resume);
a.work.select(basePlan(1,'light'));a.startPlayerFn();
for(let i=0;i<4;i++)a.nextTimedStep();
a.renderVals().logSet();a.renderVals().logSet();
a.adjust(15);
time+=45060;a.tick();
assert.equal(a.state.log['Plank-1'],45);
a.nextTimedStep();a.renderVals().logSet();a.renderVals().logSet();
a.adjust(-15);
time+=15055;a.tick();
assert.equal(a.state.log['Plank-2'],15);
a.nextTimedStep();
a.setState({tab:'prehled'});
const sessions=a.renderVals().progress.period(7).p.runs;
assert.equal(sessions.at(-1).goals[0],24);
assert.equal(sessions[2].goals[0],37);
globalThis.Date=ActualDate;
console.log('PASS v31 · samostatné cíle, historie, skutečný čas planku, pauza, hodnocení a obnova z v30');
