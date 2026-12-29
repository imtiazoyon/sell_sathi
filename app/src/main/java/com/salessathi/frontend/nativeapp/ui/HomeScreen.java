package com.salessathi.frontend.nativeapp.ui;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.Button;
import android.widget.ProgressBar;
import android.content.res.ColorStateList;
import com.salessathi.frontend.nativeapp.data.NativeAnalytics;
import com.salessathi.frontend.nativeapp.data.DashboardMetrics;
import com.salessathi.frontend.R;
import org.json.*;
import java.time.*;
import static com.salessathi.frontend.nativeapp.ui.NativeViews.*;
final class HomeScreen {
    private int days=30;
    final NativeControllerActivity a;HomeScreen(NativeControllerActivity a){this.a=a;}
    void show(){
        View v=a.layout(R.layout.native_screen_home);LinearLayout list=list(v,R.id.native_home_metrics);
        JSONArray products=a.array("products"),orders=a.array("orders");
        DashboardMetrics m=DashboardMetrics.of(products,orders,a.array("audit"),LocalDate.now(NativeAnalytics.DHAKA));
        metric(list,"এই মাসের রেকর্ডকৃত বিক্রি (sample)","৳"+java.text.NumberFormat.getNumberInstance(java.util.Locale.US).format(m.sales));
        if(m.undated>0||m.invalidAmount>0)line(list,m.undated+"টি payment-এর তারিখ ও "+m.invalidAmount+"টি amount অজানা; মাসের হিসাব থেকে বাদ।",false);
        metricPair(list,"সক্রিয় পণ্য",String.valueOf(m.active),"মোট স্টক",String.valueOf(m.stock));
        metricPair(list,"Pending order",String.valueOf(m.pending),"মোট order",String.valueOf(m.orders));metric(list,"কম স্টক (≤ ৫)",String.valueOf(m.low));
        paintSales(v);int[] ids={R.id.native_sales_7,R.id.native_sales_30,R.id.native_sales_90};
        int[] periods={7,30,90};for(int i=0;i<ids.length;i++){int period=periods[i];click(v,ids[i],()->{days=period;paintSales(v);});}
        click(v,R.id.native_home_finance,()->a.go(ControllerNavigation.Route.FINANCE));
        click(v,R.id.native_home_restock,()->a.go(ControllerNavigation.Route.RESTOCK));
        click(v,R.id.native_home_products,()->a.go(ControllerNavigation.Route.PRODUCTS));
        click(v,R.id.native_home_refresh,a::refresh);
        click(v,R.id.native_home_notifications,()->a.go(ControllerNavigation.Route.NOTIFICATIONS));
        click(v,R.id.native_home_automation,()->a.go(ControllerNavigation.Route.AUTOMATION));
    }
    private void paintSales(View v){
        LinearLayout list=list(v,R.id.native_sales_rows);list.removeAllViews();
        int[] ids={R.id.native_sales_7,R.id.native_sales_30,R.id.native_sales_90};int[] periods={7,30,90};
        for(int i=0;i<ids.length;i++){Button b=v.findViewById(ids[i]);b.setSelected(periods[i]==days);b.setBackgroundTintList(ColorStateList.valueOf(periods[i]==days?0xffa9d6bb:0xffe7eee9));}
        NativeAnalytics.Sales chart=NativeAnalytics.sales(a.array("orders"),a.array("products"),a.array("audit"),days,LocalDate.now(NativeAnalytics.DHAKA));
        line(list,chart.from+" থেকে "+chart.to+" · বাংলাদেশ সময়",false);
        line(list,"বেশি বিক্রি",true);
        if(chart.high.isEmpty())line(list,"এ সময়ে তারিখসহ কোনো paid sale নেই।",false);else for(NativeAnalytics.Sku row:chart.high)bar(list,row,chart.maxUnits,0xff23744e);
        line(list,"কম বিক্রি (বিক্রি হয়েছে এমন পণ্য)",true);
        if(chart.low.isEmpty())line(list,"তুলনার জন্য পর্যাপ্ত paid sale নেই।",false);else for(NativeAnalytics.Sku row:chart.low)bar(list,row,chart.maxUnits,0xff689c81);
        line(list,chart.unrecorded+"টি সক্রিয় SKU-তে এই সময়ে paid sale record নেই। এটি কম চাহিদার প্রমাণ নয়।",false);
        if(chart.undated>0)line(list,chart.undated+"টি order-এর তারিখ অজানা; চার্টে বাদ।",false);
    }
    private void bar(LinearLayout parent,NativeAnalytics.Sku row,long max,int tint){
        line(parent,row.title+" #"+row.id+" · "+row.units+" ইউনিট",false);
        ProgressBar bar=new ProgressBar(a,null,android.R.attr.progressBarStyleHorizontal);bar.setMax(1000);
        bar.setProgress((int)Math.round(1000.0*row.units/Math.max(1,max)));bar.setProgressTintList(ColorStateList.valueOf(tint));
        bar.setProgressBackgroundTintList(ColorStateList.valueOf(0xffe7eee9));
        bar.setContentDescription(row.title+" বিক্রি "+row.units+" ইউনিট");parent.addView(bar,new LinearLayout.LayoutParams(-1,dp(a,11)));
    }
    private void metric(LinearLayout list,String title,String value){LinearLayout b=card(list);line(b,title,false);line(b,value,true);}
    private void metricPair(LinearLayout list,String t1,String v1,String t2,String v2){if(a.getResources().getConfiguration().screenWidthDp<380||a.getResources().getConfiguration().fontScale>1.25f){metric(list,t1,v1);metric(list,t2,v2);return;}LinearLayout pair=new LinearLayout(a);pair.setOrientation(LinearLayout.HORIZONTAL);list.addView(pair,new LinearLayout.LayoutParams(-1,-2));for(String[] data:new String[][]{{t1,v1},{t2,v2}}){LinearLayout b=card(pair);LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(0,-2,1);lp.setMargins(dp(a,3),0,dp(a,3),dp(a,10));b.setLayoutParams(lp);line(b,data[0],false);line(b,data[1],true);}}
}
