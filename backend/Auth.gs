function hashCode_(code,role){return digest_(props_().getProperty('PEPPER')+'|'+role+'|'+code)}
function equal_(a,b){if(typeof a!=='string'||typeof b!=='string')return false;let n=a.length^b.length;for(let i=0;i<Math.max(a.length,b.length);i++)n|=(a.charCodeAt(i)||0)^(b.charCodeAt(i)||0);return n===0}
function login_(p){return lock_(()=>{const role=typeof p.code==='string'&&equal_(hashCode_(p.code,'admin'),props_().getProperty('CODE_admin'))?'admin':'controller';const cache=CacheService.getScriptCache();const key='login-limit:access';const state=JSON.parse(cache.get(key)||'{"count":0,"until":0}');if(state.until>Date.now())throw Error('Trop de tentatives. Réessaie dans 15 minutes.');
 if(typeof p.code!=='string'||p.code.length>256||!equal_(hashCode_(p.code,role),props_().getProperty('CODE_'+role))){state.count++;if(state.count>=12)state.until=Date.now()+900000;cache.put(key,JSON.stringify(state),900);throw Error('Code incorrect')}
 cache.remove(key);const token=id_()+id_();const s={id:digest_(token),name:'',role,expires:Date.now()+6*3600000,epoch:props_().getProperty('AUTH_EPOCH')||'1'};put_('Sessions',s);return {token,role,expires:s.expires,edition:active_()};})}
function session_(token,identity=true){if(typeof token!=='string'||token.length>150)throw Error('SESSION_EXPIRED');const s=get_('Sessions',digest_(token));if(!s||!['admin','controller','referent'].includes(s.role)||s.expires<Date.now()||s.epoch!==(props_().getProperty('AUTH_EPOCH')||'1'))throw Error('SESSION_EXPIRED');vehicleGrant59_(s);if(s.name&&s.identityVersion!==2)throw Error('SESSION_EXPIRED');if(identity&&!s.name)throw Error('Renseigne ton prénom et ton nom');if(identity&&s.actorId?.startsWith('runner:')&&!integrationPeople_(s.role).some(p=>'runner:'+p.id===s.actorId))throw Error('SESSION_EXPIRED');return s}
function identity_(s,p){let person;if(p.personId){person=integrationPeople_(s.role).find(x=>x.id===p.personId);if(!person)throw Error('Cette personne n’est plus autorisée');if(p.handoff){const linked=runnerHandoff_(p.handoff,s,true);if(linked!==person.id)throw Error('Identité Runner différente');}s.actorId=person.id.startsWith('manual:')?person.id:'runner:'+person.id;}else{if(s.role==='admin')throw Error('Choisis un référent autorisé');const first=String(p.first||'').trim(),last=String(p.last||'').trim();if(!first||!last||first.length>60||last.length>60)throw Error('Prénom et nom obligatoires');controllerName59_(first);controllerName59_(last);person={first,last};s.actorId='manual:'+digest_((first+' '+last).normalize('NFKC').toLocaleLowerCase('fr'));}if(!p.personId){const sheet=controllerNamesSheet_();const key=(person.first+' '+person.last).normalize('NFKC').toLocaleLowerCase('fr');const existing=integrationPeople_('controller').find(p=>p.name.normalize('NFKC').toLocaleLowerCase('fr')===key);if(existing){s.actorId=existing.id.startsWith('manual:')?existing.id:'runner:'+existing.id;person=existing;}else{
   if(get_('Operations','directory:'+s.actorId))s.actorId='manual:'+id_();
   sheet.appendRow([s.actorId,person.first,person.last]);
 }}s.name=person.first+' '+person.last;s.first=person.first;s.last=person.last;s.identityVersion=2;put_('Sessions',s);return {name:s.name,first:s.first,last:s.last,actorId:s.actorId,role:s.role,expires:s.expires,edition:active_()}}
function runnerDb_(){return SpreadsheetApp.openById(props_().getProperty('RUNNER_DATABASE_ID')||'1lDjo1yA1WNsuih89lQSdTHYCkN193mwTRBdppnZmAvs')}
function integrationPeople_(role){const sheet=runnerDb_().getSheetByName(role!=='controller'?'BG_REFERENTS_VEHICULES':'BG_CONTROLEURS_VEHICULES');if(!sheet)throw Error('La liaison Runner doit être initialisée');const local=role==='controller'?db_().getSheetByName('CONTROLEURS_VEHICULES'):null;const seen=new Set();const all=sheet.getDataRange().getValues().slice(1).concat(local?local.getDataRange().getValues().slice(1):[]).filter(row=>row[0]&&row[1]&&row[2]).map(row=>({id:String(row[0]),first:String(row[1]),last:String(row[2]),name:row[1]+' '+row[2]}));
 const people=role==='controller'?controllerList59_(all):all;
 return people.filter(p=>{const key=p.name.normalize('NFKC').toLocaleLowerCase('fr');if(seen.has(key))return false;seen.add(key);return true;}).sort((a,b)=>a.name.localeCompare(b.name,'fr'))}
function runnerHandoff_(ticket,s,consume){if(typeof ticket!=='string'||!/^[a-zA-Z0-9-]{60,100}$/.test(ticket))throw Error('Liaison Runner invalide');const sheet=runnerDb_().getSheetByName('BG_VEHICULES_LIAISONS');if(!sheet)throw Error('Liaison Runner indisponible');const rows=sheet.getDataRange().getValues(),i=rows.findIndex((row,n)=>n>0&&row[0]===digest_(ticket));if(i<0)throw Error('Liaison Runner inconnue');const value=JSON.parse(rows[i][1]);if(value.expires<Date.now()||value.usedBy&&value.usedBy!==s.id)throw Error('Liaison Runner expirée. Choisis ton nom.');if(!integrationPeople_('controller').some(p=>p.id===value.personId))throw Error('Autorisation Runner retirée');if(consume){value.usedBy=s.id;sheet.getRange(i+1,2).setValue(JSON.stringify(value));}return value.personId}
function identities_(s,p){const people=integrationPeople_(s.role);let selected=null,warning=null;if(p.handoff&&s.role==='controller'){try{selected=runnerHandoff_(p.handoff,s,false);}catch(e){warning=e.message;}}return {people,selected,warning}}

function configureCodes(){const ui=SpreadsheetApp.getUi();const codes={};for(const role of ['controller','admin']){const r=ui.prompt(role==='admin'?'Second code administrateur':'Code commun contrôleur','Saisis au moins 12 caractères. Le code ne sera pas conservé en clair.',ui.ButtonSet.OK_CANCEL);if(r.getSelectedButton()!==ui.Button.OK)return;const code=r.getResponseText();if(code.length<12||code.length>256)throw Error('Entre 12 et 256 caractères');codes[role]=code;}if(codes.controller===codes.admin)throw Error('Les deux codes doivent être différents');lock_(()=>{props_().setProperties({CODE_controller:hashCode_(codes.controller,'controller'),CODE_admin:hashCode_(codes.admin,'admin'),AUTH_EPOCH:id_()})});ui.alert('Codes modifiés. Les anciennes sessions sont révoquées.')}

function controllerNamesSheet_(){let sheet=db_().getSheetByName('CONTROLEURS_VEHICULES');if(!sheet){sheet=db_().insertSheet('CONTROLEURS_VEHICULES');sheet.appendRow(['Identifiant','Prénom','Nom']);}return sheet;}

// Accès dédié à l'administration Runner. Le nom, le rôle et la durée ne viennent jamais du navigateur.
function runnerAdminGrant_(id) {
  const sh=runnerDb_().getSheetByName('BG_VEHICULES_ADMIN');
  if(!sh)throw Error('SESSION_EXPIRED');
  const matches=sh.getDataRange().getValues().map((row,i)=>({row,i})).filter(x=>x.i>0&&x.row[0]===id);
  if(matches.length!==1)throw Error('SESSION_EXPIRED');
  const {row,i}=matches[0];
  if(row[6]||!row[1]||String(row[2])!==String(active_())||!(Number(row[4])>Date.now()))throw Error('SESSION_EXPIRED');
  return {sh,row,i};
}
function enterFromRunner_(ticket) {
  if(typeof ticket!=='string'||!/^[a-f0-9-]{72}$/i.test(ticket))throw Error('SESSION_EXPIRED');
  return lock_(()=>{
    const key=digest_(ticket),{sh,row,i}=runnerAdminGrant_(key),now=Date.now();
    if(row[5]||!(Number(row[3])>now&&Number(row[3])<=now+120000))throw Error('SESSION_EXPIRED');
    const token=id_()+id_(),s={id:digest_(token),role:'admin',name:'Administration Runner',
      first:'Administration',last:'Runner',actorId:'admin:runner',identityVersion:2,runnerGrant:key,
      epoch:props_().getProperty('AUTH_EPOCH')||'1',expires:Math.min(Number(row[4]),now+6*3600000)};
    if(row[7]==='referent'){
      const person=integrationPeople_('referent').find(p=>p.id===row[8]);
      if(!person)throw Error('SESSION_EXPIRED');
      Object.assign(s,{role:'referent',actorId:'runner:'+person.id,first:person.first,last:person.last,name:person.name});
    }else if(row[7]&&row[7]!=='admin'||row[8])throw Error('SESSION_EXPIRED');
    sh.getRange(i+1,6).setValue(s.id);
    SpreadsheetApp.flush();
    put_('Sessions',s);
    audit_(s,s.role==='referent'?'runnerReferent':'runnerAdmin',null,null);
    return {token,role:s.role,actorId:s.actorId,name:s.name,first:s.first,last:s.last,expires:s.expires,edition:active_()};
  });
}

// Ces droits sont fournis par Runner et vérifiés à chaque contact.
function vehicleGrant59_(s) {
  if(!s.runnerGrant){if(s.role==='referent')throw Error('SESSION_EXPIRED');return;}
  const row=runnerAdminGrant_(s.runnerGrant).row;
  const valid=s.role==='referent'
    ?row[7]==='referent'&&!!row[8]&&s.actorId==='runner:'+row[8]
    :s.role==='admin'&&(!row[7]||row[7]==='admin')&&!row[8]&&s.actorId==='admin:runner';
  if(!valid||row[5]!==s.id)throw Error('SESSION_EXPIRED');
}
function supervisor_(s){
  if(s.role!=='admin'&&s.role!=='referent')throw Error('Accès administrateur ou référent requis');
}
function referentScope59_(s,p){
  if(s.role!=='referent')return;
  const allowed=['logout','serviceConfig','signers','read','returnCandidates','returnPreview','returnInitial',
   'returnSource','availability','adminList','list','reconcile','file','videoList','videoFiles','videoRead',
   'history','amendments','pdf','amendmentPdf','videoStart','videoStatus','videoChunk','addSigner',
   'reopenSignatures','activity','takeover','archiveControl','create','save','photo','sign','finalize'];
  if(!allowed.includes(p.action)||p.archived||p.amendment)throw Error('Accès administrateur requis');
}
function controllerName59_(value){
  const v=String(value||'').trim();
  if(!v||v.length>60||/^[=+@-]|[\x00-\x1f]/.test(v))throw Error('Vérifie le prénom et le nom.');
  return v;
}
function controllerKey59_(v){return v.normalize('NFKC').replace(/\s+/g,' ').toLocaleLowerCase('fr');}
// Surcharges locales. La synchronisation de Runner laisse le répertoire Véhicules intact.
function controllerList59_(people){
  const overrides=new Map(rows_('Operations').filter(x=>x.id.startsWith('directory:')).map(x=>[x.id.slice(10),x]));
  return people.map(p=>{
    const over=overrides.get(p.id);
    return !over?p:over.removed?null:{id:p.id,first:over.first,last:over.last,name:over.first+' '+over.last,revision:over.revision};
  }).filter(Boolean);
}
function directoryItem59_(x){
  const ref=digest_('vehicle-controller|'+x.id);
  return {ref,version:digest_(JSON.stringify([ref,x.name,x.revision||''])),name:x.name,first:x.first,last:x.last};
}
function directoryEdit59_(s,p,controllers,expire){
  admin_(s);
  const all=integrationPeople_('controller'),person=all.find(x=>directoryItem59_(x).ref===p.ref);
  if(!person||directoryItem59_(person).version!==p.version)throw Error('La liste a changé. Actualise les accès.');
  const removed=p.task==='removeController';
  const next={id:'directory:'+person.id,removed,revision:id_()};
  if(!removed){
    next.first=controllerName59_(p.first);
    next.last=controllerName59_(p.last);
    const key=controllerKey59_(next.first+' '+next.last);
    if(all.some(x=>x.id!==person.id&&controllerKey59_(x.name)===key))throw Error('Ce contrôleur existe déjà.');
  }
  const actor=person.id.startsWith('manual:')?person.id:'runner:'+person.id;
  const closed=controllers.filter(x=>x.actorId===actor);
  closed.forEach(expire);
  put_('Operations',next);
  audit_(s,removed?'Suppression du contrôleur':'Correction du contrôleur',null,{ref:p.ref,closed:closed.length});
  return {done:true,closed:closed.length};
}
