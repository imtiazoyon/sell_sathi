package com.salessathi.frontend.nativeapp.ui;
import android.view.View;
import android.widget.*;
import com.salessathi.frontend.R;
import com.salessathi.frontend.nativeapp.data.ControllerApi;
import org.json.*;
import static com.salessathi.frontend.nativeapp.ui.NativeViews.*;

final class ProductsScreen {
    final NativeControllerActivity a;private JSONObject edit;private byte[] photo;private View editor;private String query="";private int limit=25;private final RequestKey keys=new RequestKey();
    ProductsScreen(NativeControllerActivity a){this.a=a;}
    boolean hasPendingPhoto(){return photo!=null;}
    void discardPhoto(){photo=null;editor=null;keys.clear();}
    void openFromNotice(long id){if(id>0){query="SKU #"+id;limit=25;a.go(ControllerNavigation.Route.PRODUCTS);}}
    void reset(){edit=null;photo=null;editor=null;query="";limit=25;keys.clear();}
    void show(){
        View v=a.layout(R.layout.native_screen_products);EditText search=v.findViewById(R.id.native_product_search);search.setText(query);
        watch(search,()->{query=search.getText().toString();limit=25;paint(v);});
        click(v,R.id.native_product_refresh,a::refresh);
        click(v,R.id.native_bulk_open,()->a.go(ControllerNavigation.Route.BULK));
        click(v,R.id.native_product_more,()->{limit+=25;paint(v);});
        click(v,R.id.native_product_add,()->{edit=null;photo=null;a.go(ControllerNavigation.Route.PRODUCT_EDIT);});
        paint(v);
    }
    private void paint(View v){
        LinearLayout list=list(v,R.id.native_product_list);list.removeAllViews();JSONArray rows=a.array("products");int count=0;
        String q=normalized(query);
        for(int i=0;i<rows.length();i++){
            JSONObject p=rows.optJSONObject(i);if(p==null)continue;
            String id=p.optString("id"),title=p.optString("title"),category=p.optString("category");
            if(!q.isEmpty()&&!normalized(title+" "+category).contains(q)&&!q.replaceFirst("^(sku\\s*)?#?","").equals(id))continue;
            count++;if(count>limit)continue;
            LinearLayout b=card(list);line(b,title,true);line(b,"SKU #"+id+" · "+category,false);
            line(b,money(p.optDouble("price"))+" · স্টক "+p.optInt("stock")+" · "+(p.optBoolean("active")?"দৃশ্যমান":"লুকানো"),false);
            button(b,"সম্পাদনা",()->{edit=p;photo=null;a.go(ControllerNavigation.Route.PRODUCT_EDIT);});
            button(b,"Variant",()->{edit=p;a.go(ControllerNavigation.Route.VARIANT);});
            button(b,p.optBoolean("active")?"লুকান":"দেখান",()->{
                try{JSONObject payload=ControllerApi.obj("id",p.getLong("id"),"revision",p.getLong("revision"),"active",!p.optBoolean("active"));
                    mutation("product_hide",payload,title+" এর visibility পরিবর্তন করবেন?");}
                catch(Exception e){a.notice("পণ্য রিফ্রেশ করুন।");}
            });
        }
        text(v,R.id.native_product_count,count+"টি পণ্য");v.findViewById(R.id.native_product_more).setVisibility(count>limit?View.VISIBLE:View.GONE);
    }
    void showEditor(){
        View v=a.layout(R.layout.native_screen_product_edit);editor=v;JSONObject p=edit;
        text(v,R.id.native_product_edit_title,p==null?"নতুন পণ্য":"পণ্য #"+p.optString("id"));
        text(v,R.id.native_product_title,value(p,"title"));text(v,R.id.native_product_category,value(p,"category"));
        text(v,R.id.native_product_price,value(p,"price"));text(v,R.id.native_product_stock,value(p,"stock"));text(v,R.id.native_product_description,value(p,"description"));
        click(v,R.id.native_photo_pick,()->{
            if(a.isBusy())return;try{android.content.Intent intent=new android.content.Intent(android.content.Intent.ACTION_OPEN_DOCUMENT);intent.setType("image/*");intent.addCategory(android.content.Intent.CATEGORY_OPENABLE);a.startActivityForResult(intent,718);}catch(Exception e){a.notice("ছবি খোলা যায়নি।");}
        });
        click(v,R.id.native_product_cancel,a::back);
        click(v,R.id.native_product_save,()->{
            try{
                String title=text(v,R.id.native_product_title),category=text(v,R.id.native_product_category),description=text(v,R.id.native_product_description);
                long price=Long.parseLong(text(v,R.id.native_product_price)),stock=Long.parseLong(text(v,R.id.native_product_stock));
                if(title.isEmpty()||title.length()>120||category.isEmpty()||category.length()>60||description.length()>500||price<1||price>100000000||stock<0||stock>100000)throw new Exception();
                JSONObject data=ControllerApi.obj("title",title,"category",category,"description",description,"price",price,"stock",stock);
                if(photo!=null)data.put("image","data:image/jpeg;base64,"+android.util.Base64.encodeToString(photo,android.util.Base64.NO_WRAP));
                if(p!=null){data.put("id",p.getLong("id"));data.put("revision",p.getLong("revision"));}
                mutation(p==null?"product_add":"product_edit",data,title+" · "+money(price)+" · stock "+stock);
            }catch(Exception e){a.notice("নাম, ক্যাটাগরি, দাম, স্টক ও বর্ণনা যাচাই করুন।");}
        });
    }
    void acceptPhoto(android.net.Uri uri){
        View v=editor;if(v==null)return;
        a.request(()->com.salessathi.frontend.nativeapp.media.MarketPhoto.compress(a.getContentResolver(),uri),bytes->{
            if(a.route()!=ControllerNavigation.Route.PRODUCT_EDIT||editor!=v)return;photo=bytes;ImageView image=v.findViewById(R.id.native_photo_preview);
            image.setImageBitmap(android.graphics.BitmapFactory.decodeByteArray(bytes,0,bytes.length));image.setVisibility(View.VISIBLE);
        });
    }
    void showVariant(){
        JSONObject p=edit;if(p==null){a.go(ControllerNavigation.Route.PRODUCTS);return;}
        View v=a.layout(R.layout.native_screen_variant);
        text(v,R.id.native_variant_family,value(p,"variant_family"));text(v,R.id.native_variant_size,value(p,"variant_size"));text(v,R.id.native_variant_color,value(p,"variant_color"));
        click(v,R.id.native_variant_back,a::back);
        click(v,R.id.native_variant_save,()->{
            try{
                String family=text(v,R.id.native_variant_family),size=text(v,R.id.native_variant_size),color=text(v,R.id.native_variant_color);
                if(family.isEmpty()!= (size.isEmpty()&&color.isEmpty()))throw new Exception();
                JSONObject data=ControllerApi.obj("id",p.getLong("id"),"revision",p.getLong("revision"),"family",family,"size",size,"color",color);
                a.confirm("Variant পরিবর্তন","SKU #"+p.optString("id")+" · "+family+" "+size+" "+color,()->{String key=keys.get("variant"+data.toString());
                    a.change(()->{a.api.approve(ControllerApi.obj("action","product_variant","key",key,"data",data));keys.clear();return true;},ControllerNavigation.Route.PRODUCTS);});
            }catch(Exception e){a.notice("Family-এর সঙ্গে size অথবা color দিন, অথবা তিনটি ঘরই খালি করুন।");}
        });
    }
    private void mutation(String action,JSONObject payload,String message){
        a.confirm("Market পণ্য পরিবর্তন",message,()->{
            String key=keys.get(action+payload.toString());
            a.change(()->{a.api.action(action,payload,key);keys.clear();return true;},ControllerNavigation.Route.PRODUCTS);
        });
    }
}
