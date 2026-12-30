package com.salessathi.frontend.nativeapp.ui
import android.content.Context
import android.widget.Button
import com.salessathi.frontend.R
/** Shared semantic tokens, preserving the XML and runtime palette. */
object NativeDesign {
 @JvmStatic fun color(c:Context,id:Int):Int=c.getColor(id)
 @JvmStatic fun action(b:Button){b.setAllCaps(false);b.minHeight=NativeViews.dp(b.context,48);b.setTextColor(b.context.getColorStateList(R.color.ss_action_text));b.setBackgroundResource(R.drawable.ss_action_background)}
 @JvmStatic fun primary(b:Button){action(b);b.setTextColor(b.context.getColorStateList(R.color.ss_primary_text));b.setBackgroundResource(R.drawable.ss_primary_background)}
 @JvmStatic fun nav(b:Button,selected:Boolean,enabled:Boolean){b.isSelected=selected;b.isEnabled=enabled;b.contentDescription=b.text.toString()+if(selected)" · নির্বাচিত" else ""}
}
