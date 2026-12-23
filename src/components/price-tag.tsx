import { formatPercent, formatPrice, splitPrice } from "@/lib/format";

const SIZES = {
  sm: { percent: "px-1.5 text-xl", old: "text-xs", whole: "text-2xl", cents: "text-xs", unit: "text-xs" },
  md: { percent: "px-2 text-2xl", old: "text-sm", whole: "text-4xl", cents: "text-base", unit: "text-sm" },
  lg: { percent: "px-3 text-4xl", old: "text-lg", whole: "text-6xl", cents: "text-2xl", unit: "text-lg" },
  /** Sits beside the poster on phones, so it is md there and lg from tablets up. */
  report: {
    percent: "px-2 text-2xl sm:px-3 sm:text-4xl",
    old: "text-sm sm:text-lg",
    whole: "text-4xl sm:text-6xl",
    cents: "text-base sm:text-2xl",
    unit: "text-sm sm:text-lg",
  },
};

type Props = {
  price: number;
  msrp: number | null;
  discountPct: number;
  size?: keyof typeof SIZES;
  className?: string;
};

/** Supermarket-flyer price label: big lira, small raised kuruş. */
export function PriceTag({ price, msrp, discountPct, size = "md", className = "" }: Props) {
  const s = SIZES[size];
  const { whole, cents } = splitPrice(price);
  const discounted = discountPct > 0 && msrp !== null;

  return (
    <span className={`inline-flex w-fit items-stretch bg-tag font-tag leading-none text-ink ${className}`}>
      <span className="sr-only">
        {discounted
          ? `${formatPercent(discountPct)} indirimle ${formatPrice(price)}, normal fiyatı ${formatPrice(msrp)}`
          : formatPrice(price)}
      </span>
      {discounted && (
        <span aria-hidden className={`grid place-items-center bg-ink font-extrabold text-tag ${s.percent}`}>
          {formatPercent(discountPct)}
        </span>
      )}
      <span aria-hidden className="flex flex-col justify-center px-2 py-1">
        {discounted && (
          <span className={`font-semibold line-through decoration-1 ${s.old}`}>
            {formatPrice(msrp).replace(" TL", "")}
          </span>
        )}
        <span className="flex items-start font-black">
          <span className={`leading-[0.8] tracking-tight ${s.whole}`}>{price === 0 ? "Ücretsiz" : whole}</span>
          {price > 0 && (
            <span className="ml-0.5 flex flex-col gap-px leading-[0.85]">
              {cents && <span className={s.cents}>{cents}</span>}
              <span className={`font-bold ${s.unit}`}>TL</span>
            </span>
          )}
        </span>
      </span>
    </span>
  );
}
