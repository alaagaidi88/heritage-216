
let articles=[...editorial];
const publicationStatus={pending:'En modération',published:'Visible',rejected:'Refusée'};
const signIn=(section)=>`<a class="button dark" href="/signin-with-chatgpt?return_to=%2F%23${section}" target="_top">Se connecter</a>`;
function sourceLinks(keys) {
  if(!keys?.length) return '';
  return '<details class="atlas-sources"><summary>Sources</summary><ul>'+keys.map(key=>{
    const [label,url]=atlasSources[key];
    return `<li><a href="${url}" target="_blank" rel="noopener">${esc(label)}</a></li>`;
  }).join('')+'</ul></details>';
}
function paintAtlas(region) {
  const entry=atlas[region];
  if(!entry) return;
  const [title,image,coverage,garments,description,sources]=entry;
  const regionInfo=$('#region-info');
  const list=document.createElement('p');
  list.className='region-garments';
  list.textContent=garments.join(' · ');
  regionInfo.querySelector('.region-buttons').before(list);
  $('#atlas-detail').innerHTML=`<figure class="atlas-photo"><img src="assets/atlas-${image}.webp" alt="Illustration d’une famille de tenues du patrimoine tunisien" loading="lazy"><figcaption>Illustration éditoriale générée · ${coverage==='shared'?'Tradition partagée':'Famille de tenues'}</figcaption></figure><div class="atlas-copy"><p class="eyebrow"><span></span> ${esc(region.toLocaleUpperCase('fr'))}</p><h3>${esc(title)}</h3><p class="atlas-coverage">${coverage==='shared'?'Repères partagés avec les régions voisines':'Repères documentés dans la région'}</p><p>${esc(description)}</p><ul class="garment-list">${garments.map(g=>'<li>'+esc(g)+'</li>').join('')}</ul>${sourceLinks(sources)}</div>`;
}
document.addEventListener('region-selected',event=>paintAtlas(event.detail));
paintAtlas(selected);
function renderArticles() {
  $('#articles').innerHTML=articles.map((a,i)=>`<article class="card"><button class="photo" data-article="${i}" aria-label="${esc(a.title)}"><img src="assets/atlas-${a.image}.webp" alt="" loading="lazy"></button><div class="card-body"><h3>${esc(a.title)}</h3><p class="journal-lead">${esc(a.lead)}</p><button class="button soft" data-article="${i}">Lire l’article</button></div></article>`).join('');
}
async function refreshArticles() {
  const published=await api('articles');
  articles=[...published.map(a=>({...a,image:'urban',body:a.body.split(/\n+/)})),...editorial];
  renderArticles();
}
renderArticles();
refreshArticles().catch(()=>{});
function readArticle(index) {
  const a=articles[index];
  if(!a) return;
  open(`<h2>${esc(a.title)}</h2><img class="journal-image" src="assets/atlas-${a.image}.webp" alt="Illustration éditoriale"><p><strong>${esc(a.lead)}</strong></p>${a.body.map(p=>'<p>'+esc(p)+'</p>').join('')}${sourceLinks(a.sources)}`);
}
const errorSlot='<p class="error" role="alert" hidden></p>';
async function clientAccount() {
  open('<h2>Mon compte</h2><p>Chargement…</p>');
  try {
    const data=await api('client');
    if(!data.signedIn) {
      open('<h2>Mon compte</h2><p>Connectez-vous pour créer votre profil et suivre vos demandes d’achat, de location et de rendez-vous.</p>'+signIn('client'));
      return;
    }
    const requests=data.requests.map(r=>`<div class="request"><strong>${esc(r.title)} · ${esc(kind[r.type])}</strong><p>${esc([r.shop,r.start_date,r.end_date,r.slot,statuses[r.status]].filter(Boolean).join(' · '))}</p></div>`).join('');
    open(`<h2>${data.profile?'Mon compte':'Créer mon profil client'}</h2><form data-extra-form="client"><label>Votre nom<input name="name" autocomplete="name" maxlength="100" value="${esc(data.profile?.name)}" required></label>${errorSlot}<button class="button dark">${data.profile?'Enregistrer le profil':'Créer mon compte'}</button></form><details open><summary>Mes demandes (${data.requests.length})</summary>${requests || '<p>Vos demandes passées avec ce compte apparaîtront ici.</p>'}</details>${data.canSignOut?'<button class="button soft" data-logout>Se déconnecter</button>':''}${data.admin?'<button class="button soft" data-admin>Administration</button>':''}`);
  } catch(error) {open('<h2>Mon compte</h2><p class="error">'+esc(error.message)+'</p>');}
}
async function adminAccount() {
  open('<h2>Administration</h2><p>Chargement…</p>');
  try {
    const data=await api('admin');
    if(!data.signedIn) {
      open('<h2>Administration</h2><p>Connectez-vous avec le compte qui administrera Héritage 216.</p>'+signIn('administration'));
      return;
    }
    if(!data.admin) {
      const setupForm=`<p>Associez votre compte au rôle administrateur avec le code d’activation.</p><form data-extra-form="admin-setup"><label>Code d’activation<input type="password" name="code" autocomplete="off" pattern="[a-f0-9]{48}" required></label>${errorSlot}<button class="button dark">Activer mon accès</button></form>`;
      open('<h2>Administration</h2>'+(data.setup?setupForm:'<p>Ce compte ne dispose pas des droits administrateur.</p>'));
      return;
    }
    const productsHtml=data.products.map(p=>`<div class="request"><strong>${esc(p.title)}</strong><p>${esc([p.shop,p.region,publicationStatus[p.moderation]].join(' · '))}</p><p>${esc(p.description)}</p><p>${[p.buy&&money(p.buy),p.rent&&money(p.rent)+' / jour'].filter(Boolean).join(' · ')}</p>${p.moderation!=='published'?`<button class="button dark" data-moderate="published" data-id="${esc(p.id)}">Publier</button>`:''}${p.moderation!=='rejected'?`<button class="button soft" data-moderate="rejected" data-id="${esc(p.id)}">${p.moderation==='published'?'Masquer':'Refuser'}</button>`:''}</div>`).join('');
    const pending=data.products.filter(p=>p.moderation==='pending').length;
    open(`<h2>Administration</h2><details open><summary>Offres à modérer (${pending})</summary>${productsHtml||'<p>Aucune offre reçue.</p>'}</details><details><summary>Écrire un article</summary><form data-extra-form="article"><label>Titre<input name="title" maxlength="120" required></label><label>Introduction<textarea name="lead" maxlength="220" required></textarea></label><label>Article<textarea name="body" rows="6" maxlength="6000" required></textarea></label>${errorSlot}<button class="button dark">Publier l’article</button></form></details><button class="button soft" data-account>Publier via ma boutique</button>`);
  } catch(error) {open('<h2>Administration</h2><p class="error">'+esc(error.message)+'</p>');}
}
document.addEventListener('click',async event=>{
  const button=event.target.closest('button');
  if(!button) return;
  if(button.matches('[data-client]')) clientAccount();
  if(button.matches('[data-admin]')) adminAccount();
  if(button.dataset.article!==undefined) readArticle(Number(button.dataset.article));
  if(button.dataset.moderate) {
    button.disabled=true;
    try {
      await api('moderation',{id:button.dataset.id,status:button.dataset.moderate});
      await Promise.allSettled([refresh(),adminAccount()]);
    } catch(error) {toast(error.message);button.disabled=false;}
  }
});
modal.addEventListener('submit',async event=>{
  const form=event.target;
  const action=form.dataset.extraForm;
  if(!action) return;
  event.preventDefault();
  const submit=form.querySelector('button');
  const errorSlot=form.querySelector('.error');
  errorSlot.hidden=true;
  submit.disabled=true;
  try {
    await api(action,Object.fromEntries(new FormData(form)));
    if(action==='client') {await clientAccount();toast('Profil enregistré.');}
    else {
      if(action==='article') {await refreshArticles();toast('Article publié.');}
      await adminAccount();
    }
  } catch(error) {errorSlot.textContent=error.message;errorSlot.hidden=false;}
  finally {submit.disabled=false;}
});
const signedInReturn={'#client':clientAccount,'#administration':adminAccount,'#boutique':account}[location.hash];
if(signedInReturn) {
  history.replaceState(null,'',location.pathname+location.search);
  signedInReturn();
}

modal.addEventListener('click', async event => {
  if (!event.target.closest('[data-logout]')) return;
  try {
    await api('logout', {});
    location.replace('/');
  } catch (error) {
    open('<h2>Déconnexion</h2><p class="error">'+esc(error.message)+'</p>');
  }
});
