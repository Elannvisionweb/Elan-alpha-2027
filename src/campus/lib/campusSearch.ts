// @ts-nocheck — ported untyped from the ELAN beta campus map (JS); see src/campus/README.md
/**
 * Lightweight client-side search across buildings, areas, facilities and events.
 * Scores token prefix/substring matches on names, aliases, categories and
 * synonyms (e.g. "food" -> cafes, food courts).
 */

import { mix, PAL } from "../../lib/palette";

// legend colours come from the site's palette roles (src/lib/palette.ts), mixed for the less common kinds
export const CATEGORY_META: Record<string, { label: string; color: string }> = {
  academic: { label: "Academic", color: PAL.fill },
  hostel: { label: "Hostels", color: mix(PAL.signal, "#ffffff", 0.4) },
  food: { label: "Food & drink", color: PAL.lightHalo },
  medical: { label: "Medical", color: PAL.poison },
  library: { label: "Library", color: PAL.interact },
  venue: { label: "Event venues", color: PAL.hot },
  sports: { label: "Sports", color: mix(PAL.poison, PAL.fill, 0.5) },
  admin: { label: "Administration", color: PAL.lightCore },
  residential: { label: "Residential", color: PAL.metal },
  accommodation: { label: "Guest house", color: mix(PAL.lightHalo, PAL.fill, 0.5) },
  parking: { label: "Parking", color: mix(PAL.metal, PAL.fill, 0.4) },
  transport: { label: "Bus stops", color: mix(PAL.interact, PAL.fill, 0.45) },
  entrance: { label: "Gates", color: PAL.text },
  washroom: { label: "Washrooms", color: mix(PAL.interact, "#ffffff", 0.35) },
  water: { label: "Drinking water", color: mix(PAL.interact, PAL.signal, 0.35) },
  shop: { label: "Shops", color: mix(PAL.lightHalo, "#ffffff", 0.3) },
  services: { label: "Services", color: mix(PAL.metal, "#ffffff", 0.3) },
  green: { label: "Green space", color: mix(PAL.poison, PAL.bg, 0.35) },
  other: { label: "Other", color: PAL.metal },
  event: { label: "Events", color: PAL.hot },
};

const SYNONYMS = {
  food: ["food", "cafe", "canteen", "restaurant", "eat", "coffee", "mess", "snack", "tea", "chai", "pizza"],
  medical: ["medical", "hospital", "clinic", "doctor", "health", "pharmacy", "first aid", "emergency"],
  washroom: ["washroom", "toilet", "restroom", "bathroom", "loo"],
  water: ["water", "drinking"],
  hostel: ["hostel", "dorm", "residence"],
  sports: ["sports", "ground", "court", "gym", "stadium", "track", "football", "cricket"],
  venue: ["venue", "auditorium", "hall", "stage", "amphitheatre", "oat", "convention"],
  parking: ["parking", "car", "bike"],
  entrance: ["gate", "entrance", "entry", "exit"],
  transport: ["bus", "shuttle", "transport", "stop"],
  library: ["library", "books", "krc"],
  admin: ["admin", "office", "administration"],
  academic: ["academic", "department", "lab", "block", "lecture", "class"],
};

const norm = (s) => (s ?? "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9 ]/g, " ");

export function createSearchIndex(items) {
  const docs = items.map((it) => {
    const syn = SYNONYMS[it.category] ?? [];
    return {
      item: it,
      name: norm(it.genericName ? "" : it.name),
      alt: norm([it.altName, it.subtype, it.cuisine, it.genericName ? it.displayName : null].filter(Boolean).join(" ")),
      cat: norm(`${it.category} ${CATEGORY_META[it.category]?.label ?? ""} ${syn.join(" ")}`),
      extra: norm(it.searchText ?? ""),
    };
  });
  return {
    search(query, { categories = null, limit = 40 } = {}) {
      const q = norm(query).trim();
      const tokens = q.split(/\s+/).filter(Boolean);
      const results = [];
      for (const d of docs) {
        if (categories && !categories.has(d.item.category)) continue;
        if (!tokens.length) {
          if (d.item.name) results.push({ item: d.item, score: 0 });
          continue;
        }
        let score = 0;
        let all = true;
        for (const t of tokens) {
          let s = 0;
          if (d.name.startsWith(t)) s = 10;
          else if (d.name.split(" ").some((w) => w.startsWith(t))) s = 7;
          else if (d.name.includes(t)) s = 5;
          else if (d.alt.includes(t)) s = 4;
          else if (d.cat.split(" ").some((w) => w.startsWith(t))) s = 3;
          else if (d.extra.includes(t)) s = 2;
          if (!s) { all = false; break; }
          score += s;
        }
        if (all) results.push({ item: d.item, score: score + (d.item.name && !d.item.genericName ? 1 : 0) });
      }
      results.sort(
        (a, b) =>
          b.score - a.score ||
          Number(Boolean(a.item.genericName)) - Number(Boolean(b.item.genericName)) ||
          (a.item.displayName ?? a.item.name ?? "~").localeCompare(b.item.displayName ?? b.item.name ?? "~")
      );
      return results.slice(0, limit).map((r) => r.item);
    },
  };
}
