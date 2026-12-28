/* Administration de Réception véhicules. Le serveur confirme chaque changement réel. */
const VehicleAdmin=(()=>{
  const {icon}=ReceptionUI;
  const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const norm=x=>String(x).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
  const hour=x=>new Date(x).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});
  const api=(task,data={})=>Transport.call('adminConsole',{task,edition:Auth.current()?.edition,...data});
  const jump=(page,symbol,label,note)=>`<button type="button" class="va-jump" data-page="${page}">
    <span class="va-symbol">${icon(symbol)}</span><span>${label}<small>${note}</small></span>${icon('enter')}</button>`;
  const button=(label,action,cls='secondary')=>`<button type="button" class="${cls}" data-action="${esc(action)}">${label}</button>`;
  function title(text,key){return `<div class="dossier-title"><h1>${text}</h1>
   <button type="button" class="quiet va-refresh" data-page="${key}" aria-label="Actualiser">${icon('refresh')}</button></div>`}
  const actions=()=>`<div class="reception-pair">${button('Prise en charge','new:pickup','')}${button('Restitution','new:return')}</div>`;
  const stats=(data,key)=>data.records.filter(r=>r.businessStatus===key).length;
  function dashboard(service){
    return `${title('Administration','admin')}
      <div id="va-data" aria-live="polite"><p class="va-loading">Chargement du parc…</p></div>
      <section class="va-links">
        ${jump('fleet','fleet','Gérer les véhicules','Préparer le parc et débloquer une fiche')}
        ${jump('access','access','Accès et mots de passe','Sessions, contrôleurs et codes')}
      </section>
      <h2 class="va-label">Faire un contrôle</h2>${actions()}
      <div class="va-utils">
        <button data-page="device">${icon('device')}Cet appareil</button>
        <button data-page="video">${icon('video')}Vidéo</button>
        <button data-page="archives">${icon('archives')}Archives</button>
      </div>${service}`;
  }
  function metrics(box,data){
    const count=stats(data,'Bloqué');
    const tile=(n,state,label)=>`<button type="button" data-page="fleet" data-state="${state}"><b>${n}</b>${label}</button>`;
    box.innerHTML=`<div class="va-totals" aria-label="État du parc">
      ${tile(data.vehicles.length+data.records.length,'','Total')}
      ${tile(stats(data,'En cours'),'En cours','En cours')}
      ${tile(stats(data,'Réceptionné'),'Réceptionné','Reçus')}
      ${tile(stats(data,'Rendu'),'Rendu','Rendus')}
      </div>${count?`<button class="va-blocked" data-page="fleet" data-state="Bloqué">${icon('unlock')}<strong>${count} véhicule${count>1?'s':''} bloqué${count>1?'s':''}</strong>${icon('enter')}</button>`:''}`;
  }
  function fleet(box,data,filter){
    const options=['Prévu','Bloqué','En cours','Réceptionné','Rendu'];
    const entries=[...data.records,...data.vehicles.map(vehicle=>({data:{vehicle},businessStatus:'Prévu'}))];
    entries.sort((a,b)=>Number(b.businessStatus==='Bloqué')-Number(a.businessStatus==='Bloqué')||a.data.vehicle.plate.localeCompare(b.data.vehicle.plate,'fr'));
    box.innerHTML=`<div class="reception-search"><label>Rechercher<input id="vehicle-search" type="search" placeholder="Plaque ou modèle" autocomplete="off"></label>
      <label>État<select id="vehicle-status"><option value="">Tous</option>${options.map(x=>`<option>${x}</option>`).join('')}</select></label></div>
      <div id="vehicle-count" role="status"></div><div id="vehicle-results"></div>`;
    const search=box.querySelector('#vehicle-search'),select=box.querySelector('select');
    search.value=filter.query;select.value=filter.state;
    const render=()=>{
      filter.query=search.value;filter.state=select.value;
      const visible=entries.filter(r=>(!filter.state||r.businessStatus===filter.state)&&norm(Object.values(r.data.vehicle).join(' ')).includes(norm(filter.query)));
      box.querySelector('#vehicle-count').textContent=visible.length+' véhicule'+(visible.length>1?'s':'')+(visible.length===entries.length?'':' sur '+entries.length);
      box.querySelector('#vehicle-results').innerHTML=visible.map(r=>{
        const v=r.data.vehicle,blocked=r.businessStatus==='Bloqué';
        const act=(label,key,cls='secondary')=>button(label,key+':'+(r.id||v.plate),cls);
        const info=[v.brand,v.model,v.color,v.type].filter(Boolean).join(' · ');
        return `<article class="card reception-record">
         <div class="between"><h2>${esc(v.plate)}</h2><strong class="rec-status ${blocked?'blocked':''}">${esc(r.businessStatus)}</strong></div>
         <p>${esc(info)}</p>
         <small>${r.id?(r.kind==='pickup'?'Prise en charge':'Restitution')+(r.updatedBy?' · '+esc(r.updatedBy):''):'En attente de prise en charge'}</small>
         <div class="reception-pair">
         ${r.id?`${r.canUnlock?act('Débloquer','unlock','va-warn'):''}${r.state==='draft'?act('Reprendre','referentTakeover',blocked?'secondary':''):''}${r.businessStatus==='Réceptionné'?act('Restituer','return',''):''}${act('Consulter','inspect')}`:
         `${act('Prise en charge','plannedPickup','')}${act('Modifier','editVehicle')}`}</div>
         ${r.id?'':`<details><summary>Autres actions</summary>${act('Retirer du parc','removeVehicle','quiet')}</details>`}
        </article>`;
      }).join('')||(entries.length?'<p>Aucun véhicule pour ce filtre.</p><button class="quiet" id="va-clear">Voir tout le parc</button>':'<p class="va-note">Le parc est vide. Ajoute un véhicule prévu ou démarre une prise en charge.</p>');
      const clear=box.querySelector('#va-clear');if(clear)clear.onclick=()=>{search.value='';select.value='';render()};
    };
    search.oninput=select.onchange=render;render();
  }
  function access(box,data){
    const names=(label,list)=>`<details class="va-directory"><summary>${label} (${list.length})</summary><ul>${list.map(n=>`<li>${esc(n)}</li>`).join('')||'<li>Aucun nom enregistré</li>'}</ul></details>`;
    box.innerHTML=`<section class="card va-section">
      <div class="between"><h2>Accès bénévoles</h2><strong class="rec-status ${data.paused?'blocked':''}">${data.paused?'Suspendus':'Ouverts'}</strong></div>
      <p>${data.paused?'Les contrôleurs ne peuvent plus se connecter.':'Le QR permanent ouvre le formulaire. Communique le code à part.'}</p>
      <div class="reception-pair"><button data-page="qr">Présenter le QR</button>${button(data.paused?'Rétablir les accès':'Suspendre les accès','pauseAccess')}</div>
    </section>
    <section class="card va-section">
     <h2>Mots de passe</h2>
     <p>Le code admin Véhicules actuel est requis pour chaque changement. Les comptes Runner restent inchangés.</p>
     <div class="va-codes">${button('Modifier le code contrôleur','editCode:controller')}${button('Modifier le code admin','editCode:admin')}</div>
    </section>
    <section class="card va-section">
     <h2>Sessions contrôleurs (${data.sessions.length})</h2>
     ${data.sessions.length?'<p>La déconnexion prend effet au prochain contact avec le serveur. Les brouillons restent sur le téléphone.</p>':'<p>Aucun contrôleur connecté.</p>'}
     ${data.sessions.map(x=>`<div class="va-session"><div><strong>${esc(x.name)}</strong><small>Expire à ${hour(x.expires)}</small></div>${button('Déconnecter','endSession:'+x.ref,'quiet')}</div>`).join('')}
    </section>
    <section class="card va-section"><h2>Équipe</h2>
     ${names('Référents autorisés',data.admins)}${names('Contrôleurs connus',data.controllers)}
     <small>Les rôles sont gérés dans Runner. Les noms saisis lors des contrôles complètent la liste des contrôleurs.</small></section>`;
  }
  let current=null;
  const filter={query:'',state:''};
  function clear(){current=null;filter.query='';filter.state=''}
  async function show(app,key,service,fail,state){
    if(Auth.current()?.role!=='admin')throw Error('Accès administrateur requis');
    current=null;
    if(state!==undefined){filter.query='';filter.state=state}
    const user=Auth.current();
    app.innerHTML=`<section class="reception-hub va-page">${key==='admin'?dashboard(service):`${title(key==='access'?'Accès et codes':'Véhicules',key)}
      ${key==='access'?(Service.sandbox()?'<p class="va-note">Essai en mémoire. Utilise uniquement des codes fictifs.</p>':''):button('Ajouter un véhicule','editVehicle','va-add')}
      <div id="va-data"><p class="va-loading" role="status">Chargement…</p></div>`}</section>`;
    scrollTo(0,0);
    const box=app.querySelector('#va-data');
    try{
      const data=await api(key==='access'?'access':'fleet');
      if(!box.isConnected||Auth.current()!==user)return;
      current={key,data,user};
      if(key==='admin')metrics(box,data);
      else if(key==='fleet')fleet(box,data,filter);
      else access(box,data);
    }catch(error){
      if(!box.isConnected)return;
      if(error.message==='SESSION_EXPIRED')return fail(error);
      box.innerHTML=`<p class="va-note" role="alert">${navigator.onLine?'Chargement impossible. Actualise la page.':'Hors connexion. Les fiches de cet appareil restent disponibles.'}</p>`;
      if(key==='fleet')app.querySelector('.va-add').disabled=true;
    }
  }
  function modal(title,content,label,save){
    const dlg=document.createElement('dialog');dlg.className='va-modal';
    dlg.innerHTML=`<form autocomplete="off"><h2>${title}</h2>${content}
      <p role="alert" hidden class="error"></p>
      <div class="reception-pair"><button type="button" class="secondary" data-close>Annuler</button><button type="submit">${label}</button></div></form>`;
    document.body.append(dlg);
    const form=dlg.querySelector('form'),submit=form.querySelector('button[type=submit]'),cancel=form.querySelector('[data-close]'),error=form.querySelector('[role=alert]');
    const close=()=>{form.reset();dlg.close();dlg.remove()};
    cancel.onclick=close;
    dlg.oncancel=e=>{e.preventDefault();if(!submit.disabled)close()};
    form.onsubmit=async e=>{
      e.preventDefault();if(submit.disabled)return;
      submit.disabled=true;cancel.disabled=true;error.hidden=true;
      try{await save(Object.fromEntries(new FormData(form)),form,close)}
      catch(err){
        if(err.message==='SESSION_EXPIRED'){close();Auth.invalidate();return;}
        error.hidden=false;error.textContent=err.message;
        for(const x of form.querySelectorAll('input[type=password]'))x.value='';
        form.querySelector('input')?.focus();
      }finally{submit.disabled=false;cancel.disabled=false}
    };
    dlg.showModal();
  }
  const findVehicle=plate=>current?.data.vehicles.find(v=>v.plate===plate);
  async function action(name,arg,{confirm,refresh,pickup,toast}){
    if(!current||current.user!==Auth.current()||Auth.current()?.role!=='admin')throw Error('Actualise la page.');
    const {key,data}=current;
    const result=async(task,options,label)=>{
      const x=await api(task,{...options,confirm:true});
      if(!x?.done)throw Error('Modification non confirmée.');
      if(x.signOut){Auth.invalidate();toast('Code modifié. Reconnecte-toi avec ton nouveau code.');return;}
      if(Auth.current()?.role==='admin'){await refresh(key);toast(label)}
    };
    if(key==='fleet'){
      const v=arg?findVehicle(arg):{};
      if(!v)throw Error('Actualise le parc.');
      if(name==='plannedPickup')return pickup(v);
      if(name==='removeVehicle'){
        if(await confirm('Retirer '+arg+' des véhicules prévus ? Les dossiers sont conservés.'))await result('removeVehicle',{previous:arg,revision:data.revision},'Véhicule retiré.');
        return;
      }
      if(name!=='editVehicle')throw Error('Action indisponible.');
      const field=(k,label)=>`<label>${label}<input required maxlength="100" name="${k}" value="${esc(v[k])}"></label>`;
      modal(arg?'Modifier le véhicule':'Ajouter un véhicule',`
        <label>Immatriculation<input name="plate" required placeholder="AA-123-BB" maxlength="12" value="${esc(v.plate)}" autocapitalize="characters"></label>
        <label>Type<select name="type">${Model.types.map(x=>`<option ${x===v.type?'selected':''}>${x}</option>`).join('')}</select></label>
        ${field('brand','Marque')}${field('model','Modèle')}${field('color','Couleur')}`,'Enregistrer',async(fields,form,close)=>{
          fields.plate=Model.plate(fields.plate);
          if(!/^[A-Z]{2}[0-9]{3}[A-Z]{2}$/.test(fields.plate))throw Error('Vérifie la plaque, par exemple AA-123-BB.');
          for(const k of ['brand','model','color'])if(!(fields[k]=fields[k].trim()))throw Error('Complète les caractéristiques du véhicule.');
          const x=await api('saveVehicle',{previous:arg||'',revision:data.revision,vehicle:fields});
          if(!x?.done)throw Error('Modification non confirmée.');
          close();filter.query='';filter.state='';await refresh('fleet');toast('Véhicule enregistré.');
        });
      return;
    }
    if(key!=='access')throw Error('Action indisponible.');
    if(name==='endSession'){
      const person=data.sessions.find(x=>x.ref===arg);
      if(person&&await confirm('Déconnecter '+person.name+' de la session sélectionnée ? Le code sera demandé à la prochaine connexion.'))await result('revoke',{ref:arg},'Session fermée.');
    }else if(name==='pauseAccess'){
      if(await confirm(data.paused?'Rétablir les connexions par code contrôleur ?':'Suspendre toutes les connexions bénévoles et fermer leurs sessions ? Les brouillons restent sur les appareils.'))await result('pause',{paused:!data.paused},data.paused?'Accès rétablis.':'Accès suspendus.');
    }else if(name==='editCode'&&['admin','controller'].includes(arg)){
      const role=arg==='admin'?'admin':'contrôleur';
      modal('Modifier le code '+role,`
        <p>${Service.sandbox()?'Essai sans enregistrement. Saisis des codes fictifs.':arg==='admin'?'Les sessions ouvertes avec le code admin seront fermées. Les accès depuis Runner restent actifs.':'Les sessions des contrôleurs seront fermées. Le QR reste identique.'}</p>
        <label>Code admin actuel<input type="password" name="currentCode" required maxlength="256" autocomplete="current-password"></label>
        <label>Nouveau code ${role}<input type="password" name="newCode" required minlength="12" maxlength="256" autocomplete="new-password"></label>
        <small>12 caractères minimum, différent des deux codes actuels.</small>
        <label>Confirme le nouveau code<input type="password" name="repeat" required maxlength="256" autocomplete="new-password"></label>`,'Changer le code',async(fields,form,close)=>{
        if(fields.newCode!==fields.repeat)throw Error('Les deux saisies ne correspondent pas.');
        if(fields.newCode.trim()!==fields.newCode)throw Error('Retire les espaces au début et à la fin.');
        if(!await confirm('Confirmer le changement du code '+role+' ?'))return;
        if(!form.isConnected)return;
        await result('code',{role:arg,currentCode:fields.currentCode,newCode:fields.newCode},Service.sandbox()?'Changement simulé. Aucun code réel modifié.':'Code '+role+' modifié.');
        close();
      });
    }
  }
  return {show,action,clear};
})();
