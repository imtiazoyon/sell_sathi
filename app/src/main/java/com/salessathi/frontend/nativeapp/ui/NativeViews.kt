package com.salessathi.frontend.nativeapp.ui
import android.app.Activity
import android.content.Context
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.view.View
import android.widget.*
import android.text.*
import android.text.method.PasswordTransformationMethod
import com.salessathi.frontend.R
import org.json.JSONObject
import java.text.NumberFormat
import java.text.Normalizer
import java.util.Locale
object NativeViews {
 @JvmStatic fun text(v:View,id:Int):String=v.findViewById<EditText>(id).text.toString().trim { it <= ' ' }
 @JvmStatic fun text(v:View,id:Int,text:String?){v.findViewById<TextView>(id).text=text}
 @JvmStatic fun click(v:View,id:Int,run:Runnable){v.findViewById<View>(id).setOnClickListener{run.run()}}
 @JvmStatic fun list(v:View,id:Int):LinearLayout=v.findViewById(id)
 @JvmStatic fun dp(c:Context,n:Int):Int=Math.round(n*c.resources.displayMetrics.density)
 @JvmStatic fun label(c:Context,text:String?,size:Int,bold:Boolean):TextView=TextView(c).apply{
  this.text=text;textSize=size.toFloat();setTextColor(NativeDesign.color(c,R.color.ss_ink))
  if(bold)setTypeface(Typeface.DEFAULT,Typeface.BOLD);setPadding(0,dp(c,3),0,dp(c,6))
 }
 @JvmStatic fun card(parent:LinearLayout):LinearLayout {
  val c=parent.context;val box=LinearLayout(c);box.orientation=LinearLayout.VERTICAL
  box.background=GradientDrawable().apply{setColor(NativeDesign.color(c,R.color.ss_white));cornerRadius=dp(c,16).toFloat();setStroke(dp(c,1),NativeDesign.color(c,R.color.ss_line))}
  box.setPadding(dp(c,14),dp(c,12),dp(c,14),dp(c,12));val lp=LinearLayout.LayoutParams(-1,-2).apply{bottomMargin=dp(c,10)};parent.addView(box,lp);return box
 }
 @JvmStatic fun line(box:LinearLayout,s:String?,bold:Boolean){box.addView(label(box.context,s,if(bold)18 else 15,bold))}
 @JvmStatic fun button(box:LinearLayout,s:String?,action:Runnable):Button {
  val b=Button(box.context);b.text=s;NativeDesign.action(b);b.setOnClickListener{action.run()};box.addView(b,LinearLayout.LayoutParams(-1,-2));return b
 }
 @JvmStatic fun money(n:Double):String="৳"+NumberFormat.getNumberInstance(Locale.US).format(n)
 @JvmStatic fun status(o:JSONObject):String=if(o.optInt("fulfillment_version")==1)o.optString("fulfillment_status",o.optString("status")) else o.optString("status")
 @JvmStatic fun normalized(s:String):String=Normalizer.normalize(s,Normalizer.Form.NFKC).lowercase(Locale.ROOT).trim { it <= ' ' }
 @JvmStatic fun watch(e:EditText,action:Runnable){e.addTextChangedListener(object:TextWatcher{
  override fun beforeTextChanged(s:CharSequence?,st:Int,c:Int,a:Int){}
  override fun onTextChanged(s:CharSequence?,st:Int,before:Int,count:Int){action.run()}
  override fun afterTextChanged(s:Editable?){}
 })}
 @JvmStatic fun maskPassword(activity:Activity,inputId:Int,eyeId:Int){
  val input=activity.findViewById<EditText>(inputId)?:return
  val button=activity.findViewById<ImageButton>(eyeId)?:return
  input.transformationMethod=PasswordTransformationMethod.getInstance();button.setImageResource(R.drawable.native_eye);button.contentDescription="পাসওয়ার্ড দেখুন"
 }
 @JvmStatic fun passwordEye(root:View,inputId:Int,eyeId:Int){
  val input=root.findViewById<EditText>(inputId);val button=root.findViewById<ImageButton>(eyeId)
  input.transformationMethod=PasswordTransformationMethod.getInstance()
  button.setOnClickListener{
   val start=input.selectionStart;val end=input.selectionEnd;val show=input.transformationMethod!=null
   input.transformationMethod=if(show)null else PasswordTransformationMethod.getInstance()
   if(start>=0&&end>=0)input.setSelection(start,end)
   button.setImageResource(if(show)R.drawable.native_eye_off else R.drawable.native_eye);button.contentDescription=if(show)"পাসওয়ার্ড লুকান" else "পাসওয়ার্ড দেখুন"
  }
 }
 @JvmStatic fun value(o:JSONObject?,key:String):String=if(o==null||o.isNull(key))"" else o.optString(key)
}
