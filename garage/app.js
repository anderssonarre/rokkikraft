// Garagets huvudskript (flyttat ur index.html – säkerhetsregeln tillåter inga inbäddade skript).
const KEY = 'rokkiralliGarageV4';
const OLD_KEYS = ['rokkiralliGarageV3','rokkiralliGarageV2'];
const $ = id => document.getElementById(id);
const LEGACY_PHOTO_FINGERPRINTS=new Set(["127947:e5beeee", "69515:c08a9531", "90719:153c7740", "101931:69509a7", "167287:6c13bd25", "108455:f42b50b5", "63059:638841d9", "51879:824e9fec"]);
const DEFAULT_STATE=emptyState();
let folderFilter='all';
let state=loadState();

function clone(v){return JSON.parse(JSON.stringify(v));}
function uid(){return Math.random().toString(36).slice(2,10);}
function num(v){const n=Number(v);return Number.isFinite(n)?n:0;}
function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[c]));}
function money(v){return new Intl.NumberFormat(window.GarageI18n?.locale||'sv-FI',{style:'currency',currency:'EUR',maximumFractionDigits:0}).format(num(v));}
function ratio(w,h){return num(h)>0&&num(w)>0?num(w)/num(h):0;}
function grade(v){if(!v)return['Ingen data','mid'];if(v<5)return['Bra','good'];if(v<=7)return['Okej','mid'];return['Tung','bad'];}
function folderLabel(v){return v==='previous'?'Tidigare bilar':v==='idea'?'Bilbygge idéer':'Nuvarande bilar';}
function photoFingerprint(s){let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return s.length+':'+(h>>>0).toString(16);}
function resolvePhoto(ref){if(typeof ref!=='string'||ref.startsWith('builtin:'))return '';if(!(/^(https?:\/\/|blob:)/.test(ref)||/^data:image\/(png|jpeg|webp|gif);base64,/.test(ref)))return '';return ref.startsWith('data:')&&LEGACY_PHOTO_FINGERPRINTS.has(photoFingerprint(ref))?'':ref;}
function carCover(x){return [x.cover,x.after,x.before].map(resolvePhoto).find(Boolean)||'';}
function imageMarkup(src,alt=''){return src?`<img src="${esc(src)}" alt="${esc(alt)}" translate="no">`:'<div class="car-photo-empty"><span>Ingen bild ännu</span></div>';}
function projectCost(x){return (x.costs||[]).reduce((a,c)=>a+num(c.amount),0);}
function p(){return state.projects.find(x=>x.id===state.active)||state.projects[0];}

function emptyState(){return {version:8,gallery:[],active:'my-car',compareA:'my-car',compareB:'my-car',projects:[{id:'my-car',name:window.GarageI18n?.t('Min första bil')||'Min första bil',model:'',raceNumber:'',drivers:'',folder:'current',className:'Vetari',weight:0,hp:0,torque:0,notes:'',tasks:[],costs:[]}],setups:[],parts:[]};}
function normalizeState(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return clone(DEFAULT_STATE);
 const safeId=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(x)?x:uid(),map=new Map();
 raw.projects=(Array.isArray(raw.projects)?raw.projects:[]).filter(x=>x&&typeof x==='object'&&!Array.isArray(x));
 if(raw.projects.length>1000)throw Error('För många bilprojekt.');
 for(const x of raw.projects){const old=x.id;x.id=safeId(old);if(map.has(old))x.id=uid();else map.set(old,x.id);
  x.tasks=(Array.isArray(x.tasks)?x.tasks:[]).filter(t=>t&&typeof t==='object').map(t=>({...t,id:safeId(t.id),text:String(t.text||''),done:!!t.done}));
  x.costs=(Array.isArray(x.costs)?x.costs:[]).filter(c=>c&&typeof c==='object').map(c=>({...c,id:safeId(c.id),label:String(c.label||''),amount:num(c.amount),purchased:!!c.purchased}));
  for(const k of ['cover','before','after'])x[k]=resolvePhoto(x[k]);
  for(const k of ['name','model','drivers','raceNumber','notes'])x[k]=String(x[k]||'');
  if(!['previous','idea','current'].includes(x.folder))x.folder='current';
 }
 if(!raw.projects.length)raw.projects=emptyState().projects;
 raw.setups=(Array.isArray(raw.setups)?raw.setups:[]).filter(x=>x&&typeof x==='object').map(x=>({...x,id:safeId(x.id),projectId:map.get(x.projectId)||x.projectId}));
 raw.parts=(Array.isArray(raw.parts)?raw.parts:[]).filter(x=>x&&typeof x==='object').map(x=>({...x,id:safeId(x.id)}));
 for(const key of ['active','compareA','compareB'])raw[key]=map.get(raw[key])||raw[key];
 if(!raw.projects.some(x=>x.id===raw.active))raw.active=raw.projects[0].id;
 if(!raw.projects.some(x=>x.id===raw.compareA))raw.compareA=raw.projects[0].id;
 if(!raw.projects.some(x=>x.id===raw.compareB))raw.compareB=raw.projects[Math.min(1,raw.projects.length-1)].id;
 raw.gallery=(Array.isArray(raw.gallery)?raw.gallery:[]).map(x=>typeof x==='string'?{id:uid(),src:x}:x).filter(x=>x&&resolvePhoto(x.src)).map(x=>({id:safeId(x.id),src:resolvePhoto(x.src)}));
 raw.version=8;return raw;
}
function loadState(){
  try{
    let saved=GarageStore.getItem(KEY);
    if(!saved){for(const k of OLD_KEYS){saved=GarageStore.getItem(k);if(saved)break;}}
    return normalizeState(saved?JSON.parse(saved):clone(DEFAULT_STATE));
  }catch(e){console.warn(e);return clone(DEFAULT_STATE);}
}
function save(show=false){
  try{
    GarageStore.setItem(KEY,JSON.stringify(state));
    if(show){if(window.GarageAccount?.active)GarageAccount.sync().then(ok=>GarageAccount.toast(ok?'Kontot är synkroniserat.':'Ändringarna väntar på synkronisering. Öppna Konto för status.'));else if(window.GarageAccount)GarageAccount.toast('Sparat på denna enhet.');}
    return true;
  }catch(e){console.error(e);if(show)alert('Kunde inte spara permanent i webbläsaren. Sidan fungerar fortfarande, men exportera en backup innan du stänger den.');return false;}
}
function showPage(id){
  document.body.dataset.page=id;
  window.dispatchEvent(new CustomEvent('garage:navigate',{detail:id}));
  document.querySelectorAll('.page').forEach(x=>x.classList.toggle('active',x.id===id));
  document.querySelectorAll('.nav button, .mobile-nav button').forEach(x=>x.classList.toggle('active',x.dataset.page===id));
  if(id==='dashboard')dash();
  else if(id==='projects')projects();
  else if(id==='compare')renderCompare();
  else if(id==='setups')setups();
  else if(id==='parts')renderParts();
  else if(id==='calcs')calcs();
  try{window.scrollTo({top:0,behavior:'smooth'});}catch(e){window.scrollTo(0,0);}
}

function dash(){if(window.GarageHUD)window.GarageHUD.renderHome();}

function filteredProjects(){return folderFilter==='all'?state.projects:state.projects.filter(x=>x.folder===folderFilter);}
function setFolderFilter(v){
  folderFilter=v;
  const list=filteredProjects();
  if(list.length&&!list.some(x=>x.id===state.active)){state.active=list[0].id;save();}
  projects();
}
function renderFolderTabs(){
  const defs=[['all','Alla bilar'],['previous','Tidigare bilar'],['current','Nuvarande bilar'],['idea','Bilbygge idéer']];
  $('folderTabs').innerHTML=defs.map(([id,label])=>{
    const count=id==='all'?state.projects.length:state.projects.filter(x=>x.folder===id).length;
    return `<button class="${folderFilter===id?'active':''}" data-gev="click" data-gfn="setFolderFilter" data-ga="${id}">${label}<span>${count}</span></button>`;
  }).join('');
}
function renderCarCards(){
  const list=filteredProjects();
  $('carCards').innerHTML=list.length?list.map(x=>{
    const r=ratio(x.weight,x.hp);
    return `<button class="car-card ${x.id===state.active?'active':''}" data-gev="click" data-gfn="selectProject" data-ga="${x.id}">
      ${imageMarkup(carCover(x),x.name)}<div class="number">${esc(x.raceNumber||'--')}</div>
      <div class="card-body"><h3><span translate="no">${esc(x.name)}</span></h3><p><span translate="no">${esc(x.model)}</span></p><p class="driver-note">👤 ${x.drivers?'<span translate="no">'+esc(x.drivers)+'</span>':'Chaufför ej angiven'}</p>
      <div class="mini-stats"><span>${num(x.hp)||'–'} hk</span><span>${num(x.weight)||'–'} kg</span><span>${r?r.toFixed(2):'–'} kg/hk</span></div>
      <span class="folder-chip">${folderLabel(x.folder)}</span></div></button>`;
  }).join(''):`<div class="panel" style="grid-column:1/-1"><b>Inga bilar i den här mappen ännu.</b></div>`;
}
function addProject(){
  const id=uid(),folder=folderFilter==='all'?'current':folderFilter;
  state.projects.push({id,name:GarageI18n.t('Nytt projekt'),model:'',raceNumber:'',drivers:'',folder,className:'Vetari',weight:0,hp:0,torque:0,notes:'',tasks:[],costs:[]});
  state.active=id;folderFilter=folder;save();projects();
}
function selectProject(id){state.active=id;save();projects();window.dispatchEvent(new Event('garage:car'));}
function deleteProject(){
  if(state.projects.length<=1){alert('Du måste ha minst en bil kvar.');return;}
  const x=p();if(!x)return;
  if(!confirm(`Ta bort ${x.name}? Setup-loggar för bilen tas också bort.`))return;
  state.projects=state.projects.filter(v=>v.id!==x.id);
  state.setups=state.setups.filter(v=>v.projectId!==x.id);
  state.active=state.projects[0].id;
  if(state.compareA===x.id)state.compareA=state.projects[0].id;
  if(state.compareB===x.id)state.compareB=state.projects[Math.min(1,state.projects.length-1)].id;
  save();projects();
}
function projects(){
  const x=p();if(!x)return;
  renderFolderTabs();renderCarCards();
  const fields=[
    ['pName','name',false],['pModel','model',false],['pNumber','raceNumber',false],['pDrivers','drivers',false],
    ['pFolder','folder',false],['pClass','className',false],['pWeight','weight',true],['pHp','hp',true],['pTorque','torque',true],['pNotes','notes',false]
  ];
  fields.forEach(([id,key,isNumber])=>{
    const el=$(id);if(!el)return;el.value=x[key]??'';
    el.oninput=()=>{x[key]=isNumber?num(el.value):el.value;save();if(key==='weight'||key==='hp')renderRatio();if(['name','model','raceNumber','drivers','folder','weight','hp'].includes(key)){renderFolderTabs();renderCarCards();}};
    el.onchange=el.oninput;
  });
  for(const key of ['before','after']){const src=resolvePhoto(x[key]);$(key).hidden=!src;if(src)$(key).src=src;else $(key).removeAttribute('src');}
  renderRatio();renderTodos();renderCosts();
}
function renderRatio(){const x=p(),r=ratio(x.weight,x.hp),g=grade(r),box=$('ratioBox');box.className='ratio '+g[1];box.innerHTML=`<span>Vikt / effekt</span><b>${r?r.toFixed(2):'–'} kg/hk</b><em>${g[0]}${r&&r<5?' · under 5,0 kg/hk':''}</em>`;}
function addTask(){p().tasks.push({id:uid(),text:GarageI18n.t('Ny uppgift'),done:false});save();renderTodos();}
function renderTodos(){$('todos').innerHTML=p().tasks.map(t=>`<div class="todo"><button data-gev="click" data-gfn="toggleTask" data-ga="${t.id}">${t.done?'✅':'○'}</button><input class="${t.done?'done':''}" value="${esc(t.text)}" data-gev="input" data-gfn="editTask" data-ga="${t.id}" data-gval="1"><button data-gev="click" data-gfn="delTask" data-ga="${t.id}">🗑</button></div>`).join('');}
function toggleTask(id){const t=p().tasks.find(x=>x.id===id);if(t){t.done=!t.done;save();renderTodos();}}
function editTask(id,v){const t=p().tasks.find(x=>x.id===id);if(t){t.text=v;save();}}
function delTask(id){p().tasks=p().tasks.filter(x=>x.id!==id);save();renderTodos();}
function addCost(){p().costs.push({id:uid(),label:GarageI18n.t('Nytt inköp'),amount:0,purchased:false});save();renderCosts();}
function renderCosts(){$('costs').innerHTML=p().costs.map(c=>`<div class="cost ${c.purchased?'purchased':''}"><button class="buy-toggle" aria-label="${c.purchased?'Markera som ej köpt':'Markera som köpt'}" aria-pressed="${!!c.purchased}" data-gev="click" data-gfn="toggleCost" data-ga="${c.id}">${c.purchased?'✓':'○'}</button><input aria-label="Inköp" value="${esc(c.label)}" data-gev="input" data-gfn="editCost" data-ga="${c.id}" data-gb="label" data-gval="1"><input type="number" value="${num(c.amount)}" data-gev="input" data-gfn="editCost" data-ga="${c.id}" data-gb="amount" data-gval="1"><button data-gev="click" data-gfn="delCost" data-ga="${c.id}">🗑</button></div>`).join('');$('totalCost').textContent=money(projectCost(p()));}
function toggleCost(id){const c=p().costs.find(x=>x.id===id);if(c){c.purchased=!c.purchased;save();renderCosts();}}
function editCost(id,k,v){const c=p().costs.find(x=>x.id===id);if(!c)return;c[k]=k==='amount'?num(v):v;save();$('totalCost').textContent=money(projectCost(p()));}
function delCost(id){p().costs=p().costs.filter(x=>x.id!==id);save();renderCosts();}
function resizePhoto(file,callback){
  const reader=new FileReader();reader.onerror=()=>alert('Bilden kunde inte läsas.');reader.onload=()=>{const img=new Image();img.onerror=()=>alert('Bildformatet kunde inte öppnas. Prova JPEG eller PNG.');img.onload=()=>{const max=900,scale=Math.min(1,max/Math.max(img.width,img.height));const c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.width*scale));c.height=Math.max(1,Math.round(img.height*scale));c.getContext('2d').drawImage(img,0,0,c.width,c.height);callback(c.toDataURL('image/jpeg',.72));};img.src=reader.result;};reader.readAsDataURL(file);
}
function photo(file,k){if(!/^image\/(jpeg|png|webp|gif|heic|heif)$/.test(file.type)||file.size>20*1024*1024){alert('Välj en bild på högst 20 MB.');return;}const car=p(),owner=GarageStore.owner?.id;resizePhoto(file,data=>{if(GarageStore.owner?.id!==owner)return;car[k]=data;car.cover=data;if(save())projects();window.dispatchEvent(new Event('garage:car'));});}

function setups(){
  $('setupProject').innerHTML=state.projects.map(x=>`<option value="${x.id}" ${x.id===state.active?'selected':''}>${esc(x.raceNumber?x.raceNumber+' · '+x.name:x.name)}</option>`).join('');
  $('setupProject').onchange=()=>{state.active=$('setupProject').value;save();setups();};
  const logs=state.setups.filter(x=>x.projectId===state.active).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
  const best=[...logs].filter(x=>num(x.time)>0).sort((a,b)=>num(a.time)-num(b.time))[0];
  $('bestSetup').innerHTML=best?`<div class="best"><div class="icon">🏆</div><div><small>SNABBASTE LOGGADE SETUP</small><b><span translate="no">${esc(best.track)}</span> · ${num(best.time).toFixed(2)} s</b><span>${num(best.fp).toFixed(2)}/${num(best.rp).toFixed(2)} bar · dämpning ${num(best.damp)} · ${esc(best.weather)}</span></div></div>`:'';
  $('history').innerHTML=logs.map(x=>`<article class="setup ${best&&best.id===x.id?'winner':''}"><div class="setup-top"><div><small>${esc(x.date)}</small><h3><span translate="no">${esc(x.track)}</span></h3></div><strong>${num(x.time)?num(x.time).toFixed(2)+' s':'–'}</strong></div><p>${esc(x.weather)} · ${num(x.temp)}°C · ${num(x.fp).toFixed(2)}/${num(x.rp).toFixed(2)} bar · <span translate="no">${esc(x.tire)}</span></p><p><span translate="no">${esc(x.notes)}</span></p><button class="del" data-gev="click" data-gfn="delSetup" data-ga="${x.id}">🗑 Ta bort</button></article>`).join('');
}
function addSetup(){
  const v=id=>$(id).value;if(!v('sTrack').trim()){alert('Skriv in en bana.');return;}
  state.setups.push({id:uid(),projectId:state.active,track:v('sTrack').trim(),date:v('sDate'),weather:v('sWeather'),temp:num(v('sTemp')),tire:v('sTire'),fp:num(v('sFp')),rp:num(v('sRp')),camber:num(v('sCamber')),toe:num(v('sToe')),ride:num(v('sRide')),damp:num(v('sDamp')),time:num(v('sTime')),notes:v('sNotes')});
  save();$('sNotes').value='';$('sTime').value='0';setups();
}
function delSetup(id){state.setups=state.setups.filter(x=>x.id!==id);save();setups();}

function addPart(){state.parts.push({id:uid(),vehicle:'',reg:'',category:'',brand:'',partNo:'',spec:'',price:0});save();renderParts();}
function renderParts(){const q=$('search').value.toLowerCase().trim(),rows=state.parts.filter(x=>Object.values(x).join(' ').toLowerCase().includes(q));const fields=[['vehicle','Bil'],['reg','Reg.nr'],['category','Kategori'],['brand','Märke'],['partNo','Artikelnummer'],['spec','Specifikation'],['price','Pris €']];$('partRows').innerHTML=rows.map(x=>`<div class="partrow">${fields.map(([k,label])=>`<label><span>${label}</span><input aria-label="${label}" ${k==='price'?'type="number" min="0" step="0.01"':''} value="${esc(x[k]??'')}" data-gev="input" data-gfn="editPart" data-ga="${x.id}" data-gb="${k}" data-gval="1"></label>`).join('')}<button class="del" aria-label="Ta bort reservdel" data-gev="click" data-gfn="delPart" data-ga="${x.id}">×</button></div>`).join('');}

function editPart(id,k,v){const x=state.parts.find(x=>x.id===id);if(!x)return;x[k]=k==='price'?num(v):v;save();}
function delPart(id){state.parts=state.parts.filter(x=>x.id!==id);save();renderParts();}

function compareOptions(){
  return state.projects.map(x=>`<option value="${x.id}">${esc(x.raceNumber?x.raceNumber+' · '+x.name:x.name)}</option>`).join('');
}
function comparisonClass(a,b,mode){
  if(a===null||b===null||a===undefined||b===undefined||!Number.isFinite(a)||!Number.isFinite(b)||a===b)return['cmp-neutral','cmp-neutral'];
  const aBetter=mode==='low'?a<b:a>b;
  return aBetter?['cmp-good','cmp-bad']:['cmp-bad','cmp-good'];
}
function renderCompare(){
  if(!state.projects.length)return;
  const aSel=$('compareA'),bSel=$('compareB');
  aSel.innerHTML=compareOptions();bSel.innerHTML=compareOptions();
  if(!state.projects.some(x=>x.id===state.compareA))state.compareA=state.projects[0].id;
  if(!state.projects.some(x=>x.id===state.compareB))state.compareB=state.projects[Math.min(1,state.projects.length-1)].id;
  aSel.value=state.compareA;bSel.value=state.compareB;
  aSel.onchange=()=>{state.compareA=aSel.value;save();renderCompare();};
  bSel.onchange=()=>{state.compareB=bSel.value;save();renderCompare();};
  const a=state.projects.find(x=>x.id===state.compareA),b=state.projects.find(x=>x.id===state.compareB);if(!a||!b)return;
  const val=(x,key)=>num(x[key])>0?num(x[key]):null;
  const calcRatio=x=>ratio(x.weight,x.hp)||null;
  const hpTon=x=>num(x.weight)>0&&num(x.hp)>0?num(x.hp)/(num(x.weight)/1000):null;
  const cost=x=>projectCost(x)>0?projectCost(x):null;
  const metrics=[
    ['Vikt',val(a,'weight'),val(b,'weight'),'low',v=>v===null?'Saknas':v.toFixed(0)+' kg'],
    ['Effekt',val(a,'hp'),val(b,'hp'),'high',v=>v===null?'Saknas':v.toFixed(0)+' hk'],
    ['Vridmoment',val(a,'torque'),val(b,'torque'),'high',v=>v===null?'Saknas':v.toFixed(0)+' Nm'],
    ['Vikt / effekt',calcRatio(a),calcRatio(b),'low',v=>v===null?'Saknas':v.toFixed(2)+' kg/hk'],
    ['Effekt per ton',hpTon(a),hpTon(b),'high',v=>v===null?'Saknas':v.toFixed(1)+' hk/t'],
    ['Projektkostnad',cost(a),cost(b),'low',v=>v===null?'Saknas':money(v)]
  ];
  const rows=metrics.map(m=>{const c=comparisonClass(m[1],m[2],m[3]);return `<div class="compare-row"><div class="metric-name">${m[0]}</div><div class="value ${c[0]}">${m[4](m[1])}</div><div class="value ${c[1]}">${m[4](m[2])}</div></div>`;}).join('');
  $('compareView').innerHTML=`<div class="compare-cars">
    <article class="compare-car">${imageMarkup(carCover(a),a.name)}<div><div class="kicker" style="color:var(--od)">${esc(a.raceNumber||'BIL 1')}</div><h2><span translate="no">${esc(a.name)}</span></h2><p><span translate="no">${esc(a.model)}</span></p><p>👤 ${a.drivers?'<span translate="no">'+esc(a.drivers)+'</span>':'Chaufför ej angiven'}</p><span class="folder-chip">${folderLabel(a.folder)}</span></div></article>
    <article class="compare-car">${imageMarkup(carCover(b),b.name)}<div><div class="kicker" style="color:var(--od)">${esc(b.raceNumber||'BIL 2')}</div><h2><span translate="no">${esc(b.name)}</span></h2><p><span translate="no">${esc(b.model)}</span></p><p>👤 ${b.drivers?'<span translate="no">'+esc(b.drivers)+'</span>':'Chaufför ej angiven'}</p><span class="folder-chip">${folderLabel(b.folder)}</span></div></article>
  </div><div class="compare-table"><div class="compare-row"><div class="metric-name">Statistik</div><div class="value"><span translate="no">${esc(a.raceNumber||a.name)}</span></div><div class="value"><span translate="no">${esc(b.raceNumber||b.name)}</span></div></div>${rows}</div>`;
}

function calcs(){
  const n=id=>num($(id).value),w=n('cW'),hp=n('cHp'),cut=n('cCut'),cost=n('cCost'),bar=n('cBar'),width=n('cWidth'),prof=n('cProfile'),rim=n('cRim');
  const r=ratio(w,hp),g=grade(r),nw=Math.max(0,w-cut),dia=rim*25.4+2*width*prof/100,circ=Math.PI*dia/1000;
  $('bigRatio').innerHTML=`${r?r.toFixed(2):'–'} <span>kg/hk</span>`;$('bigGrade').textContent=g[0];$('bigGrade').className=g[1];
  $('cRatio').textContent=r?r.toFixed(2):'–';$('cTon').textContent=w?(hp/(w/1000)).toFixed(1):'–';$('cNW').textContent=nw+' kg';$('cNR').textContent=hp&&nw?ratio(nw,hp).toFixed(2):'–';$('cEPH').textContent=hp?(cost/hp).toFixed(2)+' €':'–';$('cPsi').textContent=(bar*14.5038).toFixed(1);$('cKpa').textContent=(bar*100).toFixed(0);$('cDia').textContent=dia.toFixed(0)+' mm';$('cCirc').textContent=circ.toFixed(3)+' m';
}
function exportData(){const blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='rokkiralli-garage-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),500);}
function importData(file){if(!file)return;const r=new FileReader();r.onload=()=>{try{state=normalizeState(JSON.parse(r.result));save();renderAll();alert('Backup importerad.');}catch(e){alert('Kunde inte läsa backupfilen.');}};r.readAsText(file);}
function renderAll(){dash();projects();setups();renderParts();renderCompare();calcs();}
$('beforeFile').addEventListener('change',e=>e.target.files[0]&&photo(e.target.files[0],'before'));
$('afterFile').addEventListener('change',e=>e.target.files[0]&&photo(e.target.files[0],'after'));
$('importFile').addEventListener('change',e=>importData(e.target.files[0]));
if(!$('sDate').value)$('sDate').value=new Date().toISOString().slice(0,10);
window.GarageBridge={empty:emptyState,reload:()=>{state=loadState();folderFilter='all';renderAll();},projects:()=>state.projects,active:()=>p(),cover:carCover,photo:resolvePhoto,photos:()=>state.gallery.map(x=>x.src),addPhoto:src=>{state.gallery.push({id:uid(),src});save();window.dispatchEvent(new Event('garage:car'));},removePhoto:src=>{state.gallery=state.gallery.filter(x=>x.src!==src);for(const c of state.projects)for(const k of ['cover','before','after'])if(c[k]===src)c[k]='';save();projects();window.dispatchEvent(new Event('garage:car'));},select:selectProject};
save();renderAll();
