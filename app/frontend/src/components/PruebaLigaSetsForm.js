"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { armarLiga, setValido, tablaLigaSets } from "@/lib/torneos";
import { fuentesDeLaApp, compartirCanvas } from "@/lib/tarjetaResultado";
import { dibujarTarjetaCampeon, FORMATOS_TARJETA_TORNEO } from "@/lib/tarjetaTorneo";

// Prueba del Americano de parejas fijas a 1 set (2026-12-18, v2 con lo que
// pidió el usuario al probar la v1): de 4 a 8 parejas, sin canchas; se elige
// cuántos partidos se jugaron y en cada uno quiénes jugaron y cómo salió el
// set. Al final la tabla y la tarjeta para compartir que dice "Americano".
// No guarda nada.

const PAREJAS = ["Caro / Lu", "Juli / Santi", "Vale / Nico", "Martín / Lucas", "Sofi / Agus", "Meli / Tomi", "Flor / Mati", "Cami / Fede"];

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

// Cruces de todos contra todos, en orden de fecha (método del círculo).
function cruces(equipos) {
  return armarLiga(equipos, 99).flatMap((r) => r.partidos.map((p) => [p.a[0], p.b[0]]));
}

function partidosIniciales(equipos, cantidad) {
  const lista = cruces(equipos);
  return Array.from({ length: cantidad }, (_, i) => {
    const [a, b] = lista[i % lista.length];
    return { a, b, ga: "", gb: "" };
  });
}

export default function PruebaLigaSetsForm() {
  const [nParejas, setNParejas] = useState(4);
  const [nombre, setNombre] = useState("Americano de los jueves");
  const equipos = useMemo(() => PAREJAS.slice(0, nParejas).map((n, i) => ({ id: `p${i}`, nombre: n })), [nParejas]);
  const todosContraTodos = (nParejas * (nParejas - 1)) / 2;
  const [partidos, setPartidos] = useState(() => partidosIniciales(PAREJAS.slice(0, 4).map((n, i) => ({ id: `p${i}`, nombre: n })), 6));
  const [formato, setFormato] = useState("feed");
  const [fuentes, setFuentes] = useState(null);
  const [aviso, setAviso] = useState("");
  const tarjetaRef = useRef(null);

  const nombreDe = (id) => equipos.find((e) => e.id === id)?.nombre ?? "";

  function cambiarParejas(n) {
    setNParejas(n);
    const eq = PAREJAS.slice(0, n).map((x, i) => ({ id: `p${i}`, nombre: x }));
    setPartidos(partidosIniciales(eq, (n * (n - 1)) / 2));
  }

  function cambiarCantidad(cant) {
    const c = Math.max(1, Math.min(40, cant));
    const base = partidosIniciales(equipos, c);
    setPartidos((prev) => base.map((p, i) => prev[i] ?? p));
  }

  function editar(i, campo, valor) {
    setPartidos((prev) => prev.map((p, k) => (k === i ? { ...p, [campo]: valor } : p)));
  }

  // Cada partido validado: mismo formato que las rondas de lib/torneos.js.
  const evaluados = partidos.map((p) => {
    const a = p.ga === "" ? null : Number(p.ga);
    const b = p.gb === "" ? null : Number(p.gb);
    const mismaPareja = p.a === p.b;
    const ok = !mismaPareja && a != null && b != null && setValido(a, b);
    return { ...p, ptsA: ok ? a : null, ptsB: ok ? b : null, invalido: mismaPareja || (a != null && b != null && !ok), mismaPareja };
  });
  const filas = tablaLigaSets(equipos, [{ partidos: evaluados.map((p) => ({ a: [p.a], b: [p.b], ptsA: p.ptsA, ptsB: p.ptsB })) }]);
  const cargados = evaluados.filter((p) => p.ptsA != null).length;
  const terminado = cargados === partidos.length && partidos.length > 0;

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
      { nombre: nombre.trim() || "Americano", etiqueta: "Americano", subtitulo: "A 1 set", campeon: filas[0].nombre, filas, fecha: new Date() },
      fuentes,
      formato
    );
  });

  function cargarEjemplo() {
    setPartidos((prev) =>
      prev.map((p) => {
        const [a, b] = setAlAzar();
        return { ...p, ga: String(a), gb: String(b) };
      })
    );
  }

  async function compartir() {
    setAviso("");
    const r = await compartirCanvas(tarjetaRef.current, "padelito-americano.png");
    if (r === "descargado") setAviso("Este navegador no deja compartir directo: se descargó la imagen.");
  }

  const selector = (i, campo, valor) => (
    <select
      value={valor}
      onChange={(e) => editar(i, campo, e.target.value)}
      aria-label={campo === "a" ? "Primera pareja" : "Segunda pareja"}
      className="min-w-0 w-full font-semibold bg-bg border border-ink/20 rounded-[6px] px-2 py-1.5"
    >
      {equipos.map((e) => (
        <option key={e.id} value={e.id}>
          {e.nombre}
        </option>
      ))}
    </select>
  );

  const games = (i, campo, valor, quien) => (
    <input
      type="text"
      inputMode="numeric"
      value={valor}
      onChange={(e) => editar(i, campo, e.target.value.replace(/\D/g, "").slice(0, 1))}
      aria-label={`Games de ${quien}`}
      className="font-numero font-bold text-2xl text-center rounded-[6px] border border-ink py-1 bg-bg w-full"
    />
  );

  return (
    <div className="w-full max-w-md flex flex-col gap-5 text-ink">
      <div className="flex flex-col gap-1">
        <span className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">Prueba · no guarda nada</span>
        <h1 className="font-titulo text-4xl font-black uppercase leading-[0.95]">Americano a 1 set</h1>
        <p className="text-sm text-muted">Parejas fijas. Ponés cuántos partidos jugaron y cómo salió el set de cada uno; la tabla cuenta sets ganados.</p>
      </div>

      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        Nombre
        <input value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={60} className="rounded-[6px] border border-ink/20 bg-bg px-3 py-2.5 text-base font-normal" />
      </label>
      <Chips etiqueta="Parejas" valor={nParejas} onCambiar={cambiarParejas} opciones={[4, 5, 6, 7, 8].map((n) => [n, String(n)])} />

      <div className="flex flex-col gap-1.5">
        <span className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">Partidos jugados</span>
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => cambiarCantidad(partidos.length - 1)} aria-label="Uno menos" className="w-10 h-10 rounded-[6px] border border-ink/20 font-bold text-xl cursor-pointer">
            −
          </button>
          <span className="font-numero font-bold text-3xl min-w-[2.5rem] text-center">{partidos.length}</span>
          <button type="button" onClick={() => cambiarCantidad(partidos.length + 1)} aria-label="Uno más" className="w-10 h-10 rounded-[6px] border border-ink/20 font-bold text-xl cursor-pointer">
            +
          </button>
          {partidos.length !== todosContraTodos && (
            <button type="button" onClick={() => cambiarCantidad(todosContraTodos)} className="text-xs font-semibold underline cursor-pointer">
              Todos contra todos ({todosContraTodos})
            </button>
          )}
        </div>
      </div>

      <button type="button" onClick={cargarEjemplo} className="text-sm font-semibold px-3 py-2 rounded-[6px] border border-ink/15 cursor-pointer self-start">
        Cargar resultados de ejemplo
      </button>

      <div className="flex flex-col gap-2">
        {evaluados.map((p, i) => (
          <div key={i} className={`rounded-[8px] border p-3 flex flex-col gap-2 ${p.invalido ? "border-[#dc2626]" : "border-ink/15"}`}>
            <span className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">Partido {i + 1}</span>
            <div className="grid grid-cols-[1fr_3.5rem] items-center gap-3">
              {selector(i, "a", p.a)}
              {games(i, "ga", p.ga, nombreDe(p.a))}
            </div>
            <div className="grid grid-cols-[1fr_3.5rem] items-center gap-3">
              {selector(i, "b", p.b)}
              {games(i, "gb", p.gb, nombreDe(p.b))}
            </div>
            {p.mismaPareja && <span className="text-xs text-[#dc2626]">Elegí dos parejas distintas.</span>}
            {!p.mismaPareja && p.invalido && <span className="text-xs text-[#dc2626]">Un set termina 6-0 a 6-4, 7-5 o 7-6.</span>}
          </div>
        ))}
      </div>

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
        <p className="text-xs text-muted">
          Cargados: {cargados} de {partidos.length} partidos.
        </p>
      </div>

      {terminado && (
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
    </div>
  );
}
