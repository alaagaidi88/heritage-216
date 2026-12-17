
import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from './dist/server/index.js';

const database = new DatabaseSync('heritage.sqlite');
if (!database.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='shops'").get()) {
  database.exec('BEGIN');
  database.exec(readFileSync('drizzle/0000_market.sql','utf8'));
  database.exec('COMMIT');
}
if (!database.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='clients'").get()) {
  database.exec('BEGIN');
  database.exec(readFileSync('drizzle/0001_atlas_accounts.sql','utf8'));
  database.exec('COMMIT');
}
database.exec('PRAGMA foreign_keys = ON');
const DB = {
  prepare(sql) {
    const statement = database.prepare(sql);
    const bind = (...values) => ({
      first: async () => statement.get(...values) ?? null,
      all: async () => ({results:statement.all(...values)}),
      run: async () => ({meta:statement.run(...values)}),
    });
    return {...bind(),bind};
  }
};
const server = createServer(async (req,res) => {
  const chunks = [];
  let size=0;
  for await(const chunk of req) {
    size+=chunk.length;
    if(size>350000){res.writeHead(413).end();return;}
    chunks.push(chunk);
  }
  const headers = new Headers(req.headers);
  headers.set('oai-authenticated-user-id','local-shop-demo');
  const request = new Request('http://'+req.headers.host+req.url,{method:req.method,headers,body:chunks.length?Buffer.concat(chunks):undefined});
  const response = await worker.fetch(request,{DB,ADMIN_SETUP_HASH:process.env.ADMIN_SETUP_HASH});
  res.writeHead(response.status,Object.fromEntries(response.headers));
  res.end(Buffer.from(await response.arrayBuffer()));
});
server.listen(Number(process.env.PORT || 4178),'127.0.0.1',()=>console.log('Héritage 216 · http://127.0.0.1:'+server.address().port));
