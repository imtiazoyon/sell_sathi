package com.salessathi.frontend.nativeapp.data;
import java.io.IOException;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import org.json.*;
/** Server finance amounts are exact decimals; a null/unknown amount never becomes zero. */
public final class FinancePolicy {
    private FinancePolicy(){}
    public static final String[] CATEGORIES={"rent","shipping","marketing","salary","utilities","other"};
    public static boolean period(int days){return days==7||days==30||days==90;}
    public static BigDecimal inputAmount(String raw,boolean zeroAllowed)throws IOException{
        try{StringBuilder s=new StringBuilder();for(char c:raw.trim().toCharArray())s.append(c>='০'&&c<='৯'?(char)('0'+c-'০'):c);if(!s.toString().matches("[0-9]{1,9}(\\.[0-9]{1,2})?"))throw new Exception();BigDecimal n=new BigDecimal(s.toString());if(n.signum()<0||(!zeroAllowed&&n.signum()==0)||n.compareTo(new BigDecimal("100000000"))>0)throw new Exception();return n;}catch(Exception e){throw new IOException("সঠিক টাকা লিখুন; সর্বোচ্চ ১০ কোটি, ২ decimal।");}}
    public static BigDecimal reportAmount(JSONObject o,String key){if(o==null||o.isNull(key))return null;try{BigDecimal d=new BigDecimal(o.get(key).toString());return d.scale()>=-18&&d.scale()<=2&&d.precision()<=30&&d.abs().compareTo(new BigDecimal("1000000000000000000"))<=0?d:null;}catch(Exception e){return null;}}
    public static String money(BigDecimal value){if(value==null)return "অজানা";java.text.NumberFormat f=java.text.NumberFormat.getNumberInstance(Locale.US);f.setMaximumFractionDigits(2);return "৳"+f.format(value);}
    public static final class Report{
        public final JSONObject data;public final LocalDate from,to;public final boolean complete;public final BigDecimal net;
        Report(JSONObject data,LocalDate from,LocalDate to,boolean complete,BigDecimal net){this.data=data;this.from=from;this.to=to;this.complete=complete;this.net=net;}
    }
    public static Report parse(JSONObject r,int days)throws Exception{
        if(!period(days)||r==null||MarketNotices.integer(r,"days")!=days||r.optJSONArray("products")==null||r.optJSONArray("expense_rows")==null)throw new IOException("Invalid finance report");
        LocalDate from,to;try{from=LocalDate.parse(r.getString("from"));to=LocalDate.parse(r.getString("to"));if(!from.plusDays(days-1L).equals(to))throw new Exception();}catch(Exception invalid){throw new IOException("Invalid finance dates");}
        for(String k:new String[]{"net_sales","delivery_fees","known_cogs","expenses","refunds_recorded","pending_refunds"}){BigDecimal n=reportAmount(r,k);if(n==null||n.signum()<0)throw new IOException("Invalid finance amount");}
        for(String k:new String[]{"missing_cost_lines","missing_cost_units","paid_orders","undated_paid","return_orders","expense_count"})if(MarketNotices.integer(r,k)<0)throw new IOException("Invalid finance count");
        boolean complete=r.optLong("missing_cost_lines")==0&&r.optLong("undated_paid")==0&&r.optLong("return_orders")==0;
        BigDecimal n=complete?reportAmount(r,"net_result"):null;if(n!=null&&n.compareTo(reportAmount(r,"net_sales").add(reportAmount(r,"delivery_fees")).subtract(reportAmount(r,"known_cogs")).subtract(reportAmount(r,"expenses")))!=0)throw new IOException("Inconsistent finance result");return new Report(r,from,to,complete&&n!=null,n);
    }
    public static JSONObject cost(long product,long revision,String input,boolean clear)throws Exception{if(product<1||product>Integer.MAX_VALUE||revision<0||revision>Integer.MAX_VALUE)throw new IOException("Invalid cost revision");return ControllerApi.obj("p_product",product,"p_revision",revision,"p_cost",clear?JSONObject.NULL:inputAmount(input,true));}
    public static JSONObject expense(String key,String date,String category,String description,String amount,LocalDate today)throws Exception{
        UUID.fromString(key);LocalDate day;try{if(!date.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}"))throw new Exception();day=LocalDate.parse(date);if(day.isBefore(LocalDate.of(2000,1,1))||day.isAfter(today))throw new Exception();}catch(Exception e){throw new IOException("খরচের তারিখ বর্তমান বাংলাদেশ তারিখের পরে হতে পারবে না।");}
        String desc=description.trim();if(desc.isEmpty()||desc.codePointCount(0,desc.length())>160||!Arrays.asList(CATEGORIES).contains(category))throw new IOException("খরচের category ও বিবরণ (১–১৬০) যাচাই করুন।");return ControllerApi.obj("p_key",key,"p_date",day.toString(),"p_category",category,"p_description",desc,"p_amount",inputAmount(amount,false));
    }
}
