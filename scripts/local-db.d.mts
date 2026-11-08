// Minimal structural surface for Node-only TypeScript test fixtures.
// Runtime destination validation remains exclusively in local-db.mjs.
export interface LocalDatabase {
 query(sql:string,values?:unknown[]):Promise<{rows:Record<string,unknown>[]}>;
 end():Promise<void>;
}
export function connect():Promise<LocalDatabase>;
