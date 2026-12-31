// Existing business-boundary suites use synthetic responses in the brain format.
// Dependency injection exists only inside test modules; real worker default
// always constructs the fixed Gemini generateContent transport.
import {createWorker as makeWorker,processDue as runDue} from '../worker/index.mjs';
import {MODEL} from '../worker/brain.mjs';
export const fixtureProvider=env=>input=>env.TEST_PROVIDER.run(MODEL,input);
export const createWorker=fetcher=>makeWorker(fetcher,fixtureProvider);
export const processDue=(env,fetcher,ctx)=>runDue(env,fetcher,ctx,fixtureProvider);
