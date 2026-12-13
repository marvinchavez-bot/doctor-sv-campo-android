# DoctorSV Campo — Panel Web, Parte 2

Implementación integrada en `../docs/index.html`. La carpeta `docs` completa es la distribución lista para publicar: conserva sus rutas relativas y sus archivos JavaScript, CSS y `vendor`. El código nuevo legible está en `client.mjs`, `panel.js` y `styles.css`.

Incluye Supabase JS v2 (2.120.0), Tailwind CSS 3.4.17 compilado con prefijo `v30-`, y SheetJS 0.20.3 local. No necesita un CDN durante el uso. Las llamadas operativas pasan por PostgREST RPC. No se incluye ninguna clave de servicio en el navegador.

## Funciones

- Incidencia en dos columnas, preguntas legibles, cinco fotos privadas con visor y seguimiento por permisos de rol.
- Enlaces externos administrables con selector visual de iconos; eliminar desactiva el enlace para conservar su historial.
- Programación de sábado y domingo, 4 u 8 horas, disponible los viernes según la fecha del servidor en El Salvador.
- Rutas manuales con selección persistente entre servicios y carga Excel de seis columnas con previsualización y errores por fila.
- Coordenadas y mapa de las cuatro marcaciones, incluidos los radiólogos.
- Catálogos consolidados y caché por sesión; intervalos de consulta existentes espaciados a 60 segundos como mínimo, excepto relojes locales.

Se mantienen los nombres de la Parte 1: `formularios_enlaces`, `programacion_fin_semana`, `cargar_rutas_masivo`, `programar_fin_semana` y los contratos `archivo_diario_*`. Los SQL de esta carpeta contienen las ampliaciones aplicadas: contexto y detalle consolidados, programación en lote y lectura histórica autorizada. No ejecutar de nuevo indiscriminadamente contra otro esquema.

## Respaldo diario y límite actual

`apps-script/ArchivoDiarioDoctorSV.gs` y su manifiesto contienen el conector completo. El proyecto de Apps Script debe usar la cuenta institucional `marvin.chavez@doctorsv.gob.sv`. Requiere la propiedad privada `SUPABASE_SERVICE_ROLE_KEY`; `SUPABASE_URL` y `ARCHIVO_RAIZ_ID` son opcionales porque ya tienen los valores del proyecto y la carpeta existentes. Nunca colocar esa clave en HTML, GitHub o una aplicación cliente.

`instalarArchivoDiarioDoctorSV` instala el disparador diario de las 03:30 de El Salvador. La extracción SQL se prepara a las 03:15. El conector organiza Año/Mes/Día y Evidencias_Fotos, comprueba SHA-256 tras releer las copias y registra su confirmación. Los lotes grandes continúan en ejecuciones posteriores.

La implementación web de Apps Script atiende POST con sesión válida para `diario_datos` y `foto_diaria`; GET solo expone la versión. La lectura se autoriza por usuario y rol en SQL y filtra los comentarios internos. `habilitarPurgaDiariaDoctorSV` exige una lectura histórica real verificada antes de habilitar la purga.

**Actualización del 12 de diciembre de 2026:** el propietario autorizó `clasp` con la cuenta institucional. El conector quedó integrado en el proyecto existente `1qZZx9xxPEzmuVE9PNXW1vBdIWxiyCPlzPLWeJcX4i3oJKGVqkLrgKpvF`, implementación versión 90. `worker_habilitado`, `lector_hibrido_listo` y `purga_habilitada` están activos. Se comprobó la lectura real de 171 jornadas desde Drive, también después de purgar sus originales. La primera verificación final contabilizó 1.075 registros purgados con respaldo confirmado; el vaciado inicial continúa por lotes.

El endpoint activo es `https://script.google.com/macros/s/AKfycbx676XFPljcZi9vwElD5dpUnOxfxRFvGNtFdhZb2m0N8V1fQ8c-6ChXT1LWcqNnoiIO/exec`. Se conservó el `doGet` existente y el despacho móvil de `doPost`; este último añade `diario_datos` y `foto_diaria`. `ArchivoDiarioIntegradoDoctorSV.gs` es la variante desplegada con handlers privados para respetar la protección de entradas del proyecto. No cargar ambas variantes juntas. Se retiró el instalador temporal autenticado tras la comprobación.

El disparador diario funciona a las 03:30 de El Salvador; la continuación cada cinco minutos existe mientras hay cola. Se retiró el disparador `archivoDriveTrabajar_` anterior. Los avisos existentes siguen activos. Los registros recientes, abiertos, cambiados o sin copia confirmada se conservan; la purga SQL no elimina binarios de Storage mediante SQL. El historial ya archivado permanece en Drive.

## Validación

**Entrada web actualizada, implementación 91:** `doGet` sirve el panel publicado en Pages mediante `PanelWebActualizado.gs`, con base absoluta, revisión `web30-r64` y caché comprimida de 60 segundos. Así la URL institucional incluye las pestañas de Excel y gestión de rutas del panel actual. Se conservan `doPost`, los disparadores y el respaldo diario. La versión 90 mencionada arriba corresponde a la activación inicial del respaldo.

17 grupos de pruebas de navegador sin errores JavaScript ni llamadas a Edge Functions; 22 verificaciones SQL reversibles; 11 grupos simulados del conector diario. No equivale a una prueba de carga con 100 teléfonos ni a una prueba física de GPS. Esta entrega no cambia el código Android, la versión instalada ni genera una APK.
