
const isAdmin = async (db,owner) => Boolean(owner && await db.prepare('SELECT owner FROM administrators WHERE singleton=1 AND owner=?').bind(owner).first());
async function extendedGet(path,db,owner,env) {
  if(path==='/api/articles') {
    const rows=await db.prepare('SELECT id,title,lead,body FROM articles ORDER BY created_at DESC').all();
    return json(rows.results);
  }
  if(path==='/api/client') {
    if(!owner) return json({signedIn:false});
    const [profile,requests,admin] = await Promise.all([
      db.prepare('SELECT name FROM clients WHERE owner=?').bind(owner).first(),
      db.prepare('SELECT r.type,r.start_date,r.end_date,r.slot,r.status,p.title,s.name AS shop FROM requests r JOIN products p ON p.id=r.product_id JOIN shops s ON s.owner=p.owner WHERE r.client_owner=? ORDER BY r.created_at DESC').bind(owner).all(),
      isAdmin(db,owner)
    ]);
    return json({signedIn:true,profile,requests:requests.results,admin});
  }
  if(path==='/api/admin') {
    if(!owner) return json({signedIn:false});
    if(!await isAdmin(db,owner)) {
      const claimed=await db.prepare('SELECT singleton FROM administrators WHERE singleton=1').first();
      return json({signedIn:true,admin:false,setup:Boolean(env.ADMIN_SETUP_HASH&&!claimed)});
    }
    const queue=await db.prepare("SELECT p.id,p.title,p.category,p.description,p.buy,p.rent,p.moderation,s.name AS shop,s.region FROM products p JOIN shops s ON s.owner=p.owner ORDER BY (p.moderation='pending') DESC,p.created_at DESC").all();
    return json({signedIn:true,admin:true,products:queue.results});
  }
  return null;
}
async function extendedPost(path,db,owner,env,data) {
  if(path==='/api/client') {
    const name=clean(data.name,100);
    if(!name) return fail('Saisissez votre nom.');
    await db.prepare('INSERT INTO clients(owner,name) VALUES(?,?) ON CONFLICT(owner) DO UPDATE SET name=excluded.name').bind(owner,name).run();
    return json({ok:true});
  }
  if(path==='/api/admin-setup') {
    if(!env.ADMIN_SETUP_HASH || typeof data.code!=='string' || !/^[a-f0-9]{48}$/.test(data.code)) return fail('Code invalide.',403);
    const buffer=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(data.code));
    const digest=Array.from(new Uint8Array(buffer),b=>b.toString(16).padStart(2,'0')).join('');
    const equal=Array.from(digest,(letter,i)=>letter.charCodeAt(0)^env.ADMIN_SETUP_HASH.charCodeAt(i)).reduce((difference,byte)=>difference|byte,0)===0;
    if(!equal) return fail('Code invalide.',403);
    const claim=await db.prepare('INSERT OR IGNORE INTO administrators(singleton,owner) VALUES(1,?)').bind(owner).run();
    return claim.meta.changes ? json({ok:true}) : fail('Le compte administrateur est déjà activé.',409);
  }
  if(path==='/api/moderation' || path==='/api/article') {
    if(!await isAdmin(db,owner)) return fail('Accès administrateur requis.',403);
    if(path==='/api/moderation') {
      if(typeof data.id!=='string' || !['published','rejected'].includes(data.status)) return fail('Offre invalide.');
      const changed=await db.prepare('UPDATE products SET moderation=? WHERE id=?').bind(data.status,data.id).run();
      return changed.meta.changes ? json({ok:true}) : fail('Offre introuvable.',404);
    }
    const title=clean(data.title,120),lead=clean(data.lead,220),body=clean(data.body,6000);
    if(!title || !lead || !body) return fail('Complétez les trois champs.');
    await db.prepare('INSERT INTO articles(id,title,lead,body) VALUES(?,?,?,?)').bind(crypto.randomUUID(),title,lead,body).run();
    return json({ok:true},201);
  }
  return null;
}
