"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { armarLiga, setValido, tablaLigaSets } from "@/lib/torneos";
import { fuentesDeLaApp, compartirCanvas } from "@/lib/tarjetaResultado";
import { dibujarTarjetaCampeon, FORMATOS_TARJETA_TORNEO } from "@/lib/tarjetaTorneo";

// Prueba (2026-12-18): torneo de parejas fijas, todos contra todos, cada
// partido a 1 set (pedido del usuario: "4 parejas todos contra todos, que
// pongas cómo salió el set y nada más, después que se cuenten sets y que la
// final se pueda compartir para Instagram"). No guarda nada.

const PAREJAS = ["Caro / Lu", "Juli / Santi", "Vale / Nico", "Martín / Lucas", "Sofi / Agus", "Meli / Tomi"];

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

// Un set de ejemplo al azar.
function setAlAzar() {
  const otros = [0, 1, 2, 3, 4, 4, 3, 5, 6];
  const perdedor = otros[Math.floor(Math.random() * otros.length)];
  const ganador = perdedor >= 5 ? 7 : 6;
  return Math.random() < 0.5 ? [ganador, perdedor] : [perdedor, ganador];
}

export default function PruebaLigaSetsForm() {
  const [cantidad, setCantidad] = useState(4);
  const [canchas, setCanchas] = useState(2);
  const [nombre, setNombre] = useState("Torneo de los jueves");
  const [resultados, setResultados] = useState({}); // "ronda-cancha" -> { a: "6", b: "4" }
  const [formato, setFormato] = useState("feed");
  const [fuentes, setFuentes] = useState(null);
  const [aviso, setAviso] = useState("");
  const tarjetaRef = useRef(null);

  const equipos = useMemo(() => PAREJAS.slice(0, cantidad).map((n, i) => ({ id: `p${i}`, nombre: n })), [cantidad]);
  const plan = useMemo(() => armarLiga(equipos, canchas), [equipos, canchas]);

  // Las rondas con los sets que ya son válidos.
  const rondas = plan.map((r) => ({
    ...r,
    partidos: r.partidos.map((p) => {
      const v = resultados[`${r.numero}-${p.cancha}`];
      const a = v?.a === "" || v?.a == null ? null : Number(v.a);
      const b = v?.b === "" || v?.b == null ? null : Number(v.b);
      const ok = a != null && b != null && setValido(a, b);
      return { ...p, ptsA: ok ? a : null, ptsB: ok ? b : null, borrador: v, invalido: a != null && b != null && !ok };
    }),
  }));
  const filas = tablaLigaSets(equipos, rondas);
  const total = rondas.reduce((s, r) => s + r.partidos.length, 0);
  const cargados = rondas.reduce((s, r) => s + r.partidos.filter((p) => p.ptsA != null).length, 0);
  const terminado = total > 0 && cargados === total;
  const nombreDe = (id) => equipos.find((e) => e.id === id)?.nombre ?? "";

  useEffect(() => {
    fuentesDeLaApp().then(setFuentes);
  }, []);

  useEffect(() => {
    if (!terminado || !fuentes || !tarjetaRef.current) return;
    const { w, h } = FORMATOS_TARJETA_TORNEO[formato];
    const c = tarjetaRef.current;
    c.width = w;
    c.height = h;
    dibujarTarjetaCampeon(
      c.getContext("2d"),
      { nombre: nombre.trim() || "Torneo", subtitulo: "Liga · a 1 set", campeon: filas[0].nombre, filas, fecha: new Date() },
      fuentes,
      formato
    );
  });

  function cambiar(clave, lado, valor) {
    setResultados((prev) => ({ ...prev, [clave]: { ...prev[clave], [lado]: valor.replace(/\D/g, "").slice(0, 1) } }));
  }

  function cargarEjemplo() {
    const todo = {};
    for (const r of plan) for (const p of r.partidos) {
      const [a, b] = setAlAzar();
      todo[`${r.numero}-${p.cancha}`] = { a: String(a), b: String(b) };
    }
    setResultados(todo);
  }

  async function compartir() {
    setAviso("");
    const r = await compartirCanvas(tarjetaRef.current, "padelito-campeones.png");
    if (r === "descargado") setAviso("Este navegador no deja compartir directo: se descargó la imagen.");
  }

  return (
    <div className="w-full max-w-md flex flex-col gap-5 text-ink">
      <div className="flex flex-col gap-1">
        <span className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">Prueba · no guarda nada</span>
        <h1 className="font-titulo text-4xl font-black uppercase leading-[0.95]">Liga a 1 set</h1>
        <p className="text-sm text-muted">Parejas fijas, todos contra todos. Cargás cómo salió el set y la tabla cuenta sets ganados.</p>
      </div>

      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        Nombre del torneo
        <input value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={60} className="rounded-[6px] border border-ink/20 bg-bg px-3 py-2.5 text-base font-normal" />
      </label>
      <Chips etiqueta="Parejas" valor={cantidad} onCambiar={(v) => { setCantidad(v); setResultados({}); }} opciones={[[4, "4"], [5, "5"], [6, "6"]]} />
      <Chips etiqueta="Canchas" valor={canchas} onCambiar={(v) => { setCanchas(v); setResultados({}); }} opciones={[[1, "1"], [2, "2"], [3, "3"]]} />
      <div className="flex flex-col gap-1.5">
        <span className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">Cada partido</span>
        <span className="text-sm font-semibold">A 1 set (6-4, 7-5 o 7-6)</span>
      </div>

      <button type="button" onClick={cargarEjemplo} className="text-sm font-semibold px-3 py-2 rounded-[6px] border border-ink/15 cursor-pointer self-start">
        Cargar resultados de ejemplo
      </button>

      {rondas.map((r) => (
        <div key={r.numero} className="flex flex-col gap-2">
          <h2 className="font-titulo text-2xl font-black uppercase leading-none">Ronda {r.numero}</h2>
          {r.partidos.map((p) => {
            const clave = `${r.numero}-${p.cancha}`;
            return (
              <div key={clave} className={`rounded-[8px] border p-3 flex flex-col gap-2 ${p.invalido ? "border-[#dc2626]" : "border-ink/15"}`}>
                <span className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">Cancha {p.cancha}</span>
                {[["a", p.a[0]], ["b", p.b[0]]].map(([lado, id]) => (
                  <div key={lado} className="grid grid-cols-[1fr_3.5rem] items-center gap-3">
                    <span className={`font-semibold ${p.ptsA != null && ((lado === "a" && p.ptsA > p.ptsB) || (lado === "b" && p.ptsB > p.ptsA)) ? "" : "text-ink/80"}`}>{nombreDe(id)}</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={p.borrador?.[lado] ?? ""}
                      onChange={(e) => cambiar(clave, lado, e.target.value)}
                      aria-label={`Games de ${nombreDe(id)}`}
                      className="font-numero font-bold text-2xl text-center rounded-[6px] border border-ink py-1 bg-bg w-full"
                    />
                  </div>
                ))}
                {p.invalido && <span className="text-xs text-[#dc2626]">Un set termina 6-0 a 6-4, 7-5 o 7-6.</span>}
              </div>
            );
          })}
          {r.descansan.length > 0 && <p className="text-xs text-muted">Descansa: {r.descansan.map(nombreDe).join(", ")}</p>}
        </div>
      ))}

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
            <span className="text-right text-sm text-muted">{f.gf}-{f.gc}</span>
            <span className="text-right text-sm">{f.dif > 0 ? `+${f.dif}` : f.dif}</span>
          </div>
        ))}
        <p className="text-xs text-muted pt-2">Ordena por sets ganados. Si empatan, desempata la diferencia de games y después los games a favor.</p>
        <p className="text-xs text-muted">Cargados: {cargados} de {total} partidos.</p>
      </div>

      {terminado && (
        <div className="flex flex-col gap-3">
          <div className="rounded-[8px] bg-accent text-accent-ink p-4 flex flex-col gap-1">
            <span className="text-[10.5px] font-bold uppercase tracking-[0.12em]">Terminó · Campeones</span>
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
    </div>
  );
}
