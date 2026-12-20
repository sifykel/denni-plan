// Nezávislé testy s Web Crypto v Node (bez uživatelských dat).
import assert from 'node:assert/strict';
import { Vault, RECORD } from '../vault.js';
import { template,validatePlan,calendarFile } from '../plan.js';

class Storage {
  map=new Map();
  key(i){ return [...this.map.keys()][i]; }
  get length(){ return this.map.size; }
  getItem(k){ return this.map.get(k)??null; }
  setItem(k,v){ if(this.full) throw Error('quota'); this.map.set(k,v); }
  removeItem(k){ this.map.delete(k); }
}
const password=crypto.randomUUID(), other=crypto.randomUUID(), plan=template();
const local=new Storage(), log=JSON.stringify([{date:'2020-03-04',sets:{'Kliky-1':7}}]);
local.setItem('dp-log',log);
local.setItem('dp-settings','{"name":"PrivateTester"}');
local.setItem('dp-done-2020-3-4','{"voda":true}');
local.setItem('dp-breath-mix','{"guide":54}');
local.setItem('other-app','OK');
local.full=true;
await assert.rejects(Vault.create(local,password,plan));
assert.equal(local.getItem('dp-log'),log);
assert.equal(local.getItem(RECORD),null);
local.full=false;
const vault=await Vault.create(local,password,plan);
assert.equal(local.length,2);
assert.equal(local.getItem('other-app'),'OK');
assert.equal(vault.getItem('dp-log'),log);
const packed=local.getItem(RECORD);
assert.doesNotMatch(packed,/PrivateTester|Kliky|dp-log|dp-breath|2020-3-4|voda/);
assert.ok(!packed.includes(password));
assert.equal(vault.keyForData.extractable,false);
await assert.rejects(Vault.unlock(local,other));
assert.equal(local.getItem(RECORD),packed);
const changed=JSON.parse(packed);
changed.payload.ct=(changed.payload.ct[0]==='B'?'A':'B')+changed.payload.ct.slice(1);
local.setItem(RECORD,JSON.stringify(changed));
await assert.rejects(Vault.unlock(local,password));
local.setItem(RECORD,packed);
const second=await Vault.unlock(local,password);
for(let i=0;i<75;i++) vault.setItem('dp-settings',JSON.stringify({name:'Tester'+i}));
await vault.flush();
assert.notEqual(JSON.parse(packed).payload.iv,vault.record.payload.iv);
second.setItem('dp-log','[]');
await assert.rejects(second.flush());
const reloaded=await Vault.unlock(local,password);
assert.equal(reloaded.getItem('dp-log'),log);
assert.equal(JSON.parse(reloaded.getItem('dp-settings')).name,'Tester74');
console.log('PASS migrace, kvóta, chybné heslo, poškozený obsah, souběžné zápisy');

const id=crypto.getRandomValues(new Uint8Array(32));
let secret=crypto.getRandomValues(new Uint8Array(32)), sawInput;
Object.defineProperty(navigator,'credentials',{value:{
  async create({publicKey:p}) {
    assert.equal(p.authenticatorSelection.userVerification,'required');
    sawInput=p.extensions.prf.eval.first;
    return {rawId:id,getClientExtensionResults:()=>({prf:{enabled:true}})};
  },
  async get({publicKey:p}) {
    assert.deepEqual(p.extensions.prf.eval.first,sawInput);
    assert.deepEqual(p.allowCredentials[0].id,id);
    assert.equal(p.userVerification,'required');
    return {rawId:id,getClientExtensionResults:()=>({prf:{results:{first:secret}}})};
  }
}});
await vault.enroll();
const unlocked=await Vault.unlockWithPasskey(local);
assert.equal(unlocked.getItem('dp-log'),log);
secret=crypto.getRandomValues(new Uint8Array(32));
await assert.rejects(Vault.unlockWithPasskey(local));
secret=null;
await assert.rejects(Vault.unlockWithPasskey(local));
const backup=unlocked.backup();
assert.ok(!('bio' in JSON.parse(backup)));
assert.doesNotMatch(backup,/PrivateTester|Tester74|Kliky|2020-03-04|voda/);
const altStore=new Storage(), alt=await Vault.create(altStore,other,plan);
const base=altStore.getItem(RECORD);
await assert.rejects(alt.restore(backup,other,validatePlan));
await assert.rejects(alt.restore(JSON.stringify({app:'denni-plan',v:1,data:{'dp-log':'oops'}}),'',validatePlan));
assert.equal(altStore.getItem(RECORD),base);
await alt.restore(backup,password,validatePlan);
assert.equal((await Vault.unlock(altStore,other)).getItem('dp-log'),log);
assert.equal(altStore.getItem('dp-log'),null);
await alt.restore(JSON.stringify({app:'denni-plan',v:1,data:{'dp-log':'[]'}}),'',validatePlan);
assert.equal(alt.getItem('dp-log'),'[]');
assert.equal(altStore.getItem('dp-log'),null);
assert.equal(calendarFile(plan).split('BEGIN:VEVENT').length-1,22);
alt.close();
assert.equal(alt.keyForData,null);
assert.equal(alt.getItem('dp-settings'),null);
console.log('PASS simulace PRF, chybějící PRF, přenosná záloha, starší formát, 22 připomínek, uzamčení');
