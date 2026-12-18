-- Ranking de diciembre con partidos de ejemplo (2026-12-18, pedido del
-- usuario: "no quiero que se vea vacío").
--
-- Juegan solo los jugadores de ejemplo (perfiles.es_demo, que la app muestra
-- con la marca "Ejemplo"); nunca participa nadie real. Es lo mismo que hace la
-- tarea diaria de 065/094 (3 partidos por día), pero para los días de
-- diciembre que quedaron sin partidos.
--
-- Se corre entero, una vez, en el SQL Editor de Supabase. Se puede volver a
-- correr: solo completa los días que tengan menos de 3 partidos de ejemplo.

-- 0) Diagnóstico: ¿anda la tarea diaria? ----------------------------------------------
select jobname, schedule, active from cron.job where jobname = 'partidos-demo-diarios';
select status, return_message, start_time
from cron.job_run_details
where jobid = (select jobid from cron.job where jobname = 'partidos-demo-diarios')
order by start_time desc
limit 5;

-- 1) Partidos de ejemplo en un día dado ----------------------------------------------
create or replace function public.generar_partidos_demo_dia(p_dia date, p_cantidad integer default 3)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ids uuid[];
  v_partido_id uuid;
  v_cancha_id uuid;
  v_cancha text;
  v_fecha timestamptz;
  v_inicio timestamptz := p_dia::timestamp at time zone 'America/Argentina/Buenos_Aires';
  v_sets_a integer[];
  v_sets_b integer[];
  v_ga integer;
  v_gb integer;
  v_sa integer;
  v_sb integer;
  v_ok integer := 0;
  i integer;
begin
  if (select count(*) from public.perfiles where es_demo and nombre <> 'Jugador eliminado') < 4 then
    return 0;
  end if;

  for i in 1..p_cantidad loop
    begin
      select array_agg(id) into v_ids
      from (select id from public.perfiles where es_demo and nombre <> 'Jugador eliminado' order by random() limit 4) sub;

      select id, nombre into v_cancha_id, v_cancha from public.canchas where provincia = 'mendoza' order by random() limit 1;

      -- Entre las 9 y las 23 h (hora Argentina) de ese día, nunca en el futuro.
      v_fecha := least(v_inicio + interval '9 hours' + random() * interval '14 hours', now() - interval '5 minutes');

      insert into public.partidos (organizador_id, fecha_hora, cancha, cancha_id, cantidad_jugadores, estado, es_adhoc)
      values (v_ids[1], v_fecha, coalesce(v_cancha, 'Cancha de prueba'), v_cancha_id, 4, 'jugado', true)
      returning id into v_partido_id;

      update public.partido_jugadores set equipo = 'A'
      where partido_id = v_partido_id and jugador_id = v_ids[1];

      insert into public.partido_jugadores (partido_id, jugador_id, equipo, estado)
      values
        (v_partido_id, v_ids[2], 'A', 'confirmado'),
        (v_partido_id, v_ids[3], 'B', 'confirmado'),
        (v_partido_id, v_ids[4], 'B', 'confirmado');

      v_sets_a := array[]::integer[];
      v_sets_b := array[]::integer[];
      v_sa := 0;
      v_sb := 0;
      while v_sa < 2 and v_sb < 2 loop
        v_ga := 6;
        v_gb := (array[0, 1, 2, 3, 4, 4, 3, 5, 6])[1 + floor(random() * 9)::int];
        if v_gb >= 5 then v_ga := 7; end if;
        if random() < 0.5 then
          v_sets_a := v_sets_a || v_ga; v_sets_b := v_sets_b || v_gb; v_sa := v_sa + 1;
        else
          v_sets_a := v_sets_a || v_gb; v_sets_b := v_sets_b || v_ga; v_sb := v_sb + 1;
        end if;
      end loop;

      -- finalizado = true dispara el trigger que suma los puntos de ranking.
      insert into public.resultados_partido (partido_id, estado, finalizado, ganador, created_at, updated_at)
      values (
        v_partido_id,
        jsonb_build_object(
          'setsA', to_jsonb(v_sets_a), 'setsB', to_jsonb(v_sets_b),
          'puntosA', 0, 'puntosB', 0, 'tiebreak', false, 'saque', 'A',
          'historial', '[]'::jsonb, 'pausado', false, 'finalizado', true,
          'ganador', case when v_sa > v_sb then 'A' else 'B' end
        ),
        true,
        case when v_sa > v_sb then 'A' else 'B' end,
        v_fecha,
        v_fecha + (60 + random() * 40) * interval '1 minute'
      );

      v_ok := v_ok + 1;
    exception when others then
      raise notice 'Partido demo % del % salteado: %', i, p_dia, sqlerrm;
    end;
  end loop;

  return v_ok;
end;
$$;

revoke all on function public.generar_partidos_demo_dia(date, integer) from public, anon, authenticated;

-- 2) Completar diciembre: cada día hasta hoy con al menos 3 partidos de ejemplo -------
do $$
declare
  v_dia date;
  v_hay integer;
  v_total integer := 0;
  v_hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
begin
  for v_dia in select generate_series(date '2026-12-01', v_hoy, interval '1 day')::date loop
    select count(*) into v_hay
    from public.partidos pa
    join public.perfiles pe on pe.id = pa.organizador_id
    where pe.es_demo
      and (pa.fecha_hora at time zone 'America/Argentina/Buenos_Aires')::date = v_dia;
    if v_hay < 3 then
      v_total := v_total + public.generar_partidos_demo_dia(v_dia, 3 - v_hay);
    end if;
  end loop;
  raise notice 'Partidos de ejemplo agregados en diciembre: %', v_total;
end;
$$;

-- 3) Que la tarea diaria siga andando -------------------------------------------------
select cron.unschedule('partidos-demo-diarios')
where exists (select 1 from cron.job where jobname = 'partidos-demo-diarios');
select cron.schedule('partidos-demo-diarios', '0 12 * * *', $$select public.generar_partidos_demo(3)$$);

-- 4) Control: partidos de ejemplo por día en diciembre (tiene que dar 3 o más cada día)
select (pa.fecha_hora at time zone 'America/Argentina/Buenos_Aires')::date as dia, count(*) as partidos
from public.partidos pa
join public.perfiles pe on pe.id = pa.organizador_id
where pe.es_demo and pa.fecha_hora >= timestamptz '2026-12-01 00:00 America/Argentina/Buenos_Aires'
group by 1
order by 1;
