package com.salessathi.frontend.nativeapp.data;
import java.math.BigDecimal;
import java.time.*;
import org.json.*;
public final class DashboardMetrics {
    public final int active,low,orders,pending,undated,invalidAmount;public final long stock;public final BigDecimal sales;
    private DashboardMetrics(int a,int l,int o,int p,int u,int bad,long q,BigDecimal sales){active=a;low=l;orders=o;pending=p;undated=u;invalidAmount=bad;stock=q;this.sales=sales;}
    private static BigDecimal monetary(JSONObject o,String k,boolean optional){Object n=o.opt(k);if((n==null||n==JSONObject.NULL)&&optional)return BigDecimal.ZERO;try{BigDecimal d=new BigDecimal(n.toString());if(d.signum()<0||d.precision()>30||d.scale()>2)return null;return d;}catch(Exception e){return null;}}
    public static DashboardMetrics of(JSONArray products,JSONArray orders,JSONArray audit,LocalDate today){
        int a=0,l=0,p=0,u=0,bad=0,total=0;long stock=0;BigDecimal sales=BigDecimal.ZERO;
        for(int i=0;i<products.length();i++){JSONObject x=products.optJSONObject(i);if(x==null||!x.optBoolean("active"))continue;a++;long s=MarketNotices.integer(x,"stock");if(s<0)continue;stock=Math.addExact(stock,s);if(s<=5)l++;}
        for(int i=0;i<orders.length();i++){JSONObject o=orders.optJSONObject(i);if(o==null)continue;total++;if("pending".equals(o.optString("status")))p++;if(!NativeAnalytics.paid(o))continue;LocalDate paid=NativeAnalytics.payDate(o,audit);if(paid==null){u++;continue;}if(!YearMonth.from(paid).equals(YearMonth.from(today))||paid.isAfter(today))continue;BigDecimal amount=monetary(o,"total",false),discount=monetary(o,"discount_amount",true);if(amount==null||discount==null){bad++;continue;}sales=sales.add(amount.subtract(discount).max(BigDecimal.ZERO));}
        return new DashboardMetrics(a,l,total,p,u,bad,stock,sales);
    }
}
