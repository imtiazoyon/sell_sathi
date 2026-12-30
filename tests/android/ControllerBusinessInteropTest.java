package com.salessathi.frontend.nativeapp.ui;

import com.salessathi.frontend.nativeapp.data.*;
import org.json.*;
import java.io.IOException;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Collections;
import java.util.UUID;
import static com.salessathi.frontend.nativeapp.data.ControllerApi.obj;

/** Same Java callers run against original Stage 9 and the Kotlin policy implementation. */
public final class ControllerBusinessInteropTest {
    private interface Checked { void run() throws Exception; }
    private static void yes(boolean value, String label) { if (!value) throw new AssertionError(label); }
    private static void reject(Checked operation, String label) throws Exception {
        try { operation.run(); throw new AssertionError(label); } catch (IOException expected) {}
    }

    public static void main(String[] args) throws Exception {
        yes(AutomationSnapshot.MAX_THRESHOLD == 1000000 && AutomationSnapshot.threshold(" ১০০০০০০ ") == 1000000,
                "original shop maximum Bangla threshold");
        reject(() -> AutomationSnapshot.threshold("১০০০০০১"), "threshold upper cap");
        reject(() -> AutomationSnapshot.threshold(null), "null threshold");
        JSONObject state = obj("role", "owner", "enabled", true, "threshold", 3, "metrics", obj("low_stock", new JSONArray()));
        AutomationSnapshot automation = AutomationSnapshot.parse(state);
        yes(automation.enabled && automation.threshold == 3 && automation.checkedAt == null && automation.alerts == null
                && automation.metrics.getJSONArray("low_stock").length() == 0, "nullable historical automation record");
        reject(() -> AutomationSnapshot.parse(new JSONObject(state.toString()).put("role", "staff")), "owner permission");
        reject(() -> AutomationSnapshot.parse(new JSONObject(state.toString()).put("enabled", "true")), "typed enabled flag");
        reject(() -> AutomationSnapshot.parse(new JSONObject(state.toString()).put("last_run", obj("checked_at", "invalid"))), "malformed run");

        yes(FinancePolicy.inputAmount(" ১২.৩০ ", true).toPlainString().equals("12.30")
                && FinancePolicy.CATEGORIES.length == 6, "exact decimals and JVM category array");
        reject(() -> FinancePolicy.inputAmount("1.001", false), "amount precision");
        reject(() -> FinancePolicy.inputAmount(null, false), "null amount");
        yes(FinancePolicy.reportAmount(null, "unknown") == null && FinancePolicy.money(null).equals("অজানা")
                && FinancePolicy.reportAmount(obj("amount", "1000000000000000001"), "amount") == null, "unknown and exponent boundary");
        yes(FinancePolicy.cost(42, 0, null, true).isNull("p_cost"), "clear unknown cost");
        String key = "12345678-1234-4123-8123-123456789abc";
        JSONObject expenditure = FinancePolicy.expense(key, "2026-12-29", "shipping", " \uD83D\uDE00 ", "১.২৫", LocalDate.parse("2026-12-29"));
        yes(expenditure.getString("p_key").equals(key) && expenditure.getString("p_description").equals("\uD83D\uDE00")
                && new BigDecimal(expenditure.get("p_amount").toString()).compareTo(new BigDecimal("1.25")) == 0, "exact expense request");
        reject(() -> FinancePolicy.expense(key, "2026-12-30", "shipping", "sample", "1.25", LocalDate.parse("2026-12-29")), "future expense");

        JSONObject product = obj("id", 42, "revision", 3, "title", "Fixture", "category", "Demo", "description", "",
                "price", 100, "stock", 5, "active", true);
        String[] input = CatalogDraft.exportRow(product);
        input[6] = "7";
        CatalogDraft draft = CatalogDraft.stage(Collections.singletonList(input), new JSONArray().put(product));
        yes(CatalogDraft.LIMIT == 550 && CatalogDraft.MUTABLE.length == 6 && draft.canApply() &&
                draft.changes.get(0).fields.contains("stock") && draft.changes.get(0).inputRow == 2 &&
                draft.changes.get(0).old.getInt("stock") == 5, "exact revision and old stock preview");
        String previewKey = draft.key;
        JSONArray payload = draft.payload();
        payload.getJSONObject(0).put("stock", 99);
        yes(draft.payload().getJSONObject(0).getInt("stock") == 7 && draft.key.equals(previewKey) && UUID.fromString(previewKey).toString().equals(previewKey), "independent payload");
        CatalogDraft.revalidate(draft.payload(), new JSONArray().put(product));
        reject(() -> CatalogDraft.revalidate(draft.payload(), new JSONArray().put(new JSONObject(product.toString()).put("revision", 4))), "revision guard");
        try { draft.changes.clear(); throw new AssertionError("mutable preview"); } catch (UnsupportedOperationException expected) {}
        String[] formula = input.clone(); formula[2] = "  =1";
        yes(!CatalogDraft.stage(Collections.singletonList(formula), new JSONArray().put(product)).canApply(), "formula-like text rejected");
        yes(!CatalogDraft.stage(null, new JSONArray()).canApply(), "missing batch rejected");

        JSONObject order = obj("id", 7, "status", "confirmed", "fulfillment_version", 1, "fulfillment_status", "delivered",
                "paid", true, "total", 100, "discount_amount", 10, "refund_status", "none",
                "items", new JSONArray().put(obj("product_id", 42, "title", "Fixture", "quantity", 2, "price", 50)),
                "fulfillment_events", new JSONArray().put(obj("event", "cod_recorded_preview", "at", "2026-12-28T18:00:00Z")));
        JSONArray orders = new JSONArray().put(order), products = new JSONArray().put(product);
        yes(NativeAnalytics.DHAKA.getId().equals("Asia/Dhaka") && NativeAnalytics.payDate(order, null).equals(LocalDate.parse("2026-12-29"))
                && NativeAnalytics.merchandise(order) == 90, "Bangladesh date and net merchandise");
        NativeAnalytics.Sales sales = NativeAnalytics.sales(orders, products, null, 7, LocalDate.parse("2026-12-29"));
        yes(sales.high.size() == 1 && sales.high.get(0).units == 2 && sales.high.get(0).gross == 100.0
                && sales.low.isEmpty() && sales.unrecorded == 0, "native chart fields");
        sales.high.clear();
        yes(orders.length() == 1, "detached native sales list");
        RestockAnalysis restock = RestockAnalysis.build(obj("products", products, "orders", orders, "audit", new JSONArray()),
                7, Instant.parse("2026-12-29T05:00:00Z"));
        yes(restock.partialToday == 2 && restock.units == 0 && restock.rows.get(0).stock == 5L &&
                restock.rows.get(0).pace == null && restock.rows.get(0).flag == RestockAnalysis.Flag.REVIEW, "partial day and no fake pace");
        try { restock.rows.clear(); throw new AssertionError("mutable restock view"); } catch (UnsupportedOperationException expected) {}

        RequestKey requestKey = new RequestKey();
        String first = requestKey.get("action:fixture");
        yes(UUID.fromString(first).toString().equals(first) && requestKey.get("action:fixture").equals(first), "reuse exact request key");
        String second = requestKey.get("action:changed");
        yes(!second.equals(first) && requestKey.get("action:changed").equals(second), "changed payload new key");
        requestKey.clear();
        yes(!requestKey.get("action:changed").equals(second), "scope reset creates new key");
        System.out.println("PASS Controller business Java interop: owner rule, decimal/unknown finance, exact catalog preview, dated chart/restock and request-key lifecycle");
    }
}
