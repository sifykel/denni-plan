import assert from 'node:assert/strict';
import {Vault,RECORD,DEVICE,forgetDevice} from '../vault.js';
import {template,validatePlan} from '../plan.js';

// Úložiště jen pro test. Structured clone zachovává omezení CryptoKey.
class Storage extends Map {
  get length(){return this.size}
  key(i){return [...this.keys()][i]}
  setItem(k,v){if(this.full) throw Error('quota'); this.set(k,v)}
  getItem(k){return this.get(k)??null}
  removeItem(k){this.delete(k)}
}
class Keys extends Map {
  async put(id,key){this.clear();this.set(id,structuredClone(key))}
  async get(id){return structuredClone(super.get(id))}
  async remove(id){this.delete(id)}
}
const local=new Storage(), keys=new Keys(), pass=crypto.randomUUID();
const privateText=crypto.randomUUID();
local.setItem('dp-settings',JSON.stringify({name:privateText}));
const initial=await Vault.create(local,pass,template());
const backup=initial.backup();
initial.close();
const auto=()=>Vault.unlockTrusted(local,keys);
const remember=v=>v.trustDevice(()=>true,keys);
await assert.rejects(auto());
await assert.rejects(Vault.unlock(local,crypto.randomUUID()));
assert.equal(keys.size,0);
const first=await Vault.unlock(local,pass);
await remember(first);
assert.equal(first.backup(),backup);
const box=local.getItem(DEVICE);
assert.deepEqual(Object.keys(JSON.parse(box)).sort(),['ct','iv']);
for(const text of [...local.values(),backup]) {
  assert.ok(!text.includes(privateText) && !text.includes(pass));
}
assert.ok(!backup.includes(box));
const key=await keys.get(JSON.parse(box).iv);
assert.equal(key.extractable,false);
assert.equal(key.algorithm.name,'AES-GCM');
assert.equal(key.algorithm.length,256);
await assert.rejects(crypto.subtle.exportKey('raw',key));
first.close();
const session=await auto();
assert.equal(session.passwordKey,undefined);
assert.equal(JSON.parse(session.getItem('dp-settings')).name,privateText);
await assert.rejects(remember(session));
session.setItem('dp-log','[{"lvl":3}]');
await session.flush();
const portable=session.backup();
session.close();
assert.equal((await auto()).getItem('dp-log'),'[{"lvl":3}]');
const second=new Storage(), copy=await Vault.create(second,crypto.randomUUID(),template());
await assert.rejects(copy.restore(portable,crypto.randomUUID(),validatePlan));
await copy.restore(portable,pass,validatePlan);
assert.equal(copy.getItem('dp-log'),'[{"lvl":3}]');
assert.equal(second.has(DEVICE),false);
second.setItem(DEVICE,box);
await assert.rejects(Vault.unlockTrusted(second,keys));
await assert.rejects(Vault.unlockTrusted(local,new Keys()));
console.log('PASS dobrovolné zapnutí, neexportovatelný klíč, nové otevření, nezávislá obnova zálohy');

const snapshot=local.getItem(RECORD);
local.setItem(DEVICE,box.replace('"ct":"','"ct":"AAAA'));
await assert.rejects(auto());
local.setItem(DEVICE,box);
const late=auto();
forgetDevice(local,keys);
assert.equal(local.has(DEVICE),false);
await assert.rejects(late);
assert.equal(keys.size,0);
await assert.rejects(auto());
const vault=await Vault.unlock(local,pass);
local.full=true;
await assert.rejects(remember(vault));
local.full=false;
await assert.rejects(vault.trustDevice(()=>true,{...keys,put:async()=>{throw Error('disabled')},remove:async()=>{}}));
const broken=new Keys();
broken.get=async()=>undefined;
await assert.rejects(vault.trustDevice(()=>true,broken));
assert.equal(broken.size,0);
let checks=0;
await assert.rejects(vault.trustDevice(()=>++checks===1,keys));
assert.equal(keys.size,0);
assert.equal(local.has(DEVICE),false);
assert.equal(local.getItem(RECORD),snapshot);
console.log('PASS poškozená obálka, ruční zámek během čtení, nedostupná databáze, kvóta, přerušení zápisu');

const rawId=crypto.getRandomValues(new Uint8Array(32)), secret=crypto.getRandomValues(new Uint8Array(32));
let prompts=0;
const auth=async({publicKey:p})=>{
  prompts++;
  assert.equal(p.userVerification||p.authenticatorSelection.userVerification,'required');
  return {rawId,getClientExtensionResults:()=>({prf:{enabled:true,results:{first:secret}}})};
};
Object.defineProperty(navigator,'credentials',{value:{create:auth,get:auth}});
await vault.enroll();
vault.close();
const bio=await Vault.unlockWithPasskey(local,true);
await remember(bio);
assert.equal(bio.passkeyKey,null);
bio.close();
const reopened=await auto();
assert.equal(reopened.backup(),portable);
assert.equal(prompts,2);
forgetDevice(local,keys);
await assert.rejects(auto());
assert.equal((await Vault.unlockWithPasskey(local)).getItem('dp-log'),'[{"lvl":3}]');
assert.equal(prompts,3);
console.log('PASS simulace přístupového klíče, automatický start bez další výzvy, návrat k ručnímu odemčení');
