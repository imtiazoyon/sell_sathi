package com.salessathi.frontend.nativeapp.ui;

import android.app.*;
import android.os.*;
import android.view.*;
import android.widget.*;
import com.salessathi.frontend.nativeapp.ui.ControllerNavigation.Route;
import java.security.MessageDigest;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import com.salessathi.frontend.R;
import com.salessathi.frontend.nativeapp.data.*;
import java.util.concurrent.*;
import org.json.*;

/** Android Activity and serial UI state. Feature screens each own their XML layout. */
public final class NativeControllerActivity extends Activity {
    private final ControllerNavigation navigation=new ControllerNavigation();
    final ControllerApi api = new ControllerApi(new HttpsTransport(),System::currentTimeMillis);
    private SessionVault vault;
    private final ExecutorService io=Executors.newSingleThreadExecutor();
    private final Handler handler=new Handler(Looper.getMainLooper());
    private FrameLayout slot;
    private Route route=Route.LOGIN;
    private boolean busy,keepVaultOnFailure;private volatile boolean foreground;
    private byte[] formBaseline;
    private boolean formSaved;
    private static final int[] NAV_IDS={R.id.native_nav_home,R.id.native_nav_inbox,R.id.native_nav_agent,R.id.native_nav_orders,R.id.native_nav_settings};
    private static final Route[] NAV_ROUTES={Route.HOME,Route.INBOX,Route.AGENT,Route.ORDERS,Route.SETTINGS};
    private volatile JSONObject data;
    private JSONArray shops=new JSONArray();
    final HomeScreen home=new HomeScreen(this);
    final AgentScreen agent=new AgentScreen(this);
    final InboxScreen inbox=new InboxScreen(this);
    final ProductsScreen products=new ProductsScreen(this);
    final OrdersScreen orders=new OrdersScreen(this);
    final SettingsScreen settings=new SettingsScreen(this);
    final NotificationScreen notifications=new NotificationScreen(this);
    final AutomationScreen automation=new AutomationScreen(this);
    final BulkScreen bulk=new BulkScreen(this);
    final CouponScreen coupons=new CouponScreen(this);
    final FinanceScreen finance=new FinanceScreen(this);
    final RestockScreen restock=new RestockScreen(this);
    final NativeControllerCalls calls=new NativeControllerCalls(this);
    final SecurityScreen security=new SecurityScreen(this);
    private final Runnable poll=new Runnable(){public void run(){
        if(foreground && !busy && !calls.active() && route==Route.CHAT && inbox.thread!=null && !inbox.composing()) inbox.refreshChat(false);
        if(foreground)handler.postDelayed(this,12000);
    }};
    interface Done<T>{void accept(T value)throws Exception;}
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        setContentView(R.layout.activity_native_controller);
        slot=findViewById(R.id.native_slot);
        vault=new SessionVault(this);
        for(int i=0;i<NAV_IDS.length;i++){final Route r=NAV_ROUTES[i];findViewById(NAV_IDS[i]).setOnClickListener(v->navigate(r,true));}
        go(Route.LOGIN);
        if(vault.hasSaved())restoreSession();
    }
    boolean hasSavedSession(){return vault!=null&&vault.hasSaved();}
    void restoreSession(){
        keepVaultOnFailure=true;
        request(()->{
            JSONObject saved;
            try{saved=vault.load();}catch(Exception unreadable){throw new java.io.IOException("সংরক্ষিত সেশন পড়া যায়নি। আবার চেষ্টা করুন অথবা নতুন লগইন করুন।");}
            if(saved==null){api.clear();return null;}
            return api.recover(saved);
        },this::applyRecovery);
    }
    private void applyRecovery(ControllerApi.Recovery recovery){
        if(recovery==null){data=null;render(Route.LOGIN);return;}
        shops=recovery.shops;
        switch(recovery.stage){
            case READY:data=recovery.snapshot;render(ControllerNavigation.safeRememberedRoot(getPreferences(MODE_PRIVATE).getString("root_tab","HOME")));break;
            case CONNECT:data=null;render(Route.CONNECT);break;
            case SHOPS:data=null;render(Route.SHOPS);break;
            default:data=null;render(Route.LOGIN);break;
        }
    }
    private void clearPrivateUi(){calls.localFinish(false);security.reset();data=null;inbox.reset();agent.reset();products.reset();settings.reset();notifications.reset();automation.reset();bulk.reset();coupons.reset();finance.reset();restock.reset();orders.reset();rememberHome();}
    private void recoverAfterInvalidation(){
        clearPrivateUi();shops=api.ownerChoices();
        switch(api.recoveryStage()){
            case CONNECT:render(Route.CONNECT);break;
            case SHOPS:render(Route.SHOPS);break;
            default:render(Route.LOGIN);break;
        }
    }
    @Override protected void onResume(){super.onResume();foreground=true;calls.resume();if(data!=null&&!busy&&route==Route.HOME)refresh();handler.removeCallbacks(poll);handler.postDelayed(poll,12000);}
    @Override protected void onPause(){foreground=false;calls.pause();handler.removeCallbacks(poll);NativeViews.maskPassword(this,R.id.native_password,R.id.native_password_eye);NativeViews.maskPassword(this,R.id.native_market_password,R.id.native_market_password_eye);super.onPause();}
    @Override protected void onDestroy(){calls.destroy();handler.removeCallbacksAndMessages(null);io.shutdown();super.onDestroy();}
    boolean isForeground(){return foreground;}
    void callIo(Runnable work){io.execute(()->{try{work.run();}finally{try{if(vault!=null)vault.save(api.exportSession());}catch(Exception ignored){}}});}
    void handleCallRevocation(){if(api.invalidated()||(data!=null&&!api.connected()))recoverAfterInvalidation();}
    @Override public void onRequestPermissionsResult(int request,String[] permissions,int[] results){super.onRequestPermissionsResult(request,permissions,results);calls.permissionResult(request,results);}
    Route route(){return route;}
    JSONObject data(){return data;}
    void acceptSnapshot(JSONObject next){data=next;}
    JSONArray array(String name){JSONArray value=data==null?null:data.optJSONArray(name);return value==null?new JSONArray():value;}
    boolean isBusy(){return busy;}
    private void setBusy(boolean value){
        busy=value;findViewById(R.id.native_busy).setVisibility(value?View.VISIBLE:View.GONE);
        updateNavigation();
    }
    void notice(String text){
        TextView n=findViewById(R.id.native_notice);n.setText(text);n.setVisibility(text.isEmpty()?View.GONE:View.VISIBLE);
    }
    <T> void request(Callable<T> work,Done<T> complete){request(work,complete,false);}
    <T> void request(Callable<T> work,Done<T> complete,boolean quiet){
        if(busy||isFinishing()||isDestroyed()){keepVaultOnFailure=false;return;}
        final boolean preserving=keepVaultOnFailure;keepVaultOnFailure=false;
        setBusy(true);if(!quiet)notice("অপেক্ষা করুন…");
        io.execute(()->{
            T value=null;Exception error=null;
            try{value=work.call();}catch(Exception e){error=e;}
            boolean saved=true;
            try{if(!preserving||error==null||api.hasMainCredentials()||api.invalidated())vault.save(api.exportSession());}catch(Exception e){saved=false;}
            T result=value;Exception failure=error;boolean persisted=saved;
            runOnUiThread(()->{
                if(isFinishing()||isDestroyed())return;
                setBusy(false);
                if(failure!=null){
                    if(api.invalidated()||(data!=null&&!api.connected())){recoverAfterInvalidation();}
                    else if(route==Route.LOGIN&&preserving)go(Route.LOGIN);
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
    void rememberHome(){getPreferences(MODE_PRIVATE).edit().remove("root_tab").apply();}
    private void updateNavigation(){
        Route active=navigation.activeRoot();
        findViewById(R.id.native_nav).setVisibility(data!=null?View.VISIBLE:View.GONE);
        for(int i=0;i<NAV_IDS.length;i++)NativeDesign.nav((Button)findViewById(NAV_IDS[i]),data!=null&&NAV_ROUTES[i]==active,!busy&&data!=null);
    }
    private byte[] formDigest(){
        try{MessageDigest d=MessageDigest.getInstance("SHA-256");captureForm(slot,d);return d.digest();}
        catch(Exception ignored){return new byte[0];}
    }
    private static void captureForm(View v,MessageDigest digest){
        if(v instanceof EditText){digest.update((byte)1);digest.update(((EditText)v).getText().toString().getBytes(StandardCharsets.UTF_8));digest.update((byte)0);}
        if(v instanceof Spinner){digest.update((byte)2);digest.update(Integer.toString(((Spinner)v).getSelectedItemPosition()).getBytes(StandardCharsets.UTF_8));digest.update((byte)0);}
        if(v instanceof CheckBox){digest.update((byte)3);digest.update((byte)(((CheckBox)v).isChecked()?1:0));}
        if(v instanceof ViewGroup){ViewGroup g=(ViewGroup)v;for(int i=0;i<g.getChildCount();i++)captureForm(g.getChildAt(i),digest);}
    }
    void markFormClean(){formBaseline=formDigest();formSaved=false;}
    boolean hasUnsavedForm(){return dirty();}
    private boolean dirty(){if(route==Route.BULK)return bulk.hasDraft();return !formSaved&&ControllerNavigation.isEditor(route)&&formBaseline!=null&&(!Arrays.equals(formBaseline,formDigest())||(route==Route.PRODUCT_EDIT&&products.hasPendingPhoto())||(route==Route.CHAT&&inbox.composing()));}
    private void discardForm(){if(route==Route.BULK)bulk.reset();if(route==Route.CHAT)inbox.discardDraft();if(route==Route.PRODUCT_EDIT)products.discardPhoto();}
    private void navigate(Route next,boolean fromTab){
        if(busy){notice("অনুরোধ শেষ হওয়া পর্যন্ত অপেক্ষা করুন।");return;}
        if(next==route&&fromTab)return;
        Runnable open=()->{if(route==Route.BULK&&next!=route)bulk.reset();render(next);if(fromTab&&(route==Route.HOME||route==Route.ORDERS)&&!busy)refresh();};
        if(next!=route&&dirty()){
            new AlertDialog.Builder(this).setTitle("অসম্পূর্ণ পরিবর্তন").setMessage(route==Route.BULK&&bulk.hasSubmittedDraft()?"আগের batch-এর ফল নিশ্চিত নাও হতে পারে। একই preview পুনরায় যাচাই করুন, অথবা fresh catalog দেখে তারপর নতুন batch করুন। এখন বের হবেন?":"সংরক্ষণ না করে এই পেজ থেকে বের হবেন?")
                .setNegativeButton("এখানেই থাকুন",null).setPositiveButton("বাতিল করে যান",(d,w)->{discardForm();open.run();}).show();
        }else open.run();
    }
    void go(Route next){navigate(next,false);}
    private void render(Route next){
        if(busy)return;
        route=navigation.open(next,data!=null);
        if(data!=null&&ControllerNavigation.isRoot(route))getPreferences(MODE_PRIVATE).edit().putString("root_tab",route.name()).apply();
        formBaseline=null;formSaved=false;
        updateNavigation();
        TextView scope=findViewById(R.id.native_header_scope);
        scope.setText(data!=null?"সংযুক্ত Market · Controller":"Owner access · SalesSathi");
        notice("");
        switch(route){
            case LOGIN:new LoginScreen(this).show();break;
            case SHOPS:new LoginScreen(this).shops(shops);break;
            case CONNECT:new LoginScreen(this).connect();break;
            case HOME:home.show();break;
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
            case NOTIFICATIONS:notifications.show();break;
            case AUTOMATION:automation.show();break;
            case BULK:bulk.show();break;
            case COUPONS:coupons.show();break;
            case COUPON_EDIT:coupons.showEditor();break;
            case FINANCE:finance.show();break;
            case COST_EDIT:finance.editCost();break;
            case EXPENSE_EDIT:finance.editExpense();break;
            case RESTOCK:restock.show();break;
            case STAFF:security.staff();break;
            case BACKUP:security.backup();break;
        }
        if(ControllerNavigation.isEditor(route))formBaseline=formDigest();
    }
    void login(String email,String password){
        if(busy)return;
        rememberHome();keepVaultOnFailure=hasSavedSession();request(()->api.login(email,password),rows->{shops=rows;if(rows.length()==1)selectShop(rows.getJSONObject(0).getLong("id"));else go(Route.SHOPS);});
    }
    void selectShop(long id){request(()->{api.selectShop(id);return true;},ok->go(Route.CONNECT));}
    void connect(String password){request(()->api.connectMarket(password),snapshot->{clearPrivateUi();data=snapshot;render(Route.HOME);});}
    void refresh(){if(ControllerNavigation.isEditor(route))return;request(api::refresh,next->{data=next;render(route);});}
    void change(Callable<?> action,Route destination){
        request(()->{action.call();return true;},ok->{
            // Do not replay a successful write if subsequent refresh fails.
            formSaved=true;
            // Mutations already succeeded. Leave the editor before refresh so a retry cannot re-submit it.
            render(destination);
            request(()->{try{return api.refresh();}catch(Exception error){throw new java.io.IOException("সেভ হয়েছে, নতুন তথ্য পাওয়া যায়নি। আবার রিফ্রেশ করুন।",error);}},next->{data=next;render(destination);notice("সেভ হয়েছে।");});
        });
    }
    void confirm(String title,String description,Runnable run){
        if(busy)return;
        new AlertDialog.Builder(this).setTitle(title).setMessage(description).setNegativeButton("বাতিল",null)
            .setPositiveButton("নিশ্চিত", (d,w)->{if(!busy)run.run();else notice("অপেক্ষা করুন এবং আবার চেষ্টা করুন।");}).show();
    }
    void logout(){
        confirm("লগআউট","এই ডিভাইসের দুইটি সেশন বন্ধ করবেন?",()->{
            vault.clear();rememberHome();request(()->{api.logout();return true;},ok->{clearPrivateUi();shops=new JSONArray();render(Route.LOGIN);});
        });
    }
    void signInAgain(){
        confirm("অন্য অ্যাকাউন্ট","বর্তমান লগইন সেশন বন্ধ করে অন্য অ্যাকাউন্ট ব্যবহার করবেন?",()->{vault.clear();rememberHome();request(()->{api.logout();return true;},ok->{clearPrivateUi();shops=new JSONArray();render(Route.LOGIN);});});
    }
    @Override protected void onActivityResult(int request,int result,android.content.Intent intent){
        super.onActivityResult(request,result,intent);
        if(result==RESULT_OK&&intent!=null&&intent.getData()!=null){if(request==718&&route==Route.PRODUCT_EDIT)products.acceptPhoto(intent.getData());
            if(request==719&&route==Route.BULK)bulk.acceptImport(intent.getData());
            if(request==720&&route==Route.BULK)bulk.acceptExport(intent.getData());
            if(request==721&&route==Route.BACKUP)security.saveBackup(intent.getData());
            if(request==722&&route==Route.BACKUP)security.verifyBackup(intent.getData());}
        else if(request==720)bulk.cancelExport();else if(request==721||request==722)security.cancelFile();
    }
    void back(){
        if(busy){notice("অনুরোধ শেষ হওয়া পর্যন্ত অপেক্ষা করুন।");return;}
        Route previous=navigation.previous(data!=null,shops.length()>0);
        if(previous!=null){navigate(previous,false);return;}
        new AlertDialog.Builder(this).setTitle("অ্যাপ থেকে বের হবেন?")
            .setMessage("অ্যাপ পেছনে যাবে, লগইন সেশন বন্ধ হবে না।")
            .setNegativeButton("থাকুন",null).setPositiveButton("বের হোন",(d,w)->moveTaskToBack(true)).show();
    }
    @Override public void onBackPressed(){back();}
}
