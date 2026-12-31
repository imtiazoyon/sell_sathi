// Signed callback + opt-in owned-page inbox pilot. No replies.
import { inboundText, record } from "./inbox.js";
const enc = new TextEncoder();
const MAX_BYTES = 1024 * 1024;
const response = (status, body, extra = {}) => new Response(body, {
    status, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", ...extra }
});
async function tokenMatches(a, b) {
    if (!a || !b || a.length > 512 || b.length > 512)
        return false;
    const [aa, bb] = await Promise.all([crypto.subtle.digest("SHA-256", enc.encode(a)), crypto.subtle.digest("SHA-256", enc.encode(b))]);
    const x = new Uint8Array(aa), y = new Uint8Array(bb);
    let diff = 0;
    for (let i = 0; i < x.length; i++)
        diff |= x[i] ^ y[i];
    return diff === 0;
}
async function limitedBody(req) {
    const length = req.headers.get("content-length");
    if (length !== null && (!/^\d+$/.test(length) || Number(length) > MAX_BYTES))
        return null;
    if (!req.body)
        return new Uint8Array();
    const reader = req.body.getReader();
    const chunks = [];
    let total = 0;
    try {
        for (;;) {
            const { done, value } = await reader.read();
            if (done)
                break;
            total += value.byteLength;
            if (total > MAX_BYTES) {
                await reader.cancel();
                return null;
            }
            chunks.push(value);
        }
    }
    finally {
        reader.releaseLock();
    }
    const raw = new Uint8Array(total);
    let off = 0;
    for (const c of chunks) {
        raw.set(c, off);
        off += c.byteLength;
    }
    return raw;
}
export async function handle(req, env, log = () => { }, store = null) {
    if (!["GET", "POST"].includes(req.method))
        return response(405, "Method not allowed", { "allow": "GET, POST" });
    const token = env("META_VERIFY_TOKEN"), secret = env("META_APP_SECRET");
    if (!token || token.length < 24 || token.length > 512 || !secret || secret.length < 16 || secret.length > 512)
        return response(503, "Pilot not configured");
    if (req.method === "GET") {
        const q = new URL(req.url).searchParams, challenge = q.get("hub.challenge");
        if (q.get("hub.mode") !== "subscribe" || !challenge || challenge.length > 256 || !(await tokenMatches(q.get("hub.verify_token"), token)))
            return response(403, "Verification rejected");
        log("Meta callback challenge verified");
        return response(200, challenge);
    }
    const match = /^sha256=([a-fA-F0-9]{64})$/.exec(req.headers.get("x-hub-signature-256") || "");
    if (!match)
        return response(401, "Signature required");
    let raw;
    try {
        raw = await limitedBody(req);
    }
    catch {
        return response(400, "Body unreadable");
    }
    if (!raw)
        return response(413, "Payload too large");
    const sig = Uint8Array.from(match[1].match(/../g) ?? [], h => parseInt(h, 16));
    const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
    if (!(await crypto.subtle.verify("HMAC", key, sig, raw)))
        return response(401, "Invalid signature");
    let event;
    try {
        event = record(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(raw)));
    }
    catch {
        return response(400, "Invalid JSON");
    }
    if (!event || (event.object !== "page" && event.object !== "instagram") || !Array.isArray(event.entry))
        return response(400, "Unexpected event");
    // Never log message text, customer identifiers, tokens or payloads.
    if (store) {
        const incoming = inboundText(event);
        if (incoming.length > 250)
            return response(413, "Too many messages");
        if (incoming.length) {
            try {
                await store(incoming);
            }
            catch {
                log("Meta inbox storage failed");
                return response(503, "Retry later");
            }
        }
        log("Meta signed event handled");
    }
    else
        log("Meta signed " + event.object + " event verified (verification-only; not stored)");
    return response(200, "EVENT_RECEIVED");
}
