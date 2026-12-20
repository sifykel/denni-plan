import { steps, adjusted, todayFlow, pending, workoutResume, morningPlan } from './morning.js';

// Stav postupu patří k místnímu šifrovanému profilu. Po novém odemčení nic
// samo nehraje. Pokračování vyžaduje klepnutí, stejně jako první start.
export class GuidedMorning {
  constructor(app, saved, day) {
    this.app=app;
    this.flow=todayFlow(saved,day);
  }
  save(patch) {
    this.flow=patch ? {...this.flow,...patch} : null;
    this.app.saveCfg({});
  }
  resetDay() {
    this.flow=null;
    this.previousBreath=null;
  }
  get active() { return this.app.state.guiding && this.flow?.step<steps.length; }
  get id() { return this.active ? steps[this.flow.step].id : null; }
  plan(start) {
    const a=this.app, s=a.state;
    const workout=a.plan(s.level).reduce((sum,x)=>sum+(x.d||45),0);
    return morningPlan(a.habitsFor(new Date()),start,Math.round(workout/60),s.done,this.flow);
  }
  get model() {
    const a=this.app, s=a.state, f=this.flow;
    const plan=this.plan(f?.began ? f.start : Math.max(f?.start??0,s.min));
    const active=this.active, i=f?.step??0;
    const ready=!!f?.began && !f.ended;
    const later=!ready && !f?.ended && plan.start>s.min;
    const recap=s.recap && !!f?.ended;
    const show=!active && !recap && !s.classic && !f?.ended && (ready || plan.end<1440) &&
      (ready || !!f || s.forceMorning || (s.min>=300 && s.min<720 && plan.count<4));
    return {
      plan, active, show, ready, later, recap, i, id:this.id, now:s.min,
      schedule:f && (f.began || plan.end<1440) ? adjusted(a.habitsFor(new Date()),plan) : a.habitsFor(new Date()),
      next:steps[pending(s.done,f,i+1)], audioFrom:f?.speech||0,
      elapsed:f?.ended ? Math.max(0,Math.round((f.ended-f.began)/60000)) : 0,
      preview:t=>this.plan(t), open:t=>this.open(t), leave:()=>this.leave(),
      advance:()=>this.advance(i,true), skip:()=>this.advance(i,false),
      position:t=>this.position(t),
      classic:()=>a.setState({classic:true,recap:false,forceMorning:false,tab:'dnes'}),
      reveal:()=>{a.setState({classic:false,forceMorning:true,recap:!!f?.ended});a.scrollContentTop(true)},
      reset:()=>{ this.save(null); a.setState({classic:true,forceMorning:false,recap:false}); },
      retry:()=>{ this.save({step:0,ended:0}); this.enter(0); }
    };
  }
  open(time) {
    const a=this.app, s=a.state, now=a.nowMin();
    if (s.day!==a.key(new Date())) return a.syncDay();
    if (!this.flow?.began) {
      const start=time??now;
      if (!Number.isInteger(start)||start<0||this.plan(start).end>=1440) return;
      this.save({start,day:s.day,step:0,began:start>now?0:Date.now(),ended:0});
      if (start>now) return;
    }
    if (s.snd||s.bSound) a.audio();
    this.enter(this.flow.step);
  }
  enter(index) {
    const a=this.app, s=a.state;
    const i=pending(s.done,this.flow,index);
    if (i===steps.length) {
      this.save({step:i,ended:Date.now(),workout:null,breath:0,speech:0});
      a.setState({guiding:false,recap:true,tab:'dnes',pOn:false,pRun:false,closing:false});
      return;
    }
    this.save({step:i});
    const id=steps[i].id;
    a.setState({guiding:true,recap:false,tab:id==='dech1'?'dech':'dnes',
      pOn:false,pRun:false,closing:false,pDone:false});
    if (id==='trenink') {
      const prior=workoutResume(this.flow.workout,s.level,a.plan(s.level));
      a.startPlayerFn(prior);
    }
    if (id==='dech1') {
      this.previousBreath=s.bPaused ? {bPat:s.bPat,bPreview:s.bPreview,bPh:s.bPh,
        bPhLeft:s.bPhLeft,bLeft:s.bLeft,elapsed:a.bElapsed} : null;
      const elapsed=this.flow.breath||0;
      a.resetBreath('koh',false);
      a.bElapsed=elapsed;
      a.setState({bPaused:elapsed>0},()=>{
        if (this.id==='dech1' && !document.hidden) a.toggleBreath();
      });
    }
  }
  stopBreath() {
    const a=this.app;
    a.stopMixPreview();
    a.resetBreath('koh',false);
    if (this.previousBreath) {
      const {elapsed,...state}=this.previousBreath;
      a.bElapsed=elapsed;
      a.setState({...state,bPaused:true});
      this.previousBreath=null;
    }
  }
  position(t) {
    if (this.id==='voice' && Number.isFinite(t) && t>=0 && t<240 && this.flow.speech!==Math.floor(t))
      this.save({speech:Math.floor(t)});
  }
  checkpoint(force=false) {
    const a=this.app,s=a.state;
    if (this.id==='trenink' && s.pOn && !s.pDone) {
      const i=s.pIdx, prev=this.flow.workout;
      const ms=a.pElapsed();
      if (!force && prev?.i===i && prev.reps===s.reps && Math.abs(ms-prev.ms)<5000) return;
      const left=a.pEnd==null ? a.pRem||0 : Math.max(0,a.pEnd-Date.now());
      this.save({workout:{i,ms,left,reps:s.reps,level:s.level,log:s.log}});
    }
    if (this.id==='dech1') {
      const t=a.guide.session ? a.guide.elapsed() : a.bElapsed;
      if (t>0 && t<300 && (force || Math.abs(t-(this.flow.breath||0))>=5)) this.save({breath:t});
    }
  }
  leave() {
    const a=this.app;
    if (!this.active) return;
    this.checkpoint(true);
    if (this.id==='dech1') this.stopBreath();
    if (this.id==='trenink') { a.pEnd=a.pRem=a.elSince=null; }
    a.setState({guiding:false,tab:'dnes',classic:false,pOn:false,pRun:false,closing:false});
  }
  advance(i,complete) {
    const a=this.app, f=this.flow;
    if (!this.active || f.step!==i) return;
    if (f.day!==a.key(new Date())) return a.syncDay();
    const id=this.id;
    if (id==='dech1') this.stopBreath();
    if (id==='trenink') {
      if (!complete) a.saveSession(false);
      a.pEnd=a.pRem=a.elSince=null;
    }
    if (complete && (id==='voda'||id==='napoj') && !a.setDone(id,true)) a.fx('check');
    if (id==='voice') this.save({heard:complete,speech:0});
    if (id==='trenink') this.save({workout:null});
    if (id==='dech1') this.save({breath:0});
    this.enter(i+1);
  }
}
