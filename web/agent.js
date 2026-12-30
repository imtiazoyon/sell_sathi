var SalesAgent = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // src/runtime/rule-agent.ts
  var rule_agent_exports = {};
  __export(rule_agent_exports, {
    interpret: () => interpret,
    reply: () => reply
  });
  var rec = (v) => v !== null && typeof v === "object" && !Array.isArray(v) ? v : null;
  var whole = (v) => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
  var digits = (x) => String(x).replace(/[০-৯]/g, (c) => String("\u09E6\u09E7\u09E8\u09E9\u09EA\u09EB\u09EC\u09ED\u09EE\u09EF".indexOf(c)));
  function products(raw) {
    return Array.isArray(raw) ? raw.flatMap((v) => {
      const p = rec(v);
      return p && whole(p.id) && p.id > 0 && typeof p.name === "string" && typeof p.active === "boolean" && whole(p.stock) && whole(p.price_paisa) ? [{ id: p.id, name: p.name, active: p.active, stock: p.stock, price_paisa: p.price_paisa }] : [];
    }) : [];
  }
  function interpret(input, raw) {
    const q = String(input).trim(), n = q.toLowerCase();
    if (/^(অর্ডার|order)\s*[:：]/i.test(q)) {
      const parts = q.slice(q.search(/[:：]/) + 1).split("|").map((x) => x.trim());
      if (parts.length !== 3 || !parts[0] || parts[0].length > 160) return { kind: "error", message: "\u09AB\u09B0\u09AE\u09CD\u09AF\u09BE\u099F: \u0985\u09B0\u09CD\u09A1\u09BE\u09B0: \u0995\u09CD\u09B0\u09C7\u09A4\u09BE | \u09AA\u09A3\u09CD\u09AF\u09C7\u09B0 \u09A8\u09BE\u09AE | \u09AA\u09B0\u09BF\u09AE\u09BE\u09A3" };
      const found = products(raw).filter((p) => p.active && p.name.trim().toLowerCase() === parts[1].toLowerCase()), qty = Number(digits(parts[2]));
      if (found.length !== 1) return { kind: "error", message: "\u09B8\u09A0\u09BF\u0995 \u0993 \u0985\u09A8\u09A8\u09CD\u09AF \u09AA\u09A3\u09CD\u09AF\u09C7\u09B0 \u09A8\u09BE\u09AE \u09B2\u09BF\u0996\u09C1\u09A8\u0964" };
      if (!Number.isInteger(qty) || qty < 1 || qty > 1e3 || qty > found[0].stock) return { kind: "error", message: "\u09AC\u09B0\u09CD\u09A4\u09AE\u09BE\u09A8 \u09B8\u09CD\u099F\u0995\u09C7\u09B0 \u09AE\u09A7\u09CD\u09AF\u09C7 \u09B8\u09A0\u09BF\u0995 \u09AA\u09B0\u09BF\u09AE\u09BE\u09A3 \u09A6\u09BF\u09A8\u0964" };
      return { kind: "draft", customer: parts[0], product: found[0], qty };
    }
    if (/রিস্টক|restock|পুনরায়|আনা উচিত|কিনতে|চাহিদা|forecast/.test(n)) return { kind: "restock" };
    if (/পেন্ডিং|pending|অর্ডার|order/.test(n)) return { kind: "pending" };
    if (/স্টক|stock|inventory|পণ্য|product/.test(n)) return { kind: "stock" };
    if (/বিক্রি|sales|revenue|সেল|মাস/.test(n)) return { kind: "sales" };
    return { kind: "help" };
  }
  function reply(intent, s, fmt, number) {
    const m = rec(rec(s)?.metrics), missing = "\u09AC\u09CD\u09AF\u09AC\u09B8\u09BE\u09B0 \u09A4\u09A5\u09CD\u09AF \u09AF\u09BE\u099A\u09BE\u0987 \u0995\u09B0\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF\u0964 \u0986\u09AC\u09BE\u09B0 \u09B0\u09BF\u09AB\u09CD\u09B0\u09C7\u09B6 \u0995\u09B0\u09C1\u09A8\u0964";
    switch (intent.kind) {
      case "error":
        return intent.message;
      case "draft":
        return "\u0996\u09B8\u09A1\u09BC\u09BE \u0985\u09B0\u09CD\u09A1\u09BE\u09B0: " + intent.customer + " \u2014 " + intent.product.name + " \xD7 " + number(intent.qty) + ", " + fmt(intent.product.price_paisa * intent.qty) + "\u0964 \u09A8\u09BF\u09B6\u09CD\u099A\u09BF\u09A4 \u0995\u09B0\u09B2\u09C7 \u0985\u09AA\u09C7\u0995\u09CD\u09B7\u09AE\u09BE\u09A3 \u0985\u09B0\u09CD\u09A1\u09BE\u09B0 \u09B9\u09AC\u09C7; \u098F\u0996\u09A8 \u09B8\u09CD\u099F\u0995 \u0995\u09AE\u09AC\u09C7 \u09A8\u09BE\u0964";
      case "sales":
        return m && whole(m.monthly_paid_paisa) && whole(m.monthly_paid_orders) ? "\u098F\u0987 \u09AE\u09BE\u09B8\u09C7 \u09AA\u09C7\u09AE\u09C7\u09A8\u09CD\u099F \u09AA\u09BE\u0993\u09AF\u09BC\u09BE, \u09AC\u09BE\u09A4\u09BF\u09B2 \u09A8\u09AF\u09BC: " + fmt(m.monthly_paid_paisa) + "\u0964 paid \u0985\u09B0\u09CD\u09A1\u09BE\u09B0 " + number(m.monthly_paid_orders) + "\u099F\u09BF\u0964" : missing;
      case "pending":
        return m && whole(m.pending_orders) && whole(m.old_pending) ? "\u0985\u09AA\u09C7\u0995\u09CD\u09B7\u09AE\u09BE\u09A3 \u0985\u09B0\u09CD\u09A1\u09BE\u09B0 " + number(m.pending_orders) + "\u099F\u09BF; \u09E8\u09EA \u0998\u09A3\u09CD\u099F\u09BE\u09B0 \u09AC\u09C7\u09B6\u09BF \u0985\u09AA\u09C7\u0995\u09CD\u09B7\u09BE\u09AF\u09BC " + number(m.old_pending) + "\u099F\u09BF\u0964" : missing;
      case "stock": {
        if (!m || !whole(m.product_count) || !whole(m.stock_units) || !Array.isArray(m.low_stock)) return missing;
        const low = m.low_stock.map(rec);
        if (low.some((p) => !p || typeof p.name !== "string" || !whole(p.stock))) return missing;
        return "\u09B8\u0995\u09CD\u09B0\u09BF\u09AF\u09BC \u09AA\u09A3\u09CD\u09AF " + number(m.product_count) + "\u099F\u09BF, \u09AE\u09CB\u099F \u09B8\u09CD\u099F\u0995 " + number(m.stock_units) + "\u0964 \u0995\u09AE \u09B8\u09CD\u099F\u0995: " + (low.flatMap((p) => p && typeof p.name === "string" && whole(p.stock) ? [p.name + " (" + number(p.stock) + ")"] : []).join(", ") || "\u0995\u09CB\u09A8\u09CB\u099F\u09BF \u09A8\u09AF\u09BC") + "\u0964";
      }
      case "restock": {
        if (!m || !Array.isArray(m.demand)) return missing;
        const rows = m.demand.map(rec);
        if (rows.some((p) => !p || typeof p.name !== "string" || typeof p.history_sufficient !== "boolean" || p.history_sufficient && !whole(p.suggested_restock))) return missing;
        const suggestions = rows.flatMap((p) => p && p.history_sufficient && whole(p.suggested_restock) && p.suggested_restock > 0 ? [p.name + " " + number(p.suggested_restock) + "\u099F\u09BF"] : []), unavailable = rows.filter((p) => p && !p.history_sufficient).length;
        return (suggestions.length ? "\u09ED \u09A6\u09BF\u09A8\u09C7\u09B0 \u09B8\u09BE\u09A7\u09BE\u09B0\u09A3 \u099A\u09BE\u09B9\u09BF\u09A6\u09BE \u0993 \u09E8 \u0987\u0989\u09A8\u09BF\u099F \u09B8\u09C7\u09AB\u099F\u09BF \u09B8\u09CD\u099F\u0995\u09C7\u09B0 \u0985\u09A8\u09C1\u09AE\u09BE\u09A8: " + suggestions.join(", ") : "\u098F\u0996\u09A8 \u09A8\u09BF\u09B0\u09CD\u09AD\u09B0\u09AF\u09CB\u0997\u09CD\u09AF \u09B0\u09BF\u09B8\u09CD\u099F\u0995 \u09B8\u09C1\u09AA\u09BE\u09B0\u09BF\u09B6 \u09A8\u09C7\u0987\u0964") + (unavailable ? " " + number(unavailable) + "\u099F\u09BF \u09AA\u09A3\u09CD\u09AF\u09C7\u09B0 \u09AA\u09B0\u09CD\u09AF\u09BE\u09AA\u09CD\u09A4 \u09AC\u09BF\u0995\u09CD\u09B0\u09BF\u09B0 \u0987\u09A4\u09BF\u09B9\u09BE\u09B8 \u09A8\u09C7\u0987\u0964" : "") + " \u098F\u099F\u09BF \u0986\u09A8\u09C1\u09AE\u09BE\u09A8\u09BF\u0995, \u0995\u09C7\u09A8\u09BE\u0995\u09BE\u099F\u09BE \u09A8\u09BF\u099C\u09C7 \u09A5\u09C7\u0995\u09C7 \u09B9\u09AC\u09C7 \u09A8\u09BE\u0964";
      }
      default:
        return "\u0986\u09AE\u09BF \u0986\u09AA\u09BE\u09A4\u09A4 \u09A8\u09BF\u09AF\u09BC\u09AE\u09AD\u09BF\u09A4\u09CD\u09A4\u09BF\u0995 \u09AC\u09CD\u09AF\u09AC\u09B8\u09BE \u09B8\u09B9\u0995\u09BE\u09B0\u09C0\u0964 \u09B2\u09BF\u0996\u09C1\u09A8: \u098F\u0987 \u09AE\u09BE\u09B8\u09C7\u09B0 \u09AC\u09BF\u0995\u09CD\u09B0\u09BF, \u0995\u09AE \u09B8\u09CD\u099F\u0995, \u09AA\u09C7\u09A8\u09CD\u09A1\u09BF\u0982 \u0985\u09B0\u09CD\u09A1\u09BE\u09B0, \u09B0\u09BF\u09B8\u09CD\u099F\u0995, \u0985\u09A5\u09AC\u09BE \u0985\u09B0\u09CD\u09A1\u09BE\u09B0: \u0995\u09CD\u09B0\u09C7\u09A4\u09BE | \u09AA\u09A3\u09CD\u09AF | \u09AA\u09B0\u09BF\u09AE\u09BE\u09A3\u0964";
    }
  }
  return __toCommonJS(rule_agent_exports);
})();
if(typeof module!=='undefined')module.exports=SalesAgent;
