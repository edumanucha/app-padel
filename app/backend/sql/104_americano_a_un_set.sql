-- =========================================================
-- 104 · Americano a 1 set (2026-12-18)
-- =========================================================
-- Pedido del usuario tras probar /pruebas-liga-sets: parejas fijas (de 4 a 8),
-- sin canchas; se cargan los partidos que se jugaron (quiénes y cómo salió el
-- set) y la tabla cuenta sets ganados. Al final, tarjeta del campeón.
--
-- Formato nuevo 'americano_sets'. Cada partido se guarda como una ronda de un
-- solo partido (así no cambian las tablas de 071_torneos.sql). Funciones:
--   crear_torneo            -> acepta 'americano_sets' con 8 a 16 jugadores (pares)
--   cargar_resultado_torneo -> en 'americano_sets' valida el set (6-0..6-4, 7-5, 7-6)
--   agregar_partido_torneo  -> nuevo: agrega un partido ya jugado con su set
--   quitar_partido_torneo   -> nuevo: borra un partido cargado por error
-- Se puede correr más de una vez.

-- 1) El formato nuevo
alter table public.torneos drop constraint if exists torneos_formato_check;
alter table public.torneos add constraint torneos_formato_check
  check (formato in ('americano', 'mexicano', 'liga', 'eliminacion', 'americano_sets'));

-- Un set válido: 6-0 a 6-4, 7-5 o 7-6 (en cualquier orden).
create or replace function public.set_padel_valido(p_a integer, p_b integer)
returns boolean
language sql
immutable
as $$
  select p_a is not null and p_b is not null and (
    (greatest(p_a, p_b) = 6 and least(p_a, p_b) between 0 and 4)
    or (greatest(p_a, p_b) = 7 and least(p_a, p_b) in (5, 6))
  );
$$;

-- 2) Crear: igual que en 071, más 'americano_sets' (parejas fijas, 4 a 8)
create or replace function public.crear_torneo(
  p_nombre text,
  p_formato text,
  p_puntos integer,
  p_canchas integer,
  p_total_rondas integer,
  p_pv integer,
  p_pe integer,
  p_participantes jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_n integer;
  v_item jsonb;
  v_idx integer := 0;
  v_jugador uuid;
begin
  if auth.uid() is null then raise exception 'no_autenticado'; end if;
  if char_length(btrim(coalesce(p_nombre, ''))) not between 2 and 60 then raise exception 'nombre_invalido'; end if;
  if p_formato not in ('americano', 'mexicano', 'liga', 'eliminacion', 'americano_sets') then raise exception 'formato_invalido'; end if;
  if p_puntos not between 8 and 99 or p_canchas not between 1 and 4 then raise exception 'config_invalida'; end if;
  if jsonb_typeof(p_participantes) <> 'array' then raise exception 'participantes_invalidos'; end if;

  v_n := jsonb_array_length(p_participantes);
  if p_formato = 'americano_sets' then
    if v_n not in (8, 10, 12, 14, 16) then raise exception 'cantidad_invalida'; end if;
  elsif v_n not in (8, 12, 16) then
    raise exception 'cantidad_invalida';
  end if;
  if (select count(*) from public.torneos where organizador_id = auth.uid() and estado = 'en_juego') >= 20 then
    raise exception 'limite_torneos';
  end if;

  insert into public.torneos (organizador_id, nombre, formato, puntos_partido, canchas, total_rondas, puntos_victoria, puntos_empate)
  values (auth.uid(), btrim(p_nombre), p_formato, p_puntos, p_canchas, p_total_rondas, coalesce(p_pv, 3), coalesce(p_pe, 1))
  returning id into v_id;

  for v_item in select * from jsonb_array_elements(p_participantes) loop
    if char_length(btrim(coalesce(v_item ->> 'nombre', ''))) not between 1 and 40 then raise exception 'nombre_participante_invalido'; end if;
    v_jugador := nullif(v_item ->> 'jugador_id', '')::uuid;
    if v_jugador is not null and not exists (select 1 from public.perfiles where id = v_jugador and activo = true) then
      raise exception 'jugador_invalido';
    end if;
    insert into public.torneo_participantes (torneo_id, jugador_id, nombre, orden, pareja)
    values (
      v_id, v_jugador, btrim(v_item ->> 'nombre'), v_idx,
      case when p_formato in ('liga', 'eliminacion', 'americano_sets') then v_idx / 2 else null end
    );
    v_idx := v_idx + 1;
  end loop;

  return jsonb_build_object(
    'id', v_id,
    'participantes', (
      select jsonb_agg(jsonb_build_object('id', p.id, 'nombre', p.nombre, 'orden', p.orden, 'pareja', p.pareja) order by p.orden)
      from public.torneo_participantes p where p.torneo_id = v_id
    )
  );
end;
$$;

-- 3) Cargar/corregir un resultado: en 'americano_sets' tiene que ser un set válido
create or replace function public.cargar_resultado_torneo(p_partido uuid, p_pts_a integer, p_pts_b integer)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_puntos integer;
  v_formato text;
begin
  select t.puntos_partido, t.formato into v_puntos, v_formato
  from public.torneo_partidos m
  join public.torneos t on t.id = m.torneo_id
  where m.id = p_partido and t.organizador_id = auth.uid() and t.estado = 'en_juego';
  if v_puntos is null then raise exception 'solo_organizador'; end if;
  if v_formato = 'americano_sets' then
    if not public.set_padel_valido(p_pts_a, p_pts_b) then raise exception 'set_invalido'; end if;
  elsif p_pts_a is null or p_pts_b is null or p_pts_a < 0 or p_pts_b < 0 or p_pts_a + p_pts_b <> v_puntos then
    raise exception 'resultado_invalido';
  end if;
  update public.torneo_partidos set pts_a = p_pts_a, pts_b = p_pts_b where id = p_partido;
end;
$$;

-- 4) Agregar un partido jugado (americano a 1 set). p_a / p_b: id de pareja ("e0", "e1"...).
create or replace function public.agregar_partido_torneo(p_torneo uuid, p_a text, p_b text, p_ga integer, p_gb integer)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_parejas integer;
  v_numero integer;
  v_ronda uuid;
  v_partido uuid;
begin
  if not exists (
    select 1 from public.torneos
    where id = p_torneo and organizador_id = auth.uid() and estado = 'en_juego' and formato = 'americano_sets'
  ) then
    raise exception 'solo_organizador';
  end if;
  select count(distinct pareja) into v_parejas from public.torneo_participantes where torneo_id = p_torneo;
  if p_a is null or p_b is null or p_a = p_b
     or p_a !~ '^e[0-9]+$' or p_b !~ '^e[0-9]+$'
     or substr(p_a, 2)::integer >= v_parejas or substr(p_b, 2)::integer >= v_parejas then
    raise exception 'parejas_invalidas';
  end if;
  if not public.set_padel_valido(p_ga, p_gb) then raise exception 'set_invalido'; end if;
  if (select count(*) from public.torneo_rondas where torneo_id = p_torneo) >= 60 then raise exception 'demasiados_partidos'; end if;

  -- Bloquea el torneo para que dos cargas a la vez no choquen con el número.
  perform 1 from public.torneos where id = p_torneo for update;
  select coalesce(max(numero), 0) + 1 into v_numero from public.torneo_rondas where torneo_id = p_torneo;
  insert into public.torneo_rondas (torneo_id, numero) values (p_torneo, v_numero) returning id into v_ronda;
  insert into public.torneo_partidos (ronda_id, torneo_id, cancha, a, b, pts_a, pts_b)
  values (v_ronda, p_torneo, 1, array[p_a], array[p_b], p_ga, p_gb)
  returning id into v_partido;
  return v_partido;
end;
$$;

-- 5) Quitar un partido cargado por error (americano a 1 set, en juego)
create or replace function public.quitar_partido_torneo(p_partido uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ronda uuid;
begin
  select m.ronda_id into v_ronda
  from public.torneo_partidos m
  join public.torneos t on t.id = m.torneo_id
  where m.id = p_partido and t.organizador_id = auth.uid() and t.estado = 'en_juego' and t.formato = 'americano_sets';
  if v_ronda is null then raise exception 'solo_organizador'; end if;
  delete from public.torneo_rondas where id = v_ronda; -- borra el partido en cascada
end;
$$;

-- 6) Permisos: solo usuarios con sesión
do $$
declare f text;
begin
  foreach f in array array[
    'crear_torneo(text, text, integer, integer, integer, integer, integer, jsonb)',
    'cargar_resultado_torneo(uuid, integer, integer)',
    'agregar_partido_torneo(uuid, text, text, integer, integer)',
    'quitar_partido_torneo(uuid)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;

-- Verificación: debería dar las 4 funciones
select proname from pg_proc
where pronamespace = 'public'::regnamespace
  and proname in ('set_padel_valido', 'crear_torneo', 'agregar_partido_torneo', 'quitar_partido_torneo')
order by proname;
