package com.salessathi.frontend.nativeapp.data;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import org.json.JSONObject;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;

/** Only tokens, never passwords or customer records; encrypted using Android Keystore. */
public final class SessionVault {
    private final SharedPreferences prefs;
    private static final String ALIAS="sales-sathi-native-session-v1";
    public SessionVault(Context context){prefs=context.getSharedPreferences("native_session",Context.MODE_PRIVATE);}
    private SecretKey key(boolean create) throws Exception{
        KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);
        if(!ks.containsAlias(ALIAS)){
            if(!create)throw new IllegalStateException("Saved session encryption key unavailable");
            KeyGenerator kg=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
            kg.init(new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());kg.generateKey();
        }
        return (SecretKey)ks.getKey(ALIAS,null);
    }
    public void save(JSONObject value)throws Exception{
        JSONObject safe=SessionRecord.sanitize(value);if(safe==null){clear();return;}
        Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.ENCRYPT_MODE,key(true));
        String data=Base64.encodeToString(c.getIV(),Base64.NO_WRAP)+":"+Base64.encodeToString(c.doFinal(safe.toString().getBytes(StandardCharsets.UTF_8)),Base64.NO_WRAP);
        if(!prefs.edit().putString("sealed",data).commit())throw new IllegalStateException("Session save failed");
    }
    public boolean hasSaved(){return prefs.contains("sealed");}
    public JSONObject load()throws Exception{
        String value=prefs.getString("sealed",null);if(value==null)return null;if(value.length()>150000)throw new IllegalStateException("Saved session exceeds limit");
        String[] parts=value.split(":",2);if(parts.length!=2)throw new IllegalStateException("Invalid encrypted session");
        Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.DECRYPT_MODE,key(false),new GCMParameterSpec(128,Base64.decode(parts[0],Base64.NO_WRAP)));
        return SessionRecord.sanitize(new JSONObject(new String(c.doFinal(Base64.decode(parts[1],Base64.NO_WRAP)),StandardCharsets.UTF_8)));
    }
    public void clear(){prefs.edit().remove("sealed").commit();}
}
