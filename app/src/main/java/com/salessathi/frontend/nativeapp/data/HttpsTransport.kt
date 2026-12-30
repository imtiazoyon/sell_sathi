package com.salessathi.frontend.nativeapp.data

import java.io.ByteArrayOutputStream
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.nio.charset.StandardCharsets
import org.json.JSONObject
import org.json.JSONTokener

/** Exact same fixed project hosts and RPC policy; no redirect or credential forwarding. */
class HttpsTransport : ControllerApi.Transport {
    companion object {
        private const val MAIN = "https://gkugkjjgjamxqbfmbfzn.supabase.co"
        private const val MARKET = "https://frbikbjrecggtztnohrg.supabase.co"
        private const val BRAIN = "https://sell-sathi.imtiazahmedoyon.workers.dev"
        private const val MAIN_KEY = "sb_publishable_V0D7xZGiLSxvuYZ4d5revw_X6Ey4aOu"
        private const val MARKET_KEY = "sb_publishable_8HcmGwuG3Eflnc5spTRh9Q_9lxGkp-A"
    }
    @Throws(Exception::class)
    override fun call(project: ControllerApi.Project, path: String, body: JSONObject?, token: String?, marketToken: String?): Any {
        TransportPolicy.verify(project,path,body != null,token,marketToken)
        val base = when(project) { ControllerApi.Project.MAIN -> MAIN; ControllerApi.Project.MARKET -> MARKET; ControllerApi.Project.BRAIN -> BRAIN }
        val c = URL(base + path).openConnection() as HttpURLConnection
        c.instanceFollowRedirects = false
        c.connectTimeout = 12000
        c.readTimeout = if(project == ControllerApi.Project.BRAIN) 65000 else 25000
        c.requestMethod = if(body == null) "GET" else "POST"
        c.setRequestProperty("Cache-Control","no-store")
        c.useCaches = false
        if(project != ControllerApi.Project.BRAIN) c.setRequestProperty("apikey",if(project == ControllerApi.Project.MAIN) MAIN_KEY else MARKET_KEY)
        if(token != null) c.setRequestProperty("Authorization","Bearer $token")
        if(marketToken != null) c.setRequestProperty("X-Market-Authorization","Bearer $marketToken")
        try {
            if(body != null) {
                c.doOutput = true
                c.setRequestProperty("Content-Type","application/json")
                c.outputStream.use { it.write(body.toString().toByteArray(StandardCharsets.UTF_8)) }
            }
            val status = c.responseCode
            val success = status in 200..299
            val buffer = ByteArrayOutputStream()
            (if(success) c.inputStream else c.errorStream)?.use { input ->
                val bytes = ByteArray(8192)
                while(true) {
                    val n = input.read(bytes)
                    if(n == -1) break
                    if(buffer.size() + n > 32 * 1024 * 1024) throw IOException("Data limit exceeded")
                    buffer.write(bytes,0,n)
                }
            }
            val result = String(buffer.toByteArray(),StandardCharsets.UTF_8)
            if(!success) {
                val code = try { JSONObject(result).let { it.optString("error_code",it.optString("code",it.optString("error"))) } } catch (_:Exception) { "" }
                throw ControllerApi.HttpError(status,code)
            }
            return if(result.trim().isEmpty()) JSONObject.NULL else JSONTokener(result).nextValue()
        } finally { c.disconnect() }
    }
}
