# Actualización de clientes anteriores

El 12 de diciembre de 2026 se corrigió la validación de versiones en los servicios heredados doctor-campo (revisión 113) y doctor-gestion (revisión 148). El validador anterior aceptaba únicamente cuatro grupos numéricos, como 1.0.0.28, y rechazaba 1.29 tanto en GitHub como en el respaldo de configuración.

El módulo acepta de dos a cuatro grupos numéricos y mantiene la validación del código Android, checksum y URL exacta del release. La respuesta HTTP androidUpdate se comprobó antes (ok=false) y después (ok=true, versionName=1.29, versionCode=59, SHA-256 coincidente).

Es una corrección de compatibilidad para que los clientes ya instalados puedan descubrir la actualización. La APK 1.29 mantiene su transporte PostgREST directo. No se cambió el archivo APK ni su manifiesto, y se conservaron las políticas de autenticación de los servicios existentes.
