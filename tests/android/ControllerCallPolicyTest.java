import com.salessathi.frontend.nativeapp.data.*;
import org.json.*;
import static com.salessathi.frontend.nativeapp.data.ControllerApi.obj;
public final class ControllerCallPolicyTest{
 static void yes(boolean b){if(!b)throw new AssertionError();}
 public static void main(String[] args)throws Exception{
  String id="00000000-0000-4000-8000-000000000001",t="00000000-0000-4000-8000-000000000002";
  JSONObject ring=obj("id",id,"thread_id",t,"direction","buyer","phase","ringing","mine",JSONObject.NULL,"incoming",true,"server_now","2026-12-29T00:00:00Z","ring_until","2026-12-29T00:00:10Z");
  yes(HumanCallPolicy.incoming(ring,"admin"));yes(!HumanCallPolicy.incoming(ring,"buyer"));yes(HumanCallPolicy.duration(ring,"ring_until")==10000);yes(!HumanCallPolicy.fallback(ring,"admin"));yes(HumanCallPolicy.exact(ring,id,t));
  ring.put("server_now","2026-12-29T00:00:10Z");yes(!HumanCallPolicy.incoming(ring,"admin"));ring.put("phase","human").put("mine",true);yes(HumanCallPolicy.winner(ring,id));ring.put("mine",false);yes(!HumanCallPolicy.winner(ring,id));
  yes(HumanCallPolicy.description(obj("type","offer","sdp","v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n"),"offer"));yes(!HumanCallPolicy.description(obj("type","offer","sdp","v=0\nm=audio 9 x\nm=video 9 x"),"offer"));
  yes(!HumanCallPolicy.row(null)&&!HumanCallPolicy.description(null,"offer")&&HumanCallPolicy.duration(null,"ring_until")==0);
  yes(!HumanCallPolicy.description(obj("type","offer","sdp","v=0\nm=audio 9 x\nm=application 9 x"),"offer"));
  yes(!HumanCallPolicy.exact(ring,id,"wrong")&&!HumanCallPolicy.winner(ring,"wrong"));
  ring.put("server_now","2026-12-29T00:00:20Z");yes(HumanCallPolicy.duration(ring,"ring_until")==0);
  yes(AudioRoutePolicy.proximity(true,true,true,true,AudioRoutePolicy.EARPIECE));yes(!AudioRoutePolicy.proximity(true,true,true,true,AudioRoutePolicy.SPEAKER));yes(!AudioRoutePolicy.proximity(true,true,true,false,AudioRoutePolicy.EARPIECE));yes(!AudioRoutePolicy.proximity(true,false,true,true,AudioRoutePolicy.EARPIECE));yes(!AudioRoutePolicy.success(AudioRoutePolicy.SPEAKER,AudioRoutePolicy.EARPIECE,true));
  System.out.println("PASS native admin call routing, elapsed timeout, first winner, audio-only SDP, confirmed route and proximity guard");
 }
}
