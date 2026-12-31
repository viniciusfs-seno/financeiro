/** One set for `vite preview` (E2E) and the Cloudflare Pages `_headers` file. */
export function securityHeaders(): Record<string, string> {
  return {
    'Strict-Transport-Security': 'max-age=31536000',
    'X-Frame-Options': 'DENY',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
  };
}

export const headersFile = () =>
  '/*\n' + Object.entries(securityHeaders()).map(([name, value]) => `  ${name}: ${value}\n`).join('');

/** `vite preview` replays the built `_headers`, so E2E runs under the headers that ship. */
export const parseHeadersFile = (text: string) => Object.fromEntries(text.split('\n').filter(line => line.startsWith('  '))
  .map(line => [line.slice(2, line.indexOf(':')), line.slice(line.indexOf(':') + 2)]));
