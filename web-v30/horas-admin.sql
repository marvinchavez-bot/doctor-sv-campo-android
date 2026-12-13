CREATE OR REPLACE FUNCTION doctor_v2.resumen_jornadas(p_clave text, p_datos jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE a record; desde date; hasta date; resultado jsonb;
BEGIN
 SELECT * INTO a FROM doctor_v2.contexto_sesion(p_clave,'resumen_jornadas');
 IF NOT FOUND OR a.rol IS DISTINCT FROM 'admin' THEN RAISE EXCEPTION 'No tienes acceso al reporte de jornadas'; END IF;
 desde:=coalesce(nullif(p_datos->>'from','')::date,(statement_timestamp() AT TIME ZONE 'America/El_Salvador')::date);
 hasta:=coalesce(nullif(p_datos->>'to','')::date,desde);
 IF hasta<desde OR hasta-desde>92 THEN RAISE EXCEPTION 'Selecciona un periodo de hasta 93 días'; END IF;
 WITH origen AS (
 SELECT j.id::text id,j.personal_id,j.fecha,j.inicio,j.inicio_almuerzo,j.fin_almuerzo,j.fin FROM doctor_v2.jornadas j
 UNION ALL
 SELECT j.id::text||':'||coalesce(x.numero::text,'2'),j.personal_id,j.fecha,x.inicio,x.inicio_almuerzo,x.fin_almuerzo,x.fin
 FROM doctor_v2.jornadas j CROSS JOIN LATERAL jsonb_to_recordset(coalesce(j.ubicaciones->'_jornadas_adicionales','[]')) AS x(numero integer,inicio timestamptz,inicio_almuerzo timestamptz,fin_almuerzo timestamptz,fin timestamptz)
 WHERE x.inicio IS NOT NULL
 ), marcas AS (
 SELECT j.*,p.nombres||' '||p.apellidos nombre,p.supervisor_id,
 CASE WHEN j.fin IS NOT NULL THEN j.fin WHEN j.fecha=(statement_timestamp() AT TIME ZONE 'America/El_Salvador')::date THEN statement_timestamp() ELSE NULL END corte,
 CASE WHEN j.inicio IS NULL OR j.fin<j.inicio OR (j.inicio_almuerzo IS NOT NULL AND j.inicio_almuerzo<j.inicio)
 OR (j.fin_almuerzo IS NOT NULL AND (j.inicio_almuerzo IS NULL OR j.fin_almuerzo<j.inicio_almuerzo))
 OR (j.fin IS NOT NULL AND coalesce(j.fin_almuerzo,j.inicio_almuerzo)>j.fin) THEN true ELSE false END inconsistente
 FROM origen j JOIN doctor_v2.personal p ON p.id=j.personal_id
 WHERE j.fecha BETWEEN desde AND hasta AND (a.rol IN ('admin','gerencia','monitoreo') OR p.supervisor_id=a.personal_id OR p.id=a.personal_id)
 AND (nullif(p_datos->>'person','') IS NULL OR j.personal_id=p_datos->>'person')
 ), tiempos AS (
 SELECT *,CASE WHEN NOT inconsistente AND corte IS NOT NULL THEN greatest(0,floor(extract(epoch FROM corte-inicio)))::bigint END total_segundos,
 CASE WHEN inicio_almuerzo IS NULL THEN 0 WHEN fin_almuerzo IS NOT NULL THEN greatest(0,floor(extract(epoch FROM fin_almuerzo-inicio_almuerzo)))::bigint
 WHEN fin IS NULL AND corte IS NOT NULL THEN greatest(0,floor(extract(epoch FROM corte-inicio_almuerzo)))::bigint ELSE NULL END almuerzo_segundos
 FROM marcas
 ), calculos AS (
 SELECT *,greatest(0,total_segundos-almuerzo_segundos) trabajado_segundos FROM tiempos
 ), por_dia AS (
 SELECT min(id) id,personal_id,fecha,max(nombre) nombre,max(supervisor_id) supervisor_id,min(inicio) inicio,min(inicio_almuerzo) inicio_almuerzo,min(fin_almuerzo) fin_almuerzo,
 CASE WHEN bool_and(fin IS NOT NULL) THEN max(fin) END fin,
 CASE WHEN count(corte)=count(*) THEN max(corte) END corte,
 bool_or(inconsistente) inconsistente,
 CASE WHEN count(total_segundos)=count(*) THEN sum(total_segundos)::bigint END total_segundos,
 CASE WHEN count(almuerzo_segundos)=count(*) THEN sum(almuerzo_segundos)::bigint END almuerzo_segundos,
 CASE WHEN count(total_segundos)=count(*) AND count(almuerzo_segundos)=count(*) THEN sum(trabajado_segundos)::bigint END trabajado_segundos,
 jsonb_agg(jsonb_build_object('id',id,'inicio',inicio,'inicio_almuerzo',inicio_almuerzo,'fin_almuerzo',fin_almuerzo,'fin',fin) ORDER BY inicio) sesiones
 FROM calculos GROUP BY personal_id,fecha
 )
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'date',fecha,'person',personal_id,'name',nombre,'supervisor',supervisor_id,
 'sessions',sesiones,'start',inicio,'lunchStart',inicio_almuerzo,'lunchEnd',fin_almuerzo,'end',fin,'cutoff',corte,
 'status',CASE WHEN inconsistente OR (fin IS NOT NULL AND almuerzo_segundos IS NULL) THEN 'REVISAR MARCACIONES' WHEN fin IS NOT NULL THEN 'FINALIZADA' WHEN corte IS NOT NULL THEN 'EN CURSO' ELSE 'SIN SALIDA' END,
 'elapsedSeconds',total_segundos,'lunchSeconds',almuerzo_segundos,
 'workedSeconds',CASE WHEN total_segundos IS NOT NULL AND almuerzo_segundos IS NOT NULL THEN trabajado_segundos END,
 'excessSeconds',CASE WHEN total_segundos IS NOT NULL AND almuerzo_segundos IS NOT NULL THEN greatest(0,trabajado_segundos-28800) END,
 'elapsedExcessSeconds',CASE WHEN total_segundos IS NOT NULL THEN greatest(0,total_segundos-28800) END
 ) ORDER BY fecha DESC,personal_id),'[]') INTO resultado FROM por_dia;
 RETURN jsonb_build_object('rows',resultado,'timezone','America/El_Salvador','thresholdSeconds',28800,'calculatedAt',statement_timestamp());
END $function$
;
CREATE OR REPLACE FUNCTION public.doctor_web_horas_admin(p_token text,p_desde date DEFAULT NULL,p_hasta date DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $f$
DECLARE a record;
BEGIN
 SELECT * INTO a FROM doctor_v2.actor_web_p4(p_token);
 IF a.rol IS DISTINCT FROM 'admin' THEN RAISE EXCEPTION 'Horas por jornada es exclusivo de Admin';END IF;
 RETURN doctor_v2.resumen_jornadas(encode(extensions.digest(convert_to(p_token,'UTF8'),'sha256'),'hex'),jsonb_build_object('from',p_desde,'to',p_hasta));
END $f$;
REVOKE ALL ON FUNCTION public.doctor_web_horas_admin(text,date,date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.doctor_web_horas_admin(text,date,date) TO anon,authenticated;
NOTIFY pgrst,'reload schema';
