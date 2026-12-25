import { handle } from "./handler.js";
import { storeInbound } from "./inbox.js";
const env = (name: string) => Deno.env.get(name);
Deno.serve((req) => handle(req, env, (message) => console.info(message),
  (events) => storeInbound(events, env)));
