import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { recordings } from '../recordings.js';

// Ověříme především rozsahy, které potřebuje přehrávač i při ztrátě sítě.
const scope = 'https://example.test/denni-plan/';
const listeners = {}, offline = new Map();
const cache = {
  async addAll(requests) {
    for (const {url} of requests) {
      const file = url.slice(scope.length).split('?')[0] || 'index.html';
      offline.set(url, readFileSync(new URL('../' + file, import.meta.url)));
    }
  },
  async match(url) {
    const bytes = offline.get(url);
    if (bytes) return new Response(bytes);
  }
};
const sw = {
  location: new URL(scope), URL, Response,
  Request: class extends Request { constructor(path,init){super(new URL(path,scope),init)} },
  self: {registration:{scope}, addEventListener:(k,fn)=>listeners[k]=fn, skipWaiting(){}},
  caches: {open:async()=>cache},
  fetch:()=>assert.fail('Při offline poslechu nesmí být potřeba síť.')
};
vm.runInNewContext(readFileSync(new URL('../sw.js',import.meta.url),'utf8'),sw);
let installed;
listeners.install({waitUntil(p){installed=p}});
await installed;
for (const [mode, {src,duration,wave,captions}] of Object.entries(recordings)) {
  const url = new URL(src,scope).href;
  const bytes = offline.get(url);
  assert.ok(bytes && bytes.length>100000);
  assert.equal(wave.length,84);
  assert.ok(wave.every(n=>n>0 && n<=40));
  let prev=0;
  for (const [start,end,line] of captions) {
    assert.ok(start>=prev && start<end && end<=duration && line.trim());
    prev=end;
  }
  async function get(range) {
    const request = new Request(url, {headers:range ? {Range:range} : {}});
    let result;
    listeners.fetch({request,respondWith:r=>result=r});
    return await result;
  }
  assert.equal((await get()).status,200);
  const size=bytes.length;
  for (const [range,start,end] of [['0-1',0,1],['192-511',192,511],['-52',size-52,size-1],
    [(size-21)+'-',size-21,size-1],[(size-8)+'-'+size,size-8,size-1]]) {
    const result=await get('bytes='+range);
    assert.equal(result.status,206);
    assert.equal(result.headers.get('Content-Range'),'bytes '+start+'-'+end+'/'+size);
    assert.equal(result.headers.get('Content-Type'),'audio/mpeg');
    assert.deepEqual(Buffer.from(await result.arrayBuffer()), bytes.subarray(start,end+1));
  }
  for(const range of ['bytes='+size+'-','bytes=6-1','bytes=-0'])assert.equal((await get(range)).status,416);
  console.log(mode, duration+' s,',captions.length,'titulků, offline přehrávání a posuny v pořádku');
}
