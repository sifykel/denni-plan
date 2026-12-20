import { basePlan, readPlan, recommend, completed, records, advice, levels, exercises, seriesOf } from './training.js';
import { workoutResume } from './morning.js';

// Jedna rozpracovaná sestava pro všechny vstupy (Dnes, Trénink a vedené ráno).
// Rozvrh zůstane zmrazený až do dokončení. Rozpracovaná série není položka historie.
export class Workout {
  constructor(app) {
    this.app=app;
    let data;
    try { data=JSON.parse(app.store.getItem('dp-workout')); } catch {}
    const {day,level}=app.state;
    const valid=p=>p?.level===level?readPlan(p):null;
    this.custom=valid(data?.custom);
    if (this.custom?.mode!=='custom') this.custom=null;
    const today=data?.day===day;
    this.choice=today?valid(data.choice):null;
    // v30 ukládala rozpracované série jen do vedeného rána.
    const old=app.am.flow?.workout;
    const snapshot=today?data.resume:old;
    const plan=valid(snapshot?.plan) || (snapshot===old && old?basePlan(level):null);
    if (plan) {
      const steps=app.plan(level,plan);
      const resume=workoutResume(snapshot,level,steps);
      if (resume) {
        const spent=Number.isFinite(resume.spent)&&resume.spent>=0&&resume.spent<=resume.ms?resume.spent:0;
        for (const step of steps.slice(0,resume.i)) if (step.fig==='plank') {
          const key='Plank-'+step.round, value=snapshot.log?.[key];
          if (Number.isInteger(value)&&value>=0&&value<=86400) resume.log[key]=value;
        }
        this.resume={...resume,spent,plan};
      }
    }
    if (old) {delete app.am.flow.workout;this.persist()}
  }
  resetDay() {
    this.resume=this.choice=this.active=this.finished=null;
    this.memo=null;
  }
  persist() {
    const {app,choice,resume,custom}=this;
    app.store.setItem('dp-workout',JSON.stringify({day:app.state.day,choice,resume,custom}));
  }
  get proposal() {
    const a=this.app,{level,day}=a.state;
    const key=[level,day,a.logVer].join('/');
    if (this.memo?.key!==key) {
      const today=a.iso(new Date());
      const history=a.loadLog().filter(x=>x.date<today);
      this.memo={key,...recommend(history,level)};
    }
    return this.memo;
  }
  get current() {
    if (this.active||this.resume||this.choice) return this.active||this.resume?.plan||this.choice;
    const next=this.proposal;
    return next.light?basePlan(this.app.state.level,'light'):next.plan;
  }
  select(plan) {
    if (this.active || !readPlan(plan)) return;
    if (this.resume && plan.mode===this.resume.plan.mode && plan.level===this.resume.plan.level &&
        JSON.stringify(plan.targets)===JSON.stringify(this.resume.plan.targets)) return;
    if (this.resume && !window.confirm('Změnit plán a zahodit rozpracovaný trénink? Dokončené tréninky zůstanou uložené.')) return;
    this.resume=null;
    this.choice=plan;
    if (plan.mode==='custom') this.custom=plan;
    this.persist();
    this.app.saveCfg({level:plan.level});
  }
  checkpoint(force=false) {
    const a=this.app,s=a.state;
    if (!this.active || !s.pOn || s.pDone || a.saved) return;
    const i=s.pIdx, prev=this.resume, now=Date.now(), ms=Math.max(0,a.pElapsed(now));
    if (!force && prev?.i===i && prev.reps===s.reps && Math.abs(ms-prev.ms)<5000) return;
    const left=a.pEnd==null ? a.pRem||0 : Math.max(0,a.pEnd-now);
    this.resume={i,ms,left,reps:s.reps,level:s.level,log:s.log,plan:this.active,spent:Math.max(0,ms-a.poseStart)};
    this.persist();
  }
  leave() {
    this.checkpoint(true);
    this.active=null;
  }
  discard() {
    this.active=this.resume=null;
    this.persist();
  }
  finish(run) {
    this.finished=run;
    this.resume=null;
    this.persist();
  }
  rate(t,effort) {
    const a=this.app, log=a.loadLog();
    const run=log.find(x=>x.t===t && completed(x));
    if (!run || !['easy','ok','hard'].includes(effort)) return;
    run.effort=effort;
    a.store.setItem('dp-log',JSON.stringify(log));
    if (this.finished?.t===t) this.finished=run;
    a.logVer++;
    a.setState({});
  }
  recap(run,log) {
    if (!run) return null;
    return {run,values:exercises.map((_,i)=>seriesOf(run,i)),records:records(log,run),
      advice:advice(log.filter(x=>x.t<=run.t),run),rate:effort=>this.rate(run.t,effort)};
  }
  model(log,steps,cur) {
    const a=this.app,s=a.state, p=this.current, last=log.at(-1), next=this.proposal;
    const comparable=log.findLast(run=>run.lvl===s.level && (run.plan?.mode??'auto')===p.mode);
    const before=comparable?.sets[cur.n+'-'+cur.round];
    const resume=this.resume && !s.pOn ? steps[this.resume.i] : null;
    const latest=last?.date===a.iso(new Date())?last:null;
    const review=s.pOn?(s.pDone?this.finished:null):latest;
    return {p,next,custom:this.custom,previous:before,select:plan=>this.select(plan),
      resume,elapsed:this.resume?.ms,discard:()=>{
        if(window.confirm('Zahodit rozpracovaný trénink?')) {this.discard();a.setState({})}
      },
      report:review&&(s.pDone||s.tab==='trenink'||s.recap)?this.recap(review,log):null,
      modes:['Doporučený','Lehčí','Vlastní'].map((n,i)=>({
        n,pressed:String(p.mode===['auto','light','custom'][i]),
        pick:()=>this.select(i===0?next.plan:basePlan(s.level,'light'))
      })),
      levelOptions:Object.keys(levels).map(Number)};
  }
}
