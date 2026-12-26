package com.salessathi.frontend.nativeapp.data;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import org.json.*;

public final class HttpsTransport implements ControllerApi.Transport {
    private static final String MAIN="https://gkugkjjgjamxqbfmbfzn.supabase.co";
    private static final String MARKET="https://frbikbjrecggtztnohrg.supabase.co";
    private static final String BRAIN="https://sell-sathi.imtiazahmedoyon.workers.dev";
    private static final String MAIN_KEY="sb_publishable_V0D7xZGiLSxvuYZ4d5revw_X6Ey4aOu";
    private static final String MARKET_KEY="sb_publishable_8HcmGwuG3Eflnc5spTRh9Q_9lxGkp-A";
    @Override public Object call(ControllerApi.Project project,String path,JSONObject body,String token,String marketToken) throws Exception {
        if(!path.startsWith("/") || path.startsWith("//") || path.contains(".."))throw new IOException("Invalid path");
        if(project==ControllerApi.Project.BRAIN && !"/api/agent/chat".equals(path))throw new IOException("Invalid AI route");
        if(project!=ControllerApi.Project.BRAIN && marketToken!=null)throw new IOException("Wrong token destination");
        String base=project==ControllerApi.Project.MAIN?MAIN:project==ControllerApi.Project.MARKET?MARKET:BRAIN;
        HttpURLConnection c=(HttpURLConnection)new URL(base+path).openConnection();
        c.setInstanceFollowRedirects(false); c.setConnectTimeout(12000); c.setReadTimeout(project==ControllerApi.Project.BRAIN?65000:25000);
        c.setRequestMethod(body==null?"GET":"POST"); c.setRequestProperty("Cache-Control","no-store"); c.setUseCaches(false);
        if(project!=ControllerApi.Project.BRAIN)c.setRequestProperty("apikey",project==ControllerApi.Project.MAIN?MAIN_KEY:MARKET_KEY);
        if(token!=null)c.setRequestProperty("Authorization","Bearer "+token);
        if(marketToken!=null)c.setRequestProperty("X-Market-Authorization","Bearer "+marketToken);
        try {
            if(body!=null){ c.setDoOutput(true); c.setRequestProperty("Content-Type","application/json");
                try(OutputStream out=c.getOutputStream()){out.write(body.toString().getBytes(StandardCharsets.UTF_8));}}
            int status=c.getResponseCode(); boolean success=status>=200&&status<300;
            InputStream raw=success?c.getInputStream():c.getErrorStream();
            ByteArrayOutputStream buffer=new ByteArrayOutputStream();
            if(raw!=null)try(InputStream in=raw){byte[] bytes=new byte[8192]; int n; while((n=in.read(bytes))!=-1){
                if(buffer.size()+n>32*1024*1024)throw new IOException("Data limit exceeded"); buffer.write(bytes,0,n);}}
            String result=new String(buffer.toByteArray(),StandardCharsets.UTF_8);
            if(!success){String code="";try{JSONObject e=new JSONObject(result);code=e.optString("error_code",e.optString("code"));}catch(Exception ignored){}
                throw new ControllerApi.HttpError(status,code);}
            return result.trim().isEmpty()?JSONObject.NULL:new JSONTokener(result).nextValue();
        } finally {c.disconnect();}
    }
}
