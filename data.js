// Denní plán – rozvrh dne. Jediný zdroj pro appku (app.js) i pro připomínky (scripts/make-ics.mjs).
// ID návyků neměnit – podle nich se ukládají odškrtnutí (dp-done-RRRR-M-D).
// Po změně časů spusť: node scripts/make-ics.mjs (přegeneruje pripominky.ics).

export const HABITS = {
  prace: [
    ['voda', '6:20', 'Voda 0,5 l'], ['trenink', '6:25', 'Trénink'], ['dech1', '6:38', 'Dech 5–5'], ['napoj', '6:58', 'Teplý nápoj'],
    ['klid', '7:15', '10 min bez telefonu'], ['snidane', '8:10', 'Snídaně + Magtein + Ginkgo'], ['mag2', '13:30', 'Magtein'],
    ['chuze', '17:30', 'Procházka 15 min'], ['zinek', '18:30', 'Večeře + zinek'], ['mg', '21:30', 'Magtein + bisglycinát 2'], ['dech2', '22:00', 'Dech 4–6']],
  vikend: [
    ['voda', '7:30', 'Voda 0,5 l'], ['trenink', '7:35', 'Trénink'], ['dech1', '7:48', 'Dech 5–5'], ['napoj', '8:00', 'Teplý nápoj'],
    ['snidane', '8:30', 'Snídaně + Magtein + Ginkgo'], ['klid', '9:00', '10 min bez telefonu'], ['mag2', '13:30', 'Magtein'],
    ['chuze', '16:00', 'Procházka 15 min'], ['zinek', '18:30', 'Večeře + zinek'], ['mg', '21:30', 'Magtein + bisglycinát 2'], ['dech2', '22:00', 'Dech 4–6']]
};

export const isWeekend = (d) => d.getDay() === 0 || d.getDay() === 6;
export const modeFor = (d) => (isWeekend(d) ? 'vikend' : 'prace');
export const habitsFor = (d) => HABITS[modeFor(d)];
export const toMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };

export const TIMELINE = {
  prace: {
    morning: [
      { t: '06:20', a: 'Vstávání', b: '0,5 l vlažné vody · rozsvítit' }, { t: '06:25', a: 'Trénink', b: '~10 min podle timeru' },
      { t: '06:38', a: 'Dech 5–5', b: '5 min' }, { t: '06:43', a: 'Sprcha a příprava', b: 'souběh s přítelkyní' },
      { t: '06:58', a: 'Teplý nápoj', b: 'káva nebo čaj, v klidu' }, { t: '07:15', a: '10 min pro sebe', b: 'bez telefonu' },
      { t: '07:50', a: 'Odjezd', b: 'Poděbrady → Velký Osek' }, { t: '08:10', a: 'Snídaně v práci', b: 'Magtein 1 kapsle + Ginkgo' }],
    evening: [
      { t: '17:30', a: 'Procházka 15 min', b: 'hned po příjezdu, telefon v kapse' }, { t: '18:30', a: 'Večeře + zinek', b: 'zinek vždy s jídlem' },
      { t: '21:30', a: 'Hořčík', b: 'Magtein 1 + bisglycinát 2 kapsle' }, { t: '22:00', a: 'Dech 4–6', b: 'obrazovky pryč, 5 min a spát' }],
    supps: [
      { t: '8:15', a: 'Magtein 1 + Ginkgo', b: 'se snídaní v práci' }, { t: '13:30', a: 'Magtein 1 kapsle', b: '(Ashwagandha k jídlu)' },
      { t: '18:30', a: 'Zinek', b: 'k večeři' }, { t: '21:30', a: 'Magtein 1 + bisglycinát 2', b: '30 min před spaním' }]
  },
  vikend: {
    morning: [
      { t: '07:30', a: 'Vstávání', b: '0,5 l vlažné vody · rozsvítit' }, { t: '07:35', a: 'Trénink', b: '~10 min podle timeru' },
      { t: '07:48', a: 'Dech 5–5', b: '5 min' }, { t: '08:00', a: 'Teplý nápoj', b: 'káva nebo čaj, v klidu' },
      { t: '08:30', a: 'Snídaně doma', b: 'Magtein 1 kapsle + Ginkgo' }, { t: '09:00', a: '10 min pro sebe', b: 'bez telefonu' }],
    evening: [
      { t: '16:00', a: 'Procházka 15 min', b: 'venku, telefon v kapse' }, { t: '18:30', a: 'Večeře + zinek', b: 'zinek vždy s jídlem' },
      { t: '21:30', a: 'Hořčík', b: 'Magtein 1 + bisglycinát 2 kapsle' }, { t: '22:00', a: 'Dech 4–6', b: 'obrazovky pryč, 5 min a spát' }],
    supps: [
      { t: '8:30', a: 'Magtein 1 + Ginkgo', b: 'se snídaní' }, { t: '13:30', a: 'Magtein 1 kapsle', b: '(Ashwagandha k jídlu)' },
      { t: '18:30', a: 'Zinek', b: 'k večeři' }, { t: '21:30', a: 'Magtein 1 + bisglycinát 2', b: '30 min před spaním' }]
  }
};

export const FOOD = [
  { n: 'Snídaně', t: 'Řecký jogurt bílý · Emco Super mysli bez cukru · 2 kiwi nebo zralý banán.' },
  { n: 'Svačina', t: 'Celozrnná houska · Leerdammer, šunka ≥ 90 % masa nebo cottage · paprika, okurka, rajčata.' },
  { n: 'Přes den', t: 'Zhruba 2 l tekutin. Bílkovin máš dost, hlídej vlákninu.' }];
