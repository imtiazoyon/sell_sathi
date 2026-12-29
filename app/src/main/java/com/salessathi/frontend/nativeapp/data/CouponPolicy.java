package com.salessathi.frontend.nativeapp.data;
import java.io.IOException;
import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.*;
import org.json.*;

/** Exact currently deployed Market coupon RPC contract, preview-only COD. */
public final class CouponPolicy {
    private CouponPolicy(){}
    private static long integer(String s,long min,long max,String label)throws IOException{
        try{StringBuilder n=new StringBuilder();for(char c:s.trim().toCharArray())n.append(c>='০'&&c<='৯'?(char)('0'+c-'০'):c);if(!n.toString().matches("[0-9]{1,15}"))throw new Exception();long v=Long.parseLong(n.toString());if(v<min||v>max)throw new Exception();return v;}catch(Exception e){throw new IOException(label+" "+min+"–"+max+" এর পূর্ণসংখ্যা দিন।");}}
    public static JSONObject build(String code,String kind,String value,String min,String max,String start,String end,String uses,String buyer,boolean active,long revision)throws Exception{
        String c=code.trim().toUpperCase(Locale.ROOT);if(!c.matches("[A-Z0-9][A-Z0-9_-]{2,19}")||!Arrays.asList("fixed","percent").contains(kind))throw new IOException("Coupon code ৩–২০ A-Z/0-9/_/- এবং সঠিক discount type দিন।");
        long v=integer(value,1,kind.equals("percent")?100:100000000,"Discount"),mins=integer(min,0,100000000000L,"Minimum subtotal"),maximum=0;if(!max.trim().isEmpty())maximum=integer(max,1,100000000000L,"Maximum discount");
        LocalDate s,e;try{if(!start.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}")||!end.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}"))throw new Exception();s=LocalDate.parse(start);e=LocalDate.parse(end);if(s.getYear()<1||e.isBefore(s)||ChronoUnit.DAYS.between(s,e)>366)throw new Exception();}catch(Exception invalid){throw new IOException("Valid YYYY-MM-DD dates দিন; সর্বোচ্চ ৩৬৬ দিনের range।");}
        long u=integer(uses,1,100,"Max uses"),b=integer(buyer,1,u,"Per customer"),rev=integer(String.valueOf(revision),0,999999999999999L,"Revision");
        return ControllerApi.obj("code",c,"kind",kind,"value",v,"min_subtotal",mins,"max_discount",maximum==0?JSONObject.NULL:maximum,"starts_on",s.toString(),"ends_on",e.toString(),"max_uses",u,"per_buyer_limit",b,"active",active,"revision",rev);
    }
    public static JSONObject validate(JSONObject p)throws Exception{
        if(p==null||p.length()!=11||!(p.opt("active") instanceof Boolean))throw new IOException("Incomplete coupon fields");
        for(String field:new String[]{"value","min_subtotal","max_uses","per_buyer_limit","revision"})if(!(p.opt(field) instanceof Number))throw new IOException("Invalid coupon numeric shape");
        if(!p.has("max_discount")||(!p.isNull("max_discount")&&!(p.opt("max_discount") instanceof Number)))throw new IOException("Invalid discount cap");
        return build(p.getString("code"),p.getString("kind"),p.get("value").toString(),p.get("min_subtotal").toString(),p.isNull("max_discount")?"":p.get("max_discount").toString(),p.getString("starts_on"),p.getString("ends_on"),p.get("max_uses").toString(),p.get("per_buyer_limit").toString(),p.getBoolean("active"),integer(p.get("revision").toString(),0,999999999999999L,"Revision"));
    }
    public static JSONObject toggle(JSONObject c)throws Exception{return build(c.getString("code"),c.getString("kind"),c.get("value").toString(),c.get("min_subtotal").toString(),c.isNull("max_discount")?"":c.get("max_discount").toString(),c.getString("starts_on"),c.getString("ends_on"),c.get("max_uses").toString(),c.get("per_buyer_limit").toString(),!c.getBoolean("active"),c.getLong("revision"));}
}
