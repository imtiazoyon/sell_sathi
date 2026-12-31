import { converse } from './brain.mjs';
import { runFixture, validScenario } from './gemini-fixture.mjs';
import { GeminiQuotaError, makeGeminiText } from './gemini-text-pilot.mjs';
import { mintVoiceDemo } from './voice-demo.mjs';
import { usageAttempt } from './ai-usage.mjs';
import { safeContext, contextHasData, checkVoiceAction, publicVoiceProducts, catalogVoiceProducts } from './shared-context.mjs';
import { record, safeInt, isUuid } from './contracts.mjs';
// Deployment/processing policy must be explicitly reviewed and approved before
// real text is sent to Google, even when a key and an old AI enable flag exist.
// The shared-DB QA Worker blocks all provider routes and has no cron binding.
const textReady = (env) => env.GEMINI_TEXT_ENABLED === 'true' && env.GEMINI_TEXT_PROCESSING_APPROVED === 'true' && typeof env.GEMINI_API_KEY === 'string' && !!env.GEMINI_API_KEY.trim();
const geminiFactory = (env, fetcher) => makeGeminiText({ apiKey: env.GEMINI_API_KEY, fetcher });
function records(value) {
    if (!Array.isArray(value))
        return null;
    const rows = value.map(record);
    return rows.every((row) => row !== null) ? rows : null;
}
function snapshot(value) {
    const row = record(value), products = records(row?.products);
    if (!row || !products)
        return null;
    if (row.orders !== undefined && row.orders !== null && !records(row.orders))
        return null;
    return { ...row, products };
}
function parseRecord(value) { return record(JSON.parse(value)); }
// Only errors minted by our own validated route logic have a public status
// or message. An upstream exception with a status field is not trusted.
class RouteError extends Error {
    status;
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}
function statusOf(error) {
    return error instanceof GeminiQuotaError ? 429 : error instanceof RouteError && error.status >= 400 && error.status <= 599 ? error.status : undefined;
}
function requestError(error, fallback) {
    const status = statusOf(error);
    return status !== undefined && status >= 400 && status <= 599 ? status : fallback;
}
const validSecret = (value) => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
function verifiedUser(value) {
    const user = record(value);
    return user && typeof user.id === 'string' && !!user.id && typeof user.email_confirmed_at === 'string' && !!user.email_confirmed_at && typeof user.email === 'string' && !!user.email ? { ...user, id: user.id, email: user.email } : null;
}
const PROJECTS = Object.freeze({
    main: { base: 'https://gkugkjjgjamxqbfmbfzn.supabase.co', key: 'sb_publishable_V0D7xZGiLSxvuYZ4d5revw_X6Ey4aOu' },
    market: { base: 'https://frbikbjrecggtztnohrg.supabase.co', key: 'sb_publishable_8HcmGwuG3Eflnc5spTRh9Q_9lxGkp-A' }
});
const fail = (status, message) => new RouteError(status, message);
const json = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
const bearer = (s) => { if (typeof s !== 'string' || !/^Bearer [A-Za-z0-9._-]{10,8192}$/.test(s))
    throw fail(401, 'Please sign in and connect Market'); return s; };
async function db(project, path, token, body = null, fetcher = fetch) {
    const config = PROJECTS[project], res = await fetcher(config.base + path, { method: body === null ? 'GET' : 'POST', headers: { apikey: config.key, 'Authorization': token, 'Content-Type': 'application/json' }, ...(body === null ? {} : { body: JSON.stringify(body) }) });
    if (!res.ok)
        throw fail(res.status === 401 || res.status === 403 ? 403 : 503, 'Connection or permission check failed');
    return res.json();
}
async function scope(req, body, fetcher) {
    const mainToken = bearer(req.headers.get('Authorization')), marketToken = bearer(req.headers.get('X-Market-Authorization'));
    if (mainToken === marketToken)
        throw fail(403, 'Separate project accounts required');
    if (!/^\d{1,18}$/.test(String(body.shopId ?? '')))
        throw fail(400, 'Invalid shop');
    const shopId = String(body.shopId);
    const [rawUser, rawShops] = await Promise.all([db('main', '/auth/v1/user', mainToken, null, fetcher), db('main', '/rest/v1/rpc/ss_shops', mainToken, {}, fetcher)]);
    const user = verifiedUser(rawUser), shops = records(rawShops);
    if (!user || !shops || !shops.some(x => String(x.id) === shopId && x.role === 'owner'))
        throw fail(403, 'Verified shop owner required');
    // Market must be independently authenticated; never forward either token to the other project.
    const [rawMarket, rawMain] = await Promise.all([db('market', '/rest/v1/rpc/account_snapshot', marketToken, {}, fetcher), db('main', '/rest/v1/rpc/ss_dashboard', mainToken, { p_shop: shopId }, fetcher)]);
    const market = snapshot(rawMarket), main = snapshot(rawMain);
    if (market?.role !== 'admin' || (typeof market.email !== 'string' || market.email.toLowerCase() !== user.email.toLowerCase()) || main?.role !== 'owner' || String(main.shop_id) !== shopId || !Array.isArray(market.products) || !Array.isArray(main.products))
        throw fail(403, 'Verified matching Market administrator required');
    // Verified Market admin only. Unavailable coupons must not break existing product/order tools.
    let coupons = null;
    try {
        const rows = await db('market', '/rest/v1/rpc/account_coupons', marketToken, {}, fetcher);
        coupons = records(rows);
    }
    catch { }
    return { uid: user.id, main, market: { ...market, coupons } };
}
async function readLimited(req, max = 16000) {
    if (Number(req.headers.get('Content-Length')) > max)
        throw fail(413, 'Message too large');
    if (!req.body)
        throw fail(400, 'Invalid JSON');
    const reader = req.body.getReader();
    const decoder = new TextDecoder();
    let size = 0, out = '';
    try {
        for (;;) {
            const { done, value } = await reader.read();
            if (done)
                break;
            size += value.byteLength;
            if (size > max) {
                await reader.cancel();
                throw fail(413, 'Message too large');
            }
            out += decoder.decode(value, { stream: true });
        }
        return out + decoder.decode();
    }
    finally {
        reader.releaseLock();
    }
}
const MARKET_ORIGIN = 'https://salessathi-commerce-lab.imtiazahmedoyon.workers.dev';
const uuid = isUuid;
function customerResponse(body, status = 200) {
    return Response.json(body, { status, headers: { 'Access-Control-Allow-Origin': MARKET_ORIGIN, 'Vary': 'Origin', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
}
function nativeHeaderDenied(req) {
    return req.headers.has('Origin') || req.headers.has('Cookie') || req.headers.has('Sec-Fetch-Site') || req.headers.has('Sec-Fetch-Mode') || req.headers.has('Sec-Fetch-Dest') || req.headers.has('Sec-Fetch-User') || req.headers.has('X-Market-Authorization');
}
// A native request is NOT proof of an installed APK. The independently verified bearer and pilot UUID restriction are the security boundary.
function nativePilotAllowed(env, value) {
    const user = verifiedUser(value);
    const raw = typeof env.NATIVE_PILOT_USER_IDS === 'string' ? env.NATIVE_PILOT_USER_IDS : '';
    const ids = raw.split(',').map(x => x.trim().toLowerCase());
    return raw.length <= 4096 && ids.length <= 30 && ids.every(uuid) && uuid(user?.id) && !!user?.email_confirmed_at && typeof user.email === 'string' && ids.includes(user.id.toLowerCase());
}
async function nativePilotUser(req, env, fetcher) {
    const token = bearer(req.headers.get('Authorization'));
    const user = verifiedUser(await db('market', '/auth/v1/user', token, null, fetcher));
    if (!user || !nativePilotAllowed(env, user))
        throw fail(403, 'Verified pilot account required');
    return user;
}
async function nativeCapabilities(req, env, fetcher) {
    if (nativeHeaderDenied(req))
        return json({ error: 'Native credential route only' }, 403);
    if (req.method !== 'POST')
        return json({ error: 'Method not allowed' }, 405);
    if (env.NATIVE_CUSTOMER_AI_ENABLED !== 'true' && env.NATIVE_VOICE_ENABLED !== 'true')
        return json({ error: 'Native services unavailable' }, 503);
    try {
        const body = parseRecord(await readLimited(req, 128));
        if (!body || Object.keys(body).length !== 1 || body.version !== 1)
            return json({ error: 'Unsupported capability request' }, 400);
        const user = await nativePilotUser(req, env, fetcher);
        if (!env.AGENT_LIMITER || !(await env.AGENT_LIMITER.limit({ key: 'native-capability:' + user.id })).success)
            return json({ error: 'Capability unavailable' }, 429);
        const ready = !!env.AGENT_LIMITER && validSecret(env.CUSTOMER_AI_WRITE_SECRET);
        return json({ version: 1, text: ready && env.NATIVE_CUSTOMER_AI_ENABLED === 'true' && env.AI_DEMO_ENABLED === 'true' && env.CUSTOMER_AI_ENABLED === 'true' && textReady(env), voice: ready && env.NATIVE_VOICE_ENABLED === 'true' && ['true', 'verified'].includes(env.VOICE_DEMO_ENABLED ?? '') && !!env.GEMINI_API_KEY && !!env.VOICE_CATALOG_LIMITER });
    }
    catch (e) {
        return json({ error: 'Capability unavailable' }, statusOf(e) ?? 400);
    }
}
function nativeVoiceGuard(req, env) {
    if (env.NATIVE_VOICE_ENABLED !== 'true')
        return json({ error: 'Native voice unavailable' }, 503);
    if (nativeHeaderDenied(req))
        return json({ error: 'Native credential route only' }, 403);
    return null;
}
async function voiceDemoRoute(req, env, fetcher, native = false) {
    const reply = native ? json : customerResponse;
    if (native) {
        const denied = nativeVoiceGuard(req, env);
        if (denied)
            return denied;
    }
    if (!native && req.headers.get('Origin') !== MARKET_ORIGIN)
        return json({ error: 'Origin denied' }, 403);
    if (!native && req.method === 'OPTIONS')
        return new Response(null, { status: 204, headers: { 'Access-Control-Allow-Origin': MARKET_ORIGIN, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'authorization, content-type', 'Access-Control-Max-Age': '600', 'Vary': 'Origin' } });
    if (req.method !== 'POST')
        return reply({ error: 'Method not allowed' }, 405);
    if (req.headers.has('X-Market-Authorization'))
        return reply({ error: 'Invalid credentials' }, 400);
    try {
        const body = parseRecord(await readLimited(req, 1024));
        if (native) {
            if (!body || body.adult !== true || !uuid(body.routeId) || !uuid(body.deviceId) || body.catalogPolicy !== 'catalog-v2' || body.idlePolicy !== 'silence-v1')
                return reply({ error: 'Verified adult routed consent required' }, 400);
            delete body.adult;
        }
        const result = await mintVoiceDemo({ env, authorization: req.headers.get('Authorization'), body, verifyUser: async (token) => { const user = verifiedUser(await db('market', '/auth/v1/user', token, null, fetcher)); if (native && !nativePilotAllowed(env, user))
                throw fail(403, 'Verified pilot account required'); return user; }, claimRoute: (id, device) => db('market', '/rest/v1/rpc/market_human_call_ai', bearer(req.headers.get('Authorization')), { p_id: id, p_device: device, p_secret: env.CUSTOMER_AI_WRITE_SECRET }, fetcher), claimShared: (id, device) => db('market', '/rest/v1/rpc/market_shared_voice_claim', bearer(req.headers.get('Authorization')), { p_call: id, p_device: device, p_secret: env.CUSTOMER_AI_WRITE_SECRET }, fetcher), issueCall: id => db('market', '/rest/v1/rpc/market_voice_call_issue', bearer(req.headers.get('Authorization')), { p_call: id, p_secret: env.CUSTOMER_AI_WRITE_SECRET }, (url, opts) => fetcher(url, { ...opts, signal: AbortSignal.timeout(2500) })), fetcher });
        if (native && result.status === 200 && (!('callId' in result.body) || result.body.callId !== body?.routeId))
            return reply({ error: "Call record unavailable" }, 503);
        return reply(result.body, result.status);
    }
    catch (e) {
        return reply({ error: 'Invalid voice demo request.' }, statusOf(e) === 413 ? 413 : 400);
    }
}
// Voice tools accept only structured public-catalog queries or verified IDs/topics.
// The SQL guard validates the current buyer, exact opted-in AI call, route and device.
async function voiceContextRoute(req, env, fetcher, native = false) {
    const reply = native ? json : customerResponse;
    if (native) {
        const denied = nativeVoiceGuard(req, env);
        if (denied)
            return denied;
    }
    if (!native && req.headers.get('Origin') !== MARKET_ORIGIN)
        return json({ error: 'Origin denied' }, 403);
    if (!native && req.method === 'OPTIONS')
        return new Response(null, { status: 204, headers: { 'Access-Control-Allow-Origin': MARKET_ORIGIN, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'authorization, content-type', 'Access-Control-Max-Age': '600', 'Vary': 'Origin' } });
    if (req.method !== 'POST')
        return reply({ error: 'Method not allowed' }, 405);
    if (!['true', 'verified'].includes(env.VOICE_DEMO_ENABLED ?? '') || !env.AGENT_LIMITER || !validSecret(env.CUSTOMER_AI_WRITE_SECRET))
        return reply({ error: 'Voice context unavailable' }, 503);
    try {
        const token = bearer(req.headers.get('Authorization'));
        if (req.headers.has('X-Market-Authorization'))
            throw fail(400, 'Invalid credentials');
        const b = parseRecord(await readLimited(req, 1024)), a = checkVoiceAction(b);
        if (!a || !b || !uuid(b.routeId) || !uuid(b.deviceId))
            throw fail(400, 'Invalid voice context tool request');
        const user = verifiedUser(await db('market', '/auth/v1/user', token, null, fetcher));
        if (!user || (env.VOICE_DEMO_ENABLED === 'true' && user.email.toLowerCase() !== String(env.VOICE_DEMO_TEST_EMAIL || '').toLowerCase().trim()))
            throw fail(403, 'Verified demo account required');
        if (native && !nativePilotAllowed(env, user))
            throw fail(403, 'Verified pilot account required');
        const limiter = a.action === 'catalog' ? env.VOICE_CATALOG_LIMITER : env.AGENT_LIMITER;
        if (!limiter || !(await limiter.limit({ key: (a.action === 'catalog' ? 'voice-catalog:' : 'voice-tool:') + user.id })).success)
            throw fail(429, 'Voice tool limit');
        const args = { p_call: b.routeId, p_device: b.deviceId, p_secret: env.CUSTOMER_AI_WRITE_SECRET };
        if (a.action === 'catalog') {
            const products = await db('market', '/rest/v1/rpc/market_voice_catalog_search', token, { ...args, p_query: a.query, p_mode: a.mode, p_max_price: a.maxPrice }, (url, o) => fetcher(url, { ...o, signal: AbortSignal.timeout(5000) }));
            if (!Array.isArray(products))
                throw fail(503, 'Catalog unavailable');
            return reply({ products: catalogVoiceProducts(products) });
        }
        if (a.action === 'search') {
            const products = await db('market', '/rest/v1/rpc/market_shared_voice_search', token, { ...args, p_query: a.query }, fetcher);
            return reply({ products: publicVoiceProducts(products) });
        }
        const saved = record(await db('market', '/rest/v1/rpc/market_shared_voice_remember', token, { ...args, p_ids: a.productIds, p_topic: a.topic }, fetcher));
        return reply({ saved: saved?.saved === true });
    }
    catch (e) {
        return reply({ error: 'Voice context unavailable' }, statusOf(e) ?? 400);
    }
}
async function textReplyContext(id, fetcher) {
    const result = record(await scheduledRpc('market_text_reply_context', id, fetcher, AbortSignal.timeout(10000)));
    const products = records(result?.products);
    if (!result || !products)
        throw Error('Catalog unavailable');
    return { products, sharedContext: safeContext(result.context) };
}
async function saveShared(id, done, result, fetcher) {
    if (done?.saved !== true || !Number.isSafeInteger(done.id) || !contextHasData(result.sharedContext))
        return;
    const c = safeContext(result.sharedContext);
    try {
        await scheduledRpc('market_shared_text_save', { ...id, p_reply: done.id, p_ids: c.product_ids, p_topic: c.topic }, fetcher, AbortSignal.timeout(2500));
    }
    catch { }
}
async function customerRoute(req, env, fetcher, ctx, native = false, providerFactory = geminiFactory) {
    const reply = native ? json : customerResponse;
    if (native) {
        if (env.NATIVE_CUSTOMER_AI_ENABLED !== 'true')
            return json({ error: 'Native immediate AI unavailable' }, 503);
        if (nativeHeaderDenied(req))
            return json({ error: 'Native credential route only' }, 403);
    }
    else if (req.headers.get('Origin') !== MARKET_ORIGIN)
        return json({ error: 'Origin denied' }, 403);
    if (!native && req.method === 'OPTIONS')
        return new Response(null, { status: 204, headers: { 'Access-Control-Allow-Origin': MARKET_ORIGIN, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'authorization, content-type', 'Access-Control-Max-Age': '600', 'Vary': 'Origin' } });
    if (req.method !== 'POST')
        return reply({ error: 'Method not allowed' }, 405);
    if (env.AI_DEMO_ENABLED !== 'true' || env.CUSTOMER_AI_ENABLED !== 'true' || !textReady(env) || !env.AGENT_LIMITER || !(validSecret(env.CUSTOMER_AI_WRITE_SECRET)))
        return reply({ error: 'Gemini text is not configured. Human support remains available.' }, 503);
    let usage;
    try {
        const token = bearer(req.headers.get('Authorization'));
        if (req.headers.has('X-Market-Authorization'))
            throw fail(400, 'Invalid credentials');
        const raw = await readLimited(req, 2048);
        let b;
        try {
            b = parseRecord(raw);
        }
        catch {
            throw fail(400, 'Invalid JSON');
        }
        if (!b || !uuid(b.threadId) || !safeInt(b.messageId, 1, Number.MAX_SAFE_INTEGER) || Object.keys(b).some(k => !['threadId', 'messageId'].includes(k)))
            throw fail(400, 'Invalid message');
        const id = { p_thread: b.threadId, p_message: b.messageId, p_secret: env.CUSTOMER_AI_WRITE_SECRET };
        if (native) {
            const user = verifiedUser(await db('market', '/auth/v1/user', token, null, fetcher));
            if (!user || !nativePilotAllowed(env, user))
                throw fail(403, 'Verified pilot account required');
            if (!(await env.AGENT_LIMITER.limit({ key: 'native-customer:' + user.id })).success)
                throw fail(429, 'AI demo limit reached');
        }
        if (!(await env.AGENT_LIMITER.limit({ key: 'customer-thread:' + b.threadId })).success)
            throw fail(429, 'AI demo limit reached');
        const claim = record(await db('market', '/rest/v1/rpc/market_ai_claim', token, id, fetcher));
        if (claim?.claimed !== true)
            return reply({ saved: false, reason: claim?.deferred ? 'human-priority' : 'already-handled' });
        if (typeof claim.message !== 'string')
            throw Error('Invalid claim');
        const attempt = usage = usageAttempt('customer_immediate', { provider: providerFactory(env, fetcher), AI_USAGE_ENABLED: env.AI_USAGE_ENABLED, CUSTOMER_AI_WRITE_SECRET: env.CUSTOMER_AI_WRITE_SECRET }, (p, signal) => scheduledRpc('controller_ai_usage_record', p, fetcher, signal), ctx);
        const { products, sharedContext } = await textReplyContext(id, fetcher);
        const result = await converse({ provider: params => attempt.provider(params), mode: 'customer', sharedContext, message: claim.message, history: Array.isArray(claim.history) ? claim.history : [], market: { products }, main: { products: [] }, instructions: claim.ai_instructions });
        if (result.proposal || !result.reply)
            throw Error('Invalid customer reply');
        const done = record(await db('market', result.orderDraft ? '/rest/v1/rpc/market_ai_complete_order' : '/rest/v1/rpc/market_ai_complete', token, { ...id, p_reply: result.reply, ...(result.orderDraft ? { p_items: result.orderDraft } : {}) }, fetcher));
        await saveShared(id, done, result, fetcher);
        await usage.finish(done?.saved === true ? 'succeeded' : 'not_saved', { draft: done?.saved === true && !!result.orderDraft });
        return reply({ saved: done?.saved === true, id: done?.id ?? null });
    }
    catch (e) {
        await usage?.finish('failed');
        const status = requestError(e, 503);
        return reply({ error: status === 429 ? 'Gemini quota or rate limit reached. Human support remains available.' : 'Gemini could not reply. Your message is still in the Inbox; please wait for human support.' }, status);
    }
}
// A scheduled tick processes at most one matured queue item, even with the buyer offline.
// Only the secret-guarded RPCs and public catalog are callable here, never private snapshots.
async function scheduledRpc(name, body, fetcher, signal) {
    const m = PROJECTS.market;
    const res = await fetcher(m.base + '/rest/v1/rpc/' + name, { method: 'POST', headers: { apikey: m.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal });
    if (!res.ok)
        throw Error('Scheduled AI unavailable');
    return res.json();
}
export async function processDue(env, fetcher = fetch, ctx, providerFactory = geminiFactory) {
    if (env.AI_DEMO_ENABLED !== 'true' || env.CUSTOMER_AI_ENABLED !== 'true' || !textReady(env) || !(validSecret(env.CUSTOMER_AI_WRITE_SECRET)))
        return { saved: false };
    const p_secret = env.CUSTOMER_AI_WRITE_SECRET;
    let usage;
    try {
        const claim = record(await scheduledRpc('market_ai_due_claim', { p_secret }, fetcher));
        if (claim?.claimed !== true)
            return { saved: false };
        const attempt = usage = usageAttempt('customer_scheduled', { provider: providerFactory(env, fetcher), AI_USAGE_ENABLED: env.AI_USAGE_ENABLED, CUSTOMER_AI_WRITE_SECRET: env.CUSTOMER_AI_WRITE_SECRET }, (p, signal) => scheduledRpc('controller_ai_usage_record', p, fetcher, signal), ctx);
        if (typeof claim.message !== 'string' || !uuid(claim.thread_id) || !safeInt(claim.message_id, 1, Number.MAX_SAFE_INTEGER))
            throw Error('Invalid claim');
        const id = { p_thread: claim.thread_id, p_message: claim.message_id, p_secret };
        const { products, sharedContext } = await textReplyContext(id, fetcher);
        const reply = await converse({ provider: params => attempt.provider(params), mode: 'customer', sharedContext, message: claim.message, history: Array.isArray(claim.history) ? claim.history : [], market: { products }, main: { products: [] }, instructions: claim.ai_instructions });
        if (reply.proposal || !reply.reply)
            throw Error('Invalid reply');
        const done = record(await scheduledRpc(reply.orderDraft ? 'market_ai_due_complete_order' : 'market_ai_due_complete', { p_thread: claim.thread_id, p_message: claim.message_id, p_reply: reply.reply, p_secret, ...(reply.orderDraft ? { p_items: reply.orderDraft } : {}) }, fetcher));
        await saveShared(id, done, reply, fetcher);
        await usage.finish(done?.saved === true ? 'succeeded' : 'not_saved', { draft: done?.saved === true && !!reply.orderDraft });
        return { saved: done?.saved === true };
    }
    catch {
        await usage?.finish('failed');
        return { saved: false };
    }
}
export async function expireHumanCalls(env, fetcher = fetch) {
    if (!validSecret(env.CUSTOMER_AI_WRITE_SECRET))
        return;
    try {
        await scheduledRpc('market_human_call_expire', { p_secret: env.CUSTOMER_AI_WRITE_SECRET }, fetcher, AbortSignal.timeout(2500));
    }
    catch { }
}
async function expireShared(env, fetcher) {
    if (!validSecret(env.CUSTOMER_AI_WRITE_SECRET))
        return;
    try {
        await scheduledRpc('market_shared_expire', { p_secret: env.CUSTOMER_AI_WRITE_SECRET }, fetcher, AbortSignal.timeout(2500));
    }
    catch { }
}
// Fixed synthetic tests only: Main owner or verified Market tester.
// Real chat, customer histories and provider credentials never enter this route.
async function geminiTextPilotRoute(req, env, fetcher, market = false) {
    const respond = market ? customerResponse : json;
    const expected = market ? MARKET_ORIGIN : new URL(req.url).origin;
    if (req.headers.get('Origin') !== expected || req.headers.has('X-Market-Authorization') || (!market && req.headers.get('Sec-Fetch-Site') === 'cross-site'))
        return json({ error: 'Origin or credentials denied' }, 403);
    if (market && req.method === 'OPTIONS')
        return new Response(null, { status: 204, headers: { 'Access-Control-Allow-Origin': MARKET_ORIGIN, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'authorization, content-type', 'Access-Control-Max-Age': '300', 'Vary': 'Origin' } });
    if (req.method !== 'POST')
        return respond({ error: 'Method not allowed' }, 405);
    const verified = env.GEMINI_TEXT_PILOT_ENABLED === 'verified';
    const allowed = String(env.GEMINI_TEXT_PILOT_OWNER || '').trim().toLowerCase();
    if ((!verified && (market || env.GEMINI_TEXT_PILOT_ENABLED !== 'true' || !allowed)) || typeof env.GEMINI_API_KEY !== 'string' || !env.GEMINI_API_KEY.trim() || !env.AGENT_LIMITER)
        return respond({ error: 'Gemini text pilot not enabled' }, 503);
    try {
        let body;
        try {
            body = parseRecord(await readLimited(req, 512));
        }
        catch (e) {
            throw fail(statusOf(e) === 413 ? 413 : 400, 'Invalid test request');
        }
        if (!body || Object.keys(body).sort().join(',') !== (market ? 'consent,scenario' : 'consent,scenario,shopId') || body.consent !== 'adult-synthetic-google-v1' || !validScenario(body.scenario) || (!market && !/^\d{1,18}$/.test(String(body.shopId))))
            throw fail(400, 'Choose a fixed sample and consent');
        const token = bearer(req.headers.get('Authorization'));
        const user = verifiedUser(await db(market ? 'market' : 'main', '/auth/v1/user', token, null, fetcher));
        if (!user?.id || !user?.email_confirmed_at || typeof user.email !== 'string' || !user.email.includes('@') || (!verified && user.email.toLowerCase() !== allowed))
            throw fail(403, 'Verified pilot account required');
        if (!market) {
            const shops = records(await db('main', '/rest/v1/rpc/ss_shops', token, {}, fetcher));
            if (!shops || !shops.some(x => String(x.id) === String(body.shopId) && x.role === 'owner'))
                throw fail(403, 'Verified shop owner required');
        }
        // Common per-location shared request guard and separate per-account guard;
        // each request may make up to three upstream calls. Provider hard quota remains.
        if (!(await env.AGENT_LIMITER.limit({ key: 'gemini-text-pilot:' + (market ? 'market:' : 'main:') + user.id })).success ||
            !(await env.AGENT_LIMITER.limit({ key: 'gemini-text-pilot:shared' })).success)
            throw fail(429, 'Test rate limit reached');
        return respond(await runFixture({ scenario: body.scenario, apiKey: env.GEMINI_API_KEY, fetcher }));
    }
    catch (e) {
        const status = e instanceof GeminiQuotaError ? 429 : statusOf(e);
        const code = status !== undefined && [400, 401, 403, 413, 429].includes(status) ? status : 503;
        return respond({ error: code === 429 ? 'Gemini test quota or rate limit reached' : code === 503 ? 'Gemini test unavailable; human support and manual tools remain available' : 'Invalid or unauthorized test request' }, code);
    }
}
export function createWorker(fetcher = fetch, providerFactory = geminiFactory) {
    return { async scheduled(_event, env, ctx) { await Promise.all([processDue(env, fetcher, ctx, providerFactory), expireHumanCalls(env, fetcher), ...(new Date().getUTCMinutes() === 0 ? [expireShared(env, fetcher)] : [])]); }, async fetch(req, env, ctx) {
            const path = new URL(req.url).pathname;
            if (!path.startsWith('/api/agent/'))
                return env.ASSETS.fetch(req);
            if (path === '/api/agent/gemini-text-pilot')
                return geminiTextPilotRoute(req, env, fetcher);
            if (path === '/api/agent/gemini-text-pilot-market')
                return geminiTextPilotRoute(req, env, fetcher, true);
            if (path === '/api/agent/native-capabilities')
                return nativeCapabilities(req, env, fetcher);
            if (path === '/api/agent/voice-demo-native')
                return voiceDemoRoute(req, env, fetcher, true);
            if (path === '/api/agent/voice-context-native')
                return voiceContextRoute(req, env, fetcher, true);
            if (path === '/api/agent/voice-demo')
                return voiceDemoRoute(req, env, fetcher);
            if (path === '/api/agent/voice-context')
                return voiceContextRoute(req, env, fetcher);
            if (path === '/api/agent/customer-native')
                return customerRoute(req, env, fetcher, ctx, true, providerFactory);
            if (path === '/api/agent/customer')
                return customerRoute(req, env, fetcher, ctx, false, providerFactory);
            if (path !== '/api/agent/chat')
                return json({ error: 'Not found' }, 404);
            if (req.method !== 'POST')
                return json({ error: 'Method not allowed' }, 405);
            // Explicit cross-origin browser requests denied. No cookies or CORS;
            // both project bearer credentials are required even for non-browser clients.
            const origin = req.headers.get('Origin'), fetchSite = req.headers.get('Sec-Fetch-Site');
            if ((origin && origin !== new URL(req.url).origin) || fetchSite === 'cross-site' || fetchSite === 'same-site')
                return json({ error: 'Origin denied' }, 403);
            if (env.AI_DEMO_ENABLED !== 'true' || !textReady(env) || !env.AGENT_LIMITER)
                return json({ error: 'Gemini text is not configured or approved. Manual tools remain available.' }, 503);
            let usage;
            try {
                const raw = await readLimited(req);
                let body;
                try {
                    body = parseRecord(raw);
                }
                catch {
                    throw fail(400, 'Invalid JSON');
                }
                if (!body || body.mode !== 'owner' || typeof body.message !== 'string' || body.message.trim().length < 1 || body.message.length > 1200 || body.history !== undefined && (!Array.isArray(body.history) || body.history.length > 6))
                    throw fail(400, 'Invalid chat request');
                const { uid, market, main } = await scope(req, body, fetcher);
                // Rate limiting is an additional best-effort protection; provider Free plan hard cap is required.
                if (!(await env.AGENT_LIMITER.limit({ key: 'owner:' + uid })).success)
                    throw fail(429, 'Free demo limit reached. Try again shortly.');
                const attempt = usage = usageAttempt('owner', { provider: providerFactory(env, fetcher), AI_USAGE_ENABLED: env.AI_USAGE_ENABLED, CUSTOMER_AI_WRITE_SECRET: env.CUSTOMER_AI_WRITE_SECRET }, (p, signal) => scheduledRpc('controller_ai_usage_record', p, fetcher, signal), ctx);
                const result = await converse({ provider: params => attempt.provider(params), mode: body.mode, message: body.message, history: Array.isArray(body.history) ? body.history : undefined, market, main, instructions: record(market.ai_instructions)?.owner });
                await usage.finish('succeeded', { proposal: !!result.proposal });
                return json(result);
            }
            catch (e) {
                await usage?.finish('failed');
                const status = requestError(e, 503);
                // Do not echo provider errors, auth tokens, prompts or sample customer data.
                return json({ error: status === 503 ? 'Gemini temporarily unavailable. No action taken.' : status === 429 ? 'Gemini quota or rate limit reached. Try later; no action taken.' : (e instanceof RouteError && e.message) || 'Request failed' }, status);
            }
        } };
}
export default createWorker();
