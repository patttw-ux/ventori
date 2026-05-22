-- Invify initial schema: stores, inventory, sales, purchase orders.
-- RLS uses Clerk JWT `sub` (via auth.jwt()) matched to stores.clerk_user_id.

-- -----------------------------------------------------------------------------
-- Helper: Clerk user id from the request JWT (third-party auth / Clerk integration).
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_clerk_user_id()
RETURNS text
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(trim(auth.jwt() ->> 'sub'), '');
$$;

COMMENT ON FUNCTION public.current_clerk_user_id() IS 'Clerk user id from JWT sub claim; used by RLS policies.';

-- -----------------------------------------------------------------------------
-- Tables
-- -----------------------------------------------------------------------------
CREATE TABLE public.stores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clerk_user_id text NOT NULL,
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores (id) ON DELETE CASCADE,
  sku text,
  name text NOT NULL,
  unit text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.inventory_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores (id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products (id) ON DELETE CASCADE,
  quantity_on_hand numeric NOT NULL,
  snapshot_date date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.sales_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores (id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products (id) ON DELETE CASCADE,
  quantity_sold numeric NOT NULL,
  sale_date date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.purchase_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores (id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'approved', 'sent')),
  generated_at timestamptz NOT NULL DEFAULT now(),
  approved_at timestamptz,
  notes text
);

CREATE TABLE public.purchase_order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_order_id uuid NOT NULL REFERENCES public.purchase_orders (id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products (id) ON DELETE CASCADE,
  recommended_quantity numeric,
  approved_quantity numeric,
  reasoning text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- Indexes (FK / RLS lookups)
-- -----------------------------------------------------------------------------
CREATE INDEX stores_clerk_user_id_idx ON public.stores (clerk_user_id);
CREATE INDEX products_store_id_idx ON public.products (store_id);
CREATE INDEX inventory_snapshots_store_id_idx ON public.inventory_snapshots (store_id);
CREATE INDEX inventory_snapshots_product_id_idx ON public.inventory_snapshots (product_id);
CREATE INDEX sales_records_store_id_idx ON public.sales_records (store_id);
CREATE INDEX sales_records_product_id_idx ON public.sales_records (product_id);
CREATE INDEX purchase_orders_store_id_idx ON public.purchase_orders (store_id);
CREATE INDEX purchase_order_items_purchase_order_id_idx ON public.purchase_order_items (purchase_order_id);
CREATE INDEX purchase_order_items_product_id_idx ON public.purchase_order_items (product_id);

-- -----------------------------------------------------------------------------
-- Row Level Security
-- -----------------------------------------------------------------------------
ALTER TABLE public.stores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_order_items ENABLE ROW LEVEL SECURITY;

-- stores: only rows where clerk_user_id matches JWT sub
CREATE POLICY stores_select_own ON public.stores
  FOR SELECT TO public
  USING (
    public.current_clerk_user_id() IS NOT NULL
    AND clerk_user_id = public.current_clerk_user_id()
  );

CREATE POLICY stores_insert_own ON public.stores
  FOR INSERT TO public
  WITH CHECK (
    public.current_clerk_user_id() IS NOT NULL
    AND clerk_user_id = public.current_clerk_user_id()
  );

CREATE POLICY stores_update_own ON public.stores
  FOR UPDATE TO public
  USING (
    public.current_clerk_user_id() IS NOT NULL
    AND clerk_user_id = public.current_clerk_user_id()
  )
  WITH CHECK (
    public.current_clerk_user_id() IS NOT NULL
    AND clerk_user_id = public.current_clerk_user_id()
  );

CREATE POLICY stores_delete_own ON public.stores
  FOR DELETE TO public
  USING (
    public.current_clerk_user_id() IS NOT NULL
    AND clerk_user_id = public.current_clerk_user_id()
  );

-- products: via owning store
CREATE POLICY products_select_own ON public.products
  FOR SELECT TO public
  USING (
    EXISTS (
      SELECT 1
      FROM public.stores s
      WHERE s.id = products.store_id
        AND s.clerk_user_id = public.current_clerk_user_id()
    )
  );

CREATE POLICY products_insert_own ON public.products
  FOR INSERT TO public
  WITH CHECK (
    public.current_clerk_user_id() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.stores s
      WHERE s.id = products.store_id
        AND s.clerk_user_id = public.current_clerk_user_id()
    )
  );

CREATE POLICY products_update_own ON public.products
  FOR UPDATE TO public
  USING (
    EXISTS (
      SELECT 1
      FROM public.stores s
      WHERE s.id = products.store_id
        AND s.clerk_user_id = public.current_clerk_user_id()
    )
  )
  WITH CHECK (
    public.current_clerk_user_id() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.stores s
      WHERE s.id = products.store_id
        AND s.clerk_user_id = public.current_clerk_user_id()
    )
  );

CREATE POLICY products_delete_own ON public.products
  FOR DELETE TO public
  USING (
    EXISTS (
      SELECT 1
      FROM public.stores s
      WHERE s.id = products.store_id
        AND s.clerk_user_id = public.current_clerk_user_id()
    )
  );

-- inventory_snapshots
CREATE POLICY inventory_snapshots_select_own ON public.inventory_snapshots
  FOR SELECT TO public
  USING (
    EXISTS (
      SELECT 1
      FROM public.stores s
      WHERE s.id = inventory_snapshots.store_id
        AND s.clerk_user_id = public.current_clerk_user_id()
    )
  );

CREATE POLICY inventory_snapshots_insert_own ON public.inventory_snapshots
  FOR INSERT TO public
  WITH CHECK (
    public.current_clerk_user_id() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.stores s
      WHERE s.id = inventory_snapshots.store_id
        AND s.clerk_user_id = public.current_clerk_user_id()
    )
  );

CREATE POLICY inventory_snapshots_update_own ON public.inventory_snapshots
  FOR UPDATE TO public
  USING (
    EXISTS (
      SELECT 1
      FROM public.stores s
      WHERE s.id = inventory_snapshots.store_id
        AND s.clerk_user_id = public.current_clerk_user_id()
    )
  )
  WITH CHECK (
    public.current_clerk_user_id() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.stores s
      WHERE s.id = inventory_snapshots.store_id
        AND s.clerk_user_id = public.current_clerk_user_id()
    )
  );

CREATE POLICY inventory_snapshots_delete_own ON public.inventory_snapshots
  FOR DELETE TO public
  USING (
    EXISTS (
      SELECT 1
      FROM public.stores s
      WHERE s.id = inventory_snapshots.store_id
        AND s.clerk_user_id = public.current_clerk_user_id()
    )
  );

-- sales_records
CREATE POLICY sales_records_select_own ON public.sales_records
  FOR SELECT TO public
  USING (
    EXISTS (
      SELECT 1
      FROM public.stores s
      WHERE s.id = sales_records.store_id
        AND s.clerk_user_id = public.current_clerk_user_id()
    )
  );

CREATE POLICY sales_records_insert_own ON public.sales_records
  FOR INSERT TO public
  WITH CHECK (
    public.current_clerk_user_id() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.stores s
      WHERE s.id = sales_records.store_id
        AND s.clerk_user_id = public.current_clerk_user_id()
    )
  );

CREATE POLICY sales_records_update_own ON public.sales_records
  FOR UPDATE TO public
  USING (
    EXISTS (
      SELECT 1
      FROM public.stores s
      WHERE s.id = sales_records.store_id
        AND s.clerk_user_id = public.current_clerk_user_id()
    )
  )
  WITH CHECK (
    public.current_clerk_user_id() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.stores s
      WHERE s.id = sales_records.store_id
        AND s.clerk_user_id = public.current_clerk_user_id()
    )
  );

CREATE POLICY sales_records_delete_own ON public.sales_records
  FOR DELETE TO public
  USING (
    EXISTS (
      SELECT 1
      FROM public.stores s
      WHERE s.id = sales_records.store_id
        AND s.clerk_user_id = public.current_clerk_user_id()
    )
  );

-- purchase_orders
CREATE POLICY purchase_orders_select_own ON public.purchase_orders
  FOR SELECT TO public
  USING (
    EXISTS (
      SELECT 1
      FROM public.stores s
      WHERE s.id = purchase_orders.store_id
        AND s.clerk_user_id = public.current_clerk_user_id()
    )
  );

CREATE POLICY purchase_orders_insert_own ON public.purchase_orders
  FOR INSERT TO public
  WITH CHECK (
    public.current_clerk_user_id() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.stores s
      WHERE s.id = purchase_orders.store_id
        AND s.clerk_user_id = public.current_clerk_user_id()
    )
  );

CREATE POLICY purchase_orders_update_own ON public.purchase_orders
  FOR UPDATE TO public
  USING (
    EXISTS (
      SELECT 1
      FROM public.stores s
      WHERE s.id = purchase_orders.store_id
        AND s.clerk_user_id = public.current_clerk_user_id()
    )
  )
  WITH CHECK (
    public.current_clerk_user_id() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.stores s
      WHERE s.id = purchase_orders.store_id
        AND s.clerk_user_id = public.current_clerk_user_id()
    )
  );

CREATE POLICY purchase_orders_delete_own ON public.purchase_orders
  FOR DELETE TO public
  USING (
    EXISTS (
      SELECT 1
      FROM public.stores s
      WHERE s.id = purchase_orders.store_id
        AND s.clerk_user_id = public.current_clerk_user_id()
    )
  );

-- purchase_order_items: via purchase_orders -> stores
CREATE POLICY purchase_order_items_select_own ON public.purchase_order_items
  FOR SELECT TO public
  USING (
    EXISTS (
      SELECT 1
      FROM public.purchase_orders po
      JOIN public.stores s ON s.id = po.store_id
      WHERE po.id = purchase_order_items.purchase_order_id
        AND s.clerk_user_id = public.current_clerk_user_id()
    )
  );

CREATE POLICY purchase_order_items_insert_own ON public.purchase_order_items
  FOR INSERT TO public
  WITH CHECK (
    public.current_clerk_user_id() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.purchase_orders po
      JOIN public.stores s ON s.id = po.store_id
      WHERE po.id = purchase_order_items.purchase_order_id
        AND s.clerk_user_id = public.current_clerk_user_id()
    )
  );

CREATE POLICY purchase_order_items_update_own ON public.purchase_order_items
  FOR UPDATE TO public
  USING (
    EXISTS (
      SELECT 1
      FROM public.purchase_orders po
      JOIN public.stores s ON s.id = po.store_id
      WHERE po.id = purchase_order_items.purchase_order_id
        AND s.clerk_user_id = public.current_clerk_user_id()
    )
  )
  WITH CHECK (
    public.current_clerk_user_id() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.purchase_orders po
      JOIN public.stores s ON s.id = po.store_id
      WHERE po.id = purchase_order_items.purchase_order_id
        AND s.clerk_user_id = public.current_clerk_user_id()
    )
  );

CREATE POLICY purchase_order_items_delete_own ON public.purchase_order_items
  FOR DELETE TO public
  USING (
    EXISTS (
      SELECT 1
      FROM public.purchase_orders po
      JOIN public.stores s ON s.id = po.store_id
      WHERE po.id = purchase_order_items.purchase_order_id
        AND s.clerk_user_id = public.current_clerk_user_id()
    )
  );

-- -----------------------------------------------------------------------------
-- Grants (Supabase: anon + authenticated use RLS; service_role bypasses RLS)
-- -----------------------------------------------------------------------------
GRANT EXECUTE ON FUNCTION public.current_clerk_user_id() TO anon, authenticated, service_role;

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.stores TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.products TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.inventory_snapshots TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.sales_records TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.purchase_orders TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.purchase_order_items TO anon, authenticated;

GRANT ALL ON TABLE public.stores TO service_role;
GRANT ALL ON TABLE public.products TO service_role;
GRANT ALL ON TABLE public.inventory_snapshots TO service_role;
GRANT ALL ON TABLE public.sales_records TO service_role;
GRANT ALL ON TABLE public.purchase_orders TO service_role;
GRANT ALL ON TABLE public.purchase_order_items TO service_role;
