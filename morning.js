// Samostatný průchod dnešním ránem. Motivace nepatří mezi počítané návyky.
import { toMin } from './plan.js';

export const steps = [
  { id:'voda', title:'Voda', icon:'droplet', minutes:1 },
  { id:'voice', title:'Motivace', icon:'audio-waveform', minutes:4 },
  { id:'trenink', title:'Ranní okruh', icon:'dumbbell' },
  { id:'dech1', title:'Ranní dech', icon:'wind', minutes:5 },
  { id:'napoj', title:'Teplý nápoj', icon:'coffee', minutes:5 }
];
export const at = m => Math.floor(m/60)%24+':'+String(m%60).padStart(2,'0');
export const completed = (step,done,flow) => step.id==='voice' ? !!flow?.heard : !!done[step.id];
export function pending(done,flow,from=0) {
  const pos=steps.findIndex((step,i)=>i>=from && !completed(step,done,flow));
  return pos<0 ? steps.length : pos;
}
export function todayFlow(flow,day) {
  if (flow?.day!==day || !Number.isInteger(flow.start) || flow.start<0 || flow.start>=1440 ||
      !Number.isInteger(flow.step) || flow.step<0 || flow.step>steps.length) return null;
  return {day, start:flow.start, step:flow.step, heard:flow.heard===true,
    began:Number.isFinite(flow.began)?flow.began:0, ended:Number.isFinite(flow.ended)?flow.ended:0,
    speech:Number.isFinite(flow.speech)&&flow.speech>0&&flow.speech<240?flow.speech:0,
    breath:Number.isFinite(flow.breath)&&flow.breath>0&&flow.breath<300?flow.breath:0,
    workout:flow.workout};
}
export function workoutResume(saved,level,plan) {
  if (saved?.level!==level || !Number.isInteger(saved.i) || !plan[saved.i] ||
    !Number.isFinite(saved.ms) || saved.ms<0 || saved.ms>86400000 ||
    !Number.isFinite(saved.left) || saved.left<0 || saved.left>86400000 ||
    !Number.isInteger(saved.reps) || saved.reps<0 || saved.reps>9999) return null;
  const log={};
  for (const step of plan.slice(0,saved.i)) if (step.kind==='reps') {
    const key=step.n+'-'+step.round, value=saved.log?.[key];
    if (!Number.isInteger(value) || value<0 || value>9999) return null;
    log[key]=value;
  }
  return {...saved,log};
}
export function morningPlan(habits, start, training, done={}, flow=null) {
  const original=toMin(habits.find(([id])=>id==='voda')[1]);
  const breakfast=habits.find(([id])=>id==='snidane')[1];
  let end=start;
  const rows=steps.map(step=>{
    const time=end;
    end+=step.minutes??training;
    return {...step, time:at(time), done:completed(step,done,flow)};
  });
  return {rows, original, breakfast, start, end, duration:end-start,
    count:rows.filter(r=>r.done).length, delta:start-original};
}
// Změna se projeví jen v dnešní časové ose. Pevné body a export zůstávají beze změny.
export function adjusted(habits,plan) {
  return habits.map(([id,t,n])=>[id,plan.rows.find(row=>row.id===id)?.time??t,n])
    .sort((a,b)=>toMin(a[1])-toMin(b[1]));
}
