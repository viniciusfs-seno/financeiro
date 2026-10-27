import { decodeStatement, parseCsv, parseOfx, type CsvMapping } from '../../../../../packages/domain/src/imports.ts';

interface Job { bytes: ArrayBuffer; format: 'csv' | 'ofx'; encoding: 'utf-8' | 'windows-1252'; mapping: CsvMapping; statementIndex: number; account: string; }
const scope = globalThis as unknown as { onmessage: (event: MessageEvent<Job>) => void; postMessage: (value: unknown) => void };
async function digest(bytes: Uint8Array) { return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>))].map(b => b.toString(16).padStart(2, '0')).join(''); }
scope.onmessage = event => { void (async () => {
  try {
    const job = event.data, bytes = new Uint8Array(job.bytes);
    const fileDigest = await digest(bytes), text = decodeStatement(bytes, job.encoding);
    const statement = job.format === 'csv' ? parseCsv(text, job.mapping) : parseOfx(text, job.statementIndex);
    const sourceDigest = statement.source ? await digest(new TextEncoder().encode(JSON.stringify([job.account, statement.source]))) : null;
    // Never send raw bank account identification back to the UI or API.
    scope.postMessage({ ok: true, statement: { ...statement, source: null }, fileDigest, sourceDigest });
  } catch (error) { scope.postMessage({ ok: false, error: error instanceof Error ? error.message : 'Arquivo inválido.' }); }
})(); };
