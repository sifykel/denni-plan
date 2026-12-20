import assert from 'node:assert/strict';
import { template, toMin } from '../plan.js';
import { adjusted, morningPlan, pending, steps, todayFlow, workoutResume } from '../morning.js';
import { GuidedMorning } from '../guided.js';

const {habits}=template();
for (const base of Object.values(habits)) {
  const before=structuredClone(base);
  const original=toMin(base[0][1]);
  for (const delta of [-15, 0, 25, 75]) {
    const start=original+delta;
    const plan=morningPlan(base,start,10);
    assert.equal(plan.delta,delta);
    assert.equal(plan.duration,25);
    assert.deepEqual(plan.rows.map(r=>toMin(r.time)-start),[0,1,5,15,20]);
    const shifted=adjusted(base,plan);
    assert.equal(shifted.length,base.length);
    assert.ok(!shifted.some(([id])=>id==='voice'));
    for (const [i,[id,t]] of shifted.entries()) {
      if (i) assert.ok(toMin(t)>=toMin(shifted[i-1][1]));
      const expected=plan.rows.find(r=>r.id===id)?.time ?? base.find(r=>r[0]===id)[1];
      assert.equal(t,expected);
    }
    assert.deepEqual(base,before);
  }
  assert.equal(morningPlan(base,original,13).duration,28);
}

const done={voda:true,trenink:true,dech1:true,napoj:true};
assert.equal(pending(done,{}),1);
assert.equal(pending(done,{heard:true}),steps.length);
assert.equal(pending({voda:true},null,2),2);
assert.equal(morningPlan(habits.prace,420,10,done).count,4);
assert.equal(morningPlan(habits.prace,420,10,done,{heard:true}).count,5);
const flow={day:'today',start:420,step:1,began:1,speech:113};
assert.equal(todayFlow(flow,'tomorrow'),null);
assert.equal(todayFlow({...flow,start:1440},'today'),null);
assert.equal(todayFlow({...flow,step:6},'today'),null);
assert.equal(todayFlow({...flow,speech:Infinity},'today').speech,0);
assert.equal(todayFlow({...flow,breath:-1},'today').breath,0);
assert.equal(todayFlow(flow,'today').speech,113);

const plan=[{kind:'reps',n:'Dřepy',round:1},{kind:'time',d:30}];
const saved={level:1,i:1,ms:60000,left:9000,reps:0,log:{'Dřepy-1':13}};
assert.deepEqual(workoutResume(saved,1,plan),saved);
assert.equal(workoutResume(saved,2,plan),null);
for (const patch of [{i:2},{i:-1},{log:{}},{ms:NaN},{left:-1},{reps:-1}])
  assert.equal(workoutResume({...saved,...patch},1,plan),null);

// Přepnutí režimu nesmí zrušit uložený postup ani přepsat šablonu.
const app={
  state:{day:'today',level:1,min:430,done:{}},
  habitsFor:()=>habits.prace, plan:()=>[{d:600}],
  key:()=> 'today',nowMin(){return this.state.min},
  saveCfg(){}, scrollContentTop(){}, setState(patch){Object.assign(this.state,patch)}
};
const am=new GuidedMorning(app,null,'today');
assert.ok(am.model.show);
am.open(460);
assert.ok(am.model.later);
assert.equal(am.model.schedule[0][1],'7:40');
am.model.open();
assert.equal(am.id,'voda');
assert.equal(am.flow.start,430);
am.model.skip();
assert.equal(am.id,'voice');
assert.deepEqual(app.state.done,{});
am.position(83.7);
am.leave();
am.model.classic();
assert.ok(!am.model.show);
am.model.reveal();
assert.ok(am.model.ready);
assert.equal(am.model.audioFrom,83);
am.model.reset();
assert.deepEqual(am.model.schedule,habits.prace);
am.open(470);
app.state.min=1439;
am.model.reveal();
assert.ok(!am.model.show);
assert.deepEqual(am.model.schedule,habits.prace);
console.log('PASS morning schedule, fixed habits, progress, skip, resume and day boundaries');
