const {test,expect}=require('@playwright/test');
const fs=require('node:fs');
test.use({serviceWorkers:'block'});
// Real UI, IndexedDB, canvas, file decoding and worker; only the external RPC is isolated.
const auth=fs.readFileSync('frontend/js/transport.js','utf8').split('const Auth=')[1];
const transport=`const RunnerLink={embedded:false,trial:false};
const Transport=(()=>{const clone=structuredClone;function load(){return JSON.parse(localStorage.getItem('test-records')||'{}')}function save(rows){localStorage.setItem('test-records',JSON.stringify(rows))}async function rpc(action,p={}){window.__calls.push({action,id:p.id,record:p.record});if(!navigator.onLine||window.__offline)throw Error('Hors ligne');if(action==='create'&&window.__holdCreate)await new Promise(resolve=>window.__releaseCreate=resolve);if(action==='photo'&&window.__blockPhotos)throw Error('Transfert photo interrompu');let rows=load(),r=rows[p.id],result;const owner=()=>Auth.actor();if(action==='serviceConfig')return {production:true,epoch:'test-epoch'};if(action==='login'){if(!['controller-test','admin-test'].includes(p.code))throw Error('Code incorrect');return {token:'isolated-test',role:p.code==='admin-test'?'admin':'controller',edition:'2027',expires:Date.now()+3600000}}if(action==='identities')return {people:[{id:'camille',name:'Camille Test'}]};if(action==='identity'&&p.first)return {actorId:'manual:'+p.first+' '+p.last,first:p.first,last:p.last,name:p.first+' '+p.last,role:'controller'};if(action==='identity')return {actorId:'camille',first:'Camille',last:'Test',name:'Camille Test'};if(action==='logout')return true;if(action==='signers')return [{id:'alex',first:'Alex',last:'Loueur',name:'Alex Loueur'}];if(action==='addSigner')return {id:p.first+p.last,first:p.first,last:p.last,name:p.first+' '+p.last};if(action==='availability'){if(Object.values(rows).some(x=>!x.deleted&&x.data.vehicle.plate===p.plate))throw Error('Ce véhicule possède déjà un contrôle');return {available:true}}if(action==='returnCandidates')return Object.values(rows).filter(x=>x.kind==='pickup'&&x.state==='final'&&!Object.values(rows).some(y=>!y.deleted&&y.initialId===x.id)).map(x=>({id:x.id,vehicle:x.data.vehicle}));if(action==='returnInitial'){if(!r||r.state!=='final')throw Error('État initial indisponible');return clone(r)}if(action==='reconcile')return p.ids.map(id=>({id,revision:rows[id]?.revision||null,deleted:!!rows[id]?.deleted,archived:false,revoked:false}));if(action==='videoFiles'||action==='videoList'||action==='history'||action==='amendments')return [];if(action==='adminConsole'&&p.task==='access')return {paused:false,controllers:[],admins:[],sessions:[]};if(action==='adminConsole'&&p.task==='fleet')return {revision:0,vehicles:[],records:[]};if(action==='adminList')return Object.values(rows).filter(x=>!x.deleted).map(x=>({...clone(x),businessStatus:x.state==='final'?'Réceptionné':'En cours'}));if(action==='create'){if(!r){if(Object.values(rows).some(x=>!x.deleted&&x.kind===p.kind&&x.data.vehicle.plate===p.data.vehicle.plate))throw Error('Ce véhicule possède déjà un contrôle');r={id:p.id,kind:p.kind,data:clone(p.data),initialId:p.initialId||null,edition:'2027',owner:owner(),modeEpoch:'test-epoch',lease:'lease-'+p.id,state:'draft',revision:1,signatures:{},plateStrict:true,updatedAt:new Date().toISOString()};rows[p.id]=r;}}else if(action==='photo'){const key='test-photo:'+p.id;localStorage.setItem(key,p.data);return {fileId:p.id}}else if(action==='deletePhoto')return true;else if(action==='file'){if(p.photo)return {mime:'image/jpeg',base64:(localStorage.getItem('test-photo:'+p.photo)||'data:image/jpeg;base64,').split(',')[1]};return {mime:'application/pdf',base64:btoa('%PDF-1.4 isolated test'),name:'Test.pdf'}}else if(action==='read'){}else if(action==='activity')return true;else if(action==='deleteDraft'){if(r)r.deleted=true;save(rows);return {deleted:true}}else if(action==='save'){if(r.state!=='draft')throw Error('Contrôle verrouillé');if(p.revision!==r.revision)return {conflict:true,record:clone(r)};r.data=clone(p.data);r.revision++;}else if(action==='reopenSignatures'){r.signatures={};r.state='draft';r.revision++;}else if(action==='sign'){if(!r.signatures[p.party]){for(const id of Model.photos(r.data))if(!localStorage.getItem('test-photo:'+id)&&!id.startsWith('initial-'))throw Error('Photo non synchronisée');r.signatures[p.party]={...p,name:p.first+' '+p.last,at:new Date().toISOString()};r.state='locked';r.revision++;}}else if(action==='finalize'){if(!r.signatures.loueur||!r.signatures.locataire)throw Error('Signatures requises');r.state='final';r.revision++;}else if(action==='pdf'){if(r.state!=='final')throw Error('Clôture nécessaire');r.pdf=r.pdf||{id:'pdf-'+r.id,sha256:'confirmed',name:'Test.pdf'};result=r.pdf;}else throw Error('RPC inattendu : '+action);save(rows);if(window.__loseReply===action){window.__loseReply=null;throw Error('Réponse perdue')}return clone(result||r)}return {call:rpc,rawCall:rpc}})();const Auth=`+auth;
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAGQAAABkCAIAAAD/gAIDAAAAtElEQVR4nO3QQQkAIADAQKMbzWZawY8M4WABxo25ti4b+cFHwYIFKw8WLFh5sGDByoMFC1YeLFiw8mDBgpUHCxasPFiwYOXBggUrDxYsWHmwYMHKgwULVh4sWLDyYMGClQcLFqw8WLBg5cGCBSsPFixYebBgwcqDBQtWHixYsPJgwYKVBwsWrDxYsGDlwYIFKw8WLFh5sGDByoMFC1YeLFiw8mDBgpUHCxasPFiwYOXBgvWmA9UgwgrTHehcAAAAAElFTkSuQmCC','base64');
test.beforeEach(async({page,baseURL})=>{
  const site=new URL(baseURL);
  await page.route('**/*',r=>{
    const url=new URL(r.request().url());
    if(url.origin!==site.origin)return r.abort();
    if(url.pathname===new URL('./js/transport.js',site).pathname)return r.fulfill({contentType:'text/javascript',body:transport});
    return r.continue();
  });
  await page.addInitScript(()=>{window.__calls=[];navigator.mediaDevices.getUserMedia=async()=>{throw Error('Caméra isolée')};});await page.goto('./');await expect(page.locator('#login')).toBeVisible();});
async function login(page,admin=false){await page.locator('[name=code]').fill(admin?'admin-test':'controller-test');await page.getByRole('button',{name:'Valider le code',exact:true}).click();await page.locator('[name=personId]').selectOption('camille');await page.locator('#identity button').click();await expect(page.getByRole('heading',{name:admin?'Parc véhicules':'Dossiers sur cet appareil'})).toBeVisible();}
async function create(page,plate='ZZ123TT',kind='pickup'){if(await page.locator('[data-tab=controls]').count())await page.locator('[data-tab=controls]').click();await page.locator('[data-tab="'+kind+'"],[data-action="new:'+kind+'"]').click();if(kind==='return')await page.locator('#return-vehicle').selectOption('missing');for(const [name,value] of Object.entries({plate,brand:'Test',model:'Fictif',color:'Blanc'}))await page.locator('#create [name='+name+']').fill(value);await page.getByRole('button',{name:'Créer la fiche',exact:true}).click();await page.locator('dialog [data-confirm]').click();await expect(page.getByRole('heading',{name:'Compteur et carburant'})).toBeVisible();}
async function photo(page,key){await page.locator('[data-action="capture:'+key+'"]').click();await page.locator('dialog input[type=file]').setInputFiles({name:'camera.png',mimeType:'image/png',buffer:png});await expect(page.locator('[data-photo-slot="'+key+'"] img')).toBeVisible();}
async function meter(page){await page.locator('[data-field=mileage]').fill('12538');await page.locator('[data-field=fuel]').selectOption('Plein');await photo(page,'meterPhoto');await photo(page,'fuelPhoto');await page.locator('#panel [data-action="step:3"]').click();}
async function damage(page){await page.locator('#map').click({position:{x:90,y:60}});await page.locator('#add-photo').click();await page.locator('dialog input[type=file]').setInputFiles({name:'damage.png',mimeType:'image/png',buffer:png});await expect(page.locator('#damage-photos img')).toBeVisible();await page.locator('#damage-form [type=submit]').click();await expect(page.locator('#damage-form')).toHaveCount(0);}
async function views(page,withDamage=false){if(withDamage)await damage(page);for(let i=0;i<5;i++)await page.locator('[data-action=nextView]').click();await expect(page.getByRole('heading',{name:'Récapitulatif',exact:true})).toBeVisible();}
async function sign(page,party){const pad=page.locator('.recap-signatures section.entry').filter({has:page.getByRole('heading',{name:party==='loueur'?'Représentant du loueur':'Contrôleur',exact:true})});if(party==='loueur')await pad.locator('select').selectOption('alex');const canvas=pad.locator('canvas');await canvas.scrollIntoViewIfNeeded();const b=await canvas.boundingBox();await page.mouse.move(b.x+20,b.y+30);await page.mouse.down();await page.mouse.move(b.x+90,b.y+65,{steps:8});await page.mouse.up();await pad.locator('[data-save]').click();await expect(page.locator('.saved-signature')).toHaveCount(party==='loueur'?1:2);}
async function finalize(page){await page.locator('[data-action=finalize]').click();await page.locator('dialog [data-confirm]').click();await expect(page.getByRole('heading',{name:'Dossiers sur cet appareil'})).toBeVisible();}
async function drafts(page){return page.evaluate(()=>Storage.all('drafts'));}
async function sync(page){await page.evaluate(async()=>{for(const d of await Storage.all('drafts'))await Storage.update('drafts',d.id,f=>({...f,retryAt:0}));await Sync.run();});}

test('connexion refusée, identité et déconnexion',async({page})=>{await page.locator('[name=code]').fill('incorrect');await page.getByRole('button',{name:'Valider le code',exact:true}).click();await expect(page.locator('dialog')).toContainText('Code incorrect');await page.locator('dialog button').click();await login(page);await page.locator('#account').click();await page.locator('dialog [data-confirm]').click();await expect(page.locator('#login')).toBeVisible();});
test('prise en charge complète, photos, dommage, deux signatures et PDF confirmé',async({page})=>{await login(page);await create(page);await meter(page);await views(page,true);await expect(page.locator('.summary-view .damage-link')).toHaveCount(1);await sign(page,'loueur');await sign(page,'locataire');await finalize(page);await sync(page);await expect(page.locator('#sync-status')).toContainText('Tout est synchronisé');const d=(await drafts(page))[0];expect(d.server.state).toBe('final');expect(d.server.pdf.id).toBeTruthy();await page.locator('[data-action^="open:"]').click();await page.locator('[data-action=pdf]').click();await expect(page.locator('dialog')).toContainText('Ton PDF est prêt');});
test('création locale immédiate malgré une réservation serveur suspendue',async({page})=>{await login(page);await page.evaluate(()=>window.__holdCreate=true);await create(page);await page.locator('[data-field=mileage]').fill('99');await page.locator('#brand').click();await expect.poll(async()=>(await drafts(page))[0]?.data.mileage).toBe(99);await page.locator('[data-action^="open:"]').click();await expect(page.locator('[data-field=mileage]')).toHaveValue('99');});
test('photos en erreur : clôture locale, deuxième véhicule, reprise et PDF différé',async({page})=>{await login(page);await page.evaluate(()=>window.__blockPhotos=true);await create(page);await meter(page);await views(page);await sign(page,'loueur');await sign(page,'locataire');await finalize(page);await expect(page.locator('#sync-status')).not.toContainText('Tout est synchronisé');expect((await drafts(page))[0].localState).toBe('final');await create(page,'ZZ124TT');await page.locator('#brand').click();await page.reload();await expect(page.locator('#sync-status')).toBeVisible();await page.evaluate(()=>window.__blockPhotos=false);await sync(page);expect((await drafts(page)).find(d=>d.data.vehicle.plate==='ZZ123TT').server.pdf.id).toBeTruthy();});
test('saisie et nouvelle fiche hors ligne, persistance après rechargement',async({page,context})=>{await login(page);await context.setOffline(true);await create(page);await page.locator('[data-field=mileage]').fill('456');await page.locator('#brand').click();await expect(page.locator('#sync-status')).toContainText('Synchronisation en attente');await context.setOffline(false);await page.reload();await page.locator('[data-action^="open:"]').click();await expect(page.locator('[data-field=mileage]')).toHaveValue('456');});
test('correction après signature oblige à signer de nouveau',async({page})=>{await login(page);await create(page);await meter(page);await views(page);await sign(page,'loueur');await page.locator('[data-action=reopenSignatures]').click();await page.locator('dialog [data-confirm]').click();await expect(page.locator('.saved-signature')).toHaveCount(0);await page.locator('[data-field=remarks]').fill('Correction');await expect(page.locator('[data-action=finalize]')).toHaveCount(0);await sign(page,'loueur');await sign(page,'locataire');await finalize(page);await sync(page);expect((await drafts(page))[0].server.data.remarks).toBe('Correction');});
test('retour sans prise en charge : parcours complet identique',async({page})=>{await login(page);await create(page,'ZZ125TT','return');await meter(page);await views(page);await sign(page,'loueur');await sign(page,'locataire');await finalize(page);await sync(page);const d=(await drafts(page))[0];expect(d.kind).toBe('return');expect(d.withoutInitial).toBe(true);expect(d.server.pdf.id).toBeTruthy();});
test('retour lié : coordonnées initiales et aucune ancienne photo téléchargée',async({page})=>{await login(page);await page.evaluate(async()=>{const data=Model.newData('pickup',{plate:'ZZ126TT',brand:'Test',model:'Initial',color:'Blanc',type:'Voiture'});data.damages.old={id:'old',number:1,view:'avant',x:.25,y:.4,type:'Rayure',comment:'Initial',photos:['initial-photo']};const r={id:'source',edition:'2027',kind:'pickup',state:'final',data};localStorage.setItem('test-records',JSON.stringify({source:r}));await Storage.put('meta',{id:'returns:'+Auth.actor(),edition:'2027',rows:[{id:r.id,vehicle:data.vehicle}]});await Storage.put('meta',{id:'initial:2027:source',record:r});});await page.locator('[data-tab=return]').click();await page.locator('#return-vehicle').selectOption('source');await page.locator('[data-action="return:source"]').click();await meter(page);await expect(page.locator('.marker.initial')).toHaveCount(1);const d=(await drafts(page))[0];expect(d.data.damages.old.x).toBe(.25);expect(d.data.damages.old.y).toBe(.4);expect(await page.evaluate(()=>window.__calls.filter(c=>c.action==='file'))).toEqual([]);await views(page);await sign(page,'loueur');await sign(page,'locataire');await finalize(page);await sync(page);expect((await drafts(page))[0].server.state).toBe('final');});
test('droits contrôleur et référent, affichage mobile sans débordement',async({page})=>{await login(page,true);await page.locator('[data-tab=list]').click();await expect(page.getByRole('heading',{name:'Dossiers véhicules'})).toBeVisible();const sizes=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth}));expect(sizes.scroll).toBeLessThanOrEqual(sizes.width+2);});
test('annulation et doublon local ne créent pas de deuxième fiche',async({page})=>{await login(page);await page.locator('[data-tab=pickup]').click();await page.getByRole('button',{name:'Annuler',exact:true}).click();expect(await drafts(page)).toHaveLength(0);await create(page);await page.locator('#brand').click();await page.locator('[data-tab=pickup]').click();for(const [name,value] of Object.entries({plate:'ZZ123TT',brand:'Test',model:'Fictif',color:'Blanc'}))await page.locator('#create [name='+name+']').fill(value);await page.getByRole('button',{name:'Créer la fiche',exact:true}).click();await expect(page.locator('dialog')).toContainText('déjà');expect(await drafts(page)).toHaveLength(1);});
test('échec IndexedDB à la signature conserve le tracé pour réessayer',async({page})=>{await login(page);await create(page);await meter(page);await views(page);await page.evaluate(()=>{const original=Storage.update;Storage.update=async(...args)=>{if(args[0]==='drafts'){const update=args[2];args[2]=d=>{const value=update(d);if(value?.localSignatures?.loueur&&window.__failLocal){window.__failLocal=false;throw Error('QuotaExceededError : stockage plein');}return value;};}return original(...args);};window.__failLocal=true;});const pad=page.locator('.recap-signatures section.entry').first();await pad.locator('select').selectOption('alex');const canvas=pad.locator('canvas');await canvas.scrollIntoViewIfNeeded();const b=await canvas.boundingBox();await page.mouse.move(b.x+20,b.y+30);await page.mouse.down();await page.mouse.move(b.x+90,b.y+60,{steps:6});await page.mouse.up();const before=await canvas.evaluate(c=>c.toDataURL());await pad.locator('[data-save]').click();await expect(pad.locator('[role=status]')).toContainText('stockage plein');expect(await canvas.evaluate(c=>c.toDataURL())).toBe(before);await pad.locator('[data-save]').click();await expect(page.locator('.saved-signature')).toHaveCount(1);});

const videoFixture=Buffer.concat([Buffer.from('AAAAIGZ0eXBpc29tAAACAGlzb21pc28yYXZjMW1wNDEAAAPWbW9vdgAAAGxtdmhkAAAAAAAAAAAAAAAAAAAD6AAAAggAAQAAAQAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAAwB0cmFrAAAAXHRraGQAAAADAAAAAAAAAAAAAAABAAAAAAAAAggAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAEAAAABAAAAAAAAkZWR0cwAAABxlbHN0AAAAAAAAAAEAAAIIAAAEAAABAAAAAAJ4bWRpYQAAACBtZGhkAAAAAAAAAAAAAAAAAAAyAAAAGgBVxAAAAAAALWhkbHIAAAAAAAAAAHZpZGUAAAAAAAAAAAAAAABWaWRlb0hhbmRsZXIAAAACI21pbmYAAAAUdm1oZAAAAAEAAAAAAAAAAAAAACRkaW5mAAAAHGRyZWYAAAAAAAAAAQAAAAx1cmwgAAAAAQAAAeNzdGJsAAAAv3N0c2QAAAAAAAAAAQAAAK9hdmMxAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAEAAQABIAAAASAAAAAAAAAABFUxhdmM2MC4zMS4xMDIgbGlieDI2NAAAAAAAAAAAAAAAGP//AAAANWF2Y0MBZAAK/+EAGGdkAAqs2UQmwEQAAAMABAAAAwDIPEiWWAEABmjr48siwP34+AAAAAAQcGFzcAAAAAEAAAABAAAAFGJ0cnQAAAAAAAA2BgAANgYAAAAYc3R0cwAAAAAAAAABAAAADQAAAgAAAAAUc3RzcwAAAAAAAAABAAAAAQAAAHhjdHRzAAAAAAAAAA0AAAABAAAEAAAAAAEAAAoAAAAAAQAABAAAAAABAAAAAAAAAAEAAAIAAAAAAQAACgAAAAABAAAEAAAAAAEAAAAAAAAAAQAAAgAAAAABAAAKAAAAAAEAAAQAAAAAAQAAAAAAAAABAAACAAAAABxzdHNjAAAAAAAAAAEAAAABAAAADQAAAAEAAABIc3RzegAAAAAAAAAAAAAADQAAAt0AAAAOAAAADAAAAAwAAAAMAAAAFAAAAA4AAAAMAAAADAAAABQAAAAOAAAADAAAAAwAAAAUc3RjbwAAAAAAAAABAAAEBgAAAGJ1ZHRhAAAAWm1ldGEAAAAAAAAAIWhkbHIAAAAAAAAAAG1kaXJhcHBsAAAAAAAAAAAAAAAALWlsc3QAAAAlqXRvbwAAAB1kYXRhAAAAAQAAAABMYXZmNjAuMTYuMTAwAAAACGZyZWUAAAOLbWRhdAAAAq4GBf//qtxF6b3m2Ui3lizYINkj7u94MjY0IC0gY29yZSAxNjQgcjMxMDggMzFlMTlmOSAtIEguMjY0L01QRUctNCBBVkMgY29kZWMgLSBDb3B5bGVmdCAyMDAzLTIwMjMgLSBodHRwOi8vd3d3LnZpZGVvbGFuLm9yZy94MjY0Lmh0bWwgLSBvcHRpb25zOiBjYWJhYz0xIHJlZj0zIGRlYmxvY2s9MTowOjAgYW5hbHlzZT0weDM6MHgxMTMgbWU9aGV4IHN1Ym1lPTcgcHN5PTEgcHN5X3JkPTEuMDA6MC4wMCBtaXhlZF9yZWY9MSBtZV9yYW5nZT0xNiBjaHJvbWFfbWU9MSB0cmVsbGlzPTEgOHg4ZGN0PTEgY3FtPTAgZGVhZHpvbmU9MjEsMTEgZmFzdF9wc2tpcD0xIGNocm9tYV9xcF9vZmZzZXQ9LTIgdGhyZWFkcz0yIGxvb2thaGVhZF90aHJlYWRzPTEgc2xpY2VkX3RocmVhZHM9MCBucj0wIGRlY2ltYXRlPTEgaW50ZXJsYWNlZD0wIGJsdXJheV9jb21wYXQ9MCBjb25zdHJhaW5lZF9pbnRyYT0wIGJmcmFtZXM9MyBiX3B5cmFtaWQ9MiBiX2FkYXB0PTEgYl9iaWFzPTAgZGlyZWN0PTEgd2VpZ2h0Yj0xIG9wZW5fZ29wPTAgd2VpZ2h0cD0yIGtleWludD0yNTAga2V5aW50X21pbj0yNSBzY2VuZWN1dD00MCBpbnRyYV9yZWZyZXNoPTAgcmNfbG9va2FoZWFkPTQwIHJjPWNyZiBtYnRyZWU9MSBjcmY9MjMuMCBxY29tcD0wLjYwIHFwbWluPTAgcXBtYXg9NjkgcXBzdGVwPTQgaXBfcmF0aW89MS40MCBhcT0xOjEuMDAAgAAAACdliIQAO//+46v4FNhQVHRMxSj+hbRjT88Uj02FDS051ASzqK9Ad4EAAAAKQZokbEN//qePiAAAAAhBnkJ4hf8JuQAAAAgBnmF0Qr8MOAAAAAgBnmNqQr8MOQAAABBBmmhJqEFomUwIZ//+ni3xAAAACkGehkURLC//CbkAAAAIAZ6ldEK/DDkAAAAIAZ6nakK/DDgAAAAQQZqsSahBbJlMCFf//jiNwAAAAApBnspFFSwv/wm5AAAACAGe6XRCvww4AAAACAGe62pCvww4','base64'),Buffer.alloc(1048576)]);
test('vidéo : refus caméra, conservation locale, transfert repris et confirmation obligatoire',async({page})=>{
 await login(page);
 await page.evaluate(()=>{const original=Transport.call;window.__videoFail=true;window.__videoOffsets=[];let upload=null;Transport.call=async(action,p={})=>{
 if(action==='videoList')return upload?.ready&&p.kind==='return'?[]:[{id:'closed-pickup',edition:'2027',vehicle:{plate:'ZZ129TT',brand:'Test',model:'Clôturé'}}];
 if(action==='videoStart'){if(window.__videoFail)throw Error('Réseau vidéo interrompu');upload=upload||{size:p.size,offset:0,ready:false};return structuredClone(upload);}
 if(action==='videoChunk'){window.__videoOffsets.push(p.offset);if(p.offset!==upload.offset)throw Error('Offset incorrect');upload.offset+=atob(p.data).length;upload.ready=upload.offset===upload.size;return structuredClone(upload);}
 if(action==='videoStatus')return structuredClone(upload);
 return original(action,p);
 };});
 await page.locator('[data-tab=video]').click();await page.locator('#video-return').click();await page.locator('#video-vehicle').selectOption('closed-pickup');await page.locator('#video-next').click();
 const cameraAvailable=await page.evaluate(()=>!!(navigator.mediaDevices?.getUserMedia&&window.MediaRecorder));await page.locator('#video-start').click();await expect(page.locator('dialog')).toContainText(cameraAvailable?'Caméra isolée':'Caméra du téléphone ou vidéo existante');await page.locator('dialog button').click();
 await page.locator('#video-file').setInputFiles({name:'tour.mp4',mimeType:'video/mp4',buffer:videoFixture});await expect(page.locator('#video-save')).toBeEnabled();
 expect(await page.evaluate(async()=>(await Storage.uploads()).find(x=>x.uploadId).count)).toBe(2);
 await page.locator('#video-back').click();await page.locator('#video-vehicle').selectOption('closed-pickup');await page.locator('#video-next').click();await expect(page.locator('#video-save')).toBeEnabled();
 await page.locator('#video-save').click();await expect(page.locator('dialog')).toContainText('sur cet appareil');await page.locator('dialog button').click();
 await expect.poll(()=>page.evaluate(async()=>(await Storage.uploads()).find(x=>x.uploadId)?.error)).toContain('Réseau vidéo');
 await expect(page.locator('#sync-status')).not.toContainText('Tout est synchronisé');expect(await page.evaluate(async()=>(await Storage.all('videos')).filter(x=>x.blob).length)).toBe(2);
 await page.evaluate(async()=>{window.__videoFail=false;for(const d of await Storage.uploads())if(d.uploadId)await Storage.update('videos',d.id,f=>({...f,retryAt:0}));await Sync.run();});
 await expect.poll(()=>page.evaluate(async()=>(await Storage.all('videos')).length)).toBe(0);expect(await page.evaluate(()=>window.__videoOffsets)).toEqual([0,1048576]);
 await page.locator('[data-tab=video]').click();await page.locator('#video-return').click();await expect(page.locator('#video-vehicle option')).toHaveCount(1);await page.locator('#video-back').click();
 await page.locator('[data-tab=video]').click();await page.locator('#video-pickup').click();await expect(page.locator('#video-vehicle option')).toHaveCount(2);
});

test('Consulter protège la saisie locale, Annuler retrouve le filtre et Reprendre retrouve l’étape',async({page})=>{
  await login(page,true);
  await create(page);
  await sync(page);
  const draft=(await drafts(page))[0];
  await page.evaluate(async id=>{
    await Storage.update('drafts',id,d=>{
      d.data.mileage=121212;
      d.data.remarks='Texte du contrôle local';
      d.dirty=true;d.generation++;
      d.retryAt=Date.now()+3600000;
      d.ui={step:2,view:'avant'};
      return d;
    });
  },draft.id);
  await page.locator('#brand').click();
  await page.locator('[data-tab=controls]').click();
  await page.locator('#work-search').fill('zz-123');
  await expect(page.locator('.va-task')).toHaveCount(1);
  await page.locator('[data-action^="inspect:"]').click();
  await expect(page.locator('#app')).toContainText('Lecture seule');
  await expect(page.locator('#app')).toContainText('modifications locales');
  await expect(page.locator('#app button[data-action^="fix:"]')).toHaveCount(0);
  await expect(page.locator('[data-field=remarks]')).toBeDisabled();
  const after=(await drafts(page))[0];
  expect(after.dirty).toBe(true);
  expect(after.data.mileage).toBe(121212);
  expect(after.data.remarks).toBe('Texte du contrôle local');
  expect(after.ui.step).toBe(2);
  await page.locator('[data-tab=controls]').first().click();
  await page.locator('[data-action="new:pickup"]').click();
  await page.getByRole('button',{name:'Annuler'}).click();
  await expect(page.locator('#work-search')).toHaveValue('zz-123');
  await page.locator('[data-action^="referentTakeover:"]').click();
  await expect(page.locator('[data-field=mileage]')).toHaveValue('121212');
  expect(await page.evaluate(()=>window.__calls.filter(r=>r.action==='takeover'))).toHaveLength(0);
});

test('Les erreurs locales se retirent dossier par dossier pendant la synchronisation',async({page})=>{
  await login(page);
  await page.evaluate(async()=>{
    for(const [id,plate,error] of [['fiche-01','ZZ123TT','Compteur déconnecté'],['fiche-02','ZZ124TT','Photo interrompue']]){
      const data=Model.newData('pickup',{plate,type:'Voiture',brand:'Test',model:'Fictif',color:'Blanc'});
      const server={id,data,edition:'2027',state:'draft',owner:Auth.actor(),signatures:{}};
      await Storage.put('drafts',{id,data,base:data,kind:'pickup',edition:'2027',dirty:true,server,error,retryAt:Date.now()+3600000});
    }
  });
  await page.locator('#brand').click();
  const row=plate=>page.locator('.entry.compact').filter({hasText:plate});
  const solve=id=>page.evaluate(id=>Storage.update('drafts',id,d=>({...d,error:null,dirty:false,retryAt:0})),id);
  await expect(row('ZZ123TT')).toContainText('Compteur déconnecté');
  await solve('fiche-01');
  await expect(row('ZZ123TT')).toContainText('Données confirmées');
  await expect(row('ZZ123TT')).not.toContainText('Compteur déconnecté');
  await expect(row('ZZ123TT').locator('[data-action^="syncOne:"]')).toBeHidden();
  await expect(row('ZZ124TT')).toContainText('Photo interrompue');
  await expect(page.locator('#sync-status')).toContainText('Photo interrompue');
  await solve('fiche-02');
  await expect(page.locator('#sync-status')).toContainText('Tout est synchronisé');
  await expect(row('ZZ124TT')).not.toContainText('Photo interrompue');
});

test('Ouvrir le récapitulatif ne valide aucune vue non vérifiée',async({page})=>{
  await login(page);await create(page);await meter(page);
  await page.locator('.steps [data-action="step:5"]').click();
  await expect(page.locator('#panel')).toContainText('Vues à vérifier');
  await expect(page.locator('.recap-signatures canvas')).toHaveCount(0);
  expect(Object.values((await drafts(page))[0].data.views).filter(Boolean)).toHaveLength(0);
  await page.locator('[data-action="fix:3:droite"]').click();
  await page.locator('[data-action=nextView]').click();
  await expect(page.locator('#summary-maps')).toBeVisible();
  expect((await drafts(page))[0].data.views).toEqual({avant:false,droite:true,arriere:false,gauche:false,interieur:false});
  await expect(page.locator('.recap-signatures canvas')).toHaveCount(0);
});

test('Une erreur de doublon ne survit pas à la correction de la plaque',async({page})=>{
  await login(page);
  await page.locator('[data-tab=pickup]').click();
  await page.evaluate(()=>localStorage.setItem('test-records',JSON.stringify({d:{data:{vehicle:{plate:'ZZ123TT'}}}})));
  const plate=page.locator('input[name=plate]'),notice=page.locator('#plate-check');
  await plate.fill('ZZ123TT');await expect(notice).toContainText('existe déjà');
  await plate.fill('ZZ123');await expect(notice).not.toContainText('existe déjà');
  await plate.fill('ZZ124TT');await expect(notice).toContainText('Aucun dossier existant');
});

const identify=async(page,first='Ana-Maëlle',last='Le Test')=>{
  await page.locator('#volunteer-login [name=last]').fill(last);
  await page.locator('#volunteer-login [name=first]').fill(first);
};
const sendIdentity=async(page,code)=>{
  if(code)await page.locator('#controller-code').fill(code);
  await page.locator('.controller-submit').click();
};
test('QR permanent réservé à la navigation admin, agrandissement et retour aux dossiers filtrés',async({page,baseURL})=>{
  await login(page,true);
  await page.locator('[data-tab=list]').click();
  await page.locator('#search').fill('zz-124');
  await page.locator('[data-tab=access]').click();await page.locator('[data-page=qr]').click();
  await expect(page.locator('[data-tab=access]')).toHaveAttribute('aria-current','page');
  await expect(page.locator('.qr-page h1')).toHaveText('Accès bénévole');
  const target=await page.locator('.qr-page a[target=_blank]').evaluate(a=>a.href);
  expect(target).toBe(new URL('./benevole.html',baseURL).href);
  await expect.poll(()=>page.locator('.present-qr img').evaluate(img=>img.naturalWidth)).toBeGreaterThan(0);
  await page.locator('.present-qr').click();
  await expect(page.locator('.qr-dialog img')).toBeVisible();
  await page.locator('.qr-dialog button').click();
  await page.locator('[data-tab=list]').click();
  await expect(page.locator('#search')).toHaveValue('zz-124');
  await page.locator('[data-page=archives]').click();
  await expect(page.locator('.dossier-title h1')).toHaveText('Archives');
  await page.locator('[data-tab=controls]').click();
  await expect(page.locator('#sync-status')).toBeVisible();
  await expect(page.locator('#reception-tabs button')).toHaveCount(4);
});
test('Entrée bénévole sur un appareil admin, contrôle du code et séparation des droits',async({page})=>{
  await login(page,true);
  const admin=await page.evaluate(()=>localStorage.getItem('bg-session'));
  await page.goto('./benevole.html?runnerAdmin=1&embedded=1');
  await expect(page.locator('#volunteer-login')).toBeVisible();
  await expect(page.locator('#reception-tabs')).toBeHidden();
  await expect(page.locator('#controller-code')).toHaveAttribute('type','password');
  await identify(page,'   ','Test');
  await sendIdentity(page,'controller-test');
  await expect(page.locator('.controller-error')).toContainText('prénom');
  expect(await page.evaluate(()=>window.__calls.length)).toBe(0);
  await identify(page);
  await sendIdentity(page,'admin-test');
  await expect(page.locator('.controller-error')).toContainText('code contrôleur');
  await expect(page.locator('#controller-code')).toHaveValue('');
  await expect(page.locator('[data-tab=qr]')).toHaveCount(0);
  await sendIdentity(page,'incorrect');
  await expect(page.locator('.controller-error')).toContainText('Code incorrect');
  await sendIdentity(page,'controller-test');
  await expect(page.locator('#account')).toHaveText('Ana-Maëlle Le Test');
  await expect(page.locator('#reception-tabs button')).toHaveCount(4);
  await expect(page.locator('[data-tab=qr],[data-page=qr],[data-tab=access],[data-tab=controls],[data-tab=list],[data-tab=archives],#service-switch')).toHaveCount(0);
  expect(await page.evaluate(()=>window.__calls.filter(x=>['list','adminList','identities'].includes(x.action)))).toHaveLength(0);
  expect(await page.evaluate(()=>localStorage.getItem('bg-session'))).toBe(admin);
  expect(await page.evaluate(()=>localStorage.getItem('bg-controller-session-v1'))).not.toContain('controller-test');
  await page.locator('#account').click();await page.locator('dialog [data-confirm]').click();
  await expect(page.locator('#controller-code')).toBeVisible();
  expect(await page.evaluate(()=>localStorage.getItem('bg-session'))).toBe(admin);
});
test('Identité à chaque ouverture et nouveau code en cas de changement ou d’expiration',async({page})=>{
  await page.goto('./benevole.html');await identify(page);await sendIdentity(page,'controller-test');
  await expect(page.locator('[data-tab=home]')).toBeVisible();
  await page.reload();await expect(page.locator('#volunteer-login [name=last]')).toHaveValue('');
  await expect(page.locator('#controller-code')).toBeHidden();
  await identify(page,'ana-maëlle','LE  TEST');await sendIdentity(page);
  await expect(page.locator('#account')).toHaveText('Ana-Maëlle Le Test');
  expect(await page.evaluate(()=>window.__calls.filter(x=>['login','identity'].includes(x.action)))).toHaveLength(0);
  await page.reload();await identify(page,'Éloïse','Deux');await sendIdentity(page);
  await expect(page.locator('#controller-code')).toBeVisible();
  await expect(page.locator('#reception-tabs')).toBeHidden();
  await sendIdentity(page,'controller-test');await expect(page.locator('#account')).toHaveText('Éloïse Deux');
  await page.evaluate(()=>{
    const key='bg-controller-session-v1',stored=JSON.parse(localStorage.getItem(key));
    stored.expires=Date.now()-1;localStorage.setItem(key,JSON.stringify(stored));
  });
  await page.reload();await expect(page.locator('#controller-code')).toBeVisible();
  await expect(page.locator('#reception-tabs')).toBeHidden();
});
test('La barre de navigation protège une nouvelle fiche avant de passer à la restitution',async({page})=>{
  await page.goto('./benevole.html');await identify(page);await sendIdentity(page,'controller-test');
  await page.locator('[data-tab=pickup]').click();
  await page.locator('input[name=plate]').fill('ZZ123TT');
  await page.locator('[data-tab=return]').click();await page.locator('dialog [data-cancel]').click();
  await expect(page.locator('input[name=plate]')).toHaveValue('ZZ123TT');
  await page.locator('[data-tab=return]').click();await page.locator('dialog [data-confirm]').click();
  await expect(page.locator('#return-vehicle')).toBeVisible();
  await page.locator('[data-tab=home]').click();
  const box=await page.locator('#reception-tabs').evaluate(nav=>({
    position:getComputedStyle(nav).position,bottom:nav.getBoundingClientRect().bottom,
    height:innerHeight,overflow:document.documentElement.scrollWidth-innerWidth
  }));
  expect(box.position).toBe('fixed');expect(Math.abs(box.bottom-box.height)).toBeLessThan(2);expect(box.overflow).toBeLessThanOrEqual(1);
  expect(await drafts(page)).toHaveLength(0);
});

test('Hors connexion, l’admin retrouve sa saisie dans Contrôles et le document signé dans Dossiers',async({page,context})=>{
  await login(page,true);
  await create(page);
  await sync(page);
  await page.evaluate(async()=>{
    const [existing]=await Storage.all('drafts');
    const doc=structuredClone(existing);
    doc.id=doc.server.id='exemple-cloture';
    doc.data.vehicle.plate=doc.server.data.vehicle.plate='MM456AA';
    doc.server.state='final';doc.server.pdf={id:'fictif',sha256:'fictif'};
    doc.localState='final';doc.dirty=false;
    await Storage.put('drafts',doc);
  });
  await context.setOffline(true);
  await page.locator('[data-tab=controls]').click();
  await expect(page.locator('#work-status')).toContainText('Seules les saisies');
  await expect(page.locator('.va-task')).toHaveCount(1);
  await expect(page.locator('.va-task')).toContainText('ZZ123TT');
  await page.locator('.va-task [data-action^="open:"]').click();
  await expect(page.locator('h1')).toHaveText('ZZ123TT');
  await page.locator('[data-tab=list]').click();
  await expect(page.locator('.va-document')).toHaveCount(1);
  await expect(page.locator('.va-document')).toContainText('MM456AA');
  await expect(page.locator('[data-action^="removeRecord:"],[data-action^="shareRecord:"]')).toHaveCount(0);
  await page.locator('[data-action^="inspect:"]').click();
  await expect(page.locator('#app')).toContainText('dernière version reçue');
  await page.locator('[data-tab=access]').click();
  await page.locator('[data-page=qr]').click();
  await expect(page.locator('.qr-page')).toBeVisible();
  await context.setOffline(false);
});
