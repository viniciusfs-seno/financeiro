import { readLocalAuth,createLocalTestUser } from './local-auth.mjs';
// Interactive only: no password in arguments, files, terminal echo or logs.
const email=process.argv[2];
if(!process.stdin.isTTY||!/^[\w.+-]+@example\.invalid$/.test(email??''))throw new Error('Execute em terminal interativo com um e-mail @example.invalid.');
process.stdout.write('Escolha uma senha fictícia (mínimo 12 caracteres; entrada oculta): ');
const password=await new Promise((resolve,reject)=>{
  let value='';process.stdin.setRawMode(true);process.stdin.resume();
  function finish(){process.stdin.setRawMode(false);process.stdin.pause();process.stdin.off('data',receive);process.stdout.write('\n');}
  function receive(chunk){for(const char of chunk.toString()){
    if(char==='\u0003'){finish();reject(new Error('Cancelado'));return;}
    if(char==='\r'||char==='\n'){finish();resolve(value);return;}
    if(char==='\u007f'||char==='\b')value=value.slice(0,-1);else if(char>=' ')value+=char;
  }}
  process.stdin.on('data',receive);
});
if(password.length<12)throw new Error('Senha fictícia muito curta.');
await createLocalTestUser(await readLocalAuth(),email,password);
console.log('Usuário fictício criado no Auth local. Nenhuma credencial foi gravada ou exibida.');
