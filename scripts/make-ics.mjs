// Vygeneruje pripominky.ics z rozvrhu v data.js.
// Spuštění z kořene projektu: node scripts/make-ics.mjs
import { writeFileSync } from 'node:fs';
import { HABITS } from '../data.js';

const pad = (n) => String(n).padStart(2, '0');
const esc = (t) => t.replace(/\\/g, '\\\\').replace(/,/g, '\\,').replace(/;/g, '\\;');
const ymd = (d) => d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate());
const nextDay = (dow) => { const d = new Date(); d.setDate(d.getDate() + ((dow - d.getDay() + 7) % 7)); return d; };
const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');

const groups = [
  ['prace', 'MO,TU,WE,TH,FR', nextDay(1)],
  ['vikend', 'SA,SU', nextDay(6)]
];

const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Denni plan//CS', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Denní plán'];
for (const [mode, days, start] of groups) {
  for (const [id, t, name] of HABITS[mode]) {
    const [h, m] = t.split(':').map(Number);
    // Plovoucí místní čas (bez časové zóny) – připomínka vždy v daný čas podle telefonu.
    lines.push('BEGIN:VEVENT', `UID:denni-plan-${mode}-${id}@denni-plan`, `DTSTAMP:${stamp}`,
      `DTSTART:${ymd(start)}T${pad(h)}${pad(m)}00`, 'DURATION:PT5M', `RRULE:FREQ=WEEKLY;BYDAY=${days}`,
      `SUMMARY:${esc(name)}`, 'DESCRIPTION:Denní plán', 'TRANSP:TRANSPARENT',
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(name)}`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT');
  }
}
lines.push('END:VCALENDAR');
writeFileSync(new URL('../pripominky.ics', import.meta.url), lines.join('\r\n') + '\r\n');
console.log('pripominky.ics: ' + (HABITS.prace.length + HABITS.vikend.length) + ' připomínek');
