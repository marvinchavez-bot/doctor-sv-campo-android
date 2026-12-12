CREATE OR REPLACE FUNCTION public.archivo_diario_incidente_consultar(p_token text,p_folio text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $f$
DECLARE a record;r jsonb;
BEGIN
 SELECT * INTO a FROM doctor_private.actor_v30(p_token);
 IF length(coalesce(p_folio,'')) NOT BETWEEN 1 AND 120 THEN RAISE EXCEPTION 'Folio inválido';END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(t)),'[]') INTO r FROM(
 SELECT b.id,b.drive_file_id,b.sha256,b.created_at,jsonb_agg(i.clave) claves,
 coalesce(jsonb_agg(i.clave) FILTER(WHERE i.estado='PURGADO'),'[]') claves_purgadas
 FROM doctor_v2.archivo_diario_items i JOIN doctor_v2.archivo_diario_lotes b ON b.id=i.lote_id
 WHERE i.tipo='INCIDENCIAS' AND i.clave=p_folio AND i.estado IN('PENDIENTE','PURGADO') AND b.verificado_en IS NOT NULL
 AND(a.rol IN('admin','monitoreo') OR i.usuario_id=a.usuario_id OR a.rol='supervisor' AND EXISTS(SELECT FROM doctor_v2.personal p WHERE p.id=i.usuario_id AND p.supervisor_id=a.usuario_id))
 GROUP BY b.id ORDER BY b.created_at DESC LIMIT 10)t;
 RETURN jsonb_build_object('rol',a.rol,'archivos',r,'puede_haber_mas',false);
END $f$;
REVOKE ALL ON FUNCTION public.archivo_diario_incidente_consultar(text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.archivo_diario_incidente_consultar(text,text) TO anon,authenticated;
