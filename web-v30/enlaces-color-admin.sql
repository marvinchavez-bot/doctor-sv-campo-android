ALTER TABLE doctor_v2.formularios_enlaces ADD COLUMN IF NOT EXISTS color text NOT NULL DEFAULT '#2563eb' CHECK(color ~ '^#[0-9a-fA-F]{6}$');
CREATE OR REPLACE FUNCTION public.formularios_enlaces_operar(p_token text, p_accion text, p_datos jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE a record;r jsonb;
BEGIN
 SELECT * INTO a FROM doctor_private.actor_v30(p_token);
 IF p_accion='listar' THEN
 SELECT coalesce(jsonb_agg(to_jsonb(f) ORDER BY orden,titulo),'[]') INTO r FROM doctor_v2.formularios_enlaces f WHERE f.activo OR a.rol='admin';RETURN r;
 END IF;
 IF a.rol<>'admin' THEN RAISE EXCEPTION 'Solo Admin administra enlaces externos';END IF;
 IF p_accion='eliminar' THEN
 UPDATE doctor_v2.formularios_enlaces SET activo=false,actualizado_en=clock_timestamp() WHERE id=(p_datos->>'id')::uuid RETURNING to_jsonb(formularios_enlaces.*) INTO r;
 IF NOT FOUND THEN RAISE EXCEPTION 'Enlace no encontrado';END IF;RETURN r;END IF;
 IF p_accion<>'guardar' THEN RAISE EXCEPTION 'Acción de enlaces desconocida';END IF;
 INSERT INTO doctor_v2.formularios_enlaces(id,titulo,url_externa,icono,color,activo,orden,creado_por)
 VALUES(coalesce((p_datos->>'id')::uuid,gen_random_uuid()),btrim(p_datos->>'titulo'),btrim(p_datos->>'url_externa'),coalesce(p_datos->>'icono','external-link'),coalesce(p_datos->>'color','#2563eb'),coalesce((p_datos->>'activo')::boolean,true),coalesce((p_datos->>'orden')::integer,0),a.usuario_id)
 ON CONFLICT(id) DO UPDATE SET titulo=excluded.titulo,url_externa=excluded.url_externa,icono=excluded.icono,color=CASE WHEN p_datos?'color' THEN excluded.color ELSE formularios_enlaces.color END,activo=excluded.activo,orden=excluded.orden,actualizado_en=clock_timestamp()
 RETURNING to_jsonb(formularios_enlaces.*) INTO r;RETURN r;
END $function$
;
NOTIFY pgrst,'reload schema';
