# DoctorSV Campo Android 10.0.0.30 — Parte 3

Java y Kotlin 2.2.21 / compile SDK 36 / target SDK 35 / min SDK 26 / JDK 17 / Gradle 8.11.1. Nombre visible `10.0.0.30`, código interno `68`. Compila desde la raíz con `android/gradlew -p android testReleaseUnitTest lintRelease assembleRelease`. Los recursos de interfaz se generan desde `docs/` y `android/ui/` antes de cada compilación. `activity_main.xml` aloja la interfaz compartida; el GPS, la cola SQLite, la cámara, los enlaces y el transporte SDK usan código Android nativo.

La revisión 64 incorpora `DoctorAndroid.appVersion()` y dirige Buscar actualizaciones al actualizador nativo una sola vez. Contrasta los manifiestos de Supabase y GitHub, verifica URL, hash, paquete, código y firma, y reanuda la descarga al regresar del permiso de instalación. La APK anterior sin este puente necesita una instalación directa sobre la existente para recuperar el actualizador. El certificado se conserva; no desinstalar.

`SupabaseGateway.kt` usa supabase-kt 3.2.6, PostgREST y Ktor OkHttp 3.3.1 con un único cliente reutilizable. No instala el módulo Functions. Conserva la sesión de aplicación cifrada con Android Keystore; no vuelve a iniciar sesión para cada lote. La clave incluida es publicable. La prueba del transporte confirma una sola llamada RPC para un array y que no se envía una clave publicable como JWT Bearer.

El servicio conserva puntos pendientes en SQLite y retira únicamente los IDs confirmados por el servidor. Filtra movimiento menor de 15 m y guarda un nuevo punto al transcurrir dos minutos con movimiento o superar 40 m. El proveedor puede entregar menos muestras según el sistema y la señal. Envía arrays a `registrar_batch_gps` cada 180 segundos cuando hay puntos; no hace INSERT individual por punto. Sin puntos no envía un lote vacío cada tres minutos: la reconciliación en reposo se espacia a quince minutos, además de la consulta de jornada mientras la pantalla está abierta. Los fallos aplican espera exponencial persistida de 30 segundos a 30 minutos. El cierre pausa captura, conserva y envía pendientes. Sincronizar manualmente permite un reintento explícito.

Radiólogo tiene solo Marcación, GPS puntual al pulsar y nunca captura continua. Visitador inicia/finaliza en los sitios de su ruta del día. Supervisor inicia en sitio verificado y puede cerrar desde cualquier lugar al cumplir el tiempo o tener aprobación. La duración de 4/8 horas proviene de `obtener_resumen_jornada`, con la programación de fin de semana calculada en SQL. La aprobación anticipada habilita a la vez cierre de tracking y jornada; no suprime la geocerca del Visitador.

`field30.js` incluye supervisor con equipo actualizado cada 90 segundos y botón manual, enlaces externos abiertos mediante `ACTION_VIEW`, selección acumulable de cámara/galería de hasta cinco fotos, eliminación individual y cola IndexedDB por propietario. Cada foto se reserva con UUID y huellas, se sube a `incidencias-evidencias` y se confirma con JWT vinculado. Las URLs privadas se materializan en `incidencias.fotos_urls` en SQL. Un fallo en la tercera foto retoma esa misma foto sin crear otra incidencia. No se guarda Base64 en Postgres.

Asignación de rutas está disponible en APK y Web para Admin, Monitoreo y Supervisor. Lee las seis columnas de `PLANTILLA_VISITAS_VISITADOR.xlsx`, primera hoja, con previsualización y errores por fila. La plantilla real de siete filas fue leída para verificar encabezados y seriales; no se importaron sus ejemplos automáticamente. Solo Admin puede editar fecha, tipo y sitios o eliminar una asignación. La eliminación es lógica y conserva sitios visitados y GPS; las escrituras validan versión para bloquear cambios simultáneos. Las migraciones aplicadas están en `android/sql/`.

GPS marks require enabled high accuracy, an authentic fresh fix under 15 seconds and accuracy at most 60 metres. The server enforces role, time, ownership and geofences. The people map shows only today's open tracking; historic sessions, route points and shift marks remain in Tracking.

GitHub Actions builds an unsigned artifact. Signing material is deliberately absent from the repository. The release is signed locally with the recovered certificate used by versions 26–28, so those versions can update in place. Versions signed with a different older certificate cannot update in place with this certificate. Verify release SHA-256 and signer before publishing the manifest.

Automated checks cover server transitions, current-day map filtering, historical records, WebView UI flows, GPS policy, compilation and lint. A real handset is still required to validate vendor background restrictions, actual GPS accuracy, sound and vibration.

El respaldo diario institucional y la lectura híbrida de Drive ya están activos y verificados. La purga solo retira originales con copia confirmada. La interfaz compartida conserva ese lector en esta APK.


La revisión 65 muestra Jornada fin de semana · 4h / 8h a Admin, Monitoreo y Supervisor durante toda la semana. Solo programa sábado/domingo futuros o de hoy antes del inicio. Usa la duración del servidor para el contador y el desbloqueo del cierre, y reserva autorizar fuera de sitio/cierre anticipado a Admin.


La revisión 66 limita Asistencia y jornadas a Admin, con navegación y consulta administrativa protegidas. Mi jornada conserva las marcaciones propias del personal de campo.

La revisión 67 incorpora el reporte directo de Horas por jornada, menú agrupado, iconos en todos los botones y Cerrar sesión al final. Mantiene las restricciones de Admin y la programación de 4h/8h del fin de semana.

La revisión 68 unifica marcaciones y logs, corrige la búsqueda de recorridos y muestra sitios de cinco servicios con puntos de 8 px. Agrega Cierre anticipado para Admin/Monitoreo, con motivo y auditoría. Finalizar jornada sincroniza el fin del tracking y detiene captura; la sincronización pendiente nunca reactiva GPS. Heartbeat activo cada 3 minutos. Sin ruta se usan sitios verificados; con ruta, los asignados. Radio efectivo 100 m. Los puntos posteriores al cierre quedan separados y respaldados en la fila diaria, sin prolongar el recorrido oficial.
Aclaración final: la autorización anticipada de Admin/Monitoreo habilita al titular antes del tiempo programado y exige finalizar en sitio verificado (100 m), también para supervisores. La opción administrativa de cierre total queda separada. Los botones de marcación tienen un controlador propio para evitar bloqueos de validadores antiguos.
