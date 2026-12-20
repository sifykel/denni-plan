// Jediný lokální klíč pro automatické odemykání. IndexedDB ukládá CryptoKey
// přímo přes structured clone. Při nepodporované operaci nepoužívat náhražku.
const DB='olyl.device.1';
const STORE='keys';

function transact(write, operation) {
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open(DB,1);
    let db, tx, finished=false;
    const timer=setTimeout(()=>fail(),4000);
    function finish() {
      finished=true;
      clearTimeout(timer);
      db?.close();
    }
    function fail() {
      if (finished) return;
      finish();
      try { tx?.abort(); } catch {}
      reject(new Error('Klíč zařízení není dostupný.'));
    }
    request.onerror=request.onblocked=fail;
    request.onupgradeneeded=()=>request.result.createObjectStore(STORE);
    request.onsuccess=()=>{
      db=request.result;
      if (finished) { db.close(); return; }
      db.onversionchange=()=>db.close();
      try {
        tx=db.transaction(STORE,write?'readwrite':'readonly');
        tx.onabort=fail;
        const result=operation(tx.objectStore(STORE));
        tx.oncomplete=()=>{ finish(); resolve(result.result); };
      } catch { fail(); }
    };
  });
}

// Identifikátor odpovídá jedné konkrétní obálce. Pozdní smazání starého
// klíče tak nemůže zasáhnout nové nastavení v jiném okně.
export const deviceKeys={
  async put(id,key) {
    await transact(true,store=>{ store.clear(); return store.put(key,id); });
  },
  get:id=>transact(false,store=>store.get(id)),
  remove:id=>transact(true,store=>store.delete(id))
};
