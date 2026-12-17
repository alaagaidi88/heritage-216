
import {readFile,readdir,mkdir,writeFile} from 'node:fs/promises';
const types = {html:'text/html; charset=utf-8',css:'text/css; charset=utf-8',js:'text/javascript; charset=utf-8',json:'application/json',webp:'image/webp'};
const assets = {};
for (const path of ['index.html','app.js','atlas.js','experience.js','style.css',...(await readdir('dist/assets')).map(name=>'assets/'+name)]) {
  const ext = path.split('.').at(-1);
  const body = await readFile('dist/'+path,ext==='webp'?'base64':'utf8');
  assets['/'+path] = [types[ext],body];
}
const server = (await readFile('worker/server.mjs','utf8'))+'\n'+(await readFile('worker/roles.mjs','utf8'));
await mkdir('dist/server',{recursive:true});
await writeFile('dist/server/index.js',server+'\nconst assets = '+JSON.stringify(assets)+';\nexport default {fetch(request,env){return handle(request,env,assets);}};\n');
