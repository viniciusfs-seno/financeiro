import { parseCivilDate, type ISODate } from './index.ts';

export const IMPORT_VERSION = 's3:1';
export const IMPORT_LIMITS = { bytes: 2 * 1024 * 1024, records: 10000, rows: 500, columns: 64, field: 4096, depth: 32 } as const;
export interface ImportRow { ordinal: number; date: ISODate | null; amount: bigint | null; description: string; externalId: string | null; problem: string | null; }
export interface Statement { rows: ImportRow[]; source: string | null; currency: 'BRL'; parser: string; }
export interface CsvMapping { delimiter: ';' | ',' | '\t'; header: number; date: number; description: number; amount?: number; credit?: number; debit?: number; id?: number; decimal: ',' | '.'; dateFormat: 'br' | 'iso'; invert: boolean; }
const fail = (message: string): never => { throw new Error(message); };
// PostgreSQL char_length counts Unicode code points, not UTF-16 code units.
function externalIdentifierProblem(value:string|null):string|null {
  if(value?.includes('\u0000'))return 'Identificador externo contém caractere não suportado.';
  return value!==null&&[...value].length>300?'Identificador externo maior que 300 caracteres.':null;
}
export function decodeStatement(bytes: Uint8Array, encoding: 'utf-8' | 'windows-1252'): string {
  if (!bytes.length || bytes.length > IMPORT_LIMITS.bytes) fail('Arquivo vazio ou maior que 2 MiB.');
  try { return new TextDecoder(encoding, { fatal: true }).decode(bytes).replace(/^\uFEFF/, ''); }
  catch { return fail('Encoding inválido. Confira UTF-8 ou selecione Windows-1252 explicitamente.'); }
}
export function parseImportMoney(raw: string, decimal: ',' | '.'): bigint {
  // Some banks write a space after the sign ("- 1.955,43").
  const value = raw.trim().replace(/^([+-]?)\s*R\$\s*/, '$1').replace(/^([+-])\s+/, '$1');
  const pattern = decimal === ',' ? /^[+-]?(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/ : /^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/;
  if (!pattern.test(value)) fail('Valor inválido para o separador decimal selecionado.');
  const negative = value.startsWith('-');
  const [whole, fraction = ''] = value.replace(/^[+-]/, '').split(decimal);
  const amount = BigInt(whole.replace(/[.,]/g, '')) * 100n + BigInt(fraction.padEnd(2, '0'));
  if (amount > 900000000000000n) fail('Valor excede o limite monetário.');
  return negative ? -amount : amount;
}
export function importDate(value: string, format: 'br' | 'iso' | 'ofx'): ISODate {
  let date = value.trim();
  if (format === 'br') {
    if (!/^\d{2}\/\d{2}\/\d{4}$/.test(date)) fail('Data deve usar dd/mm/aaaa.');
    date = `${date.slice(6)}-${date.slice(3, 5)}-${date.slice(0, 2)}`;
  } else if (format === 'ofx') {
    if (!/^\d{8}(?:\d{6}(?:\.\d{1,3})?(?:\[[+-]?\d{1,2}(?:\.\d+)?(?::[A-Za-z]+)?\])?)?$/.test(date)) fail('Data OFX inválida.');
    if (date.length > 8 && (+date.slice(8, 10) > 23 || +date.slice(10, 12) > 59 || +date.slice(12, 14) > 59)) fail('Hora OFX inválida.');
    date = `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}`;
  }
  parseCivilDate(date); return date as ISODate;
}
export function readCsv(text: string, delimiter: CsvMapping['delimiter']): string[][] {
  if (new TextEncoder().encode(text).length > IMPORT_LIMITS.bytes) fail('Arquivo maior que 2 MiB.');
  const result: string[][] = []; let row: string[] = [], field = '', state: 'plain' | 'quoted' | 'closed' = 'plain';
  const pushField = () => { row.push(field); field = ''; if (row.length > IMPORT_LIMITS.columns) fail('Mais de 64 colunas.'); };
  const pushRow = () => { pushField(); result.push(row); row = []; if (result.length > IMPORT_LIMITS.records) fail('Mais de 10000 registros.'); };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (state === 'quoted') {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') state = 'closed'; else field += c;
    } else if (c === delimiter) { pushField(); state = 'plain'; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; pushRow(); state = 'plain'; }
    else if (c === '"' && state === 'plain' && field === '') state = 'quoted';
    else { if (state === 'closed' || c === '"') fail('Aspas CSV inválidas.'); field += c; }
    if (field.length > IMPORT_LIMITS.field) fail('Campo maior que 4096 caracteres.');
  }
  if (state === 'quoted') fail('Arquivo CSV truncado: aspas não fechadas.');
  if (field || row.length || state === 'closed') pushRow();
  if (!result.length) fail('CSV vazio.'); return result;
}
export function parseCsv(text: string, mapping: CsvMapping): Statement {
  const records = readCsv(text, mapping.delimiter);
  const indexes = [mapping.date, mapping.description, mapping.amount, mapping.credit, mapping.debit, mapping.id].filter((n): n is number => n !== undefined);
  if (!Number.isInteger(mapping.date) || !Number.isInteger(mapping.description) || !Number.isInteger(mapping.header) || mapping.header < 0 || mapping.header >= records.length || indexes.some(n => !Number.isInteger(n) || n < 0 || n >= 64)
    || new Set(indexes).size !== indexes.length || (mapping.amount === undefined ? mapping.credit === undefined || mapping.debit === undefined : mapping.credit !== undefined || mapping.debit !== undefined)) fail('Mapeamento inválido.');
  const header = records[mapping.header];
  const rows: ImportRow[] = [];
  records.slice(mapping.header + 1).forEach((cells, i) => {
    if (cells.every(v => !v.trim())) return;
    const ordinal = mapping.header + i + 2;
    if (cells.length === header.length && cells.every((v, k) => v === header[k])) return;
    let date: ISODate | null = null, amount: bigint | null = null, problem: string | null = null;
    const description = (cells[mapping.description] ?? '').trim();
    const externalId = mapping.id === undefined ? null : cells[mapping.id]?.trim() || null;
    try {
      if (cells.length !== header.length || indexes.some(n => n >= cells.length)) fail('Número de colunas incompatível.');
      date = importDate(cells[mapping.date], mapping.dateFormat);
      if (mapping.amount !== undefined) amount = parseImportMoney(cells[mapping.amount], mapping.decimal);
      else {
        const credit = cells[mapping.credit!].trim() ? parseImportMoney(cells[mapping.credit!], mapping.decimal) : 0n;
        const debit = cells[mapping.debit!].trim() ? parseImportMoney(cells[mapping.debit!], mapping.decimal) : 0n;
        if (credit < 0n || debit < 0n || (credit && debit)) fail('Crédito/débito ambíguo.'); amount = credit - debit;
      }
      if (mapping.invert) amount = -amount;
      if (!amount) fail('Valor zero não é movimentação.');
      if ([...description].length > 300) fail('Descrição maior que 300 caracteres.');
      if (description.includes('\u0000')) fail('Descrição contém caractere não suportado.');
      const idProblem=externalIdentifierProblem(externalId);if(idProblem)fail(idProblem);
    } catch (error) { problem = (error as Error).message; }
    rows.push({ ordinal, date, amount, description, externalId, problem });
  });
  if (!rows.length || rows.length > IMPORT_LIMITS.rows) fail('Use um extrato com 1 a 500 movimentações.');
  return { rows, source: null, currency: 'BRL', parser: `${IMPORT_VERSION}:csv` };
}

// Decode original text only: replacement output is never scanned for another reference.
function decodeOfxText(raw: string, xml: boolean): string {
  if (/&#(?!(?:\d+|x[\da-fA-F]+);)/.test(raw)) fail('Entidade numérica OFX inválida.');
  const named: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  const text = (xml ? raw.replace(/\r\n?/g, '\n') : raw).replace(/&(amp|lt|gt|quot|apos|#x[\da-fA-F]+|#\d+);/g, (_, reference: string) => {
    if (!reference.startsWith('#')) return named[reference];
    const code = reference.startsWith('#x') ? Number.parseInt(reference.slice(2), 16) : Number(reference.slice(1));
    if (code <= 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) fail('Entidade OFX inválida.');
    return String.fromCodePoint(code);
  });
  for (const character of text) {
    const code = character.codePointAt(0)!;
    if (code === 0 || (code >= 0xd800 && code <= 0xdfff) || (xml && ((code < 0x20 && ![9, 10, 13].includes(code)) || code === 0xfffe || code === 0xffff))) fail('Entidade ou caractere Unicode inválido no OFX.');
  }
  return text;
}
interface Tag { name: string; children: Tag[]; value: string; rawLength: number; layoutLength: number; }
// Bounded tokenizer. SGML permits omitted scalar end tags, never aggregate repair.
function ofxTree(text: string, sgml: boolean): Tag {
  if (/<!|<\s*xi:/i.test(text) || text.includes(String.fromCharCode(0))) fail('Declarações, entidades externas ou conteúdo inválido no OFX.');
  const root: Tag = { name: 'ROOT', children: [], value: '', rawLength: 0, layoutLength: 0 }, stack = [root];
  const aggregates = new Set(['OFX','SIGNONMSGSRSV1','SONRS','STATUS','FI','BANKMSGSRSV1','STMTTRNRS','STMTRS','BANKACCTFROM','BANKTRANLIST','STMTTRN','LEDGERBAL','AVAILBAL','BANKTRANLISTP','STMTTRNP','BALLIST','BAL']);
  const tokens = text.matchAll(/<([^>]+)>|([^<]+)/g); let end = 0, count = 0;
  for (const match of tokens) {
    if (match.index !== end) fail('OFX truncado.'); end = match.index + match[0].length;
    if (++count > 200000) fail('OFX complexo demais.');
    if (match[1] !== undefined) {
      const token = match[1];
      if (token.startsWith('?')) { if (!/^\?(?:xml|OFX)\b[\s\S]*\?$/i.test(token)) fail('Instrução XML inválida.'); continue; }
      if (!/^\/?[A-Z][A-Z0-9]*$/.test(token)) fail('Tag OFX não suportada.');
      const closing = token.startsWith('/'), name = token.replace(/^\//, '');
      if (sgml && stack.length > 1 && !aggregates.has(stack.at(-1)!.name) && (!closing || stack.at(-1)!.name !== name)) {
        const scalar = stack.pop()!;
        // Only omitted SGML endings move literal newline/indentation out of a scalar.
        if (scalar.layoutLength) scalar.value = scalar.value.slice(0, -scalar.layoutLength);
      }
      if (closing) {
        if (stack.length === 1 || stack.at(-1)!.name !== name) fail('Fechamento OFX inválido.');
        if (stack.at(-1)!.rawLength > IMPORT_LIMITS.field) fail('Campo OFX longo demais.');
        stack.pop();
      } else {
        if (stack.at(-1) !== root && !aggregates.has(stack.at(-1)!.name)) fail('Campo OFX textual não pode conter tags.');
        const node = { name, children: [], value: '', rawLength: 0, layoutLength: 0 }; stack.at(-1)!.children.push(node); stack.push(node); if (stack.length > IMPORT_LIMITS.depth) fail('OFX profundo demais.');
      }
    } else {
      const current = stack.at(-1)!;
      if (current === root || aggregates.has(current.name)) {
        if (current === root && /[^ \t\r\n]/.test(match[2])) fail('OFX incompleto.');
        if (/[^ \t\r\n]/.test(match[2])) fail('Conteúdo estrutural OFX inesperado.');
        continue;
      }
      const suffix = /[\r\n][ \t\r\n]*$/.exec(match[2])?.[0].length ?? 0;
      current.layoutLength = current.layoutLength && !/[^ \t\r\n]/.test(match[2]) ? current.layoutLength + match[2].length : suffix;
      current.rawLength += match[2].length;
      if (current.rawLength - (sgml ? current.layoutLength : 0) > IMPORT_LIMITS.field) fail('Campo OFX longo demais.');
      current.value += decodeOfxText(match[2], !sgml);
    }
  }
  if (end !== text.length || stack.length !== 1 || root.children.length !== 1 || root.children[0].name !== 'OFX' || root.value.trim()) fail('OFX incompleto.');
  return root.children[0];
}
const all = (node: Tag, name: string): Tag[] => node.children.flatMap(c => c.name === name ? [c] : all(c, name));
function field(node: Tag, name: string): string {
  const nodes = node.children.filter(c => c.name === name); if (nodes.length > 1) fail('Campo OFX repetido.');
  if (nodes[0]?.children.length) fail('Campo OFX textual não pode conter tags.');
  return (nodes[0]?.value ?? '').trim();
}
export function parseOfx(text: string, statementIndex = 0): Statement {
  if (new TextEncoder().encode(text).length > IMPORT_LIMITS.bytes) fail('Arquivo maior que 2 MiB.');
  if (/<!|<\s*xi:/i.test(text)) fail('Declarações e entidades externas não são permitidas.');
  const start = text.indexOf('<OFX>'); if (start < 0) fail('Arquivo OFX sem raiz.');
  const header = text.slice(0, start), sgml = !header.includes('<?xml');
  const invalidHeader = sgml
    ? header.split(/\r\n|\r|\n/).some(line => /[^ \t]/.test(line) && !/^[ \t]*(?:OFXHEADER|DATA|VERSION|SECURITY|ENCODING|CHARSET|COMPRESSION|OLDFILEUID|NEWFILEUID):[^<>\r\n]*$/.test(line))
    : /[^ \t\r\n]/.test(header.replace(/<\?(?:xml|OFX)\b[^?]*\?>/g, ''));
  if (invalidHeader) fail('Conteúdo não reconhecido no cabeçalho OFX.');
  const version = sgml ? /(?:^|\r?\n)VERSION:(\d+)/.exec(header)?.[1] : /<\?OFX\s+[^?]*VERSION="(\d+)"/.exec(header)?.[1];
  if (!(sgml ? ['102','160'] : ['203','230']).includes(version ?? '')) fail('Versão OFX não homologada.');
  if (!sgml && /&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[\da-fA-F]+);)/.test(text)) fail('Entidade XML inválida.');
  const root = ofxTree(text.slice(start), sgml);
  if (all(root, 'CCSTMTRS').length || all(root, 'INVSTMTRS').length) fail('Use extrato bancário de conta de ativo em BRL.');
  for (const status of all(root, 'STATUS')) if (field(status, 'CODE') !== '0') fail('O extrato informa falha de processamento.');
  const statements = root.children.filter(n => n.name === 'BANKMSGSRSV1')
    .flatMap(n => n.children.filter(c => c.name === 'STMTTRNRS'))
    .flatMap(n => n.children.filter(c => c.name === 'STMTRS'));
  if (!Number.isInteger(statementIndex) || !statements[statementIndex]) fail('Selecione um extrato bancário existente.');
  const statement = statements[statementIndex]; if (field(statement, 'CURDEF') !== 'BRL') fail('Moeda diferente de BRL.');
  const accounts = statement.children.filter(n => n.name === 'BANKACCTFROM');
  if (accounts.length !== 1 || all(statement, 'BANKACCTFROM').length !== 1) fail('Conta bancária de origem ausente ou ambígua no extrato selecionado.');
  const account = accounts[0], accountType = field(account, 'ACCTTYPE');
  if (!['CHECKING','SAVINGS','MONEYMRKT'].includes(accountType) || account.children.some(n => n.name === 'ACCTTYPE' && n.children.length)) fail('Tipo de conta do extrato ausente ou não suportado. Aceitamos apenas conta corrente (CHECKING), poupança (SAVINGS) ou conta bancária MONEYMRKT.');
  const source = field(account, 'BANKID') && field(account, 'ACCTID') ? JSON.stringify([field(account, 'BANKID'), field(account, 'BRANCHID'), field(account, 'ACCTID'), accountType]) : null;
  const lists = statement.children.filter(n => n.name === 'BANKTRANLIST');
  if (lists.length !== 1) fail('Lista de movimentações bancárias ausente ou repetida.');
  const transactions = lists[0].children.filter(n => n.name === 'STMTTRN');
  if (transactions.length !== all(statement,'STMTTRN').length) fail('Movimentação fora da lista bancária.');
  if (!transactions.length || transactions.length > IMPORT_LIMITS.rows) fail('Use um extrato com 1 a 500 movimentações.');
  const rows = transactions.map((trn, i): ImportRow => {
    let date: ISODate | null = null, amount: bigint | null = null, problem: string | null = null;
    const description = [field(trn, 'NAME'), field(trn, 'MEMO')].filter(Boolean).join(' · ');
    const externalId = field(trn, 'FITID') || null;
    try {
      date = importDate(field(trn, 'DTPOSTED'), 'ofx');
      const rawAmount = field(trn, 'TRNAMT');
      if (!/^[+-]?\d+(?:\.\d{1,2})?$/.test(rawAmount)) fail('Valor OFX inválido. Use decimal com ponto, sem símbolo monetário ou separador de milhar.');
      amount = parseImportMoney(rawAmount, '.');
      if (!amount || [...description].length > 300) fail('Valor zero ou descrição longa.');
      const idProblem=externalIdentifierProblem(externalId);if(idProblem)fail(idProblem);
      if (field(trn, 'CORRECTFITID')) fail('Correção bancária exige revisão fora do importador.');
      const type = field(trn, 'TRNTYPE');
      if ((type === 'DEBIT' && amount > 0n) || (type === 'CREDIT' && amount < 0n)) fail('Sinal contradiz o tipo da transação.');
    } catch (error) { problem = (error as Error).message; }
    return { ordinal: i + 1, date, amount, description, externalId, problem };
  });
  if (source) {
    const identities = new Map<string, string>();
    // Invalid identifiers remain on review rows for explicit exclusion, never as usable identities.
    // Keep checking valid IDs even when a different field makes their row problematic.
    for (const row of rows) if (row.externalId && !externalIdentifierProblem(row.externalId)) {
      const content = JSON.stringify([row.date,row.amount?.toString(),row.description]);
      const existing = identities.get(row.externalId);
      if (existing !== undefined && existing !== content) fail('Identificador bancário repetido com conteúdo divergente. Revise o arquivo de origem.');
      if (existing !== undefined) row.problem = 'Repetição exata do identificador no arquivo. Exclua esta repetição com motivo.';
      identities.set(row.externalId,content);
    }
  }
  for (const pending of all(statement, 'STMTTRNP')) rows.push({ ordinal: rows.length + 1, date: null, amount: null, description: field(pending, 'NAME'), externalId: null, problem: 'Movimentação pendente não pode ser contabilizada.' });
  if (rows.length > IMPORT_LIMITS.rows) fail('Mais de 500 movimentações.');
  return { rows, source, currency: 'BRL', parser: `${IMPORT_VERSION}:ofx:${version}` };
}
export interface ClassificationRule { id: string; revision: string; direction: 'income' | 'expense'; operator: 'contains' | 'equals'; pattern: string; categoryId: string; priority: number; active: boolean; }
export const normalizeImportDescription = (value: string) => value.normalize('NFC').replace(/\s+/g, ' ').trim().toLocaleUpperCase('pt-BR');
export function suggestCategory(row: ImportRow, rules: readonly ClassificationRule[], activeCategories: ReadonlySet<string>): ClassificationRule | null {
  if (!row.amount || row.problem) return null;
  const description = normalizeImportDescription(row.description);
  return [...rules].filter(r => r.active && activeCategories.has(r.categoryId) && r.direction === (row.amount! > 0n ? 'income' : 'expense')
    && (r.operator === 'equals' ? description === normalizeImportDescription(r.pattern) : description.includes(normalizeImportDescription(r.pattern))))
    .sort((a, b) => a.priority - b.priority || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))[0] ?? null;
}
export interface DetectedStatement { kind: 'account' | 'card' | 'unknown'; format: 'csv' | 'ofx'; label: string; mapping?: CsvMapping; }
// Known bank exports, read from the first lines only. Unknown CSVs keep the manual column mapping.
export function detectStatementFormat(head: string): DetectedStatement {
  const text = head.replace(/^\uFEFF/, '');
  if (/<OFX>|^\s*OFXHEADER:|<\?OFX/i.test(text))
    return /<(CREDITCARDMSGSRSV1|CCSTMTRS)>/i.test(text) ? { kind: 'card', format: 'ofx', label: 'Fatura de cartão em OFX' } : { kind: 'account', format: 'ofx', label: 'Extrato bancário em OFX' };
  const first = text.split(/\r\n|\r|\n/, 1)[0].trim();
  if (first === 'Data,Valor,Identificador,Descrição')
    return { kind: 'account', format: 'csv', label: 'Extrato do Nubank em CSV', mapping: { delimiter: ',', header: 0, date: 0, amount: 1, id: 2, description: 3, decimal: '.', dateFormat: 'br', invert: false } };
  if (first === 'date,title,amount')
    return { kind: 'card', format: 'csv', label: 'Fatura do Nubank em CSV', mapping: { delimiter: ',', header: 0, date: 0, description: 1, amount: 2, decimal: ',', dateFormat: 'iso', invert: true } };
  return { kind: 'unknown', format: 'csv', label: 'CSV' };
}

// Card bill lines, signed like a bank statement: purchases are negative.
export interface CardLine { key: string; kind: 'purchase' | 'payment' | 'refund' | 'other'; amount_minor: string; effective_on: ISODate; description: string; target?: string; }
export function parseCardStatement(text: string): CardLine[] {
  const detected = detectStatementFormat(text.slice(0, 8192));
  if (detected.kind !== 'card') fail('Este arquivo não é uma fatura de cartão reconhecida.');
  let rows: { date: ISODate; amount: bigint; description: string }[];
  if (detected.format === 'csv') {
    rows = parseCsv(text, detected.mapping!).rows.map(r => {
      if (r.problem || r.date === null || r.amount === null) return fail(`Linha ${r.ordinal}: ${r.problem ?? 'incompleta'}`);
      return { date: r.date, amount: r.amount, description: r.description };
    });
  } else {
    rows = [...text.matchAll(/<STMTTRN>([\s\S]*?)(?=<\/STMTTRN>|<STMTTRN>|<\/BANKTRANLIST>)/gi)].map(([, block], i) => {
      const field = (name: string) => new RegExp(`<${name}>([^<\r\n]*)`, 'i').exec(block)?.[1].trim() ?? '';
      const raw = field('TRNAMT');
      if (!raw) fail(`Lançamento ${i + 1}: valor ausente.`);
      return { date: importDate(field('DTPOSTED'), 'ofx'), amount: parseImportMoney(raw, '.'), description: field('MEMO') || field('NAME') };
    });
  }
  if (!rows.length) fail('Fatura sem lançamentos.');
  if (rows.length > IMPORT_LIMITS.rows) fail('Mais de 500 lançamentos.');
  const seen = new Map<string, number>();
  return rows.map(({ date, amount, description }) => {
    if (amount === 0n) fail('Lançamento com valor zero.');
    const text = description.normalize('NFC').replace(/\s+/g, ' ').trim().slice(0, 300) || 'Sem descrição';
    const minor = (amount < 0n ? -amount : amount).toString();
    // Same date, value and description in one bill are told apart by their order, as in S3.
    const base = `${date}|${minor}|${normalizeImportDescription(text)}`;
    const n = (seen.get(base) ?? 0) + 1; seen.set(base, n);
    // Nubank writes: Estorno de "Loja" (motivo). Other banks may omit the quotes.
    const refund = /^estorno de\s+(?:"([^"]+)"|(.+))/i.exec(text);
    const kind = amount < 0n ? 'purchase' : /^pagamento recebido/i.test(text) ? 'payment' : refund ? 'refund' : 'other';
    return { key: `${base}|${n}`, kind, amount_minor: minor, effective_on: date, description: text, ...(refund && kind === 'refund' ? { target: (refund[1] ?? refund[2]).trim() } : {}) };
  });
}
