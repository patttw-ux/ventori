-- Product classification: split raw materials, parts, services from finished goods
-- so reorder recommendations and top movers only consider sellable items.

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'finished_good'
    CHECK (category IN (
      'finished_good',
      'raw_material',
      'part',
      'third_party',
      'other'
    ));

CREATE INDEX IF NOT EXISTS products_category_idx ON public.products(category);
