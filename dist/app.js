
const $ = (s) => document.querySelector(s);
const modal = $('#modal');
const content = $('#modal-content');
const categories = ['Vêtements', 'Art de la table', 'Bijoux', 'Décoration', 'Accessoires'];
const samples = [
  {id:'demo-1',title:'Caftan brodé de la médina',shop:'Maison de la Médina',region:'Tunis',category:'Vêtements',buy:390,rent:95,image:'assets/caftan.webp',description:'Une pièce de cérémonie prune aux broderies dorées et aux finitions délicates.'},
  {id:'demo-2',title:'Céramiques de Sejnane',shop:'Terres de Sejnane',region:'Bizerte',category:'Art de la table',buy:75,rent:0,image:'assets/poterie.webp',description:'Des formes modelées à la main et des motifs géométriques aux tons terre et charbon.'},
  {id:'demo-3',title:'Khomsa en argent',shop:'Les Orfèvres de Djerba',region:'Médenine',category:'Bijoux',buy:160,rent:40,image:'assets/bijou.webp',description:'Un bijou inspiré des parures djerbiennes, à porter seul ou avec une tenue de fête.'}
];
samples.push(...[
  ['Nabeul','Caftan du Cap Bon','coast',290,75],
  ['El Kef','Châle de cérémonie','north',120,32],
  ['Mahdia','Keswa d’inspiration mahdoise','coast',460,110],
  ['Tataouine','Drapé du Sud et fibule','south',170,42],
  ['Sidi Bouzid','Kachabia de laine','kachabia',250,58],
  ['Jendouba','Châle de laine tissée','north',95,25]
].map(([region,title,image,buy,rent],i)=>({id:'demo-atlas-'+i,title,region,buy,rent,shop:'Atelier exemple · '+region,category:'Vêtements',image:'assets/atlas-'+image+'.webp',description:'Exemple de fiche boutique inspirée du guide vestimentaire.'})));
samples.push(
  {id:'demo-homme-1',title:'Jebba de cérémonie et sadria',shop:'Maison de la Médina',region:'Tunis',category:'Vêtements',audience:'Homme',buy:245,rent:60,image:'assets/atlas-homme.webp',description:'Un exemple d’ensemble masculin avec une jebba claire, un gilet et une chéchia.'},
  {id:'demo-enfant-1',title:'Jebba de fête pour enfant',shop:'Maison de la Médina',region:'Tunis',category:'Vêtements',audience:'Enfant',buy:110,rent:28,image:'assets/atlas-enfant.webp',description:'Un exemple d’ensemble de fête à taille enfant avec gilet et chéchia assortie.'},
  {id:'demo-enfant-2',title:'Sadria brodée pour enfant',shop:'Atelier exemple · Monastir',region:'Monastir',category:'Vêtements',audience:'Enfant',buy:65,rent:18,image:'assets/atlas-enfant.webp',description:'Un exemple de petit gilet brodé à porter sur une jebba pour une fête.'}
);
for(const p of samples) {
  if(p.category==='Vêtements' && !p.audience) p.audience=p.title.startsWith('Kachabia')?'Homme':'Femme';
}
let audience='all';
let products = [...samples], regions = [], selected = 'Tunis', regionFilter = '', shopFilter = '', mode = 'all';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = (n) => new Intl.NumberFormat('fr-TN').format(n) + ' DT';
const kind = {visit:'Rendez-vous en boutique',buy:'Achat',rent:'Location'};
const statuses = {pending:'En attente',accepted:'Acceptée',declined:'Refusée'};
const placeholder = {Vêtements:'caftan','Art de la table':'poterie',Bijoux:'bijou'};
let toastTimer;
function toast(message) {
  $('#toast').textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('#toast').textContent = '', 6500);
}
async function api(path, data) {
  const response = await fetch('api/'+path, data ? {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)} : {});
  const answer = await response.json();
  if (!response.ok) throw new Error(answer.error || 'Le service est momentanément indisponible.');
  return answer;
}
function open(html) {
  content.innerHTML = html;
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
}
$('.close').addEventListener('click', () => modal.close());
modal.addEventListener('click', e => { if(e.target === modal) modal.close(); });
function render() {
  const shown = products.filter(p => (mode === 'all' || p[mode]) && (audience==='all' || (p.category==='Vêtements' && (p.audience===audience || p.audience==='Mixte'))) && (!regionFilter || p.region === regionFilter) && (!shopFilter || p.shop === shopFilter));
  const note = $('#collection-note');
  note.hidden = !regionFilter && !shopFilter;
  note.innerHTML = esc(shopFilter || regionFilter) + ' · <button class="button soft" data-reset>Effacer le filtre</button>';
  $('#products').innerHTML = shown.map(p => `<article class="card"><button class="photo" data-product="${esc(p.id)}" aria-label="${esc(p.title)}"><img src="${esc(p.image || 'assets/'+(placeholder[p.category] || 'poterie')+'.webp')}" alt="${esc(p.title)}" loading="lazy"><span class="badge">${p.buy && p.rent ? 'Achat et location' : p.buy ? 'À acheter' : 'À louer'}</span></button><div class="card-body"><p class="meta">${esc(p.region)} · ${esc(p.category)}${p.audience?' · '+esc(p.audience):''}${p.id.startsWith('demo-') ? ' · Exemple' : ''}</p><h3>${esc(p.title)}</h3><p class="price">${[p.buy && money(p.buy),p.rent && money(p.rent)+' / jour'].filter(Boolean).join(' · ')}</p><button class="button soft" data-product="${esc(p.id)}">Voir la pièce</button></div></article>`).join('') || '<p>Aucune pièce pour ces filtres.</p>';
  const shops = new Map(products.map(p => [p.shop+'|'+p.region,p]));
  $('#shops').innerHTML = [...shops.values()].map(p => `<article class="shop-card"><h3>${esc(p.shop)}</h3><p>${esc(p.region)}${p.id.startsWith('demo-') ? ' · Boutique de démonstration' : ''}${p.address ? ' · '+esc(p.address) : ''}</p><button class="button soft" data-shop="${esc(p.shop)}" data-region="${esc(p.region)}">Voir les créations</button></article>`).join('');
  renderRegion();
}
function renderRegion() {
  $('#region').value = selected;
  document.querySelectorAll('#map path').forEach(p => {
    p.classList.toggle('active',p.dataset.name === selected);
    p.setAttribute('aria-pressed',p.dataset.name === selected);
  });
  const count = products.filter(p => p.region === selected).length;
  $('#region-info').innerHTML = `<h3>${esc(selected)}</h3><p>${count ? count+' '+(count===1 ? 'offre au catalogue' : 'offres au catalogue') : 'Aucune offre au catalogue pour le moment.'}</p><div class="region-buttons"><a class="button ghost" href="#atlas-detail">Voir les tenues</a>${count ? '<button class="button ghost" data-region-collection>Voir les offres</button>' : ''}</div>`;
  document.dispatchEvent(new CustomEvent('region-selected',{detail:selected}));
}
async function loadMap() {
  const data = await (await fetch('assets/tunisia.json')).json();
  const polygons = f => f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  const projection = ([lon,lat]) => [(lon-7.35)*73+12,(37.63-lat)*88+12];
  const paths = [], labels = [];
  regions = data.features.map(f=>f.properties.shapeName).sort((a,b) => a.localeCompare(b,'fr'));
  const labelLocations = {Tunis:[10.17,36.87],Bizerte:[9.71,37.17],Nabeul:[10.79,36.65],Jendouba:[8.73,36.56],Siliana:[9.25,35.96],Kairouan:[9.90,35.44],Sfax:[10.36,34.79],Kasserine:[8.76,35.16],Gafsa:[8.78,34.48],Tozeur:[8.13,33.97],Kébili:[8.94,33.25],Gabès:[9.94,33.82],Médenine:[10.72,33.37],Tataouine:[10.04,31.83],Mahdia:[10.69,35.25],Sousse:[10.35,35.86]};
  for(const feature of data.features) {
    const name = feature.properties.shapeName;
    const d = polygons(feature).flatMap(p => p.map(ring => 'M'+ring.map(pt=>projection(pt).map(n=>n.toFixed(1)).join(',')).join('L')+'Z')).join('');
    paths.push(`<path d="${d}" role="button" tabindex="0" data-name="${esc(name)}" aria-label="${esc(name)}"><title>${esc(name)}</title></path>`);
    if(labelLocations[name]) {
      const [x,y] = projection(labelLocations[name]);
      labels.push(`<text x="${x}" y="${y}" text-anchor="middle" aria-hidden="true">${esc(name)}</text>`);
    }
  }
  $('#map').innerHTML = `<svg viewBox="0 0 292 590" aria-label="Carte des gouvernorats de Tunisie">${paths.join('')}${labels.join('')}</svg>`;
  $('#region').innerHTML = options(regions);
  $('#region').addEventListener('change', e => {selected = e.target.value;renderRegion();});
  $('#map').addEventListener('click', e => {if(e.target.dataset.name){selected=e.target.dataset.name;renderRegion();}});
  $('#map').addEventListener('keydown', e => {if(['Enter',' '].includes(e.key) && e.target.dataset.name){e.preventDefault();e.target.dispatchEvent(new MouseEvent('click',{bubbles:true}));}});
  renderRegion();
}
const options = values => values.map(v=>`<option>${esc(v)}</option>`).join('');
function productDetail(id) {
  const p = products.find(x=>x.id===id);
  open(`<h2>${esc(p.title)}</h2><p>${esc(p.shop)} · ${esc(p.region)}</p><img class="detail-image" alt="${esc(p.title)}" src="${esc(p.image || 'assets/'+(placeholder[p.category] || 'poterie')+'.webp')}"><p>${esc(p.description)}</p>${p.address ? '<p>Adresse · '+esc(p.address)+'</p>' : ''}<div class="actions">${p.buy ? `<button class="button dark" data-order="buy" data-id="${p.id}">Acheter · ${money(p.buy)}</button>` : ''}${p.rent ? `<button class="button dark" data-order="rent" data-id="${p.id}">Louer · ${money(p.rent)}/jour</button>` : ''}<button class="button soft" data-order="visit" data-id="${p.id}">Prendre rendez-vous</button></div>`);
}
function showRequest(type,id) {
  const p = products.find(x=>x.id===id);
  const now = new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Tunis',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const fields = type === 'visit'
    ? `<div class="form-row"><label>Date souhaitée<input name="start" type="date" min="${now}" required></label><label>Heure souhaitée<input name="time" type="time" required></label></div>`
    : type === 'rent' ? `<div class="form-row"><label>Du<input name="start" type="date" min="${now}" required></label><label>Au inclus<input name="end" type="date" min="${now}" required></label></div>` : '<label>Adresse de livraison<textarea name="address" maxlength="240" required></textarea></label>';
  open(`<h2>${kind[type]}</h2><p>${esc(p.title)} · ${esc(p.shop)}</p><p>${p.id.startsWith('demo-') ? 'Pièce de démonstration. Le formulaire permet de tester le parcours.' : 'La boutique vous contactera après avoir traité votre demande.'}</p><form data-form="request"><input type="hidden" name="type" value="${type}"><input type="hidden" name="id" value="${id}"><label>Votre nom<input name="name" autocomplete="name" maxlength="100" required></label><label>Téléphone<input name="phone" type="tel" autocomplete="tel" maxlength="35" required></label>${fields}<label>Message facultatif<textarea name="note" maxlength="300"></textarea></label><p class="error" role="alert" hidden></p><button class="button dark">Envoyer la demande</button></form>`);
}
async function account() {
  open('<h2>Espace boutique</h2><p>Chargement…</p>');
  try {
    const state = await api('account');
    if(!state.signedIn) {
      open('<h2>Espace boutique</h2><p>Connectez-vous pour présenter votre atelier, soumettre vos offres et gérer les demandes de vos clients.</p><a class="button dark" href="/signin-with-chatgpt?return_to=%2F%23boutique" target="_top">Se connecter</a>');
      return;
    }
    const profile = state.shop;
    const labels = {published:'Visible',pending:'En modération',rejected:'Refusée'};
    const listings = state.listings.map(p=>`<div class="request"><strong>${esc(p.title)}</strong><p>${labels[p.moderation]}</p></div>`).join('');
    const inbox = state.requests.map(r=>`<div class="request"><strong>${esc(kind[r.type])} · ${esc(r.title)}</strong><p>${esc(r.name)} · ${esc(r.phone)} · ${statuses[r.status]}</p><p>${esc([r.start_date,r.end_date,r.slot,r.address,r.note].filter(Boolean).join(' · '))}</p>${r.status==='pending' ? `<button class="button dark" data-status="accepted" data-id="${esc(r.id)}">Accepter</button><button class="button soft" data-status="declined" data-id="${esc(r.id)}">Refuser</button>` : ''}</div>`).join('');
    open(`<h2>${profile ? esc(profile.name) : 'Créer ma boutique'}</h2><p>${profile ? esc(profile.region)+' · '+esc(profile.address) : 'Votre adresse aide les clients à vous retrouver.'}</p>
    ${!profile ? `<form data-form="shop"><label>Nom de la boutique<input name="name" maxlength="90" required></label><label>Gouvernorat<select name="region" required>${options(regions.length?regions:Object.keys(atlas).sort((a,b)=>a.localeCompare(b,'fr')))}</select></label><label>Adresse<input name="address" maxlength="160" required></label><p class="error" role="alert" hidden></p><button class="button dark">Créer ma boutique</button></form>` :
    `<details open><summary>Publier une création</summary><form data-form="product"><label>Nom de la pièce<input name="title" maxlength="100" required></label><label>Catégorie<select name="category">${options(categories)}</select></label><label>Public de la tenue<select name="audience"><option value="">Choisir pour les vêtements</option><option>Femme</option><option>Homme</option><option>Enfant</option><option>Mixte</option></select></label><label>Description<textarea name="description" maxlength="800" required></textarea></label><label>Photo JPG, PNG ou WebP<input type="file" name="image" accept="image/jpeg,image/png,image/webp" required></label><div class="form-row"><label>Prix d’achat (DT)<input name="buy" type="number" min="0" max="100000" step=".001"></label><label>Location par jour (DT)<input name="rent" type="number" min="0" max="100000" step=".001"></label></div><p class="error" role="alert" hidden></p><button class="button dark">Publier la pièce</button></form></details><details ${inbox?'open':''}><summary>Demandes clients (${state.requests.length})</summary>${inbox || '<p>Aucune demande pour le moment.</p>'}</details><details><summary>Mes offres (${state.listings.length})</summary>${listings || '<p>Aucune offre pour le moment.</p>'}</details>`}`);
  } catch (error) {open('<h2>Espace boutique</h2><p class="error">'+esc(error.message)+'</p>');}
}
async function photoData(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1,1000/Math.max(bitmap.width,bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1,Math.round(bitmap.width*scale));
  canvas.height = Math.max(1,Math.round(bitmap.height*scale));
  canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/webp',.76);
}
modal.addEventListener('submit', async e => {
  e.preventDefault();
  const form = e.target;
  if(!form.matches('[data-form]')) return;
  const data = Object.fromEntries(new FormData(form));
  const errorField = form.querySelector('.error');
  const submit = form.querySelector('button');
  submit.disabled = true;
  errorField.hidden = true;
  try {
    const task = form.dataset.form;
    if(task==='product') data.image = await photoData(data.image);
    if(task==='request' && data.id.startsWith('demo-')) {
      if(data.end && data.end<data.start) throw new Error('La date de fin doit suivre la date de début.');
      open('<h2>Demande test validée</h2><p>Vous avez terminé le parcours de démonstration. Choisissez une pièce publiée par une boutique pour lui envoyer une demande réelle.</p>');
      return;
    }
    await api(task,data);
    if(task==='request') {
      open('<h2>Demande envoyée</h2><p>La boutique a reçu votre demande. Elle vous contactera au numéro indiqué après l’avoir traitée.</p>');
      return;
    }
    await refresh();
    await account();
    toast(task==='shop'?'Boutique créée.':'Offre enregistrée. Consultez son statut dans Mes offres.');
  } catch(error) {errorField.textContent=error.message;errorField.hidden=false;}
  finally {submit.disabled = false;}
});
function filterTo(region,shop='') {
  regionFilter = region;shopFilter = shop;mode = 'all';audience='all';
  document.querySelectorAll('[data-audience]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.audience==='all'));
  document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode==='all'));
  render();
  location.hash = 'collection';
}
document.addEventListener('click',async e => {
  const b=e.target.closest('button');
  if(!b) return;
  if(b.matches('[data-account]')) account();
  if(b.dataset.product) productDetail(b.dataset.product);
  if(b.dataset.order) showRequest(b.dataset.order,b.dataset.id);
  if(b.dataset.shop) filterTo(b.dataset.region,b.dataset.shop);
  if(b.matches('[data-region-collection]')) filterTo(selected);
  if(b.matches('[data-reset]')) filterTo('');
  if(b.dataset.audience) {
    audience=b.dataset.audience;
    document.querySelectorAll('[data-audience]').forEach(x=>x.setAttribute('aria-pressed',x===b));
    render();
  }
  if(b.dataset.mode) {
    mode=b.dataset.mode;
    document.querySelectorAll('[data-mode]').forEach(x=>x.setAttribute('aria-pressed',x===b));
    render();
  }
  if(b.dataset.status) {
    b.disabled=true;
    try {await api('status',{id:b.dataset.id,status:b.dataset.status});await account();}
    catch(error){toast(error.message);b.disabled=false;}
  }
});
async function refresh() {
  products = [...await api('products'),...samples];
  render();
}
render();
loadMap().catch(()=>{$('#map').textContent='La carte est momentanément indisponible.';});
refresh().catch(()=>{});
