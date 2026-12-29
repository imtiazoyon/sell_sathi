package com.salessathi.frontend.nativeapp.data;
import java.io.IOException;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import com.salessathi.frontend.nativeapp.data.ControllerApi.Project;

/** Explicit HTTPS origin/route/token contract; callers cannot supply an arbitrary endpoint. */
public final class TransportPolicy {
    private TransportPolicy(){}
    private static final Set<String> MAIN=new HashSet<>(Arrays.asList("ss_shops","ss_agent_snapshot","ss_agent_set_rules","ss_agent_run"));
    // RPCs sourced from the reviewed existing Controller + Market SQL contracts.
    private static final Set<String> MARKET=new HashSet<>(Arrays.asList("account_snapshot","controller_connector_identity","account_action","account_agent_order","account_product_variant","account_coupons","account_coupon_save","market_chat_list","market_chat_history","market_chat_customer_history","market_chat_send","controller_native_chat_send","market_chat_mark_read","market_notification_feed","market_voice_call_records","market_human_call_history","market_human_call_create","market_human_call_poll","market_human_call_action","controller_finance_report","controller_ai_usage_report","market_ai_instructions_save","controller_staff_owner_list","controller_staff_save","controller_staff_revoke","account_bulk_catalog","controller_cost_save","controller_expense_add","controller_expense_void","controller_backup_snapshot"));
    private static boolean valid(String t){return t!=null&&t.length()<=16384&&t.matches("[!-~]+");}
    public static void verify(Project project,String path,boolean post,String token,String marketToken)throws IOException{
        if(project==null||path==null)throw new IOException("Invalid destination");
        if(project==Project.BRAIN){if(!post||!"/api/agent/chat".equals(path)||!valid(token)||!valid(marketToken))throw new IOException("Invalid owner AI request");return;}
        if(marketToken!=null)throw new IOException("Wrong token destination");
        if(path.equals("/auth/v1/token?grant_type=password")||path.equals("/auth/v1/token?grant_type=refresh_token")){
            if(!post||token!=null)throw new IOException("Invalid token exchange");return;
        }
        if(!valid(token))throw new IOException("Authentication required");
        if(path.equals("/auth/v1/user")){if(post)throw new IOException("Invalid identity request");return;}
        if(path.equals("/auth/v1/logout?scope=local")){if(!post)throw new IOException("Invalid logout request");return;}
        String prefix="/rest/v1/rpc/";
        if(!post||!path.startsWith(prefix)||!(project==Project.MAIN?MAIN:MARKET).contains(path.substring(prefix.length())))throw new IOException("Unknown or cross-project API route");
    }
}
