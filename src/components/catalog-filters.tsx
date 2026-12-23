"use client";

import Form from "next/form";
import { SORTS, type BrowseFilters } from "@/lib/browse-options";
import { PLATFORMS } from "@/lib/store-labels";

const FIELD = "h-12 border-2 border-ink bg-white px-3";

/** Plain GET form: works without JavaScript, applies instantly with it. */
export function CatalogFilters({ filters, genres }: { filters: BrowseFilters; genres: string[] }) {
  return (
    <Form
      action="/magaza"
      onChange={(event) => {
        const field = event.target as unknown as HTMLInputElement;
        if (field.name !== "ara") event.currentTarget.requestSubmit();
      }}
      className="grid grid-cols-2 gap-3 lg:grid-cols-[1fr_13rem_11rem_12rem_auto] lg:items-end"
    >
      <div className="col-span-2 flex lg:col-span-1">
        <input
          type="search"
          name="ara"
          defaultValue={filters.query}
          aria-label="Oyun, stüdyo ya da yayıncı ara"
          placeholder="Oyun, stüdyo ya da yayıncı"
          className={`${FIELD} min-w-0 flex-1 text-lg placeholder:text-mute`}
        />
        <button type="submit" className="bg-ink px-5 font-bold text-white hover:bg-field-dark">
          Ara
        </button>
      </div>
      <label className="grid gap-1 text-[0.9375rem] font-semibold">
        Tür
        <select name="tur" defaultValue={filters.genre} className={`${FIELD} w-full font-normal`}>
          <option value="">Hepsi</option>
          {genres.map((genre) => (
            <option key={genre}>{genre}</option>
          ))}
        </select>
      </label>
      <label className="grid gap-1 text-[0.9375rem] font-semibold">
        Platform
        <select name="platform" defaultValue={filters.platform} className={`${FIELD} w-full font-normal`}>
          <option value="">Hepsi</option>
          {PLATFORMS.map(({ id, label }) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1 text-[0.9375rem] font-semibold">
        Sırala
        <select name="sirala" defaultValue={filters.sort} className={`${FIELD} w-full font-normal`}>
          {Object.entries(SORTS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label className={`${FIELD} flex cursor-pointer items-center gap-2.5 self-end font-semibold`}>
        <input type="checkbox" name="indirim" value="1" defaultChecked={filters.saleOnly} className="size-5 accent-field" />
        İndirimde
      </label>
    </Form>
  );
}
