
const categories = ['Vêtements','Art de la table','Bijoux','Décoration','Accessoires'];
const regionNames = ['Tunis','Ben Arous','El Kef','Sousse','Sfax','Jendouba','Kairouan','Kasserine','Mahdia','Manouba','Sidi Bouzid','Kébili','Béja','Tataouine','Gabès','Bizerte','Ariana','Nabeul','Monastir','Siliana','Zaghouan','Gafsa','Médenine','Tozeur'];
const json = (payload,status=200) => Response.json(payload,{status,headers:{'Cache-Control':'no-store'}});
const fail = (message,status=400) => json({error:message},status);
const clean = (v,max) => typeof v==='string' ? v.trim().slice(0,max) : '';
const isoDate = v => /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0,10)===v;
const today = () => new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Tunis',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const queries = {
  products: "SELECT p.id,p.title,p.category,p.description,p.buy,p.rent,p.audience,s.name AS shop,s.region,s.address FROM products p JOIN shops s ON p.owner=s.owner WHERE p.moderation='published' ORDER BY p.created_at DESC",
  shop: 'SELECT name,region,address FROM shops WHERE owner=?',
  requests: 'SELECT r.*,p.title FROM requests r JOIN products p ON r.product_id=p.id WHERE p.owner=? ORDER BY r.created_at DESC',
};
export async function handle(request,env,assets) {
  const url = new URL(request.url);
  const path = url.pathname;
  const db = env.DB;
  const owner = request.headers.get('oai-authenticated-user-id');
  try {
    if(request.method==='GET') {
      const extension = await extendedGet(path,db,owner,env);
      if(extension) return extension;
      if(path==='/api/products') {
        const {results} = await db.prepare(queries.products).all();
        return json(results.map(p=>({...p,image:'api/photo/'+p.id})));
      }
      if(path.startsWith('/api/photo/')) {
        const item = await db.prepare("SELECT image FROM products WHERE id=? AND moderation='published'").bind(path.split('/').at(-1)).first();
        if(!item) return new Response(null,{status:404});
        const bytes = Uint8Array.from(atob(item.image), c=>c.charCodeAt(0));
        return new Response(bytes,{headers:{'Content-Type':'image/webp','Cache-Control':'public,max-age=86400','X-Content-Type-Options':'nosniff'}});
      }
      if(path==='/api/account') {
        if(!owner) return json({signedIn:false});
        const [shop,requests] = await Promise.all([db.prepare(queries.shop).bind(owner).first(),db.prepare(queries.requests).bind(owner).all()]);
        const listings = await db.prepare('SELECT id,title,moderation FROM products WHERE owner=? ORDER BY created_at DESC').bind(owner).all();
        return json({signedIn:true,shop,requests:requests.results,listings:listings.results});
      }
      const entry = assets[path==='/' ? '/index.html' : path];
      if(entry) {
        const [type,body] = entry;
        return new Response(type==='image/webp' ? Uint8Array.from(atob(body),c=>c.charCodeAt(0)) : body,{headers:{'Content-Type':type,'X-Content-Type-Options':'nosniff'}});
      }
    }
    if(request.method!=='POST' || !path.startsWith('/api/')) return fail('Page introuvable.',404);
    if(request.headers.get('origin') && request.headers.get('origin')!==url.origin) return fail('Origine non autorisée.',403);
    if(!request.headers.get('content-type')?.startsWith('application/json')) return fail('Format invalide.',415);
    const raw = await request.text();
    if(raw.length>340000) return fail('La photo est trop volumineuse.',413);
    let data;
    try {data=JSON.parse(raw);} catch {return fail('Formulaire invalide.');}
    if(!data || typeof data!=='object' || Array.isArray(data)) return fail('Formulaire invalide.');
    if(path==='/api/request') {
      const {id,type} = data;
      if(typeof id!=='string' || !['buy','rent','visit'].includes(type)) return fail('Demande invalide.');
      const p = await db.prepare("SELECT buy,rent FROM products WHERE id=? AND moderation='published'").bind(id).first();
      if(!p || (type!=='visit' && !p[type])) return fail('Cette offre est indisponible.',404);
      const name = clean(data.name,100), phone = clean(data.phone,35), note = clean(data.note,300);
      const address = type==='buy' ? clean(data.address,240) : '';
      const start = type==='buy' ? '' : clean(data.start,10);
      const end = type==='rent' ? clean(data.end,10) : '';
      const slot = type==='visit' ? clean(data.time,5) : '';
      if(!name || !/^[+\d ().-]{6,35}$/.test(phone) || phone.replace(/\D/g,'').length<6) return fail('Indiquez un nom et un numéro de téléphone valides.');
      if((type==='buy' && !address) || (type!=='buy' && (!isoDate(start) || start<today())) || (type==='rent' && (!isoDate(end) || end<start)) || (type==='visit' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(slot))) return fail('Vérifiez les dates, l’heure ou l’adresse.');
      const inserted = await db.prepare(`INSERT INTO requests(id,product_id,type,name,phone,start_date,end_date,slot,address,note,client_owner)
        SELECT ?,?,?,?,?,?,?,?,?,?,?
        WHERE NOT EXISTS(SELECT 1 FROM requests r WHERE r.product_id=? AND r.type=? AND r.status='accepted' AND ((?='rent' AND r.start_date<=? AND r.end_date>=?) OR (?='visit' AND r.start_date=? AND r.slot=?)))`)
        .bind(crypto.randomUUID(),id,type,name,phone,start,end,slot,address,note,owner,id,type,type,end,start,type,start,slot).run();
      return inserted.meta.changes ? json({ok:true},201) : fail('Ce créneau est déjà réservé.',409);
    }
    if(!owner) return fail('Connectez-vous pour accéder à votre boutique.',401);
    const extension = await extendedPost(path,db,owner,env,data);
    if(extension) return extension;
    if(path==='/api/shop') {
      const name = clean(data.name,90), address = clean(data.address,160);
      if(!name || !address || !regionNames.includes(data.region)) return fail('Complétez les informations de votre boutique.');
      const created = await db.prepare('INSERT OR IGNORE INTO shops(owner,name,region,address) VALUES(?,?,?,?)').bind(owner,name,data.region,address).run();
      return created.meta.changes ? json({ok:true},201) : fail('Une boutique existe déjà pour ce compte ou sous ce nom dans cette région.',409);
    }
    if(path==='/api/product') {
      const shop = await db.prepare(queries.shop).bind(owner).first();
      if(!shop) return fail('Créez votre boutique avant de publier.',409);
      const title = clean(data.title,100), description = clean(data.description,800);
      const buy = Number(data.buy), rent = Number(data.rent);
      const audience = data.category==='Vêtements' ? clean(data.audience,10) : '';
      if(data.category==='Vêtements' && !['Homme','Femme','Enfant','Mixte'].includes(audience)) return fail('Choisissez un public pour le vêtement.');
      const image = typeof data.image==='string' && /^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/.test(data.image) ? data.image.split(',')[1] : '';
      if(!title || !description || !categories.includes(data.category) || !image || ![buy,rent].every(n=>Number.isFinite(n) && n>=0 && n<=100000) || (!buy && !rent)) return fail('Ajoutez une photo et au moins un prix positif.');
      const header = atob(image.slice(0,16));
      if(header.slice(0,4)!=='RIFF' || header.slice(8,12)!=='WEBP') return fail('Format de photo invalide.');
      await db.prepare('INSERT INTO products(id,owner,title,category,description,buy,rent,image,moderation,audience) VALUES(?,?,?,?,?,?,?,?,?,?)').bind(crypto.randomUUID(),owner,title,data.category,description,buy,rent,image,await isAdmin(db,owner)?'published':'pending',audience).run();
      return json({ok:true},201);
    }
    if(path==='/api/status') {
      if(typeof data.id!=='string' || !['accepted','declined'].includes(data.status)) return fail('Statut invalide.');
      const update = await db.prepare(`UPDATE requests AS current SET status=? WHERE id=? AND status='pending'
        AND EXISTS(SELECT 1 FROM products p WHERE p.id=current.product_id AND p.owner=?)
        AND (?='declined' OR NOT EXISTS(
          SELECT 1 FROM requests other WHERE other.product_id=current.product_id AND other.status='accepted' AND other.type=current.type
          AND ((current.type='rent' AND other.start_date<=current.end_date AND other.end_date>=current.start_date)
          OR (current.type='visit' AND other.start_date=current.start_date AND other.slot=current.slot))))`)
        .bind(data.status,data.id,owner,data.status).run();
      return update.meta.changes ? json({ok:true}) : fail('Demande indisponible ou créneau déjà accepté.',409);
    }
    return fail('Page introuvable.',404);
  } catch(error) {
    console.error(error instanceof Error ? error.message : 'Unknown error');
    return fail('Le service est momentanément indisponible.',500);
  }
}
