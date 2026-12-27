const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');const root=path.resolve(__dirname,'../frontend');function walk(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(x=>x.isDirectory()?walk(path.join(dir,x.name)):[path.join(dir,x.name)]);}const files=walk(root).filter(f=>!f.endsWith('/sw.js')&&!f.endsWith('README.md')).map(f=>'./'+path.relative(root,f));files.push('./');const hash=crypto.createHash('sha256');for(const f of files.filter(x=>x!=='./'))hash.update(fs.readFileSync(path.join(root,f)));const version=hash.digest('hex').slice(0,16);const entry=fs.readFileSync(path.join(root,'index.html'),'utf8');
// Suivre la version de chaque ressource, y compris les mises à jour partielles.
const tagged=new Map();
for(const [,url] of entry.matchAll(/(?:src|href)="(\.\/[^"?#]+\?v=[^"#]+)"/g)) tagged.set(url.split('?')[0],url);
const precache=files.map(f=>tagged.get(f)||f);
for(const file of tagged.keys())if(!files.includes(file))throw Error('Fichier absent du cache '+file);
fs.writeFileSync(path.join(root,'sw.js'),`const CACHE='bg-vehicles-${version}';const FILES=${JSON.stringify(precache)};
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES))));
// Never force a new worker into an active inspection. Existing tabs retain their code.
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('bg-vehicles-')&&k!==CACHE).map(k=>caches.delete(k))))));
self.addEventListener('fetch',e=>{const url=new URL(e.request.url);if(e.request.method!=='GET'||url.origin!==self.location.origin||!url.pathname.startsWith(new URL(self.registration.scope).pathname))return;e.respondWith(caches.match(e.request).then(hit=>hit||fetch(e.request)));});
`);console.log('Offline cache manifest generated: '+files.length+' resources');
