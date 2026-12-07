import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decodeStatement, importDate, parseImportMoney, readCsv, parseCsv, parseOfx, suggestCategory, detectStatementFormat, parseCardStatement, type CsvMapping } from '../src/imports.ts';

const mapping: CsvMapping = { delimiter: ';', header: 0, date: 0, description: 1, amount: 2, decimal: ',', dateFormat: 'br', invert: false };

test('S3 auditoria: bytes, campo, colunas e registros imediatamente abaixo/no/acima do limite',()=>{
 for(const delta of [-1,0,1]){
  const bytes=new Uint8Array(2097152+delta).fill(65);
  if(delta<=0)assert.equal(decodeStatement(bytes,'utf-8').length,bytes.length);else assert.throws(()=>decodeStatement(bytes,'utf-8'));
  const field='x'.repeat(4096+delta),columns=Array(64+delta).fill('x').join(';'),records='\n'.repeat(10000+delta);
  if(delta<=0){assert.equal(readCsv(field,';')[0][0].length,field.length);assert.equal(readCsv(columns,';')[0].length,64+delta);assert.equal(readCsv(records,';').length,10000+delta);}
  else for(const value of [field,columns,records])assert.throws(()=>readCsv(value,';'));
 }
});
test('S3 auditoria: 499/500/501 ocorrências, centavos e texto Unicode 299/300/301',()=>{
 for(const delta of [-1,0,1]){
  const csv='Data;Descrição;Valor\n'+Array(500+delta).fill('02/01/2020;Pix legítimo;-1,00').join('\n');
  if(delta<=0)assert.equal(parseCsv(csv,mapping).rows.length,500+delta);else assert.throws(()=>parseCsv(csv,mapping));
  const amount=900000000000000n+BigInt(delta),raw=(amount/100n).toString()+','+(amount%100n).toString().padStart(2,'0');
  if(delta<=0)assert.equal(parseImportMoney(raw,','),amount);else assert.throws(()=>parseImportMoney(raw,','));
  const parsed=parseCsv(`Data;Descrição;Valor;ID\n02/01/2020;${'😀'.repeat(300+delta)};-1,00;${'é'.repeat(300+delta)}`,{...mapping,id:3}).rows[0];
  if(delta<=0)assert.equal(parsed.problem,null);else assert.ok(parsed.problem);
 }
});
test('S3 CSV: aspas, separadores, multiline e dois Pix iguais conservam multiplicidade', () => {
  const result = parseCsv('Data;Descrição;Valor\r\n02/01/2020;"Pix; mercado";-50,00\r\n02/01/2020;"Pix; mercado";-50,00', mapping);
  assert.equal(result.rows.length, 2); assert.equal(result.rows[0].amount, -5000n); assert.equal(result.rows[0].description, 'Pix; mercado');
  assert.deepEqual(readCsv('a,b\n"x\ny","a""b"', ','), [['a','b'],['x\ny','a"b']]);
  assert.deepEqual(readCsv('a\tb\r\nx\ty','\t'),[['a','b'],['x','y']]);
  assert.equal(parseCsv('Data;Descrição;Valor\n02/01/2020;Pix;-50,00\nData;Descrição;Valor\n02/01/2020;Pix;-50,00',mapping).rows.length,2);
  assert.throws(() => readCsv('a;"ab', ';')); assert.throws(() => readCsv('"a"x;b', ';'));
});
test('S3 CSV: mapping, crédito/débito, inversão, rodapé e erros não desaparecem', () => {
  const result = parseCsv('Relatório fictício\nData;Descrição;Crédito;Débito\n02/01/2020;Entrada;25,01;\n02/01/2020;Ambígua;1;1\nSaldo;Final;;', { ...mapping, header: 1, amount: undefined, credit: 2, debit: 3, invert: true });
  assert.equal(result.rows[0].amount, -2501n); assert.ok(result.rows[1].problem); assert.ok(result.rows[2].problem);
  assert.throws(() => parseCsv('a;b;c\n1;x;2', { ...mapping, date: 1 }));
});
test('S3 normalização: centavos, limite, sinais, datas e encoding estritos', () => {
  assert.equal(parseImportMoney('9.000.000.000.000,00', ','), 900000000000000n);
  assert.equal(parseImportMoney('-1,234.56', '.'), -123456n);
  for (const value of ['1.234,567','NaN','1e3','1,2,3']) assert.throws(() => parseImportMoney(value, ','));
  assert.equal(importDate('20200229123000[-3:BRT]', 'ofx'), '2020-02-29');
  for (const value of ['31/02/2020','01/01/20']) assert.throws(() => importDate(value, 'br'));
  assert.throws(() => importDate('20200101240000', 'ofx'));
  assert.equal(decodeStatement(new Uint8Array([0xe7]), 'windows-1252'), 'ç');
  assert.equal(decodeStatement(new Uint8Array([0xef,0xbb,0xbf,0x41]),'utf-8'),'A');
  assert.throws(() => decodeStatement(new Uint8Array([0xe7]), 'utf-8'));
  assert.throws(() => decodeStatement(new Uint8Array(2097153), 'utf-8'));
});
const transaction = '<STMTTRN><TRNTYPE>DEBIT</TRNTYPE><DTPOSTED>20200102</DTPOSTED><TRNAMT>-50.00</TRNAMT><FITID>001</FITID><MEMO>Pix fictício &amp; teste</MEMO></STMTTRN>';
const body = (tx = transaction) => `<OFX><BANKMSGSRSV1><STMTTRNRS><STATUS><CODE>0</CODE></STATUS><STMTRS><CURDEF>BRL</CURDEF><BANKACCTFROM><BANKID>000</BANKID><ACCTID>FICTICIA</ACCTID><ACCTTYPE>CHECKING</ACCTTYPE></BANKACCTFROM><BANKTRANLIST>${tx}</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;
test('S3 OFX: perfis 102/160 SGML e 203/230 XML sem entidades externas', () => {
  assert.equal(parseOfx(readFileSync(new URL('./fixtures/s3-extrato-ficticio.ofx',import.meta.url),'utf8')).rows[0].amount,-5000n);
  for (const version of ['102','160','203','230']) {
    const sgml = ['102','160'].includes(version);
    const text = sgml ? `OFXHEADER:100\nVERSION:${version}\n${body().replace(/<\/(?:TRNTYPE|DTPOSTED|TRNAMT|FITID|MEMO|CODE|CURDEF|BANKID|ACCTID|ACCTTYPE)>/g, '')}` : `<?xml version="1.0"?><?OFX OFXHEADER="200" VERSION="${version}"?>${body()}`;
    const result = parseOfx(text); assert.equal(result.rows[0].amount, -5000n); assert.equal(result.rows[0].externalId, '001'); assert.ok(result.source); assert.equal(result.rows[0].problem, null);
  }
  assert.throws(() => parseOfx('OFXHEADER:100\nVERSION:102\n' + body().slice(0, -6)));
  assert.throws(() => parseOfx('OFXHEADER:100\nVERSION:102\n' + body().replace('<OFX>', '<OFX><!ENTITY bad SYSTEM="file:///private">')));
});
test('S3 OFX: FITID opcional, correções e sinal contraditório são visíveis', () => {
  const prefix = 'OFXHEADER:100\nVERSION:102\n';
  assert.equal(parseOfx(prefix + body(transaction.replace('<FITID>001</FITID>', ''))).rows[0].externalId, null);
  assert.ok(parseOfx(prefix + body(transaction.replace('-50.00','50.00'))).rows[0].problem);
  assert.ok(parseOfx(prefix + body(transaction.replace('</STMTTRN>','<CORRECTFITID>old</CORRECTFITID></STMTTRN>'))).rows[0].problem);
});
test('S3 regras: prioridade/UUID determinísticos, arquivo não executa conteúdo e categoria arquivada não sugere', () => {
  const row = parseCsv('Data;Descrição;Valor\n02/01/2020;mp *academia;-50,00', mapping).rows[0];
  const rule = { id: 'b', revision: '1', direction: 'expense' as const, operator: 'contains' as const, pattern: 'MP *ACADEMIA', categoryId: 'cat', priority: 1, active: true };
  assert.equal(suggestCategory(row, [rule, { ...rule, id: 'a' }], new Set(['cat']))?.id, 'a');
  assert.equal(suggestCategory(row, [rule], new Set()), null);
});

test('S3 limites: 500 linhas aceitas, 501 recusadas, colunas e campo limitados',()=>{
  const text='Data;Descrição;Valor\n'+Array.from({length:500},()=> '02/01/2020;Teste;-0,01').join('\n');
  assert.equal(parseCsv(text,mapping).rows.length,500);
  assert.throws(()=>parseCsv(text+'\n02/01/2020;Extra;-0,01',mapping));
  assert.throws(()=>readCsv(Array(65).fill('x').join(';'),';'));
  assert.throws(()=>readCsv('x'.repeat(4097),';'));
  assert.throws(()=>readCsv(Array(10001).fill('a').join('\n'),';'));
});
test('S3 OFX: múltiplas contas exigem índice, saldo não posta, pendente não vira realizado',()=>{
 const prefix='OFXHEADER:100\nVERSION:102\n';
 const pending=body().replace('</STMTRS>','<BANKTRANLISTP><STMTTRNP><NAME>Pendente</NAME></STMTTRNP></BANKTRANLISTP><LEDGERBAL><BALAMT>1000.00</BALAMT></LEDGERBAL></STMTRS>');
 const parsed=parseOfx(prefix+pending);assert.equal(parsed.rows.length,2);assert.ok(parsed.rows[1].problem);assert.equal(parsed.rows[1].amount,null);
 const second=body().replace('Pix fictício','Outra conta').replace(/^<OFX>|<\/OFX>$/g,'');
 const multi=body().replace('</OFX>',second+'</OFX>');assert.match(parseOfx(prefix+multi,1).rows[0].description,/Outra conta/);
 assert.throws(()=>parseOfx(prefix+multi,2));
 assert.throws(()=>parseOfx(prefix+body().replace('<CURDEF>BRL','<CURDEF>USD')));
});
test('S3 OFX: ID forte repetido é exposto e ID divergente recusa o arquivo',()=>{
 const prefix='OFXHEADER:100\nVERSION:102\n';
 assert.match(parseOfx(prefix+body(transaction+transaction)).rows[1].problem??'',/Repetição/);
 assert.throws(()=>parseOfx(prefix+body(transaction+transaction.replace('-50.00','-49.00'))));
});
test('S3 XML: rejeita entidades desconhecidas e declaração fora da raiz',()=>{
 const prefix='<?xml version="1.0"?><?OFX VERSION="230"?>';
 assert.throws(()=>parseOfx(prefix+body().replace('&amp;','&unknown;')));
 assert.throws(()=>parseOfx(prefix+'<!DOCTYPE OFX>'+body()));
 assert.throws(()=>parseOfx(prefix+body().replace('</BANKTRANLIST>','')));
  assert.throws(()=>parseOfx(prefix+body().replace('<BANKTRANLIST>','').replace('</BANKTRANLIST>','')));
  assert.throws(()=>parseOfx(prefix+body().replace(/<\/?BANKMSGSRSV1>/g,'')));
});

const accountFixture = readFileSync(new URL('./fixtures/s3-extrato-ficticio.ofx',import.meta.url),'utf8');
const accountBody = accountFixture.slice(accountFixture.indexOf('<OFX>')).trim();
const accountTypeMessage = /Tipo de conta do extrato ausente ou não suportado\. Aceitamos apenas conta corrente \(CHECKING\), poupança \(SAVINGS\) ou conta bancária MONEYMRKT\./;
function accountProfile(version:string,content=accountBody){
 return ['102','160'].includes(version)
  ?`OFXHEADER:100\nVERSION:${version}\n${content.replace(/<\/(?:TRNUID|CODE|SEVERITY|CURDEF|BANKID|ACCTID|ACCTTYPE|DTSTART|DTEND|TRNTYPE|DTPOSTED|TRNAMT|FITID|MEMO)>/g,'')}`
  :`<?xml version="1.0"?><?OFX OFXHEADER="200" VERSION="${version}"?>${content}`;
}
for(const version of ['102','160','203','230']){
 test(`S3 D1 OFX ${version}: CHECKING, SAVINGS e MONEYMRKT aceitos sem alterar identidade ou centavos`,()=>{
  for(const type of ['CHECKING','SAVINGS','MONEYMRKT']){
   const parsed=parseOfx(accountProfile(version,accountBody.replace('CHECKING',type)));
   assert.equal(parsed.rows.length,1);assert.equal(parsed.rows[0].amount,-5000n);assert.equal(parsed.rows[0].problem,null);
   assert.equal(parsed.parser,`s3:1:ofx:${version}`);
   assert.deepEqual(JSON.parse(parsed.source!),['000-FICTICIO','','CONTA-FICTICIA',type]);
  }
 });
 test(`S3 D1 OFX ${version}: passivo, investimento, desconhecido e tipo ausente recusados`,()=>{
  for(const type of ['CREDITLINE','CD','CMA','CREDITCARD','LOAN','INVESTMENT','DESCONHECIDO','checking','',null]){
   const content=type===null?accountBody.replace('<ACCTTYPE>CHECKING</ACCTTYPE>',''):accountBody.replace('CHECKING',type);
   assert.throws(()=>parseOfx(accountProfile(version,content)),accountTypeMessage,`Tipo não homologado: ${type}`);
  }
 });
 test(`S3 D1 OFX ${version}: valida a conta do extrato selecionado, sem fallback ou ambiguidade`,()=>{
  const invalid=accountBody.replace('CHECKING','CREDITLINE').replace('CONTA-FICTICIA','PASSIVO-FICTICIO');
  const combine=(first:string,second:string)=>first.replace('</OFX>',second.replace(/^<OFX>|<\/OFX>$/g,'')+'</OFX>');
  for(const [content,validIndex] of [[combine(accountBody,invalid),0],[combine(invalid,accountBody),1]] as const){
   assert.equal(parseOfx(accountProfile(version,content),validIndex).rows[0].amount,-5000n);
   assert.throws(()=>parseOfx(accountProfile(version,content),1-validIndex),accountTypeMessage);
  }
  const account=/<BANKACCTFROM>[\s\S]*?<\/BANKACCTFROM>/.exec(accountBody)![0];
  for(const content of [accountBody.replace(account,''),accountBody.replace(account,account+account),
   accountBody.replace(account,`<BANKTRANLIST>${account}</BANKTRANLIST>`),
   accountBody.replace('</ACCTTYPE>','</ACCTTYPE><ACCTTYPE>CREDITLINE</ACCTTYPE>'),
   accountBody.replace('CHECKING</ACCTTYPE>','CHECKING<ACCTTYPE>CREDITLINE</ACCTTYPE></ACCTTYPE>')]){
   assert.throws(()=>parseOfx(accountProfile(version,content)));
  }
 });
}

const identifierMessage=/Identificador externo maior que 300 caracteres/;
const unicodeIds=['a'.repeat(300),'😀'.repeat(300),'e\u0301'.repeat(150)];
test('S3 P2 ID CSV: 300/301 caracteres Unicode, arquivo misto, isolado e ID opcional',()=>{
 for(const valid of unicodeIds){
  const invalid=valid+'x',csv=`Data;Descrição;Valor;ID\n02/01/2020;Inválida;-50,00;${invalid}\n02/01/2020;Válida;-25,00; ${valid} `;
  const parsed=parseCsv(csv,{...mapping,id:3});assert.equal(parsed.rows.length,2);
  assert.match(parsed.rows[0].problem??'',identifierMessage);assert.equal(parsed.rows[0].externalId,invalid);
  assert.equal(parsed.rows[0].date,'2020-01-02');assert.equal(parsed.rows[0].amount,-5000n);
  assert.equal(parsed.rows[1].problem,null);assert.equal(parsed.rows[1].externalId,valid);
  const isolated=parseCsv(csv.split('\n').slice(0,2).join('\n'),{...mapping,id:3});
  assert.equal(isolated.rows.length,1);assert.match(isolated.rows[0].problem??'',identifierMessage);
 }
 const absent=parseCsv('Data;Descrição;Valor\n02/01/2020;Sem ID;-1,00',mapping).rows[0];
 assert.equal(absent.externalId,null);assert.equal(absent.problem,null);
 assert.equal(parseCsv('Data;Descrição;Valor;ID\n02/01/2020;ID vazio;-1,00; ',{...mapping,id:3}).rows[0].externalId,null);
});
test('S3 P2 ID CSV: NUL em descrição ou ID é problema revisável, sem apagar o conteúdo',()=>{
 for(const [description,id] of [['Texto\u0000inválido','id-ficticio'],['Descrição válida','id\u0000inválido']]){
  const parsed=parseCsv(`Data;Descrição;Valor;ID\n02/01/2020;${description};-1,00;${id}\n02/01/2020;Válida;-2,00;ok`,{...mapping,id:3});
  assert.match(parsed.rows[0].problem??'',/caractere não suportado/);assert.equal(parsed.rows[0].description,description);assert.equal(parsed.rows[0].externalId,id);
  assert.equal(parsed.rows[0].amount,-100n);assert.equal(parsed.rows[1].problem,null);
 }
});
for(const version of ['102','160','203','230']){
 test(`S3 P2 ID OFX ${version}: 300/301 Unicode, misto e FITID ausente`,()=>{
  for(const valid of unicodeIds){
   const invalid=valid+'x',bad=transaction.replace('<FITID>001</FITID>',`<FITID>${invalid}</FITID>`),good=transaction.replace('<FITID>001</FITID>',`<FITID>${valid}</FITID>`).replace('-50.00','-25.00');
   const parsed=parseOfx(accountProfile(version,body(bad+good)));
   assert.match(parsed.rows[0].problem??'',identifierMessage);assert.equal(parsed.rows[0].externalId,invalid);
   assert.equal(parsed.rows[0].date,'2020-01-02');assert.equal(parsed.rows[0].amount,-5000n);
   assert.equal(parsed.rows[1].problem,null);assert.equal(parsed.rows[1].externalId,valid);
   assert.match(parseOfx(accountProfile(version,body(bad))).rows[0].problem??'',identifierMessage);
  }
  const absent=parseOfx(accountProfile(version,body(transaction.replace('<FITID>001</FITID>','')))).rows[0];
  assert.equal(absent.externalId,null);assert.equal(absent.problem,null);
 });
 test(`S3 P2 ID OFX ${version}: ID longo repetido não impede exclusão; colisão válida continua bloqueada`,()=>{
  const bad=transaction.replace('<FITID>001</FITID>',`<FITID>${'X'.repeat(301)}</FITID>`);
  for(const duplicate of [bad.replace('-50.00','-49.00'),bad]){
   const parsed=parseOfx(accountProfile(version,body(bad+duplicate+transaction)));
   assert.equal(parsed.rows.length,3);assert.match(parsed.rows[0].problem??'',identifierMessage);assert.match(parsed.rows[1].problem??'',identifierMessage);
   assert.equal(parsed.rows[2].problem,null);assert.equal(parsed.rows[0].externalId,'X'.repeat(301));
  }
  assert.throws(()=>parseOfx(accountProfile(version,body(transaction+transaction.replace('-50.00','-49.00')))),/conteúdo divergente/);
  assert.throws(()=>parseOfx(accountProfile(version,body(transaction+transaction.replace('Pix fictício','X'.repeat(301))))),/conteúdo divergente/);
 });
}
test('S3 fronteiras estáticas: descrição Unicode, data, valor e ordinal alinhados à RPC',()=>{
 const csv=(description:string,date='02/01/2020',amount='-1,00')=>`Data;Descrição;Valor\n${date};${description};${amount}`;
 assert.equal(parseCsv(csv('😀'.repeat(300)),mapping).rows[0].problem,null);
 assert.ok(parseCsv(csv('😀'.repeat(301)),mapping).rows[0].problem);
 assert.equal(parseCsv(csv(''),mapping).rows[0].description,'');
 for(const date of ['01/01/1899','01/01/10000','31/02/2020',''])assert.ok(parseCsv(csv('Data inválida',date),mapping).rows[0].problem);
 assert.equal(parseCsv(csv('Limite','02/01/2020','9000000000000,00'),mapping).rows[0].amount,900000000000000n);
 for(const amount of ['9000000000000,01','0,00','NaN',''])assert.ok(parseCsv(csv('Valor inválido','02/01/2020',amount),mapping).rows[0].problem);
 const last=['Data;Descrição;Valor',...Array(9998).fill(''),'02/01/2020;Última linha;-0,01'].join('\n');
 assert.equal(parseCsv(last,mapping).rows[0].ordinal,10000);assert.throws(()=>parseCsv(last+'\n02/01/2020;Extra;-0,01',mapping));
});

test('importação assistida: reconhece extrato e fatura do Nubank e mantém CSV desconhecido manual',()=>{
 const conta='﻿Data,Valor,Identificador,Descrição\n02/11/2026,15.80,0b6f0c0e-1111-4000-8000-000000000001,Transferência recebida pelo Pix - PESSOA FICTÍCIA\n03/11/2026,-1696.38,0b6f0c0e-1111-4000-8000-000000000002,Pagamento de fatura\n';
 const detected=detectStatementFormat(conta);assert.equal(detected.kind,'account');assert.equal(detected.format,'csv');
 const rows=parseCsv(conta.replace('﻿',''),detected.mapping!).rows;
 assert.deepEqual(rows.map(r=>[r.date,r.amount,r.externalId]),[['2026-11-02',1580n,'0b6f0c0e-1111-4000-8000-000000000001'],['2026-11-03',-169638n,'0b6f0c0e-1111-4000-8000-000000000002']]);
 const fatura='date,title,amount\n2026-12-02,Padaria Fictícia,"21,50"\n2026-12-03,Loja Fictícia - Parcela 2/3,"46,63"\n2026-12-03,Pagamento recebido,"- 1.955,43"\n';
 const card=detectStatementFormat(fatura);assert.equal(card.kind,'card');
 assert.deepEqual(parseCsv(fatura,card.mapping!).rows.map(r=>[r.date,r.amount,r.problem]),[['2026-12-02',-2150n,null],['2026-12-03',-4663n,null],['2026-12-03',195543n,null]]);
 assert.equal(detectStatementFormat('OFXHEADER:100\nDATA:OFXSGML\n<OFX><CREDITCARDMSGSRSV1><CCSTMTTRNRS>').kind,'card');
 assert.equal(detectStatementFormat('OFXHEADER:100\nDATA:OFXSGML\n<OFX><BANKMSGSRSV1>').kind,'account');
 assert.deepEqual(detectStatementFormat('data;historico;valor\n'),{kind:'unknown',format:'csv',label:'CSV'});
});

test('fatura de cartão: CSV e OFX geram as mesmas chaves, tipos e alvo do estorno',()=>{
 const csv='date,title,amount\n2026-11-03,Pagamento recebido,"- 1.955,43"\n2026-11-04,Mercado Fictício,"21,50"\n2026-11-04,Mercado Fictício,"21,50"\n'
  +'2026-11-05,Loja Fictícia - Parcela 2/3,"46,63"\n2026-11-06,"IOF de ""Serviço Fictício""","0,77"\n2026-11-07,"Estorno de ""Mercado Fictício"" (Compra cancelada)","- 21,50"\n2026-11-08,Crédito fictício,"- 5,00"\n';
 const tx=(d:string,a:string,m:string)=>`<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>${d}000000[-3:BRT]<TRNAMT>${a}<FITID>id-${d}-${a}<MEMO>${m}</STMTTRN>`;
 const ofx='OFXHEADER:100\nDATA:OFXSGML\n<OFX><CREDITCARDMSGSRSV1><CCSTMTTRNRS><CCSTMTRS><BANKTRANLIST>'
  +tx('20261103','1955.43','Pagamento recebido')+tx('20261104','-21.50','Mercado Fictício')+tx('20261104','-21.50','Mercado Fictício')
  +tx('20261105','-46.63','Loja Fictícia - Parcela 2/3')+tx('20261106','-0.77','IOF de "Serviço Fictício"')
  +tx('20261107','21.50','Estorno de "Mercado Fictício" (Compra cancelada)')+tx('20261108','5.00','Crédito fictício')+'</BANKTRANLIST></CCSTMTRS></CCSTMTTRNRS></CREDITCARDMSGSRSV1></OFX>';
 const a=parseCardStatement(csv),b=parseCardStatement(ofx);
 assert.deepEqual(b,a,'mesmo arquivo em CSV ou OFX não duplica');
 assert.deepEqual(a.map(l=>[l.kind,l.amount_minor]),[['payment','195543'],['purchase','2150'],['purchase','2150'],['purchase','4663'],['purchase','77'],['refund','2150'],['other','500']]);
 assert.notEqual(a[1].key,a[2].key,'compras iguais no mesmo dia são distintas pela ordem');
 assert.equal(a[5].target,'Mercado Fictício');
 assert.throws(()=>parseCardStatement('Data,Valor,Identificador,Descrição\n02/11/2026,15.80,x,Pix\n'),/não é uma fatura/);
});
