/* Garaget sparas i webbläsaren på den här enheten (IndexedDB "rokkiralli-garage-device"). Inga konton och inga lösenord.
   GarageStore håller allt i minnet och skriver varje ändring direkt till IndexedDB; bilder ligger i garagedatan och
   effektmätningarnas videor som Blob i runs. Utan IndexedDB (t.ex. gammal privat surfning) används localStorage. */
(()=>{'use strict';document.documentElement.classList.add('accounts-boot');
const DB='rokkiralli-garage-device',DEVICE=Object.freeze({id:'device',username:''});
let owner=null,values=Object.create(null),runs=new Map(),queue=Promise.resolve();
const allowed=k=>/^rokkiralliGarageV[234]$/.test(k)||k==='rokkiralli-preferences-v1';
const dropped=k=>k.startsWith('rokkiralli-driver-v1:');   // förarprofilerna finns inte längre i appen
const changed=()=>window.dispatchEvent(new Event('garage:changed'));
const copy=v=>structuredClone(v);
function checkRun(r){if(typeof r?.id!=='string'||r.schema!=='rokkiralli-power-v1'||!Array.isArray(r.samples)||r.samples.length>50000||!r.config||!Array.isArray(r.manualRpm)||!Array.isArray(r.needle)||!Number.isFinite(Date.parse(r.created)))throw Error('Ogiltig effektmätning.');if(window.PowerMath)PowerMath.validateConfig(r.config);if(r.blob&&(!(r.blob instanceof Blob)||!/^video\/(mp4|webm|quicktime)/.test(r.blob.type)))throw Error('Ogiltig video.');}
const ok=f=>{try{f();return true;}catch(e){console.warn('Hoppar över skadad uppgift i garaget:',e.message);return false;}};
let dbp;function db(){return dbp??=new Promise((res,rej)=>{if(!window.indexedDB){rej(Error('Webbläsaren saknar lagring för garaget.'));return;}const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>{const d=r.result;d.createObjectStore('values');d.createObjectStore('runs',{keyPath:'id'});d.createObjectStore('meta');};r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});}
function tx(mode,fn){return db().then(d=>new Promise((res,rej)=>{const t=d.transaction(['values','runs','meta'],mode);let out;Promise.resolve(fn(t)).then(v=>out=v,e=>{try{t.abort();}catch{}rej(e);});t.oncomplete=()=>res(out);t.onerror=()=>rej(t.error);t.onabort=()=>rej(t.error||Error('Lagringen avbröts.'));}));}
const req=q=>new Promise((ok,no)=>{q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error);});
// Varje ändring skrivs i tur och ordning; ett fel visas för användaren (window-händelsen garage:storage-error).
function persist(fn){queue=queue.then(()=>tx('readwrite',fn)).catch(e=>{console.error('Garaget kunde inte sparas:',e);window.dispatchEvent(new CustomEvent('garage:storage-error',{detail:e}));});return queue;}
window.GarageStore={get owner(){return owner;},
 getItem(k){return owner?(values[k]??null):localStorage.getItem(k);},
 setItem(k,v){v=String(v);if(!allowed(k))throw Error('Okänd datanyckel');if(this.getItem(k)===v)return;if(owner){values[k]=v;persist(t=>{t.objectStore('values').put(v,k);});}else localStorage.setItem(k,v);changed();},
 enter(user,bundle){this.validate(bundle);owner=user;values=Object.assign(Object.create(null),bundle.values);runs=new Map(bundle.runs.map(r=>[r.id,copy(r)]));},leave(){owner=null;values=Object.create(null);runs.clear();},
 validate(b){
  if(b?.format!=='rokkiralli-account-v1'||!b.values||typeof b.values!=='object'||Array.isArray(b.values)||!Array.isArray(b.runs)||b.runs.length>500)throw Error('Ogiltig backup.');
  for(const k of Object.keys(b.values))if(dropped(k))delete b.values[k];
  for(const [k,v]of Object.entries(b.values)){
   if(!allowed(k)||typeof v!=='string')throw Error('Ogiltig garagedata.');
   const data=JSON.parse(v);if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Ogiltig sparad uppgift.');
   if(/^rokkiralliGarageV[234]$/.test(k)&&(!Array.isArray(data.projects)||data.projects.length>1000||!Array.isArray(data.setups)||!Array.isArray(data.parts)))throw Error('Ogiltigt bilgarage.');
  }
  const ids=new Set();for(const r of b.runs){checkRun(r);if(ids.has(r.id))throw Error('Ogiltig effektmätning.');ids.add(r.id);}
  return b;
 },
 bundle(){return {format:'rokkiralli-account-v1',values:{...values},runs:[...runs.values()].map(copy)};},
 // Garage som sparats i webbläsaren före kontona (localStorage + effektmätningarnas egen databas).
 async guest(){const v={};for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(allowed(k)&&!/^rokkiralliGarageV[23]$/.test(k))v[k]=localStorage.getItem(k);}let r=[];try{r=await window.GaragePower.guestRuns();}catch{}return {format:'rokkiralli-account-v1',values:v,runs:r||[]};},
 // Enhetens garage, eller null om inget har sparats här ännu.
 async load(){return tx('readonly',async t=>{const [created,keys,vals,list]=await Promise.all([req(t.objectStore('meta').get('created')),req(t.objectStore('values').getAllKeys()),req(t.objectStore('values').getAll()),req(t.objectStore('runs').getAll())]);if(!created)return null;const v={};keys.forEach((k,i)=>{if(allowed(k)&&typeof vals[i]==='string'&&ok(()=>{const d=JSON.parse(vals[i]);if(!d||typeof d!=='object'||Array.isArray(d))throw Error('Ogiltig sparad uppgift.');}))v[k]=vals[i];});return {format:'rokkiralli-account-v1',values:v,runs:list.filter(r=>ok(()=>checkRun(r)))};});},   // en skadad uppgift hoppas över i stället för att hela garaget faller
 // Ersätter hela enhetens garage (start, flytt från konto eller import) och öppnar det.
 async replace(bundle){this.validate(bundle);await queue;await tx('readwrite',t=>{const V=t.objectStore('values'),R=t.objectStore('runs');V.clear();R.clear();for(const [k,v]of Object.entries(bundle.values))V.put(v,k);for(const r of bundle.runs)R.put(r);t.objectStore('meta').put(new Date().toISOString(),'created');});this.enter(DEVICE,bundle);},
 device:DEVICE,
 runStore:{getAll:()=>[...runs.values()].map(copy),get:id=>runs.has(id)?copy(runs.get(id)):undefined,put:r=>{const c=copy(r);runs.set(r.id,c);persist(t=>{t.objectStore('runs').put(copy(c));});changed();return r.id;},delete:id=>{runs.delete(id);persist(t=>{t.objectStore('runs').delete(id);});changed();}}
};})();
