export interface LocalAuth {url:string;publicKey:string;adminKey:string}
export interface LocalTestUser {id:string;email:string;password:string}
export function readLocalAuth():Promise<LocalAuth>;
export function createLocalTestUser(auth:LocalAuth,email?:string,password?:string):Promise<LocalTestUser>;
