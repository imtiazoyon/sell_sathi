package com.salessathi.frontend.nativeapp.ui;
import android.content.Context;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.view.*;
import android.widget.*;
import android.text.*;
import org.json.*;
import java.util.*;
import java.text.NumberFormat;

final class NativeViews {
    private NativeViews(){}
    static String text(View v,int id){return ((EditText)v.findViewById(id)).getText().toString().trim();}
    static void text(View v,int id,String text){((TextView)v.findViewById(id)).setText(text);}
    static void click(View v,int id,Runnable run){v.findViewById(id).setOnClickListener(x->run.run());}
    static LinearLayout list(View v,int id){return v.findViewById(id);}
    static int dp(Context c,int n){return Math.round(n*c.getResources().getDisplayMetrics().density);}
    static TextView label(Context c,String text,int size,boolean bold){
        TextView t=new TextView(c);t.setText(text);t.setTextSize(size);t.setTextColor(NativeDesign.color(c,com.salessathi.frontend.R.color.ss_ink));
        if(bold)t.setTypeface(Typeface.DEFAULT,Typeface.BOLD);t.setPadding(0,dp(c,3),0,dp(c,6));return t;
    }
    static LinearLayout card(LinearLayout parent){
        Context c=parent.getContext();LinearLayout box=new LinearLayout(c);box.setOrientation(LinearLayout.VERTICAL);
        GradientDrawable bg=new GradientDrawable();bg.setColor(NativeDesign.color(c,com.salessathi.frontend.R.color.ss_white));bg.setCornerRadius(dp(c,16));bg.setStroke(dp(c,1),NativeDesign.color(c,com.salessathi.frontend.R.color.ss_line));box.setBackground(bg);
        box.setPadding(dp(c,14),dp(c,12),dp(c,14),dp(c,12));LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,-2);lp.bottomMargin=dp(c,10);parent.addView(box,lp);return box;
    }
    static void line(LinearLayout box,String s,boolean bold){box.addView(label(box.getContext(),s,bold?18:15,bold));}
    static Button button(LinearLayout box,String s,Runnable action){
        Button b=new Button(box.getContext());b.setText(s);NativeDesign.action(b);b.setOnClickListener(v->action.run());box.addView(b,new LinearLayout.LayoutParams(-1,-2));return b;
    }
    static String money(double n){return "৳"+NumberFormat.getNumberInstance(Locale.US).format(n);}
    static String status(JSONObject o){return o.optInt("fulfillment_version")==1?o.optString("fulfillment_status",o.optString("status")):o.optString("status");}
    static String normalized(String s){return java.text.Normalizer.normalize(s,java.text.Normalizer.Form.NFKC).toLowerCase(Locale.ROOT).trim();}
    static void watch(EditText e,Runnable action){e.addTextChangedListener(new TextWatcher(){public void beforeTextChanged(CharSequence s,int st,int c,int a){}public void onTextChanged(CharSequence s,int st,int before,int count){action.run();}public void afterTextChanged(Editable s){}});}
    static void maskPassword(android.app.Activity activity,int inputId,int eyeId){
        EditText input=activity.findViewById(inputId);ImageButton button=activity.findViewById(eyeId);
        if(input==null||button==null)return;
        input.setTransformationMethod(android.text.method.PasswordTransformationMethod.getInstance());
        button.setImageResource(com.salessathi.frontend.R.drawable.native_eye);
        button.setContentDescription("পাসওয়ার্ড দেখুন");
    }
    static void passwordEye(View root,int inputId,int eyeId){
        EditText input=root.findViewById(inputId);ImageButton button=root.findViewById(eyeId);
        input.setTransformationMethod(android.text.method.PasswordTransformationMethod.getInstance());
        button.setOnClickListener(v->{
            int start=input.getSelectionStart(),end=input.getSelectionEnd();
            boolean show=input.getTransformationMethod()!=null;
            input.setTransformationMethod(show?null:android.text.method.PasswordTransformationMethod.getInstance());
            if(start>=0&&end>=0)input.setSelection(start,end);
            button.setImageResource(show?com.salessathi.frontend.R.drawable.native_eye_off:com.salessathi.frontend.R.drawable.native_eye);
            button.setContentDescription(show?"পাসওয়ার্ড লুকান":"পাসওয়ার্ড দেখুন");
        });
    }
    static String value(JSONObject o,String key){return o==null||o.isNull(key)?"":o.optString(key);}
}
