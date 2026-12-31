import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import type {Plugin} from 'vite';
import {serviceWorkerSource} from './src/pwa/sw-source.ts';
import {headersFile} from './security-headers.ts';

const publicPaths = ['/manifest.webmanifest', '/offline.html', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/maskable-512.png'];
export function publicPwa(): Plugin {
  let root = '';
  let authenticationConfig: string[] = [];
  let apiUrl: string | undefined;
  return {
    name: 'financeiro-public-pwa', apply: 'build',
    configResolved(config) {root = config.root; apiUrl = config.env.VITE_SUPABASE_URL || undefined; authenticationConfig = [config.env.VITE_SUPABASE_PUBLISHABLE_KEY,config.env.VITE_SUPABASE_URL].filter((value): value is string => typeof value === 'string' && value.length > 0);},
    writeBundle(options, bundle) {
      const output = options.dir ?? resolve(root,'dist');
      const hash = createHash('sha256');
      const generated = Object.keys(bundle).filter(name => /^assets\/.+\.(js|css|woff2?|png|svg)$/.test(name)).sort();
      for (const name of generated) {
        hash.update(name); hash.update(readFileSync(resolve(output,name)));
      }
      for (const path of publicPaths) hash.update(readFileSync(resolve(root, 'public', path.slice(1))));
      // Even public Auth bootstrap configuration is network-only. Never precache
      // a chunk containing a configured key or a literal JWT-shaped token.
      const cacheable = generated.filter(name => {
        const entry = bundle[name];
        // Auth code stays network-only even in the unconfigured demo build.
        // Module provenance is independent of optional environment values or
        // minified output names; include any separately split SDK chunk too.
        if (entry.type === 'chunk' && Object.keys(entry.modules).some(id => /\/(src\/auth|node_modules\/@supabase)\//.test(id.replace(/\\/g,'/')))) return false;
        const source = readFileSync(resolve(output,name),'utf8');
        return !authenticationConfig.some(value => source.includes(value)) && !/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/.test(source);
      });
      const paths = [...publicPaths, ...cacheable.map(name => '/' + name)];
      const digests = Object.fromEntries(paths.map(path => {
        const bytes = readFileSync(resolve(output,path.slice(1)));
        return [path,createHash('sha256').update(bytes).digest('hex')];
      }));
      writeFileSync(resolve(output,'_headers'),headersFile(apiUrl));
      // Worker policy changes also require a fresh namespace, not only assets.
      hash.update(serviceWorkerSource('build-policy',paths,digests));
      writeFileSync(resolve(output,'service-worker.js'),serviceWorkerSource(hash.digest('hex').slice(0, 20), paths,digests));
    },
  };
}
