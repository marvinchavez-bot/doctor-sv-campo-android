DROP TRIGGER IF EXISTS etiquetas_incidencia_p5 ON doctor_v2.incidencias;
DROP FUNCTION IF EXISTS doctor_v2.etiquetas_incidencia_p5();
CREATE OR REPLACE FUNCTION doctor_v2.snapshot_preguntas_p5() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $f$
DECLARE fuente jsonb;tipo text;
BEGIN
 SELECT s.tipo INTO tipo FROM doctor_v2.sucursales s WHERE s.id=NEW.sucursal_id;
 fuente:=coalesce(NEW.formulario,'{}')||jsonb_build_object('_serviceType',coalesce(NEW.formulario->>'_serviceType',tipo));
 IF TG_OP='INSERT' OR NEW.formulario->>'_serviceId' IS DISTINCT FROM OLD.formulario->>'_serviceId' OR NEW.formulario->>'_serviceVersion' IS DISTINCT FROM OLD.formulario->>'_serviceVersion' THEN
 NEW.formulario:=coalesce(NEW.formulario,'{}')||jsonb_build_object('_etiquetas',doctor_v2.etiquetas_formulario_p5(fuente-'_etiquetas'));
 ELSIF NEW.formulario->'_etiquetas' IS NULL THEN
 NEW.formulario:=coalesce(NEW.formulario,'{}')||jsonb_build_object('_etiquetas',doctor_v2.etiquetas_formulario_p5(fuente));
 END IF;
 RETURN NEW;
END $f$;
