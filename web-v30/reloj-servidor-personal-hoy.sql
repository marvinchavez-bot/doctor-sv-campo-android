CREATE OR REPLACE FUNCTION public.doctor_v2_interfaz_datos(p_clave text,p_accion text,p_datos jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path='' AS $f$
SELECT doctor_v2.proyectar_incidencias_p5(doctor_v2.interfaz_datos(p_clave,p_accion,p_datos))
||jsonb_build_object('_server_time',statement_timestamp(),'archivo_bridge',(SELECT bridge_url FROM doctor_v2.archivo_semanal_config_p3 WHERE id));
$f$;
