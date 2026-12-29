/** Beauregard Véhicules — GET/JSON et pont HTML pour les photos et signatures. */
// Les sessions transmises depuis Runner utilisent le corps du POST, y compris pour les photos.
function doPost(e){
  try{
    if(String(e.postData?.type||'').split(';')[0]!=='text/plain'||e.postData.contents.length>4200000)throw Error('Requête invalide');
    const p=JSON.parse(e.postData.contents);
    if(p.action==='enterFromRunner')return jsonResponse_({ok:true,data:enterFromRunner_(p.ticket)});
    if(!p.token||p.action==='login')throw Error('SESSION_EXPIRED');
    if(p.action==='adminConsole')return jsonResponse_({ok:true,data:consoleAdmin_(p)});
    return jsonResponse_(rpc(p));
  }catch(err){return jsonResponse_({ok:false,error:String(err.message||err)});}
}
function doGet(e) {
  const params = (e && e.parameter) || {};
  if (params.api === 'health') return jsonResponse_({ok:true,build:'1.0.2',adminConsole:1,runnerRoles:59,transport:'get-json-and-bridge'});
  if (params.api) {
    const requestId = String(params.requestId || '');
    try {
      const p = JSON.parse(String(params.data || '{}'));
      if (!p || typeof p !== 'object' || Array.isArray(p)) throw Error('Données invalides');
      p.action = String(params.api);
      p.token = String(params.token || '');
      return jsonResponse_({...rpc(p),requestId});
    } catch (err) { return jsonResponse_({ok:false,error:String(err.message || err),requestId}); }
  }
  const origin = props_().getProperty('FRONTEND_ORIGIN');
  if (!origin || !/^https:\/\/[a-z0-9-]+\.github\.io$/.test(origin))
    return HtmlService.createHtmlOutput('Installation à terminer');
  const channel = String(params.channel || '');
  if (!/^[a-z0-9-]{36}$/.test(channel))
    return HtmlService.createHtmlOutput('Beauregard Véhicules — accès depuis l’application');
  // Le projet existant utilise bridge.html ; accepte aussi les anciennes copies Bridge.html.
  let t;
  try { t=HtmlService.createTemplateFromFile('bridge'); }
  catch (_) { t=HtmlService.createTemplateFromFile('Bridge'); }
  t.origin=origin; t.channel=channel;
  return t.evaluate().setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}
function jsonResponse_(value) {return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);}
function rpc(p){try{if(!p||typeof p!=='object'||JSON.stringify(p).length>4200000)throw Error('Requête invalide');if(p.action==='adminConsole')throw Error('Utilise une requête POST.');
 if(p.action==='login'){
   const access=login_(p);
   if(access.role==='controller'&&controllersPaused_())throw Error('Les accès contrôleurs sont suspendus. Contacte ton référent.');
   return {ok:true,data:access};
 }
 let s=vehicleSession_(p.token,!['identity','identities','serviceConfig'].includes(p.action));if(s.runnerGrant&&['identity','identities'].includes(p.action))throw Error('Identité déjà confirmée dans Runner.');let data;
 referentScope59_(s,p);
 if(p.action==='serviceConfig')data=serviceConfig_();
 else if(p.action==='identities')data=identities_(s,p);
 else if(p.action==='signers')data=signers_();
 else if(p.action==='read')data=presentRecord_(record_(s,p.id,false));
 else if(p.action==='returnCandidates')data=returnCandidates_(s);
 else if(p.action==='returnPreview')data=returnPreview_(s,p);
 else if(p.action==='returnInitial')data=returnInitial_(s,p);
 else if(p.action==='returnSource'){const plate=Model.plate(p.plate);editionAccess_(s,active_(),false);data=rows_('Records').find(r=>!r.deleted&&!r.archived&&r.edition===active_()&&r.kind==='pickup'&&r.state==='final'&&r.data.vehicle.plate===plate)||null;if(data){data={id:data.id,data:{vehicle:data.data.vehicle}};}}
 else if(p.action==='availability')data=assertVehicleAvailable_(s,p);
 else if(p.action==='adminList'){supervisor_(s);const ed=p.edition||active_();editionAccess_(s,ed,false);data=rows_('Records').filter(r=>r.edition===ed&&!r.deleted&&!!r.archived===!!p.archived).map(r=>({...presentRecord_(r,false),data:{vehicle:r.data.vehicle}}));}
 else if(p.action==='list'){supervisor_(s);const ed=p.edition||active_();editionAccess_(s,ed,false);data=rows_('Records').filter(r=>r.edition===ed&&!r.deleted&&!!r.archived===!!p.archived).map(r=>({id:r.id,edition:r.edition,kind:r.kind,state:r.state,initialId:r.initialId,updatedBy:r.updatedBy,updatedAt:r.updatedAt,data:{vehicle:r.data.vehicle},progress:Model.progress(r.data,r.kind,r)}));}
 else if(p.action==='reconcile'){const ed=p.edition||active_();editionAccess_(s,ed,false);if(!Array.isArray(p.ids)||p.ids.length>100)throw Error('Liste de dossiers invalide');data=p.ids.map(id=>{assertId_(id);const r=get_('Records',id),t=get_('Operations','deleted:'+id);if(r)editionAccess_(s,r.edition,false);if(t)editionAccess_(s,t.edition,false);if(r&&r.edition!==ed||t&&t.edition!==ed)throw Error('Édition incohérente');return {id,deleted:!!(r?.deleted||t),revision:r?.revision||null,state:r?.state||null,archived:!!r?.archived,revoked:!!r&&(r.owner!==actorKey_(s)||!!p.leases&&p.leases[id]!==r.lease)};});}
 else if(p.action==='file')data=readFile_(s,p);
 else if(p.action==='videoList')data=videoList_(s,p);
 else if(p.action==='videoFiles')data=videoFiles_(s,p);
 else if(p.action==='videoRead')data=videoRead_(s,p);
 else if(p.action==='editions'){admin_(s);data=rows_('Editions');}
 else if(p.action==='history'){const r=record_(s,p.id,false);data=rows_('Audit').filter(a=>a.record===r.id);}
 else if(p.action==='amendments'){const r=record_(s,p.id,false);data=rows_('Amendments').filter(a=>a.record===r.id);}
 else if(p.action==='pdf')data=lock_(()=>{requireProduction_(p);return pdfFor_(s,p.id,false)});
 else if(p.action==='amendmentPdf')data=lock_(()=>{requireProduction_(p);return pdfFor_(s,p.id,true)});
 else data=lock_(()=>{
 // Vérifier de nouveau sous verrou, notamment si un administrateur vient de fermer la session.
 s=vehicleSession_(p.token,p.action!=='identity');
 if(p.action==='identity')return identity_(s,p);
 if(p.action==='logout'){s.expires=0;return put_('Sessions',s)&&true}
 if(p.action==='setServiceMode')return setServiceMode_(s,p);
 requireProduction_(p);
 if(p.action==='videoStart')return videoStart_(s,p);
 if(p.action==='videoStatus'||p.action==='videoChunk')return videoUpload_(s,p);
 if(p.action==='addSigner')return addSigner_(s,p);
 if(p.action==='reopenSignatures')return reopenSignatures_(s,p);
 if(p.action==='activity')return activity_(s,p);
 if(p.action==='takeover')return takeover_(s,p);
 if(p.action==='archiveControl')return archiveControl_(s,p);
 if(p.action==='deleteControl')return deleteControl_(s,p);
 if(p.action==='create')return create_(s,p);
 if(p.action==='save')return save_(s,p);
 if(p.action==='deleteDraft')return deleteDraft_(s,p);
 if(p.action==='photo')return photo_(s,p);
 if(p.action==='deletePhoto')return deletePhoto_(s,p);
 if(p.action==='sign')return sign_(s,p);
 if(p.action==='finalize')return finalize_(s,p);
 if(p.action==='amendment')return amendment_(s,p);
 throw Error('Action inconnue');});return {ok:true,data};
 }catch(e){return {ok:false,error:String(e.message||e)}}}

// Console Véhicules 54.3. Les commandes de gestion passent uniquement dans le corps du POST.
function controllersPaused_(){return props_().getProperty('VEH_CONTROLLERS_PAUSED')==='1'}
function vehicleSession_(token,identity){
  const s=session_(token,identity);
  if(s.role==='controller'&&controllersPaused_())throw Error('SESSION_EXPIRED');
  return s;
}
function consoleAdmin_(p){
  const check=()=>{
    const s=vehicleSession_(p.token,true);
    admin_(s);
    if(p.edition!==active_())throw Error('La saison a changé. Rouvre Réception véhicules.');
    requireProduction_(p);
    return s;
  };
  check();
  return lock_(()=>{
    const s=check();
    if(['fleet','saveVehicle','removeVehicle'].includes(p.task))return consoleFleet_(s,p);
    if(!['access','revoke','pause','code','renameController','removeController'].includes(p.task))throw Error('Commande inconnue');
    const epoch=props_().getProperty('AUTH_EPOCH')||'1';
    const live=rows_('Sessions').filter(x=>x.expires>Date.now()&&x.epoch===epoch);
    const controllers=live.filter(x=>x.role==='controller');
    const ref=x=>digest_('vehicle-session|'+x.id);
    const expire=x=>{x.expires=0;put_('Sessions',x)};
    if(p.task==='access'){
      const directory=integrationPeople_('controller').map(directoryItem59_);
      return {paused:controllersPaused_(),sessions:controllers.filter(x=>x.name&&x.identityVersion===2)
        .map(x=>({ref:ref(x),name:x.name,expires:x.expires})).sort((a,b)=>a.expires-b.expires),
        admins:integrationPeople_('admin').map(x=>x.name),controllers:directory.map(x=>x.name),directory};
    }
    if(p.confirm!==true)throw Error('Confirmation requise');
    if(['renameController','removeController'].includes(p.task))return directoryEdit59_(s,p,controllers,expire);
    if(p.task==='revoke'){
      const target=controllers.find(x=>x.name&&ref(x)===p.ref);
      if(!target)throw Error('Session introuvable ou terminée. Actualise les accès.');
      expire(target);
      audit_(s,'Déconnexion du contrôleur',null,{name:target.name});
      return {done:true};
    }
    if(p.task==='pause'){
      if(typeof p.paused!=='boolean'||controllersPaused_()===p.paused)throw Error('Les accès ont changé. Actualise la page.');
      if(p.paused)controllers.forEach(expire);
      props_().setProperty('VEH_CONTROLLERS_PAUSED',p.paused?'1':'0');
      audit_(s,p.paused?'Accès contrôleurs suspendus':'Accès contrôleurs rétablis',null,null);
      return {done:true};
    }
    return consoleCode_(s,p,live,expire);
  });
}
function consoleCode_(s,p,live,expire){
  const role=p.role;
  if(!['controller','admin'].includes(role))throw Error('Rôle incorrect');
  const props=props_(),cache=CacheService.getScriptCache(),key='vehicle:confirm-admin';
  const attempts=Number(cache.get(key)||0);
  if(attempts>=6)throw Error('Trop de tentatives. Réessaie dans 15 minutes.');
  if(typeof p.currentCode!=='string'||p.currentCode.length>256||!equal_(hashCode_(p.currentCode,'admin'),props.getProperty('CODE_admin'))){
    cache.put(key,String(attempts+1),900);
    throw Error('Code administrateur actuel incorrect.');
  }
  cache.remove(key);
  const next=p.newCode;
  if(typeof next!=='string'||next.trim()!==next||next.length<12||next.length>256||/[\x00-\x1f]/.test(next))throw Error('Utilise 12 à 256 caractères, sans espace au début ni à la fin.');
  if(['admin','controller'].some(r=>equal_(hashCode_(next,r),props.getProperty('CODE_'+r))))throw Error('Choisis un nouveau code différent des deux codes actuels.');
  // Le droit d’entrée depuis Runner est indépendant des deux codes Véhicules.
  const targets=live.filter(x=>x.role===role&&!x.runnerGrant);
  targets.forEach(expire);
  props.setProperty('CODE_'+role,hashCode_(next,role));
  audit_(s,'Changement du code Véhicules',null,{role,closed:targets.length});
  return {done:true,signOut:targets.some(x=>x.id===s.id)};
}
function consoleFleet_(s,p){
  const edition=active_(),key='vehicle-plan:'+edition;
  const plan=get_('Operations',key)||{id:key,revision:0,vehicles:[]};
  const rows=rows_('Records').filter(r=>r.edition===edition&&!r.deleted&&!r.archived);
  const busy=plate=>rows.some(r=>r.data.vehicle.plate===plate);
  if(p.task==='fleet'){
    const replaced=new Set(rows.map(r=>r.initialId).filter(Boolean));
    return {revision:plan.revision,vehicles:plan.vehicles.filter(v=>!busy(v.plate)),
      records:rows.filter(r=>!replaced.has(r.id)).map(r=>({id:r.id,kind:r.kind,initialId:r.initialId,state:r.state,
        businessStatus:businessStatus_(r),updatedBy:r.updatedBy,updatedAt:r.lastActivityAt||r.updatedAt,
        canUnlock:r.state==='draft'&&!Object.keys(r.signatures||{}).length&&businessStatus_(r)==='Bloqué',
        data:{vehicle:r.data.vehicle}}))};
  }
  if(p.revision!==plan.revision)throw Error('Le parc a changé. Actualise la liste.');
  const old=String(p.previous||''),i=plan.vehicles.findIndex(v=>v.plate===old);
  if(old&&(i<0||busy(old)))throw Error('Le véhicule est déjà en contrôle ou a changé. Actualise la liste.');
  let plate=old;
  if(p.task==='removeVehicle'){
    if(i<0||p.confirm!==true)throw Error('Confirme le retrait du véhicule prévu.');
    plan.vehicles.splice(i,1);
  }else{
    const v=p.vehicle||{};
    plate=Model.plate(v.plate);
    if(!/^[A-Z]{2}[0-9]{3}[A-Z]{2}$/.test(plate)||!Model.types.includes(v.type))throw Error('Plaque ou type invalide.');
    if(busy(plate)||plan.vehicles.some((x,j)=>i!==j&&x.plate===plate))throw Error('Cette plaque existe déjà.');
    const next={plate,type:v.type};
    for(const k of ['brand','model','color']){
      if(typeof v[k]!=='string'||!v[k].trim()||v[k].length>100)throw Error('Complète les caractéristiques du véhicule.');
      next[k]=v[k].trim();
    }
    if(i<0)plan.vehicles.push(next);else plan.vehicles[i]=next;
  }
  plan.revision++;
  put_('Operations',plan);
  audit_(s,p.task==='removeVehicle'?'Retrait du véhicule prévu':i<0?'Ajout au parc':'Modification du véhicule prévu',null,{previous:old,plate});
  return {done:true,revision:plan.revision};
}
