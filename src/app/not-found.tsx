import Link from "next/link";
import { SiteFrame } from "@/components/site-frame";

export default function NotFound() {
  return (
    <SiteFrame>
      <div className="page-width py-20">
        <h1 className="display text-7xl">Bu sayfa yok</h1>
        <p className="mt-4 max-w-[50ch] text-lg">
          Oyun mağazadan kaldırılmış ya da adres yanlış yazılmış olabilir.
        </p>
        <Link href="/magaza" className="mt-6 inline-block bg-ink px-6 py-3 text-lg font-bold text-white hover:bg-field">
          Tüm mağazada ara
        </Link>
      </div>
    </SiteFrame>
  );
}
