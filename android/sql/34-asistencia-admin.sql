CREATE OR REPLACE FUNCTION public.doctor_web_asistencia_admin(p_token text,p_personal text DEFAULT NULL,p_desde date DEFAULT NULL,p_hasta date DEFAULT NULL,p_jornada bigint DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $f$
DECLARE a record;
BEGIN
 SELECT * INTO a FROM doctor_v2.actor_web_p4(p_token);
 IF a.rol IS DISTINCT FROM 'admin' THEN RAISE EXCEPTION 'Asistencia y jornadas es exclusivo de Admin';END IF;
 RETURN public.doctor_web_jornadas(p_token,p_personal,p_desde,p_hasta,p_jornada);
END $f$;
REVOKE ALL ON FUNCTION public.doctor_web_asistencia_admin(text,text,date,date,bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.doctor_web_asistencia_admin(text,text,date,date,bigint) TO anon,authenticated;
NOTIFY pgrst,'reload schema';
