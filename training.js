// Jediný předpis pro náhled, přehrávač i historii. Řádky jsou cviky, sloupce kola.
export const exercises=['Dřepy','Kliky','Plank'];
const what=['dřepů','kliků','planku'];
export const increments=[1,1,5];
export const levels={
  1:{r:3,sq:12,pu:8,pl:30,rest:45},
  2:{r:3,sq:15,pu:11,pl:40,rest:40},
  3:{r:4,sq:20,pu:13,pl:50,rest:30,slow:true}
};
export const sum=values=>values.reduce((a,b)=>a+b,0);
export const unit=(n,i)=>n+(i===2?' s':'');
export const sequence=(numbers,i)=>unit(numbers.join(' · '),i);
export function basePlan(level,mode='auto') {
  const {sq,pu,pl,r}=levels[level];
  const targets=[sq,pu,pl].map(n=>Array(mode==='light'?2:r).fill(n));
  return {level,mode,targets};
}
export function readPlan(p) {
  if (![1,2,3].includes(p?.level) || !['auto','light','custom'].includes(p.mode)) return null;
  const length=p.mode==='light'?2:levels[p.level].r;
  if (!Array.isArray(p.targets) || p.targets.length!==3 ||
    !p.targets.every((row,i)=>Array.isArray(row)&&row.length===length&&
      row.every(n=>Number.isInteger(n)&&n>=1&&n<=increments[i]*40))) return null;
  return {level:p.level,mode:p.mode,targets:p.targets.map(row=>row.slice())};
}
export function readLog(raw) {
  let data;
  try {data=JSON.parse(raw)} catch {return []}
  if (!Array.isArray(data)) return [];
  return data.filter(x=>x && typeof x.date==='string' && /^\d{4}-\d{2}-\d{2}$/.test(x.date))
    .map(x=>{
      const lvl=[1,2,3].includes(x.lvl)?x.lvl:1;
      const p=readPlan(x.plan), sets={};
      for (const [k,v] of Object.entries(x.sets||{})) {
        if (/^(Dřepy|Kliky|Plank)-[1-4]$/.test(k) && Number.isInteger(v) && v>=0 && v<=86400) sets[k]=v;
      }
      return {date:x.date,t:Number.isFinite(x.t)?x.t:0,lvl,sec:Number.isFinite(x.sec)?Math.max(0,x.sec):0,
        done:x.done===true,sets,...(p?.level===lvl?{plan:p}:{}),
        ...(['easy','ok','hard'].includes(x.effort)?{effort:x.effort}:{})};
    });
}
// Staré verze neukládaly sekundy planku. Chybějící hodnota není nula ani splněný cíl.
export const targetsOf=run=>run.plan?.targets ?? basePlan(run.lvl).targets;
export const seriesOf=(run,i)=>targetsOf(run)[i].map((_,r)=>run.sets[exercises[i]+'-'+(r+1)]);
export function completed(run) {
  return run.done && [0,1].every(i=>seriesOf(run,i).every(Number.isInteger));
}
export function meets(run,i,row) {
  const actual=seriesOf(run,i);
  return actual.length===row.length && row.every((n,r)=>actual[r]>=n);
}
export function monthlyCount(log,month) {
  return log.filter(run=>completed(run)&&run.date.slice(0,7)===month).length;
}
export function records(log,run) {
  if (!completed(run)) return [];
  const previous=log.filter(x=>completed(x)&&x.t<run.t);
  return exercises.flatMap((name,i)=>{
    const prior=previous.map(x=>seriesOf(x,i)).filter(row=>row.every(Number.isInteger)).map(sum);
    const values=seriesOf(run,i);
    if (!prior.length || !values.every(Number.isInteger)) return [];
    const delta=sum(values)-Math.max(...prior);
    return delta>0?[{name,i,delta}]:[];
  });
}
function distinctDays(rows) {
  const seen=new Set(),recent=[];
  for (let i=rows.length-1;i>=0&&recent.length<2;i--) {
    if (!seen.has(rows[i].date)) {recent.push(rows[i]);seen.add(rows[i].date)}
  }
  return recent;
}
// Doporučení vychází z posledních dvou srovnatelných dní na téže úrovni.
// Nejvýš jeden krok za trénink. Vyrovnávej série od poslední, neustále
// nezvětšuj jen tu poslední. Lehčí a vlastní plán nepřepisují běžné cíle.
export function recommend(history,level) {
  const valid=history.filter(x=>x.lvl===level&&completed(x));
  const recent=distinctDays(valid.filter(x=>!x.plan||x.plan.mode==='auto'));
  const [last,prior]=recent;
  const standard=basePlan(level);
  const plan=readPlan(last?.plan) || basePlan(level);
  const latest=valid.at(-1), light=latest?.effort==='hard';
  const describe=(title,why)=>({plan,light,title,why,recent});
  if (!last && latest) return describe('První doporučený trénink','Začni podle své úrovně. Lehčí a vlastní tréninky běžné cíle nemění.');
  if (!last) return describe('První společný trénink','Začni podle své úrovně. Další cíle nastavíme podle zapsaných sérií.');
  if (latest?.plan?.mode==='light') return describe('Zpět k běžnému plánu','Lehčí den máš za sebou. Původní cíle zůstaly stejné.');
  if (!prior) return describe('Ještě jeden trénink','Pro první srovnání potřebujeme dva tréninky z různých dní na stejné úrovni.');
  if (last.effort==='hard') return describe('Drž stejné cíle','Minule to bylo těžké. Dnes můžeš zvolit dvě lehčí kola.');
  const changed=plan.targets.some((row,i)=>row.some((v,r)=>v!==targetsOf(prior)[i][r]));
  if (changed && last.effort!=='easy') {
    const i=plan.targets.findIndex((row,k)=>row.some((v,r)=>v!==targetsOf(prior)[k][r]));
    return describe('Potvrď nový cíl','Ještě jednou zkus '+sequence(plan.targets[i],i)+' '+what[i]+'. Ostatní cíle zůstávají.');
  }
  const limits=level<3 ? basePlan(level+1).targets.map(row=>row[0]) : [25,18,65];
  const candidates=[];
  for (const [i,row] of plan.targets.entries()) {
    const min=Math.min(...row);
    if (min>=limits[i] || !recent.every(x=>meets(x,i,row))) continue;
    const gain=(sum(row)-sum(standard.targets[i]))/increments[i];
    candidates.push({i,r:row.lastIndexOf(min),gain});
  }
  if (!candidates.length) return describe('Drž stejné cíle','Přidáme, až u některého cviku dvakrát splníš každou sérii. Úroveň můžeš upravit ve vlastním plánu.');
  const {i,r}=candidates.sort((a,b)=>a.gain-b.gain)[0];
  const row=plan.targets[i], before=row.every(v=>v===row[0])?row.length+' × '+unit(row[0],i):sequence(row,i);
  row[r]+=increments[i];
  const title=['Dnes o dřep navíc','Dnes o klik navíc','Plank o 5 s déle'][i];
  const where=['V prvním','Ve druhém','Ve třetím','Ve čtvrtém'][r];
  return describe(title,'Dvakrát jsi zvládl '+before+' '+what[i]+'. '+where+' kole dnes zkus '+unit(row[r],i)+'.');
}
export function advice(log,run) {
  if (run.effort==='hard') return 'Příště navrhneme dvě lehčí kola. Běžné cíle zůstanou uložené.';
  if (run.plan?.mode==='light') return 'Po lehčím dni se můžeš vrátit k běžnému plánu.';
  if (run.plan?.mode==='custom') return 'Vlastní cíle zůstávají v záložce Vlastní. Běžný plán se nemění.';
  const next=recommend(log,run.lvl);
  const i=next.plan.targets.findIndex((row,i)=>row.some((v,r)=>v!==targetsOf(run)[i][r]));
  if (i>=0) return 'Zkus '+sequence(next.plan.targets[i],i)+' '+what[i]+'. Ostatní cíle zůstávají.';
  const first=next.plan.targets.findIndex((row,j)=>!meets(run,j,row));
  const previous=next.recent[1];
  const changed=previous?next.plan.targets.findIndex((row,j)=>row.some((v,r)=>v!==targetsOf(previous)[j][r])):-1;
  const k=first>=0?first:Math.max(0,changed);
  return 'Ještě jednou zkus '+sequence(next.plan.targets[k],k)+' '+what[k]+'. Zatím nic nepřidáváme.';
}
