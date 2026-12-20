import { html, render } from './vendor/htm-preact.js';
import { App } from './app.js?v=32';
import { Vault, RECORD, passkeyReady, legacyData } from './vault.js';
import { template, previousPlan, clearPrevious, validatePlan } from './plan.js';

const root=document.getElementById('app');
let store, pendingFile, screen, busy=false, generation=0;
let cachedProfile;
const canUseKey=passkeyReady();
const hasPasskey=()=>{try{return !!JSON.parse(localStorage.getItem(RECORD))?.bio;}catch{return false;}};
const face=html`<svg aria-hidden="true" width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round">
 <path d="M3 8V5q0-2 2-2h3m8 0h3q2 0 2 2v3M3 16v3q0 2 2 2h3m8 0h3q2 0 2-2v-3M8 8v2m8-2v2m-4-2v4l-1 1m-3 2q4 4 8 0"/></svg>`;
const labels={
  setup:['Zabezpečit OLYL','Vytvoř si heslo pro tento telefon a zálohy. Ulož si ho do Hesel. Bez něj nepůjde zálohu obnovit.'],
  unlock:['Odemknout OLYL','Rozvrh, návyky a tréninky jsou zašifrované v tomto zařízení.'],
  enable:['Nastavit Face ID','Přístupový klíč umožní odemykání v tomto zařízení. Heslo si nech pro obnovu záloh.'],
  manage:['Přístupový klíč','Zámek je aktivní. Když přístupový klíč odpojíš, zůstane ti odemykání heslem.'],
  restore:['Obnovit zálohu','Dny, rozvrh a historii obsažené v souboru nahradíš daty ze zálohy. Heslo tohoto zařízení zůstane stejné.'],
  error:['Úložiště je nedostupné','Zkontroluj volné místo, povol ukládání dat a otevři aplikaci znovu přes HTTPS.'],
  saving:['Zamykám OLYL','Ukládám poslední změny.']
};
const password=(again=false)=>html`<label>${again?'Zopakuj heslo':screen==='restore'?'Heslo zálohy':screen==='setup'?'Nové heslo':'Heslo'}
 <input type="password" name=${again?'repeat':'secret'} required autocomplete=${screen==='setup'?'new-password':'current-password'}
 minlength=${screen==='setup'?12:1} placeholder=${screen==='setup'&&!again?'Alespoň 12 znaků':''} autocapitalize="off" spellcheck="false" /></label>`;

function show(mode, notice='') {
  screen=mode;
  const [title,subtitle]=labels[mode];
  const setup=mode==='setup', unlock=mode==='unlock', restoring=mode==='restore', bio=unlock&&canUseKey&&hasPasskey();
  const recovery=restoring&&pendingFile?.encrypted;
  const entry=setup||unlock;
  render(html`<section class=${entry?'vault-page vault-start':'vault-page'} key=${mode}>
   ${entry&&html`<img class="vault-wordmark" src="assets/one-life.jpg" alt="One Life Your Life"/>`}
   <div class="vault-card">
    ${!entry&&html`<img alt="" src="icons/olyl-sunrise-180.png" width="86" height="86"/>`}
    <h1>${title}</h1><p>${subtitle}</p>
    ${setup&&html`<p class="vault-hint">${cachedProfile?'Původní rozvrh se přenese z tohoto zařízení.':'Pro nový rozvrh použiji obecné časy. V Nastavení můžeš obnovit zálohu.'} Dosavadní záznamy se zachovají.</p>`}
    ${bio&&html`<button class="primary" id="bio" onClick=${()=>run('bio')}>${face} Odemknout přes Face ID</button>`}
    ${(setup||unlock||restoring)&&html`<form onSubmit=${e=>{ e.preventDefault(); run(mode,e.currentTarget); }}>
     ${(setup||unlock||recovery)&&html`<input type="text" name="username" value="OLYL" autocomplete="username" hidden readonly/>${password()}`}
     ${setup&&password(true)}
     <button class=${bio?'secondary glass':'primary'} type="submit">${setup?'Zašifrovat a pokračovat':restoring?'Obnovit data':'Odemknout heslem'}</button>
    </form>`}
    ${mode==='enable'&&html`<button class="primary" onClick=${()=>run('enable')}>${face} Nastavit přístupový klíč</button>`}
    ${mode==='manage'&&html`<button class="secondary glass" onClick=${()=>run('detach')}>Odpojit na tomto zařízení</button>`}
    ${mode==='error'&&html`<button class="primary" onClick=${()=>location.reload()}>Zkusit znovu</button>`}
    ${store&&mode!=='saving'&&html`<button class="secondary" onClick=${()=>openApp()}>${mode==='enable'?'Pokračovat bez nastavení':'Zpět'}</button>`}
    <p class="vault-status" role="status">${notice}</p>
   </div>
  </section>`,root);
}
function report(text) {
  const status=root.querySelector('.vault-status');
  if (status) status.textContent=text;
}
async function run(action,form) {
  if (busy) return;
  const version=generation;
  const secret=form?.elements.secret?.value;
  if (action==='setup' && (secret.trim().length<12 || secret!==form.elements.repeat.value)) {
    report('Hesla musí být shodná a mít alespoň 12 znaků.'); return;
  }
  busy=true;
  const controls=root.querySelectorAll('button,input');
  controls.forEach(n=>n.disabled=true);
  report('Chvilku prosím…');
  try {
    let candidate;
    if (action==='setup') candidate=await Vault.create(localStorage,secret,cachedProfile||template());
    if (action==='unlock') candidate=await Vault.unlock(localStorage,secret);
    if (action==='bio') candidate=await Vault.unlockWithPasskey(localStorage);
    if (action==='enable') await store.enroll();
    if (action==='detach') await store.change({bio:undefined});
    if (action==='restore') await store.restore(pendingFile.text,secret,validatePlan);
    if (version!==generation) { candidate?.close(); return; }
    if (candidate) {
      validatePlan(JSON.parse(candidate.getItem('dp-plan')));
      store=candidate;
      cachedProfile=null;
      clearPrevious().catch(()=>warn('Starou offline kopii se nepodařilo odstranit. Otevři OLYL znovu.'));
      if (action==='setup' && canUseKey) { show('enable'); return; }
    }
    openApp();
  } catch (e) {
    if (version!==generation) return;
    const message = {
      setup:'Šifrování se nezdařilo. Zkontroluj volné místo a zkus aplikaci otevřít znovu.',
      unlock:'Nesprávné heslo nebo nečitelná data.',
      bio:'Přístupový klíč není dostupný. Zkus to znovu nebo použij heslo.',
      enable:'Klíč se nepodařilo nastavit. Můžeš pokračovat s heslem a zkusit to později v Nastavení.',
      detach:'Změnu se nepodařilo uložit.',
      restore:'Heslo nebo záloha nejsou platné. Původní data zůstala zachovaná.'
    };
    report(message[action]);
    form?.reset();
  } finally {
    if (version===generation) { busy=false; controls.forEach(n=>n.disabled=false); }
  }
}

function warn(text) {
  const alert=document.getElementById('storage-alert');
  alert.textContent=text;
  alert.hidden=!text;
}
function openApp() {
  pendingFile=null;
  screen='app';
  store.onError=()=>warn('Poslední změny se neuložily. Ověř volné místo a zavři ostatní okna OLYL.');
  const privacy={
    lock:()=>lock(), passkeys:canUseKey, hasKey:!!store.record.bio,
    passkey:()=>{
      if (!store.passwordKey && !store.record.bio) return lock();
      show(store.record.bio?'manage':'enable');
    },
    importFile:async e=>{
      const input=e.currentTarget, file=input.files?.[0], instance=store;
      input.value='';
      if (!file) return;
      try {
        if (file.size>10_000_000) throw Error();
        const text=await file.text();
        if (store!==instance || screen!=='app') return;
        const info=JSON.parse(text);
        if (!(info?.app==='olyl'&&info.v===2 || info?.app==='denni-plan'&&info.v===1)) throw Error();
        pendingFile={text,encrypted:info.v===2};
        show('restore',info.v===1?'Starší nešifrovaná záloha. Po obnově ji nahraď novou.':'');
      } catch { if (store===instance) warn('Vyber platnou zálohu OLYL ve formátu JSON.'); }
    }
  };
  render(html`<${App} store=${store} privacy=${privacy} />`,root);
  if (Object.keys(legacyData(localStorage)).length) warn('Starší verze zanechala nešifrované záznamy. Zavři ostatní okna OLYL.');
}
async function lock() {
  ++generation;
  busy=false;
  pendingFile=null;
  const old=store;
  store=null;
  warn('');
  if (old) {
    show('saving');
    try { await old.flush(); } catch { warn('Některé změny se neuložily.'); }
    old.close();
    show('unlock');
  } else if (screen!=='saving') {
    root.querySelector('form')?.reset();
    if (screen!=='setup') show('unlock');
  }
}
function cover() { document.documentElement.classList.add('covered'); }
function uncover() { if (!document.hidden) document.documentElement.classList.remove('covered'); }
document.addEventListener('visibilitychange',()=>document.hidden?cover():uncover());
window.addEventListener('pagehide',()=>{ cover(); lock(); });
window.addEventListener('pageshow',uncover);
window.addEventListener('storage',e=>{
  if (store && (e.key===RECORD||e.key===null) && localStorage.getItem(RECORD)!==JSON.stringify(store.record)) lock();
});

async function start() {
  if (!globalThis.crypto?.subtle) return show('error');
  try {
    if (localStorage.getItem(RECORD)!==null) return show('unlock');
    cachedProfile=await previousPlan().catch(()=>null);
    show('setup');
  } catch { show('error'); }
}
start();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{});
if (navigator.storage?.persisted) navigator.storage.persisted().then(p=>p||navigator.storage.persist()).catch(()=>{});
