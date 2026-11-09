import {createServer,createConnection} from 'node:net';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
const recipient=/^[A-Za-z0-9.+_-]+@example\.invalid$/;
// Synthetic SMTP capture only: no relay, persistence, remote bind or message log.
export async function createLocalMailSink(onMessage=()=>{}){
 const messages=[],sockets=new Set();
 const server=createServer(socket=>{
  sockets.add(socket);socket.on('close',()=>sockets.delete(socket));socket.on('error',()=>{});
  socket.setEncoding('utf8');socket.setTimeout(5000,()=>socket.destroy());
  let buffer='',to=null,reading=false,body=[];
  socket.write('220 financeiro synthetic local sink\r\n');
  socket.on('data',chunk=>{
   buffer+=chunk;if(buffer.length>32768){socket.end('552 too large\r\n');return;}
   while(buffer.includes('\r\n')){
    const end=buffer.indexOf('\r\n'),line=buffer.slice(0,end);buffer=buffer.slice(end+2);
    if(reading){
     if(line==='.'){
      if(messages.length>=10){socket.end('452 local mailbox full\r\n');return;}
      const m={to,body:body.join('\r\n')};messages.push(m);onMessage(m);body=[];reading=false;to=null;socket.write('250 captured locally\r\n');
     }else{body.push(line.startsWith('..')?line.slice(1):line);if(body.join('').length>16384){socket.end('552 too large\r\n');return;}}
    }else if(/^EHLO |^HELO /i.test(line))socket.write('250 localhost\r\n');
    else if(/^MAIL FROM:<[^>]+>$/i.test(line))socket.write('250 sender accepted for local capture\r\n');
    else if(/^RCPT TO:</i.test(line)){
     const email=line.match(/^RCPT TO:<([^>]+)>$/i)?.[1];
     if(!email||!recipient.test(email)||to){socket.write('550 synthetic recipient required\r\n');continue;}
     to=email;socket.write('250 synthetic recipient accepted\r\n');
    }else if(line==='DATA'){
     if(!to){socket.write('503 recipient required\r\n');continue;}reading=true;socket.write('354 finish with dot\r\n');
    }else if(line==='QUIT')socket.end('221 bye\r\n');else socket.write('502 unsupported\r\n');
   }
  });
 });
 await new Promise((ok,no)=>{server.once('error',no);server.listen(0,'127.0.0.1',ok);});
 return {port:server.address().port,messages,
  close:()=>new Promise((ok,no)=>{for(const s of sockets)s.destroy();server.close(e=>e?no(e):ok());})};
}
export async function deliverLocalInvitation(port,email,token,kind='invitation'){
 const tokenFormat=kind==='recovery'?/^[a-f0-9]{56}$/:/^[a-f0-9]{64}$/;
 if(!Number.isInteger(port)||port<1||port>65535||!recipient.test(email)||!tokenFormat.test(token)||!['invitation','recovery'].includes(kind))throw Error('SYNTHETIC_MAIL_REQUIRED');
 await new Promise((ok,no)=>{
  const socket=createConnection({host:'127.0.0.1',port});socket.setEncoding('utf8');socket.setTimeout(5000,()=>socket.destroy(Error('LOCAL_MAIL_TIMEOUT')));
  const commands=['EHLO localhost','MAIL FROM:<beta@example.invalid>',`RCPT TO:<${email}>`,'DATA',
   `From: beta@example.invalid\r\nTo: ${email}\r\nSubject: ${kind==='recovery'?'Recuperacao':'Convite'} sintetico M5\r\n\r\nTeste local; nenhum beta foi aberto.\r\nToken de uso unico: ${token}\r\n.`,'QUIT'];
  let buffer='',stage=0;socket.on('error',()=>no(Error('LOCAL_MAIL_FAILED')));
  // A clean TCP close has no error and cancels the inactivity timer.
  // Settle the operation even if the peer never sent its final SMTP reply.
  socket.once('close',()=>no(Error('LOCAL_MAIL_CLOSED')));
  socket.on('data',chunk=>{buffer+=chunk;while(buffer.includes('\r\n')){
   const at=buffer.indexOf('\r\n'),line=buffer.slice(0,at);buffer=buffer.slice(at+2);
   const code=Number(line.slice(0,3));if(code>=400){socket.destroy();no(Error('LOCAL_MAIL_REJECTED'));return;}
   if(code===221){socket.end();ok();return;}
   if(![220,250,354].includes(code)||!commands[stage]){socket.destroy();no(Error('LOCAL_MAIL_PROTOCOL'));return;}
   socket.write(commands[stage++]+'\r\n');
  }});
 });
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const sink=await createLocalMailSink();console.log(JSON.stringify({local_smtp:'127.0.0.1',port:sink.port,relay:false,persistence:false,synthetic_recipients_only:true}));
 const stop=()=>void sink.close();process.once('SIGINT',stop);process.once('SIGTERM',stop);
}
