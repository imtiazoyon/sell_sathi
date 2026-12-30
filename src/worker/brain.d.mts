// Transitional boundary for the legacy JavaScript brain; its implementation
// is migrated independently. Only validated record arrays and typed messages
// cross the route adapter.
import type {JsonRecord} from './contracts.mjs';
export interface BrainSnapshot extends JsonRecord{products:JsonRecord[]}
export interface BrainConversation{
 provider(input:unknown):Promise<unknown>;
 mode:'owner'|'customer';
 message:string;
 history?:unknown[];
 market:BrainSnapshot;
 main:BrainSnapshot;
 instructions?:unknown;
 sharedContext?:unknown;
}
export interface BrainResult{
 reply:string;proposal:unknown;orderDraft?:unknown;sharedContext?:unknown;
 tools:string[];model:string;mode:string;
}
export const MODEL:string;
export function converse(args:BrainConversation):Promise<BrainResult>;
