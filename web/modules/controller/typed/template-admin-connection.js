// Direct per-store admin sessions, independent of the legacy Market bridge.
// All targets are deployment-pinned; a typed username is never treated as a URL.
import { normalSession, invalidRefresh } from './main-session.js';
export const adminStores = [
    ['boutique', 'Boutique Edit'], ['editorial', 'FORM / STUDIO'], ['seasonal', 'ঋতুর হাট'], ['recipe', 'Pantry & Plate'], ['dining', 'Ember & Olive'], ['daily', 'নিত্যবাড়ি'], ['stylist', 'Style Atlas'], ['artisan', 'Thread and Terra']
];
const ownerActions = ['seller_catalog', 'variant_edit', 'analytics', 'fulfillment', 'chat_send', 'settings_read', 'settings_save', 'audit_read', 'coupons_read', 'coupon_save'];
const ownerOpsActions = ['orders_page', 'inbox_page', 'inbox_history_page', 'inbox_mark_read', 'finance_report', 'expense_page', 'expense_add', 'expense_void'];
const dynamicCatalogActions = ['category_create', 'category_edit', 'category_remove', 'product_create', 'product_edit', 'variant_add', 'visibility'];
const verifiedDynamicSlug = (slug) => typeof slug === 'string' && slug.length <= 40 && /^ss-shop-[a-z0-9][a-z0-9-]{0,30}[a-z0-9]$/.test(slug);
const obj = (v) => typeof v === 'object' && v !== null && !Array.isArray(v) ? v : null;
const keyPrefix = 'ss-template-direct-admin-v1:';
const verifiedStore = (store) => adminStores.some(([id]) => id === store);
export const adminStoreURL = (store) => 'https://salessathi-template-storefront.imtiazahmedoyon.workers.dev/store/ss-demo-' + store;
export function adminEmail(value) {
    const input = value.trim().toLowerCase();
    if (/^imtiazahmedoyon[1-8][12]$/.test(input))
        return input + '@example.invalid';
    if (input.length > 254 || !/^\S+@\S+\.\S+$/.test(input))
        throw Error('সঠিক Admin username বা email দিন।');
    return input;
}
function identity(owner) {
    // Only for local session binding, not authorization. owner() verifies Main server-side.
    let id;
    try {
        id = obj(JSON.parse(atob(owner.token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))))?.session_id;
    }
    catch { }
    if (typeof id !== 'string' || !id || !owner.uid || !owner.shop)
        throw Error('Controller login যাচাই করা যায়নি।');
    return JSON.stringify([owner.uid, owner.shop, id]);
}
export function createTemplateAdminConnection(p) {
    let generation = 0;
    const pending = new Map();
    const slot = (store) => keyPrefix + store;
    const erase = (store) => { try {
        p.storage.removeItem(slot(store));
    }
    catch { } };
    function remember(store, value) { p.storage.setItem(slot(store), JSON.stringify(value)); }
    function read(store, owner) {
        try {
            const v = obj(JSON.parse(p.storage.getItem(slot(store)) || 'null'));
            if (v?.owner !== owner) {
                erase(store);
                return null;
            }
            return normalSession(v.account, p.now(), true);
        }
        catch {
            erase(store);
            return null;
        }
    }
    async function request(path, body, token) {
        const response = await p.fetcher(p.base + path, { method: 'POST', headers: { apikey: p.key, 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body), cache: 'no-store', redirect: 'error', credentials: 'omit' });
        const raw = await response.json().catch(() => null);
        if (!response.ok)
            throw Object.assign(Error(response.status === 429 ? 'অনেকবার চেষ্টা হয়েছে। পরে আবার চেষ্টা করুন।' : 'Website সংযোগ যাচাই করা যায়নি।'), { status: response.status, code: obj(raw)?.code ?? obj(raw)?.error_code });
        return raw;
    }
    async function scope(store, guard) {
        if (!verifiedStore(store) || !guard())
            throw Error('Website নির্বাচন পরিবর্তন হয়েছে।');
        const gen = generation, owner = identity(await p.owner());
        const valid = () => guard() && generation === gen;
        if (!valid())
            throw Error('Website নির্বাচন পরিবর্তন হয়েছে।');
        return { owner, valid };
    }
    const check = (valid) => { if (!valid())
        throw Error('Website নির্বাচন পরিবর্তন হয়েছে।'); };
    const rpc = (store, token, action, data) => request('/rest/v1/rpc/ss_' + store + '_account_v1', { p_slug: 'ss-demo-' + store, p_action: action, p_data: data }, token);
    async function verify(store, account, valid) {
        check(valid);
        const result = obj(await rpc(store, account.access_token, 'session', {}));
        check(valid);
        if (result?.verified !== true || result?.owner !== true)
            throw Object.assign(Error('এই Website-এর Admin account ব্যবহার করুন।'), { code: '42501' });
    }
    async function refresh(store, owner, account, valid) {
        if (account.expires_at > p.now() + 60)
            return account;
        if (!account.refresh_token) {
            erase(store);
            throw Error('আবার Connect করুন।');
        }
        if (!pending.has(store)) {
            const task = (async () => {
                const raw = await request('/auth/v1/token?grant_type=refresh_token', { refresh_token: account.refresh_token });
                check(valid);
                const next = normalSession(raw, p.now());
                if (!next?.refresh_token)
                    throw Error('আবার Connect করুন।');
                remember(store, { owner, account: next });
                return next;
            })().catch(e => { if (valid() && invalidRefresh(e))
                erase(store); throw e; }).finally(() => { if (pending.get(store) === task)
                pending.delete(store); });
            pending.set(store, task);
        }
        const next = await pending.get(store);
        check(valid);
        return next;
    }
    async function current(store, guard) {
        const { owner, valid } = await scope(store, guard);
        const previous = read(store, owner);
        if (!previous)
            throw Error('প্রথমে Admin account দিয়ে Connect করুন।');
        try {
            const account = await refresh(store, owner, previous, valid);
            await verify(store, account, valid);
            return { account, valid };
        }
        catch (e) {
            if (valid() && (obj(e)?.code === '42501' || invalidRefresh(e)))
                erase(store);
            throw e;
        }
    }
    async function connect(store, username, password, guard) {
        const { owner, valid } = await scope(store, guard);
        if (!password || password.length > 1024)
            throw Error('Admin password দিন।');
        let candidate = null;
        try {
            candidate = normalSession(await request('/auth/v1/token?grant_type=password', { email: adminEmail(username), password }), p.now());
            check(valid);
            if (!candidate?.refresh_token)
                throw Error('Admin login সফল হয়নি।');
            await verify(store, candidate, valid);
            if (identity(await p.owner()) !== owner)
                throw Error('Controller account পরিবর্তন হয়েছে।');
            check(valid);
            const old = read(store, owner);
            remember(store, { owner, account: candidate });
            if (old)
                void revoke(old);
        }
        catch (e) {
            if (candidate)
                void revoke(candidate);
            throw e;
        }
    }
    async function revoke(account) { try {
        await request('/auth/v1/logout?scope=local', {}, account.access_token);
    }
    catch { } }
    async function disconnect(store, guard) {
        const { owner, valid } = await scope(store, guard);
        const account = read(store, owner);
        check(valid);
        erase(store);
        generation++;
        pending.clear();
        if (account)
            void revoke(account);
    }
    function clear() {
        generation++;
        pending.clear();
        for (const [store] of adminStores) {
            try {
                const raw = obj(JSON.parse(p.storage.getItem(slot(store)) || 'null'));
                const account = normalSession(raw?.account, p.now(), true);
                erase(store);
                if (account)
                    void revoke(account);
            }
            catch {
                erase(store);
            }
        }
    }
    async function list(guard) {
        const { owner, valid } = await scope('boutique', guard);
        const result = [];
        for (const [store] of adminStores)
            if (read(store, owner))
                result.push(store);
        check(valid);
        return result;
    }
    // Existing authoritative seller RPCs recheck exact store owner for every operation.
    async function action(store, action, data, guard) {
        if (!ownerActions.includes(action))
            throw Error('Unsupported action.');
        if (action === 'fulfillment' && !['confirm', 'pack', 'ship', 'deliver', 'cancel', 'pay', 'receive_return', 'receive_return_damaged', 'refund_preview'].includes(String(data.action)))
            throw Error('Unsupported owner order action.');
        const { account, valid } = await current(store, guard);
        check(valid);
        const result = await rpc(store, account.access_token, action, data);
        check(valid);
        return result;
    }
    async function developer(store, action, data, guard) {
        if (!['status', 'propose', 'approve', 'reject', 'rollback'].includes(action))
            throw Error('Unsupported developer action.');
        const { account, valid } = await current(store, guard);
        check(valid);
        const result = await request('/rest/v1/rpc/ss_owner_developer_v1', { p_slug: 'ss-demo-' + store, p_action: action, p_data: data }, account.access_token);
        check(valid);
        return result;
    }
    async function developerPlan(store, instruction, consent, guard) {
        if (!consent || !instruction.trim() || instruction.length > 500)
            throw Error('Public design request and consent required.');
        const { account, valid } = await current(store, guard);
        check(valid);
        const res = await p.fetcher('https://salessathi-template-storefront.imtiazahmedoyon.workers.dev/api/owner-developer/plan', { method: 'POST', headers: { Authorization: 'Bearer ' + account.access_token, 'Content-Type': 'application/json' }, body: JSON.stringify({ store, instruction, consent: true }), credentials: 'omit', cache: 'no-store', redirect: 'error' });
        const raw = obj(await res.json().catch(() => null));
        check(valid);
        if (!res.ok || !raw?.proposal)
            throw Error('AI developer plan unavailable.');
        return raw.proposal;
    }
    async function developerHealth(store, guard) {
        const { account, valid } = await current(store, guard);
        check(valid);
        const res = await p.fetcher('https://salessathi-template-storefront.imtiazahmedoyon.workers.dev/api/owner-developer/health?store=' + encodeURIComponent(store), { method: 'POST', headers: { Authorization: 'Bearer ' + account.access_token }, credentials: 'omit', cache: 'no-store', redirect: 'error' });
        const raw = obj(await res.json().catch(() => null));
        check(valid);
        if (!res.ok || raw?.slug !== 'ss-demo-' + store)
            throw Error('Health unavailable');
        return raw;
    }
    async function wizard(store, action, data, guard) {
        if (!['list', 'save', 'preview', 'approve', 'launch', 'pause', 'resume', 'set_sample_cod', 'set_human_inbox'].includes(action))
            throw Error('Unsupported wizard action.');
        const { account, valid } = await current(store, guard);
        check(valid);
        const result = await request('/rest/v1/rpc/ss_website_launch_v1', { p_source_slug: 'ss-demo-' + store, p_action: action, p_data: data }, account.access_token);
        check(valid);
        return result;
    }
    async function ownerOps(store, action, data, guard) {
        if (!ownerOpsActions.includes(action))
            throw Error('Unsupported owner operation.');
        const { account, valid } = await current(store, guard);
        check(valid);
        const result = await request('/rest/v1/rpc/ss_template_owner_ops_v1', { p_slug: 'ss-demo-' + store, p_action: action, p_data: data }, account.access_token);
        check(valid);
        return result;
    }
    async function dynamicDeveloper(source, target, action, data, guard) {
        if (target.length > 40 || !/^ss-shop-[a-z0-9][a-z0-9-]{0,30}[a-z0-9]$/.test(target) || !['status', 'propose', 'approve', 'reject', 'rollback'].includes(action) || Object.hasOwn(data, 'checkoutEnabled'))
            throw Error('Unsupported launched website developer action.');
        const { account, valid } = await current(source, guard);
        check(valid);
        const result = await request('/rest/v1/rpc/ss_wizard_controller_developer_v1', { p_source_slug: 'ss-demo-' + source, p_target_slug: target, p_action: action, p_data: data }, account.access_token);
        check(valid);
        return result;
    }
    async function dynamicDeveloperHealth(source, target, guard) {
        if (target.length > 40 || !/^ss-shop-[a-z0-9][a-z0-9-]{0,30}[a-z0-9]$/.test(target))
            throw Error('Invalid launched website');
        const { account, valid } = await current(source, guard);
        check(valid);
        const u = 'https://salessathi-template-storefront.imtiazahmedoyon.workers.dev/api/owner-developer/health?store=' + encodeURIComponent(source) + '&target=' + encodeURIComponent(target);
        const res = await p.fetcher(u, { method: 'POST', headers: { Authorization: 'Bearer ' + account.access_token }, credentials: 'omit', cache: 'no-store', redirect: 'error' });
        const raw = obj(await res.json().catch(() => null));
        check(valid);
        if (!res.ok || raw?.slug !== target)
            throw Error('Health unavailable');
        return raw;
    }
    async function dynamicSites(source, guard) {
        const { account, valid } = await current(source, guard);
        check(valid);
        const result = await request('/rest/v1/rpc/ss_wizard_controller_sites_v1', { p_source_slug: 'ss-demo-' + source }, account.access_token);
        check(valid);
        return result;
    }
    async function dynamicAction(source, target, action, data, guard) {
        if (!verifiedDynamicSlug(target) || ![...ownerActions, ...dynamicCatalogActions].includes(action))
            throw Error('Unsupported launched website action.');
        if (action === 'fulfillment' && !['confirm', 'pack', 'ship', 'deliver', 'cancel', 'pay', 'receive_return', 'receive_return_damaged', 'refund_preview'].includes(String(data.action)))
            throw Error('Unsupported owner fulfillment action.');
        const { account, valid } = await current(source, guard);
        check(valid);
        const result = await request('/rest/v1/rpc/ss_wizard_controller_account_v1', { p_source_slug: 'ss-demo-' + source, p_target_slug: target, p_action: action, p_data: data }, account.access_token);
        check(valid);
        return result;
    }
    async function dynamicOwnerOps(source, target, action, data, guard) {
        if (!verifiedDynamicSlug(target) || !ownerOpsActions.includes(action))
            throw Error('Unsupported launched website operation.');
        const { account, valid } = await current(source, guard);
        check(valid);
        const result = await request('/rest/v1/rpc/ss_wizard_owner_ops_v1', { p_source_slug: 'ss-demo-' + source, p_target_slug: target, p_action: action, p_data: data }, account.access_token);
        check(valid);
        return result;
    }
    return { connect, disconnect, clear, list, action, developer, developerPlan, developerHealth, wizard, ownerOps, dynamicDeveloper, dynamicDeveloperHealth, dynamicSites, dynamicAction, dynamicOwnerOps };
}
