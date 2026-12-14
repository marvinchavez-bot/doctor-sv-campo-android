CREATE OR REPLACE FUNCTION doctor_v2.etiquetas_formulario_p5(f jsonb) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $fn$
BEGIN
 IF jsonb_typeof(f->'Respuestas')='object' AND jsonb_typeof(f->'_etiquetas')='object' AND NOT EXISTS(SELECT FROM jsonb_object_keys(f->'Respuestas') k WHERE NOT(f->'_etiquetas' ? k)) THEN RETURN (f->'_etiquetas')||'{"reason":"Motivo de incidencia","reporter":"Reportado por","dep":"Departamento","site":"Sucursal","supervisor":"Supervisor","date":"Fecha","time":"Hora","email":"Correo de contacto"}'::jsonb;END IF;
 RETURN (WITH candidatos AS(
 SELECT q,1 prioridad FROM doctor_v2.formularios_config c CROSS JOIN LATERAL jsonb_array_elements(c.campos)q WHERE c.tipo=coalesce(f->>'Servicio',f->>'_serviceType')
 UNION ALL SELECT q,2 FROM doctor_v2.formularios_adicionales c CROSS JOIN LATERAL jsonb_array_elements(c.campos)q WHERE c.id::text=f->>'_serviceId'
 UNION ALL SELECT q,3 FROM(SELECT r.campos FROM doctor_v2.formularios_respuestas r WHERE r.formulario_id::text=f->>'_serviceId' AND r.version::text=f->>'_serviceVersion' ORDER BY r.creado_en DESC LIMIT 1)c CROSS JOIN LATERAL jsonb_array_elements(c.campos)q)
 SELECT coalesce((SELECT jsonb_object_agg(q->>'id',q->>'etiqueta' ORDER BY prioridad) FROM candidatos WHERE q->>'id' IS NOT NULL AND q->>'etiqueta' IS NOT NULL),'{}')
 ||CASE WHEN jsonb_typeof(f->'_etiquetas')='object' THEN f->'_etiquetas' ELSE '{}'::jsonb END
 ||'{"reason":"Motivo de incidencia","reporter":"Reportado por","dep":"Departamento","site":"Sucursal","supervisor":"Supervisor","date":"Fecha","time":"Hora","email":"Correo de contacto"}'::jsonb);
END $fn$;
CREATE INDEX IF NOT EXISTS formularios_respuestas_texto_version_p5 ON doctor_v2.formularios_respuestas((formulario_id::text),(version::text),creado_en DESC);
