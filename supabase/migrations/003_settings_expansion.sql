-- Vendors (per-supplier lead times) + expanded store columns for Settings.

CREATE TABLE public.vendors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  name text NOT NULL,
  contact_name text,
  contact_email text,
  contact_phone text,
  lead_time_days integer DEFAULT 14,
  minimum_order_value numeric,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX vendors_store_id_idx ON public.vendors(store_id);

ALTER TABLE public.vendors ENABLE ROW LEVEL SECURITY;

CREATE POLICY vendors_select_own ON public.vendors FOR SELECT TO public
USING (EXISTS (
  SELECT 1 FROM public.stores s
  WHERE s.id = vendors.store_id
    AND s.clerk_user_id = public.current_clerk_user_id()
));

CREATE POLICY vendors_insert_own ON public.vendors FOR INSERT TO public
WITH CHECK (
  public.current_clerk_user_id() IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM public.stores s
    WHERE s.id = vendors.store_id
      AND s.clerk_user_id = public.current_clerk_user_id()
  )
);

CREATE POLICY vendors_update_own ON public.vendors FOR UPDATE TO public
USING (EXISTS (
  SELECT 1 FROM public.stores s
  WHERE s.id = vendors.store_id
    AND s.clerk_user_id = public.current_clerk_user_id()
))
WITH CHECK (
  public.current_clerk_user_id() IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM public.stores s
    WHERE s.id = vendors.store_id
      AND s.clerk_user_id = public.current_clerk_user_id()
  )
);

CREATE POLICY vendors_delete_own ON public.vendors FOR DELETE TO public
USING (EXISTS (
  SELECT 1 FROM public.stores s
  WHERE s.id = vendors.store_id
    AND s.clerk_user_id = public.current_clerk_user_id()
));

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.vendors TO anon, authenticated;
GRANT ALL ON TABLE public.vendors TO service_role;

ALTER TABLE public.stores
  ADD COLUMN IF NOT EXISTS address text,
  ADD COLUMN IF NOT EXISTS phone text,
  ADD COLUMN IF NOT EXISTS tax_id text,
  ADD COLUMN IF NOT EXISTS low_stock_threshold_days integer DEFAULT 30,
  ADD COLUMN IF NOT EXISTS preferred_unit text DEFAULT 'each',
  ADD COLUMN IF NOT EXISTS notification_digest text DEFAULT 'weekly',
  ADD COLUMN IF NOT EXISTS notification_low_stock boolean DEFAULT true,
  ADD COLUMN IF NOT EXISTS notification_po_reminders boolean DEFAULT true,
  ADD COLUMN IF NOT EXISTS date_format text DEFAULT 'MM/DD/YYYY';
