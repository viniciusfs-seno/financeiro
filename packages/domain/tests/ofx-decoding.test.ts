import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decodeStatement, parseOfx } from '../src/imports.ts';

const fixture = readFileSync(new URL('./fixtures/s3-extrato-ficticio.ofx', import.meta.url), 'utf8');
const body = fixture.slice(fixture.indexOf('<OFX>')).trim();
function document(version: string, content = body) {
  return ['102', '160'].includes(version)
    ? `OFXHEADER:100\nVERSION:${version}\n${content}`
    : `<?xml version="1.0"?><?OFX VERSION="${version}"?>${content}`;
}
function replaceField(content: string, name: string, value: string) {
  return content.replace(new RegExp(`<${name}>[\\s\\S]*?</${name}>`), `<${name}>${value}</${name}>`);
}
const parse = (name: string, value: string, version = '230') => parseOfx(document(version, replaceField(body, name, value)));

for (const version of ['102', '160', '203', '230']) {
  test(`S3 OFX ${version}: referências são decodificadas uma única vez, sem normalizar FITID`, () => {
    for (const [raw, expected] of [ ['1', '1'], ['&#49;', '1'], ['&#x31;', '1'], ['&amp;#49;', '&#49;'],
      ['&amp;#x31;', '&#x31;'], ['&#38;#49;', '&#49;'], ['&amp;amp;', '&amp;'],
      ['&lt;&gt;&quot;&apos;&amp;', '<>"\'&'], ['&#233;&#x1F600;', 'é😀'], ['001', '001'], ['a', 'a'], ['A', 'A'], ['e\u0301', 'e\u0301'] ]) {
      const row = parse('FITID', raw, version).rows[0];
      assert.equal(row.externalId, expected, raw); assert.equal(row.problem, null);
    }
  });
  test(`S3 OFX ${version}: moeda, tipo, status e fonte preservam o conteúdo lógico`, () => {
    for (const [name, invalid, valid] of [['CURDEF', '&amp;#66;RL', '&#66;RL'],
      ['ACCTTYPE', '&amp;#67;HECKING', '&#67;HECKING'], ['CODE', '&amp;#48;', '&#48;']]) {
      assert.throws(() => parse(name, invalid, version), /Moeda|Tipo de conta|falha de processamento/);
      assert.equal(parse(name, valid, version).rows[0].problem, null);
    }
    for (const name of ['BANKID', 'ACCTID']) {
      assert.equal(parse(name, '1', version).source, parse(name, '&#49;', version).source);
      assert.notEqual(parse(name, '1', version).source, parse(name, '&amp;#49;', version).source);
    }
    assert.equal(parse('MEMO', '&amp;#49;', version).rows[0].description, '&#49;');
    const named = body.replace('</STMTTRN>', '<NAME>&amp;#49;</NAME></STMTTRN>');
    assert.ok(parseOfx(document(version, named)).rows[0].description.startsWith('&#49; · '));
    assert.equal(parse('DTPOSTED', '&#50;0200102', version).rows[0].date, '2020-01-02');
    assert.ok(parse('DTPOSTED', '&amp;#50;0200102', version).rows[0].problem);
    assert.ok(parseOfx(document(version, body.replace('</STMTTRN>', '<CORRECTFITID>&amp;#49;</CORRECTFITID></STMTTRN>'))).rows[0].problem);
  });
  test(`S3 OFX ${version}: espaços periféricos existentes são removidos após interpretar referências`, () => {
    for (const name of ['FITID', 'BANKID', 'ACCTID']) {
      const plain = parse(name, ' 001 ', version), encoded = parse(name, '&#32;001&#32;', version);
      assert.equal(plain.rows[0].externalId, encoded.rows[0].externalId);
      assert.equal(plain.source, encoded.source);
    }
    const branch = body.replace('</BANKACCTFROM>', '<BRANCHID> 001 </BRANCHID></BANKACCTFROM>');
    assert.equal(parseOfx(document(version, branch)).source, parseOfx(document(version, replaceField(branch, 'BRANCHID', '&#32;001&#32;'))).source);
    assert.equal(parse('FITID', '&amp;#32;001&amp;#32;', version).rows[0].externalId, '&#32;001&#32;');
  });
  test(`S3 OFX ${version}: limites após decodificação e exclusão continuam por linha`, () => {
    for (const count of [299, 300, 301]) {
      const result = parse('FITID', '&#x1F600;'.repeat(count), version).rows[0];
      assert.equal(result.externalId, '😀'.repeat(count));
      assert.equal(!!result.problem, count > 300);
      const description = parse('MEMO', '&#233;'.repeat(count), version).rows[0];
      assert.equal(!!description.problem, count > 300);
    }
    assert.throws(() => parse('FITID', '&amp;'.repeat(820), version), /longo/);
    for (const raw of ['&#0;', '&#xD800;', '&#55296;', '&#xDFFF;', '&#1114112;']) assert.throws(() => parse('FITID', raw, version), /Entidade/);
    const trn = /<STMTTRN>[\s\S]*?<\/STMTTRN>/.exec(body)![0];
    const mixed = body.replace(trn, replaceField(trn, 'FITID', '&#233;'.repeat(301)) + replaceField(trn, 'FITID', 'válido'));
    const rows = parseOfx(document(version, mixed)).rows;
    assert.match(rows[0].problem ?? '', /300/); assert.equal(rows[1].problem, null);
  });
  test(`S3 OFX ${version}: valor bancário não usa símbolo monetário ou agrupamento CSV`, () => {
    for (const raw of ['-1,234', '-1,234.56', '-R$ 50.00', '-50,00', '-1e3', '-0.001']) {
      assert.ok(parse('TRNAMT', raw, version).rows[0].problem, raw);
    }
    for (const [raw, amount] of [['-1234.56', -123456n], ['+50.00', 5000n], ['-&#53;0.00', -5000n]] as const) {
      const content = replaceField(replaceField(body, 'TRNTYPE', amount < 0n ? 'DEBIT' : 'CREDIT'), 'TRNAMT', raw);
      const row = parseOfx(document(version, content)).rows[0]; assert.equal(row.problem, null); assert.equal(row.amount, amount);
    }
  });
}
for (const version of ['203', '230']) {
  test(`S3 XML ${version}: caracteres XML inválidos e campos textuais com tags são recusados`, () => {
    for (const value of ['&#1;', '&#xB;', '&#xFFFE;', '&#65535;', '\u0001', '\uFFFE', '\uD800', '&unknown;', '&#-1;', '&#x;', '&#49', '&']) {
      assert.throws(() => parse('FITID', value, version), /Entidade|caractere|Unicode/);
    }
    for (const name of ['FITID', 'BANKID', 'ACCTID', 'CURDEF', 'CODE', 'MEMO']) {
      assert.throws(() => parse(name, `${name === 'CURDEF' ? 'BRL' : name === 'CODE' ? '0' : '1'}<X>oculto</X>`, version), /textual/);
    }
    for (const value of ['&#9;A', '&#10;A', '&#13;A', '&#xD7FF;', '&#xE000;', '&#xFFFD;', '&#x10000;', '&#x10FFFF;', '\u0081']) {
      assert.equal(parse('FITID', value, version).rows[0].problem, null);
    }
  });
  test(`S3 XML ${version}: fins de linha XML equivalentes, referência de CR preservada`, () => {
    for (const name of ['FITID', 'MEMO', 'BANKID', 'ACCTID']) {
      const lf = parse(name, 'A\nB', version);
      for (const raw of ['A\r\nB', 'A\rB']) assert.deepEqual(parse(name, raw, version), lf);
      assert.notDeepEqual(parse(name, 'A&#13;B', version), lf);
    }
  });
}
test('S3 SGML: ampersand literal e omissão homologada de fechamento não viram XML', () => {
  for (const version of ['102', '160']) {
    assert.equal(parse('MEMO', 'A & B &unknown;', version).rows[0].description, 'A & B &unknown;');
    const omitted = body.replace(/<\/(?:TRNUID|CODE|SEVERITY|CURDEF|BANKID|ACCTID|ACCTTYPE|DTSTART|DTEND|TRNTYPE|DTPOSTED|TRNAMT|FITID|MEMO)>/g, '');
    assert.equal(parseOfx(document(version, omitted)).rows[0].problem, null);
    assert.equal(parse('MEMO', 'A\r\nB', version).rows[0].description, 'A\r\nB');
    for (const invalid of ['&#-1;', '&#x;', '&#49', '&#x110000;']) assert.throws(() => parse('FITID', invalid, version), /Entidade/);
  }
});
test('S3 XML: FITIDs distintos mantêm multiplicidade; equivalência real continua detectada', () => {
  const trn = /<STMTTRN>[\s\S]*?<\/STMTTRN>/.exec(body)![0];
  for (const version of ['203', '230']) {
    const rows = parseOfx(document(version, body.replace(trn, replaceField(trn, 'FITID', '1') + replaceField(trn, 'FITID', '&amp;#49;')))).rows;
    assert.deepEqual(rows.map(row => row.externalId), ['1', '&#49;']); assert.ok(rows.every(row => row.problem === null));
    const equivalent = body.replace(trn, replaceField(trn, 'FITID', '1') + replaceField(trn, 'FITID', '&#49;'));
    assert.match(parseOfx(document(version, equivalent)).rows[1].problem ?? '', /Repetição exata/);
    assert.throws(() => parseOfx(document(version, equivalent.replace('-50.00', '-49.00'))), /conteúdo divergente/);
  }
});
test('S3 XML: limite estrutural anterior à decodificação, texto externo e campo não consumido', () => {
  for (const count of [4095, 4096, 4097]) {
    const raw = '&amp;'.repeat(819) + 'x'.repeat(count - 4095);
    if (count <= 4096) assert.match(parse('FITID', raw).rows[0].problem ?? '', /300/);
    else assert.throws(() => parse('FITID', raw), /longo/);
  }
  assert.throws(() => parseOfx(document('230') + '&#32;'), /incompleto/);
  assert.throws(() => parseOfx(document('230', body.replace('</STMTRS>', '<UNUSED>&#0;</UNUSED></STMTRS>'))), /Entidade/);
});
test('S3 OFX: encoding explícito, 499/500/501 linhas e descrição combinada permanecem limitados', () => {
  const trn = /<STMTTRN>[\s\S]*?<\/STMTTRN>/.exec(body)![0];
  for (const version of ['102', '160', '203', '230']) {
    const literal = document(version, replaceField(body, 'FITID', 'é😀'));
    assert.equal(parseOfx(decodeStatement(new TextEncoder().encode(literal), 'utf-8')).rows[0].externalId, 'é😀');
    const latin = document(version, replaceField(body, 'FITID', 'é'));
    assert.equal(parseOfx(decodeStatement(Uint8Array.from(latin, character => character.charCodeAt(0)), 'windows-1252')).rows[0].externalId, 'é');
    for (const count of [499, 500, 501]) {
      const text = document(version, body.replace(trn, Array.from({ length: count }, (_, i) => replaceField(trn, 'FITID', String(i))).join('')));
      if (count <= 500) assert.ok(parseOfx(text).rows.every(row => row.problem === null));
      else assert.throws(() => parseOfx(text), /500/);
    }
    const combined = replaceField(body, 'MEMO', '&#233;'.repeat(150)).replace('</STMTTRN>', `<NAME>${'&#233;'.repeat(150)}</NAME></STMTTRN>`);
    assert.ok(parseOfx(document(version, combined)).rows[0].problem);
  }
});
