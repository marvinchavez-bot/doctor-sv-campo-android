# Doctor SV Campo para Android

Descarga la aplicación desde [Releases](https://github.com/marvinchavez-bot/doctor-sv-campo-android/releases).

## Versión actual

- Versión visible: **10.0.0.30**.
- Código interno de Android: **63**.
- [Descargar APK](https://github.com/marvinchavez-bot/doctor-sv-campo-android/releases/download/v10.0.0.30/DoctorSV-Campo-10.0.0.30.apk).
- [Compilación y validación automática](https://github.com/marvinchavez-bot/doctor-sv-campo-android/actions/workflows/android.yml).

## Publicar próximas actualizaciones

1. Compilar la APK con la misma firma y un código interno mayor que 63.
2. Crear un nuevo release y adjuntar la APK firmada.
3. Verificar su descarga y calcular su SHA-256.
4. Actualizar `update.json` en la rama `main` con `versionName`, `versionCode`, `url`, `sha256` y `notes`.
5. La app consulta ese manifiesto y valida archivo, paquete, código interno y firma antes de abrir el instalador de Android.

Las instalaciones anteriores reciben el anuncio inicial desde el servidor de la app. No se debe retroceder el código interno aunque cambie la numeración visible.

Este repositorio distribuye instaladores. Las claves de firma, contraseñas, datos del personal y credenciales del servidor se conservan fuera de GitHub.


## Compatibilidad

La versión 10.0.0.30 conserva la firma de las versiones 26, 27, 28 y 1.29 y se instala encima. Las versiones 25 o anteriores usan otra firma y requieren migración manual: sincronizar todos los envíos pendientes antes de desinstalar.

## Cambios de la versión 10.0.0.30

SDK nativo de Supabase, Radiólogo con GPS puntual sin captura continua, geocercas de ruta para Visitador y cierre libre de ubicación para Supervisor cuando cumple tiempo o tiene aprobación. Media jornada de fin de semana, cinco fotos con cola local, equipo del Supervisor y enlaces externos. Carga de rutas Excel para Admin/Monitoreo/Supervisor y edición o eliminación de asignaciones solo por Admin, conservando historial. Ver detalles y compilación en [android/README.md](android/README.md).

## Cambios de la versión 1.0.0.29

Nombre de versión unificado en APK, web, manifiesto y Supabase. La consulta de Mapa del personal y Tracking está en la web para Admin, Monitores y Gerencia. Visitadores y Supervisores conservan su captura personal en APK y web; Safari registra en primer plano y avisa de la posible suspensión al bloquear la pantalla. La web conserva los puntos pendientes hasta confirmación y utiliza el heartbeat directo cada 180 segundos, igual que Android. La sesión de captura permite una jornada de ocho horas sin una caducidad de sesión anterior a ese plazo.

## Cambios de la versión 1.29

Mapa del personal limitado al tracking abierto de hoy en El Salvador, historial separado con recorrido y marcaciones, inicio y fin de tracking y sitios de cinco servicios con colores. Reconciliación del cierre anticipado por Admin antes de reanudar o iniciar otra sesión, incluida una cola vacía. Preguntas de incidencias legibles y cierre siempre interno. Operaciones Android por PostgREST y guardado GPS local con envío cada 180 segundos.

Las comprobaciones automáticas no sustituyen una prueba de GPS, sonido y vibración en un teléfono real. El respaldo diario institucional y la purga de registros verificados ya están activos.

## Cambios de la versión 28

Total de horas por horario, saldo de permisos calculado con aprobados y reservas pendientes/preaprobadas, datos de revisión e interfaz local actualizada. Consultas de avisos más ligeras. Para recibir preaprobaciones en un teléfono de Admin o Monitoreo, iniciar sesión con ese rol y habilitar las notificaciones.

