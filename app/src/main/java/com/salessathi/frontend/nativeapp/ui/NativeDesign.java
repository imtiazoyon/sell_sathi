package com.salessathi.frontend.nativeapp.ui;
import android.content.Context;
import android.widget.Button;
import com.salessathi.frontend.R;

/** Shared semantic tokens. XML screens and runtime controls use the same palette. */
final class NativeDesign {
    private NativeDesign(){}
    static int color(Context c,int id){return c.getColor(id);}
    static void action(Button b){
        b.setAllCaps(false);b.setMinHeight(NativeViews.dp(b.getContext(),48));
        b.setTextColor(b.getContext().getColorStateList(R.color.ss_action_text));
        b.setBackgroundResource(R.drawable.ss_action_background);
    }
    static void primary(Button b){action(b);b.setTextColor(b.getContext().getColorStateList(R.color.ss_primary_text));b.setBackgroundResource(R.drawable.ss_primary_background);}
    static void nav(Button b,boolean selected,boolean enabled){
        b.setSelected(selected);b.setEnabled(enabled);
        b.setContentDescription(b.getText()+(selected?" · নির্বাচিত":""));
    }
}
