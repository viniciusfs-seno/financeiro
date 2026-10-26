import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { parseOfx, IMPORT_LIMITS } from '../src/imports.ts';
import { ofxStatement, formatOfx, type OfxProfile } from './fixtures/ofx-formatting.ts';

const profiles: OfxProfile[] = ['102', '160', '203', '230'];
const hash = (value: string) => createHash('sha256').update(value).digest('hex');
for (const version of profiles) {
  test(`S3 estrutura ${version}: 500 compactas e variantes de indentação preservam interpretação integral`, () => {
    const compact = ofxStatement(version), expected = parseOfx(compact);
    assert.equal(expected.rows.length, 500); assert.equal(new Set(expected.rows.map(row => row.externalId)).size, 500);
    assert.ok(expected.rows.every(row => row.problem === null));
    assert.deepEqual(parseOfx(compact.replaceAll('<STMTTRN>', '\n          <STMTTRN>')), expected);
    for (const eol of ['\n', '\r\n', '\r']) for (const indent of ['  ', '    ', '          ', '                    ', '\t']) for (const nested of [false, true]) {
      const text = formatOfx(compact, indent, eol, nested);
      assert.ok(new TextEncoder().encode(text).length < IMPORT_LIMITS.bytes);
      assert.deepEqual(parseOfx(text), expected, JSON.stringify({ version, eol, indent, nested }));
      assert.notEqual(hash(text), hash(compact)); assert.equal(hash(parseOfx(text).source!), hash(expected.source!));
    }
    assert.deepEqual(parseOfx(formatOfx(compact, '\t', '\n\n', true)), expected);
    assert.deepEqual(parseOfx(compact.replace('<OFX>', ' \n\t<OFX>') + '\n\t '.repeat(2000)), expected);
  });
  test(`S3 estrutura ${version}: agregadores recusam texto inesperado sem descartar dados`, () => {
    const compact = ofxStatement(version, 1);
    for (const tag of ['OFX', 'BANKMSGSRSV1', 'STMTTRNRS', 'STATUS', 'STMTRS', 'BANKACCTFROM', 'BANKTRANLIST', 'STMTTRN']) {
      for (const value of ['CONTEUDO-INESPERADO', '&#32;', '&amp;#32;', '\u00a0']) assert.throws(() => parseOfx(compact.replace(`<${tag}>`, `<${tag}>${value}`)), /estrutural/);
    }
    for (const content of ['', ' \n\t '.repeat(2000)]) {
      assert.deepEqual(parseOfx(compact.replace('</STMTRS>', `<LEDGERBAL>${content}</LEDGERBAL></STMTRS>`)), parseOfx(compact));
      assert.throws(() => parseOfx(compact.replace(/<BANKTRANLIST>[\s\S]*?<\/BANKTRANLIST>/, `<BANKTRANLIST>${content}</BANKTRANLIST>`)), /500/);
    }
  });
  test(`S3 estrutura ${version}: limites escalares não são removidos junto da indentação`, () => {
    const base = ofxStatement(version, 1), replace = (value: string) => base.replace('<MEMO>Pix &amp; referência</MEMO>', `<MEMO>${value}</MEMO>`);
    for (const n of [4095, 4096, 4097]) {
      if (n <= 4096) assert.ok(parseOfx(replace('x'.repeat(n))).rows[0].problem);
      else assert.throws(() => parseOfx(replace('x'.repeat(n))), /longo/);
    }
    for (const value of [' '.repeat(4097), 'A' + ' '.repeat(4096) + 'B', '😀'.repeat(2049), '&amp;'.repeat(820)]) assert.throws(() => parseOfx(replace(value)), /longo/);
    const fragmented = replace('x'.repeat(2048) + '<?OFX VERSION="' + version + '"?>' + 'y'.repeat(2049));
    assert.throws(() => parseOfx(fragmented), /longo/);
    const special = replace('A &amp;#49; &lt;tag&gt; 😀\nB');
    assert.deepEqual(parseOfx(formatOfx(special)), parseOfx(special));
    assert.notDeepEqual(parseOfx(base.replace('FICTICIO-0001', 'ficticio-0001')), parseOfx(base));
  });
  test(`S3 estrutura ${version}: bytes, tokens, profundidade, linhas e seleção não são ampliados`, () => {
    const base = ofxStatement(version, 1), pad = (n: number) => base + ' '.repeat(n - new TextEncoder().encode(base).length);
    for (const delta of [-1, 0, 1]) {
      if (delta <= 0) assert.deepEqual(parseOfx(pad(IMPORT_LIMITS.bytes + delta)), parseOfx(base));
      else assert.throws(() => parseOfx(pad(IMPORT_LIMITS.bytes + delta)), /2 MiB/);
    }
    for (const n of [499, 500, 501]) {
      if (n <= 500) assert.equal(parseOfx(formatOfx(ofxStatement(version, n))).rows.length, n);
      else assert.throws(() => parseOfx(ofxStatement(version, n)), /500/);
    }
    const many = (n: number) => base.replace('</STMTRS>', '<FI></FI>'.repeat(n) + '</STMTRS>');
    const tokens = [...base.slice(base.indexOf('<OFX>')).matchAll(/<([^>]+)>|([^<]+)/g)].length;
    const maximum = Math.floor((200000 - tokens) / 2);
    assert.deepEqual(parseOfx(many(maximum)), parseOfx(base));
    assert.throws(() => parseOfx(many(maximum + 1)), /complexo/);
    const depth = (n: number) => base.replace('</STMTRS>', '<LEDGERBAL>'.repeat(n) + '</LEDGERBAL>'.repeat(n) + '</STMTRS>');
    assert.deepEqual(parseOfx(depth(27)), parseOfx(base)); assert.throws(() => parseOfx(depth(28)), /profundo/);
    const second = ofxStatement(version, 1).slice(ofxStatement(version, 1).indexOf('<OFX>')).replace(/^<OFX>|<\/OFX>$/g, '').replace('ATIVO-FICTICIO', 'OUTRO-ATIVO-FICTICIO').replace('FICTICIO-0001', 'OUTRO-FITID');
    const multi = base.replace('</OFX>', second + '</OFX>');
    assert.deepEqual(parseOfx(formatOfx(multi), 0), parseOfx(base)); assert.deepEqual(parseOfx(formatOfx(multi), 1), parseOfx(multi, 1));
    assert.equal(parseOfx(formatOfx(multi), 1).rows[0].externalId, 'OUTRO-FITID'); assert.notEqual(parseOfx(multi, 1).source, parseOfx(multi, 0).source);
  });
  test(`S3 estrutura ${version}: texto e tags antes/depois da raiz não viram cabeçalho`, () => {
    const base = ofxStatement(version, 1);
    for (const prefix of ['TEXTO-INESPERADO\n', '<OUTRA>ignorado</OUTRA>', '&#32;']) assert.throws(() => parseOfx(prefix + base), /cabeçalho/);
    assert.throws(() => parseOfx(base + 'TEXTO'), /estrutural|incompleto/);
    assert.throws(() => parseOfx(base.replace('</BANKTRANLIST>', '')), /Fechamento|incompleto/);
    assert.throws(() => parseOfx(base.replace('<FITID>', '<FITID><X>oculto</X>')), ['102', '160'].includes(version) ? /estrutural/ : /textual/);
    for (const name of ['DTPOSTED', 'TRNAMT']) {
      const row = parseOfx(base.replace(new RegExp(`<${name}>[^<]*</${name}>`), '')).rows[0];
      assert.ok(row.problem); assert.equal(row.ordinal, 1); assert.equal(row.amount, null);
    }
    assert.throws(() => parseOfx(base.replace('<CURDEF>BRL</CURDEF>', '')), /Moeda/);
    assert.throws(() => parseOfx(base.replace('<ACCTTYPE>CHECKING</ACCTTYPE>', '')), /Tipo/);
    const transaction = /<STMTTRN>[\s\S]*?<\/STMTTRN>/.exec(base)![0];
    assert.throws(() => parseOfx(base.replace('</BANKTRANLIST>', '</BANKTRANLIST>' + transaction)), /fora da lista/);
    assert.throws(() => parseOfx(base.replace('<CURDEF>BRL', '<CURDEF>USD')), /Moeda/);
    assert.throws(() => parseOfx(base.replace('CHECKING', 'CREDITLINE')), /Tipo/);
  });
}
for (const version of ['102', '160'] as const) test(`S3 SGML ${version}: fechamento omitido separa sufixo estrutural sem liberar campo longo`, () => {
  const compact = ofxStatement(version, 1), expected = parseOfx(compact);
  const omitted = formatOfx(compact, '          ', '\n', true, true);
  assert.deepEqual(parseOfx(omitted), expected);
  assert.deepEqual(parseOfx(omitted.replace('</STMTTRN>', '\n' + ' '.repeat(5000) + '</STMTTRN>')), expected);
  const field = '<MEMO>A' + ' '.repeat(4096) + 'B';
  assert.throws(() => parseOfx(omitted.replace(/<MEMO>[^<]*/, field)), /longo/);
  for (const content of [' '.repeat(4097), 'A&#10;' + ' '.repeat(5000), 'A\n' + ' '.repeat(5000) + `<?OFX VERSION="${version}"?>B`]) assert.throws(() => parseOfx(omitted.replace(/<MEMO>[^<]*/, '<MEMO>' + content)), /longo/);
  assert.throws(() => parseOfx(compact.replace('<MEMO>Pix &amp; referência</MEMO>', '<MEMO>A\n' + ' '.repeat(5000) + '</MEMO>')), /longo/);
  assert.throws(() => parseOfx(omitted.replace('</BANKTRANLIST>', '')), /Fechamento|incompleto/);
});
for (const version of ['203', '230'] as const) test(`S3 XML ${version}: campo escalar desconhecido não pode ocultar filhos ou conteúdo misto`, () => {
  const base = ofxStatement(version, 1);
  for (const content of ['<EXTRA><X>oculto</X></EXTRA>', '<EXTRA>texto<X>oculto</X>resto</EXTRA>']) {
    assert.throws(() => parseOfx(base.replace('</STMTRS>', content + '</STMTRS>')), /textual/);
  }
});
