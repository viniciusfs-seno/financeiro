import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {buildExportPackage,verifyExportPackage,csvCell,canonicalJson} from '../src/privacy-export.ts';
const digest=async(s:string)=>createHash('sha256').update(s,'utf8').digest('hex');
const sample=()=>({format:'financeiro-personal-export',version:2,complete:true,actor_id:'A',identity:{id:'A'},
 json_document_encoding:'postgres-json-text',dataset_schema:{'public.journal_lines':{amount_minor:{postgres_type:'bigint',encoding:'decimal-string'},description:{postgres_type:'text',encoding:'native-json'}}},
 scope_ids:['space-A'],captured_at:'2030-01-01T00:00:00Z',currency:'BRL',money_encoding:'integer-centavo-string',rows:1,
 datasets:{'public.journal_lines':[{amount_minor:'9007199254740993',description:'=1+1'}]}});
test('M5 export exact centavos, JSONL/CSV and file hashes independently verified',async()=>{
 const p=await buildExportPackage(sample(),'A',digest);await verifyExportPackage(p,digest);
 assert.equal(p.files['public/journal_lines.jsonl'],'{"amount_minor":"9007199254740993","description":"=1+1"}\n');
 assert(p.files['public/journal_lines.csv'].includes('"\'=1+1"'));
 assert.equal(p.manifest.files.length,2);
});
test('M5 corrupted, missing, extra or duplicate file is refused',async()=>{
 for(const corrupt of [(p:Awaited<ReturnType<typeof buildExportPackage>>)=>{p.files['public/journal_lines.csv']+='x';},
  (p:Awaited<ReturnType<typeof buildExportPackage>>)=>{delete p.files['public/journal_lines.csv'];},
  (p:Awaited<ReturnType<typeof buildExportPackage>>)=>{p.files['extra']='x';},
  (p:Awaited<ReturnType<typeof buildExportPackage>>)=>{p.manifest.files.push(p.manifest.files[0]);}]){
  const p=await buildExportPackage(sample(),'A',digest);corrupt(p);await assert.rejects(verifyExportPackage(p,digest));
 }
});
test('M5 completeness and scope fail closed, rather than exporting a partial package',async()=>{
 for(const s of [{...sample(),complete:false},{...sample(),rows:2},{...sample(),actor_id:'B'},{...sample(),datasets:{}},
  {...sample(),datasets:{'../escape':[]}}])await assert.rejects(buildExportPackage(s,'A',digest));
});
test('M5 forbids secret keys, unsafe numbers and numeric monetary fields',()=>{
 for(const v of [{access_token:'secret'},{nested:{encrypted_password:'x'}},{n:9007199254740992},{amount_minor:100}])assert.throws(()=>canonicalJson(v));
 assert.equal(canonicalJson({amount_minor:'-9007199254740993'}),'{"amount_minor":"-9007199254740993"}');
});
test('M5 CSV protects formula prefixes, whitespace, quotes and line breaks',()=>{
 for(const value of ['=1+1','+1','-1','@SUM(A1)','  =1','\t=1','\r=1','\n=1','\uFEFF=1'])assert(csvCell(value).startsWith('"\''));
 assert.equal(csvCell('a"b'),'"a""b"');assert.equal(csvCell('ordinary'),'"ordinary"');
});
test('M5 verified personal identity without financial space can export own empty financial dataset',async()=>{
 const p=await buildExportPackage({...sample(),scope_ids:[],scope_kind:'personal',rows:0,datasets:{'public.accounts':[]},dataset_schema:{'public.accounts':{id:{postgres_type:'uuid',encoding:'native-json'}}}},'A',digest);
 assert.deepEqual(p.manifest.scope_ids,[]);await verifyExportPackage(p,digest);
 await assert.rejects(buildExportPackage({...sample(),scope_ids:[],scope_kind:'space'},'A',digest));
});
test('M5 independent verification refuses misleading counts, identity and CSV/JSONL disagreement',async()=>{
 for(const corrupt of [
  async(p:Awaited<ReturnType<typeof buildExportPackage>>)=>{p.manifest.files[0].rows=999;},
  async(p:Awaited<ReturnType<typeof buildExportPackage>>)=>{p.manifest.actor_id='B';},
  async(p:Awaited<ReturnType<typeof buildExportPackage>>)=>{p.files['public/journal_lines.csv']='"amount_minor"\r\n"1"\r\n';p.manifest.files.find(f=>f.path.endsWith('.csv'))!.sha256=await digest(p.files['public/journal_lines.csv']);},
 ]){const p=await buildExportPackage(sample(),'A',digest);await corrupt(p);await assert.rejects(verifyExportPackage(p,digest));}
});
test('M5 v2 preserves numeric tokens inside JSON documents as opaque exact text with a declared schema',async()=>{
 const document='{"amount_minor":9007199254740993,"optional":null}';
 const s=sample();const record={...s.datasets['public.journal_lines'][0],document};
 const p=await buildExportPackage({...s,datasets:{'public.journal_lines':[record]},dataset_schema:{'public.journal_lines':{...s.dataset_schema['public.journal_lines'],document:{postgres_type:'jsonb',encoding:'json-document-string'}}}},'A',digest);
 await verifyExportPackage(p,digest);assert(p.files['public/journal_lines.jsonl'].includes('9007199254740993'));assert(p.files['public/journal_lines.csv'].includes('9007199254740993'));
 await assert.rejects(buildExportPackage({...s,version:1},'A',digest));
});
