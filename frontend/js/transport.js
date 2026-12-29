const RunnerLink=(()=>{
 const q=new URLSearchParams(location.search);
 const referent=q.get('runnerReferent')==='1';
 const embedded=!location.pathname.endsWith('/benevole.html')&&(referent||q.get('runnerAdmin')==='1')&&q.get('embedded')==='1'&&window.parent!==window;
 const trial=embedded&&q.get('trial')==='1';
 let changed=false;
 function post(type,props={}){if(embedded)window.parent.postMessage({...props,type,channel:'beauregard-54'},location.origin)}
 async function request(action,payload){
  if(trial){
   if(action==='serviceConfig')return {production:false,epoch:'runner-demo-54'};
   if(action==='logout')return true;
   throw Error('Cette action est désactivée pendant les essais.');
  }
  if(!navigator.onLine)throw Error('Connexion interrompue. Réessaie quand tu auras du réseau.');
  const ctl=new AbortController(),timeout=setTimeout(()=>ctl.abort(),['serviceConfig','enterFromRunner'].includes(action)?25000:(window.VEHICLES_CONFIG.requestTimeout||330000));
  try{
   const response=await fetch(window.VEHICLES_CONFIG.apiUrl,{method:'POST',keepalive:action==='logout',credentials:'omit',cache:'no-store',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify({...payload,action,token:Auth.token()}),signal:ctl.signal});
   if(!response.ok)throw Error('Serveur indisponible. Réessaie dans un instant.');
   const result=await response.json();
   if(!result.ok)throw Error(result.error||'Réponse du serveur invalide');
   if(['finalize','archiveControl','deleteControl','amendment'].includes(action))changed=true;
   return result.data;
  }finally{clearTimeout(timeout)}
 }
 return {embedded,referent,trial,post,request,changed:()=>changed};
})();

/* Beauregard Véhicules — GET/JSON pour les petites requêtes, pont HTML pour les charges importantes. */
const Transport=(()=>{
  const MAX_GET_URL=7000;
  let bridge=null,origin=null,channel=null,ready=null,frame=null;
  const pending=new Map();
  function connect(){
    if(ready)return ready;
    ready=new Promise((resolve,reject)=>{
      const c=window.VEHICLES_CONFIG;
      channel=crypto.randomUUID();
      frame=document.createElement('iframe');
      Object.assign(frame.style,{position:'absolute',width:'1px',height:'1px',opacity:'0',pointerEvents:'none',border:'0'});
      frame.title='Connexion sécurisée au serveur';
      frame.src=c.apiUrl+'?channel='+encodeURIComponent(channel);
      document.body.append(frame);
      const timer=setTimeout(()=>{ready=null;frame.remove();reject(Error('Le serveur ne répond pas pour les données volumineuses.'))},60000);
      const handler=e=>{
        if(e.data?.channel!==channel)return;
        if(!/^https:\/\/(?:[a-z0-9-]+-script\.googleusercontent\.com|script\.googleusercontent\.com|script\.google\.com)$/.test(e.origin))return;
        if(e.data.type==='ready'){
          bridge=e.source;origin=e.origin;clearTimeout(timer);resolve();
        }else if(e.data.type==='reply'&&e.source===bridge&&e.origin===origin){
          const p=pending.get(e.data.id);if(!p)return;
          pending.delete(e.data.id);clearTimeout(p.timer);
          e.data.data?.ok?p.resolve(e.data.data.data):p.reject(Error(e.data.data?.error||'Réponse serveur invalide'));
        }
      };
      window.addEventListener('message',handler);
    });
    return ready;
  }
  async function get(action,payload){
    const url=new URL(window.VEHICLES_CONFIG.apiUrl);
    const requestId=crypto.randomUUID();
    url.searchParams.set('api',action);
    url.searchParams.set('requestId',requestId);
    url.searchParams.set('token',Auth.token());
    url.searchParams.set('data',JSON.stringify(payload));
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),action==='serviceConfig'?10000:(window.VEHICLES_CONFIG.requestTimeout||330000));
    try{
      const response=await fetch(url.toString(),{method:'GET',cache:'no-store',credentials:'omit',signal:controller.signal});
      if(!response.ok)throw Error('HTTP '+response.status);
      let out;
      try{out=await response.json()}catch{throw Error('Réponse du serveur illisible. Réessaie ou contacte un référent.');}
      if(out.requestId&&out.requestId!==requestId)throw Error('Réponse serveur incohérente');
      if(!out.ok)throw Error(out.error||'Erreur serveur');
      return out.data;
    }finally{clearTimeout(timer)}
  }
  async function large(action,payload){
    await connect();
    return new Promise((resolve,reject)=>{
      const id=crypto.randomUUID();
      const timer=setTimeout(()=>{pending.delete(id);reject(Error('Délai dépassé. Tes données locales sont conservées.'))},window.VEHICLES_CONFIG.requestTimeout);
      pending.set(id,{resolve,reject,timer});
      bridge.postMessage({channel,type:'rpc',id,payload:{...payload,action,token:Auth.token()}},origin);
    });
  }
  async function rawCall(action,payload={}){
    if(RunnerLink.embedded||action==='adminConsole')return RunnerLink.request(action,payload);
    if(!navigator.onLine)throw Error('Hors ligne : les données restent sur ton appareil');
    const encoded=encodeURIComponent(JSON.stringify(payload));
    // Les codes et signatures ne doivent pas apparaître dans une URL.
    const privatePayload=action==='login'||action==='identity'||action==='sign'||action==='photo'||action.startsWith('video');
    return !privatePayload&&encoded.length+window.VEHICLES_CONFIG.apiUrl.length+Auth.token().length+200<=MAX_GET_URL?get(action,payload):large(action,payload);
  }
  async function call(action,payload={}){if(['login','identity','logout','serviceConfig','setServiceMode','identities'].includes(action))return rawCall(action,payload);if(typeof Service==='undefined'||!Service.current())throw Error('Mode de fonctionnement non vérifié');if(Service.sandbox())return Sandbox.call(action,payload);const mode=Service.fresh()?Service.current():await Service.verify();if(!mode.production)throw Error('MODE_CHANGE : la saison a été désactivée');return rawCall(action,{...payload,production:true,modeEpoch:mode.epoch});}
  return {call,rawCall};
})();
const Auth=(()=>{
  // L'entrée bénévole doit toujours demander l'identité, même sur un téléphone déjà connecté.
  const volunteer=typeof location!=='undefined'&&location.pathname.endsWith('/benevole.html');
  const key=volunteer?'bg-controller-session-v1':'bg-session';
  let session=null;
  function stored(){
    try{return JSON.parse((!volunteer&&sessionStorage.getItem(key))||localStorage.getItem(key)||'null')}catch{return null}
  }
  if(!RunnerLink.embedded&&!volunteer)session=stored();
  function token(){return current()?.token||''}
  function current(){if(session&&(!(RunnerLink.embedded?[RunnerLink.referent?'referent':'admin']:['admin','controller']).includes(session.role)||!Number.isFinite(session.expires)||session.expires<=Date.now()))invalidate();return session}
  function save(s){
    if(volunteer&&s.role!=='controller')throw Error('Utilise le code contrôleur pour cet accès bénévole.');
    session=s;
    if(RunnerLink.embedded)return;
    try{if(!volunteer)sessionStorage.setItem(key,JSON.stringify(s));localStorage.setItem(key,JSON.stringify(s));}catch{}
  }
  async function login(code,admin){const s=await Transport.call('login',{code,admin});save(s);return s}
  async function identity(first,last,personId=null,handoff=null){const s=await Transport.call('identity',{first,last,personId,handoff});save({...session,...s});return s}
  function forget(){
    session=null;
    try{sessionStorage.removeItem(key);localStorage.removeItem(key);}catch{}
  }
  function invalidate(){if(!RunnerLink.embedded)forget();else session=null;window.dispatchEvent(new Event('bg-session-ended'))}
  function previousController(){
    const s=volunteer?stored():null;
    return s?.role==='controller'&&s.actorId&&s.token&&s.first&&s.last&&s.name&&Number.isFinite(s.expires)&&s.expires>Date.now()?s:null;
  }
  const knownDevice=()=>!!previousController();
  const normalized=value=>String(value).normalize('NFKC').trim().replace(/\s+/gu,' ').toLocaleLowerCase('fr');
  async function volunteerLogin(first,last,code){
    if(!volunteer||RunnerLink.embedded)throw Error('Accès bénévole requis.');
    const saved=previousController();
    const matches=s=>s&&normalized(first)===normalized(s.first)&&normalized(last)===normalized(s.last);
    if(!code&&!matches(saved))throw Error('CODE_REQUIS');
    try{
      if(code){
        if(!navigator.onLine)throw Error('Connecte-toi au réseau pour valider le code contrôleur.');
        const provisional=await Transport.call('login',{code,admin:false});
        if(provisional.role!=='controller'||!provisional.token)throw Error('Utilise le code contrôleur pour cet accès bénévole.');
        session=provisional;
        const info=await Transport.call('identity',{first,last});
        if(!info?.actorId||!info.name||!matches(info)||info.role&&info.role!=='controller')throw Error('Identité non confirmée. Réessaie.');
        save({...provisional,...info});
      }else{
        session=saved;
      }
      if(navigator.onLine)await Service.verify();
      if(!Service.current())throw Error('Reconnecte-toi pour vérifier la saison.');
      if(!current()?.name)throw Error('SESSION_EXPIRED');
    }catch(error){
      session=null;
      if(error.message==='SESSION_EXPIRED'){forget();throw Error('CODE_REQUIS');}
      throw error;
    }
  }
  async function logout(){try{await Transport.call('logout')}finally{invalidate()}}
  function actor(){const s=current();return s?String(s.actorId||s.name||'').trim().normalize('NFKC').toLocaleLowerCase('fr')+'|'+s.role:'';}
  function allows(d){const s=current();return !!(s?.name&&d&&(s.role==='admin'||d.edition===s.edition&&(d.server?.owner||d.owner)===actor()));}
  async function enterRunner(ticket){
    if(!RunnerLink.embedded)throw Error('Ouvre Réception depuis Runner.');
    const access=RunnerLink.trial?{name:'Camille Test',first:'Camille',last:'Test',actorId:'essai-runner',role:RunnerLink.referent?'referent':'admin',expires:Date.now()+21600000,edition:VEHICLES_CONFIG.edition,token:''}:await Transport.rawCall('enterFromRunner',{ticket});
    if(access?.role!==(RunnerLink.referent?'referent':'admin')||!access.name||!(access.expires>Date.now())||!RunnerLink.trial&&!access.token)throw Error('SESSION_EXPIRED');
    save(access);
  }
  return {volunteer,knownDevice,volunteerLogin,enterRunner,token,current,login,identity,logout,invalidate,allows,actor};
})();
