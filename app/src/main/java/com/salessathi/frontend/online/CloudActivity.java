package com.salessathi.frontend.online;
import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.graphics.*;
import java.io.*;
import android.os.Bundle;
import android.view.View;
import android.widget.*;
import com.salessathi.frontend.R;
import java.util.concurrent.*;
import org.json.*;

/** Native online pilot. The original offline demo and local records are unchanged. */
public final class CloudActivity extends Activity {
  final CloudApi api=new CloudApi();
  private final ExecutorService io=Executors.newSingleThreadExecutor();
  private JSONArray shops=new JSONArray(); long shop; JSONObject data; int page;
  boolean busy=false; private long photoProduct,photoShop; private volatile int photoGeneration; private String orderFingerprint,orderKey;
  String orderKey(String customer,long product,int qty){String f=shop+":"+customer+":"+product+":"+qty;if(!f.equals(orderFingerprint)){orderFingerprint=f;orderKey=java.util.UUID.randomUUID().toString();}return orderKey;}
  void clearOrderKey(){orderFingerprint=null;orderKey=null;}
  interface Result<T>{void accept(T value)throws Exception;}
  @Override protected void onCreate(Bundle b){super.onCreate(b);showLogin();}
  void showLogin(){photoGeneration++;shop=0;data=null;new CloudLoginScreen(this).show();}
  void showShop(){new CloudShopScreen(this).show();}
  void notice(String s){TextView v=findViewById(R.id.cloud_notice);if(v!=null)v.setText(s);else Toast.makeText(this,s,Toast.LENGTH_LONG).show();}
  <T> void request(Callable<T> work,Result<T> done){if(busy)return;busy=true;notice("অপেক্ষা করুন…");io.execute(()->{try{T result=work.call();runOnUiThread(()->{if(isFinishing()||isDestroyed())return;busy=false;notice("");try{done.accept(result);}catch(Exception e){notice("ডেটা দেখাতে সমস্যা হয়েছে।");}});}catch(Exception e){runOnUiThread(()->{if(isFinishing()||isDestroyed())return;busy=false;notice(e instanceof java.io.IOException&&e.getMessage()!=null?e.getMessage():"সংযোগে সমস্যা হয়েছে। আবার চেষ্টা করুন।");});}});}
  void loadShops(){request(api::shops,list->{shops=list;if(list.length()==0){showShop();return;}shop=list.getJSONObject(0).getLong("id");refresh();});}
  void refresh(){request(()->api.dashboard(shop),value->{data=value;render();});}
  interface Mutation{void run()throws Exception;}
  void mutate(Mutation m){request(()->{m.run();return api.dashboard(shop);},value->{data=value;render();notice("আপডেট হয়েছে।");});}
  void render(){if(data==null)return;photoGeneration++;setContentView(R.layout.activity_cloud_workspace);TextView title=findViewById(R.id.cloud_shop_name);String name="";for(int i=0;i<shops.length();i++){JSONObject s=shops.optJSONObject(i);if(s!=null&&s.optLong("id")==shop)name=s.optString("name");}title.setText(name);
    int[] tabs={R.id.cloud_home,R.id.cloud_agent,R.id.cloud_products,R.id.cloud_orders,R.id.cloud_channels};for(int i=0;i<tabs.length;i++){final int p=i;View v=findViewById(tabs[i]);v.setSelected(page==i);v.setOnClickListener(x->{if(!busy){page=p;render();}});}
    findViewById(R.id.cloud_refresh).setOnClickListener(v->refresh());findViewById(R.id.cloud_logout).setOnClickListener(v->request(()->{try{api.logout();}catch(Exception ignored){}clearOrderKey();return true;},ok->showLogin()));
    LinearLayout slot=findViewById(R.id.cloud_slot);
    switch(page){case 1:new CloudAgentScreen(this).show(slot);break;case 2:new CloudProductsScreen(this).show(slot);break;case 3:new CloudOrdersScreen(this).show(slot);break;case 4:getLayoutInflater().inflate(R.layout.screen_cloud_channels,slot,true);break;default:new CloudHomeScreen(this).show(slot);}
  }
  void choosePhoto(long product){if(busy||shop<=0)return;photoShop=shop;photoProduct=product;Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT);i.setType("image/*");i.addCategory(Intent.CATEGORY_OPENABLE);try{startActivityForResult(i,918);}catch(Exception e){notice("ছবির গ্যালারি খোলা যায়নি।");}}
  @Override protected void onActivityResult(int request,int result,Intent intent){super.onActivityResult(request,result,intent);if(request!=918||result!=RESULT_OK||intent==null||intent.getData()==null||shop!=photoShop||photoProduct<=0||data==null)return;long product=photoProduct,currentShop=photoShop;Uri uri=intent.getData();mutate(()->api.uploadPhoto(currentShop,product,CloudPhoto.compress(getContentResolver(),uri)));}
  void loadPhoto(String path,ImageView image){if(path==null||path.isEmpty()||"null".equals(path))return;int generation=photoGeneration;io.execute(()->{if(generation!=photoGeneration)return;try{byte[] bytes=api.downloadPhoto(path);Bitmap bmp=BitmapFactory.decodeByteArray(bytes,0,bytes.length);if(bmp!=null)runOnUiThread(()->{if(generation==photoGeneration&&!isDestroyed()&&image.isAttachedToWindow())image.setImageBitmap(bmp);});}catch(Exception ignored){}});}
  @Override public void onBackPressed(){if(data!=null&&page!=0){page=0;render();}else super.onBackPressed();}
  @Override protected void onDestroy(){photoGeneration++;super.onDestroy();api.forget();io.shutdownNow();}
}

