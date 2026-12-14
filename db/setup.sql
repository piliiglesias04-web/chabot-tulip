-- OPCIONAL (endurecimiento). La app crea sus tablas sola al cargar el Excel en /admin. Ejecutar esto solo para crear el rol de solo lectura "lector" (y usar su cadena en DATABASE_URL_RO).
create table if not exists vehiculos (
  cantidad integer, cuenta_comercial text, cuenta_destinataria text, pais text, vin text,
  modelo text, version text, pfg text, orden_comercial text, color_mno text, color_criterio text,
  opciones text, tapizado text, fecha_lanzamiento date, fecha_prevision_fabricacion date,
  fecha_fabricacion date, fecha_disponibilidad_comercial date, fecha_facturacion date,
  fecha_despacho date, fecha_salida_cle date, fecha_llegada_pais date, fecha_patentamiento date,
  ident_pji text, numero_motor text
);
create index if not exists vehiculos_vin_idx on vehiculos (vin);
create index if not exists vehiculos_pais_idx on vehiculos (pais);
create table if not exists uso (dia date primary key, n integer not null default 0);
alter table vehiculos enable row level security;
alter table uso enable row level security;

-- Rol de solo lectura: solo puede hacer SELECT sobre vehiculos.
do $$ begin
  if not exists (select from pg_roles where rolname = 'lector') then
    create role lector login password 'CAMBIAR_ESTA_CLAVE';
  end if;
end $$;
grant usage on schema public to lector;
grant select on vehiculos to lector;
revoke all on uso from lector;
create policy "lector ve vehiculos" on vehiculos for select to lector using (true);
