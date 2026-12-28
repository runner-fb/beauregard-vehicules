const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const vm=require('node:vm');const crypto=require('node:crypto');const M=require('../frontend/js/model.js');
const {env}=require('./server-fixture.cjs');
const vehicle={plate:'AA-123-BB',brand:'Test',model:'Fictif',color:'Blanc',type:'9 places'};
function create(e,kind='pickup',extra={}){const id=crypto.randomUUID();return e.c.create_(e.s,{id,kind,edition:'2027',data:M.newData(kind,vehicle),withoutInitial:kind==='return',...extra})}
function complete(e,r){r.data.mileage=0;r.data.fuel='Plein';r.data.meterPhoto='photo-meter-'+r.id;r.data.fuelPhoto='photo-fuel-'+r.id;for(const v of M.views)r.data.views[v]=true;for(const id of M.photos(r.data))e.c.put_('Photos',{id,record:r.id,fileId:id});e.c.put_('Records',r);return r}
function damage(id='damage-0001',view='avant'){return {id,number:12,view,x:.2,y:.5,type:'Rayure',comment:'',photos:['photo-damage']}}
test('connexion contrôleur, identité obligatoire, code incorrect, administrateur séparé',()=>{const e=env();assert.throws(()=>e.c.login_({code:'wrong'}),/incorrect/);const a=e.c.login_({code:'controller-test'});assert.throws(()=>e.c.session_(a.token),/prénom/);const s=e.c.session_(a.token,false);e.c.identity_(s,{first:'Camille',last:'Test'});assert.equal(e.c.session_(a.token).name,'Camille Test');assert.equal(e.c.login_({code:'controller-test',admin:true}).role,'controller');assert.equal(e.c.login_({code:'admin-test'}).role,'admin');assert.equal(e.c.login_({code:'admin-test',admin:true}).role,'admin');});
test('expiration et révocation des sessions',()=>{const e=env(),a=e.c.login_({code:'controller-test'}),s=e.c.session_(a.token,false);s.expires=0;e.c.put_('Sessions',s);assert.throws(()=>e.c.session_(a.token,false),/SESSION/);const b=e.c.login_({code:'controller-test'});e.properties.set('AUTH_EPOCH','changed');assert.throws(()=>e.c.session_(b.token,false),/SESSION/);});
test('normalisation et réservation unique, même avec parallel forgé',()=>{const e=env(),r=create(e);assert.equal(r.data.vehicle.plate,'AA123BB');assert.throws(()=>create(e),/possède déjà/);assert.throws(()=>create(e,'pickup',{parallel:true}),/possède déjà/);assert.equal(e.c.rows_('Records').length,1)});
test('création idempotente',()=>{const e=env(),id=crypto.randomUUID();const r=create(e,'pickup',{id}),r2=create(e,'pickup',{id});assert.equal(r.id,r2.id);assert.equal(e.c.rows_('Records').length,1)});
test('informations obligatoires : photo compteur, jauge, quatre vues, intérieur',()=>{const d=M.newData('pickup',vehicle);const errors=M.validate(d,'pickup');for(const field of ['meterPhoto','fuelPhoto',...M.views])assert.ok(errors.some(x=>x.field===field));});
test('kilométrage zéro accepté et valeurs négatives refusées',()=>{const e=env(),r=complete(e,create(e));assert.equal(M.validate(r.data,'pickup').length,0);r.data.mileage=-1;assert.ok(M.validate(r.data,'pickup').some(x=>x.field==='mileage'));});
test('dommages quatre vues et intérieur; photo et description Autre obligatoires',()=>{for(const v of M.views){const d=M.newData('pickup',vehicle),x=damage('damage-'+v,v);x.photos=[];x.type='Autre';d.damages[x.id]=x;const errors=M.validate(d,'pickup').filter(z=>z.field===x.id);assert.ok(errors.some(z=>z.message.includes('photo')));assert.ok(errors.some(z=>z.message.includes('description')));}});
test('modification, suppression et conservation de numéros',()=>{const e=env(),r=create(e);r.data.damages={'damage-0001':damage(),'damage-0002':{...damage('damage-0002'),number:13}};e.c.put_('Records',r);const d=M.clone(r.data);delete d.damages['damage-0001'];const s=e.c.save_(e.s,{id:r.id,lease:r.lease,revision:1,data:d});assert.equal(s.data.damages['damage-0002'].number,13);assert.equal(e.c.rows_('Audit').at(-1).action,'Modification');});
test('CAS : modifications concurrentes détectées sans écrasement',()=>{const e=env(),r=create(e);let d=M.clone(r.data);d.remarks='A';e.c.save_(e.s,{id:r.id,lease:r.lease,revision:1,data:d});d.remarks='B';const x=e.c.save_(e.s,{id:r.id,lease:r.lease,revision:1,data:d});assert.equal(x.conflict,true);assert.equal(x.record.data.remarks,'A')});
test('fusion indépendante, conflit même champ, dommages distincts conservés',()=>{const b=M.newData('pickup',vehicle),l=M.clone(b),r=M.clone(b);l.remarks='local';r.fuel='Plein';l.damages.a=damage('a');r.damages.b=damage('b');const x=M.merge(b,l,r);assert.equal(x.conflicts.length,0);assert.equal(x.data.remarks,'local');assert.equal(x.data.fuel,'Plein');assert.equal(Object.keys(x.data.damages).length,2);r.remarks='remote';assert.equal(M.merge(b,l,r).conflicts.length,1)});
test('conflit suppression contre modification d’un dommage',()=>{const b=M.newData('pickup',vehicle);b.damages.x=damage('x');const l=M.clone(b),r=M.clone(b);delete l.damages.x;r.damages.x.comment='modifié';assert.equal(M.merge(b,l,r).conflicts.length,1)});
test('finalisation bloquée par photo non synchronisée',()=>{const e=env(),r=complete(e,create(e));e.rows.Photos.delete(r.data.meterPhoto);assert.throws(()=>e.c.finalize_(e.s,{id:r.id,lease:r.lease,revision:1}),/Photo non synchronisée/)});
test('signature verrouille immédiatement les données',()=>{const e=env(),r=complete(e,create(e));const s=e.c.sign_(e.s,{id:r.id,lease:r.lease,revision:1,party:'loueur',op:crypto.randomUUID(),first:'Test',last:'Loueur',image:'data:image/png;base64,iVBORw0KGgo='});assert.equal(s.state,'locked');assert.throws(()=>e.c.save_(e.s,{id:r.id,lease:r.lease,revision:s.revision,data:r.data}),/verrouillé/);});
test('deux signatures, clôture, interdiction de modification',()=>{const e=env();let r=complete(e,create(e));for(const party of ['loueur','locataire'])r=e.c.sign_(e.s,{id:r.id,lease:r.lease,revision:r.revision,party,op:crypto.randomUUID(),first:'Test',last:party==='locataire'?'Locataire':'Loueur',image:'data:image/png;base64,iVBORw0KGgo='});r=e.c.finalize_(e.s,{id:r.id,lease:r.lease,revision:r.revision});assert.equal(r.state,'final');assert.throws(()=>e.c.save_(e.s,{id:r.id,lease:r.lease,revision:r.revision,data:r.data}),/verrouillé/);assert.equal(e.c.finalize_(e.s,{id:r.id,lease:r.lease,revision:r.revision}).state,'final')});
test('signature absente : refus sans écriture ni clôture',()=>{const e=env(),r=complete(e,create(e));assert.throws(()=>e.c.sign_(e.s,{id:r.id,lease:r.lease,revision:1,party:'loueur',op:crypto.randomUUID(),reason:'Refus de signer'}),/signatures sont requises/);assert.deepEqual(e.c.get_('Records',r.id).signatures,{});assert.throws(()=>e.c.finalize_(e.s,{id:r.id,lease:r.lease,revision:1}),/signatures sont requises/);});
test('ancienne concurrence ne permet pas de signer après une autre fiche',()=>{const e=env(),a=complete(e,create(e)),b=structuredClone(a);b.id=crypto.randomUUID();complete(e,b);e.c.sign_(e.s,{id:a.id,lease:a.lease,revision:1,party:'loueur',op:crypto.randomUUID(),first:'Test',last:'Loueur',image:'data:image/png;base64,iVBORw0KGgo='});assert.throws(()=>e.c.sign_(e.s,{id:b.id,lease:b.lease,revision:1,party:'loueur',op:crypto.randomUUID(),reason:'Non précisé'}),/autre contrôle/)});
test('retour lié au départ et valeurs initiales; dommages initiaux immuables',()=>{const e=env();let initial=complete(e,create(e));initial.data.damages={'damage-0001':damage()};initial.state='final';e.c.put_('Records',initial);const r=create(e,'return',{initialId:initial.id,withoutInitial:false});assert.equal(r.initialId,initial.id);assert.equal(r.data.mileage,null);const bad=M.clone(r.data);delete bad.damages['damage-0001'];assert.throws(()=>e.c.save_(e.s,{id:r.id,lease:r.lease,revision:1,data:bad}),/initial immuable/);});
test('retour sans prise en charge demande confirmation',()=>{const e=env();assert.throws(()=>create(e,'return',{withoutInitial:false}),/Confirme/);assert.equal(create(e,'return').initialId,null)});
test('évolution facultative et aucune nouvelle photo imposée aux anciens dommages',()=>{const d=M.newData('return',vehicle);const x=damage();x.initial=damage();x.photos=[];x.evolution='Inchangé';d.damages[x.id]=x;assert.equal(M.validate(d,'return').filter(e=>e.field===x.id).length,0);x.evolution='';assert.equal(M.validate(d,'return').filter(e=>e.field===x.id).length,0);x.evolution='Aggravé';assert.equal(M.validate(d,'return').filter(e=>e.field===x.id).length,1);x.evolution='Disparu / réparé';assert.equal(M.validate(d,'return').filter(e=>e.field===x.id).length,0);});
test('présence antérieure déclarée requiert explication',()=>{const d=M.newData('return',vehicle),x=damage();x.classification='Présence antérieure déclarée';d.damages[x.id]=x;assert.ok(M.validate(d,'return').some(e=>e.message.includes('origine')))});
test('contestation vérifiée, identité et date imposées par serveur',()=>{const e=env(),r=create(e,'return'),d=M.clone(r.data),x=damage();x.contest={party:'Loueur',reason:'Désaccord fictif',by:'usurpé',at:'faux'};d.damages[x.id]=x;const result=e.c.save_(e.s,{id:r.id,lease:r.lease,revision:1,data:d});assert.equal(result.data.damages[x.id].contest.by,e.s.name);assert.notEqual(result.data.damages[x.id].contest.at,'faux')});
test('archives administrateur uniquement, toujours lecture seule',()=>{const e=env(),r=create(e);r.edition='2026';e.c.put_('Records',r);assert.throws(()=>e.c.record_(e.s,r.id,false),/interdit/);assert.equal(e.c.record_(e.admin,r.id,false).edition,'2026');assert.throws(()=>e.c.record_(e.admin,r.id,true),/lecture seule/)});
test('avenant indépendant, anciennes valeurs contrôlées, droit admin',()=>{const e=env(),r=complete(e,create(e));r.state='final';e.c.put_('Records',r);const p={id:crypto.randomUUID(),record:r.id,reason:'Correction fictive',changes:[{path:['mileage'],old:0,value:'10'}]};assert.throws(()=>e.c.amendment_(e.s,p),/administrateur/);const a=e.c.amendment_(e.admin,p);assert.equal(a.number,1);assert.equal(e.c.get_('Records',r.id).data.mileage,0);p.id=crypto.randomUUID();p.changes[0].old=99;assert.throws(()=>e.c.amendment_(e.admin,p),/Ancienne valeur/)});
test('auth serveur requise pour toute API métier',()=>{const e=env();for(const action of ['read','list','save','photo','finalize','editions','pdf','amendment']){const result=e.c.rpc({action,token:'invalid-token'});assert.equal(result.ok,false);assert.match(result.error,/SESSION/);}});
test('adminList refuse le contrôleur même avec action forgée',()=>{const e=env();for(const [code,allowed] of [['controller-test',false],['admin-test',true]]){const auth=e.c.login_({code});e.c.identity_(e.c.session_(auth.token,false),{first:'Test',last:'Recette',personId:code==='admin-test'?'ref-test':null});const result=e.c.rpc({action:'adminList',token:auth.token,edition:'2027'});assert.equal(result.ok,allowed);if(!allowed)assert.match(result.error,/administrateur/);}});
test('suppression brouillon conservée pour audit, aucune suppression signée',()=>{const e=env(),r=create(e);assert.throws(()=>e.c.deleteDraft_(e.s,{id:r.id,lease:r.lease,revision:0}),/changé/);assert.equal(e.c.deleteDraft_(e.s,{id:r.id,lease:r.lease,revision:1}).deleted,true);assert.equal(e.c.get_('Records',r.id).data.vehicle.plate,'AA123BB');assert.throws(()=>e.c.record_(e.s,r.id,false),/DOSSIER_SUPPRIME/);const other=create(e);assert.equal(other.state,'draft');other.state='final';e.c.put_('Records',other);assert.throws(()=>e.c.deleteDraft_(e.s,{id:other.id,lease:other.lease,revision:1}),/non signé/);});
test('retour : identité véhicule immuable côté serveur',()=>{const e=env(),initial=complete(e,create(e));initial.state='final';e.c.put_('Records',initial);const r=create(e,'return',{initialId:initial.id,withoutInitial:false}),data=M.clone(r.data);data.vehicle.brand='Modifiée';assert.throws(()=>e.c.save_(e.s,{id:r.id,lease:r.lease,revision:1,data}),/lecture seule/);});
test('signataires distincts, identité obligatoire et contrôleur collecteur conservé',()=>{const e=env();let r=complete(e,create(e));assert.throws(()=>e.c.sign_(e.s,{id:r.id,lease:r.lease,revision:1,party:'loueur',op:crypto.randomUUID(),image:'data:image/png;base64,iVBORw0KGgo='}),/signataire obligatoires/);for(const [party,first,last] of [['loueur','Alex','Location'],['locataire','Camille','Test']])r=e.c.sign_(e.s,{id:r.id,lease:r.lease,revision:r.revision,party,first,last,op:crypto.randomUUID(),image:'data:image/png;base64,iVBORw0KGgo='});assert.equal(r.signatures.loueur.name,'Alex Location');assert.equal(r.signatures.locataire.name,'Camille Test');assert.equal(r.signatures.loueur.by,e.s.name);});
test('ancien dommage sans évolution ni photo nouvelle autorise signature du retour',()=>{const e=env(),initial=complete(e,create(e));initial.data.damages={'damage-0001':damage()};e.c.put_('Photos',{id:'photo-damage',record:initial.id,fileId:'source-photo'});initial.state='final';e.c.put_('Records',initial);let r=complete(e,create(e,'return',{initialId:initial.id,withoutInitial:false}));e.c.put_('Photos',{id:'photo-damage',record:initial.id,fileId:'source-photo'});assert.equal(M.validate(r.data,'return').length,0);r=e.c.sign_(e.s,{id:r.id,lease:r.lease,revision:r.revision,party:'loueur',first:'Test',last:'Loueur',image:'data:image/png;base64,iVBORw0KGgo=',op:crypto.randomUUID()});assert.equal(r.signatures.loueur.name,'Test Loueur');});

test('contestation refusée au départ sans écriture',()=>{const e=env(),r=create(e),d=M.clone(r.data),x=damage();x.contest={party:'Loueur',reason:'Désaccord fictif'};d.damages[x.id]=x;assert.throws(()=>e.c.save_(e.s,{id:r.id,lease:r.lease,revision:1,data:d}),/réservée/);assert.equal(e.c.get_('Records',r.id).revision,1);assert.equal(Object.keys(e.c.get_('Records',r.id).data.damages).length,0)});

test('statut serveur : dix minutes réelles, lecture sans activité, signature protégée',()=>{const e=env(),r=create(e);const at=Date.parse(r.lastActivityAt);assert.equal(e.c.businessStatus_(r,at+599999),'En cours');assert.equal(e.c.businessStatus_(r,at+600000),'Bloqué');const before=e.c.get_('Records',r.id).lastActivityAt;e.c.record_(e.s,r.id,false);assert.equal(e.c.get_('Records',r.id).lastActivityAt,before);r.signatures.loueur={image:'signed'};assert.equal(e.c.businessStatus_(r,at+3600000),'En cours');r.state='final';assert.equal(e.c.businessStatus_(r),'Réceptionné');r.kind='return';assert.equal(e.c.businessStatus_(r),'Rendu');});
test('reprise prioritaire : anciennes écritures et double clic bloqués',()=>{const e=env(),r=create(e),op=crypto.randomUUID();const taken=e.c.takeover_(e.admin,{id:r.id,revision:1,op});assert.notEqual(taken.lease,r.lease);assert.equal(e.c.takeover_(e.admin,{id:r.id,revision:1,op}).revision,taken.revision);assert.throws(()=>e.c.save_(e.s,{id:r.id,lease:r.lease,revision:taken.revision,data:r.data}),/ACCES_DOSSIER_REFUSE/);assert.throws(()=>e.c.save_(e.admin,{id:r.id,lease:r.lease,revision:taken.revision,data:r.data}),/AUTORISATION_REMPLACEE/);assert.equal(e.c.save_(e.admin,{id:r.id,lease:taken.lease,revision:taken.revision,data:r.data}).revision,taken.revision+1);});
test('activité : reprise du propriétaire bloqué, aucun autre contrôleur autorisé',()=>{const e=env(),r=create(e);r.lastActivityAt='2020-01-01T00:00:00.000Z';e.c.put_('Records',r);assert.equal(e.c.activity_(e.s,{id:r.id,lease:r.lease,event:'view'}).businessStatus,'En cours');assert.throws(()=>e.c.activity_({name:'Autre',role:'controller'},{id:r.id,lease:r.lease,event:'view'}),/ACCES/);assert.throws(()=>e.c.activity_(e.s,{id:r.id,lease:r.lease,event:'poll'}),/invalide/);});
test('archivage immuable, référence distincte, plaque conservée, création libérée',()=>{const e=env(),r=create(e);r.lastActivityAt='2020-01-01T00:00:00.000Z';e.c.put_('Records',r);const p={id:r.id,revision:1,op:crypto.randomUUID()};const result=e.c.archiveControl_(e.admin,p);assert.equal(e.c.archiveControl_(e.admin,p).id,result.id);const archived=e.c.record_(e.admin,r.id,false);assert.equal(archived.data.vehicle.plate,'AA123BB');assert.match(archived.archiveReference,/^XAA123BB-/);assert.throws(()=>e.c.save_(e.admin,{id:r.id,lease:r.lease,revision:archived.revision,data:r.data}),/DOSSIER_ARCHIVE/);assert.equal(create(e).state,'draft');});
test('suppression signée : double confirmation, tombstone et données préservées',()=>{const e=env(),r=complete(e,create(e));r.state='final';e.c.put_('Records',r);const p={id:r.id,revision:1,op:crypto.randomUUID(),confirm:true};assert.throws(()=>e.c.deleteControl_(e.admin,p),/Confirmation/);e.c.deleteControl_(e.admin,{...p,confirmSigned:true});assert.equal(e.c.get_('Records',r.id).data.vehicle.plate,'AA123BB');assert(e.c.get_('Operations','deleted:'+r.id));assert.throws(()=>create(e,'pickup',{id:r.id}),/DOSSIER_SUPPRIME/);});
test('liste globale refusée aux contrôleurs même par appel direct',()=>{const e=env(),auth=e.c.login_({code:'controller-test'});e.c.identity_(e.c.session_(auth.token,false),{first:'Camille',last:'Test'});assert.equal(e.c.rpc({action:'list',token:auth.token}).ok,false);});

test('correction explicite invalide les deux signatures et conserve leur trace',()=>{const e=env();let r=complete(e,create(e));for(const party of ['loueur','locataire'])r=e.c.sign_(e.s,{id:r.id,lease:r.lease,revision:r.revision,party,op:crypto.randomUUID(),first:'Test',last:party,image:'data:image/png;base64,iVBORw0KGgo='});const old=r.revision;assert.throws(()=>e.c.reopenSignatures_(e.s,{id:r.id,lease:r.lease,revision:old-1,confirm:true}),/révision/);r=e.c.reopenSignatures_(e.s,{id:r.id,lease:r.lease,revision:old,confirm:true});assert.equal(r.state,'draft');assert.equal(Object.keys(r.signatures).length,0);assert.equal(e.c.rows_('Audit').at(-1).details.signatures.loueur.name,'Test loueur');assert.throws(()=>e.c.finalize_(e.s,{id:r.id,lease:r.lease,revision:r.revision}),/signatures sont requises/);r.state='final';e.c.put_('Records',r);assert.throws(()=>e.c.reopenSignatures_(e.s,{id:r.id,lease:r.lease,revision:r.revision,confirm:true}),/clôturé/);});
test('liste partagée des signataires : ajout idempotent sans signature réutilisée',()=>{const e=env(),a=e.c.addSigner_(e.s,{first:' Anne ',last:' Exemple'}),b=e.c.addSigner_(e.s,{first:'anne',last:'EXEMPLE'});assert.equal(a.id,b.id);assert.equal(e.c.signers_().length,1);assert.equal(a.image,undefined);assert.throws(()=>e.c.addSigner_(e.s,{first:'',last:'X'}),/obligatoires/);});

test('référent : liste serveur obligatoire, identité libre refusée',()=>{const e=env(),auth=e.c.login_({code:'admin-test'}),session=e.c.session_(auth.token,false);assert.throws(()=>e.c.identity_(session,{first:'Non',last:'Autorisé'}),/référent autorisé/);assert.throws(()=>e.c.identity_(session,{personId:'inconnu'}),/plus autorisée/);const result=e.c.identity_(session,{personId:'ref-test',first:'Faux',last:'Nom'});assert.equal(result.name,'Test Recette');assert.equal(result.actorId,'runner:ref-test');e.c.integrationPeople_=()=>[];assert.throws(()=>e.c.session_(auth.token),/SESSION_EXPIRED/);});
test('contrôleur manuel ne crée aucun bénévole Runner et garde une identité stable',()=>{const e=env(),a=e.c.login_({code:'controller-test'}),b=e.c.login_({code:'controller-test'});const x=e.c.identity_(e.c.session_(a.token,false),{first:'Camille',last:'Test'}),y=e.c.identity_(e.c.session_(b.token,false),{first:'camille',last:'TEST'});assert.equal(x.actorId,y.actorId);assert.match(x.actorId,/^manual:/);});

function adminFixture(){
 const e=env(),{c}=e;
 c.ContentService={MimeType:{JSON:'json'},createTextOutput(text){return {text,setMimeType(){return this}}}};
 c.put_('Operations',{id:'settings:service',production:true,epoch:'fiction'});
 function connect(role){
   const {token}=c.login_({code:role+'-test'});
   c.identity_(c.session_(token,false),{personId:'ref-test'});
   return token;
 }
 const admin=connect('admin'),controller=connect('controller');
 const post=(task,extra={})=>JSON.parse(c.doPost({postData:{type:'text/plain;charset=UTF-8',contents:JSON.stringify({
  action:'adminConsole',task,token:admin,edition:'2027',production:true,modeEpoch:'fiction',...extra})}}).text);
 return {...e,post,connect,admin,controller};
}
test('Console réservée aux administrateurs identifiés, par POST et pour la saison ouverte',()=>{
 const {c,admin,controller,post}=adminFixture();
 for(const task of ['code','access','pause','revoke','fleet','saveVehicle','removeVehicle']){
  assert.equal(post(task,{token:controller,confirm:true}).ok,false);
  assert.equal(post(task,{modeEpoch:'old'}).ok,false);
  assert.equal(post(task,{production:false}).ok,false);
  assert.equal(post(task,{token:''}).ok,false);
  assert.equal(c.rpc({token:admin,action:'adminConsole',task}).ok,false);
 }
 const blank=c.login_({code:'admin-test'});assert.equal(post('access',{token:blank.token}).ok,false);
 assert.equal(post('access').ok,true);assert.equal(post('fleet').ok,true);
});
test('Sessions distinctes, déconnexion individuelle, suspension et réouverture sans réactiver les anciens appareils',()=>{
 const {post,controller,connect,c,admin}=adminFixture();
 const second=connect('controller');
 const list=post('access').data.sessions;
 assert.equal(list.length,2);
 assert.notEqual(list[0].ref,list[1].ref);
 assert.ok(!JSON.stringify(list).includes(c.digest_(controller)));
 assert.ok(!JSON.stringify(list).includes(controller));
 assert.ok(!post('revoke',{ref:list[0].ref}).ok);
 assert.ok(post('revoke',{ref:list[0].ref,confirm:true}).ok);
 assert.equal(post('access').data.sessions.length,1);
 assert.ok(post('pause',{paused:true,confirm:true}).ok);
 assert.equal(c.rpc({action:'login',code:'controller-test'}).ok,false);
 assert.equal(c.rpc({action:'serviceConfig',token:admin}).ok,true);
 assert.ok(post('pause',{paused:false,confirm:true}).ok);
 for(const token of [controller,second])assert.equal(c.rpc({action:'serviceConfig',token}).ok,false);
 assert.ok(c.rpc({action:'login',code:'controller-test'}).ok);
});
test('Chaque code exige la confirmation admin, ferme seulement les sessions concernées et ne figure pas dans le journal',()=>{
 for(const role of ['admin','controller']){
   const {post,c,rows,admin,controller,connect}=adminFixture();
   const runner=connect('admin'),s=c.session_(runner);s.runnerGrant='ticket';s.actorId='admin:runner';c.put_('Sessions',s);
   c.runnerAdminGrant_=()=>({row:[null,null,null,null,null,s.id]});
   const payload={role,currentCode:'admin-test',newCode:'nouveau-test-fictif',confirm:true};
   for(const fail of [{currentCode:'erreur'},{confirm:false},{newCode:'court'},{newCode:'controller-test'},{newCode:'admin-test'},{role:'autre'}])assert.equal(post('code',{...payload,...fail}).ok,false);
   const response=post('code',payload);
   assert.equal(response.data.signOut,role==='admin');
   assert.equal(c.session_(runner).role,'admin');
   assert.equal(c.rpc({action:'serviceConfig',token:admin}).ok,role!=='admin');
   assert.equal(c.rpc({action:'serviceConfig',token:controller}).ok,role!=='controller');
   assert.throws(()=>c.login_({code:role+'-test'}));
   assert.equal(c.login_({code:payload.newCode}).role,role);
   assert.doesNotMatch(JSON.stringify([[...rows.Audit.values()],response]),/nouveau-test-fictif|admin-test|controller-test/);
 }
});
test('Parc préparé par édition, conflits, doublons et impossibilité de réécrire un véhicule en cours',()=>{
 const e=adminFixture(),{post}=e;
 const change=(revision,fields={})=>post('saveVehicle',{revision,vehicle,...fields});
 assert.ok(change(0).ok);
 assert.equal(post('fleet').data.vehicles[0].plate,'AA123BB');
 assert.ok(!change(0).ok);assert.ok(!change(1).ok);
 assert.ok(change(1,{previous:'AA123BB',vehicle:{...vehicle,color:'Rouge'}}).ok);
 assert.ok(!post('removeVehicle',{revision:2,previous:'AA123BB'}).ok);
 assert.ok(post('removeVehicle',{revision:2,previous:'AA123BB',confirm:true}).ok);
 assert.ok(change(3).ok);
 const r=create(e);r.lastActivityAt='2020-01-01T00:00:00Z';e.c.put_('Records',r);
 const data=post('fleet').data;assert.equal(data.vehicles.length,0);
 assert.equal(data.records.length,1);assert.equal(data.records[0].canUnlock,true);
 assert.ok(!change(4,{previous:'AA123BB'}).ok);
 assert.ok(!post('removeVehicle',{revision:4,previous:'AA123BB',confirm:true}).ok);
 assert.ok(!JSON.stringify(data).includes(r.lease));
});
