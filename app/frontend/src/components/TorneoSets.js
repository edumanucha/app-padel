"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { armarLiga, setValido } from "@/lib/torneos";
import { nombrePar, tablaDe, mensajeError } from "@/lib/torneosApp";
import { fuentesDeLaApp, compartirCanvas } from "@/lib/tarjetaResultado";
import { dibujarTarjetaCampeon, FORMATOS_TARJETA_TORNEO } from "@/lib/tarjetaTorneo";

// Americano a 1 set dentro de un torneo real (2026-12-18, aprobado por el
// usuario en /pruebas-liga-sets). Parejas fijas; el organizador agrega cada
// partido ya jugado (quiénes y cómo salió el set) y puede quitarlo si se
// equivocó. La tabla cuenta sets ganados y al terminar se comparte la tarjeta
// del campeón que dice "Americano". Base: 104_americano_a_un_set.sql.

function Chips({ opciones, valor, onCambiar, etiqueta }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">{etiqueta}</span>
      <div className="flex flex-wrap gap-1.5">
        {opciones.map(([v, texto]) => (
          <button
            key={v}
            type="button"
            onClick={() => onCambiar(v)}
            className={`text-sm font-semibold px-3 py-1.5 rounded-[6px] border cursor-pointer ${valor === v ? "bg-ink text-bg border-ink" : "border-ink/15"}`}
          >
            {texto}
          </button>
        ))}
      </div>
    </div>
  );
}

// El próximo cruce sugerido: el de todos contra todos que menos se jugó.
function cruceSugerido(m) {
  const cruces = armarLiga(m.equipos, 99).flatMap((r) => r.partidos.map((p) => [p.a[0], p.b[0]]));
  const clave = (a, b) => [a, b].sort().join("|");
  const veces = new Map();
  for (const r of m.rondas) for (const p of r.partidos) veces.set(clave(p.a[0], p.b[0]), (veces.get(clave(p.a[0], p.b[0])) ?? 0) + 1);
  let mejor = cruces[0];
  for (const c of cruces) if ((veces.get(clave(...c)) ?? 0) < (veces.get(clave(...mejor)) ?? 0)) mejor = c;
  return mejor ?? [m.equipos[0]?.id, m.equipos[1]?.id];
}

export default function TorneoSets({ m, torneoId, organizador, cargar, setError }) {
  const t = m.torneo;
  const terminado = t.estado === "terminado";
  const partidos = m.rondas.flatMap((r) => r.partidos);
  const filas = tablaDe(m);
  const sugerido = useMemo(() => cruceSugerido(m), [m]);

  const [elegidos, setElegidos] = useState(null); // [a, b] elegidos a mano; null = el sugerido
  const [ga, setGa] = useState("");
  const [gb, setGb] = useState("");
  const [trabajando, setTrabajando] = useState(false);
  const [aQuitar, setAQuitar] = useState(null);
  const [confirmarFin, setConfirmarFin] = useState(false);
  const [formato, setFormato] = useState("feed");
  const [fuentes, setFuentes] = useState(null);
  const [aviso, setAviso] = useState("");
  const tarjetaRef = useRef(null);

  const [a, b] = elegidos ?? sugerido;
  const nA = ga === "" ? null : Number(ga);
  const nB = gb === "" ? null : Number(gb);
  const completo = nA != null && nB != null;
  const mismaPareja = a === b;
  const valido = completo && !mismaPareja && setValido(nA, nB);

  useEffect(() => {
    if (terminado) fuentesDeLaApp().then(setFuentes);
  }, [terminado]);

  useEffect(() => {
    if (!terminado || !fuentes || !tarjetaRef.current || !filas.length) return;
    const { w, h } = FORMATOS_TARJETA_TORNEO[formato];
    const c = tarjetaRef.current;
    c.width = w;
    c.height = h;
    dibujarTarjetaCampeon(
      c.getContext("2d"),
      { nombre: t.nombre, etiqueta: "Americano", subtitulo: "A 1 set", campeon: filas[0].nombre, filas, fecha: new Date(t.creado_en ?? Date.now()) },
      fuentes,
      formato
    );
  });

  async function agregar() {
    if (!valido) return;
    setError("");
    setTrabajando(true);
    const { error } = await supabase.rpc("agregar_partido_torneo", { p_torneo: torneoId, p_a: a, p_b: b, p_ga: nA, p_gb: nB });
    setTrabajando(false);
    if (error) {
      setError(mensajeError(error));
      return;
    }
    setGa("");
    setGb("");
    setElegidos(null);
    cargar();
  }

  async function quitar(partido) {
    setError("");
    const { error } = await supabase.rpc("quitar_partido_torneo", { p_partido: partido.id });
    setAQuitar(null);
    if (error) {
      setError(mensajeError(error));
      return;
    }
    cargar();
  }

  async function terminar() {
    setError("");
    setTrabajando(true);
    const { error } = await supabase.rpc("terminar_torneo", { p_torneo: torneoId });
    setTrabajando(false);
    if (error) {
      setError(mensajeError(error));
      return;
    }
    cargar();
  }

  async function compartir() {
    setAviso("");
    const r = await compartirCanvas(tarjetaRef.current, "padelito-americano.png");
    if (r === "descargado") setAviso("Este navegador no deja compartir directo: se descargó la imagen.");
  }

  const selector = (valor, lado) => (
    <select
      value={valor}
      onChange={(e) => setElegidos(lado === 0 ? [e.target.value, b] : [a, e.target.value])}
      aria-label={lado === 0 ? "Primera pareja" : "Segunda pareja"}
      className="min-w-0 w-full font-semibold bg-bg border border-ink/20 rounded-[6px] px-2 py-1.5"
    >
      {m.equipos.map((e) => (
        <option key={e.id} value={e.id}>
          {e.nombre}
        </option>
      ))}
    </select>
  );

  const games = (valor, setValor, quien) => (
    <input
      type="text"
      inputMode="numeric"
      value={valor}
      onChange={(e) => setValor(e.target.value.replace(/\D/g, "").slice(0, 1))}
      aria-label={`Games de ${quien}`}
      className="font-numero font-bold text-2xl text-center rounded-[6px] border border-ink py-1 bg-bg w-full"
    />
  );

  return (
    <>
      {terminado && filas.length > 0 && (
        <div className="flex flex-col gap-3">
          <div className="rounded-[8px] bg-accent text-accent-ink p-4 flex flex-col gap-1">
            <span className="text-[10.5px] font-bold uppercase tracking-[0.12em]">Terminó el americano · Campeones</span>
            <span className="font-titulo font-black uppercase text-[2.4rem] leading-[0.9]">{filas[0].nombre}</span>
          </div>
          <Chips etiqueta="Formato de la tarjeta" valor={formato} onCambiar={setFormato} opciones={[["feed", "Publicación"], ["historia", "Historia"]]} />
          <canvas ref={tarjetaRef} className="w-full h-auto rounded-[8px]" />
          <button type="button" onClick={compartir} className="rounded-[6px] bg-accent text-accent-ink font-titulo font-black uppercase text-xl py-2.5 cursor-pointer">
            Compartir campeones
          </button>
          {aviso && <p className="text-xs text-muted">{aviso}</p>}
        </div>
      )}

      {!terminado && organizador && (
        <div className={`rounded-[8px] border p-3 flex flex-col gap-2 ${completo && !valido ? "border-[#dc2626]" : "border-ink/15"}`}>
          <span className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">Partido {partidos.length + 1} · ¿cómo salió?</span>
          <div className="grid grid-cols-[1fr_3.5rem] items-center gap-3">
            {selector(a, 0)}
            {games(ga, setGa, nombrePar(m, [a]))}
          </div>
          <div className="grid grid-cols-[1fr_3.5rem] items-center gap-3">
            {selector(b, 1)}
            {games(gb, setGb, nombrePar(m, [b]))}
          </div>
          {mismaPareja && <span className="text-xs text-[#dc2626]">Elegí dos parejas distintas.</span>}
          {!mismaPareja && completo && !valido && <span className="text-xs text-[#dc2626]">Un set termina 6-0 a 6-4, 7-5 o 7-6.</span>}
          <button
            type="button"
            onClick={agregar}
            disabled={!valido || trabajando}
            className="rounded-[6px] bg-ink text-bg font-semibold py-2 cursor-pointer disabled:opacity-40"
          >
            {trabajando ? "Guardando…" : "Guardar partido"}
          </button>
        </div>
      )}
      {!terminado && !organizador && <p className="text-xs text-muted">Los partidos los carga quien organiza el torneo. Esta pantalla se actualiza sola.</p>}

      <div className="flex flex-col">
        <div className="grid grid-cols-[1.4rem_1fr_2rem_2rem_3.6rem_2.6rem] items-center gap-2 pb-1.5 border-b-2 border-ink text-[10.5px] font-bold uppercase tracking-[0.08em] text-muted">
          <span>#</span>
          <span>Tabla</span>
          <span className="text-right">PJ</span>
          <span className="text-right">Sets</span>
          <span className="text-right">Games</span>
          <span className="text-right">Dif</span>
        </div>
        {filas.map((f, i) => (
          <div key={f.id} className="grid grid-cols-[1.4rem_1fr_2rem_2rem_3.6rem_2.6rem] items-center gap-2 py-2.5 border-b border-ink/10">
            <span className="font-numero font-bold text-sm text-muted">{i + 1}</span>
            <span className="font-semibold truncate">{f.nombre}</span>
            <span className="text-right text-sm">{f.pj}</span>
            <span className="text-right font-numero font-bold">{f.pg}</span>
            <span className="text-right text-sm text-muted">
              {f.gf}-{f.gc}
            </span>
            <span className="text-right text-sm">{f.dif > 0 ? `+${f.dif}` : f.dif}</span>
          </div>
        ))}
        <p className="text-xs text-muted pt-2">Ordena por sets ganados. Si empatan, desempata la diferencia de games y después los games a favor.</p>
      </div>

      {partidos.length > 0 && (
        <div className="flex flex-col">
          <span className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted pb-1.5 border-b-2 border-ink">Partidos jugados ({partidos.length})</span>
          {[...partidos].reverse().map((p, i) => (
            <div key={p.id} className="flex items-center justify-between gap-3 py-2.5 border-b border-ink/10 text-sm">
              <span className="min-w-0">
                <span className="text-xs text-muted block">Partido {partidos.length - i}</span>
                <span className="font-semibold">
                  {nombrePar(m, p.a)} vs. {nombrePar(m, p.b)}
                </span>
              </span>
              <span className="flex items-center gap-2 flex-shrink-0">
                <span className="font-numero font-bold">
                  {p.ptsA}-{p.ptsB}
                </span>
                {organizador &&
                  !terminado &&
                  (aQuitar === p.id ? (
                    <button type="button" onClick={() => quitar(p)} className="text-xs font-bold text-[#dc2626] px-2 py-1 rounded-[6px] border border-[#dc2626] cursor-pointer">
                      Sí, quitar
                    </button>
                  ) : (
                    <button type="button" onClick={() => setAQuitar(p.id)} aria-label={`Quitar el partido ${partidos.length - i}`} className="text-xs font-semibold text-muted px-2 py-1 cursor-pointer">
                      Quitar
                    </button>
                  ))}
              </span>
            </div>
          ))}
        </div>
      )}

      {!terminado && organizador && (
        <button
          type="button"
          onClick={() => (confirmarFin ? terminar() : setConfirmarFin(true))}
          disabled={partidos.length === 0 || trabajando}
          className="rounded-[6px] bg-accent text-accent-ink font-titulo font-black uppercase text-xl py-2.5 cursor-pointer disabled:opacity-50"
        >
          {confirmarFin ? "Sí, terminar" : "Terminar americano"}
        </button>
      )}
      {!terminado && organizador && confirmarFin && (
        <p className="text-xs text-muted -mt-3">
          Después de terminar no se pueden cargar más partidos.{" "}
          <button type="button" onClick={() => setConfirmarFin(false)} className="underline font-semibold cursor-pointer">
            Seguir cargando
          </button>
        </p>
      )}
    </>
  );
}
