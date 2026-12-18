import PruebaLigaSetsForm from "@/components/PruebaLigaSetsForm";

// Ruta: /pruebas-liga-sets -- herramienta de QA (2026-12-18): torneo de
// parejas fijas, todos contra todos, a 1 set, con tarjeta del campeón.
// No guarda nada.
export default function PruebasLigaSetsPage() {
  return (
    <main className="min-h-screen flex flex-col items-center p-4 sm:p-8">
      <PruebaLigaSetsForm />
    </main>
  );
}
