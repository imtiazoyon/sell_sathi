package com.salessathi.frontend.nativeapp.data;
import org.json.*;
import java.io.IOException;
import java.time.*;

/** Original SalesSathi shop's deterministic server rule, explicitly not Market or AI. */
public final class AutomationSnapshot {
    public static final int MAX_THRESHOLD=1000000;
    public final boolean enabled;public final int threshold;public final JSONObject metrics,alerts;public final Instant checkedAt;
    private AutomationSnapshot(boolean enabled,int threshold,JSONObject metrics,JSONObject alerts,Instant checkedAt){this.enabled=enabled;this.threshold=threshold;this.metrics=metrics;this.alerts=alerts;this.checkedAt=checkedAt;}
    public static int threshold(String raw)throws IOException{
        try{String s=raw.trim();StringBuilder ascii=new StringBuilder();for(char c:s.toCharArray()){if(c>='০'&&c<='৯')ascii.append((char)('0'+c-'০'));else ascii.append(c);}
            if(!ascii.toString().matches("[0-9]{1,7}"))throw new Exception();int n=Integer.parseInt(ascii.toString());if(n>MAX_THRESHOLD)throw new Exception();return n;}catch(Exception e){throw new IOException("০ থেকে ১০,০০,০০০ এর মধ্যে পূর্ণসংখ্যা দিন।");}}
    public static AutomationSnapshot parse(JSONObject value)throws IOException{
        if(value==null||!"owner".equals(value.optString("role"))||!(value.opt("enabled") instanceof Boolean))throw new IOException("Original owner permission required");
        long t=MarketNotices.integer(value,"threshold");JSONObject metrics=value.optJSONObject("metrics");if(t<0||t>MAX_THRESHOLD||metrics==null||metrics.optJSONArray("low_stock")==null)throw new IOException("Invalid automation snapshot");
        Instant checked=null;JSONObject last=value.optJSONObject("last_run"),alerts=null;
        if(last!=null){checked=MarketNotices.date(last.optString("checked_at"));alerts=last.optJSONObject("alerts");if(checked==null||alerts==null)throw new IOException("Invalid last check record");}
        return new AutomationSnapshot(value.optBoolean("enabled"),(int)t,metrics,alerts,checked);
    }
}
