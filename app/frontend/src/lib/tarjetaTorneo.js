// Tarjeta del campeón de un torneo para compartir (2026-12-18, pedido del
// usuario: "que la final se pueda compartir para Instagram"). Dos formatos:
// "feed" 1080x1350 (4:5) y "historia" 1080x1920 (9:16).
import { anchoNombre, dibujarNombre } from "@/lib/tarjetaResultado";

export const FORMATOS_TARJETA_TORNEO = {
  feed: { w: 1080, h: 1350 },
  historia: { w: 1080, h: 1920 },
};

function ajustar(ctx, texto, peso, px, familia, maxAncho, min = 20) {
  let tam = px;
  ctx.font = `${peso} ${tam}px ${familia}`;
  while (tam > min && ctx.measureText(texto).width > maxAncho) {
    tam -= 2;
    ctx.font = `${peso} ${tam}px ${familia}`;
  }
  return tam;
}

// datos = { nombre, subtitulo, campeon, filas: [{ nombre, pj, pg, pp, gf, gc }], fecha }
export function dibujarTarjetaCampeon(ctx, datos, fuentes, formato = "feed") {
  const { w: W, h: H } = FORMATOS_TARJETA_TORNEO[formato];
  const M = 90;
  // En la historia el contenido baja y queda centrado; arriba y abajo hay aire
  // para los stickers de Instagram.
  const dy = formato === "historia" ? 250 : 0;
  ctx.textBaseline = "alphabetic";
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#1b4d43");
  g.addColorStop(1, "#0d2a24");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  ctx.textAlign = "left";
  ctx.fillStyle = "#f2c53d";
  ctx.font = `800 32px ${fuentes.texto}`;
  if ("letterSpacing" in ctx) ctx.letterSpacing = "8px";
  ctx.fillText((datos.subtitulo ?? "Torneo").toUpperCase(), M, 130 + dy);
  if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
  ctx.fillStyle = "#8fb6ae";
  ajustar(ctx, datos.nombre, 700, 44, fuentes.texto, W - 2 * M);
  ctx.fillText(datos.nombre, M, 190 + dy);

  ctx.fillStyle = "#f2c53d";
  ajustar(ctx, "CAMPEONES", 900, 210, fuentes.titulo, W - 2 * M, 100);
  ctx.fillText("CAMPEONES", M - 6, 390 + dy);
  ctx.fillStyle = "#ffffff";
  ajustar(ctx, datos.campeon, 800, 80, fuentes.texto, W - 2 * M, 36);
  ctx.fillText(datos.campeon, M, 490 + dy);

  // Tabla final: líneas, sin tarjetas (guía de estilo).
  const cols = [
    ["PJ", W - M - 330],
    ["SETS", W - M - 230],
    ["GAMES", W - M - 100],
    ["DIF", W - M],
  ];
  let y = 600 + dy;
  ctx.font = `700 28px ${fuentes.texto}`;
  ctx.fillStyle = "#8fb6ae";
  ctx.textAlign = "right";
  for (const [t, x] of cols) ctx.fillText(t, x, y);
  ctx.textAlign = "left";
  ctx.fillText("TABLA FINAL", M, y);
  y += 24;
  const filas = datos.filas.slice(0, 8);
  const alto = Math.min(96, (1180 + dy - y) / Math.max(filas.length, 1));
  filas.forEach((f, i) => {
    ctx.strokeStyle = i === 0 ? "#f2c53d" : "#2b5d52";
    ctx.lineWidth = i === 0 ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(M, y);
    ctx.lineTo(W - M, y);
    ctx.stroke();
    const base = y + alto / 2 + 16;
    const primero = i === 0;
    ctx.fillStyle = primero ? "#f2c53d" : "#eaf4f0";
    ctx.font = `700 44px ${fuentes.numeros}`;
    ctx.textAlign = "left";
    ctx.fillText(String(i + 1), M, base);
    ajustar(ctx, f.nombre, primero ? 800 : 600, 42, fuentes.texto, cols[0][1] - M - 140, 24);
    ctx.fillText(f.nombre, M + 70, base);
    ctx.textAlign = "right";
    ctx.font = `700 42px ${fuentes.numeros}`;
    const dif = f.gf - f.gc;
    const valores = [f.pj, f.pg, `${f.gf}-${f.gc}`, dif > 0 ? `+${dif}` : String(dif)];
    valores.forEach((v, k) => ctx.fillText(String(v), cols[k][1], base));
    y += alto;
  });

  ctx.textAlign = "left";
  ctx.fillStyle = "#8fb6ae";
  ctx.font = `600 38px ${fuentes.texto}`;
  const fecha = (datos.fecha ?? new Date()).toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric" });
  ctx.fillText(fecha, M, H - 92 - dy * 0.6);
  const an = anchoNombre(ctx, 80, fuentes.titulo);
  dibujarNombre(ctx, W - M - an, H - 80 - dy * 0.6, 80, "#eaf4f0", fuentes.titulo);
}
