/* Administration de Réception véhicules. Le serveur confirme chaque changement réel. */
const VehicleAdmin=(()=>{
  const {icon}=ReceptionUI;
  const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const norm=x=>String(x).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
  const hour=x=>new Date(x).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});
  const api=(task,data={})=>Transport.call('adminConsole',{task,edition:Auth.current()?.edition,...data});
  const button=(label,action,cls='secondary')=>`<button type="button" class="${cls}" data-action="${esc(action)}">${label}</button>`;
  function title(text,key){return `<div class="dossier-title"><h1>${text}</h1>
   <button type="button" class="quiet va-refresh" data-page="${key}" aria-label="Actualiser">${icon('refresh')}</button></div>`}
  function fleet(box,data,filter){
    const entries=[...data.records,...data.vehicles.map(vehicle=>({data:{vehicle},businessStatus:'Prévu'}))];
    entries.sort((a,b)=>Number(b.businessStatus==='Bloqué')-Number(a.businessStatus==='Bloqué')||a.data.vehicle.plate.localeCompare(b.data.vehicle.plate,'fr'));
    const count=status=>entries.filter(r=>!status||r.businessStatus===status).length;
    const tile=(status,label)=>`<button type="button" data-state="${status}"><b>${count(status)}</b>${label}</button>`;
    const blocked=count('Bloqué');
    if(!blocked&&filter.state==='Bloqué')filter.state='';
    box.innerHTML=`<div class="va-totals" role="group" aria-label="Filtrer le parc par état">
      ${tile('','Tous')}${tile('Prévu','Prévus')}${tile('En cours','En cours')}${tile('Réceptionné','Reçus')}${tile('Rendu','Rendus')}
      </div>${blocked?`<button type="button" class="va-blocked" data-state="Bloqué">${icon('unlock')}<strong>${blocked} véhicule${blocked>1?'s':''} bloqué${blocked>1?'s':''}</strong>${icon('enter')}</button>`:''}
      <div class="va-toolbar"><input aria-label="Rechercher un véhicule" id="vehicle-search" type="search" placeholder="Plaque ou modèle" autocomplete="off">
      ${button('+ Ajouter','editVehicle','va-add')}</div>
      <div id="vehicle-count" role="status"></div><div id="vehicle-results"></div>`;
    const search=box.querySelector('#vehicle-search'),tiles=box.querySelectorAll('button[data-state]');
    search.value=filter.query;
    const render=()=>{
      filter.query=search.value;
      for(const b of tiles)b.setAttribute('aria-pressed',String(filter.state===b.dataset.state));
      const visible=entries.filter(r=>(!filter.state||r.businessStatus===filter.state)&&norm(Object.values(r.data.vehicle).join(' ')).includes(norm(filter.query)));
      box.querySelector('#vehicle-count').textContent=visible.length+' véhicule'+(visible.length>1?'s':'')+(visible.length===entries.length?'':' sur '+entries.length);
      box.querySelector('#vehicle-results').innerHTML=visible.map(r=>{
        const v=r.data.vehicle,blocked=r.businessStatus==='Bloqué';
        const act=(label,key,cls='secondary')=>button(label,key+':'+(r.id||v.plate),cls);
        const info=[v.brand,v.model,v.color,v.type].filter(Boolean).join(' · ');
        const detail=[r.updatedBy,r.updatedAt&&new Date(r.updatedAt).toLocaleString('fr-FR',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})].filter(Boolean).join(' · ');
        return `<article class="va-vehicle">
         <div class="between"><h2>${esc(v.plate)}</h2><strong class="rec-status ${blocked?'blocked':''}">${esc(r.businessStatus)}</strong></div>
         <p>${esc(info)}</p>
         ${detail?`<small>${esc(detail)}</small>`:''}
         ${r.canUnlock?act('Débloquer','unlock','va-warn'):''}
         ${r.id?'':`<div class="reception-pair">${act('Modifier','editVehicle')}${act('Retirer du parc','removeVehicle','secondary va-remove')}</div>`}
        </article>`;
      }).join('')||(entries.length||filter.query||filter.state?'<p>Aucun véhicule pour ce filtre.</p><button class="quiet" id="va-clear">Voir tout le parc</button>':'<p class="va-loading">Le parc est vide. Utilise « + Ajouter » pour préparer un véhicule.</p>');
      const clear=box.querySelector('#va-clear');if(clear)clear.onclick=()=>{search.value='';filter.state='';render()};
    };
    for(const b of tiles)b.onclick=()=>{filter.state=filter.state===b.dataset.state?'':b.dataset.state;render()};
    search.oninput=render;render();
  }
  function access(box,data){
    const names=(label,list)=>`<details class="va-directory"><summary>${label} (${list.length})</summary><ul>${list.map(n=>`<li>${esc(n)}</li>`).join('')||'<li>Aucun nom enregistré</li>'}</ul></details>`;
    box.innerHTML=`<section class="card va-section">
      <div class="between"><h2>Accès bénévoles</h2><strong class="rec-status ${data.paused?'blocked':''}">${data.paused?'Suspendus':'Ouverts'}</strong></div>
      <p>${data.paused?'Les contrôleurs ne peuvent plus se connecter.':'Les contrôleurs peuvent se connecter avec le code de l’équipe.'}</p>
      <div class="reception-pair">${button(data.paused?'Rétablir les accès':'Suspendre les accès','pauseAccess')}</div>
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
     ${names('Référents autorisés',data.admins)}${data.directory?`<details class="va-directory"><summary>Contrôleurs connus (${data.directory.length})</summary>
       <p>Les changements concernent uniquement Véhicules. Les sessions du contrôleur seront fermées et ses anciens constats conservés.</p>
       ${data.directory.map(p=>`<div class="va-person"><strong>${esc(p.name)}</strong><div class="reception-pair">${button('Modifier','renameController:'+p.ref)}${button('Supprimer','removeController:'+p.ref,'quiet')}</div></div>`).join('')||'<p>Aucun nom enregistré.</p>'}
     </details>`:names('Contrôleurs connus',data.controllers)}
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
    const security=key==='access';
    app.innerHTML=`<section class="reception-hub va-page">${title(security?'Accès et codes':'Parc véhicules',key)}
      ${security?`<button type="button" class="va-invite" data-page="qr">${icon('qr')}Présenter le QR bénévole${icon('enter')}</button>
      ${Service.sandbox()?'<p class="va-note">Essai en mémoire. Utilise uniquement des codes fictifs.</p>':''}`:''}
      <div id="va-data"><p class="va-loading" role="status">Chargement…</p></div>
      ${security?'':service}</section>`;
    scrollTo(0,0);
    const box=app.querySelector('#va-data');
    try{
      const data=await api(key==='access'?'access':'fleet');
      if(!box.isConnected||Auth.current()!==user)return;
      current={key,data,user};
      if(key==='fleet')fleet(box,data,filter);
      else access(box,data);
    }catch(error){
      if(!box.isConnected)return;
      if(error.message==='SESSION_EXPIRED')return fail(error);
      box.innerHTML=`<p class="va-note" role="alert">${navigator.onLine?'Chargement impossible. Actualise la page.':'Hors connexion. Retrouve les fiches de cet appareil dans Contrôles et Dossiers.'}</p>`;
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
  async function action(name,arg,{confirm,refresh,toast}){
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
    }else if(['renameController','removeController'].includes(name)){
      const person=data.directory?.find(p=>p.ref===arg);
      if(!person)throw Error('Actualise les accès.');
      const {ref,version}=person;
      if(name==='removeController'){
        if(await confirm('Supprimer '+person.name+' du répertoire Véhicules et fermer ses sessions ? Les constats restent conservés. Le code commun permet une nouvelle inscription.'))
          await result(name,{ref,version},'Contrôleur supprimé.');
      }else{
        modal('Modifier le contrôleur',`<p>Ses sessions seront fermées. Les constats signés et sa fiche Runner resteront inchangés.</p>
          <label>Prénom<input name="first" required maxlength="60" value="${esc(person.first)}"></label>
          <label>Nom<input name="last" required maxlength="60" value="${esc(person.last)}"></label>`,'Enregistrer',async(values,form,close)=>{
          const first=values.first.trim(),last=values.last.trim();
          if(!first||!last)throw Error('Complète le prénom et le nom.');
          await result(name,{ref,version,first,last},'Contrôleur modifié.');close();
        });
      }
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
