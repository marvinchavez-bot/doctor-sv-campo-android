-- Aplicado 2026-12-14. Se corrigió ISBM15 de +89.1912738196284 a -89.1912738196284,
-- manteniendo latitud, radio e historial. El ajuste quedó en importacion y bitácora.
-- Protección para impedir futuras longitudes positivas o fuera de El Salvador.
ALTER TABLE doctor_v2.sucursales ADD CONSTRAINT sucursales_longitud_el_salvador
CHECK(longitud IS NULL OR longitud BETWEEN -90.3 AND -87.5) NOT VALID;
ALTER TABLE doctor_v2.sucursales VALIDATE CONSTRAINT sucursales_longitud_el_salvador;
