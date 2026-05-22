/** Stored in `stores.industry`; labels shown in Settings UI. */
export const INDUSTRY_OPTIONS = [
  { value: "lighting_retail", label: "Lighting retail" },
  { value: "home_decor", label: "Home decor" },
  { value: "gift_shop", label: "Gift shop" },
  { value: "hardware", label: "Hardware" },
  { value: "apparel", label: "Apparel" },
  { value: "furniture", label: "Furniture" },
  { value: "specialty_retail", label: "Specialty retail" },
  { value: "other", label: "Other" },
] as const;

export type IndustrySlug = (typeof INDUSTRY_OPTIONS)[number]["value"];

export const INDUSTRY_SLUGS: IndustrySlug[] = INDUSTRY_OPTIONS.map((o) => o.value);

/** First-time onboarding industry step (subset of slugs; display labels match product copy). */
export const ONBOARDING_INDUSTRY_CARDS: readonly {
  value: IndustrySlug;
  label: string;
}[] = [
  { value: "lighting_retail", label: "Lighting" },
  { value: "home_decor", label: "Home Décor" },
  { value: "gift_shop", label: "Gift Shop" },
  { value: "hardware", label: "Hardware" },
  { value: "apparel", label: "Apparel" },
  { value: "other", label: "Other" },
];

/** Stored in `stores.reorder_frequency`; labels shown in Settings UI. */
export const REORDER_FREQUENCY_OPTIONS = [
  { value: "weekly", label: "Weekly" },
  { value: "biweekly", label: "Every two weeks" },
  { value: "monthly", label: "Monthly" },
] as const;

export type ReorderFrequencySlug = (typeof REORDER_FREQUENCY_OPTIONS)[number]["value"];

export const REORDER_FREQUENCY_SLUGS: ReorderFrequencySlug[] =
  REORDER_FREQUENCY_OPTIONS.map((o) => o.value);

export const DEFAULT_LEAD_TIME_DAYS = 14;

export const PREFERRED_UNIT_OPTIONS = [
  { value: "each", label: "Each" },
  { value: "box", label: "Box" },
  { value: "case", label: "Case" },
  { value: "pair", label: "Pair" },
  { value: "set", label: "Set" },
] as const;

export type PreferredUnitSlug = (typeof PREFERRED_UNIT_OPTIONS)[number]["value"];

export const PREFERRED_UNIT_SLUGS: PreferredUnitSlug[] =
  PREFERRED_UNIT_OPTIONS.map((o) => o.value);

export const CURRENCY_OPTIONS = [
  { value: "USD", label: "USD ($)" },
  { value: "CAD", label: "CAD (CA$)" },
  { value: "EUR", label: "EUR (€)" },
  { value: "GBP", label: "GBP (£)" },
] as const;

export type CurrencyCode = (typeof CURRENCY_OPTIONS)[number]["value"];

export const CURRENCY_CODES: CurrencyCode[] = CURRENCY_OPTIONS.map((o) => o.value);

export const DATE_FORMAT_OPTIONS = [
  {
    value: "MM/DD/YYYY",
    label: "MM/DD/YYYY — January 8, 2026",
  },
  {
    value: "DD/MM/YYYY",
    label: "DD/MM/YYYY — 8 January 2026",
  },
  {
    value: "YYYY-MM-DD",
    label: "YYYY-MM-DD — 2026-01-08",
  },
] as const;

export type DateFormatSlug = (typeof DATE_FORMAT_OPTIONS)[number]["value"];

export const DATE_FORMAT_SLUGS: DateFormatSlug[] = DATE_FORMAT_OPTIONS.map(
  (o) => o.value,
);
