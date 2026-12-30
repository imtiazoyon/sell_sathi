import type {PilotProvider} from './gemini-text-pilot.mjs';
import type {SharedContext} from './shared-context.mjs';
interface FixtureProduct{id:number;title:string;category:string;price:number;stock:number;active:boolean}
interface FixtureConversation{
 provider:PilotProvider;
 mode:'customer';
 message:string;
 history?:{role:'user'|'assistant';text:string}[];
 market:{products:FixtureProduct[]};
 main:{products:FixtureProduct[]};
 sharedContext?:SharedContext;
}
interface FixtureResult{reply:string;proposal:unknown;orderDraft?:unknown;sharedContext?:SharedContext;tools:string[];model:string;mode:string}
export function converse(args:FixtureConversation):Promise<FixtureResult>;
