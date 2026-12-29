(()=>{'use strict';
 const supervisor=()=>['admin','referent'].includes(Auth.current()?.role);
 const runnerParams=new URLSearchParams(location.search),runnerAdmin=!Auth.volunteer&&runnerParams.get('runnerAdmin')==='1';let runnerEntryPending=runnerAdmin;
 if(RunnerLink.embedded)document.body.classList.add('runner-embedded');
 let controlKind=null;

 // La lecture d'un dossier distant ne doit jamais écrire dans la file de travail.
 let inspection=null,fromDossiers=false;
 let runnerTicket=new URLSearchParams(location.hash.slice(1)).get('runnerTicket')||null,manualIdentity=null;if(runnerTicket)history.replaceState(null,'',location.pathname+location.search);
 const app=document.querySelector('#app');let current=null,step=1,view='avant',mapHandle=null,mode='home',saveChain=Promise.resolve(),syncTimer=null;let operationBusy=false,formBusy=false,localSaveError=null;const listFilters=new Map();let listEdition=null,consultation=false,returnToSummary=false,activityPending=null,activityTimer=null;
 function activity(event){if(!current||consultation)return;activityPending={id:current,event};if(activityTimer)return;activityTimer=setTimeout(async()=>{activityTimer=null;const p=activityPending;activityPending=null;try{const d=await Storage.get('drafts',p.id);if(d?.server?.state==='draft'&&!d.suspended&&navigator.onLine)await Transport.call('activity',{...p,lease:d.server.lease});}catch(e){if(/AUTORISATION|ACCES|ARCHIVE/.test(e.message)){await Sync.run(p.id);if(current===p.id)await home();}else status(e.message);}},1000);}

 const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));const button=(text,action,cls='')=>`<button type="button" class="${cls}" data-action="${action}">${esc(text)}</button>`;const kindName=k=>k==='pickup'?'Prise en charge':'Restitution';const date=t=>t?new Date(t).toLocaleString('fr-FR'):'—';const stateName=s=>({draft:'En cours',locked:'Signé · verrouillé',final:'Clôturé'})[s]||'Brouillon local';
 const field=(key,label,value='',type='text')=>`<label>${esc(label)}<input data-field="${key}" value="${esc(value)}" type="${type}" ${type==='number'?'min="0" step="1"':''}></label>`;const select=(key,label,values,value)=>`<label>${esc(label)}<select data-field="${key}">${values.map(x=>`<option ${x===value?'selected':''} value="${esc(x)}">${esc(x||'Choisis…')}</option>`).join('')}</select></label>`;
 function toast(s){const el=document.querySelector('#toast');el.textContent=s;el.style.display='block';clearTimeout(el.timer);el.timer=setTimeout(()=>el.style.display='none',5500)}
 function fail(e){console.error(e.message);if(e.message==='SESSION_EXPIRED'){Auth.invalidate();status('Reconnecte-toi pour synchroniser');login();}messageDialog(e.message==='SESSION_EXPIRED'?'Ta session a expiré. Reconnecte-toi ; ton brouillon est conservé.':e.message)}
 function status(msg){const banner=document.querySelector('#service-mode');if(banner)banner.textContent=Service.current()?(Service.sandbox()?'Essai · Les données seront effacées à la fermeture':'SAISON EN COURS'):'Mode en attente de vérification';document.querySelector('#connection').hidden=RunnerLink.embedded&&Service.sandbox();document.querySelector('#connection').textContent=(navigator.onLine?'● En ligne · ':'● Hors ligne · ')+(Service.sandbox()?'Essai en mémoire':msg||'Enregistrement local disponible');document.querySelector('#account').textContent=Auth.current()?.name||'Connexion';document.querySelector('#dossiers').hidden=true;}
 function mutate(fn){const target=current;const pending=saveChain.then(async()=>{if(!target)return;await Storage.update('drafts',target,d=>{if(!d)throw Error('Brouillon introuvable');if(!Auth.allows(d)||d.edition!==Auth.current().edition)throw Error('SESSION_EXPIRED');if(readonly(d))throw Error('Contrôle verrouillé');if(d.deleted||d.suspended)throw Error('Ce contrôle ne permet plus de modification');d.data.reviewed=false;fn(d);d.dirty=true;d.generation=(d.generation||0)+1;d.updatedAt=new Date().toISOString();d.controller=Auth.current()?.name||d.controller;return d;});localSaveError=null;activity('input');status(Service.sandbox()?'Essai conservé uniquement en mémoire':'Sauvegardé sur cet appareil');clearTimeout(syncTimer);Sync.wake();});saveChain=pending.catch(e=>{localSaveError=e;fail(e);});return pending;}
 const get=async()=>{const d=consultation&&inspection?.id===current?inspection:await Storage.get('drafts',current);if(d&&!Auth.allows(d))throw Error('SESSION_EXPIRED');return d;};const readonly=d=>!!d.localState||consultation||d.suspended||d.server?.archived||!!d.server&&((d.server.state!=='draft'&&!d.needsReopen)||d.server.owner!==Auth.actor());
 const deletable=d=>!!d&&!d.localState&&(!d.server||d.server.state==='draft')&&!Object.keys(d.server?.signatures||{}).length;
 const icon=(symbol,label,action,disabled=false)=>`<button class="quiet icon-action" data-action="${action}" aria-label="${label}" title="${label}" ${disabled?'disabled':''}>${symbol}</button>`;
 const clean=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
 const activeLocal=(d,edition)=>Auth.allows(d)&&d.edition===edition&&!d.suspended&&!d.deleted&&!d.server?.archived;
 const unfinished=d=>d.server?.state!=='final'||!!d.dirty||!!d.pendingFinal||!!d.error||!!d.conflicts?.length;
 let workQuery='';
 function localRow(d){return `<div class="entry compact"><div class="between"><h3>${esc(d.data.vehicle.plate||'Véhicule à identifier')}</h3><span class="badge">${esc(stateName(d.localState||d.server?.state))}</span></div><small>${kindName(d.kind)} · ${esc(d.data.vehicle.brand+' '+d.data.vehicle.model)} · ${esc(d.controller)}</small><small>${date(d.updatedAt)} · <strong data-sync-label>${Service.sandbox()?'Essai en mémoire':Sync.pending(d)?'En attente de synchronisation':'Données confirmées'}</strong><span data-local-error="${esc(d.id)}">${esc(localIssue(d))}</span></small><small>Progression : ${Model.progress(d.data,d.kind,d.server||{})} %</small><progress value="${Model.progress(d.data,d.kind,d.server||{})}" max="100" aria-label="Progression du contrôle"></progress><div class="reception-pair">${button(d.server?.state==='final'?'Consulter':'Reprendre','open:'+esc(d.id))}${!Service.sandbox()?`<button type="button" class="secondary" data-action="syncOne:${esc(d.id)}" ${Sync.pending(d)?'':'hidden'}>Synchroniser</button>`:''}</div>${deletable(d)||!Service.sandbox()?`<details class="reception-settings"><summary>Autres actions</summary>${!Service.sandbox()?button('Sauvegarde par e-mail','email:'+esc(d.id),'quiet'):''}${deletable(d)?button('Supprimer ce brouillon','delete:'+esc(d.id),'quiet'):''}</details>`:''}</div>`;}
 async function home(){
  const access=Auth.current();
  if(!access?.name||runnerEntryPending&&access.role!=='admin')return login();
  if(runnerEntryPending){runnerEntryPending=false;return admin();}
  await saveChain;
  const abandoned=document.querySelector('#create')?.dataset.generalPhoto;
  if(abandoned)await Photos.discardLocal([abandoned]);
  if(Auth.current()!==access)return;
  if(!Service.current())await Service.verify();
  mode='home';current=null;inspection=null;fromDossiers=false;consultation=false;returnToSummary=false;
  const ds=(await Storage.all('drafts')).filter(d=>activeLocal(d,access.edition||VEHICLES_CONFIG.edition));
  if(Auth.current()!==access)return;
  const admin=supervisor(),svg=ReceptionUI.icon;
  const sync='<section id="sync-status" class="card" role="status" aria-live="polite">Vérification des synchronisations…</section>';
  if(admin){
    app.innerHTML=`<section class="reception-hub va-page">
      <div class="dossier-title"><h1>Contrôles</h1><button class="quiet va-refresh" data-page="controls" aria-label="Actualiser">${svg('refresh')}</button></div>
      <div class="va-start ${Service.sandbox()?'va-trial':''}">
        <button data-action="new:pickup">${svg('pickup')}Prise en charge</button>
        <button data-action="new:return">${svg('return')}Restitution</button>
        ${Service.sandbox()?'':`<button data-page="video">${svg('video')}Vidéo</button>`}
      </div>
      <h2 class="va-label">À terminer</h2>
      <input id="work-search" type="search" aria-label="Rechercher un contrôle" placeholder="Plaque ou contrôleur" autocomplete="off">
      <p class="va-loading" role="status" id="work-status">Recherche des contrôles de l’équipe…</p>
      <div id="admin-work"></div>${sync}</section>`;
    if(access.role==='referent'){
      const who=document.createElement('p');who.className='va-ref';who.textContent='Référent · '+access.name;
      app.querySelector('.va-start').before(who);
    }
    workQueue(access,ds).catch(fail);
  }else{
    app.innerHTML=`<section class="reception-hub"><h1>Mes contrôles</h1>${sync}
      <section class="card"><h2>Dossiers sur cet appareil</h2>${ds.map(localRow).join('')||'<p class="muted">Pour démarrer, touche Réception ou Restitution en bas de l’écran.</p>'}</section></section>`;
  }
  status();syncBlock();scrollTo(0,0);
 }
 // Une seule ligne par contrôle. Les données en attente restent sur l’appareil.
 async function workQueue(user,drafts){
  const box=app.querySelector('#admin-work'),search=app.querySelector('#work-search'),info=app.querySelector('#work-status');
  const currentPage=()=>box.isConnected&&Auth.current()===user;
  search.value=workQuery;
  let loading=true,records=null,local=drafts;
  function draw(){
   workQuery=search.value;
   const server=new Map((records||[]).map(r=>[r.id,r]));
   const items=new Map();
   for(const d of local){
    const r=server.get(d.id);
    if(!unfinished(d))continue;
    if(records&&d.server&&(!r||r.state==='final')&&!Sync.pending(d)&&!d.conflicts?.length&&!d.error)continue;
    items.set(d.id,{d,r});
   }
   for(const r of server.values())if(r.state!=='final'&&!items.has(r.id))items.set(r.id,{r});
   const entries=[...items.values()].filter(({d,r})=>clean([...Object.values((d||r).data.vehicle),d?.controller,r?.updatedBy].join(' ')).includes(clean(workQuery)));
   box.innerHTML=entries.map(({d,r})=>{
     const row=d||r,v=row.data.vehicle,id=esc(row.id),s=r||d?.server;
     const take=r?.state==='draft'&&!Object.keys(r.signatures||{}).length&&d?.localState!=='final';
     const mine=d&&(!s||s.owner===Auth.actor()&&(!r||d.server?.lease===r.lease));
     const pending=d&&!!Sync.pending(d);
     const checkOwner=take&&(user.role==='admin'||r.owner===Auth.actor()||r.businessStatus==='Bloqué')&&(!d||!d.localState&&d.server?.state==='draft');
     const locked=s?.state==='locked'||d?.localState==='locked';
     const title=d?.localState==='final'?'En attente d’envoi':locked?'Signatures':s?.businessStatus||'Sur cet appareil';
     const resume=checkOwner?button(mine?'Reprendre':'Reprendre la main','referentTakeover:'+id):
       mine?button(d.localState==='final'?'Voir la saisie':'Reprendre','open:'+id):'';
     const release=user.role==='referent'&&take&&!pending&&r.businessStatus==='Bloqué'?button('Débloquer le véhicule','unlock:'+id,'secondary'):'';
     const remove=user.role!=='admin'?'':r&&!pending?button('Supprimer ce dossier','removeRecord:'+id,'quiet'):deletable(d)&&mine?button('Supprimer ce brouillon','delete:'+id,'quiet'):'';
     const progress=d?Model.progress(d.data,d.kind,d.server||{}):null;
     return `<article class="card entry compact va-task">
       <div class="between"><h3>${esc(v.plate||'Véhicule à identifier')}</h3><span class="rec-status ${title==='Bloqué'?'blocked':''}">${esc(title)}</span></div>
       <p>${kindName(row.kind)} · ${esc(d?.controller||r?.updatedBy||'Équipe')}</p>
       ${d?`<small><strong data-sync-label>${Service.sandbox()?'Essai en mémoire':pending?'En attente de synchronisation':'Données confirmées'}</strong><span data-local-error="${id}">${esc(localIssue(d))}</span></small>
       <progress value="${progress}" max="100" aria-label="Progression du contrôle"></progress>`:`<small>${esc(date(r.lastActivityAt||r.updatedAt))}</small>`}
       <div class="reception-pair">${resume}${release}${s?button('Consulter','inspect:'+id,'secondary'):''}
       ${d&&!Service.sandbox()?`<button type="button" class="secondary" data-action="syncOne:${id}" ${pending?'':'hidden'}>Synchroniser</button>`:''}</div>
       ${remove||d&&!Service.sandbox()?`<details class="reception-settings"><summary>Autres actions</summary>${d&&!Service.sandbox()?button('Sauvegarde par e-mail','email:'+id,'quiet'):''}${remove}</details>`:''}
     </article>`;
   }).join('')||(loading?'':workQuery?'<p>Aucun contrôle pour cette recherche.</p><button class="quiet" id="work-clear">Effacer la recherche</button>':'<p class="muted">Aucun contrôle à terminer.</p>');
   const reset=box.querySelector('#work-clear');if(reset)reset.onclick=()=>{search.value='';draw();search.focus()};
  }
  search.oninput=draw;draw();
  try{
   if(!navigator.onLine)throw Error('offline');
   const rows=await Transport.call('adminList',{edition:user.edition,archived:false});
   const fresh=await Storage.all('drafts');
   if(!currentPage())return;
   records=rows;local=fresh.filter(d=>activeLocal(d,user.edition));info.hidden=true;
  }catch(e){
   if(!currentPage())return;
   if(e.message==='SESSION_EXPIRED')throw e;
   info.textContent='Liste de l’équipe indisponible. Seules les saisies de cet appareil sont affichées.';
  }
  loading=false;draw();
 }

 async function critical(label,operation){const dlg=document.createElement('dialog');dlg.innerHTML='<p role="status"></p><progress aria-label="Enregistrement local"></progress>';dlg.querySelector('p').textContent=label;dlg.oncancel=e=>e.preventDefault();document.body.append(dlg);dlg.showModal();try{return await operation();}finally{dlg.remove();}}
 let syncStatusVersion=0;
 function localIssue(d){
  const message=d.conflicts?.length?'Conflit à résoudre':d.error||'';
  return message?' · '+message:'';
 }
 function refreshLocalRows(box,drafts){
  const byId=new Map(drafts.map(d=>[d.id,d]));
  for(const field of box.parentElement.querySelectorAll('[data-local-error]')){
   const d=byId.get(field.dataset.localError),entry=field.closest('.entry');
   if(!entry)continue;
   if(!d||!Auth.allows(d)||d.deleted||d.suspended||d.edition!==Auth.current()?.edition){entry.remove();continue;}
   if(entry.classList.contains('va-task')&&!unfinished(d)){entry.remove();continue;}
   const pending=!!Sync.pending(d);
   field.textContent=localIssue(d);
   entry.querySelector('[data-sync-label]').textContent=pending?'En attente de synchronisation':'Données confirmées';
   const send=entry.querySelector('[data-action^="syncOne:"]');
   if(send)send.hidden=!pending;
  }
  const queue=box.parentElement.querySelector('#admin-work');
  if(queue&&!queue.children.length&&app.querySelector('#work-status')?.hidden)queue.innerHTML='<p class="muted">Aucun contrôle à terminer.</p>';
 }
 async function syncBlock(){
  const version=++syncStatusVersion;
  const box=document.querySelector('#sync-status'),alert=document.querySelector('[data-sync-current]');
  if(!box&&!alert)return;
  if(Service.sandbox()){if(box)box.textContent='Essai sur cet appareil. Aucun envoi.';return;}
  try{
   if(alert){
    const d=await Storage.get('drafts',alert.dataset.syncCurrent);
    if(!alert.isConnected||version!==syncStatusVersion||!d||!Auth.allows(d))return;
    alert.hidden=!d.error;alert.querySelector('span').textContent=d.error||'';
    return;
   }
   const drafts=await Storage.all('drafts');
   const state=await Sync.state(drafts);
   if(!box.isConnected||version!==syncStatusVersion)return;
   refreshLocalRows(box,drafts);
   const green=!state.count&&!state.active&&!state.problem;
   const blue=state.active&&navigator.onLine&&!state.problem;
   box.style.borderLeft='5px solid '+(green?'#26744e':blue?'#287ab5':'#c87920');
   box.replaceChildren();
   const title=document.createElement('strong');
   title.textContent=green?'Tout est synchronisé':blue?'Synchronisation en cours':'Synchronisation en attente';
   const detail=document.createElement('p');
   detail.textContent='Éléments restants : '+state.count+(state.problem?' · '+state.problem:'');
   const advice=document.createElement('small');
   advice.textContent=green?'Tu peux fermer l’application':blue?'Garde l’application ouverte':'Garde l’application ouverte pour reprendre les transferts';
   box.append(title,detail,advice);
  }catch(e){if(box?.isConnected&&version===syncStatusVersion)box.textContent='État de synchronisation indisponible : '+e.message;}
 }
 window.addEventListener('bg-local-change',syncBlock);window.addEventListener('bg-sync-change',syncBlock);
 function login(){
  ReceptionUI.tabs(null);if(typeof VehicleAdmin!=='undefined')VehicleAdmin.clear();inspection=null;fromDossiers=false;consultation=false;returnToSummary=false;workQuery='';listFilters.clear();if(RunnerLink.embedded){document.querySelectorAll('dialog').forEach(d=>d.remove());current=null;app.innerHTML='<h1>Session terminée</h1><p>Reviens dans Runner pour rouvrir Réception véhicules.</p>';return;}current=null;document.querySelectorAll('dialog').forEach(d=>d.remove());mode='login';document.querySelector('#dossiers').hidden=true;
  if(Auth.volunteer){
    document.querySelector('#account').textContent='Connexion';
    ReceptionUI.entry(app,async(first,last,code)=>{
      if(formBusy||operationBusy)return;
      formBusy=true;
      try{
        await Auth.volunteerLogin(first,last,code);
        document.body.classList.remove('asking-controller');
        await home();Sync.wake();
      }finally{formBusy=false;}
    });
    scrollTo(0,0);return;
  }
  app.innerHTML=`<a class="button quiet" target="_top" href="https://runner-fb.github.io/planning-pwa/">← Retour appli Runner</a><h1>Code d’accès</h1><form id="login" class="card"><label>Code d’accès<div class="password-control"><input id="access-code" name="code" type="password" required autocomplete="current-password"></div></label><button type="button" class="quiet" data-action="toggleCode" aria-controls="access-code" aria-pressed="false">Afficher le code</button><button type="submit">Valider le code</button></form>`;}
 function confirmDialog(message){return new Promise(resolve=>{const dlg=document.createElement('dialog');dlg.innerHTML=`<h2>Confirmation</h2><p>${esc(message)}</p><div class="actions"><button data-confirm>Confirmer</button><button data-cancel class="secondary">Annuler</button></div>`;document.body.append(dlg);dlg.showModal();const finish=value=>{dlg.remove();resolve(value)};dlg.querySelector('[data-confirm]').onclick=()=>finish(true);dlg.querySelector('[data-cancel]').onclick=()=>finish(false);dlg.oncancel=()=>finish(false);});}
 function messageDialog(message){const dlg=document.createElement('dialog');dlg.innerHTML='<h2>Information</h2><p>'+esc(message)+'</p><button>Fermer</button>';document.body.append(dlg);dlg.showModal();dlg.querySelector('button').onclick=()=>dlg.remove();dlg.oncancel=()=>dlg.remove();}
 const viewLabel=v=>({avant:'Avant',arriere:'Arrière',droite:'Droite',gauche:'Gauche',interieur:'Intérieur'})[v]||v;
 async function renderKeepingScroll(){const x=scrollX,y=scrollY;await render();scrollTo(x,y);}
 async function remember(){if(!current||consultation)return;await saveChain;const d=await get();if(d)await Storage.update('drafts',d.id,f=>({...f,ui:{step,view}}));}
 async function resume(){const d=await get();step=Math.min(5,d?.ui?.step||(d?.server?.state==='locked'?5:1));view=d?.ui?.view||'avant';await render();}
 async function goSignatures(){await saveChain;const d=await get();if(!readonly(d))await mutate(x=>{x.data.reviewed=true;});Sync.wake();step=5;await render();}

 async function identity(){mode='identity';manualIdentity=null;const admin=Auth.current()?.role==='admin';app.innerHTML='<h1>'+ (admin?'Quel référent intervient ?':'Qui réalise le contrôle ?')+'</h1><p>Chargement des personnes autorisées…</p>';let result;try{result=await Transport.call('identities',{handoff:runnerTicket});}catch(e){if(admin){app.innerHTML='<h1>Référents indisponibles</h1><p>'+esc(e.message)+'</p><button id="retry-identities">Réessayer</button>';document.querySelector('#retry-identities').onclick=()=>identity().catch(fail);return;}result={people:[],warning:'Liste des contrôleurs indisponible. Réessaie ou indique ton identité.'};}if(!result.selected)runnerTicket=null;app.innerHTML='<h1>'+ (admin?'Quel référent intervient ?':'Qui réalise le contrôle ?')+'</h1><p>Ton identité sera enregistrée dans l’historique.</p>'+(result.warning?'<p role="status">'+esc(result.warning)+'</p>':'')+'<form id="identity" class="card"><label>Identité<select name="personId" required><option value="">Choisis ton nom</option>'+result.people.map(p=>'<option value="'+esc(p.id)+'" '+(p.id===result.selected?'selected':'')+'>'+esc(p.name)+'</option>').join('')+(!admin?'<option value="manual">Je ne suis pas dans la liste</option>':'')+'</select></label><p id="manual-name"></p><button>Continuer</button></form>';const select=document.querySelector('[name=personId]');select.onchange=async()=>{runnerTicket=null;if(select.value!=='manual')return;const value=await new Promise(resolve=>{const dlg=document.createElement('dialog');dlg.innerHTML='<h2>Ton identité pour ce contrôle</h2><form><label>Prénom<input name="first" required maxlength="60"></label><label>Nom<input name="last" required maxlength="60"></label><button>Valider</button><button type="button">Annuler</button></form>';document.body.append(dlg);dlg.showModal();const finish=value=>{dlg.remove();resolve(value);};dlg.querySelector('form').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target),first=String(f.get('first')).trim(),last=String(f.get('last')).trim();if(first&&last)finish({first,last});};dlg.querySelector('[type=button]').onclick=()=>finish(null);dlg.oncancel=()=>finish(null);});manualIdentity=value;if(!value)select.value='';document.querySelector('#manual-name').textContent=value?value.first+' '+value.last:'';};}

 async function newControl(kind){consultation=false;inspection=null;returnToSummary=false;current=null;if(!Auth.current()?.name){login();return;}mode='new';app.innerHTML=`<span class="eyebrow">${kindName(kind)}</span><h1>Identifie le véhicule</h1><form id="create" data-kind="${kind}" data-id="${crypto.randomUUID()}" class="card compact-form"><div class="split"><label>Immatriculation<input name="plate" required pattern="[A-Z]{2}[0-9]{3}[A-Z]{2}" maxlength="7" autocapitalize="characters" placeholder="AA123BB" inputmode="text"></label><label>Type<select name="type">${Model.types.map(t=>`<option>${t}</option>`).join('')}</select></label><label>Marque<input name="brand" required maxlength="100"></label><label>Modèle<input name="model" required maxlength="100"></label><label>Couleur<input name="color" required maxlength="100"></label></div><h3>Photo générale</h3><div id="new-general-photo"></div>${button('📷 Prendre photo','newPhoto','secondary')}<p id="plate-check" role="status">Renseigne l’immatriculation pour vérifier sa disponibilité.</p>${kind==='return'?'<div class="warning">Utilise cette création exceptionnelle uniquement si aucun état des lieux initial n’est disponible.</div><input type="hidden" name="withoutInitial" value="1">':''}<div class="actions"><button>Créer la fiche</button>${button('Annuler','cancelStart','secondary')}</div></form>`;
  if(kind==='pickup'&&Auth.current()?.role==='admin')plannedChoice(app.querySelector('#create'),Auth.current()).catch(fail);
  scrollTo(0,0);
 }
 async function returnSelection(){
  const user=Auth.current();
  mode='returnSelection';consultation=false;current=null;inspection=null;returnToSummary=false;
  app.innerHTML='<h1>Restitution</h1><p role="status">Recherche des véhicules…</p>';
  scrollTo(0,0);
  let rows;
  try{
    const cache=await Storage.get('meta','returns:'+Auth.actor());
    rows=!navigator.onLine&&cache?.edition===user.edition?cache.rows:await Transport.call('returnCandidates');
  }catch(e){
    if(e.message==='SESSION_EXPIRED')throw e;
    if(Auth.current()!==user||mode!=='returnSelection')return;
    app.innerHTML='<h1>Restitution</h1><p role="alert">'+(navigator.onLine?'Impossible de charger les véhicules.':'La liste des véhicules n’est pas encore disponible hors ligne. Reconnecte-toi puis réessaie.')+'</p><div class="actions">'+returnButton()+button('Réessayer','new:return')+'</div>';
    return;
  }
  if(Auth.current()!==user||mode!=='returnSelection')return;
  app.innerHTML=returnButton()+'<h1>Restitution</h1><label>Véhicule<select id="return-vehicle"><option value="">Choisis le véhicule</option>'+rows.map(r=>'<option value="'+esc(r.id)+'">'+esc(r.vehicle.plate+' · '+r.vehicle.brand+' '+r.vehicle.model)+'</option>').join('')+'<option value="missing">Mon véhicule n’apparaît pas dans la liste</option></select></label><section id="return-preview"></section>';document.querySelector('#return-vehicle').onchange=async e=>{try{const id=e.target.value,box=document.querySelector('#return-preview');box.innerHTML='';if(id==='missing'){await newControl('return');return;}if(!id)return;const cached=await Storage.get('meta','initial:'+Auth.current().edition+':'+id);const initial=cached?.record||await Transport.call('returnInitial',{id});if(!cached)await Storage.put('meta',{id:'initial:'+Auth.current().edition+':'+id,record:initial});const r={id,vehicle:initial.data.vehicle,photo:initial.data.generalPhoto?(await Storage.get('photos',initial.data.generalPhoto))?.data:null};if(document.querySelector('#return-vehicle')?.value!==id)return;box.innerHTML='<div class="card"><h2>'+esc(r.vehicle.plate)+'</h2><p>'+esc([r.vehicle.type,r.vehicle.brand,r.vehicle.model,r.vehicle.color].join(' · '))+'</p><div id="return-photo"></div><div class="actions">'+button('Restituer véhicule','return:'+id)+'</div></div>';if(r.photo){const im=new Image();im.src=r.photo;im.alt='Photo générale';im.className='general-preview';box.querySelector('#return-photo').append(im);}}catch(e){fail(e)}};}
 async function makeLocal(kind,data,opts={}){view='avant';returnToSummary=false;const id=opts.id||crypto.randomUUID(),modeEpoch=Service.current().epoch,sandbox=Service.sandbox();await critical('Enregistrement local du contrôle…',async()=>{const existing=await Storage.get('drafts',id);if(Service.current().epoch!==modeEpoch)throw Error('MODE_CHANGE : recommence dans le mode actuel');if(!existing){const d={id,sandbox,creationOp:id,owner:Auth.actor(),modeEpoch:Service.current().epoch,edition:Auth.current().edition,kind,data:Model.clone(data),server:null,base:Model.clone(data),dirty:true,generation:1,controller:Auth.current().name,updatedAt:new Date().toISOString(),conflicts:[],removedPhotos:[],initialId:opts.initialId||null,initialLoaded:!!opts.initialId,withoutInitial:!!opts.withoutInitial};await Storage.put('drafts',d);}});consultation=false;current=id;step=2;Sync.wake();await render();}
 let plateSequence=0;
 async function checkPlate(form){
  const seq=++plateSequence,plate=Model.plate(form.elements.plate.value),out=form.querySelector('#plate-check');
  const currentPlate=()=>form.isConnected&&seq===plateSequence&&Model.plate(form.elements.plate.value)===plate;
  delete form.dataset.duplicate;
  out.className='';
  if(!/^[A-Z]{2}[0-9]{3}[A-Z]{2}$/.test(plate)){
   out.textContent='Renseigne l’immatriculation pour vérifier sa disponibilité.';
   return;
  }
  out.textContent='Vérification du véhicule…';
  try{
   const duplicate=(await Storage.all('drafts')).some(d=>!d.deleted&&!d.suspended&&d.edition===Auth.current()?.edition&&d.data.vehicle.plate===plate);
   if(!currentPlate())return;
   if(duplicate)throw Error('Ce véhicule possède déjà un contrôle local');
   await Transport.call('availability',{plate,kind:form.dataset.kind});
   if(!currentPlate())return;
   out.className='success';out.textContent='Aucun dossier existant, tu peux continuer.';
  }catch(e){
   if(!currentPlate())return;
   const duplicate=/débloquer|existe|possède déjà/.test(e.message);
   if(duplicate)form.dataset.duplicate=plate;
   out.className='error';
   out.textContent=duplicate?'Un dossier existe déjà. Reprends la fiche ou demande à un référent de la débloquer.':e.message;
   if(duplicate&&form.dataset.kind==='return'){
    const link=document.createElement('button');link.type='button';link.dataset.action='new:return';
    link.className='secondary';link.textContent='Choisir le dossier existant';out.append(document.createElement('br'),link);
   }
  }
 }
 async function importRecord(id){
  const access=Auth.current();
  await saveChain;
  const local=await Storage.get('drafts',id);
  if(local&&!Auth.allows(local))throw Error('Accès non autorisé');
  if(local?.deleted)throw Error('DOSSIER_SUPPRIME');
  if(!consultation&&local){
   if(local.suspended)throw Error(local.error||'Autorisation remplacée');
   current=id;Sync.wake();return;
  }
  const offline=!navigator.onLine;
  if(offline&&!local?.server)throw Error('Ce dossier n’est pas enregistré sur cet appareil. Reconnecte-toi pour le récupérer.');
  const s=offline?local.server:await Transport.call('read',{id});
  if(!access?.name||access!==Auth.current()||s?.id!==id)throw Error('SESSION_EXPIRED');
  const copy={id,edition:s.edition,kind:s.kind,data:Model.clone(s.data),base:Model.clone(s.data),server:s,dirty:false,
   generation:0,controller:s.updatedBy,updatedAt:s.updatedAt,conflicts:[],removedPhotos:[],initialLoaded:!!s.initialId,initialId:s.initialId};
  if(consultation){
   if(!supervisor())throw Error('Accès référent requis');
   inspection={...copy,offline,hasPending:!!local&&(Sync.pending(local)||!!local.conflicts?.length)};
  }else{
   await Storage.update('drafts',id,existing=>existing||copy);
  }
  current=id;
 }
 let archiveList=false,listSequence=0;
 const dossierBack=()=>button(archiveList?'‹ Archives':'‹ Dossiers',archiveList?'archives':'list','secondary');
 const returnButton=()=>fromDossiers&&supervisor()?dossierBack():button(supervisor()?'‹ Contrôles':'Accueil','home','quiet');
 async function cancelStart(){
  const form=document.querySelector('#create');
  if(!form)return;
  const photo=form.dataset.generalPhoto;
  if((photo||[...form.querySelectorAll('input:not([type=hidden])')].some(i=>i.value.trim()))&&
     !await confirmDialog('Abandonner la saisie de cette fiche et sa photo ?'))return;
  if(photo){await Photos.discardLocal([photo]);delete form.dataset.generalPhoto;}
  if(form.dataset.kind==='return')return returnSelection();
  return home();
 }
 async function list(edition,archives=false){
  if(!supervisor()||archives&&Auth.current()?.role!=='admin')throw Error('Accès administrateur requis');
  await saveChain;
  const seq=++listSequence;
  mode='list';current=null;inspection=null;consultation=true;archiveList=archives;fromDossiers=true;returnToSummary=false;
  const ed=edition||Auth.current().edition;listEdition=ed;
  const key=ed+':'+archives,filter=listFilters.get(key)||{query:'',state:'',y:0};listFilters.set(key,filter);
  const access=Auth.current();
  status();scrollTo(0,0);
  app.innerHTML=`<section class="reception-hub va-page">
   <div class="dossier-title"><h1>${archives?'Archives':'Dossiers véhicules'}</h1>
   <button class="quiet va-refresh" data-page="${archives?'archives':'list'}" aria-label="Actualiser">${ReceptionUI.icon('refresh')}</button></div>
   <div class="va-docs" ${access.role==='referent'?'hidden':''} role="group"  aria-label="Documents">
    <button data-page="list" aria-pressed="${!archives}">${ReceptionUI.icon('list')}Signés</button>
    <button data-page="archives" aria-pressed="${archives}">${ReceptionUI.icon('archives')}Archives</button>
   </div>
   <div id="dossier-list"><p role="status">Chargement des dossiers…</p></div></section>`;
  const content=document.querySelector('#dossier-list');
  const local=(await Storage.all('drafts')).filter(d=>activeLocal(d,ed)&&d.server?.state==='final');
  if(!content.isConnected||access!==Auth.current())return;
  const saved=new Set(local.map(d=>d.id));
  let rows,offline=false;
  try{
    if(!navigator.onLine)throw Error('offline');
    rows=await Transport.call('adminList',{edition:ed,archived:archives});
  }catch(e){
    if(!content.isConnected||access!==Auth.current())return;
    if(e.message==='SESSION_EXPIRED')throw e;
    if(archives||navigator.onLine){content.innerHTML='<p class="va-note" role="alert">Liste indisponible. Reconnecte-toi puis actualise la page.</p>';return;}
    rows=local.map(d=>d.server);offline=true;
  }
  if(seq!==listSequence||!content.isConnected||Auth.current()!==access)return;
  // Le parc regroupe par plaque, ici chaque état des lieux signé reste consultable.
  const linked=new Set(rows.map(r=>r.initialId).filter(Boolean));
  const visible=(archives?rows:rows.filter(r=>r.state==='final')).sort((a,b)=>String(b.updatedAt||'').localeCompare(String(a.updatedAt||'')));
  content.innerHTML=`${offline?'<p class="va-note">Hors connexion. Seuls les documents de cet appareil sont disponibles.</p>':''}
  <div class="reception-search"><label>Rechercher<input type="search" id="search" placeholder="Plaque ou nom" autocomplete="off"></label>
  <label>Document<select id="filter"><option value="">Tous</option><option value="pickup">Prise en charge</option><option value="return">Restitution</option></select></label></div>
  <div id="dossier-count" role="status"></div><div id="results"></div>`;
  const q=content.querySelector('#search'),state=content.querySelector('#filter');
  q.value=filter.query;state.value=filter.state;
  function results(){
    filter.query=q.value;filter.state=state.value;
    const entries=visible.filter(r=>(!state.value||r.kind===state.value)&&clean([r.archiveReference,r.updatedBy,...Object.values(r.data.vehicle)].join(' ')).includes(clean(q.value)));
    content.querySelector('#dossier-count').textContent=entries.length+' dossier'+(entries.length<=1?'':'s')+(entries.length<visible.length?' sur '+visible.length:'');
    content.querySelector('#results').innerHTML=entries.map(r=>{
      const v=r.data.vehicle,canManage=access.role==='admin'&&!offline&&!archives&&!linked.has(r.id);
      const act=(text,action,kind='secondary')=>button(text,action+':'+esc(r.id),kind);
      const share=!archives&&!offline&&!Service.sandbox();
      const backup=!archives&&saved.has(r.id)&&!Service.sandbox();
      return `<article class="card reception-record va-document">
       <div class="between"><h2>${esc(v.plate||'Sans plaque')}</h2><strong class="rec-status ${r.kind==='return'?'va-return':''}">${kindName(r.kind)}</strong></div>
       <p>${esc([v.brand,v.model,r.updatedBy].filter(Boolean).join(' · '))}</p>
       <small>${esc(date(r.updatedAt||r.createdAt))}${archives?' · '+esc(r.archiveReference||'Archive'):''}</small>
       <div class="reception-pair">${act('Consulter','inspect','')}${share?act('Partager le PDF','shareRecord'):''}</div>
       ${canManage||backup?`<details><summary>Autres actions</summary>
       ${backup?act('Sauvegarde par e-mail','email','secondary'):''}
       ${canManage?act('Supprimer ce dossier','removeRecord','quiet'):''}</details>`:''}
      </article>`;
    }).join('')||(visible.length?'<p>Aucun résultat. Essaie une autre plaque ou change le filtre.</p><button id="reset-list" type="button">Effacer les filtres</button>':archives?'<p>Il n’y a aucun dossier archivé.</p>':'<p class="muted">Les états des lieux apparaîtront ici une fois signés et synchronisés.</p>');
    const reset=document.querySelector('#reset-list');if(reset)reset.onclick=()=>{q.value='';state.value='';results();q.focus()};
  }
  q.oninput=state.onchange=results;results();scrollTo(0,filter.y);
 }



 async function referentAction(action,id){if(!supervisor()||Auth.current().role==='referent'&&!['inspect','shareRecord','referentTakeover','unlock'].includes(action))throw Error('Accès référent requis');if(action==='inspect'||action==='shareRecord'){consultation=true;await importRecord(id);step=5;await render();if(action==='shareRecord')await pdf();return;}const r=await Transport.call('read',{id});if(action==='referentTakeover'){
  const oldLocal=await Storage.get('drafts',id);
  const own=oldLocal&&!oldLocal.deleted&&!oldLocal.suspended&&oldLocal.edition===Auth.current()?.edition&&
   oldLocal.server?.lease&&oldLocal.server.lease===r.lease&&r.owner===Auth.actor()&&r.state==='draft'&&
   (!r.modeEpoch||r.modeEpoch===Service.current().epoch)&&oldLocal.server.owner===r.owner;
  if(own&&(oldLocal.server.revision===r.revision||Sync.pending(oldLocal)||oldLocal.conflicts?.length)){
   current=id;inspection=null;consultation=false;returnToSummary=false;Sync.wake();await resume();return;
  }
  const pending=oldLocal&&(Sync.pending(oldLocal)||oldLocal.conflicts?.length);
  const question=pending?'Des modifications locales restent à envoyer. Reprendre la version du serveur remplacera le brouillon de ce téléphone et retirera la main aux autres appareils. Continuer ?':'Reprendre ce contrôle ? Les autres appareils perdront leur droit de modification.';
  if(!await confirmDialog(question))return;
  if(pending)await Storage.put('meta',{id:'before-takeover:'+id+':'+Date.now(),draft:oldLocal});
  const saved=await Transport.call('takeover',{id,revision:r.revision,op:crypto.randomUUID()});await Storage.put('drafts',{id,edition:saved.edition,kind:saved.kind,data:Model.clone(saved.data),base:Model.clone(saved.data),server:saved,dirty:false,generation:0,controller:saved.updatedBy,conflicts:[],removedPhotos:[]});current=id;consultation=false;returnToSummary=false;view='avant';step=1;await render();return;}
 if(action==='unlock'){if(!await confirmDialog('Débloquer '+r.data.vehicle.plate+' ? '+(r.initialId&&!Service.sandbox()?'La prise en charge et la restitution en cours seront archivées ensemble. ':'Le contrôle en cours sera archivé. ')+'Les informations seront conservées et la plaque sera de nouveau disponible.'))return;await Transport.call('archiveControl',{id,revision:r.revision,op:crypto.randomUUID()});}else{if(!await confirmDialog('Supprimer ce dossier ?'))return;const signed=r.state!=='draft'||Object.keys(r.signatures||{}).length>0;if(signed&&!await confirmDialog('Ce dossier est signé. Confirme une seconde fois sa suppression.'))return;await Transport.call('deleteControl',{id,revision:r.revision,op:crypto.randomUUID(),confirm:true,confirmSigned:signed});}const fleet=mode==='fleet';await Sync.run();if(fleet){await admin('fleet','');toast('Véhicule débloqué. La fiche est archivée.');}else if(mode==='home')await home();else await list();}
 async function render(){await saveChain;if(!Auth.current()?.name){login();return;}const d=await get();if(!Auth.current()?.name){login();return;}if(!d||d.deleted||d.suspended)return home();mode='control';controlKind=d.kind;const readNote=consultation?'<p class="readonly">'+(inspection?.offline?'Lecture seule · dernière version reçue sur cet appareil.':'Lecture seule · version du serveur.')+(inspection?.hasPending?' Des modifications locales restent sur cet appareil.':'')+'</p>':'';const ro=readonly(d)||d.edition!==(Auth.current()?.edition||VEHICLES_CONFIG.edition);if(d.server?.state==='final'||d.edition!==(Auth.current()?.edition||VEHICLES_CONFIG.edition))step=5;const v=d.data.vehicle;if(d.localState==='final'||d.server?.state==='final'){app.innerHTML=`<h1>${esc(v.plate)}</h1>${readNote}<p><span class="badge">Clôturé</span> · ${esc(v.brand+' '+v.model)} · ${Service.sandbox()?'Essai':d.dirty?'Synchronisation en attente':'Synchronisé'}</p><section id="panel" class="card"><div class="actions closed-actions">${!Service.sandbox()?button('Voir le PDF','pdf'):''}${button('Voir les avenants','amendments','secondary')}${navigator.onLine&&!Service.sandbox()&&Auth.current()?.role==='admin'&&d.kind==='pickup'&&!d.server?.archived?button('Créer un avenant','amendment','secondary'):''}${returnButton()}</div></section>`;const closed=document.createElement('section');const info=document.createElement('p');info.textContent=[kindName(d.kind),v.type,v.color,d.data.mileage!=null?d.data.mileage+' km':'',d.data.fuel?'Carburant · '+d.data.fuel:'',d.data.remarks].filter(Boolean).join(' · ');closed.append(info);closed.className='card';document.querySelector('#panel').append(closed);if(d.server?.state!=='final')closed.textContent='Contrôle terminé sur cet appareil. Synchronisation et PDF en attente de confirmation.';else{const videoBox=document.createElement('section');closed.append(videoBox);Videos.mount(videoBox,d.id,fail);}status(consultation?'Consultation en lecture seule':Sync.pending(d)?'Synchronisation en attente':'Données locales enregistrées');return;}app.innerHTML=`<div class="between"><div><span class="eyebrow">${kindName(d.kind)} · ${esc(d.edition)}</span><h1>${esc(v.plate)}</h1><p class="muted">${esc(v.brand+' '+v.model)} · ${esc(v.type)}</p></div>${returnButton()}</div>${readNote}${d.kind==='return'&&!d.server?.initialId&&!d.initialLoaded?'<div class="warning">Retour sans état des lieux initial disponible.</div>':''}${!consultation?`<p class="error" data-sync-current="${esc(d.id)}" ${d.error?'':'hidden'}><span>${esc(d.error)}</span> ${button('Réessayer','sync','secondary')}</p>`:''}${d.duplicates?`<section class="warning"><h2>Un contrôle est déjà ouvert</h2>${d.duplicates.map(x=>`<p><strong>${esc(x.plate)} — ${esc(x.controller)}</strong><br>Dernière activité : ${date(x.updatedAt)}</p><progress value="${x.progress}" max="100"></progress><p>${x.controller===Auth.current()?.name?'Tu as déjà un contrôle en cours. Reprends-le pour continuer.':'Avant de continuer, va voir '+esc(x.controller)+' pour savoir où il en est.'}</p>${button('Reprendre ce brouillon','takeover:'+x.id,'secondary')}`).join('')}<div class="actions">${button('Annuler','cancelDuplicate','secondary')}</div></section>`:''}${d.conflicts?.length?`<div class="warning">${d.conflicts.length} conflit(s) à résoudre. ${button('Comparer les valeurs','conflicts','secondary')}</div>`:''}${d.server?.state==='final'?'<p class="readonly">Dossier clôturé : consultation du récapitulatif, des photos et du PDF.</p>':''}<nav class="steps">${['Véhicule','Compteur','Extérieur','Intérieur','Récapitulatif'].map((s,i)=>(d.server?.state==='final'||d.edition!==(Auth.current()?.edition||VEHICLES_CONFIG.edition))&&i!==4?'':button((i+1)+'. '+s,'step:'+(i+1),step===i+1?'active':'')).join('')}</nav><section id="panel" class="card compact-form"></section>`;const panel=document.querySelector('#panel');
 if(step===1){panel.innerHTML=`<h2>Le véhicule</h2><p class="readonly">Immatriculation : <strong>${esc(v.plate)}</strong></p><div class="split">${field('vehicle.brand','Marque',v.brand)}${field('vehicle.model','Modèle',v.model)}${field('vehicle.color','Couleur',v.color)}${select('vehicle.type','Type de véhicule',Model.types,v.type)}</div><div data-photo-slot="generalPhoto"></div><div class="actions navigation-actions">${fromDossiers&&supervisor()?dossierBack():button('Retour','home','quiet')}${button('Continuer','step:2')}</div>`;await photoSlot(panel.querySelector('[data-photo-slot]'),d,'generalPhoto',ro);}
 if(step===2){panel.innerHTML=`<h2>Compteur et carburant</h2><div class="measurement-grid"><section>${field('mileage','Kilométrage',d.data.mileage??'','number')}<div data-photo-slot="meterPhoto"></div></section><section>${select('fuel','Niveau de carburant',['',...Model.fuels],d.data.fuel)}<div data-photo-slot="fuelPhoto"></div></section></div><div class="actions navigation-actions">${button('Retour','step:1','quiet')}${button('Continuer','step:3')}</div>`;for(const slot of panel.querySelectorAll('[data-photo-slot]'))await photoSlot(slot,d,slot.dataset.photoSlot,ro);}
 if(step===3||step===4){const views=step===4?['interieur']:Model.views.slice(0,4);if(!views.includes(view))view=views[0];const damages=Object.values(d.data.damages).filter(x=>x.view===view);panel.innerHTML=`<h2>${step===4?'État intérieur':'État extérieur · '+viewLabel(view)} <span class="required">*</span></h2><p class="muted">Touche le plan à l'endroit du dommage pour le déclarer, tu peux ensuite déplacer la croix si besoin.</p>${d.kind==='return'?'<p>Croix noire = ancien dommage. Croix rouge = nouveau dommage.</p>':''}<div id="map" class="map"></div><div class="actions zoom-actions">${button('−','zoom:-1','quiet')}${button('+','zoom:1','quiet')}${button('Recentrer','zoom:0','quiet')}</div><div>${damages.map(x=>damageCard(x)).join('')}</div><div class="actions navigation-actions">${button('Retour',step===4?'step:3':views.indexOf(view)>0?'view:'+views[views.indexOf(view)-1]:'step:2','quiet')}${button(returnToSummary?'Valider et revenir au récapitulatif':'Continuer','nextView')}</div>`;mapHandle=Maps.bind(document.querySelector('#map'),d.data,view,(id,p)=>damage(id,p).catch(fail),async(id,p)=>mutate(x=>{Object.assign(x.data.damages[id],p);x.data.views[view]=false}),ro);}
 // Seul le passage par la vue de contrôle peut la valider.
 if(step===5){returnToSummary=false;await summary(panel,d,ro);}
 if(returnToSummary&&[1,2].includes(step))panel.insertAdjacentHTML('beforeend',button('Retour au récapitulatif','backSummary','secondary'));

 if(ro||(step===1&&d.kind==='return'&&(d.initialLoaded||d.server?.initialId))){panel.querySelectorAll('[data-field],[data-view-check]').forEach(x=>x.disabled=true);}await remember();status(consultation?'Consultation en lecture seule':'Données enregistrées sur cet appareil');}
 async function photoSlot(el,d,key,ro){const id=d.data[key],label={generalPhoto:'Photo générale',meterPhoto:'Compteur',fuelPhoto:'Jauge de carburant'}[key];el.innerHTML='<h4>'+label+'</h4>';if(id){const tile=document.createElement('button');tile.className='photo-tile quiet';tile.dataset.action='preview:'+key;tile.setAttribute('aria-label','Agrandir : '+label);const image=new Image();image.alt=label;const cached=await Storage.get('photos',id);if(cached?.data)image.src=cached.data;tile.append(image);el.append(tile);}if(!ro&&step!==5)el.insertAdjacentHTML('beforeend',button(id?'📷 Modifier la photo':'📷 Prendre photo','capture:'+key,'secondary'));}
 async function capturePhoto(key){const y=scrollY,d=await get();if(readonly(d))throw Error('Corrige le contrôle et annule les signatures avant de modifier une photo.');const id=await Photos.capture(d.id);if(id){await mutate(x=>{const old=x.data[key];x.data[key]=id;if(old)x.removedPhotos.push(old);});await render();}scrollTo(0,y);}
 async function previewPhoto(key){const d=await get(),dlg=document.createElement('dialog');dlg.className='photo-view';const image=new Image();image.src=await Photos.data(d.data[key]);image.alt=key;dlg.append(image);const actions=document.createElement('div');actions.className='actions';actions.innerHTML=(!readonly(d)?'<button data-modify>Modifier</button>':'')+'<button data-close>Fermer</button>';dlg.append(actions);document.body.append(dlg);dlg.showModal();dlg.querySelector('[data-close]').onclick=()=>dlg.remove();dlg.querySelector('[data-modify]')?.addEventListener('click',()=>{dlg.remove();capturePhoto(key).catch(fail);});dlg.oncancel=()=>dlg.remove();}
 async function damage(id,pos,editInitial=false){await saveChain;const d=await get(),old=id?d.data.damages[id]:null,ro=readonly(d);if(ro&&!old)return;const x=old?Model.clone(old):{id:crypto.randomUUID(),number:crypto.getRandomValues(new Uint32Array(1))[0]%900000+100000,view,x:pos?.x??.5,y:pos?.y??.5,type:'Rayure',comment:'',photos:[],classification:d.kind==='return'?'Nouveau dommage':'',contest:null};const dlg=document.createElement('dialog');dlg.className='damage-dialog';dlg.innerHTML=`<h2 class="${x.initial?'old-damage':'new-damage'}">${x.initial?'✕':'✕'} Dommage n°${x.number}</h2><p>${esc(viewLabel(x.view))}${x.initial?' · Dommage enregistré au départ':''}</p><form id="damage-form">${x.initial?`<p class="readonly">${esc(x.initial.type)} · ${esc(x.initial.comment||'Sans commentaire')}</p><label>Évolution<select name="evolution"><option value="">Non renseignée</option>${Model.statuses.map(t=>`<option ${x.evolution===t?'selected':''}>${t}</option>`).join('')}</select></label>`:`<label>Nature<select name="type">${Model.damageTypes.map(t=>`<option ${t===x.type?'selected':''}>${t}</option>`).join('')}</select></label>${d.kind==='return'?`<label>Classement<select name="classification">${['Nouveau dommage','Présence antérieure déclarée'].map(t=>`<option ${t===x.classification?'selected':''}>${t}</option>`).join('')}</select></label>`:''}`}<label>Commentaire / description<textarea name="comment">${esc(x.comment)}</textarea></label><fieldset id="contest-section"><legend>Contestation</legend><label><input type="checkbox" name="contested" ${x.contest?'checked':''}> Dommage contesté</label><div id="contest-fields" ${x.contest?'':'hidden'}><label>Qui conteste ?<select name="party">${['Loueur','Locataire','Les deux'].map(t=>`<option ${t===x.contest?.party?'selected':''}>${t}</option>`).join('')}</select></label><label>Motif de contestation<textarea name="reason">${esc(x.contest?.reason||'')}</textarea></label></div></fieldset><div id="damage-photos"></div><div class="actions">${!ro?'<button type="button" id="add-photo" class="secondary">📷 Prendre photo</button>'+'<button type="submit">Enregistrer</button>':''}<button type="button" id="close-damage" class="quiet">Fermer</button>${old&&!x.initial&&!ro?'<button type="button" id="delete-damage" class="danger">Supprimer</button>':''}</div></form>`;document.body.append(dlg);dlg.showModal();let removed=[],captured=[];let saveDamage;const closeDamage=async()=>{if(old&&!ro){await saveDamage();return;}dlg.remove();await Photos.discardLocal(captured);};const updateContest=()=>{const state={...x,evolution:dlg.querySelector('[name=evolution]')?.value||x.evolution,classification:dlg.querySelector('[name=classification]')?.value||x.classification};const relevant=!!old?.contest||Model.contestRelevant(state,d.kind);dlg.querySelector('#contest-section').hidden=!relevant;if(!relevant){dlg.querySelector('[name=contested]').checked=false;dlg.querySelector('#contest-fields').hidden=true;}};updateContest();dlg.querySelector('[name=evolution]')?.addEventListener('change',updateContest);dlg.querySelector('[name=classification]')?.addEventListener('change',updateContest);const drawPhotos=async()=>{const box=dlg.querySelector('#damage-photos'),addPhoto=dlg.querySelector('#add-photo');box.innerHTML='';for(const [group,ids] of [['Photos initiales',x.initial?.photos||[]],['Photos du contrôle',x.photos]]){if(!ids.length)continue;const title=document.createElement('h3');title.textContent=group;box.append(title);const grid=document.createElement('div');grid.className='photo-grid';box.append(grid);for(const photo of ids){const tile=document.createElement('div');tile.className='photo-tile';const b=document.createElement('button');b.type='button';b.className='secondary';b.textContent='Agrandir';b.onclick=()=>Photos.show(photo).catch(fail);tile.append(b);grid.append(tile);Storage.get('photos',photo).then(p=>{if(p?.data){const im=new Image();im.src=p.data;tile.prepend(im)}}).catch(()=>{});if(!ro&&group==='Photos du contrôle'){const del=document.createElement('button');del.type='button';del.className='danger';del.textContent='Retirer';del.onclick=async()=>{if(await confirmDialog('Retirer cette photo du dommage ?')){x.photos=x.photos.filter(p=>p!==photo);removed.push(photo);drawPhotos()}};tile.append(del);}}}const add=addPhoto;if(add){add.textContent=x.photos.length?'📷 Ajouter 1 photo':'📷 Prendre photo';(box.querySelector('.photo-grid')||box).append(add);}};await drawPhotos();dlg.querySelector('#close-damage').onclick=()=>closeDamage().catch(fail);dlg.oncancel=e=>{e.preventDefault();closeDamage().catch(fail);};dlg.querySelector('#edit-initial')?.addEventListener('click',()=>{dlg.remove();damage(id,null,true).catch(fail)});dlg.querySelector('[name=contested]').onchange=e=>{dlg.querySelector('#contest-fields').hidden=!e.target.checked;};if(ro){dlg.querySelectorAll('input,select,textarea').forEach(i=>i.disabled=true);return;}dlg.querySelector('#add-photo').onclick=async()=>{const b=dlg.querySelector('#add-photo');if(b.disabled)return;b.disabled=true;b.textContent='Photographie…';try{const pageY=scrollY,dialogY=dlg.scrollTop;const ph=await Photos.capture(d.id);if(ph){captured.push(ph);x.photos.push(ph);await drawPhotos();}scrollTo(0,pageY);dlg.scrollTop=dialogY;}catch(e){fail(e)}finally{b.disabled=false;b.textContent=x.photos.length?'📷 Ajouter 1 photo':'📷 Prendre photo';}};dlg.querySelector('#delete-damage')?.addEventListener('click',async()=>{if(!await confirmDialog('Supprimer entièrement ce dommage et retirer ses photos du dossier ? Les autres numéros restent inchangés.'))return;await mutate(d=>{delete d.data.damages[x.id];d.removedPhotos.push(...x.photos);d.data.views[x.view]=false;d.data.noDamage=d.data.noDamage||{};d.data.noDamage[x.view]=false});dlg.remove();await renderKeepingScroll();});saveDamage=async()=>{const submit=dlg.querySelector('[type=submit]')||dlg.querySelector('#close-damage');if(submit.disabled)return;const f=new FormData(dlg.querySelector('form'));x.type=f.get('type')||x.type;x.comment=String(f.get('comment'));x.evolution=f.get('evolution')||'';x.classification=f.get('classification')||x.classification;x.contest=f.get('contested')?{party:f.get('party'),reason:String(f.get('reason')),at:new Date().toISOString(),by:Auth.current()?.name||d.controller}:null;const sample=Model.clone(d.data);sample.damages[x.id]=x;const errors=Model.validate(sample,d.kind,d.server&&!d.server.plateStrict?d.server.data.vehicle.plate:null).filter(z=>z.field===x.id);if(errors.length){messageDialog(errors[0].message);return;}submit.disabled=true;submit.textContent='Enregistrement…';try{await mutate(d=>{d.data.damages[x.id]=x;d.data.views[x.view]=false;d.data.noDamage=d.data.noDamage||{};d.data.noDamage[x.view]=false;d.removedPhotos.push(...removed)});dlg.remove();await Photos.discardLocal(captured);await renderKeepingScroll();}catch(error){fail(error);submit.disabled=false;submit.textContent=old?'Fermer':'Enregistrer';}};dlg.querySelector('form').onsubmit=e=>{e.preventDefault();saveDamage().catch(fail);};}
 function damageCard(x){return `<button type="button" class="entry damage-link ${x.initial?'old-damage':'new-damage'}" data-action="damage:${x.id}"><strong>✕ n°${x.number} · ${esc(x.type)}</strong><span>${esc(x.evolution||(x.initial?'Présent à la prise en charge':x.classification||'Dommage constaté'))}</span><span>${esc(x.comment||x.initial?.comment||'')}</span></button>`;}
 async function summary(panel,d,ro){
  const remaining=Model.views.filter(v=>!d.data.views[v]);
  const pendingViews=remaining.length?'<div class="warning" role="status">Vues à vérifier · '+remaining.map(viewLabel).join(', ')+'</div>':'';
  const errors=Model.validate(d.data,d.kind,d.server&&!d.server.plateStrict?d.server.data.vehicle.plate:null).filter(e=>!Model.views.includes(e.field));panel.innerHTML=`<h2>Récapitulatif</h2><h3>${esc(d.data.vehicle.plate)}</h3><p>${esc(d.data.vehicle.type+' · '+d.data.vehicle.brand+' '+d.data.vehicle.model+' · '+d.data.vehicle.color)}</p><p>Kilométrage : ${d.data.mileage??'—'} km · Carburant : ${esc(d.data.fuel||'—')}</p>${d.server?.initialValues?`<p>Départ : ${d.server.initialValues.mileage} km · ${esc(d.server.initialValues.fuel)}</p>`:''}<div class="photo-grid"><div data-photo-slot="generalPhoto"></div><div data-photo-slot="meterPhoto"></div><div data-photo-slot="fuelPhoto"></div></div>${errors.length?'<div class="warning">'+errors.map(e=>'<p>'+esc(e.message)+(ro?'':button('Compléter','fix:'+e.step+':'+e.field,'secondary'))+'</p>').join('')+'</div>':''}${pendingViews}<div id="summary-maps"></div><section class="remarks-section"><h3>Remarques complémentaires</h3><label>Remarques<textarea data-field="remarks" ${ro?'disabled':''}>${esc(d.data.remarks)}</textarea></label></section>`;for(const slot of panel.querySelectorAll('[data-photo-slot]'))await photoSlot(slot,d,slot.dataset.photoSlot,ro);const maps=panel.querySelector('#summary-maps');for(const v of Model.views){const section=document.createElement('section');section.className='summary-view';const damages=Object.values(d.data.damages).filter(x=>x.view===v);section.innerHTML='<h3>'+viewLabel(v)+'</h3><div class="map"></div>'+damages.map(damageCard).join('')+(!d.data.views[v]?'<p>Vue à vérifier</p>':!damages.length?'<p>Aucun dommage constaté</p>':'')+(!ro?button(d.data.views[v]?'Revoir cette vue':'Vérifier cette vue','fix:'+(v==='interieur'?4:3)+':'+v,d.data.views[v]?'quiet':'secondary'):'');maps.append(section);Maps.bind(section.querySelector('.map'),d.data,v,id=>{if(id)damage(id).catch(fail)},()=>{},true);}const signatures=document.createElement('section');signatures.className='recap-signatures';panel.append(signatures);await signaturePage(signatures,d);if(d.server)Videos.mount(panel,d.id,fail);}
 async function signaturePage(panel,d){const s={...d.server,owner:d.server?.owner||d.owner,state:d.localState||(d.needsReopen?'draft':d.server?.state)||'draft',signatures:{...(d.needsReopen?{}:d.server?.signatures),...d.localSignatures}};panel.innerHTML='<h2>Signatures et validation finale</h2>';const canSign=!consultation&&!d.suspended&&!s?.archived&&s?.state!=='final'&&s?.owner===Auth.actor();for(const party of ['loueur','locataire']){const sig=d.needsReopen?d.localSignatures?.[party]:s?.signatures?.[party];if(sig?.image){const item=document.createElement('div');item.className='entry';item.innerHTML=`<h3>${party==='loueur'?'Représentant du loueur':'Contrôleur'} — ${esc(sig.name)}</h3><img class="saved-signature" src="${esc(sig.image)}" alt="Signature enregistrée"><p>${date(sig.at)}</p>`;panel.append(item);}}if(!canSign)return;const errors=Model.validate(d.data,d.kind,s.data&&!s.plateStrict?s.data.vehicle.plate:null);if(errors.length){panel.insertAdjacentHTML('beforeend','<p>Complète les informations signalées avant de signer.</p>');return;}if(d.conflicts?.length){panel.insertAdjacentHTML('beforeend','<p>Résous les conflits avant de signer.</p>');return;}panel.insertAdjacentHTML('beforeend','<p>Toute correction avant clôture annule les signatures et nécessite de signer à nouveau.</p>');for(const party of ['loueur','locataire'])if(!s.signatures?.[party]?.image){const host=document.createElement('section');host.className='entry';panel.append(host);Signatures.mount(host,party,party==='locataire'?Auth.current():null,value=>sign(party,value));}panel.insertAdjacentHTML('beforeend','<div class="actions final-actions">'+(Object.keys(s.signatures||{}).length?button('Corriger','reopenSignatures','secondary'):'')+(s.signatures?.loueur?.image&&s.signatures?.locataire?.image?button('Valider','finalize'):'')+'</div>');}

 async function updateFromServer(s){const d=await get();d.server=s;d.data=Model.clone(s.data);d.base=Model.clone(s.data);d.dirty=false;d.updatedAt=s.updatedAt;await Storage.put('drafts',d);}
 async function sign(party,value){if(operationBusy||formBusy)throw Error('Une opération est déjà en cours');operationBusy=true;const signatureScroll=scrollY;try{await critical('Enregistrement de la signature…',async()=>{await saveChain;await Storage.update('drafts',current,d=>{if(!d||!Auth.allows(d)||d.pendingFinal||d.server?.state==='final')throw Error('Contrôle indisponible');if(d.conflicts?.length)throw Error('Résous les conflits avant de signer');const errors=Model.validate(d.data,d.kind,d.server&&!d.server.plateStrict?d.data.vehicle.plate:null);if(errors.length)throw Error(errors[0].message);d.localSignatures=d.localSignatures||{};if(d.localSignatures[party])return d;d.localSignatures[party]={...value,op:crypto.randomUUID(),at:new Date().toISOString(),name:value.first+' '+value.last};d.localState='locked';return d;});});Sync.wake();step=5;await render();scrollTo(0,signatureScroll);}finally{operationBusy=false;}}

 async function conflicts(){const d=await get();app.innerHTML='<h1>Résoudre les conflits</h1><p>Choisis la valeur à conserver pour chaque modification concurrente.</p>'+d.conflicts.map((c,i)=>`<section class="card"><h3>${esc(c.path.join(' / '))}</h3><div class="split"><div><h3>Sur cet appareil</h3><pre>${esc(JSON.stringify(c.local,null,2))}</pre>${button('Conserver ma valeur','resolve:'+i+':local')}</div><div><h3>Sur le serveur</h3><pre>${esc(JSON.stringify(c.remote,null,2))}</pre>${button('Conserver cette valeur','resolve:'+i+':remote','secondary')}</div></div></section>`).join('');}
 async function pdf(amendment,sourceId){if(!navigator.onLine)throw Error('Reconnecte-toi pour récupérer le PDF. Ton dossier reste conservé.');const d=await get();status('Préparation du PDF… Cela peut prendre quelques minutes.');try{await Transport.call(amendment?'amendmentPdf':'pdf',{id:amendment||sourceId||d.id});const f=await Transport.call('file',{record:sourceId||d.id,amendment});const bytes=Uint8Array.from(atob(f.base64),c=>c.charCodeAt(0)),blob=new Blob([bytes],{type:f.mime}),url=URL.createObjectURL(blob);const dlg=document.createElement('dialog');dlg.innerHTML='<h2>Ton PDF est prêt</h2><p>Le fichier partagé contient uniquement ce document, sans accès au dossier Drive.</p><div class="actions"></div>';const actions=dlg.querySelector('.actions');for(const [text,download] of [['Consulter',false],['Télécharger',true]]){const a=document.createElement('a');a.className='button';a.href=url;a.textContent=text;if(download)a.download=f.name;else{a.target='_blank';a.rel='noopener'}actions.append(a);}const share=document.createElement('button');share.textContent='Partager';share.className='secondary';share.onclick=async()=>{try{const file=new File([blob],f.name,{type:f.mime});if(navigator.canShare?.({files:[file]}))await navigator.share({files:[file],title:f.name});else toast('Télécharge le PDF puis joins-le depuis ton application de messagerie.');}catch(e){if(e.name!=='AbortError')fail(e)}};const close=document.createElement('button');close.textContent='Fermer';close.onclick=()=>{dlg.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)};if(!amendment&&!sourceId&&d.server?.initialId){const initial=document.createElement('button');initial.textContent='Voir le PDF de prise en charge';initial.onclick=()=>{dlg.remove();pdf(null,d.server.initialId).catch(fail);};actions.append(initial);}actions.append(share,close);document.body.append(dlg);dlg.showModal();status('PDF enregistré sur Drive');}catch(e){status('Échec du PDF — tu peux réessayer depuis le dossier');throw e;}}
 async function landing(){
   if(Auth.current()?.role==='admin'){runnerEntryPending=false;return admin();}
   return home();
 }
 async function admin(key='fleet',state){
   if(Auth.current()?.role!=='admin')throw Error('Accès administrateur requis');
   current=null;inspection=null;consultation=false;fromDossiers=false;archiveList=false;returnToSummary=false;mode=key;
   status();
   const service=`${Auth.current()?.role==='admin'&&!RunnerLink.trial?'<details class="reception-settings"><summary>Réglages de la saison</summary><label><input type="checkbox" id="service-switch" '+(Service.current()?.production?'checked':'')+'> Enregistrer les contrôles réels pour toute l’équipe</label></details>':''}`;
   VehicleAdmin.show(app,key,service,fail,state).catch(fail);
 }
 async function plannedChoice(form,user){
   // La saisie manuelle fonctionne même sans réseau et reste prioritaire.
   if(!navigator.onLine)return;
   const slot=document.createElement('div');slot.className='va-planned';
   slot.innerHTML='<small role="status">Recherche des véhicules prévus…</small>';form.prepend(slot);
   let vehicles;
   try{({vehicles}=await Transport.call('adminConsole',{task:'fleet',edition:user.edition}));}
   catch(e){
     if(!slot.isConnected||Auth.current()!==user)return;
     if(e.message==='SESSION_EXPIRED')throw e;
     slot.textContent='Liste indisponible. Saisis le véhicule ci-dessous.';return;
   }
   if(!slot.isConnected||Auth.current()!==user)return;
   if(!vehicles.length){slot.remove();return;}
   slot.innerHTML=`<label>Véhicule prévu<select id="planned-vehicle">
     <option value="">Saisie manuelle</option>${vehicles.map(v=>`<option value="${esc(v.plate)}">${esc([v.plate,v.brand,v.model].join(' · '))}</option>`).join('')}
   </select></label>`;
   const picker=slot.querySelector('select'),fields=['plate','type','brand','model','color'];
   let last='';
   for(const name of fields)form.elements[name].addEventListener('input',()=>{last=picker.value=''});
   picker.onchange=async()=>{
     const v=vehicles.find(x=>x.plate===picker.value);
     if(!v){last='';return;}
     if((form.dataset.generalPhoto||fields.some(k=>k==='type'?form.elements.type.selectedIndex>0:form.elements[k].value.trim()))&&
       !await confirmDialog('Remplacer les caractéristiques déjà saisies par celles de '+v.plate+' ? Vérifie aussi la photo.')){picker.value=last;return;}
     if(!slot.isConnected||Auth.current()!==user)return;
     last=v.plate;
     for(const k of fields)form.elements[k].value=v[k];
     await checkPlate(form);
   };
 }
 app.addEventListener('click',e=>{
   const page=e.target.closest('button[data-page]')?.dataset.page;
   if(page)goTab(page).catch(fail);
 });
 async function amendment(){const d=await get();if(Auth.current()?.role!=='admin')throw Error('Accès référent requis');const dlg=document.createElement('dialog');dlg.innerHTML=`<h2>Avenant référent</h2><p>Le contrôle initial et son PDF resteront inchangés.</p><form><label>Motif obligatoire<textarea name="reason" required></textarea></label><label>Information concernée<select name="path">${Object.entries({'vehicle.brand':'Marque','vehicle.model':'Modèle','vehicle.color':'Couleur',mileage:'Kilométrage',fuel:'Carburant',remarks:'Remarques'}).map(([k,label])=>`<option value="${k}">${label}</option>`).join('')}</select></label><p id="old-value"></p><label>Nouvelle valeur<textarea name="value" required></textarea></label><div id="evidence"></div><button type="button" id="evidence-add" class="secondary">Photo justificative</button><div class="actions"><button>Créer l’avenant</button><button type="button" id="cancel-amend" class="quiet">Annuler</button></div></form>`;document.body.append(dlg);dlg.showModal();const old=()=>{let v=d.data;for(const k of dlg.querySelector('select').value.split('.'))v=v[k];return v};const show=()=>dlg.querySelector('#old-value').textContent='Ancienne valeur : '+String(old()??'Non renseignée');dlg.querySelector('select').onchange=show;show();const evidence=[];dlg.querySelector('#evidence-add').onclick=async()=>{try{const id=await Photos.capture(d.id);if(!id)return;const p=await Storage.get('photos',id);const saved=await Transport.call('photo',{record:d.id,id,data:p.data,amendment:true});p.remote=saved.fileId;p.status='Enregistrée';await Storage.put('photos',p);evidence.push(id);dlg.querySelector('#evidence').textContent=evidence.length+' justificatif(s) enregistré(s)';}catch(e){fail(e)}};dlg.querySelector('#cancel-amend').onclick=()=>dlg.remove();dlg.querySelector('form').onsubmit=async e=>{e.preventDefault();try{const f=new FormData(e.target);const a=await Transport.call('amendment',{id:crypto.randomUUID(),record:d.id,reason:f.get('reason'),photos:evidence,changes:[{path:f.get('path').split('.'),old:old(),value:f.get('value')}]});dlg.remove();await pdf(a.id);}catch(e){fail(e)}};}
  app.addEventListener('input',e=>{if(e.target.name==='plate'){e.target.value=Model.plate(e.target.value);checkPlate(e.target.form).catch(fail);}const key=e.target.dataset.field;if(!key)return;const value=e.target.type==='number'?(e.target.value===''?null:Number(e.target.value)):e.target.value;mutate(d=>{Model.setAt(d.data,key.split('.'),value);if(key==='vehicle.type')for(const v of Model.views)d.data.views[v]=false;});});
 app.addEventListener('change',e=>{if(e.target.id==='service-switch'){const wanted=e.target.checked;e.target.checked=!wanted;(async()=>{if(!await confirmDialog(wanted?'Démarrer la saison et enregistrer les contrôles ?':'Passer en bac à sable ? Les dossiers réels seront conservés.'))return;try{e.target.disabled=true;await Service.change(wanted);}catch(err){fail(err)}finally{e.target.disabled=false;}})();return;}if(e.target.name==='plate'&&e.target.form?.id==='create')checkPlate(e.target.form).catch(fail);if(e.target.dataset.noDamage){const v=e.target.dataset.noDamage,checked=e.target.checked;mutate(d=>{d.data.noDamage=d.data.noDamage||{};d.data.noDamage[v]=checked;d.data.views[v]=false;});}if(e.target.dataset.viewCheck){const v=e.target.dataset.viewCheck,checked=e.target.checked;mutate(d=>{d.data.views[v]=checked;if(!Object.values(d.data.damages).some(x=>x.view===v)){d.data.noDamage=d.data.noDamage||{};d.data.noDamage[v]=checked;}})}});
 app.addEventListener('submit',async e=>{e.preventDefault();const form=e.target;if(form.dataset.submitting==='true'||formBusy||operationBusy)return;formBusy=true;form.dataset.submitting='true';const fd=new FormData(form),submit=form.querySelector('[type=submit],button:not([type])');if(submit)submit.disabled=true;try{if(form.id==='login'){await Auth.login(String(fd.get('code')),false);if(runnerAdmin&&Auth.current()?.role!=='admin')throw Error('Utilise le code administrateur Véhicules pour cette vue.');await Service.verify();await identity();}else if(form.id==='identity'){const personId=String(fd.get('personId')||'');if(personId==='manual'&&!manualIdentity)throw Error('Renseigne ton prénom et ton nom');if(!personId)throw Error('Choisis ton nom');await Auth.identity(manualIdentity?.first||'',manualIdentity?.last||'',personId==='manual'?null:personId,runnerTicket);runnerTicket=null;Sync.wake();await landing();}else if(form.id==='create'){const vehicle=Object.fromEntries(['plate','brand','model','color','type'].map(k=>[k,String(fd.get(k)||'').trim()]));vehicle.plate=Model.plate(vehicle.plate);if(!/^[A-Z]{2}[0-9]{3}[A-Z]{2}$/.test(vehicle.plate))throw Error('Immatriculation attendue : AA123BB');const duplicate=(await Storage.all('drafts')).some(d=>!d.deleted&&!d.suspended&&d.edition===Auth.current().edition&&d.data.vehicle.plate===vehicle.plate);if(duplicate)throw Error('Ce véhicule possède déjà un contrôle sur cet appareil. Reprends sa fiche.');if(form.dataset.duplicate===vehicle.plate)throw Error('Ce véhicule possède déjà un dossier. Reprends sa fiche.');if(!await confirmDialog('Créer le contrôle '+kindName(form.dataset.kind)+' pour '+vehicle.plate+' — '+vehicle.brand+' '+vehicle.model+' — '+vehicle.color+' — '+vehicle.type+' ?'))return;const data=Model.newData(form.dataset.kind,vehicle);data.generalPhoto=form.dataset.generalPhoto||null;await makeLocal(form.dataset.kind,data,{id:form.dataset.id,initialId:form.dataset.initialId||null,withoutInitial:!!fd.get('withoutInitial')});}}catch(err){fail(err)}finally{formBusy=false;form.dataset.submitting='false';if(submit)submit.disabled=false}});
 app.addEventListener('click',async e=>{const b=e.target.closest('[data-action]');if(!b)return;if(mode==='list'){const filter=listFilters.get(listEdition+':'+archiveList);if(filter)filter.y=scrollY;}const a=b.dataset.action;const [action,arg,choice]=a.split(':');if(b.disabled||operationBusy||formBusy)return;operationBusy=true;b.disabled=true;let prior=b.textContent;const slow=['sync','syncOne','server','open','return','capture','sign','nosign','finalize','pdf','delete','list','admin','referentTakeover','unlock','removeRecord','inspect','shareRecord','archives'].includes(action);if(slow){if(!b.classList.contains('icon-action'))b.textContent='Chargement…';b.setAttribute('aria-busy','true');status('Opération en cours…');}try{await saveChain;if(localSaveError)throw Error('La dernière saisie n’a pas été sauvegardée. Réessaie de la saisir avant de continuer : '+localSaveError.message);if(!['toggleCode','togglePassword'].includes(action)&&!Auth.current()?.name)throw Error('SESSION_EXPIRED');if(['open','email','delete','syncOne'].includes(action)){const target=await Storage.get('drafts',arg);if(!Auth.allows(target))throw Error('Accès non autorisé');}
 if(action==='toggleCode'){const input=document.querySelector('#access-code');input.type=input.type==='password'?'text':'password';b.setAttribute('aria-pressed',String(input.type==='text'));}
 else if(action==='newPhoto'){const y=scrollY,form=document.querySelector('#create');if(form.dataset.generalPhoto&&!await confirmDialog('Remplacer la photo générale ?'))return;const id=await Photos.capture(form.dataset.id);if(id){const replaced=form.dataset.generalPhoto;form.dataset.generalPhoto=id;await Photos.discardLocal([replaced]);const box=document.querySelector('#new-general-photo');box.innerHTML='';const image=new Image();image.src=await Photos.data(id);image.className='general-preview';image.alt='Photo générale';box.append(image);prior='📷 Modifier la photo';b.textContent=prior;}scrollTo(0,y);}

 else if(action==='cancelStart')await cancelStart();
 else if(action==='home')await home();
 else if(['editVehicle','removeVehicle','editCode','endSession','pauseAccess','renameController','removeController'].includes(action)){
    await VehicleAdmin.action(action,arg,{confirm:confirmDialog,refresh:admin,toast});
 }
 else if(action==='new')await (arg==='return'?(document.querySelector('#create')?cancelStart():returnSelection()):newControl(arg));
 else if(action==='missingReturn')await newControl('return');
 else if(action==='list')await list();
 else if(action==='archives')await list(null,true);

 else if(['referentTakeover','inspect','shareRecord','unlock','removeRecord'].includes(action))await referentAction(action,arg);
 else if(action==='backSummary'){returnToSummary=false;step=5;await render();}
 else if(action==='edition')await list(arg);
 else if(action==='syncOne'){await Sync.run(arg);await home();}
 else if(action==='delete'){if(Auth.current()?.role==='referent')throw Error('Accès administrateur requis');const d=await Storage.get('drafts',arg);if(!d||!deletable(d))throw Error('Ce contrôle ne peut plus être supprimé');if(!await confirmDialog('Supprimer ce dossier en cours ?'))return;await Sync.run(arg);const latest=await Storage.get('drafts',arg);if(!latest||!deletable(latest))throw Error('Ce contrôle ne peut plus être supprimé');if(!navigator.onLine)throw Error('Reconnecte-toi pour confirmer la suppression définitive sur le serveur');await Transport.call('deleteDraft',{id:arg,edition:latest.edition,lease:latest.server?.lease,revision:latest.server?.revision});latest.deleted=true;latest.suspended=true;latest.dirty=false;await Storage.put('drafts',latest);await home();}
 else if(action==='email'){if(Service.sandbox())throw Error('Aucun export d’essai en bac à sable');const d=await Storage.get('drafts',arg);const data={format:'bg-vehicles-local-v1',drafts:[d],photos:(await Storage.all('photos')).filter(p=>Model.photos(d.data).includes(p.id))};const file=new File([JSON.stringify(data)],'beauregard-'+d.data.vehicle.plate+'.json',{type:'application/json'});if(navigator.canShare?.({files:[file]}))await navigator.share({files:[file],title:'Dossier '+d.data.vehicle.plate});else{const url=URL.createObjectURL(file),a=document.createElement('a');a.href=url;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);const dlg=document.createElement('dialog'),mailto='mailto:?subject='+encodeURIComponent('Dossier '+d.data.vehicle.plate)+'&body='+encodeURIComponent('Joins le fichier JSON téléchargé à ce message.');dlg.innerHTML=`<h2>Préparer l’e-mail</h2><p>Joins le fichier JSON téléchargé à ton message.</p><div class="actions"><a class="button" href="${esc(mailto)}" target="_blank" rel="noopener">Ouvrir l’e-mail</a><button type="button" class="secondary">Fermer</button></div>`;document.body.append(dlg);dlg.showModal();dlg.querySelector('button').onclick=()=>dlg.remove();dlg.oncancel=()=>dlg.remove();}}
 else if(action==='sync'){await Sync.run();current?await render():await home();}
 else if(action==='open'){consultation=false;current=arg;Sync.wake();const d=await get();if(d.suspended)throw Error(d.error||'Autorisation remplacée');await resume();}
 else if(action==='server'){await importRecord(arg);await resume();}
 else if(action==='return'){consultation=false;const existing=(await Storage.all('drafts')).find(d=>Auth.allows(d)&&!d.deleted&&!d.suspended&&d.kind==='return'&&(d.initialId===arg||d.server?.initialId===arg));if(existing){current=existing.id;await resume();return;}let initial;const cachedInitial=await Storage.get('meta','initial:'+Auth.current().edition+':'+arg);if(cachedInitial)initial=cachedInitial.record;else if(navigator.onLine){initial=await Transport.call('returnInitial',{id:arg});await Storage.put('meta',{id:'initial:'+Auth.current().edition+':'+arg,record:initial});}else{const cached=await Storage.get('drafts',arg);if(!cached||!Auth.allows(cached)||cached.deleted||cached.server?.state!=='final')throw Error('L’état initial complet n’est pas disponible sur cet appareil. Reconnecte-toi pour préparer le retour.');initial=cached.server;}if(initial.kind!=='pickup'||initial.state!=='final')throw Error('La prise en charge doit être clôturée');const data=Model.newData('return',initial.data.vehicle,initial.data);await makeLocal('return',data,{initialId:arg,initialLoaded:true});}
 else if(action==='fix'){returnToSummary=true;const d=await get();step=Number(arg);const target=Model.views.includes(choice)?choice:d.data.damages[choice]?.view;if(target)view=target;await render();}
 else if(action==='step'){if(step===2&&Number(arg)>2){const d=await get(),errors=readonly(d)?[]:Model.validate(d.data,d.kind,d.server&&!d.server.plateStrict?d.server.data.vehicle.plate:null).filter(x=>x.step===2);if(errors.length)throw Error(errors[0].message);}if(Number(arg)===6)await goSignatures();else{step=Number(arg);await render();}}
 else if(action==='nextView'){activity('view');const d=await get();if(!readonly(d))await mutate(x=>{x.data.views[view]=true;x.data.noDamage=x.data.noDamage||{};x.data.noDamage[view]=!Object.values(x.data.damages).some(z=>z.view===view);});if(returnToSummary){returnToSummary=false;step=5;await render();return;}const idx=Model.views.indexOf(view);if(step===4)step=5;else if(idx===3){step=4;view='interieur';}else view=Model.views[idx+1];await render();}
 else if(action==='view'){activity('view');view=arg;await render();}
 else if(action==='zoom'){if(arg==='0')mapHandle?.reset();else mapHandle?.zoom(Number(arg)*.5);}
 else if(action==='capture')await capturePhoto(arg);
 else if(action==='preview')await previewPhoto(arg);
 else if(action==='photo')await Photos.show(arg);
 else if(action==='damage')await damage(arg);
 else if(action==='signatures'){await saveChain;await goSignatures();}
 else if(action==='sign'){step=5;await render();}

 else if(action==='reopenSignatures'){if(!await confirmDialog('Annuler les signatures pour corriger ce contrôle ? Les deux parties devront signer à nouveau.'))return;await critical('Enregistrement local de la correction…',()=>Storage.update('drafts',current,d=>{d.localSignatures={};d.localState=null;d.needsReopen=true;d.pendingFinal=false;d.dirty=true;d.data.reviewed=false;d.generation++;return d;}));Sync.wake();step=5;await render();}
 else if(action==='finalize'){if(!await confirmDialog('Clôturer définitivement cet état des lieux ? Les données ne pourront plus être modifiées.'))return;await critical('Finalisation locale du contrôle…',async()=>{await saveChain;await Storage.update('drafts',current,d=>{const signatures={...(d.needsReopen?{}:d.server?.signatures),...d.localSignatures};if(!signatures.loueur?.image||!signatures.locataire?.image)throw Error('Les deux signatures sont requises');if(d.conflicts?.length)throw Error('Résous les conflits avant de clôturer');d.localState='final';d.pendingFinal=d.server?.state!=='final';return d;});});Sync.wake();await home();scrollTo(0,0);}
 else if(action==='cancelDuplicate'){const d=await get();if(d&&!d.server&&d.duplicates){d.suspended=true;d.deleted=true;d.dirty=false;await Storage.put('drafts',d);}await home();}
 else if(action==='takeover'){const local=await get();local.suspended=true;local.dirty=true;await Storage.put('drafts',local);await importRecord(arg);await resume();}
 else if(action==='conflicts')await conflicts();
 else if(action==='resolve'){const d=await get(),c=d.conflicts[Number(arg)];Model.setAt(d.data,c.path,c[choice]);d.conflicts.splice(Number(arg),1);d.generation++;d.dirty=true;await Storage.put('drafts',d);if(d.conflicts.length)await conflicts();else{await Sync.run();await render();}}
 else if(action==='pdf')await pdf();
 else if(action==='amendment')await amendment();
 else if(action==='amendmentPdf')await pdf(arg);
 else if(action==='amendments'){const list=await Transport.call('amendments',{id:current});document.querySelector('#panel').innerHTML='<h2>Avenants du dossier</h2>'+list.map(x=>`<div class="entry"><h3>Avenant n°${x.number}</h3><p>${esc(x.reason)}</p><small>${date(x.at)} · ${esc(x.by)}</small>${button('Voir le PDF','amendmentPdf:'+x.id,'secondary')}</div>`).join('')+button('Retour au dossier','step:5','quiet');}
 else if(action==='history'){const history=await Transport.call('history',{id:current});document.querySelector('#panel').innerHTML='<h2>Historique</h2>'+history.map(x=>`<div class="entry"><strong>${esc(x.action)}</strong><small>${date(x.at)} · ${esc(x.actor)}</small><details><summary>Détails</summary><pre>${esc(JSON.stringify(x.details,null,2))}</pre></details></div>`).join('')+button('Retour au dossier','step:5','quiet');}
 else if(action==='restore'){if(Service.sandbox())throw Error('Les données de production sont isolées du bac à sable');const input=document.createElement('input');input.type='file';input.accept='application/json,.json';input.onchange=async()=>{try{const file=input.files[0];if(!file)return;const backup=JSON.parse(await file.text());if(backup.format!=='bg-vehicles-local-v1'||!Array.isArray(backup.drafts)||!Array.isArray(backup.photos))throw Error('Format de sauvegarde invalide');if(!await confirmDialog('Restaurer les dossiers absents ? Aucun dossier déjà présent ne sera écrasé.'))return;for(const p of backup.photos){if(typeof p.id!=='string'||!/^data:image\/jpeg;base64,/.test(p.data||''))throw Error('Photo de sauvegarde invalide');if(!await Storage.get('photos',p.id))await Storage.put('photos',p);}for(const d of backup.drafts){if(!d.id||!d.data?.vehicle||!['pickup','return'].includes(d.kind))throw Error('Dossier de sauvegarde invalide');if(!await Storage.get('drafts',d.id))await Storage.put('drafts',d);}toast('Sauvegarde restaurée sans écrasement');await home();}catch(e){fail(e)}};input.click();}
 else if(action==='backup'){if(Service.sandbox())throw Error('Aucun export d’essai en bac à sable');const authorizedPhotos=new Set((await Storage.all('drafts')).filter(d=>Auth.allows(d)).flatMap(d=>Model.photos(d.data)));const data={format:'bg-vehicles-local-v1',at:new Date().toISOString(),drafts:(await Storage.all('drafts')).filter(d=>Auth.allows(d)),photos:(await Storage.all('photos')).filter(p=>authorizedPhotos.has(p.id))};const blob=new Blob([JSON.stringify(data)],{type:'application/json'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='beauregard-sauvegarde-locale-'+new Date().toISOString().slice(0,10)+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 }catch(err){fail(err)}finally{operationBusy=false;if(slow)status();b.disabled=false;b.textContent=action==='toggleCode'?(document.querySelector('#access-code')?.type==='text'?'Masquer le code':'Afficher le code'):prior;b.removeAttribute('aria-busy');}});
 // Une seule navigation, avec des entrées adaptées au rôle confirmé par le serveur.
 function updateTabs(){
  const user=Auth.current();
  if(!user?.name||['login','identity'].includes(mode)||app.querySelector('.video-capture')){
    ReceptionUI.tabs(null);return;
  }
  const admin=supervisor();
  let active='home';
  if(admin){
    active=mode==='fleet'?'fleet':['access','qr'].includes(mode)?'access':
      mode==='list'||mode==='control'&&fromDossiers?'list':'controls';
  }else if(mode==='video')active='video';
  else if(mode==='returnSelection')active='return';
  else if(mode==='control')active=controlKind;
  else if(mode==='new')active=app.querySelector('#create')?.dataset.kind;
  ReceptionUI.tabs(user.role,active);
 }
 new MutationObserver(updateTabs).observe(app,{childList:true});
 async function leavePage(){
  if(app.querySelector('.video-capture')){toast('Termine la vidéo ou utilise son bouton Retour.');return false;}
  await saveChain;
  if(localSaveError)throw Error('La dernière saisie n’a pas été sauvegardée. Réessaie avant de changer de page.');
  if(app.querySelector('canvas[data-unsaved]')&&!await confirmDialog('Quitter la fiche et perdre la signature qui n’a pas encore été enregistrée ?'))return false;
  const form=app.querySelector('#create');
  if(form){
    const photo=form.dataset.generalPhoto;
    const changed=photo||[...form.querySelectorAll('input:not([type=hidden])')].some(i=>i.value.trim())||form.elements.type.selectedIndex>0;
    if(changed&&!await confirmDialog('Abandonner la saisie de cette fiche'+(photo?' et sa photo':'')+' ?'))return false;
    if(photo){await Photos.discardLocal([photo]);delete form.dataset.generalPhoto;}
  }
  if(mode==='list'){
    const filter=listFilters.get(listEdition+':'+archiveList);
    if(filter)filter.y=scrollY;
  }
  return true;
 }
 function chooseVideo(){
  return Videos.choose({app,home,fail,confirm:confirmDialog,message:messageDialog,
    start:async open=>{
      if(operationBusy||formBusy)return;
      operationBusy=true;
      try{
        if(!await leavePage())return;
        current=null;inspection=null;mode='video';await open();
      }finally{operationBusy=false;}
    }
  });
 }
 async function goTab(key){
  if(operationBusy||formBusy||document.querySelector('dialog[open]'))return;
  const user=Auth.current();
  if(!user?.name){login();return;}
  if(['access','fleet','archives','qr'].includes(key)&&user.role!=='admin')return;
  if(['controls','list'].includes(key)&&!supervisor())return;
  if(key==='video')return chooseVideo();
  if((mode==='new'&&app.querySelector('#create')?.dataset.kind===key)||
     (mode==='returnSelection'&&key==='return'&&app.querySelector('#return-vehicle'))||
     (mode==='control'&&controlKind===key))return;
  operationBusy=true;
  try{
    if(!await leavePage()||Auth.current()!==user)return;
    if(['fleet','access'].includes(key)||key==='home'&&user.role==='admin'){
      await admin(key==='home'?'fleet':key);return;
    }
    if(key==='list'||key==='archives'){list(user.edition,key==='archives').catch(fail);return;}
    if(key==='qr'){
      fromDossiers=false;
      current=null;inspection=null;mode='qr';consultation=false;
      ReceptionUI.invitation(app);return;
    }
    if(key==='home'||key==='controls'){await home();return;}
    if(key==='pickup'||key==='return'){
      fromDossiers=false;
      if(key==='return')await returnSelection();else await newControl('pickup');
      scrollTo(0,0);
    }
  }finally{operationBusy=false;updateTabs();}
 }
 document.querySelector('#reception-tabs').onclick=e=>{
  const b=e.target.closest('button[data-tab]');
  if(b)goTab(b.dataset.tab).catch(fail);
 };
 document.querySelector('#dossiers').onclick=()=>goTab('list').catch(fail);
 document.querySelector('#brand').onclick=e=>{e.preventDefault();if(Auth.current()?.name)goTab('home').catch(fail);};
 document.querySelector('#account').onclick=async()=>{
  if(operationBusy||formBusy)return;
  if(!Auth.current()?.name){login();return;}
  operationBusy=true;
  try{
    if(await confirmDialog('Te déconnecter ? Les brouillons et photos restent sauvegardés sur cet appareil.')&&await leavePage()){
      try{await Auth.logout();}finally{status();login();}
    }
  }catch(e){fail(e);}finally{operationBusy=false;}
 };
 window.addEventListener('bg-mode-changed',()=>{current=null;document.querySelectorAll('dialog').forEach(x=>x.remove());clearTimeout(syncTimer);landing().catch(fail);});
 window.addEventListener('bg-session-ended',()=>{login();status('Reconnecte-toi pour accéder aux dossiers');});setInterval(()=>{if(Auth.current()?.name&&navigator.onLine)Service.verify().catch(e=>status(e.message));},30000);
 Sync.onChange(message=>{status(message);if(message==='SESSION_EXPIRED'){Auth.invalidate();login();}});window.addEventListener('online',()=>{status();Sync.wake()});window.addEventListener('offline',()=>status('Tu peux continuer : les données restent sur cet appareil'));window.addEventListener('beforeunload',e=>{if(Sync.busy()){e.preventDefault();e.returnValue=''}});
 function bootRunner(){
   let started=false,leaving=false;
   window.addEventListener('message',async event=>{
     if(event.origin!==location.origin||event.source!==window.parent||event.data?.channel!=='beauregard-54')return;
     if(event.data.type==='start'&&!started&&event.data.trial===RunnerLink.trial){
       started=true;
       try{
         await Auth.enterRunner(event.data.ticket);
         await Service.verify();
         if(Service.current().production)await Storage.open();
         if(RunnerLink.trial)Sandbox.seed();
         runnerEntryPending=false;status();await landing();
         RunnerLink.post('opened');Sync.wake();
       }catch(e){RunnerLink.post('failed');}
     }else if(event.data.type==='leave'&&!leaving){
       if(operationBusy||formBusy){toast('Une opération est en cours. Attends sa fin avant de revenir dans Runner.');return;}
       if(document.querySelector('dialog[open]')){toast('Ferme la fenêtre en cours pour revenir dans Runner.');return;}
       leaving=true;
       try{
         await saveChain;
         if(app.querySelector('.video-capture')){toast('Termine la vidéo ou utilise son bouton Retour.');return;}
         if((localSaveError||document.querySelector('#create,canvas[data-unsaved]')||Service.sandbox()&&((await Storage.all('drafts')).length||Sandbox.modified()))&&!await confirmDialog('Quitter Réception véhicules ? Les données non enregistrées et les essais seront perdus.'))return;
         const refresh=!!Service.current()?.production&&RunnerLink.changed();
         if(!RunnerLink.trial&&Auth.current())Auth.logout().catch(()=>{});
         RunnerLink.post('closed',{refresh});
       }finally{leaving=false;}
     }
   });
   RunnerLink.post('ready');
 }
 (async()=>{try{if(RunnerLink.embedded){bootRunner();return;}app.innerHTML='<h1>Beauregard Véhicules 2027</h1><p id="boot-step" role="status">Initialisation…</p><progress aria-label="Chargement"></progress>';const boot=t=>{const el=document.querySelector('#boot-step');if(el)el.textContent=t;};boot('Ouverture de la base locale…');Service.restore();if(!Service.current()&&Auth.current())await Service.verify();if(Service.current()?.production){await Storage.open();navigator.storage?.persist?.().catch(()=>{});}boot('Chargement des données locales…');if(Auth.current()?.name&&!new URLSearchParams(location.search).has('login'))await landing();else login();if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});Sync.wake();if(Auth.current()&&navigator.onLine)Service.verify().catch(e=>status(e.message));}catch(e){app.innerHTML='<h1>Stockage indisponible</h1><p class="error">'+esc(e.message)+'</p><p>Les données déjà enregistrées sont conservées. Ferme les autres onglets puis recharge pour réessayer.</p>';}})();
})();

;(()=>{
 const actions='button,a.button';
 function tidy(){
  document.querySelectorAll(actions).forEach(b=>{
   if(b.closest('.steps,#reception-tabs,.qr-page,.qr-dialog,#volunteer-login,.va-page,.va-modal')||b.classList.contains('marker')||b.classList.contains('damage-link'))return;
   const t=(b.getAttribute('aria-label')||b.textContent).trim().replace(/^[^A-Za-zÀ-ÿ]+/,'');
   let tone=/^(Supprimer|Retirer)/i.test(t)?'delete':/^(Modifier|Corriger|Compléter|Recommencer|Effacer|Reprendre)/i.test(t)?'edit':/^(Retour|Revenir|Précédent|Annuler|Fermer|Accueil)/i.test(t)?'back':/^(Prendre photo|Ajouter.*photo|Photo justificative)/i.test(t)?'photo':/^(Faire vidéo)/i.test(t)?'video':/^(Dossier|Voir|Consulter|Afficher|Agrandir|Télécharger|Archives|Historique)/i.test(t)?'view':/^(Valider|Enregistrer|Confirmer|Continuer|Créer|Terminer|Ajouter|Restituer)/i.test(t)?'next':null;
   if(b.dataset.action==='new:pickup')tone='next';if(b.dataset.action==='new:return')tone='return';
   if(tone&&b.dataset.tone!==tone)b.dataset.tone=tone;
  });
  document.querySelectorAll('form,dialog').forEach(parent=>{
   let run=[];const wrap=()=>{if(run.length>1){const row=document.createElement('div');row.className='actions';run[0].before(row);run.forEach(b=>row.append(b));}run=[];};
   [...parent.children].forEach(el=>{if(el.matches(actions))run.push(el);else wrap();});wrap();
  });
  document.querySelectorAll('.actions').forEach(row=>{
   const buttons=[...row.children].filter(b=>b.matches(actions));
   const rank=b=>['back','edit'].includes(b.dataset.tone)?0:b.dataset.tone==='next'?2:1;
   const sorted=[...buttons].sort((a,b)=>rank(a)-rank(b));
   if(sorted.some((b,i)=>b!==buttons[i]))sorted.forEach(b=>row.append(b));
  });
 }
 new MutationObserver(tidy).observe(document.body,{childList:true,subtree:true,characterData:true});tidy();
})();
