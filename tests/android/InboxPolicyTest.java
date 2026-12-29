import com.salessathi.frontend.nativeapp.data.InboxPolicy;
import java.time.Instant;
import org.json.*;
import static com.salessathi.frontend.nativeapp.data.ControllerApi.obj;
public final class InboxPolicyTest{
 static final String ID="00000000-0000-4000-8000-000000000001",OTHER="00000000-0000-4000-8000-000000000002";
 static void yes(boolean ok){if(!ok)throw new AssertionError();}
 interface Work{void run()throws Exception;}static void deny(Work w)throws Exception{try{w.run();throw new AssertionError();}catch(java.io.IOException expected){}}
 public static void main(String[] args)throws Exception{
  Instant now=Instant.parse("2026-12-29T00:00:00Z");JSONObject t=obj("id",ID,"buyer_name","পরীক্ষা","preview","পানি","unread_count",101,"human_until","2026-12-29T00:01:00Z","ai_wait_until","2026-12-29T00:00:20Z","last_role","buyer");
  for(InboxPolicy.Filter f:InboxPolicy.Filter.values())yes(InboxPolicy.matches(t,"পানি",f,now));
  yes(!InboxPolicy.matches(t,"apple",InboxPolicy.Filter.ALL,now));yes(!InboxPolicy.matches(t,"",InboxPolicy.Filter.HUMAN,now.plusSeconds(61)));
  JSONObject m=obj("id",5,"sender_role","admin","body","reply","sent_at",now.toString(),"thread_id",ID);
  JSONObject page=obj("thread_id",ID,"messages",new JSONArray().put(m),"has_more",false);
  yes(InboxPolicy.history(ID,6L,page).rows.length()==1);deny(()->InboxPolicy.history(OTHER,null,page));deny(()->InboxPolicy.history(ID,5L,page));deny(()->InboxPolicy.history(ID,null,obj("thread_id",ID,"messages",new JSONArray().put(m).put(m),"has_more",false)));
  yes(InboxPolicy.receipt(ID,"reply",m).optLong("id")==5);deny(()->InboxPolicy.receipt(OTHER,"reply",m));deny(()->InboxPolicy.receipt(ID,"changed",m));m.put("sender_role","buyer");deny(()->InboxPolicy.receipt(ID,"reply",m));
  System.out.println("PASS strict per-thread history cursor, duplicate rejection, filters, admin receipt attribution");
 }
}
