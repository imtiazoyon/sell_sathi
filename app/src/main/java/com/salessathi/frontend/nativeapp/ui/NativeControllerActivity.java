package com.salessathi.frontend.nativeapp.ui;

import android.app.*;
import android.os.*;
import android.view.*;
import android.widget.*;
import com.salessathi.frontend.R;
import com.salessathi.frontend.nativeapp.data.*;
import java.util.concurrent.*;
import org.json.*;

/** Android Activity and serial UI state. Feature screens each own their XML layout. */
public final class NativeControllerActivity extends Activity {
    enum Route { LOGIN, SHOPS, CONNECT, HOME, PRODUCTS, ORDERS, INBOX, CHAT, AGENT, SETTINGS, SITE, REPORT, PRODUCT_EDIT, VARIANT, INSTRUCTIONS }
    final ControllerApi api = new ControllerApi(new HttpsTransport(),System::currentTimeMillis);
    private SessionVault vault;
    private final ExecutorService io=Executors.newSingleThreadExecutor();
    private final Handler handler=new Handler(Looper.getMainLooper());
    private FrameLayout slot;
    private Route route=Route.LOGIN;
    private boolean busy,foreground;
    private JSONObject data;
    private JSONArray shops=new JSONArray();
    final AgentScreen agent=new AgentScreen(this);
    final InboxScreen inbox=new InboxScreen(this);
    final ProductsScreen products=new ProductsScreen(this);
    final OrdersScreen orders=new OrdersScreen(this);
    final SettingsScreen settings=new SettingsScreen(this);
    private final Runnable poll=new Runnable(){public void run(){
        if(foreground && !busy && route==Route.CHAT && inbox.thread!=null && !inbox.composing()) inbox.refreshChat(false);
        if(foreground)handler.postDelayed(this,12000);
    }};
    interface Done<T>{void accept(T value)throws Exception;}
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        setContentView(R.layout.activity_native_controller);
        slot=findViewById(R.id.native_slot);
        vault=new SessionVault(this);
        int[] ids={R.id.native_nav_home,R.id.native_nav_inbox,R.id.native_nav_agent,R.id.native_nav_orders,R.id.native_nav_settings};
        Route[] routes={Route.HOME,Route.INBOX,Route.AGENT,Route.ORDERS,Route.SETTINGS};
        for(int i=0;i<ids.length;i++){final Route r=routes[i];findViewById(ids[i]).setOnClickListener(v->{if(!busy){go(r);if(r==Route.HOME||r==Route.ORDERS)refresh();}});}
        go(Route.LOGIN);
        request(()->{
            JSONObject saved;
            try{saved=vault.load();}catch(Exception corrupted){vault.clear();return null;}
            if(saved==null)return null;
            return api.restore(saved);
        },value->{if(value!=null){data=value;go(Route.HOME);}});
    }
    @Override protected void onResume(){super.onResume();foreground=true;if(data!=null&&!busy&&route==Route.HOME)refresh();handler.removeCallbacks(poll);handler.postDelayed(poll,12000);}
    @Override protected void onPause(){foreground=false;handler.removeCallbacks(poll);NativeViews.maskPassword(this,R.id.native_password,R.id.native_password_eye);NativeViews.maskPassword(this,R.id.native_market_password,R.id.native_market_password_eye);super.onPause();}
    @Override protected void onDestroy(){handler.removeCallbacksAndMessages(null);io.shutdown();super.onDestroy();}
    Route route(){return route;}
    JSONObject data(){return data;}
    void acceptSnapshot(JSONObject next){data=next;}
    JSONArray array(String name){JSONArray value=data==null?null:data.optJSONArray(name);return value==null?new JSONArray():value;}
    boolean isBusy(){return busy;}
    private void setBusy(boolean value){
        busy=value;findViewById(R.id.native_busy).setVisibility(value?View.VISIBLE:View.GONE);
        findViewById(R.id.native_nav).setEnabled(!value);
    }
    void notice(String text){
        TextView n=findViewById(R.id.native_notice);n.setText(text);n.setVisibility(text.isEmpty()?View.GONE:View.VISIBLE);
    }
    <T> void request(Callable<T> work,Done<T> complete){request(work,complete,false);}
    <T> void request(Callable<T> work,Done<T> complete,boolean quiet){
        if(busy||isFinishing()||isDestroyed())return;
        setBusy(true);if(!quiet)notice("অপেক্ষা করুন…");
        io.execute(()->{
            T value=null;Exception error=null;
            try{value=work.call();}catch(Exception e){error=e;}
            boolean saved=true;
            try{vault.save(api.exportSession());}catch(Exception e){saved=false;}
            T result=value;Exception failure=error;boolean persisted=saved;
            runOnUiThread(()->{
                if(isFinishing()||isDestroyed())return;
                setBusy(false);
                if(failure!=null){
                    if(data!=null&&!api.connected()){data=null;inbox.reset();agent.reset();go(Route.LOGIN);}
                    notice(failure instanceof java.io.IOException&&failure.getMessage()!=null?failure.getMessage():"অনুরোধ সম্পন্ন হয়নি। আবার চেষ্টা করুন।");
                    return;
                }
                try{
                    if(!quiet)notice("");complete.accept(result);
                    if(!persisted)notice("এই সেশন নিরাপদে সংরক্ষণ হয়নি; অ্যাপ বন্ধ করলে আবার লগইন করুন।");
                }catch(Exception e){notice("ডেটা দেখাতে সমস্যা হয়েছে।");}
            });
        });
    }
    View layout(int layout){slot.removeAllViews();View v=getLayoutInflater().inflate(layout,slot,false);slot.addView(v);((ScrollView)findViewById(R.id.native_scroll)).scrollTo(0,0);return v;}
    void go(Route next){
        if(busy)return;
        if(data==null && next!=Route.LOGIN && next!=Route.SHOPS && next!=Route.CONNECT)next=Route.LOGIN;
        route=next;
        findViewById(R.id.native_nav).setVisibility(data!=null?View.VISIBLE:View.GONE);
        notice("");
        switch(next){
            case LOGIN:new LoginScreen(this).show();break;
            case SHOPS:new LoginScreen(this).shops(shops);break;
            case CONNECT:new LoginScreen(this).connect();break;
            case HOME:new HomeScreen(this).show();break;
            case PRODUCTS:products.show();break;
            case ORDERS:orders.show();break;
            case INBOX:inbox.show();break;
            case CHAT:inbox.showChat();break;
            case AGENT:agent.show();break;
            case SETTINGS:settings.show();break;
            case SITE:settings.showSite();break;
            case REPORT:settings.showReport();break;
            case PRODUCT_EDIT:products.showEditor();break;
            case VARIANT:products.showVariant();break;
            case INSTRUCTIONS:settings.showInstructions();break;
        }
    }
    void login(String email,String password){
        request(()->api.login(email,password),rows->{shops=rows;if(rows.length()==1)selectShop(rows.getJSONObject(0).getLong("id"));else go(Route.SHOPS);});
    }
    void selectShop(long id){request(()->{api.selectShop(id);return true;},ok->go(Route.CONNECT));}
    void connect(String password){request(()->api.connectMarket(password),snapshot->{data=snapshot;go(Route.HOME);});}
    void refresh(){request(api::refresh,next->{data=next;go(route);});}
    void change(Callable<?> action,Route destination){
        request(()->{action.call();return true;},ok->{
            // Do not replay a successful write if subsequent refresh fails.
            request(api::refresh,next->{data=next;go(destination);notice("সেভ হয়েছে।");});
        });
    }
    void confirm(String title,String description,Runnable run){
        if(busy)return;
        new AlertDialog.Builder(this).setTitle(title).setMessage(description).setNegativeButton("বাতিল",null)
            .setPositiveButton("নিশ্চিত", (d,w)->{if(!busy)run.run();else notice("অপেক্ষা করুন এবং আবার চেষ্টা করুন।");}).show();
    }
    void logout(){
        confirm("লগআউট","এই ডিভাইসের দুইটি সেশন বন্ধ করবেন?",()->{
            vault.clear();request(()->{api.logout();return true;},ok->{data=null;inbox.reset();agent.reset();products.reset();go(Route.LOGIN);});
        });
    }
    void signInAgain(){
        vault.clear();request(()->{api.logout();return true;},ok->{data=null;inbox.reset();agent.reset();go(Route.LOGIN);});
    }
    @Override protected void onActivityResult(int request,int result,android.content.Intent intent){
        super.onActivityResult(request,result,intent);
        if(request==718 && result==RESULT_OK && intent!=null && intent.getData()!=null && route==Route.PRODUCT_EDIT)
            products.acceptPhoto(intent.getData());
    }
    @Override public void onBackPressed(){
        if(busy){notice("অনুরোধ শেষ হওয়া পর্যন্ত অপেক্ষা করুন।");return;}
        switch(route){
            case CHAT:go(Route.INBOX);break;
            case VARIANT:case PRODUCT_EDIT:go(Route.PRODUCTS);break;
            case INSTRUCTIONS:case SITE:case REPORT:case PRODUCTS:go(Route.SETTINGS);break;
            case CONNECT:case SHOPS:signInAgain();break;
            case HOME:case LOGIN:moveTaskToBack(true);break;
            default:go(Route.HOME);
        }
    }
}
