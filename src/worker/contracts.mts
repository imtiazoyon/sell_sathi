// Narrow untrusted JSON at Worker module boundaries; no authorization is
// inferred from these shape helpers. Actual verified roles remain in routes.
export type JsonRecord=Record<string,unknown>;
export function record(value:unknown):JsonRecord|null{
 return value!==null&&typeof value==='object'&&!Array.isArray(value)?value as JsonRecord:null;
}
export const safeInt=(value:unknown,min:number,max:number):value is number=>
 typeof value==='number'&&Number.isSafeInteger(value)&&value>=min&&value<=max;
export const isUuid=(value:unknown):value is string=>
 typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
export interface JsonFetchResponse{status:number;ok:boolean;json():Promise<unknown>}
export type FetchLike=(url:string,init:RequestInit)=>Promise<JsonFetchResponse>;
