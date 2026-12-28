
const { test, expect } = require('@playwright/test');

const SITE = process.env.BASE_URL || 'https://runner-fb.github.io/beauregard-vehicules/';

test('@smoke page publique charge sans erreur HTTP', async ({ page }) => {
  const response = await page.goto(SITE, {
    waitUntil: 'domcontentloaded'
  });

  console.log('URL testée :', page.url());
  console.log('Statut HTTP :', response?.status());

  expect(response, 'Aucune réponse HTTP').toBeTruthy();
  expect(response.status()).toBeLessThan(400);
  await expect(page.locator('body')).toBeVisible();
});

test('@smoke interface non vide et titre présent', async ({ page }) => {
  await page.goto(SITE);
  await expect(page.locator('body')).not.toBeEmpty();
  expect((await page.title()).trim().length).toBeGreaterThan(0);
});

test('@smoke absence de débordement horizontal majeur', async ({ page }) => {
  await page.goto(SITE);
  await page.waitForLoadState('load');

  const sizes = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    viewport: document.documentElement.clientWidth
  }));

  expect(sizes.scroll).toBeLessThanOrEqual(sizes.viewport + 2);
});

test('@smoke absence de ressources locales HTTP en échec', async ({ page }) => {
  const failures = [];

  page.on('response', response => {
    if (
      response.url().startsWith(new URL(SITE).origin) &&
      response.status() >= 400
    ) {
      failures.push(response.status() + ' ' + response.url());
    }
  });

  await page.goto(SITE, { waitUntil: 'networkidle' });
  expect(failures).toEqual([]);
});

test('@smoke aucun crash JavaScript non intercepté au chargement', async ({ page }) => {
  const errors = [];

  page.on('pageerror', error => errors.push(error.message));

  await page.goto(SITE, { waitUntil: 'networkidle' });
  expect(errors).toEqual([]);
});

// La création du cache continue après le premier affichage. Éviter de fermer
// le contexte en pleine installation et contrôler la fin de cette installation.
test.afterEach(async({page})=>{
  if(page.isClosed()||!page.url().startsWith(SITE))return;
  await page.evaluate(async()=>{
    if(!('serviceWorker' in navigator))return;
    await navigator.serviceWorker.ready;
  });
});

if(process.env.LOCAL_TEST_SERVER){
  test('@smoke page bénévole hors ligne avec le QR et son formulaire local',async({page})=>{
    // WebKit intercepte les routes de test avant le service worker. Couper la
    // desserte des fichiers à la source pour vérifier le vrai fonctionnement du cache.
    const http=require('node:http'),path=require('node:path'),fs=require('node:fs');
    const root=path.resolve('frontend');
    const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png'};
    let connected=true;
    const server=http.createServer((req,res)=>{
      if(!connected)return res.writeHead(503).end('Hors ligne');
      const name=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
      const file=path.resolve(root,name);
      if(!file.startsWith(root+path.sep)||!fs.statSync(file,{throwIfNoEntry:false})?.isFile())return res.writeHead(404).end();
      res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});
      res.end(fs.readFileSync(file));
    });
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    try{
      const url='http://127.0.0.1:'+server.address().port+'/';
      await page.goto(url);
      const entries=await page.evaluate(async()=>{
        await navigator.serviceWorker.ready;
        const cacheName=(await caches.keys()).find(k=>k.startsWith('bg-vehicles-'));
        const cache=await caches.open(cacheName);
        return (await cache.keys()).map(req=>new URL(req.url).pathname.split('/').pop());
      });
      expect(entries).toEqual(expect.arrayContaining(['benevole.html','benevole.webmanifest','qr-benevole.svg','reception-ui.js']));
      await page.reload();await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
      connected=false;
      const response=await page.goto(url+'benevole.html');
      expect(response.status()).toBe(200);
      await expect(page.locator('#volunteer-login')).toBeVisible();
      await expect(page.locator('#controller-code')).toHaveAttribute('type','password');
      await expect(page.locator('#reception-tabs')).toBeHidden();
    }finally{server.close();server.closeAllConnections();}
  });
}
