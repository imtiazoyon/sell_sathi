import com.salessathi.frontend.nativeapp.data.ControllerApi;
import com.salessathi.frontend.nativeapp.data.HttpsTransport;
import org.json.JSONObject;
import java.io.IOException;

public final class NativeTransportInteropTest {
    static void denied(HttpsTransport t,ControllerApi.Project p,String path,JSONObject b,String a,String m)throws Exception {
        try{t.call(p,path,b,a,m);throw new AssertionError("Forbidden route reached network");}
        catch(IOException e){if(!e.getMessage().matches("Invalid owner AI request|Wrong token destination|Invalid destination|Unknown or cross-project API route|Authentication required|Invalid token exchange|Invalid identity request"))throw e;}
    }
    public static void main(String[] args)throws Exception{
        HttpsTransport t=new HttpsTransport();JSONObject b=new JSONObject();
        denied(t,ControllerApi.Project.MAIN,"/rest/v1/rpc/account_snapshot",b,"fixture-token",null);
        denied(t,ControllerApi.Project.MARKET,"/rest/v1/rpc/ss_shops",b,"fixture-token",null);
        denied(t,ControllerApi.Project.MARKET,"/rest/v1/rpc/market_ai_claim",b,"fixture-token",null);
        denied(t,ControllerApi.Project.BRAIN,"/api/agent/voice-demo-native",b,"fixture-token","second-token");
        denied(t,ControllerApi.Project.MAIN,"/auth/v1/user",null,"fixture-token","second-token");
        denied(t,ControllerApi.Project.MAIN,"/auth/v1/token?grant_type=password",b,"fixture-token",null);
        System.out.println("PASS actual Kotlin HTTPS transport rejects cross-project, writer and mint routes before any network.");
    }
}
