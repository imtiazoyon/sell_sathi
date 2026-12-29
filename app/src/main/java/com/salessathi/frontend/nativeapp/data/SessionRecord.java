package com.salessathi.frontend.nativeapp.data;
import java.io.IOException;
import org.json.*;
import java.util.Locale;

/** Bounded encrypted-session schema. Legacy complete records are migrated in memory. */
public final class SessionRecord {
    public static final int VERSION=2;
    private SessionRecord(){}
    private static String bounded(JSONObject o,String key,int n)throws Exception{
        Object raw=o.opt(key);if(!(raw instanceof String))throw new IOException("Invalid saved session");String s=(String)raw;
        if(s.isEmpty()||s.length()>n||s.indexOf('\r')>=0||s.indexOf('\n')>=0||s.indexOf('\0')>=0)throw new IOException("Invalid saved session");return s;
    }
    private static String identity(JSONObject o,String key)throws Exception{
        String s=bounded(o,key,128);if(!s.matches("[A-Za-z0-9_-]+"))throw new IOException("Invalid saved identity");return s;
    }
    public static JSONObject tokens(JSONObject o)throws Exception{
        if(o==null)throw new IOException("Missing saved tokens");
        String a=bounded(o,"access_token",16384),r=bounded(o,"refresh_token",16384);
        if(!a.matches("[!-~]+")||!r.matches("[!-~]+"))throw new IOException("Invalid token");
        Object exp=o.opt("expires_at");if(!(exp instanceof Number)||o.getLong("expires_at")<=0)throw new IOException("Invalid token expiration");
        return ControllerApi.obj("access_token",a,"refresh_token",r,"expires_at",o.getLong("expires_at"));
    }
    public static JSONObject sanitize(JSONObject input)throws Exception{
        if(input==null)return null;
        int version=input.optInt("version",1);if(version!=1&&version!=VERSION)throw new IOException("Unsupported saved session version");
        JSONObject main=input.optJSONObject("main");if(main==null)return null;
        main=tokens(main);String uid=identity(input,"uid"),email=bounded(input,"email",254).toLowerCase(Locale.ROOT);
        if(!email.contains("@")||email.contains(" "))throw new IOException("Invalid saved email");
        long shop=input.optLong("shop",0);if(shop<0)throw new IOException("Invalid shop");
        JSONObject market=input.optJSONObject("market");String marketUid=null,workspace=null;
        if(market!=null){if(shop==0)throw new IOException("Market requires owner shop");market=tokens(market);marketUid=identity(input,"marketUid");
            if(!input.isNull("marketWorkspace")&&input.has("marketWorkspace")){workspace=bounded(input,"marketWorkspace",36);try{java.util.UUID.fromString(workspace);}catch(Exception e){throw new IOException("Invalid saved workspace");}}}
        return ControllerApi.obj("version",VERSION,"main",main,"market",market==null?JSONObject.NULL:market,"uid",uid,"email",email,
            "marketUid",marketUid==null?JSONObject.NULL:marketUid,"marketWorkspace",workspace==null?JSONObject.NULL:workspace,"shop",shop);
    }
}
