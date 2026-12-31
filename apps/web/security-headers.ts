/** One set for `vite preview` (E2E) and the Cloudflare Pages `_headers` file. */
export function securityHeaders(supabaseUrl?: string): Record<string, string> {
  const api = supabaseUrl ? ' ' + new URL(supabaseUrl).origin : '';
  return {
    // style-src keeps 'unsafe-inline': the Radix scroll lock injects a <style> tag.
    'Content-Security-Policy': [
      "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data:",
      `connect-src 'self'${api}`, "worker-src 'self'", "object-src 'none'", "base-uri 'none'",
      "form-action 'self'", "frame-ancestors 'none'",
    ].join('; '),
    'Strict-Transport-Security': 'max-age=31536000',
    'X-Frame-Options': 'DENY',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
  };
}

export const headersFile = (supabaseUrl?: string) =>
  '/*\n' + Object.entries(securityHeaders(supabaseUrl)).map(([name, value]) => `  ${name}: ${value}\n`).join('');

/** `vite preview` replays the built `_headers`, so E2E runs under the policy that ships. */
export const parseHeadersFile = (text: string) => Object.fromEntries(text.split('\n').filter(line => line.startsWith('  '))
  .map(line => [line.slice(2, line.indexOf(':')), line.slice(line.indexOf(':') + 2)]));
