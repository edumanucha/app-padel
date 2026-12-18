"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import ElegirTarjeta from "@/components/ElegirTarjeta";
import { ANCHO_TARJETA, ALTO_TARJETA, tarjetasDisponibles, fuentesDeLaApp, compartirCanvas } from "@/lib/tarjetaResultado";

// Prueba (2026-12-18): al terminar el partido, elegir entre 5 tarjetas cuál
// compartir (pedido del usuario: "4 o 5 opciones y que puedas elegir cuál, o
// una de estadísticas"). Datos de ejemplo; no guarda nada. Cada tarjeta es el
// mismo canvas de 1080x1350 que se comparte.

const EJEMPLOS = [
  {
    id: "ganado3",
    nombre: "Ganado en 3 sets",
    datos: {
      parejaA: "Juli / Caro",
      parejaB: "Lu / Vale",
      setsA: [6, 3, 7],
      setsB: [4, 6, 5],
      ganador: "A",
      miEquipo: "A",
      minutos: 92,
      cancha: "Club del Parque",
      stats: {
        puntos_totales_a: 98, puntos_totales_b: 87,
        quiebres_conv_a: 4, quiebres_op_a: 9, quiebres_conv_b: 3, quiebres_op_b: 7,
        puntos_juego_conv_a: 12, puntos_juego_op_a: 16, puntos_juego_conv_b: 10, puntos_juego_op_b: 15,
        racha_max_a: 6, racha_max_b: 5, games_en_deuce: 5,
      },
    },
  },
  {
    id: "perdido2",
    nombre: "Perdido en 2 sets",
    datos: {
      parejaA: "Juli / Martín",
      parejaB: "Santi / Lu",
      setsA: [4, 5],
      setsB: [6, 7],
      ganador: "B",
      miEquipo: "A",
      minutos: 71,
      cancha: "Club del Parque",
      stats: {
        puntos_totales_a: 61, puntos_totales_b: 72,
        quiebres_conv_a: 1, quiebres_op_a: 4, quiebres_conv_b: 3, quiebres_op_b: 6,
        puntos_juego_conv_a: 8, puntos_juego_op_a: 12, puntos_juego_conv_b: 11, puntos_juego_op_b: 13,
        racha_max_a: 4, racha_max_b: 7, games_en_deuce: 3,
      },
    },
  },
  {
    id: "paliza",
    nombre: "Ganado 6-0 6-1",
    datos: {
      parejaA: "Caro / Vale",
      parejaB: "Nico / Lucas",
      setsA: [6, 6],
      setsB: [0, 1],
      ganador: "A",
      miEquipo: "A",
      minutos: 48,
      cancha: null,
      stats: {
        puntos_totales_a: 57, puntos_totales_b: 22,
        quiebres_conv_a: 5, quiebres_op_a: 6, quiebres_conv_b: 0, quiebres_op_b: 1,
        puntos_juego_conv_a: 12, puntos_juego_op_a: 13, puntos_juego_conv_b: 1, puntos_juego_op_b: 2,
        racha_max_a: 11, racha_max_b: 2, games_en_deuce: 1,
      },
    },
  },
];

function Tarjeta({ tarjeta, datos, fuentes, ancho, onClick, elegida }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!fuentes || !ref.current) return;
    const ctx = ref.current.getContext("2d");
    ctx.clearRect(0, 0, ANCHO_TARJETA, ALTO_TARJETA);
    tarjeta.dibujar(ctx, { ...datos, fecha: new Date() }, fuentes);
  }, [tarjeta, datos, fuentes]);
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex-shrink-0 snap-center flex flex-col items-center gap-1.5 cursor-pointer rounded-[8px] p-1 ${elegida ? "outline outline-[3px] outline-accent" : ""}`}
      aria-pressed={elegida}
    >
      <canvas ref={ref} width={ANCHO_TARJETA} height={ALTO_TARJETA} style={{ width: ancho, height: (ancho * ALTO_TARJETA) / ANCHO_TARJETA }} className="rounded-[6px]" />
      <span className={`text-sm font-semibold ${elegida ? "text-ink" : "text-muted"}`}>{tarjeta.nombre}</span>
    </button>
  );
}

export default function PruebaTarjetasForm() {
  const [ejemplo, setEjemplo] = useState(EJEMPLOS[0]);
  const [conStats, setConStats] = useState(true);
  const [fuentes, setFuentes] = useState(null);
  const [elegida, setElegida] = useState("pelota");
  const [estado, setEstado] = useState("");
  const [abierto, setAbierto] = useState(false);
  const grandeRef = useRef(null);

  const datos = useMemo(() => (conStats ? ejemplo.datos : { ...ejemplo.datos, stats: null }), [ejemplo, conStats]);
  const lista = useMemo(() => tarjetasDisponibles(datos), [datos]);
  const actual = lista.find((t) => t.id === elegida) ?? lista[0];

  useEffect(() => {
    fuentesDeLaApp().then(setFuentes);
  }, []);

  useEffect(() => {
    if (!fuentes || !grandeRef.current) return;
    const ctx = grandeRef.current.getContext("2d");
    ctx.clearRect(0, 0, ANCHO_TARJETA, ALTO_TARJETA);
    actual.dibujar(ctx, { ...datos, fecha: new Date() }, fuentes);
  }, [actual, datos, fuentes]);

  async function compartir() {
    setEstado("");
    const r = await compartirCanvas(grandeRef.current, `padelito-${actual.id}.png`);
    if (r === "descargado") setEstado("Este navegador no deja compartir directo: se descargó la imagen.");
  }

  return (
    <div className="w-full max-w-md flex flex-col gap-5 text-ink">
      <div className="flex flex-col gap-1">
        <span className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">Prueba · no guarda nada</span>
        <h1 className="font-titulo text-4xl font-black uppercase leading-[0.95]">Elegí tu tarjeta</h1>
        <p className="text-sm text-muted">Así se vería al terminar el partido: deslizás, tocás la que más te guste y la compartís.</p>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {EJEMPLOS.map((e) => (
          <button
            key={e.id}
            type="button"
            onClick={() => setEjemplo(e)}
            className={`text-sm font-semibold px-3 py-1.5 rounded-[6px] border cursor-pointer ${ejemplo.id === e.id ? "bg-ink text-bg border-ink" : "border-ink/15"}`}
          >
            {e.nombre}
          </button>
        ))}
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={conStats} onChange={(e) => setConStats(e.target.checked)} />
        El partido se anotó con el Marcadorcito (tiene estadísticas)
      </label>

      <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory pb-2 -mx-4 px-4">
        {lista.map((t) => (
          <Tarjeta key={t.id} tarjeta={t} datos={datos} fuentes={fuentes} ancho={132} elegida={t.id === actual.id} onClick={() => setElegida(t.id)} />
        ))}
      </div>

      <canvas ref={grandeRef} width={ANCHO_TARJETA} height={ALTO_TARJETA} className="w-full h-auto rounded-[8px]" />

      <button
        type="button"
        onClick={compartir}
        className="rounded-[6px] bg-accent text-accent-ink font-titulo font-black uppercase text-xl py-2.5 cursor-pointer"
      >
        Compartir esta tarjeta
      </button>
      {estado && <p className="text-xs text-muted">{estado}</p>}
      <button type="button" onClick={() => setAbierto(true)} className="text-sm font-semibold px-3 py-2 rounded-[6px] border border-ink/15 cursor-pointer self-start">
        Ver como en el partido
      </button>
      {abierto && <ElegirTarjeta datos={{ ...datos, fecha: new Date() }} onCerrar={() => setAbierto(false)} />}
      {!conStats && <p className="text-xs text-muted">Sin estadísticas (partido cargado a mano) no aparece la tarjeta de Estadísticas.</p>}
    </div>
  );
}
