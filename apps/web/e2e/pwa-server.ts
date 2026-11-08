import {createServer} from 'node:http';
import {readFileSync,existsSync,statSync} from 'node:fs';
import {resolve,sep} from 'node:path';

/** Synthetic local HTTP origin. Real SW network traffic bypasses page.route. */
export async function publicBuildServer(mode:'valid'|'redirect'|'unexpected'|'error'='valid'){
 const root=resolve('apps/web/dist');let privateReads=0,port=0;
 const server=createServer((request,response)=>{
  const path=new URL(request.url!,'http://localhost').pathname;
  if(path==='/offline.html'&&mode!=='valid'){
   if(mode==='redirect'){response.writeHead(302,{Location:'/synthetic-private'});response.end();return;}
   response.writeHead(mode==='error'?503:200,{'Content-Type':'text/html'});response.end('synthetic-private-response');return;
  }
  if(path==='/synthetic-private'){privateReads++;response.end('synthetic-private-response');return;}
  const navigation=path==='/'||/^\/(app|demo|entrar|comecar)(\/|$)/.test(path);
  const file=resolve(root,navigation?'index.html':'.'+path);
  if(!file.startsWith(root+sep)||!existsSync(file)||!statSync(file).isFile()){response.writeHead(404);response.end();return;}
  response.setHeader('Cache-Control','no-store');
  response.setHeader('Content-Type',file.endsWith('.html')?'text/html':path.endsWith('.js')?'application/javascript':path.endsWith('.css')?'text/css':path.endsWith('.png')?'image/png':'application/json');response.end(readFileSync(file));
 });
 async function start(){await new Promise<void>(resolve=>server.listen(port,'127.0.0.1',resolve));const address=server.address();if(!address||typeof address==='string')throw Error('Local audit server unavailable');port=address.port;}
 async function stop(){if(server.listening)await new Promise<void>((resolve,reject)=>server.close(error=>error?reject(error):resolve()));}
 await start();return{origin:`http://127.0.0.1:${port}`,start,stop,privateReads:()=>privateReads};
}
