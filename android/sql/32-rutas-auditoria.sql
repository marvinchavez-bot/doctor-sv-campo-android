CREATE OR REPLACE FUNCTION doctor_v2.filtrar_bitacora50()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
 IF (NEW.tabla='rutas' AND NEW.movimiento IN('EDITAR_SITIOS_RUTA','ELIMINAR_RUTA_ADMIN')) OR (NEW.tabla='accesos' AND NEW.movimiento='INICIO_SESION') OR NEW.tabla IN('jornadas','permisos','permiso_adjuntos','incidencias','incidencia_mensajes','incidencia_adjuntos','incidencia_mensaje_adjuntos','tracking_sesiones') OR (NEW.tabla='ruta_sitios' AND NEW.movimiento='UPDATE' AND NEW.nuevo->>'visitado_en' IS NOT NULL AND NEW.nuevo->'visitado_en' IS DISTINCT FROM NEW.anterior->'visitado_en') THEN RETURN NEW;END IF;
 RETURN NULL;
END $function$
