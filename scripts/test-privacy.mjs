// Spouští se nad přesným obsahem vydávaného commitu, bez přístupu k síti.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read=file=>fs.readFileSync(file,'utf8');
const sw=read('sw.js'), html=read('index.html');
const scope='https://example.test/denni-plan/', handlers={};
const url=file=>new URL(file,scope).href;
const sent=[];
const context=vm.createContext({
  self:{registration:{scope},addEventListener:(name,fn)=>handlers[name]=fn},
  location:new URL(scope),Request,Response,URL,setTimeout,clearTimeout,
  caches:{open:async()=>({match:async()=>undefined,put:async()=>{}})},
  fetch:async req=>{sent.push(req);return new Response('asset')}
});
vm.runInContext(sw,context);
const assets=Array.from(vm.runInContext('ASSETS',context));
const publicFiles=new Set(assets.map(path=>path.slice(2).split('?')[0]));
const sources=['sw.js',...fs.readdirSync('.').filter(f=>/\.(css|js)$/.test(f) && f!=='sw.js' && !/ \d+\./.test(f)),
  ...fs.readdirSync('vendor').filter(f=>f.endsWith('.js')).map(f=>'vendor/'+f)];
for(const file of sources) if(file!=='sw.js') assert.ok(publicFiles.has(file),'Chybí v offline verzi: '+file);
for(const path of assets) {
  assert.match(path,/^\.\/(?:[A-Za-z0-9._/-]+(?:\?v=(?:olyl)?\d+)?)?$/);
  assert.ok(url(path).startsWith(scope));
  assert.ok(fs.statSync(path.split('?')[0]==='./'?'index.html':path.split('?')[0]).size>0);
}
assert.ok(!publicFiles.has('data.js'));
for(const rule of ["default-src 'none'","connect-src 'self'","form-action 'none'","script-src 'self'","img-src 'self' data:","media-src 'self'","worker-src 'self'"]) {
  const policy=html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/g);
  assert.equal(policy?.length,1);
  assert.ok(policy[0].includes(rule+';'),rule);
}
assert.ok(html.includes('name="referrer" content="no-referrer"'));
for(const [,file] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
  assert.ok(assets.includes('./'+file)||/^icons\/splash\/splash-\d+x\d+\.png\?v=olyl\d+$/.test(file),file);
}
// Nová síťová operace vyžaduje kontrolu, i když jde na tutéž doménu.
const calls=[];
for(const file of sources) {
  const source=read(file);
  assert.doesNotMatch(source,/\b(?:XMLHttpRequest|sendBeacon|WebSocket|EventSource|WebTransport|RTCPeerConnection|SharedWorker|importScripts)\b|\bimport\s*\(|\bwindow\.open\s*\(|\blocation\s*\.\s*(?:href\s*=|replace\s*\(|assign\s*\()/,file);
  for(const line of source.split('\n')) {
    if(/\bfetch\b/.test(line) && !line.includes("addEventListener('fetch'")) calls.push(file+' '+line.split('//')[0].trim());
  }
  for(const [,dep] of source.matchAll(/\bfrom ['"](\.\/[^'"]+)['"]/g)) assert.ok(assets.includes(dep),dep);
  for(const [,asset] of source.matchAll(/\burl\(([^)#][^)]*)\)/g)) assert.ok(assets.includes('./'+asset),asset);
}
assert.deepEqual(calls.sort(),[
  "breath.js const ready = fetch(new URL('./assets/' + files[key] + '.mp3', import.meta.url), {signal: controller.signal})",
  "sw.js if (!whole) return fetch(req);",
  "sw.js e.respondWith(caches.match(req, { cacheName: CACHE }).then((hit) => hit || fetch(req)));",
  "sw.js const net = fetch(req, { cache: 'no-cache' }).then((res) => {"
].sort());
const ask=async (path,options)=>{
  let reply;
  handlers.fetch({request:new Request(url(path),options),respondWith:value=>reply=value,waitUntil(){}});
  assert.ok(reply,'Požadavek by prošel do sítě mimo kontrolu');
  return reply;
};
for(const name of ['les','ptaci','dest']) {
  const path='assets/'+name+'.mp3';
  assert.equal((await ask(path,{headers:{'X-Test':'private'}})).status,200);
  const req=sent.pop();
  assert.equal(req.method,'GET');
  assert.equal(req.credentials,'omit');
  assert.equal(req.url,url(path));
  assert.equal(req.headers.has('X-Test'),false);
}
for(const path of ['upload','assets/les.mp3?value=test','../file','https://other.invalid/','olyl.json','app.js']) {
  assert.equal((await ask(path)).status,403);
}
for(const path of ['data.js','pripominky.ics']) assert.equal((await ask(path)).status,410);
assert.equal((await ask('assets/les.mp3',{method:'POST',body:'test'})).status,403);
assert.equal(sent.length,0);
console.log('PASS síťová pravidla, lokální zdroje, blokování zápisů, cizích adres a nepovolených dotazů');
