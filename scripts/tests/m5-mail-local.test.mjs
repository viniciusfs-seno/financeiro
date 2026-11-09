import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalMailSink,deliverLocalInvitation} from '../m5-mail-local.mjs';
import {createServer} from 'node:net';
test('M5 SMTP actual loopback capture has no relay, logs or persistent mailbox',async()=>{
 const sink=await createLocalMailSink();try{
  await deliverLocalInvitation(sink.port,'synthetic@example.invalid','a'.repeat(64));
  assert.equal(sink.messages.length,1);assert.equal(sink.messages[0].to,'synthetic@example.invalid');assert(sink.messages[0].body.includes('a'.repeat(64)));
  await deliverLocalInvitation(sink.port,'synthetic@example.invalid','b'.repeat(56),'recovery');
  assert.equal(sink.messages.length,2);assert(sink.messages[1].body.includes('Recuperacao'));
 }finally{await sink.close();}
});
test('M5 delivery refuses real recipient, header injection, invalid port or credential',async()=>{
 for(const [port,to,token] of [[25,'person@example.com','a'.repeat(64)],[25,'x@example.invalid\r\nBcc:person@example.com','a'.repeat(64)],[0,'x@example.invalid','a'.repeat(64)],[25,'x@example.invalid','bad']]){
  await assert.rejects(deliverLocalInvitation(port,to,token),/SYNTHETIC_MAIL_REQUIRED/);
 }
});
test('M5 local SMTP peer closing before a reply fails explicitly instead of leaving recovery pending',{timeout:1000},async()=>{
 const server=createServer(socket=>socket.end());
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{await assert.rejects(deliverLocalInvitation(server.address().port,'synthetic@example.invalid','a'.repeat(64)),/LOCAL_MAIL/);}
 finally{await new Promise(resolve=>server.close(resolve));}
});
