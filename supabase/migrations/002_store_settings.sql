-- Store configuration columns for Settings + metrics.

ALTER TABLE public.stores
ADD COLUMN IF NOT EXISTS industry text,
ADD COLUMN IF NOT EXISTS default_lead_time_days integer DEFAULT 14,
ADD COLUMN IF NOT EXISTS safety_stock_days integer DEFAULT 7,
ADD COLUMN IF NOT EXISTS reorder_frequency text DEFAULT 'weekly',
ADD COLUMN IF NOT EXISTS currency text DEFAULT 'USD',
ADD COLUMN IF NOT EXISTS timezone text DEFAULT 'America/New_York';
