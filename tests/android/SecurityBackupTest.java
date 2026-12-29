import com.salessathi.frontend.nativeapp.data.*;
import org.json.*;
import java.nio.file.*;
import java.nio.charset.StandardCharsets;
import static com.salessathi.frontend.nativeapp.data.ControllerApi.obj;
public final class SecurityBackupTest{
 static void yes(boolean b){if(!b)throw new AssertionError();}
 interface Work{void run()throws Exception;}static void deny(Work w)throws Exception{try{w.run();throw new AssertionError();}catch(Exception expected){}}
 public static void main(String[] args)throws Exception{
  String w="00000000-0000-4000-8000-000000000001";JSONObject profile=obj("language","bn","tone","natural","detail","balanced","layout","spacious","next_step","as_needed");
  JSONObject snap=obj("format","salessathi.market.recovery","version",1,"workspace",w,"exported_at","2026-12-29T00:00:00Z","products",new JSONArray(),"orders",new JSONArray(),"items",new JSONArray(),"costs",new JSONArray(),"order_costs",new JSONArray(),"expenses",new JSONArray(),"coupons",new JSONArray(),"ai_instructions",obj("owner",profile,"customer",profile,"revision",0));
  yes(RecoveryBackup.validate(snap,w).getLong("orders")==0);deny(()->RecoveryBackup.validate(snap,"wrong"));deny(()->RecoveryBackup.validate(new JSONObject(snap.toString()).put("customer_email","private"),w));
  char[] pass="বাংলা recovery 1234".toCharArray();byte[] enc=RecoveryBackup.encrypt(snap,w,pass);yes(!new String(enc,StandardCharsets.UTF_8).contains(w));yes(RecoveryBackup.verify(enc,pass).getLong("products")==0);deny(()->RecoveryBackup.verify(enc,"incorrect passphrase".toCharArray()));JSONObject tamper=new JSONObject(new String(enc,StandardCharsets.UTF_8));tamper.put("iterations",999999999);deny(()->RecoveryBackup.verify(tamper.toString().getBytes(StandardCharsets.UTF_8),pass));
  byte[] changed=enc.clone();int pos=new String(changed,StandardCharsets.UTF_8).indexOf("\"data\":\"")+8;changed[pos]=changed[pos]=='A'?(byte)'B':(byte)'A';deny(()->RecoveryBackup.verify(changed,pass));
  JSONObject staff=StaffPolicy.grant("Test@Example.Invalid",true,false,null,null);yes(staff.optString("p_email").equals("test@example.invalid")&&staff.isNull("p_user"));deny(()->StaffPolicy.grant("test@example.invalid",false,false,null,null));deny(()->StaffPolicy.grant("test@example.invalid",true,false,w,null));
  if(args.length>0){Files.write(Paths.get(args[0]),enc);Files.write(Paths.get(args[0]+".fixture.json"),snap.toString().getBytes(StandardCharsets.UTF_8));}
  java.util.Arrays.fill(pass,'\0');System.out.println("PASS authenticated AES-GCM recovery, wrong pass/tamper and scope rejection, exact allowlist, staff grant validation");
 }
}
