/* Navigation de Réception véhicules et entrée des contrôleurs sur le terrain. */
const ReceptionUI=(()=>{
  const paths={
    controls:'M8 5H5v16h14V5h-3M9 3h6v4H9zM8 14l3 3 5-6',
    fleet:'M3 12l2-6h14l2 6v6H3zM3 12h18M6 15h1m10 0h1M5 18v2m14-2v2',
    access:'M12 2 3 6v5q0 7 9 11 9-4 9-11V6zM9 12l2 2 5-5',
    unlock:'M6 10V7a6 6 0 0 1 11-2M4 10h16v11H4zM12 14v3',
    home:'M3 11 12 3l9 8v10h-6v-7H9v7H3z',
    list:'M3 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 10h18',
    pickup:'M3 12l2-6h14l2 6v6H3zM3 12h18M6 15h1m10 0h1M5 18v2m14-2v2',
    return:'M4 10h11a6 6 0 0 1 0 12h-2M9 5l-5 5 5 5',
    video:'M3 5h12v14H3zM15 10l6-3v10l-6-3',
    archives:'M3 4h18v5H3zM5 9v11h14V9M10 13h4',
    qr:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h4m-7 0v4h3m4-7h-.1M21 21h-.1',
    refresh:'M20 10a8 8 0 0 0-14-4L3 9m0-6v6h6m-5 5a8 8 0 0 0 14 4l3-3m0 6v-6h-6',
    copy:'M9 8h11v13H9zM15 8V3H4v13h5',
    enter:'M4 12h16M14 6l6 6-6 6',
    zoom:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
    people:'M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M12 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M16 4a3.5 3.5 0 0 1 0 7m2 3a5 5 0 0 1 4 5v2'
  };
  const icon=id=>'<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="'+paths[id]+'"/></svg>';
  const items={
    admin:[['fleet','Parc'],['controls','Contrôles'],['list','Dossiers'],['access','Accès']],
    referent:[['controls','Contrôles'],['list','Suivi']],
    controller:[['home','Accueil'],['pickup','Réception'],['return','Restitution'],['video','Vidéo']]
  };
  function tabs(role,active){
    const nav=document.querySelector('#reception-tabs');
    const choices=items[role];
    const visible=!!choices;
    document.body.classList.toggle('has-tabs',visible);
    nav.hidden=!visible;
    if(nav.dataset.role!==(role||'')){
      nav.dataset.role=role||'';
      nav.innerHTML=visible?choices.map(([k,label])=>'<button type="button" data-tab="'+k+'">'+icon(k)+'<span>'+label+'</span></button>').join(''):'';
    }
    for(const b of nav.children){
      if(b.dataset.tab===active)b.setAttribute('aria-current','page');
      else b.removeAttribute('aria-current');
    }
  }
  function entry(host,submit){
    const known=Auth.knownDevice();
    document.body.classList.add('asking-controller');
    host.innerHTML=`<section class="volunteer-start">
      <div class="role-name">${icon('people')} Espace bénévole</div>
      <h1>Qui réalise le contrôle ?</h1>
      <p>Ton nom et ton prénom figureront sur l’état des lieux.</p>
      <form class="card controller-form" id="volunteer-login">
        <label>Nom<input name="last" required maxlength="60" autocomplete="family-name" autocapitalize="words" enterkeyhint="next" placeholder="Ton nom"></label>
        <label>Prénom<input name="first" required maxlength="60" autocomplete="given-name" autocapitalize="words" enterkeyhint="${known?'go':'next'}" placeholder="Ton prénom"></label>
        <div id="device-code" ${known?'hidden':''}>
          <label for="controller-code">Code contrôleur</label>
          <div class="controller-password"><input type="password" id="controller-code" name="code" ${known?'disabled':'required'} autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="256" placeholder="Code de l’équipe" enterkeyhint="go"><button type="button" id="controller-toggle" aria-pressed="false" aria-controls="controller-code">Afficher</button></div>
          <small>Demande le code au référent si tu ne l’as pas.</small>
        </div>
        <p class="controller-error" role="alert" hidden></p>
        <button type="submit" class="controller-submit"><span>Accéder aux contrôles</span>${icon('enter')}</button>
      </form>
    </section>`;
    const form=host.querySelector('form'),code=form.elements.code,toggle=form.querySelector('#controller-toggle');
    const error=form.querySelector('[role=alert]'),send=form.querySelector('button[type=submit]');
    const showError=(text,input)=>{
      error.textContent=text;error.hidden=false;
      if(input){input.setAttribute('aria-invalid','true');input.focus();}
    };
    form.oninput=()=>{error.hidden=true;form.querySelectorAll('[aria-invalid]').forEach(x=>x.removeAttribute('aria-invalid'));};
    toggle.onclick=()=>{
      const reveal=code.type==='password';
      code.type=reveal?'text':'password';
      toggle.textContent=reveal?'Masquer':'Afficher';
      toggle.setAttribute('aria-pressed',String(reveal));
      code.focus();
    };
    form.onsubmit=async e=>{
      e.preventDefault();e.stopPropagation();
      if(send.disabled)return;
      const clean=input=>input.value.normalize('NFC').trim().replace(/\s+/gu,' ');
      const last=clean(form.elements.last),first=clean(form.elements.first);
      for(const field of ['last','first']){
        if(!/^\p{L}[\p{L}\p{M} .’'‐‑–-]*$/u.test(clean(form.elements[field]))){
          showError(field==='first'?'Vérifie ton prénom.':'Vérifie ton nom.',form.elements[field]);return;
        }
      }
      const password=code.disabled?'':code.value;
      send.disabled=true;send.setAttribute('aria-busy','true');send.querySelector('span').textContent='Connexion en cours…';
      [...form.elements].forEach(el=>{if(el!==code)el.disabled=true;});
      code.readOnly=true;
      try{await submit(first,last,password);}
      catch(e){
        if(!form.isConnected)return;
        code.readOnly=false;
        if(e.message==='CODE_REQUIS'){
          form.querySelector('#device-code').hidden=false;code.disabled=false;code.required=true;
          showError('Saisis le code contrôleur pour confirmer ton accès.',code);
        }else{
          showError(e.message||'La connexion a échoué. Réessaie.',code.disabled?null:code);
        }
      }finally{
        code.value='';code.type='password';code.readOnly=false;
        toggle.textContent='Afficher';toggle.setAttribute('aria-pressed','false');
        [...form.elements].forEach(el=>{if(el!==code)el.disabled=false;});
        send.removeAttribute('aria-busy');send.querySelector('span').textContent='Accéder aux contrôles';
      }
    };
  }
  function invitation(host){
    if(Auth.current()?.role!=='admin')throw Error('Accès administrateur requis');
    const image='<img class="volunteer-qr" width="392" height="392" src="./qr-benevole.svg" alt="QR code pour accéder au formulaire bénévole">';
    host.innerHTML=`<section class="qr-page">
      <button type="button" class="quiet qr-back" data-page="access">‹ Accès</button><h1>Accès bénévole</h1>
      <p>Présente ce QR code au contrôleur. Il peut le scanner avec l’appareil photo de son téléphone.</p>
      <div class="card qr-panel">
        <button class="present-qr" type="button" aria-label="Agrandir le QR code">${image}<span>${icon('zoom')} Agrandir le QR code</span></button>
        <p>Le bénévole saisit son nom et son prénom. Sur un nouvel appareil, il doit aussi entrer le code contrôleur.</p>
        <small>Ce QR code est permanent. Le code contrôleur reste à communiquer séparément.</small>
      </div>
      <div class="qr-options"><button type="button" id="copy-volunteer">${icon('copy')} Copier le lien</button>
        <a class="button secondary" href="./benevole.html" target="_blank" rel="noopener noreferrer">Ouvrir la page ${icon('enter')}</a></div>
      <p class="qr-message" role="status"></p>
      <a class="download-qr" href="./qr-benevole.svg" download="Beauregard-QR-benevole.svg">Télécharger le QR code</a>
    </section>`;
    const page=host.querySelector('.qr-page');
    page.querySelector('.present-qr').onclick=()=>{
      const dlg=document.createElement('dialog');
      dlg.className='qr-dialog';
      dlg.setAttribute('aria-label','Accès bénévole à Réception véhicules');
      dlg.innerHTML='<h2>Accès bénévole</h2>'+image+'<button type="button">Fermer</button>';
      document.body.append(dlg);dlg.onclose=()=>dlg.remove();dlg.querySelector('button').onclick=()=>dlg.close();dlg.showModal();
    };
    page.querySelector('#copy-volunteer').onclick=async()=>{
      const msg=page.querySelector('[role=status]'),url=page.querySelector('[target=_blank]').href;
      try{await navigator.clipboard.writeText(url);msg.textContent='Lien bénévole copié.';}
      catch{
        msg.textContent='Sélectionne le lien pour le copier.';
        const field=document.createElement('input');field.value=url;field.readOnly=true;field.setAttribute('aria-label','Lien bénévole');
        msg.append(field);field.select();
      }
    };
    scrollTo(0,0);
  }
  return {tabs,entry,invitation,icon};
})();
