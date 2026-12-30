package com.salessathi.frontend.nativeapp.data

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import org.json.JSONObject
import java.nio.charset.StandardCharsets
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** Only tokens, never passwords or customer records; encrypted using Android Keystore. */
class SessionVault(context:Context) {
    private val prefs = context.getSharedPreferences("native_session",Context.MODE_PRIVATE)
    companion object { private const val ALIAS = "sales-sathi-native-session-v1" }
    private fun key(create:Boolean):SecretKey {
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        if(!ks.containsAlias(ALIAS)) {
            if(!create) throw IllegalStateException("Saved session encryption key unavailable")
            val kg = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore")
            kg.init(KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build())
            kg.generateKey()
        }
        return ks.getKey(ALIAS,null) as SecretKey
    }
    @Throws(Exception::class)
    fun save(value:JSONObject?) {
        val safe=SessionRecord.sanitize(value)
        if(safe==null){clear();return}
        val c=Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.ENCRYPT_MODE,key(true)) }
        val data=Base64.encodeToString(c.iv,Base64.NO_WRAP)+":"+Base64.encodeToString(c.doFinal(safe.toString().toByteArray(StandardCharsets.UTF_8)),Base64.NO_WRAP)
        if(!prefs.edit().putString("sealed",data).commit())throw IllegalStateException("Session save failed")
    }
    fun hasSaved():Boolean=prefs.contains("sealed")
    @Throws(Exception::class)
    fun load():JSONObject? {
        val value=prefs.getString("sealed",null)?:return null
        if(value.length>150000)throw IllegalStateException("Saved session exceeds limit")
        val parts=value.split(":",limit=2)
        if(parts.size!=2)throw IllegalStateException("Invalid encrypted session")
        val c=Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.DECRYPT_MODE,key(false),GCMParameterSpec(128,Base64.decode(parts[0],Base64.NO_WRAP))) }
        return SessionRecord.sanitize(JSONObject(String(c.doFinal(Base64.decode(parts[1],Base64.NO_WRAP)),StandardCharsets.UTF_8)))
    }
    fun clear(){prefs.edit().remove("sealed").commit()}
}
