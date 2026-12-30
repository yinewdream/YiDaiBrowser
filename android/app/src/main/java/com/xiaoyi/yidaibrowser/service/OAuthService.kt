package com.xiaoyi.yidaibrowser.service

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.util.Base64
import androidx.browser.customtabs.CustomTabsIntent
import com.xiaoyi.yidaibrowser.model.DEFAULT_DISCORD_CLIENT_ID
import com.xiaoyi.yidaibrowser.model.DISCORD_REDIRECT_URI
import com.xiaoyi.yidaibrowser.model.GOOGLE_REDIRECT_URI
import com.xiaoyi.yidaibrowser.model.OAuthConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.security.MessageDigest
import java.security.SecureRandom

data class OAuthUserProfile(
    val providerId: String,
    val username: String,
    val displayName: String,
    val avatarUrl: String?
)

/**
 * Handles zero-secret Discord Implicit Grant (response_type=token) with built-in public App ID
 * as well as optional Authorization Code / Google PKCE flows using Chrome Custom Tabs.
 */
object OAuthService {
    @Volatile
    private var pendingState: String? = null
    @Volatile
    private var pendingProvider: String? = null
    @Volatile
    private var pendingCodeVerifier: String? = null
    @Volatile
    private var pendingUseImplicit: Boolean = true

    private fun randomBase64Url(numBytes: Int = 24): String {
        val bytes = ByteArray(numBytes)
        SecureRandom().nextBytes(bytes)
        return Base64.encodeToString(bytes, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
    }

    private fun sha256Base64Url(input: String): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(input.toByteArray(Charsets.UTF_8))
        return Base64.encodeToString(digest, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
    }

    fun launchDiscordLogin(context: Context, config: OAuthConfig) {
        val clientId = config.discordClientId.trim().ifEmpty { DEFAULT_DISCORD_CLIENT_ID }
        val useImplicit = config.discordClientSecret.trim().isEmpty()
        val state = randomBase64Url(20)
        pendingState = state
        pendingProvider = "discord"
        pendingCodeVerifier = null
        pendingUseImplicit = useImplicit

        val authUri = Uri.parse("https://discord.com/oauth2/authorize").buildUpon()
            .appendQueryParameter("client_id", clientId)
            .appendQueryParameter("redirect_uri", DISCORD_REDIRECT_URI)
            .appendQueryParameter("response_type", if (useImplicit) "token" else "code")
            .appendQueryParameter("scope", "identify")
            .appendQueryParameter("state", state)
            .build()

        openAuthUri(context, authUri)
    }

    fun launchGoogleLogin(context: Context, config: OAuthConfig): String? {
        val clientId = config.googleClientId.trim()
        if (clientId.isEmpty()) {
            return "尚未設定 Google OAuth2 Client ID，請先到「OAuth2 設定」填入。"
        }
        val state = randomBase64Url(20)
        val verifier = randomBase64Url(32)
        val challenge = sha256Base64Url(verifier)
        pendingState = state
        pendingProvider = "google"
        pendingCodeVerifier = verifier
        pendingUseImplicit = false

        val authUri = Uri.parse("https://accounts.google.com/o/oauth2/v2/auth").buildUpon()
            .appendQueryParameter("client_id", clientId)
            .appendQueryParameter("redirect_uri", GOOGLE_REDIRECT_URI)
            .appendQueryParameter("response_type", "code")
            .appendQueryParameter("scope", "openid profile")
            .appendQueryParameter("state", state)
            .appendQueryParameter("code_challenge", challenge)
            .appendQueryParameter("code_challenge_method", "S256")
            .build()

        openAuthUri(context, authUri)
        return null
    }

    private fun openAuthUri(context: Context, uri: Uri) {
        try {
            val customTabs = CustomTabsIntent.Builder().setShowTitle(true).build()
            customTabs.launchUrl(context, uri)
        } catch (_: Exception) {
            val intent = Intent(Intent.ACTION_VIEW, uri).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
        }
    }

    suspend fun handleCallbackUri(uri: Uri, config: OAuthConfig): Result<Pair<String, OAuthUserProfile>> =
        withContext(Dispatchers.IO) {
            try {
                val path = uri.path ?: ""
                val isDiscord = path.contains("discord") || pendingProvider == "discord"
                val expectedState = pendingState

                if (isDiscord) {
                    val fragmentParams = parseQueryParams(uri.fragment)
                    val queryParams = parseQueryParams(uri.query)
                    val returnedState = fragmentParams["state"] ?: queryParams["state"]
                    if (expectedState != null && returnedState != expectedState) {
                        return@withContext Result.failure(Exception("Discord 授權狀態驗證失敗，請重試。"))
                    }

                    val accessToken = if (fragmentParams["access_token"] != null) {
                        fragmentParams["access_token"]!!
                    } else {
                        val code = queryParams["code"]
                            ?: return@withContext Result.failure(Exception("Discord 授權已取消或未回傳憑證。"))
                        exchangeDiscordCode(code, config)
                    }

                    val profile = fetchDiscordUser(accessToken)
                    clearPending()
                    Result.success("discord" to profile)
                } else {
                    val queryParams = parseQueryParams(uri.query)
                    val returnedState = queryParams["state"]
                    if (expectedState != null && returnedState != expectedState) {
                        return@withContext Result.failure(Exception("Google 授權狀態驗證失敗，請重試。"))
                    }
                    val code = queryParams["code"]
                        ?: return@withContext Result.failure(Exception("Google 授權已取消。"))
                    val verifier = pendingCodeVerifier
                        ?: return@withContext Result.failure(Exception("Google PKCE 狀態逾時，請重試。"))
                    val accessToken = exchangeGoogleCode(code, verifier, config)
                    val profile = fetchGoogleUser(accessToken)
                    clearPending()
                    Result.success("google" to profile)
                }
            } catch (e: Exception) {
                clearPending()
                Result.failure(e)
            }
        }

    private fun clearPending() {
        pendingState = null
        pendingProvider = null
        pendingCodeVerifier = null
    }

    private fun parseQueryParams(raw: String?): Map<String, String> {
        if (raw.isNullOrBlank()) return emptyMap()
        return raw.split("&").mapNotNull { pair ->
            val idx = pair.indexOf('=')
            if (idx <= 0) null
            else {
                val k = Uri.decode(pair.substring(0, idx))
                val v = Uri.decode(pair.substring(idx + 1))
                k to v
            }
        }.toMap()
    }

    private fun exchangeDiscordCode(code: String, config: OAuthConfig): String {
        val clientId = config.discordClientId.trim().ifEmpty { DEFAULT_DISCORD_CLIENT_ID }
        val body = formEncode(
            mapOf(
                "client_id" to clientId,
                "client_secret" to config.discordClientSecret.trim(),
                "grant_type" to "authorization_code",
                "code" to code,
                "redirect_uri" to DISCORD_REDIRECT_URI
            )
        )
        val json = postForm("https://discord.com/api/oauth2/token", body)
        return json.optString("access_token").ifEmpty {
            throw Exception("Discord Token 交換失敗，請檢查 Redirect URI 與金鑰。")
        }
    }

    private fun fetchDiscordUser(accessToken: String): OAuthUserProfile {
        val json = getJson("https://discord.com/api/users/@me", "Bearer $accessToken")
        val id = json.optString("id").ifEmpty { throw Exception("無法取得 Discord 使用者 ID。") }
        val username = json.optString("username").ifEmpty { "discord_user" }
        val globalName = json.optString("global_name").takeIf { it.isNotBlank() && it != "null" }
        val avatarHash = json.optString("avatar").takeIf { it.isNotBlank() && it != "null" }
        val avatarUrl = avatarHash?.let { "https://cdn.discordapp.com/avatars/$id/$it.png?size=128" }
        return OAuthUserProfile(
            providerId = id,
            username = username,
            displayName = globalName ?: username,
            avatarUrl = avatarUrl
        )
    }

    private fun exchangeGoogleCode(code: String, verifier: String, config: OAuthConfig): String {
        val params = mutableMapOf(
            "client_id" to config.googleClientId.trim(),
            "code" to code,
            "code_verifier" to verifier,
            "grant_type" to "authorization_code",
            "redirect_uri" to GOOGLE_REDIRECT_URI
        )
        if (config.googleClientSecret.isNotBlank()) {
            params["client_secret"] = config.googleClientSecret.trim()
        }
        val json = postForm("https://oauth2.googleapis.com/token", formEncode(params))
        return json.optString("access_token").ifEmpty {
            throw Exception("Google Token 交換失敗。")
        }
    }

    private fun fetchGoogleUser(accessToken: String): OAuthUserProfile {
        val json = getJson("https://www.googleapis.com/oauth2/v3/userinfo", "Bearer $accessToken")
        val sub = json.optString("sub").ifEmpty { throw Exception("無法取得 Google 帳號資料。") }
        val name = json.optString("name").ifEmpty { "Google 使用者" }
        val picture = json.optString("picture").takeIf { it.isNotBlank() && it != "null" }
        return OAuthUserProfile(
            providerId = sub,
            username = name.replace(" ", "_").lowercase(),
            displayName = name,
            avatarUrl = picture
        )
    }

    private fun formEncode(map: Map<String, String>): String =
        map.entries.joinToString("&") { (k, v) ->
            "${URLEncoder.encode(k, "UTF-8")}=${URLEncoder.encode(v, "UTF-8")}"
        }

    private fun postForm(urlStr: String, body: String): JSONObject {
        val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            doOutput = true
            connectTimeout = 10000
            readTimeout = 10000
            setRequestProperty("Content-Type", "application/x-www-form-urlencoded")
            setRequestProperty("User-Agent", "YiDaiBrowser-Android/1.3.1")
        }
        OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { it.write(body) }
        val stream = if (conn.responseCode in 200..299) conn.inputStream else conn.errorStream
        val text = stream?.bufferedReader()?.readText() ?: "{}"
        if (conn.responseCode !in 200..299) {
            throw Exception("OAuth HTTP ${conn.responseCode}: $text")
        }
        return JSONObject(text)
    }

    private fun getJson(urlStr: String, authorization: String): JSONObject {
        val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
            requestMethod = "GET"
            connectTimeout = 10000
            readTimeout = 10000
            setRequestProperty("Authorization", authorization)
            setRequestProperty("User-Agent", "YiDaiBrowser-Android/1.3.1")
        }
        val stream = if (conn.responseCode in 200..299) conn.inputStream else conn.errorStream
        val text = stream?.bufferedReader()?.readText() ?: "{}"
        if (conn.responseCode !in 200..299) {
            throw Exception("讀取使用者資料失敗（HTTP ${conn.responseCode}）")
        }
        return JSONObject(text)
    }
}
