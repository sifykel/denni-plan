import { deviceKeys } from './device.js';

// Jediný záznam s daty na zařízení. Obsah i názvy položek jsou zašifrované.
// Heslo a přístupový klíč chrání stejný náhodný datový klíč.
export const RECORD = 'olyl.vault.2';
export const FORMAT = 2;
// Místní obálka se nikdy nestane součástí přenosné zálohy.
export const DEVICE = 'olyl.trust.1';
const ITERATIONS = 600000;
const utf = new TextEncoder();
const random = n => crypto.getRandomValues(new Uint8Array(n));
const label = purpose => utf.encode('OLYL/v2/' + purpose);
const stored = key => /^dp-(?:settings|log|breath-mix|plan|workout|done-\d{4}-\d{1,2}-\d{1,2})$/.test(key);
const object = value => value && typeof value === 'object' && !Array.isArray(value);
const invalid = () => { throw new Error('Neplatná data OLYL'); };

function encode(buffer) {
  const bytes = new Uint8Array(buffer);
  let s = '';
  for (let i=0; i<bytes.length; i+=8192) s+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(s);
}
function decode(s, length) {
  if (typeof s !== 'string' || !s || s.length > 10_000_000) invalid();
  const bytes = Uint8Array.from(atob(s), c => c.charCodeAt(0));
  if (length && bytes.byteLength !== length) invalid();
  return bytes;
}
async function fromPassword(password, salt) {
  const source = await crypto.subtle.importKey('raw',utf.encode(password.normalize('NFC')),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:decode(salt,16),iterations:ITERATIONS},
    source,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
const dataKey = raw => crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt']);
async function seal(key, purpose, input) {
  const iv = random(12);
  const bytes = await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:label(purpose)},key,input);
  return {iv:encode(iv), ct:encode(bytes)};
}
async function open(key, purpose, box) {
  return new Uint8Array(await crypto.subtle.decrypt(
    {name:'AES-GCM',iv:decode(box.iv,12),additionalData:label(purpose)},key,decode(box.ct)));
}
function parse(text) {
  const record=JSON.parse(text);
  if (record?.app!=='olyl' || record.v!==FORMAT || !record.payload || !record.wrapped) invalid();
  return record;
}
async function readKey(key, purpose, wrapped) {
  const bytes=await open(key,purpose,wrapped);
  try {
    if (bytes.length!==32) invalid();
    return await dataKey(bytes);
  } finally { bytes.fill(0); }
}

export function legacyData(storage) {
  const data = {};
  for (let i=0; i<storage.length; i++) {
    const k=storage.key(i);
    if (stored(k)) data[k]=storage.getItem(k);
  }
  return data;
}
function validate(data, strict=false) {
  if (!object(data)) invalid();
  for (const [k,v] of Object.entries(data)) {
    if (!stored(k) || typeof v!=='string') invalid();
    if (strict) {
      const o=JSON.parse(v);
      if (k==='dp-log' ? !Array.isArray(o) : !object(o)) invalid();
    }
  }
  return data;
}
async function contents(key, record) {
  const plain=await open(key,'data',record.payload);
  try { return validate(JSON.parse(new TextDecoder().decode(plain))); }
  finally { plain.fill(0); }
}
async function locked(fn) {
  const locks=globalThis.navigator?.locks;
  return locks ? locks.request(RECORD,async () => fn()) : fn();
}
const conflict = () => { throw new Error('Data se změnila v jiném okně. Znovu otevři aplikaci.'); };

// Obálku odeber synchronně, i když systém hned poté uspí aplikaci.
// Bez ní je případný zbylý klíč v IndexedDB pro odemčení nepoužitelný.
export function forgetDevice(storage,keys=deviceKeys) {
  const box=storage.getItem(DEVICE);
  if (box===null) return;
  try { storage.removeItem(DEVICE); }
  finally {
    try {
      const {iv}=JSON.parse(box);
      if (iv) keys.remove(iv).catch(()=>{});
    } catch {}
  }
}

export class Vault {
  constructor(storage, record, key, values, passwordKey) {
    this.storage=storage;
    this.record=record;
    this.keyForData=key;
    this.values=values;
    this.passwordKey=passwordKey;
    this.pending=Promise.resolve();
    this.onError=()=>{};
  }
  static async create(storage, password, plan) {
    if (password.trim().length<12) throw new Error('Zadej alespoň 12 znaků.');
    const original=legacyData(storage);
    const values={...original, 'dp-plan':JSON.stringify(plan)};
    validate(values);
    const salt=encode(random(16));
    const passwordKey=await fromPassword(password,salt);
    const raw=random(32);
    let wrapped, key;
    try {
      wrapped=await seal(passwordKey,'password',raw);
      key=await dataKey(raw);
    } finally { raw.fill(0); }
    const payload=await seal(key,'data',utf.encode(JSON.stringify(values)));
    const record={app:'olyl',v:FORMAT,salt,wrapped,payload};
    const packed=JSON.stringify(record);
    // Před smazáním starých klíčů ověřit uloženou kopii včetně obálky klíče.
    const verified=await readKey(passwordKey,'password',wrapped);
    await locked(async () => {
      if (storage.getItem(RECORD)!==null || JSON.stringify(legacyData(storage))!==JSON.stringify(original)) conflict();
      storage.setItem(RECORD,packed);
      try {
        const saved=storage.getItem(RECORD);
        if (saved!==packed || JSON.stringify(await contents(verified,parse(saved)))!==JSON.stringify(values)) invalid();
      } catch (e) {
        if (storage.getItem(RECORD)===packed) storage.removeItem(RECORD);
        throw e;
      }
      for (const [k,v] of Object.entries(original)) {
        if (storage.getItem(k)===v) storage.removeItem(k);
      }
    });
    return new Vault(storage,record,key,values,passwordKey);
  }
  static async unlock(storage, password) {
    const record=parse(storage.getItem(RECORD));
    const passwordKey=await fromPassword(password,record.salt);
    const key=await readKey(passwordKey,'password',record.wrapped);
    return new Vault(storage,record,key,await contents(key,record),passwordKey);
  }
  static async unlockWithPasskey(storage, remember=false) {
    const record=parse(storage.getItem(RECORD));
    const secret=await passkeySecret(record.bio);
    const key=await readKey(secret,'passkey',record.bio.wrapped);
    const vault=new Vault(storage,record,key,await contents(key,record));
    if (remember) vault.passkeyKey=secret;
    return vault;
  }
  static async unlockTrusted(storage,keys=deviceKeys) {
    const packed=storage.getItem(RECORD), box=storage.getItem(DEVICE);
    const record=parse(packed), wrapped=JSON.parse(box);
    if (!wrapped?.iv) invalid();
    const device=await keys.get(wrapped.iv);
    if (device?.extractable!==false) invalid();
    const key=await readKey(device,'device',wrapped);
    const values=await contents(key,record);
    if (storage.getItem(DEVICE)!==box || storage.getItem(RECORD)!==packed) conflict();
    return new Vault(storage,record,key,values);
  }
  async trustDevice(isCurrent=()=>true, keys=deviceKeys) {
    // Aktivace až po ručním odemčení heslem nebo ověřeným přístupovým klíčem.
    const auth=this.passwordKey || this.passkeyKey;
    this.passkeyKey=null;
    if (!auth || !this.keyForData) invalid();
    const device=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
    const raw=this.passwordKey ? await open(auth,'password',this.record.wrapped)
                               : await open(auth,'passkey',this.record.bio.wrapped);
    let wrapped;
    try { wrapped=await seal(device,'device',raw); }
    finally { raw.fill(0); }
    await locked(async ()=>{
      const current=()=>isCurrent() && this.keyForData &&
        this.storage.getItem(RECORD)===JSON.stringify(this.record) && this.storage.getItem(DEVICE)===null;
      if (!current()) conflict();
      try {
        await keys.put(wrapped.iv,device);
        // Ověřit i nové načtení po uzavření databáze. Teprve poté povolit start.
        const saved=await keys.get(wrapped.iv);
        if (saved?.extractable!==false) invalid();
        await contents(await readKey(saved,'device',wrapped),this.record);
        if (!current()) conflict();
        this.storage.setItem(DEVICE,JSON.stringify(wrapped));
      } catch (error) {
        keys.remove(wrapped.iv).catch(()=>{});
        throw error;
      }
    });
  }
  async enroll() {
    if (!this.passwordKey) throw new Error('Nejdřív odemkni heslem.');
    const {meta,key}=await registerPasskey();
    const raw=await open(this.passwordKey,'password',this.record.wrapped);
    let wrapped;
    try { wrapped=await seal(key,'passkey',raw); }
    finally { raw.fill(0); }
    await this.change({bio:{...meta,wrapped}});
  }
  get length() { return Object.keys(this.values).length; }
  key(i) { return Object.keys(this.values)[i] ?? null; }
  getItem(k) { return this.values[k] ?? null; }
  setItem(k,v) {
    if (!stored(k) || !this.keyForData || typeof v!=='string') invalid();
    this.values[k]=v;
    this.save();
  }
  removeItem(k) { delete this.values[k]; this.save(); }
  // Souběžná okna nesmí přepsat novější verzi ani míchat různé klíče.
  async change(patch) {
    await locked(() => {
      const next={...this.record,...patch};
      if (!this.keyForData || this.storage.getItem(RECORD)!==JSON.stringify(this.record)) conflict();
      this.storage.setItem(RECORD,JSON.stringify(next));
      this.record=next;
    });
  }
  save() {
    if (this.queued) return;
    this.queued=true;
    this.pending=this.pending.then(async () => {
      this.queued=false;
      const snapshot=JSON.stringify(this.values);
      const payload=await seal(this.keyForData,'data',utf.encode(snapshot));
      await this.change({payload});
      this.failure=null;
    }).catch(e=>{ this.failure=e; this.onError(e); });
  }
  async flush() {
    let last;
    do { last=this.pending; await last; } while (last!==this.pending);
    if (this.failure) throw this.failure;
  }
  backup() {
    if (this.failure || !this.keyForData) invalid();
    const {bio,...portable}=this.record;
    return JSON.stringify(portable);
  }
  async restore(text, password, validatePlan) {
    if (text.length>10_000_000) invalid();
    const file=JSON.parse(text);
    let incoming;
    if (file?.app==='denni-plan' && file.v===1) {
      incoming=validate(file.data,true);
    } else {
      const record=parse(text);
      const key=await readKey(await fromPassword(password,record.salt),'password',record.wrapped);
      incoming=await contents(key,record);
    }
    if (!Object.keys(incoming).length) invalid();
    if (incoming['dp-plan']) validatePlan(JSON.parse(incoming['dp-plan']));
    await this.flush();
    const merged={...this.values,...incoming};
    const payload=await seal(this.keyForData,'data',utf.encode(JSON.stringify(merged)));
    await this.change({payload});
    this.values=merged;
  }
  close() {
    this.keyForData=null;
    this.passwordKey=null;
    this.passkeyKey=null;
    this.values={};
    this.onError=()=>{};
  }
}

// Odemčení vyžaduje skutečný výstup PRF. Samotné ID ani potvrzení výzvy
// nejsou šifrovací klíč. Přenosná záloha obsahuje jen obálku pro heslo.
export function passkeyReady() {
  return !!(globalThis.PublicKeyCredential && navigator.credentials?.create && navigator.credentials?.get);
}
async function prfKey(result,nonce) {
  if (!result || result.byteLength!==32) throw new Error('PRF');
  const source=await crypto.subtle.importKey('raw',result,'HKDF',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:nonce,info:label('prf')},
    source,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function passkeySecret({id,input}) {
  const first=decode(input,32);
  const credential=await navigator.credentials.get({publicKey:{
    challenge:random(32),userVerification:'required',timeout:60000,
    allowCredentials:[{type:'public-key',id:decode(id)}],extensions:{prf:{eval:{first}}}
  }});
  if (!credential || encode(credential.rawId)!==id) invalid();
  return prfKey(credential.getClientExtensionResults().prf?.results?.first,first);
}
async function registerPasskey() {
  const first=random(32);
  const credential=await navigator.credentials.create({publicKey:{
    challenge:random(32),rp:{name:'OLYL'},
    user:{id:random(32),name:'OLYL',displayName:'One Life Your Life'},
    pubKeyCredParams:[{type:'public-key',alg:-7},{type:'public-key',alg:-257}],
    authenticatorSelection:{authenticatorAttachment:'platform',residentKey:'required',userVerification:'required'},
    attestation:'none',timeout:60000,extensions:{prf:{eval:{first}}}
  }});
  const prf=credential.getClientExtensionResults().prf;
  if (!prf?.enabled && !prf?.results?.first) throw new Error('PRF');
  const meta={id:encode(credential.rawId),input:encode(first)};
  const key=prf.results?.first ? await prfKey(prf.results.first,first) : await passkeySecret(meta);
  return {meta,key};
}
