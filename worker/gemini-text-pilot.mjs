import { record } from './contracts.mjs';
// Gemini-only text transport. The calling route owns authorization, data-policy
// gating, redaction, product tools and proposals. Fixed-scenario pilot remains synthetic-only.
export const TEXT_MODEL = 'gemini-3.5-flash-lite';
const URL = 'https://generativelanguage.googleapis.com/v1beta/models/' + TEXT_MODEL + ':generateContent';
export class GeminiQuotaError extends Error {
    status = 429;
    constructor() { super('Gemini request quota exhausted'); }
}
function fail() { throw Error('Gemini response unavailable'); }
export function makePilot({ apiKey, syntheticOnly, fetcher }) {
    if (syntheticOnly !== true)
        throw Error('Synthetic QA mode required');
    return makeGeminiText({ apiKey, fetcher });
}
// Per-call factory. No alternative inference provider can be selected by input.
export function makeGeminiText({ apiKey, fetcher }) {
    if (typeof fetcher !== 'function' || typeof apiKey !== 'string' || !apiKey.trim())
        throw Error('Gemini text unavailable');
    // Per conversation only. Retain provider-native model parts, especially
    // thought signatures which must be echoed on function response turns.
    const turns = new Map();
    let counter = 0;
    return async function provider(input) {
        const options = record(input);
        if (++counter > 3 || !options || !Array.isArray(options.messages) || options.messages.length > 24 || !Array.isArray(options.tools))
            fail();
        const messages = options.messages, tools = options.tools;
        const system = record(messages[0]);
        if (system?.role !== 'system' || typeof system.content !== 'string')
            fail();
        const contents = [];
        const known = new Map();
        let pending = [];
        for (const value of messages.slice(1)) {
            const m = record(value);
            if (!m)
                fail();
            if (m.role === 'tool') {
                if (typeof m.tool_call_id !== 'string' || typeof m.content !== 'string')
                    fail();
                const c = known.get(m.tool_call_id);
                if (!c || c.done)
                    fail();
                c.done = true;
                let result;
                try {
                    result = JSON.parse(m.content);
                }
                catch {
                    fail();
                }
                pending.push({ functionResponse: { name: c.name, response: record(result) ?? { result }, ...(c.providerId ? { id: c.providerId } : {}) } });
                continue;
            }
            if (pending.length) {
                contents.push({ role: 'user', parts: pending });
                pending = [];
            }
            if (m.role === 'assistant' && Array.isArray(m.tool_calls) && m.tool_calls.length) {
                const calls = m.tool_calls, first = record(calls[0]);
                if (typeof first?.id !== 'string')
                    fail();
                const recorded = turns.get(first.id);
                if (!recorded || recorded.calls.length !== calls.length || recorded.calls.some((c, i) => { const f = record(calls[i]), fn = record(f?.function); return c.id !== f?.id || c.name !== fn?.name || c.arguments !== fn?.arguments; }))
                    fail();
                contents.push({ role: 'model', parts: recorded.parts });
                for (const c of recorded.calls)
                    known.set(c.id, { ...c, done: false });
            }
            else if ((m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string') {
                if (m.role === 'assistant' && m.tool_calls !== undefined && m.tool_calls !== null && !Array.isArray(m.tool_calls))
                    fail();
                contents.push({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] });
            }
            else
                fail();
        }
        if (pending.length)
            contents.push({ role: 'user', parts: pending });
        if ([...known.values()].some(c => !c.done))
            fail();
        const declarations = tools.map(value => {
            const f = record(record(value)?.function), schema = record(f?.parameters);
            if (!f || typeof f.name !== 'string' || !schema)
                fail();
            if (f.description !== undefined && typeof f.description !== 'string')
                fail();
            return { name: f.name, description: f.description, parametersJsonSchema: schema };
        });
        const t = options.temperature ?? 0.2, max = options.max_completion_tokens ?? 450;
        if (typeof t !== 'number' || !Number.isFinite(t) || typeof max !== 'number' || !Number.isSafeInteger(max) || max < 1)
            fail();
        const body = { systemInstruction: { parts: [{ text: system.content }] }, contents, tools: [{ functionDeclarations: declarations }],
            toolConfig: { functionCallingConfig: { mode: 'AUTO' } },
            generationConfig: { temperature: Math.max(0, Math.min(1, t)), maxOutputTokens: Math.min(600, max), thinkingConfig: { thinkingLevel: 'MINIMAL' } } };
        const response = await fetcher(URL, { method: 'POST', redirect: 'error', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey }, body: JSON.stringify(body), signal: AbortSignal.timeout(9000) });
        if (response.status === 429)
            throw new GeminiQuotaError();
        if (!response.ok)
            fail();
        const data = record(await response.json()), candidates = data?.candidates;
        const candidate = Array.isArray(candidates) ? record(candidates[0]) : null;
        const parts = record(candidate?.content)?.parts;
        if (candidate?.finishReason !== 'STOP' || !Array.isArray(parts) || parts.length > 30)
            fail();
        const nativeParts = parts, allowed = new Set(declarations.map(d => d.name));
        const calls = [], texts = [];
        for (const part of nativeParts) {
            const p = record(part);
            if (!p)
                fail();
            if (p.functionCall) {
                const f = record(p.functionCall), argsValue = record(f?.args);
                if (!f || typeof f.name !== 'string' || !allowed.has(f.name) || !argsValue || calls.length >= 3)
                    fail();
                const args = JSON.stringify(argsValue);
                if (args.length > 2000)
                    fail();
                calls.push({ id: 'pilot-' + counter + '-' + calls.length, name: f.name, arguments: args, providerId: typeof f.id === 'string' ? f.id : null });
            }
            else if (typeof p.text === 'string' && !p.thought)
                texts.push(p.text);
        }
        if (!calls.length && !texts.join('').trim())
            fail();
        if (calls.length)
            turns.set(calls[0].id, { calls, parts: structuredClone(nativeParts) });
        return { choices: [{ message: { content: texts.join('') || null, ...(calls.length ? { tool_calls: calls.map(c => ({ id: c.id, type: 'function', function: { name: c.name, arguments: c.arguments } })) } : {}) } }] };
    };
}
