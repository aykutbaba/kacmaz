"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="page-width grid min-h-dvh content-center py-20">
      <h1 className="display text-7xl">Sayfa açılamadı</h1>
      <p className="mt-4 max-w-[50ch] text-lg">
        Veritabanına ulaşılamadı ya da beklenmedik bir hata oldu. Birkaç saniye sonra tekrar dene.
      </p>
      <button
        type="button"
        onClick={reset}
        className="mt-6 w-fit bg-ink px-6 py-3 text-lg font-bold text-white hover:bg-field"
      >
        Tekrar dene
      </button>
    </main>
  );
}
