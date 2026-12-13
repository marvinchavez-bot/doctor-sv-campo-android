package sv.doctor.campo

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject

@Serializable
data class GpsPoint(val id: String, val lat: Double, val lng: Double, val accuracy: Double, val at: String, val mock: Boolean = false)

@Serializable
data class RouteSite(
    @SerialName("sitio_id") val siteId: String,
    val nombre: String,
    val servicio: String,
    @SerialName("ruta_sitio_id") val routeSiteId: Long,
    @SerialName("tipo_visita") val visitType: String? = null,
    @SerialName("visitado_en") val visitedAt: String? = null
)

@Serializable
data class JourneySummary(
    val rol: String,
    @SerialName("usuario_id") val userId: String,
    val fecha: String,
    @SerialName("server_time") val serverTime: String,
    @SerialName("horas_requeridas") val requiredHours: Int,
    val jornada: JsonObject? = null,
    val tracking: JsonObject? = null,
    val ubicacion: JsonObject? = null,
    val sitios: List<RouteSite> = emptyList()
)

@Serializable
data class ExternalFormLink(val id: String, val titulo: String, val url_externa: String, val icono: String, val activo: Boolean = true)

@Serializable
data class AssignedPerson(val id: String, val nombre: String, val rol: String, val jornada: JsonObject? = null, val tracking: JsonObject? = null, val ubicacion: JsonObject? = null)
