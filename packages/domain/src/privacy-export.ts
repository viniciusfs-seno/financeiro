// Transport container only. PostgreSQL remains the authority for scope/snapshot.
type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
type Digest = (utf8: string) => Promise<string>;
export interface ExportFile { path: string; media_type: string; rows: number; sha256: string }
export interface ExportPackage {
 manifest: { format: 'financeiro-export-container'; version: 2; actor_id: string; scope_ids: string[];
  captured_at: string; currency: 'BRL'; money_encoding: 'integer-centavo-string'; files: ExportFile[];
  complete: true; source: Json };
 files: Record<string, string>;
}
const sensitiveKeys = new Set(['access_token','refresh_token','encrypted_password','password','service_role_key','secret_key']);
export function canonicalJson(value: unknown): string {
 return encodeJson(value,[]);
}
function encodeJson(value:unknown,path:string[]):string{
 if(value===null || typeof value==='boolean' || typeof value==='string')return JSON.stringify(value);
 if(typeof value==='number'){if(!Number.isSafeInteger(value))throw Error('UNSAFE_JSON_NUMBER');return String(value);}
 if(Array.isArray(value))return '['+value.map((item,i)=>encodeJson(item,[...path,String(i)])).join(',')+']';
 if(typeof value!=='object' || Object.getPrototypeOf(value)!==Object.prototype)throw Error('INVALID_EXPORT_JSON');
 const o=value as Record<string,unknown>;
 return '{'+Object.keys(o).sort().map(key=>{
  if(sensitiveKeys.has(key))throw Error('FORBIDDEN_EXPORT_FIELD');
  const columnSchema=path[0]==='dataset_schema'||(path[0]==='manifest'&&path[1]==='source'&&path[2]==='dataset_schema');
  if(!columnSchema&&key.endsWith('_minor') && o[key]!==null && (typeof o[key]!=='string'|| !/^-?(0|[1-9]\d*)$/.test(o[key] as string)))throw Error('INVALID_EXPORT_MONEY');
  return JSON.stringify(key)+':'+encodeJson(o[key],[...path,key]);
 }).join(',')+'}';
}
export function csvCell(value: unknown): string {
 let s=typeof value==='string'?value:value===null?'':canonicalJson(value);
 // Spreadsheet engines may strip leading whitespace before recognizing formulae.
 if(/^[\s\uFEFF]*[=+@-]/u.test(s) || /^[\t\r\n]/.test(s))s="'"+s;
 return '"'+s.replaceAll('"','""')+'"';
}
const object=(v:unknown):Record<string,unknown>=>{
 if(!v||typeof v!=='object'||Array.isArray(v))throw Error('INVALID_EXPORT');return v as Record<string,unknown>;
};
export async function buildExportPackage(snapshot:unknown,actor:string,hash:Digest):Promise<ExportPackage>{
 const s=object(snapshot);canonicalJson(s);
 if(s.format!=='financeiro-personal-export'||s.version!==2||s.complete!==true||s.actor_id!==actor||s.currency!=='BRL'
  ||s.money_encoding!=='integer-centavo-string'||typeof s.captured_at!=='string'
  ||!Array.isArray(s.scope_ids)||(!s.scope_ids.length&&s.scope_kind!=='personal')||s.scope_ids.some(x=>typeof x!=='string')
  ||object(s.identity).id!==actor)throw Error('INVALID_EXPORT_SCOPE');
 const datasets=object(s.datasets),files:Record<string,string>={},descriptors:ExportFile[]=[];
 const schema=object(s.dataset_schema);
 if(s.json_document_encoding!=='postgres-json-text'||Object.keys(schema).sort().join(',')!==Object.keys(datasets).sort().join(','))throw Error('INVALID_EXPORT_SCHEMA');
 let rows=0;
 for(const name of Object.keys(datasets).sort()){
  if(!/^(public|private)\.[a-z_]+$/.test(name))throw Error('INVALID_EXPORT_PATH');
  const data=datasets[name];if(!Array.isArray(data))throw Error('INCOMPLETE_EXPORT');
  const records=data.map(object),fields=[...new Set(records.flatMap(x=>Object.keys(x)))].sort();
  const columns=object(schema[name]);
  for(const [column,value] of Object.entries(columns)){
   const meta=object(value);
   if(typeof meta.postgres_type!=='string'||!['native-json','decimal-string','json-document-string'].includes(meta.encoding as string))throw Error('INVALID_EXPORT_SCHEMA');
   for(const row of records){
    if(!Object.hasOwn(row,column))throw Error('INCOMPLETE_EXPORT');
    // JSON documents remain opaque strings. Parsing their numeric tokens as
    // JavaScript Number would corrupt exact monetary/historical values.
    if(row[column]!==null&&meta.encoding!=='native-json'&&typeof row[column]!=='string')throw Error('INVALID_EXPORT_ENCODING');
   }
  }
  if(fields.some(field=>!Object.hasOwn(columns,field)))throw Error('INVALID_EXPORT_SCHEMA');
  const base=name.replace('.','/');
  for(const [extension,media,content] of [
   ['jsonl','application/x-ndjson',records.map(canonicalJson).join('\n')+(records.length?'\n':'')],
   ['csv','text/csv',fields.length?[fields.map(csvCell).join(','),...records.map(r=>fields.map(k=>csvCell(r[k]??null)).join(','))].join('\r\n')+'\r\n':''],
  ]){
   const path=base+'.'+extension;files[path]=content;
   const sha256=await hash(content);if(!/^[a-f0-9]{64}$/.test(sha256))throw Error('INVALID_DIGEST');
   descriptors.push({path,media_type:media,rows:records.length,sha256});
  }
  rows+=records.length;
 }
 if(!Object.keys(datasets).length || !Number.isSafeInteger(s.rows) || rows!==s.rows)throw Error('INCOMPLETE_EXPORT');
 const {datasets:_datasets,...source}=s;void _datasets;
 return {manifest:{format:'financeiro-export-container',version:2,actor_id:actor,scope_ids:s.scope_ids as string[],
  captured_at:s.captured_at,currency:'BRL',money_encoding:'integer-centavo-string',files:descriptors,complete:true,source:source as Json},files};
}
export async function verifyExportPackage(value:unknown,hash:Digest):Promise<void>{
 const p=object(value),m=object(p.manifest),files=object(p.files);
 if(m.format!=='financeiro-export-container'||m.version!==2||m.complete!==true||!Array.isArray(m.files))throw Error('INVALID_EXPORT');
 const paths=new Set<string>();
 for(const item of m.files){const f=object(item);
  if(typeof f.path!=='string'||! /^(public|private)\/[a-z_]+\.(jsonl|csv)$/.test(f.path)||paths.has(f.path)
   ||typeof files[f.path]!=='string'||await hash(files[f.path] as string)!==f.sha256)throw Error('EXPORT_INTEGRITY_FAILURE');
  paths.add(f.path);
 }
 if(paths.size!==Object.keys(files).length||paths.size===0)throw Error('EXPORT_INTEGRITY_FAILURE');
 // File hashes alone do not establish that counts, scope and CSV describe
 // the same canonical JSONL facts. Rebuild the expected container independently.
 const datasets:Record<string,unknown>={};
 for(const path of paths){
  if(!path.endsWith('.jsonl'))continue;
  const content=files[path] as string;
  datasets[path.slice(0,-6).replace('/','.')]=content===''?[]:content.trimEnd().split('\n').map(line=>JSON.parse(line));
 }
 if(typeof m.actor_id!=='string')throw Error('EXPORT_INTEGRITY_FAILURE');
 const expected=await buildExportPackage({...object(m.source),datasets},m.actor_id,hash);
 if(canonicalJson(expected)!==canonicalJson(p))throw Error('EXPORT_INTEGRITY_FAILURE');
}
