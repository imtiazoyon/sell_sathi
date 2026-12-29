package com.salessathi.frontend.nativeapp.ui;
import android.view.View;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.content.Intent;
import android.net.Uri;
import com.salessathi.frontend.R;
import org.json.*;
import static com.salessathi.frontend.nativeapp.ui.NativeViews.*;
final class LoginScreen {
    final NativeControllerActivity a;
    LoginScreen(NativeControllerActivity a){this.a=a;}
    void show(){
        View v=a.layout(R.layout.native_screen_login);passwordEye(v,R.id.native_password,R.id.native_password_eye);
        v.findViewById(R.id.native_restore).setVisibility(a.hasSavedSession()?View.VISIBLE:View.GONE);
        click(v,R.id.native_restore,a::restoreSession);
        click(v,R.id.native_login,()->{
            String e=text(v,R.id.native_email),p=((EditText)v.findViewById(R.id.native_password)).getText().toString();
            if(!android.util.Patterns.EMAIL_ADDRESS.matcher(e).matches()||p.isEmpty()){a.notice("ইমেইল ও পাসওয়ার্ড দিন।");return;}
            ((EditText)v.findViewById(R.id.native_password)).setText("");a.login(e,p);
        });
        click(v,R.id.native_recover,()->{
            // Verification and recovery emails use the already-configured HTTPS page in the system browser.
            try{a.startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse("https://sell-sathi.imtiazahmedoyon.workers.dev/")));}
            catch(Exception e){a.notice("ব্রাউজার পাওয়া যায়নি।");}
        });
    }
    void shops(JSONArray rows){
        View v=a.layout(R.layout.native_screen_shops);LinearLayout list=list(v,R.id.native_shop_list);
        if(rows.length()==0)line(list,"Owner shop পাওয়া যায়নি। আবার লগইন করুন অথবা অনুমতি যাচাই করুন।",false);
        for(int i=0;i<rows.length();i++){JSONObject s=rows.optJSONObject(i);if(s!=null)button(list,s.optString("name"),()->a.selectShop(s.optLong("id")));}
        click(v,R.id.native_shop_back,a::signInAgain);
    }
    void connect(){
        View v=a.layout(R.layout.native_screen_connect);passwordEye(v,R.id.native_market_password,R.id.native_market_password_eye);text(v,R.id.native_connect_owner,a.api.email());
        click(v,R.id.native_connect,()->{EditText p=v.findViewById(R.id.native_market_password);String pass=p.getText().toString();
            if(pass.isEmpty()){a.notice("Market password দিন।");return;}p.setText("");a.connect(pass);});
        v.findViewById(R.id.native_connect_retry).setVisibility(a.hasSavedSession()?View.VISIBLE:View.GONE);
        click(v,R.id.native_connect_retry,a::restoreSession);
        click(v,R.id.native_connect_back,a::back);
    }
}
