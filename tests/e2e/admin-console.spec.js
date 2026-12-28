const {test,expect}=require('@playwright/test');
const {env}=require('../server-fixture.cjs');
const model=require('../../frontend/js/model.js');
test.use({serviceWorkers:'block'});
async function start(page,baseURL){
 const {c}=env();
 const endpoint=new URL('test-api',baseURL);
 c.ContentService={MimeType:{JSON:'json'},createTextOutput(text){return {text,setMimeType(){return this}}}};
 c.put_('Operations',{id:'settings:service',production:true,epoch:'fiction'});
 const connect=role=>{
   const access=c.login_({code:role+'-test'});
   const info=c.identity_(c.session_(access.token,false),{personId:'ref-test'});
   return {...access,...info};
 };
 const session=connect('admin'),other=connect('controller');
 const vehicle={type:'Voiture',plate:'AB123AB',brand:'Auto',model:'Fictive',color:'Bleu'};
 const x=c.create_(c.session_(other.token),{id:'dossier-fictif',kind:'pickup',edition:'2027',data:model.newData('pickup',vehicle)});
 x.lastActivityAt='2020-01-01T00:00:00Z';c.put_('Records',x);
 const adminCalls=[],errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',route=>{
   const request=route.request(),url=new URL(request.url());
   if(url.origin!==endpoint.origin)return route.abort();
   if(url.pathname.endsWith('/config.js'))return route.fulfill({contentType:'text/javascript',body:'window.VEHICLES_CONFIG='+JSON.stringify({apiUrl:endpoint.href,edition:'2027'})});
   if(url.pathname!==endpoint.pathname)return route.continue();
   if(request.method()==='POST'){
     const p=request.postDataJSON();
     if(p.action==='adminConsole')adminCalls.push({url:request.url(),task:p.task});
     return route.fulfill({contentType:'application/json',body:c.doPost({postData:{type:'text/plain',contents:request.postData()}}).text});
   }
   return route.fulfill({contentType:'application/json',body:c.doGet({parameter:Object.fromEntries(url.searchParams)}).text});
 });
 await page.addInitScript(s=>localStorage.setItem('bg-session',JSON.stringify(s)),session);
 await page.goto('./');
 await expect(page.locator('.va-blocked')).toContainText('1 véhicule bloqué');
 return {c,adminCalls,errors,session,other};
}
const width=async page=>expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
test('Administration, déblocage confirmé et parc préparé avant réception',async({page,baseURL})=>{
 const {c,errors}=await start(page,baseURL);
 const p=s=>page.locator(s);
 await expect(p('[data-tab=fleet]')).toHaveAttribute('aria-current','page');
 await expect(p('#reception-tabs button')).toHaveText(['Parc','Contrôles','Dossiers','Accès']);
 await width(page);
 await p('.va-blocked').click();await expect(p('.va-blocked')).toHaveAttribute('aria-pressed','true');
 await p('[data-action^="unlock:"]').click();await p('dialog [data-cancel]').click();
 expect(c.get_('Records','dossier-fictif').archived).toBeFalsy();
 await p('[data-action^="unlock:"]').click();await p('dialog [data-confirm]').click();
 await expect(p('#vehicle-count')).toHaveText('0 véhicule');
 expect(c.get_('Records','dossier-fictif').archived).toBe(true);
 await p('[data-tab=fleet]').click();await expect(p('.va-totals')).toBeVisible();await expect(p('.va-blocked')).toHaveCount(0);
 await expect(p('[data-action^="new:"],[data-action^="inspect:"],[data-page=qr]')).toHaveCount(0);
 await p('[data-action=editVehicle]').click();
 for(const [k,v] of Object.entries({plate:'ZZ-321-TT',brand:'Auto',model:'Fictive',color:'Bleu'}))await p('.va-modal [name='+k+']').fill(v);
 await p('.va-modal button[type=submit]').click();
 await expect(p('.va-vehicle h2')).toHaveText('ZZ321TT');
 await p('[data-action^="editVehicle:"]').click();await p('.va-modal [name=color]').fill('Vert');
 await p('.va-modal button[type=submit]').click();await expect(p('.va-vehicle')).toContainText('Vert');
 await width(page);
 await expect(p('[data-action^="new:"],[data-action^="plannedPickup:"]')).toHaveCount(0);
 await p('[data-state="Rendu"]').click();await expect(p('#vehicle-count')).toHaveText('0 véhicule sur 1');
 await p('[data-state="Prévu"]').click();await expect(p('.va-vehicle')).toHaveCount(1);
 await p('[data-tab=controls]').click();await p('[data-action="new:pickup"]').click();
 await p('#planned-vehicle').selectOption('ZZ321TT');
 await expect(p('#create input[name=plate]')).toHaveValue('ZZ321TT');
 await expect(p('#create input[name=color]')).toHaveValue('Vert');
 await p('[data-tab=controls]').click();await p('dialog [data-confirm]').click();
 await p('[data-action="new:return"]').click();await expect(p('#return-vehicle')).toBeVisible();
 expect(errors).toEqual([]);
});
test('Sessions et changement des deux codes avec confirmation admin hors URL',async({page,baseURL})=>{
 const {c,adminCalls,errors,other,session}=await start(page,baseURL);
 const p=s=>page.locator(s);
 await p('[data-tab=access]').click();await expect(p('.va-session')).toHaveCount(1);await width(page);
 await p('[data-action^="endSession:"]').click();await p('dialog [data-confirm]').click();
 await expect(p('.va-session')).toHaveCount(0);
 expect(()=>c.session_(other.token)).toThrow('SESSION_EXPIRED');
 for(const label of ['Suspendus','Ouverts']){
  await p('[data-action=pauseAccess]').click();await p('dialog [data-confirm]').click();
  await expect(p('.va-section .rec-status')).toHaveText(label);
 }
 for(const role of ['controller','admin']){
  await p('[data-action="editCode:'+role+'"]').click();
  await expect(p('.va-modal input[type=password]')).toHaveCount(3);
  const send=async current=>{
    await p('[name=currentCode]').fill(current);
    await p('[name=newCode]').fill('fiction-code-'+role);
    await p('[name=repeat]').fill('fiction-code-'+role);
    await p('.va-modal button[type=submit]').click();
    await p('dialog [data-confirm]').click();
  };
  await send('errone');await expect(p('.va-modal [role=alert]')).toContainText('incorrect');
  await send('admin-test');await expect(p('.va-modal')).toHaveCount(0);
  expect(c.login_({code:'fiction-code-'+role}).role).toBe(role);
  if(role==='controller')expect(c.session_(session.token).role).toBe('admin');
 }
 await expect(p('#login')).toBeVisible();
 expect(adminCalls.filter(x=>x.task==='code')).toHaveLength(4);
 expect(adminCalls.every(x=>x.url===new URL('test-api',baseURL).href)).toBeTruthy();
 expect(await page.evaluate(()=>JSON.stringify(localStorage))).not.toContain('fiction-code-');
 expect(errors).toEqual([]);
});

test('Ouverture directe depuis Runner en mode essai, sans requête vers le serveur réel',async({page,baseURL})=>{
 const origin=new URL(baseURL).origin,errors=[],out=[];
 page.on('pageerror',err=>errors.push(err.message));
 await page.route('**/*',route=>{
   const url=new URL(route.request().url());
   // Illustrations statiques de Runner hors du répertoire d'essai.
   if(url.href==='https://runner-fb.github.io/planning-pwa/assets/beauregard-2027.jpg'&&route.request().resourceType()==='image'&&route.request().method()==='GET')return route.abort();
   if(url.origin!==origin){out.push(url.origin);return route.abort()}
   if(url.pathname.endsWith('runner-test.html'))return route.fulfill({contentType:'text/html',body:`<!doctype html>
    <style>body{margin:0}iframe{border:0;width:100%;height:100vh}</style>
    <script>addEventListener('message',e=>{
      if(e.origin===location.origin&&e.data.type==='ready')
        e.source.postMessage({channel:'beauregard-54',type:'start',trial:true},e.origin);
    });</script><iframe src="./?runnerAdmin=1&embedded=1&version=54&trial=1"></iframe>`});
   return route.continue();
 });
 await page.goto('./runner-test.html');
 const frame=page.frameLocator('iframe'),p=s=>frame.locator(s);
 await expect(p('h1')).toHaveText('Parc véhicules');
 await expect(p('.va-blocked')).toContainText('1 véhicule bloqué');
 await expect(p('#service-switch')).toHaveCount(0);
 await p('[data-tab=access]').click();await expect(p('.va-note')).toContainText('Essai');
 await p('[data-action=pauseAccess]').click();await p('dialog [data-confirm]').click();
 await expect(p('.rec-status')).toHaveText('Suspendus');
 await p('[data-page=qr]').click();await expect(p('.present-qr')).toBeVisible();
 await expect(p('[data-tab=access]')).toHaveAttribute('aria-current','page');
 await p('.qr-back').click();await expect(p('[data-page=qr]')).toBeVisible();
 await p('[data-tab=controls]').click();await p('[data-action="new:pickup"]').click();
 await expect(p('#create')).toBeVisible();
 await p('[data-tab=fleet]').click();
 await expect(p('#vehicle-count')).toHaveText('2 véhicules');
 expect(errors).toEqual([]);expect(out).toEqual([]);
});

test('Parc par plaque, suivi des saisies et conservation des deux documents signés',async({page,baseURL})=>{
 const {c,errors}=await start(page,baseURL),p=s=>page.locator(s);
 // Dans cette simulation, les vidéos passent par le POST de Runner, sans pont HTML Google.
 await page.evaluate(()=>{
   const call=Transport.call;
   Transport.call=(action,p)=>action==='videoFiles'?RunnerLink.request(action,p):call(action,p);
 });
 const base=c.get_('Records','dossier-fictif');
 const pickup={...base,id:'depart-test',state:'final',data:{...base.data,vehicle:{...base.data.vehicle,plate:'XZ456TT'}},pdf:'fictif'};
 const back={...pickup,id:'retour-test',kind:'return',initialId:pickup.id};
 c.put_('Records',pickup);c.put_('Records',back);
 await p('[data-tab=fleet]').click();await expect(p('.va-vehicle')).toHaveCount(2);
 await p('[data-state=Rendu]').click();await expect(p('.va-vehicle')).toHaveCount(1);
 await expect(p('.va-vehicle')).toContainText('XZ456TT');
 await expect(p('[data-action^="inspect:"],[data-action^="new:"]')).toHaveCount(0);
 await p('[data-tab=controls]').click();
 await expect(p('.va-task')).toHaveCount(1);await expect(p('.va-task')).toContainText('AB123AB');
 await expect(p('[data-action^="unlock:"],[data-page=qr]')).toHaveCount(0);
 await p('[data-action^="referentTakeover:"]').click();await p('dialog [data-cancel]').click();
 await width(page);
 await p('[data-tab=list]').click();
 await expect(p('.va-document')).toHaveCount(2);
 await expect(p('[data-action^="new:"],[data-action^="return:"],[data-action^="unlock:"],[data-action^="referentTakeover:"],[data-action="removeRecord:depart-test"]')).toHaveCount(0);
 await p('#filter').selectOption('pickup');await expect(p('.va-document')).toHaveCount(1);
 await p('[data-action="inspect:depart-test"]').click();
 await expect(p('#app')).toContainText('Lecture seule');await expect(p('[data-action^="new:"]')).toHaveCount(0);
 await p('[data-action=list]').click();await expect(p('#filter')).toHaveValue('pickup');
 await p('#filter').selectOption('return');await expect(p('.va-document')).toContainText('Restitution');
 await p('[data-page=archives]').click();await expect(p('.va-document')).toHaveCount(0);
 await expect(p('[data-tab=list]')).toHaveAttribute('aria-current','page');
 await p('[data-tab=access]').click();await expect(p('[data-page=qr]')).toHaveCount(1);
 await expect(p('[data-action^="new:"],.va-document,.va-vehicle,.va-task')).toHaveCount(0);
 expect(errors).toEqual([]);
});
