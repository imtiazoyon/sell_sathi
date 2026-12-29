import com.salessathi.frontend.nativeapp.data.*;
import com.salessathi.frontend.nativeapp.data.ControllerApi.Project;
public final class IntegrationTransportTest{
 interface Work{void run()throws Exception;}static void deny(Work w)throws Exception{try{w.run();throw new AssertionError("unexpected route");}catch(java.io.IOException ok){}}
 public static void main(String[] args)throws Exception{
  for(String rpc:new String[]{"controller_native_chat_send","market_human_call_create","market_human_call_poll","market_human_call_action","controller_backup_snapshot","controller_staff_save","controller_staff_revoke","controller_connector_identity"}){
   String path="/rest/v1/rpc/"+rpc;TransportPolicy.verify(Project.MARKET,path,true,"test-token",null);deny(()->TransportPolicy.verify(Project.MAIN,path,true,"test-token",null));deny(()->TransportPolicy.verify(Project.MARKET,path,true,"test-token","wrong-extra-token"));
  }
  for(String rpc:new String[]{"market_human_call_ai","market_ai_claim","controller_ai_usage_record","controller_staff_portal","ss_agent_run","market_human_call_expire"})deny(()->TransportPolicy.verify(Project.MARKET,"/rest/v1/rpc/"+rpc,true,"test-token",null));
  TransportPolicy.verify(Project.BRAIN,"/api/agent/chat",true,"test-main","test-market");
  deny(()->TransportPolicy.verify(Project.BRAIN,"/api/native/voice",true,"test-main","test-market"));
  System.out.println("PASS exact native transport routes, cross-project token deny, writer/AI mint absent");
 }
}
