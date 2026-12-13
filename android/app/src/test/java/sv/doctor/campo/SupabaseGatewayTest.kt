package sv.doctor.campo

import io.github.jan.supabase.postgrest.postgrest
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.http.HttpHeaders
import io.ktor.http.headersOf
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.*
import org.junit.Test

class SupabaseGatewayTest {
    @Test fun batchUsesOnePostgrestRequestAndPublishableKey() = runBlocking {
        var requests = 0
        val engine = MockEngine { request ->
            requests++
            assertEquals("/rest/v1/rpc/registrar_batch_gps", request.url.encodedPath)
            assertEquals(PublicConfig.API_KEY, request.headers["apikey"])
            assertNull(request.headers[HttpHeaders.Authorization])
            respond("{\"ok\":true,\"accepted\":[\"p1\",\"p2\"]}", headers = headersOf(HttpHeaders.ContentType,"application/json"))
        }
        val client = SupabaseGateway.createClientForEngine(engine)
        val result = client.postgrest.rpc("registrar_batch_gps", Json.parseToJsonElement("{\"puntos_ruta\":[{\"id\":\"p1\"},{\"id\":\"p2\"}]}" ).jsonObject)
        assertTrue(result.data.contains("accepted"))
        assertEquals(1, requests)
        client.close()
    }
}
