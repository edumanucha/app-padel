"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ANCHO_TARJETA, ALTO_TARJETA, tarjetasDisponibles, fuentesDeLaApp, compartirCanvas } from "@/lib/tarjetaResultado";

// Al terminar el partido, elegir qué tarjeta compartir (2026-12-18, probado
// por el usuario en /pruebas-tarjetas: "me gustaron las tarjetas"). Reemplaza
// a la tarjeta al azar. Va encima de la pantalla (no suma alto al Marcadorcito
// apaisado). `datos`: lo mismo que dibujan las tarjetas de lib/tarjetaResultado.js.

function Miniatura({ tarjeta, datos, fuentes, elegida, onElegir }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!fuentes || !ref.current) return;
    const ctx = ref.current.getContext("2d");
    ctx.clearRect(0, 0, ANCHO_TARJETA, ALTO_TARJETA);
    tarjeta.dibujar(ctx, datos, fuentes);
  }, [tarjeta, datos, fuentes]);
  return (
    <button
      type="button"
      onClick={onElegir}
      aria-pressed={elegida}
      className={`flex-shrink-0 flex flex-col items-center gap-1 rounded-[8px] p-1 cursor-pointer ${elegida ? "outline outline-[3px] outline-accent" : ""}`}
    >
      <canvas ref={ref} width={ANCHO_TARJETA} height={ALTO_TARJETA} style={{ width: 84, height: 105 }} className="rounded-[4px]" />
      <span className={`text-xs font-semibold ${elegida ? "text-[#eaf4f0]" : "text-[#8fb6ae]"}`}>{tarjeta.nombre}</span>
    </button>
  );
}

export default function ElegirTarjeta({ datos, onCerrar }) {
  const lista = useMemo(() => tarjetasDisponibles(datos), [datos]);
  const [elegida, setElegida] = useState(lista[0]?.id);
  const [fuentes, setFuentes] = useState(null);
  const [estado, setEstado] = useState("listo"); // listo | compartiendo | descargada | error
  const grandeRef = useRef(null);
  const actual = lista.find((t) => t.id === elegida) ?? lista[0];

  useEffect(() => {
    fuentesDeLaApp().then(setFuentes);
  }, []);

  useEffect(() => {
    if (!fuentes || !grandeRef.current) return;
    const ctx = grandeRef.current.getContext("2d");
    ctx.clearRect(0, 0, ANCHO_TARJETA, ALTO_TARJETA);
    actual.dibujar(ctx, datos, fuentes);
  }, [actual, datos, fuentes]);

  async function compartir() {
    setEstado("compartiendo");
    try {
      const r = await compartirCanvas(grandeRef.current, `padelito-${actual.id}.png`);
      setEstado(r === "descargado" ? "descargada" : "listo");
    } catch {
      setEstado("error");
    }
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Elegí la tarjeta para compartir" style={{ background: "#0b1f1b" }} className="fixed inset-0 z-50 flex flex-col items-center p-3 gap-2 overflow-y-auto text-[#eaf4f0]">
      <div className="w-full max-w-md flex items-center justify-between">
        <span className="font-titulo font-black uppercase text-2xl leading-none">Elegí tu tarjeta</span>
        <button type="button" onClick={onCerrar} className="text-sm font-semibold px-3 py-1.5 rounded-[6px] border border-[#eaf4f0]/30 cursor-pointer">
          Cerrar
        </button>
      </div>
      <div className="w-full max-w-md flex gap-2 overflow-x-auto pb-1">
        {lista.map((t) => (
          <Miniatura key={t.id} tarjeta={t} datos={datos} fuentes={fuentes} elegida={t.id === actual.id} onElegir={() => setElegida(t.id)} />
        ))}
      </div>
      <canvas ref={grandeRef} width={ANCHO_TARJETA} height={ALTO_TARJETA} className="rounded-[8px] h-auto" style={{ width: "min(100%, 28rem, 42vh)" }} />
      <button
        type="button"
        onClick={compartir}
        disabled={estado === "compartiendo" || !fuentes}
        className="w-full max-w-md rounded-[6px] bg-accent text-accent-ink font-titulo font-black uppercase text-xl py-2.5 cursor-pointer disabled:opacity-60"
      >
        {estado === "compartiendo" ? "Armando…" : "Compartir esta tarjeta"}
      </button>
      {estado === "descargada" && <p className="text-xs text-[#8fb6ae]">Este navegador no deja compartir directo: se descargó la imagen.</p>}
      {estado === "error" && (
        <p role="alert" className="text-xs text-[#f2c53d]">
          No se pudo armar la tarjeta. Probá de nuevo.
        </p>
      )}
    </div>
  );
}
