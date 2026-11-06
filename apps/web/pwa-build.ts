import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import type {Plugin} from 'vite';
import {serviceWorkerSource} from './src/pwa/sw-source.ts';

const publicPaths = ['/manifest.webmanifest', '/offline.html', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/maskable-512.png'];
export function publicPwa(): Plugin {
  let root = '';
  let authenticationConfig: string[] = [];
  return {
    name: 'financeiro-public-pwa', apply: 'build',
    configResolved(config) {root = config.root; authenticationConfig = [config.env.VITE_SUPABASE_PUBLISHABLE_KEY,config.env.VITE_SUPABASE_URL].filter((value): value is string => typeof value === 'string' && value.length > 0);},
    generateBundle(_options, bundle) {
      const hash = createHash('sha256');
      const generated = Object.keys(bundle).filter(name => /^assets\/.+\.(js|css|woff2?|png|svg)$/.test(name)).sort();
      for (const name of generated) {
        const entry = bundle[name]; hash.update(name); hash.update(entry.type === 'chunk' ? entry.code : entry.source);
      }
      for (const path of publicPaths) hash.update(readFileSync(resolve(root, 'public', path.slice(1))));
      // Even public Auth bootstrap configuration is network-only. Never precache
      // a chunk containing a configured key or a literal JWT-shaped token.
      const cacheable = generated.filter(name => {
        const entry = bundle[name], source = entry.type === 'chunk' ? entry.code : String(entry.source);
        return !authenticationConfig.some(value => source.includes(value)) && !/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/.test(source);
      });
      const paths = [...publicPaths, ...cacheable.map(name => '/' + name)];
      this.emitFile({type: 'asset', fileName: 'service-worker.js', source: serviceWorkerSource(hash.digest('hex').slice(0, 20), paths)});
    },
  };
}
