// Neutrální šablona pro novou instalaci. Časy, názvy a poznámky uživatele
// patří pouze do zašifrovaného profilu na zařízení.
const defaults=[
  ['voda','Voda'],['trenink','Trénink'],['dech1','Dech 5–5'],['napoj','Teplý nápoj'],
  ['klid','Čas bez telefonu'],['snidane','Snídaně'],['mag2','Odpolední pauza'],
  ['chuze','Procházka'],['zinek','Večeře'],['mg','Večerní rutina'],['dech2','Dech 4–6']
];
const modes=['prace','vikend'];
export const modeFor = d => [0,6].includes(d.getDay()) ? 'vikend' : 'prace';
export const toMin = t => { const [h,m]=t.split(':').map(Number); return h*60+m; };
const clock = n => Math.floor(n/60)+':'+String(n%60).padStart(2,'0');
export function template() {
  const values={};
  for (const mode of modes) {
    const start=mode==='prace'?420:480;
    const times=[start,start+5,start+20,start+30,start+40,start+60,840,1020,1140,1260,1350];
    values[mode]=defaults.map(([id,n],i)=>[id,clock(times[i]),n]);
  }
  return {habits:values};
}
const validTime = t => typeof t==='string' && /^(?:[01]?\d|2[0-3]):[0-5]\d$/.test(t);
const str = x => typeof x==='string' && x.length<=240;
const fail = () => { throw new Error('Neplatný osobní plán.'); };
export function validatePlan(p) {
  for (const mode of modes) {
    const rows=p?.habits?.[mode];
    if (!Array.isArray(rows) || rows.length!==defaults.length) fail();
    const ids=new Set(defaults.map(([id])=>id));
    for (const row of rows) {
      if (!Array.isArray(row) || !ids.delete(row[0]) || !validTime(row[1]) || !str(row[2]) || !row[2].trim()) fail();
    }
    if (p.timeline) for (const part of ['morning','evening','supps']) {
      const notes=p.timeline[mode]?.[part];
      if (!Array.isArray(notes) || !notes.every(x=>validTime(x?.t)&&str(x.a)&&str(x.b))) fail();
    }
  }
  if (p.food && (!Array.isArray(p.food)||!p.food.every(x=>str(x?.t)&&str(x.n)))) fail();
  if (p.summary && (!Array.isArray(p.summary)||p.summary.length!==4||!p.summary.every(str))) fail();
  return p;
}

// Převod dříve staženého rozvrhu ze staré PWA. Výhradně data z místní
// cache, bez stahování a bez spouštění starého kódu. Vynechat cesty a rodinu.
export function readPrevious(source,view='') {
  const habits={},timeline={};
  const old=source.split('export const HABITS =')[1]?.split('};')[0];
  const info=source.split('export const TIMELINE =')[1]?.split('};')[0];
  if (!old) return null;
  for (const mode of modes) {
    const rows=old.split(mode+':')[1]?.split(/\]\s*\]/)[0] || '';
    habits[mode]=Array.from(rows.matchAll(/\['([^']+)',\s*'([^']+)',\s*'([^']+)'/g),m=>m.slice(1,4));
    const details=info?.split(mode+':')[1]?.split('}')[0];
    if (!details) continue;
    const grouped=info.split(mode+':')[1].split(/\]\s*}/)[0];
    timeline[mode]={};
    for (const name of ['morning','evening','supps']) {
      const section=grouped.split(name+':')[1]?.split(']')[0] || '';
      const matches=section.matchAll(/\{ t: '([^']+)', a: '([^']+)', b: '([^']*)' }/g);
      timeline[mode][name]=Array.from(matches,([,t,a,b])=>({t,a,b}))
        .filter(x=>!/odjezd|cesta|doprava|→/i.test(x.a+' '+x.b))
        .map(({t,a,b})=>({t,a:a.replace(' v práci',''),b:/přítelkyn/i.test(b)?'':b.replace(' v práci','').replace('hned po příjezdu, ','')}));
    }
  }
  const food=Array.from((source.split('export const FOOD =')[1]||'').matchAll(/\{ n: '([^']+)', t: '([^']+)' }/g),
    ([,n,t])=>({n,t}));
  const plan={habits};
  if (timeline.prace && timeline.vikend) plan.timeline=timeline;
  if (food.length) plan.food=food;
  const summary=view.match(/class="supp-total">\s*<b>([^<>]+)<\/b><span>([^<>]+)<\/span>\s*<div[^>]*><\/div><small>([^<>]+)<\/small><small>([^<>]+)<\/small>/);
  if (summary) plan.summary=summary.slice(1);
  return validatePlan(plan);
}

const priorCache=name=>/^denni-plan-v\d+$/.test(name) && Number(name.split('-v')[1])<=28;
export async function previousPlan() {
  if (!globalThis.caches) return null;
  const keys=(await caches.keys()).filter(priorCache).reverse();
  for (const name of keys) {
    const cache=await caches.open(name);
    const source=await cache.match(new URL('./data.js',import.meta.url));
    if (source) {
      try {
        const view=await cache.match(new URL('./views.js',import.meta.url));
        const plan=readPrevious(await source.text(),view?await view.text():'');
        if (plan) return plan;
      } catch {}
    }
  }
  return null;
}
export async function clearPrevious() {
  if (!globalThis.caches) return;
  for (const name of (await caches.keys()).filter(priorCache)) await caches.delete(name);
}

export function timeline(plan,mode) {
  if (plan.timeline) return plan.timeline[mode];
  const rows=plan.habits[mode].map(([,t,a])=>({t,a,b:''}));
  return {morning:rows.slice(0,6), evening:rows.slice(6),supps:[]};
}
export function calendarFile(plan) {
  const pad=n=>String(n).padStart(2,'0');
  const stamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+/,'');
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//OLYL//CS','CALSCALE:GREGORIAN','METHOD:PUBLISH','X-WR-CALNAME:OLYL'];
  for (const mode of modes) {
    const start=new Date(), weekday=mode==='prace';
    start.setDate(start.getDate()+((weekday?1:6)-start.getDay()+7)%7);
    const date=start.getFullYear()+pad(start.getMonth()+1)+pad(start.getDate());
    for (const [id,t,name] of plan.habits[mode]) {
      const summary=name.replace(/[\r\n]/g,' ').replace(/[\\,;]/g,c=>'\\'+c);
      lines.push('BEGIN:VEVENT','UID:denni-plan-'+mode+'-'+id+'@denni-plan','DTSTAMP:'+stamp,
        'DTSTART:'+date+'T'+t.replace(':','').padStart(4,'0')+'00','DURATION:PT5M',
        'RRULE:FREQ=WEEKLY;BYDAY='+(weekday?'MO,TU,WE,TH,FR':'SA,SU'),
        'SUMMARY:'+summary,'DESCRIPTION:OLYL','TRANSP:TRANSPARENT','BEGIN:VALARM','ACTION:DISPLAY',
        'DESCRIPTION:'+summary,'TRIGGER:PT0M','END:VALARM','END:VEVENT');
    }
  }
  return lines.concat('END:VCALENDAR','').join('\r\n');
}
