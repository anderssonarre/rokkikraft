/* Garaget har inga konton: allt sparas i webbläsaren på den här enheten (account-store.js). Den här filen startar garaget,
   sköter backup (export/import) och flyttar en gång över ett konto från den tidigare versionen: man loggar in en sista
   gång (local-backend.js svarar fortfarande på /api/account), kontots bilar, bilder och mätningar kopieras hit och kontot
   raderas från enheten. */
(()=>{'use strict';const $=id=>document.getElementById(id),S=GarageStore,X=GarageSync,ENDPOINT='/api/account',OLD='rokkiralli-local-accounts';
let user=null,mode='login',first=false,loading=false,toastTimer,saveTimer;
const channel=typeof BroadcastChannel!=='undefined'?new BroadcastChannel('rokkiralli-garage-device'):null;
function toast(message){$('appToast').textContent=message;$('appToast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('appToast').classList.remove('show'),4200);}
function status(text,error=false){$('accountStatus').textContent=text;$('accountStatus').dataset.error=String(error);}
function open(){if(!$('accountDialog').open)$('accountDialog').showModal();}
function close(){if(first)return;$('accountDialog').close();}
function ready(){first=false;document.body.dataset.auth='in';document.documentElement.classList.remove('accounts-boot');$('accountClose').hidden=false;$('accountMove').hidden=true;$('accountMember').hidden=false;$('accountBannerText').textContent=S.owner?'Sparas i webbläsaren på den här enheten':'Garaget kan inte sparas i den här webbläsaren';}
const prefIds=['cW','cHp','cCut','cCost','cBar','cWidth','cProfile','cRim','pwMass','pwGear','pwFinal','pwCirc','pwCrr','pwCda','pwRho','pwWind','pwGrade','pwRot','pwEta','pwWindow','pwAccuracy','pwRpmMode','pwSurface','pwGearName','pwMetric'];
function loadPreferences(){let p={};try{p=JSON.parse(S.getItem('rokkiralli-preferences-v1')||'{}');}catch{}for(const id of prefIds){const el=$(id);if(el)el.value=p[id]!=null?String(p[id]):el.dataset.initialValue;}if(window.calcs)calcs();}
for(const id of prefIds){const el=$(id);if(el){el.dataset.initialValue=el.value;el.addEventListener('change',()=>{let p={};try{p=JSON.parse(S.getItem('rokkiralli-preferences-v1')||'{}');}catch{}p[id]=el.value;S.setItem('rokkiralli-preferences-v1',JSON.stringify(p));});}}
function repaint(){loading=true;try{window.GarageI18n?.load();GarageBridge.reload();GaragePower.reload();window.dispatchEvent(new Event('garage:car'));loadPreferences();window.GarageI18n?.refresh();}finally{loading=false;}}
function guard(){if(window.GaragePower?.busy())throw Error('Avsluta mätningen innan du byter data.');if(window.GaragePower?.unsaved()&&!confirm('Den aktuella mätningen är inte sparad. Fortsätta och lämna den?'))throw Error('Spara mätningen först.');}
const empty=()=>({format:'rokkiralli-account-v1',values:{rokkiralliGarageV4:JSON.stringify(GarageBridge.empty())},runs:[]});
const hasData=b=>Object.keys(b.values).length>0||b.runs.length>0;

// ---------- konton från den tidigare versionen ----------
function oldDb(){return new Promise(res=>{if(!window.indexedDB){res(null);return;}let r;try{r=indexedDB.open(OLD);}catch{res(null);return;}r.onupgradeneeded=()=>{try{r.transaction.abort();}catch{}};r.onerror=e=>{e.preventDefault?.();res(null);};r.onblocked=()=>res(null);r.onsuccess=()=>{const d=r.result;if(!d.objectStoreNames.contains('users')){d.close();res(null);}else res(d);};});}   // skapar inte databasen om den saknas
async function oldUsers(){const d=await oldDb();if(!d)return 0;try{return await new Promise(res=>{const q=d.transaction('users').objectStore('users').count();q.onsuccess=()=>res(q.result);q.onerror=()=>res(0);});}catch{return 0;}finally{d.close();}}
async function api(action,{method='GET',data,hash,raw=false,anonymous=false}={}){const headers={};if(user&&!anonymous)headers['X-Garage-User']=user.id;if(method!=='GET')headers['Content-Type']='application/json';const url=ENDPOINT+'?action='+action+(hash?'&hash='+encodeURIComponent(hash):'');const res=await fetch(url,{method,headers,body:data?JSON.stringify(data):method!=='GET'?'{}':undefined,credentials:'same-origin',cache:'no-store'});if(!res.ok){let message;try{message=(await res.json()).error;}catch{}throw Object.assign(Error(message||'Det gamla kontot kunde inte läsas.'),{status:res.status});}return raw?res.arrayBuffer():res.json();}
// Kontots uppgifter: den sparade versionen, eller ett osparat utkast från den här fliken om ett sådant finns.
async function accountBundle(u){user=u;const snapshot=await api('data');let bundle=snapshot.manifest?await X.unpack(snapshot.manifest,h=>api('chunk',{hash:h,raw:true})):empty();try{const d=await X.readDraft(u.id);if(d?.bundle)bundle=d.bundle;}catch{}return bundle;}
// Tar bort kontot (användaren, inloggningar, sparad version och filer) ur den gamla kontodatabasen.
async function forget(u){try{await api('logout',{method:'POST'});}catch{}try{await X.clearDraft(u.id,true);}catch{}user=null;
 const d=await oldDb();if(d){await new Promise(res=>{const t=d.transaction(['users','sessions','snapshots','chunks'],'readwrite');t.objectStore('users').delete(u.username);t.objectStore('snapshots').delete(u.id);t.objectStore('chunks').delete(IDBKeyRange.bound(u.id+'/',u.id+'/\uffff'));const q=t.objectStore('sessions').openCursor();q.onsuccess=()=>{const c=q.result;if(c){if(c.value.userId===u.id)c.delete();c.continue();}};t.oncomplete=t.onerror=t.onabort=()=>res();});d.close();}
 if(!await oldUsers()){try{localStorage.removeItem('rokkiralli-local-session');}catch{}}}   // den tomma databasen får ligga kvar: local-backend.js har den öppen, och en borttagning skulle vänta tills sidan stängs
async function move(u){const bundle=await accountBundle(u);await S.replace(bundle);await forget(u);repaint();ready();$('accountMoveOpen').hidden=!await oldUsers();toast('Ditt garage har flyttats hit. Inloggningen behövs inte längre.');}
function setMode(v){mode=v;$('recoveryField').hidden=v!=='recover';$('confirmField').hidden=v!=='recover';$('accountConfirm').required=v==='recover';$('accountRecovery').required=v==='recover';$('passwordLabel').textContent=v==='recover'?'Nytt lösenord':'Lösenord';$('accountSubmit').textContent=v==='recover'?'Återställ och flytta':'Flytta mitt garage';$('accountForgot').hidden=v==='recover';$('accountBack').hidden=v!=='recover';status('');}
function showMove(isFirst){first=isFirst;setMode('login');$('accountMove').hidden=false;$('accountMember').hidden=isFirst;$('accountSkip').hidden=!isFirst;$('accountClose').hidden=isFirst;open();}

// ---------- knappar ----------
function busy(fn){return async e=>{e?.preventDefault();const button=e?.submitter||e?.currentTarget;if(button?.tagName==='BUTTON')button.disabled=true;try{await fn(e);}catch(err){status(err.message,true);}finally{if(button?.tagName==='BUTTON')button.disabled=false;}};}
function download(blob,name){const a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);}
const dataURL=b=>new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.readAsDataURL(b);});
async function exportAll(){const bundle=S.owner?S.bundle():await S.guest();for(const r of bundle.runs){if(r.blob)r.videoData=await dataURL(r.blob);delete r.blob;}download(new Blob([JSON.stringify(bundle)],{type:'application/json'}),'Rokkiralli_garage_backup.json');toast('Backup skapad med bilder och sparade mätningar.');}
async function importBundle(file){if(!file)return;if(file.size>360*1048576)throw Error('Backupfilen är för stor (max 360 MB).');const b=JSON.parse(await file.text());for(const r of b.runs||[]){if(r.videoData){if(!/^data:video\/(mp4|webm|quicktime)[^,]*;base64,/.test(r.videoData))throw Error('Ogiltig videofil.');r.blob=await (await fetch(r.videoData)).blob();delete r.videoData;}else r.blob=null;}return S.validate(b);}
$('accountButton').onclick=$('accountMenu').onclick=()=>{const d=$('navDrawer');if(d.open)d.close();status('');open();};$('accountClose').onclick=close;$('accountDialog').addEventListener('cancel',e=>{if(first)e.preventDefault();});
$('accountForgot').onclick=()=>setMode('recover');$('accountBack').onclick=()=>setMode('login');
$('passwordReveal').onclick=()=>{const show=$('accountPassword').type==='password';$('accountPassword').type=show?'text':'password';$('passwordReveal').textContent=show?'Dölj':'Visa';$('passwordReveal').setAttribute('aria-pressed',show);};
$('accountForm').onsubmit=busy(async()=>{guard();if(mode==='recover'&&$('accountPassword').value!==$('accountConfirm').value)throw Error('Lösenorden är inte lika.');
 if(!first&&!confirm('Ersätta garaget på den här enheten med kontots garage? Exportera en backup först om du vill behålla det nuvarande.'))return;
 status('Hämtar kontots garage…');const result=await api(mode,{method:'POST',anonymous:true,data:{username:$('accountUsername').value,password:$('accountPassword').value,recoveryCode:$('accountRecovery').value}});$('accountPassword').value=$('accountConfirm').value=$('accountRecovery').value='';const wasFirst=first;await move(result.user);status('');if(wasFirst)$('accountDialog').close();});
$('accountSkip').onclick=busy(async()=>{if(!confirm('Börja utan kontots data? Kontot finns kvar på enheten, och du kan flytta det senare under Backup.'))return;const g=await S.guest();await S.replace(hasData(g)?g:empty());repaint();ready();$('accountMoveOpen').hidden=false;$('accountDialog').close();});
$('accountMoveOpen').onclick=()=>showMove(false);
$('accountExport').onclick=busy(exportAll);
$('accountImport').onchange=busy(async e=>{guard();const b=await importBundle(e.target.files[0]);e.target.value='';if(!b)return;if(!S.owner)throw Error('Garaget kan inte sparas i den här webbläsaren.');if(!confirm('Ersätta garaget på den här enheten med denna backup? Exportera nuvarande data först om du vill behålla en kopia.'))return;await S.replace(b);repaint();toast('Backupen är inläst.');});
window.addEventListener('garage:storage-error',e=>{status('Kunde inte spara på enheten: '+(e.detail?.message||'okänt fel')+'. Exportera en backup.',true);toast('Kunde inte spara på enheten. Exportera en backup.');});
// Andra flikar med garaget öppet läser om när något sparats här.
window.addEventListener('garage:changed',()=>{if(loading||!S.owner||!channel)return;clearTimeout(saveTimer);saveTimer=setTimeout(()=>channel.postMessage({type:'saved'}),800);});
channel?.addEventListener('message',async e=>{if(e.data?.type!=='saved'||!S.owner||window.GaragePower?.busy())return;try{const b=await S.load();if(b){S.enter(S.device,b);repaint();}}catch{}});
window.GarageAccount={toast,sync:async()=>true,get active(){return false;},get pending(){return false;}};

// ---------- start ----------
(async()=>{setMode('login');try{
  const saved=await S.load(),n=await oldUsers();
  if(saved){S.enter(S.device,saved);repaint();ready();$('accountMoveOpen').hidden=!n;return;}
  if(n){try{const s=await api('session');await move(s.user);return;}catch{}   // fortfarande inloggad: flytta direkt
   window.GarageI18n?.load();showMove(true);status('Garaget har inga konton längre. Logga in en sista gång, så flyttas ditt garage hit.');return;}
  const g=await S.guest();await S.replace(hasData(g)?g:empty());repaint();ready();
 }catch(e){console.error(e);S.leave();repaint();ready();toast('Garaget kan inte sparas i den här webbläsaren: '+e.message);}
})();
})();
