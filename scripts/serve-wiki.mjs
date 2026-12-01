import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const root=fileURLToPath(new URL('../',import.meta.url));
const port=Number(process.env.WIKI_PORT||8765);
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.bin':'application/octet-stream'};
http.createServer(async(req,res)=>{
  try{
    const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    // This preview serves the root explorer only, never .git or local records.
    if(!['GET','HEAD'].includes(req.method)) {res.writeHead(405);res.end();return;}
    // '%2F' 같은 인코딩된 '/'는 URL 정규화를 지나 '..'로 남는다 → src·styles 밖으로 나가지 못하게 막는다
    if(pathname.split('/').includes('..'))throw new Error('not found');
    const publicAsset=/^\/(src|styles)\/[\w./-]+$|^\/assets\/[\w.-]+\.png$|^\/data\/family\/ko\/[0-9a-f]{4}\.bin$/;
    if(pathname!=='/'&&pathname!=='/index.html'&&!publicAsset.test(pathname))throw new Error('not found');
    const target=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
    const relative=path.relative(root,target);
    if(relative.startsWith('..')||path.isAbsolute(relative))throw new Error('not found');
    const body=await readFile(target);
    res.writeHead(200,{'Content-Type':types[path.extname(target)]||'text/plain','Cache-Control':'no-store'});
    res.end(req.method==='HEAD'?undefined:body);
  }catch{res.writeHead(404);res.end('Not found');}
}).listen(port,'127.0.0.1',()=>console.log(`Wikipedia explorer: http://127.0.0.1:${port}`));
