import { expect, test } from 'vitest';
import { headersFile, parseHeadersFile, securityHeaders } from '../../security-headers';

test('framing, transport and feature headers ship and round-trip into preview', () => {
  expect(securityHeaders()['X-Frame-Options']).toBe('DENY');
  expect(securityHeaders()['Strict-Transport-Security']).toContain('max-age=');
  expect(parseHeadersFile(headersFile())).toEqual(securityHeaders());
});
