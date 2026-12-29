import com.salessathi.frontend.nativeapp.data.*;
import com.salessathi.frontend.nativeapp.data.ControllerApi.Project;
import org.json.*;
import static com.salessathi.frontend.nativeapp.data.ControllerApi.obj;
public final class SessionSecurityTest {
    interface Work{void run()throws Exception;}
    static void denied(Work w)throws Exception{try{w.run();throw new AssertionError("unexpected allow");}catch(java.io.IOException expected){}}
    public static void main(String[] args)throws Exception{
        JSONObject main=obj("access_token","a.b.c","refresh_token","test-ref","expires_at",1234,"password","never");
        JSONObject input=obj("main",main,"uid","uid1","email","OWNER@example.test","shop",7,"market",JSONObject.NULL,"ignored","secret");
        JSONObject saved=SessionRecord.sanitize(input);
        if(saved.getInt("version")!=2||!saved.getString("email").equals("owner@example.test")||saved.toString().contains("never")||saved.has("ignored")||!saved.isNull("market"))throw new AssertionError("bounded sanitized partial session");
        denied(()->SessionRecord.sanitize(obj("version",99,"main",main,"uid","uid1","email","x@y","shop",7)));
        denied(()->SessionRecord.tokens(obj("access_token","bad\r\nheader","refresh_token","ref","expires_at",1234)));
        denied(()->SessionRecord.sanitize(obj("main",main,"market",main,"marketUid","uid2","uid","uid1","email","a@b","shop",0)));
        denied(()->SessionRecord.sanitize(obj("main",main,"market",main,"marketUid","uid2","uid","uid1","email","a@b","shop",7,"marketWorkspace","wrong")));
        TransportPolicy.verify(Project.MAIN,"/auth/v1/token?grant_type=password",true,null,null);
        TransportPolicy.verify(Project.MARKET,"/rest/v1/rpc/controller_connector_identity",true,"market.token",null);
        TransportPolicy.verify(Project.MAIN,"/rest/v1/rpc/ss_shops",true,"main.token",null);
        TransportPolicy.verify(Project.BRAIN,"/api/agent/chat",true,"main.token","market.token");
        denied(()->TransportPolicy.verify(Project.MARKET,"/rest/v1/rpc/ss_shops",true,"token",null));
        denied(()->TransportPolicy.verify(Project.MAIN,"/rest/v1/rpc/account_snapshot",true,"token",null));
        denied(()->TransportPolicy.verify(Project.MARKET,"/rest/v1/rpc/account_snapshot",true,"token","other"));
        denied(()->TransportPolicy.verify(Project.BRAIN,"/api/agent/chat",true,"one",null));
        denied(()->TransportPolicy.verify(Project.MARKET,"//other.example/",true,"token",null));
        denied(()->TransportPolicy.verify(Project.MAIN,"/auth/v1/user",false,"bad\nheader",null));
        denied(()->TransportPolicy.verify(Project.MAIN,"/auth/v1/token?grant_type=password",true,"token",null));
        System.out.println("PASS bounded partial session schema, no password/extraneous fields, scoped HTTP route/token validation, no header injection");
    }
}
