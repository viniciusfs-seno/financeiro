// Deterministic synthetic statements shared by parser and real-worker regressions.
export type OfxProfile = '102' | '160' | '203' | '230';
export function ofxStatement(version: OfxProfile, count = 500): string {
  const transactions = Array.from({ length: count }, (_, i) => {
    const cents = i + 1, incoming = i % 2 === 0;
    const amount = `${incoming ? '' : '-'}${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}`;
    return `<STMTTRN><TRNTYPE>${incoming ? 'CREDIT' : 'DEBIT'}</TRNTYPE><DTPOSTED>20200102</DTPOSTED><TRNAMT>${amount}</TRNAMT><FITID>FICTICIO-${String(cents).padStart(4, '0')}</FITID><NAME>Fato fictício ${cents}</NAME><MEMO>Pix &amp; referência</MEMO></STMTTRN>`;
  }).join('');
  const header = ['102', '160'].includes(version) ? `OFXHEADER:100\nVERSION:${version}\n` : `<?xml version="1.0"?><?OFX VERSION="${version}"?>`;
  return header + `<OFX><BANKMSGSRSV1><STMTTRNRS><STATUS><CODE>0</CODE></STATUS><STMTRS><CURDEF>BRL</CURDEF><BANKACCTFROM><BANKID>000-FICTICIO</BANKID><BRANCHID>001</BRANCHID><ACCTID>ATIVO-FICTICIO</ACCTID><ACCTTYPE>CHECKING</ACCTTYPE></BANKACCTFROM><BANKTRANLIST>${transactions}</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;
}
export function formatOfx(text: string, indent = '          ', eol = '\n', nested = false, omitScalarEnds = false): string {
  const start = text.indexOf('<OFX>'), header = text.slice(0, start);
  const content = text.slice(start);
  const aggregates = new Set(['OFX', 'BANKMSGSRSV1', 'STMTTRNRS', 'STATUS', 'STMTRS', 'BANKACCTFROM', 'BANKTRANLIST', 'STMTTRN']);
  let depth = 0;
  const formatted = content.replace(/(<\/?([A-Z][A-Z0-9]*)>)/g, (tag, _: string, name: string, offset: number) => {
    if (tag.startsWith('</')) { if (!aggregates.has(name)) return tag; depth--; return eol + indent.repeat(nested ? depth : 1) + tag; }
    const whitespace = eol + indent.repeat(nested ? depth : 1);
    if (aggregates.has(name)) depth++;
    return (offset ? whitespace : '') + tag;
  });
  return header + (omitScalarEnds ? formatted.replace(/<\/(?:CODE|CURDEF|BANKID|BRANCHID|ACCTID|ACCTTYPE|TRNTYPE|DTPOSTED|TRNAMT|FITID|NAME|MEMO)>/g, '') : formatted);
}
