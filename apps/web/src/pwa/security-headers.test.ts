import { expect, test } from 'vitest';
import { headersFile, parseHeadersFile, securityHeaders } from '../../security-headers';

test('CSP allows only the configured API and forbids framing', () => {
  const csp = securityHeaders('https://abcdefghijklmnopqrst.supabase.co/x')['Content-Security-Policy'];
  expect(csp).toContain("connect-src 'self' https://abcdefghijklmnopqrst.supabase.co;");
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).toContain("script-src 'self';");
  expect(securityHeaders()['Content-Security-Policy']).toContain("connect-src 'self';");
});

test('the _headers file round-trips into preview headers', () => {
  expect(parseHeadersFile(headersFile('http://127.0.0.1:15421'))).toEqual(securityHeaders('http://127.0.0.1:15421'));
});
