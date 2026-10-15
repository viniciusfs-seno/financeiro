import { readdir, readFile } from 'node:fs/promises';
import { readLocalAuth } from './local-auth.mjs';
const auth = await readLocalAuth();
const directory = new URL('../apps/web/dist/assets/', import.meta.url);
let publicConfig = false;
for (const file of await readdir(directory)) {
  if (!file.endsWith('.js')) continue;
  const text = await readFile(new URL(file, directory), 'utf8');
  if (text.includes(auth.adminKey)) throw new Error('Chave privilegiada no bundle; conteúdo omitido.');
  if (text.includes(auth.publicKey) && text.includes(auth.url)) publicConfig = true;
}
if (!publicConfig) throw new Error('Bundle integrado não contém a configuração pública local esperada.');
console.log('Bundle local: configuração pública presente; chave administrativa ausente.');
