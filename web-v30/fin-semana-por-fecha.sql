CREATE OR REPLACE FUNCTION public.panel_fin_semana_fecha(p_token text,p_sabado date) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $f$
DECLARE a record;r jsonb;
BEGIN
 SELECT * INTO a FROM doctor_private.actor_v30(p_token);
 IF a.rol NOT IN('admin','monitoreo','supervisor') OR p_sabado IS NULL OR extract(isodow FROM p_sabado)<>6 THEN RAISE EXCEPTION 'Selecciona el sábado del fin de semana';END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('usuario_id',x.usuario_id,'fecha',x.fecha,'duracion',x.duracion)),'[]') INTO r
 FROM doctor_v2.programacion_fin_semana x JOIN doctor_v2.personal p ON p.id=x.usuario_id
 WHERE x.fecha IN(p_sabado,p_sabado+1) AND(a.rol IN('admin','monitoreo') OR p.id=a.usuario_id OR p.supervisor_id=a.usuario_id);
 RETURN jsonb_build_object('sabado',p_sabado,'domingo',p_sabado+1,'programacion',r);
END $f$;
REVOKE ALL ON FUNCTION public.panel_fin_semana_fecha(text,date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.panel_fin_semana_fecha(text,date) TO anon,authenticated;
NOTIFY pgrst,'reload schema';
