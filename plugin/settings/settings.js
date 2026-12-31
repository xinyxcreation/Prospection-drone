/* Prospection Drone — réglages, historique des villes et cache événementiel */
(() => {
  'use strict';
  const CITY_KEY = 'prospection-drone-settings-v1';
  const HISTORY_KEY = 'prospection-drone-city-history-v1';
  const DEFAULT_KEY = 'prospection-drone-default-city-v1';
  const USER_KEY = 'events-drone-user-v5';
  const DB_NAME = 'prospection-drone-cache-v1';
  const DB_VERSION = 1;
  let dbPromise;

  const $ = id => document.getElementById(id);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  }[c]));

  function readJSON(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback)); }
    catch { return fallback; }
  }
  function citySettings() {
    return readJSON(CITY_KEY, { city: 'La Chapelle-Glain', coords: {lat:47.62390, lon:-1.19680} });
  }
  function saveCity(city, coords) {
    const current = citySettings();
    const next = { ...current, city, coords: coords || current.coords || null };
    localStorage.setItem(CITY_KEY, JSON.stringify(next));
    const history = readJSON(HISTORY_KEY, []);
    const clean = history.filter(x => String(x.city).toLocaleLowerCase('fr') !== city.toLocaleLowerCase('fr'));
    clean.unshift({city, coords: next.coords, usedAt: new Date().toISOString()});
    localStorage.setItem(HISTORY_KEY, JSON.stringify(clean.slice(0,30)));
    window.dispatchEvent(new CustomEvent('prospection-city-changed', {detail:{city,coords:next.coords}}));
  }
  function db() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve,reject) => {
      if (!('indexedDB' in window)) return reject(new Error('IndexedDB indisponible'));
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const d = req.result;
        if (!d.objectStoreNames.contains('events')) {
          const s = d.createObjectStore('events', {keyPath:'key'});
          s.createIndex('department','department',{unique:false});
          s.createIndex('year','year',{unique:false});
          s.createIndex('departmentYear',['department','year'],{unique:false});
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('Ouverture du cache impossible'));
    });
    return dbPromise;
  }
  function departmentOf(event) {
    const postal = String(event.postalCode || event.codepostal || '').replace(/\D/g,'');
    if (postal.length >= 2) return postal.startsWith('97') ? postal.slice(0,3) : postal.slice(0,2);
    return 'inconnu';
  }
  function yearOf(event) {
    const m = String(event.date || '').match(/^(\d{4})/);
    return m ? m[1] : 'inconnue';
  }
  async function cacheEvents(events) {
    const d = await db();
    const tx = d.transaction('events','readwrite');
    const store = tx.objectStore('events');
    for (const event of events || []) {
      const department = departmentOf(event), year = yearOf(event);
      store.put({key:`${department}:${year}:${event.id}`,department,year,event,storedAt:new Date().toISOString()});
    }
    await new Promise((resolve,reject) => {tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});
  }
  async function allCached() {
    const d = await db();
    return new Promise((resolve,reject) => {
      const req=d.transaction('events','readonly').objectStore('events').getAll();
      req.onsuccess=()=>resolve(req.result||[]);req.onerror=()=>reject(req.error);
    });
  }
  async function deletePartition(department, year) {
    const d=await db();
    const tx=d.transaction('events','readwrite');
    const index=tx.objectStore('events').index('departmentYear');
    const range=IDBKeyRange.only([department,year]);
    index.openCursor(range).onsuccess=e=>{
      const cursor=e.target.result;
      if(cursor){cursor.delete();cursor.continue();}
    };
    await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});
    const removed=readJSON('prospection-drone-cache-exclusions-v1',[]);
    if(!removed.some(x=>x.department===department&&x.year===year)){
      removed.push({department,year,deletedAt:new Date().toISOString()});
      localStorage.setItem('prospection-drone-cache-exclusions-v1',JSON.stringify(removed));
    }
  }
  async function clearCache() {
    const d=await db();
    await new Promise((resolve,reject)=>{
      const tx=d.transaction('events','readwrite');tx.objectStore('events').clear();
      tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);
    });
    localStorage.setItem('prospection-drone-cache-exclusions-v1','[]');
  }
  async function cleanExpired() {
    const now=new Date().toISOString().slice(0,10);
    const rows=await allCached();
    const d=await db(), tx=d.transaction('events','readwrite'), store=tx.objectStore('events');
    let count=0;
    rows.forEach(row=>{if(row.event?.date && row.event.date<now){store.delete(row.key);count++;}});
    await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});
    return count;
  }
  function bytes(rows) {
    return new Blob([JSON.stringify(rows)]).size;
  }
  function renderHistory() {
    const host=$('settingsCityHistory');
    if(!host)return;
    const history=readJSON(HISTORY_KEY,[]);
    const current=citySettings().city;
    if(!history.length){host.innerHTML='<p class="settings-empty">Aucune ville enregistrée.</p>';return;}
    host.innerHTML=history.map((item,i)=>`<div class="settings-row">
      <div class="settings-row-main"><div class="settings-row-title">${esc(item.city)} ${item.city===current?'· active':''}</div>
      <div class="settings-row-sub">Utilisée ${item.usedAt?new Date(item.usedAt).toLocaleDateString('fr-FR'):'—'}</div></div>
      <div class="settings-actions"><button class="settings-button" data-city-use="${i}">Utiliser</button><button class="settings-button danger" data-city-delete="${i}">Supprimer</button></div>
    </div>`).join('');
    host.querySelectorAll('[data-city-use]').forEach(btn=>btn.addEventListener('click',()=>{
      const item=history[Number(btn.dataset.cityUse)];
      if(!item)return;
      saveCity(item.city,item.coords);
      $('settingsDefaultCity').value=item.city;
      renderHistory();
      feedback(`Ville active : ${item.city}`);
    }));
    host.querySelectorAll('[data-city-delete]').forEach(btn=>btn.addEventListener('click',()=>{
      const next=history.filter((_,i)=>i!==Number(btn.dataset.cityDelete));
      localStorage.setItem(HISTORY_KEY,JSON.stringify(next));renderHistory();
    }));
  }
  function feedback(message) { const el=$('settingsFeedback'); if(el)el.textContent=message; }
  async function renderCache() {
    const summary=$('settingsCacheSummary'),host=$('settingsCacheList');
    if(!summary||!host)return;
    try{
      const rows=await allCached(), groups=new Map();
      rows.forEach(row=>{const key=`${row.department}|${row.year}`;if(!groups.has(key))groups.set(key,{department:row.department,year:row.year,count:0,rows:[]});const g=groups.get(key);g.count++;g.rows.push(row);});
      summary.textContent=`${rows.length.toLocaleString('fr-FR')} événements en cache · ${(bytes(rows)/1024/1024).toFixed(2)} Mo estimés`;
      if(!groups.size){host.innerHTML='<p class="settings-empty">Aucune donnée indexée dans le cache local pour le moment.</p>';return;}
      host.innerHTML=[...groups.values()].sort((a,b)=>a.department.localeCompare(b.department)||a.year.localeCompare(b.year)).map(g=>`<div class="settings-row">
        <div class="settings-row-main"><div class="settings-row-title">Département ${esc(g.department)} · ${esc(g.year)}</div><div class="settings-row-sub">${g.count.toLocaleString('fr-FR')} événements</div></div>
        <button class="settings-button danger" data-cache-delete="${esc(g.department)}|${esc(g.year)}">Supprimer</button>
      </div>`).join('');
      host.querySelectorAll('[data-cache-delete]').forEach(btn=>btn.addEventListener('click',async()=>{
        const [dep,year]=btn.dataset.cacheDelete.split('|');
        if(!confirm(`Supprimer les événements du département ${dep} pour ${year} ? Les favoris et fiches de prospection seront conservés.`))return;
        await deletePartition(dep,year);await renderCache();feedback(`Données ${dep} / ${year} supprimées du cache.`);
      }));
    }catch(error){summary.textContent=`Cache indisponible : ${error.message}`;host.innerHTML='';}
  }
  function renderUserSummary() {
    const host=$('settingsUserSummary');if(!host)return;
    const user=readJSON(USER_KEY,{});
    const items=Object.values(user);
    const favorites=items.filter(x=>x.favorite).length;
    const worked=items.filter(x=>(x.contact&&x.contact!=='todo')||(x.flight&&x.flight!=='unknown')).length;
    host.textContent=`${favorites} favori(s) · ${worked} événement(s) avec un suivi commercial enregistré.`;
  }
  function init() {
    const current=citySettings().city||'La Chapelle-Glain';
    const defaultCity=localStorage.getItem(DEFAULT_KEY)||current;
    $('settingsDefaultCity').value=defaultCity;
    renderHistory();renderCache();renderUserSummary();
    $('settingsSaveDefaultCity').onclick=async()=>{
      const city=$('settingsDefaultCity').value.trim();
      if(!city){feedback('Saisis une ville valide.');return;}
      const history=readJSON(HISTORY_KEY,[]);
      const found=history.find(x=>String(x.city).toLocaleLowerCase('fr')===city.toLocaleLowerCase('fr'));
      try{
        if(window.EventDroneProspection?.setCity) await window.EventDroneProspection.setCity(city,found?.coords);
        else if(found?.coords) saveCity(found.city,found.coords);
        localStorage.setItem(DEFAULT_KEY,city);
        feedback(`Ville par défaut enregistrée et appliquée : ${city}`);
        renderHistory();
      }catch(error){feedback(`Ville non enregistrée : ${error.message}`);}
    };
    $('settingsCleanExpired').onclick=async()=>{const n=await cleanExpired();await renderCache();feedback(`${n} événement(s) expiré(s) supprimé(s) du cache.`);};
    $('settingsClearCache').onclick=async()=>{if(!confirm('Vider toutes les données événementielles téléchargées ? Les favoris et données commerciales seront conservés.'))return;await clearCache();await renderCache();feedback('Cache événementiel vidé.');};
    $('settingsRefresh').onclick=()=>{feedback('Actualisation des sources configurées…');if(typeof window.refresh==='function')window.refresh();else document.getElementById('refresh')?.click();};
  }
  window.addEventListener('prospection-events-loaded',e=>{cacheEvents(e.detail?.events||[]).then(()=>{if(!$('settingsModule')?.hidden)renderCache();}).catch(err=>console.warn('Cache événements:',err));});
  window.EventDroneSettings={init};
})();
