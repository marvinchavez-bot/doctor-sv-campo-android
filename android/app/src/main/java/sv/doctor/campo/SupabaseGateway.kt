package sv.doctor.campo

import io.github.jan.supabase.createSupabaseClient
import io.github.jan.supabase.annotations.SupabaseInternal
import io.github.jan.supabase.postgrest.Postgrest
import io.github.jan.supabase.postgrest.postgrest
import io.ktor.client.engine.okhttp.OkHttp
import io.ktor.client.engine.HttpClientEngine
import io.ktor.client.plugins.HttpTimeout
import io.ktor.client.plugins.api.createClientPlugin
import io.ktor.http.HttpHeaders
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import java.io.IOException

/** Single reusable SDK client. Application sessions remain in encrypted TrackStore. */
@OptIn(SupabaseInternal::class)
object SupabaseGateway {
    private val publicKeyHeaders = createClientPlugin("DoctorPublishableHeaders") {
        onRequest { request, _ ->
            if (request.headers[HttpHeaders.Authorization]?.startsWith("Bearer sb_publishable_") == true) {
                request.headers.remove(HttpHeaders.Authorization)
            }
        }
    }
    private val client by lazy { createClientForEngine(OkHttp.create()) }
    internal fun createClientForEngine(engine: HttpClientEngine) =
        createSupabaseClient(Api.BASE, PublicConfig.API_KEY) {
            install(Postgrest)
            httpEngine = engine
            httpConfig {
                install(publicKeyHeaders)
                install(HttpTimeout) {
                    requestTimeoutMillis = 15_000
                    connectTimeoutMillis = 15_000
                    socketTimeoutMillis = 15_000
                }
            }
        }

    @JvmStatic
    @Throws(IOException::class)
    fun rpc(name: String, body: String): String = runBlocking(Dispatchers.IO) {
        require(name.matches(Regex("[a-z][a-z0-9_]+"))) { "RPC inválido" }
        try {
            client.postgrest.rpc(name, Json.parseToJsonElement(body).jsonObject).data
        } catch (error: Exception) {
            val safe = (error.message ?: "No se pudo conectar. Los datos pendientes se conservan.")
                .replace(Regex("[a-f0-9]{64}"), "[sesión]")
                .replace(PublicConfig.API_KEY, "[clave pública]")
                .take(400)
            throw IOException(safe, error)
        }
    }
}
