import Link from "next/link";
import type { ReactNode } from "react";
import type { StoreStatus } from "@/lib/queries";
import { LiveStatus } from "./live-status";

const LINKS = [
  { href: "/", label: "İndirimler" },
  { href: "/#alinir-mi", label: "Alınır mı?" },
  { href: "/magaza", label: "Tüm mağaza" },
];

type Props = {
  /** Left out on pages rendered at build time, when there is no database to ask. */
  status?: StoreStatus;
  now?: Date;
  current?: string;
  children: ReactNode;
};

export function SiteFrame({ status, now, current, children }: Props) {
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#icerik"
        className="sr-only z-10 bg-tag px-4 py-2 font-bold text-ink focus:not-sr-only focus:absolute focus:left-4 focus:top-4"
      >
        İçeriğe geç
      </a>
      <header className="bg-field text-white">
        <div className="page-width flex flex-wrap items-center justify-between gap-x-3 gap-y-3 py-4 sm:gap-x-8">
          <Link href="/" className="display relative text-[2rem] text-ink">
            <span className="tag-shape block bg-tag py-1.5 pl-8 pr-3.5">Kaçmaz</span>
            <span aria-hidden className="absolute left-3.5 top-1/2 size-2 -translate-y-1/2 rounded-full bg-field" />
          </Link>
          <nav aria-label="Ana menü" className="order-last w-full sm:order-none sm:mr-auto sm:w-auto">
            <ul className="flex gap-6 font-semibold">
              {LINKS.map(({ href, label }) => (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={href === current ? "page" : undefined}
                    className="block border-b-[3px] border-transparent py-1 hover:border-white aria-[current]:border-tag"
                  >
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          {status && now && <LiveStatus initial={status} renderedAt={now.toISOString()} />}
        </div>
      </header>
      <main id="icerik" className="flex-1">
        {children}
      </main>
      <footer className="bg-ink text-white/85">
        <div className="page-width grid gap-x-12 gap-y-4 py-10 text-[0.9375rem] md:grid-cols-3">
          <p>
            Fiyatlar Xbox Türkiye mağazasından geliyor. İndirimler 20 dakikada bir, mağazanın tamamı 6
            saatte bir yeniden okunuyor.
          </p>
          <p>
            Yorumlar Steam, Metacritic ve Bluesky’dan alınıyor. Karar; bu sitelerdeki puanlar, Xbox puanı
            ve indirim oranından hesaplanıyor.
          </p>
          <p>Kaçmaz bağımsız bir site. Microsoft ya da Xbox ile bağlantısı yok.</p>
        </div>
      </footer>
    </div>
  );
}
