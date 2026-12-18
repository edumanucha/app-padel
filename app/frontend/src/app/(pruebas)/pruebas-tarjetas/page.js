import PruebaTarjetasForm from "@/components/PruebaTarjetasForm";

// Ruta: /pruebas-tarjetas -- herramienta de QA (2026-12-18): elegir entre 5
// tarjetas del resultado al terminar el partido. No guarda nada.
export default function PruebasTarjetasPage() {
  return (
    <main className="min-h-screen flex flex-col items-center p-4 sm:p-8">
      <PruebaTarjetasForm />
    </main>
  );
}
