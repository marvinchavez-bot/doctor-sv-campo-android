-- Mantiene los metadatos autorizados de rutas nuevas incluso con caché nativa.
CREATE OR REPLACE FUNCTION public.doctor_apk_interfaz_datos(p_token text,p_accion text,p_datos jsonb DEFAULT '{}'::jsonb,p_catalogos boolean DEFAULT false) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $function$
DECLARE r jsonb;a record;
BEGIN
 SELECT * INTO a FROM doctor_v2.contexto_sesion(encode(extensions.digest(convert_to(p_token,'UTF8'),'sha256'),'hex'),'boot');
 r:=public.doctor_directo_operar('interfaz_datos',p_token,jsonb_build_object('p_accion',p_accion,'p_datos',p_datos));
 IF p_catalogos AND a.rol IN('admin','monitoreo','supervisor','visitador') AND NOT a.cambio_obligatorio THEN
  r:=r||jsonb_build_object('catalogo_servicios',public.doctor_directo_operar('ampliacion',p_token,jsonb_build_object('p_accion','serviciosCatalogo','p_datos','{}'::jsonb)));
  r:=r||jsonb_build_object('sitios_verificados',public.doctor_web_catalogo_sitios(p_token)->'rows');
 END IF;
 IF NOT p_catalogos THEN
  r:=r-ARRAY['formularios','catalogo_servicios','sitios_verificados'];
  -- La APK combina esta respuesta con su caché. Los datos de la ruta deben ganar.
  IF coalesce(jsonb_array_length(r->'rutas'),0)=0 THEN r:=r-ARRAY['sucursales','departamentos','servicios'];END IF;
 END IF;
 RETURN r;
END $function$;
NOTIFY pgrst,'reload schema';
