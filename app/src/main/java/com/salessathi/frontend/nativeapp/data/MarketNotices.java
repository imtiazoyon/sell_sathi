package com.salessathi.frontend.nativeapp.data;
import org.json.*;
import java.time.*;
import java.util.*;
import java.io.IOException;

/** A privacy-minimal grouped Market notice projection: no buyer name, contact or chat body. */
public final class MarketNotices {
    public enum Kind { ORDER, MESSAGE, STOCK }
    public static final class Row {
        public final Kind kind;public final long id;public final String thread,status;public final long count;public final Instant date;
        Row(Kind kind,long id,String thread,String status,long count,Instant date){this.kind=kind;this.id=id;this.thread=thread;this.status=status;this.count=count;this.date=date;}
    }
    public final Instant asOf;public final List<Row> rows;public final int unreadThreads;public final long unreadMessages;
    private MarketNotices(Instant asOf,List<Row> rows){this.asOf=asOf;this.rows=Collections.unmodifiableList(rows);int t=0;long m=0;for(Row r:rows)if(r.kind==Kind.MESSAGE&&r.count>0){t++;m=Math.addExact(m,r.count);}unreadThreads=t;unreadMessages=m;}
    static Instant date(String s){try{return OffsetDateTime.parse(s).toInstant();}catch(Exception e){return null;}}
    static boolean thread(String s){try{return UUID.fromString(s).toString().equalsIgnoreCase(s);}catch(Exception e){return false;}}
    static long integer(JSONObject o,String key){try{Object x=o.opt(key);if(!(x instanceof Number))return -1;return new java.math.BigDecimal(x.toString()).longValueExact();}catch(Exception e){return -1;}}
    public static MarketNotices parse(JSONObject feed,JSONArray conv)throws IOException{
        if(feed==null||conv==null||!feed.optString("scope").matches("(?i)[0-9a-f]{64}"))throw new IOException("Invalid notification scope");
        Instant asOf=date(feed.optString("as_of"));JSONArray orders=feed.optJSONArray("orders"),msgs=feed.optJSONArray("messages"),stock=feed.optJSONArray("low_stock");
        if(asOf==null||orders==null||msgs==null||stock==null)throw new IOException("Invalid notification feed");
        Map<String,Row> rows=new LinkedHashMap<>();Set<String> recent=new HashSet<>();
        for(int i=0;i<Math.min(msgs.length(),50);i++){JSONObject m=msgs.optJSONObject(i);if(m!=null&&thread(m.optString("thread_id")))recent.add(m.optString("thread_id").toLowerCase(Locale.ROOT));}
        for(int i=0;i<Math.min(orders.length(),50);i++){JSONObject o=orders.optJSONObject(i);if(o==null)continue;long id=integer(o,"id");String state=o.optString("status");Instant at=date(o.optString("created_at"));
            if(id>0&&at!=null&&Arrays.asList("pending","confirmed","cancelled").contains(state))rows.put("o:"+id,new Row(Kind.ORDER,id,null,state,0,at));}
        for(int i=0;i<conv.length();i++){JSONObject t=conv.optJSONObject(i);if(t==null)continue;String id=t.optString("id").toLowerCase(Locale.ROOT);long latest=integer(t,"last_buyer_message_id"),count=integer(t,"unread_count");Instant at=date(t.optString("last_message_at"));
            if(!thread(id)||latest<=0||count<0||count>1000000000L||at==null||(count==0&&!recent.contains(id)))continue;
            String k="m:"+id;Row old=rows.get(k);if(old==null||latest>=old.id)rows.put(k,new Row(Kind.MESSAGE,latest,id,count>0?"unread":"read",count,at));}
        for(int i=0;i<Math.min(stock.length(),550);i++){JSONObject p=stock.optJSONObject(i);if(p==null)continue;long id=integer(p,"id"),qty=integer(p,"stock"),rev=integer(p,"revision");if(id>0&&qty>=0&&qty<=5&&rev>=0)rows.put("s:"+id,new Row(Kind.STOCK,id,null,"low_stock",qty,null));}
        List<Row> out=new ArrayList<>(rows.values());out.sort((x,y)->{
            if(x.kind==Kind.STOCK&&y.kind==Kind.STOCK){int n=Long.compare(x.count,y.count);return n!=0?n:Long.compare(x.id,y.id);}
            if(x.kind==Kind.STOCK)return 1;if(y.kind==Kind.STOCK)return -1;int n=y.date.compareTo(x.date);return n!=0?n:Long.compare(y.id,x.id);});
        return new MarketNotices(asOf,out);
    }
    public List<Row> filtered(Kind kind,boolean onlyUnread){List<Row> out=new ArrayList<>();for(Row x:rows)if((kind==null||x.kind==kind)&&(!onlyUnread||(x.kind==Kind.MESSAGE&&x.count>0)))out.add(x);return out;}
}
