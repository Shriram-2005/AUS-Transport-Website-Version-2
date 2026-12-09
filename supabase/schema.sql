-- ==============================================================================
-- AUS Transport Website - Supabase Database Schema (Fresh Setup / Clean Wipe)
-- File: supabase/schema.sql
-- Description: Sets up clean, empty tables with zero hardcoded rows.
--              Includes optional reset section to clear out legacy data.
-- ==============================================================================

-- FRESH WIPE (Uncomment the 2 lines below if you want to drop and reset all old data):
-- DROP TABLE IF EXISTS public.invoices, public.vehicles, public.drivers CASCADE;
-- DROP VIEW IF EXISTS public.vehicle_monthly_kms, public.driver_monthly_kms CASCADE;

-- 1. Create custom enum or check for user roles
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT,
  role TEXT NOT NULL DEFAULT 'admin' CHECK (role IN ('admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Enable Row Level Security (RLS)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- 2. Helper function to check if the current user is an admin
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
$$;

-- 3. Row Level Security Policies for profiles
-- Drop existing policies if re-running
DROP POLICY IF EXISTS "Admins can view all profiles" ON public.profiles;
DROP POLICY IF EXISTS "Admins can update their own profile" ON public.profiles;

-- Only authenticated admins can read profiles
CREATE POLICY "Admins can view all profiles"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (public.is_admin() OR auth.uid() = id);

-- Only admins can update their own profile
CREATE POLICY "Admins can update their own profile"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = id);

-- 4. Trigger to automatically create a profile record when an admin is created in auth.users
CREATE OR REPLACE FUNCTION public.handle_new_admin_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, role)
  VALUES (new.id, new.email, 'admin')
  ON CONFLICT (id) DO UPDATE
  SET email = EXCLUDED.email,
      updated_at = timezone('utc'::text, now());
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT OR UPDATE ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_admin_user();

-- ==============================================================================
-- INSTRUCTIONS FOR ADDING EXISTING ADMINS:
-- 1. In Supabase Dashboard -> Authentication -> Users, invite or create your admin email(s).
-- 2. The trigger above automatically adds them to public.profiles as 'admin'.
-- 3. In Supabase Dashboard -> Authentication -> Providers -> Email:
--    Turn OFF "Allow new users to sign up" to block any public signups.
-- ==============================================================================

-- 5. Invoices Table
CREATE TABLE IF NOT EXISTS public.invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_number TEXT NOT NULL UNIQUE,
  bill_date TEXT NOT NULL,
  vehicle_number TEXT NOT NULL,
  consignor JSONB NOT NULL DEFAULT '{}'::jsonb,
  consignee JSONB NOT NULL DEFAULT '{}'::jsonb,
  trips JSONB NOT NULL DEFAULT '[]'::jsonb,
  expenses JSONB NOT NULL DEFAULT '{}'::jsonb,
  net_amount NUMERIC NOT NULL DEFAULT 0,
  amount_in_words TEXT NOT NULL DEFAULT '',
  bank_details JSONB NOT NULL DEFAULT '{}'::jsonb,
  payment_status TEXT NOT NULL DEFAULT 'unpaid',
  is_locked BOOLEAN NOT NULL DEFAULT false,
  raw_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_invoices_bill_number ON public.invoices(bill_number);
CREATE INDEX IF NOT EXISTS idx_invoices_bill_date ON public.invoices(bill_date);
CREATE INDEX IF NOT EXISTS idx_invoices_vehicle_number ON public.invoices(vehicle_number);

ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow authenticated read invoices"
  ON public.invoices FOR SELECT TO authenticated USING (true);

CREATE POLICY "Allow authenticated insert invoices"
  ON public.invoices FOR INSERT TO authenticated WITH CHECK (true);

CREATE POLICY "Allow authenticated update invoices"
  ON public.invoices FOR UPDATE TO authenticated USING (true);

CREATE POLICY "Allow authenticated delete invoices"
  ON public.invoices FOR DELETE TO authenticated USING (true);

-- Allow anon access for invoices (dev / testing / public client access)
CREATE POLICY "Allow anon read invoices"
  ON public.invoices FOR SELECT TO anon USING (true);

CREATE POLICY "Allow anon insert invoices"
  ON public.invoices FOR INSERT TO anon WITH CHECK (true);

CREATE POLICY "Allow anon update invoices"
  ON public.invoices FOR UPDATE TO anon USING (true);

CREATE POLICY "Allow anon delete invoices"
  ON public.invoices FOR DELETE TO anon USING (true);

-- 6. Vehicles Table
CREATE TABLE IF NOT EXISTS public.vehicles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  registration_number TEXT NOT NULL UNIQUE,
  current_km BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_vehicles_registration ON public.vehicles(registration_number);

ALTER TABLE public.vehicles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow authenticated read vehicles"
  ON public.vehicles FOR SELECT TO authenticated USING (true);

CREATE POLICY "Allow authenticated insert vehicles"
  ON public.vehicles FOR INSERT TO authenticated WITH CHECK (true);

CREATE POLICY "Allow authenticated update vehicles"
  ON public.vehicles FOR UPDATE TO authenticated USING (true);

CREATE POLICY "Allow authenticated delete vehicles"
  ON public.vehicles FOR DELETE TO authenticated USING (true);

-- Also allow anon access for dev / testing if needed
CREATE POLICY "Allow anon read vehicles"
  ON public.vehicles FOR SELECT TO anon USING (true);

CREATE POLICY "Allow anon insert vehicles"
  ON public.vehicles FOR INSERT TO anon WITH CHECK (true);

CREATE POLICY "Allow anon update vehicles"
  ON public.vehicles FOR UPDATE TO anon USING (true);

CREATE POLICY "Allow anon delete vehicles"
  ON public.vehicles FOR DELETE TO anon USING (true);


-- 8. Auto-Sync Trigger: Updates vehicle current_km when invoices are saved
CREATE OR REPLACE FUNCTION public.sync_vehicle_km_from_invoice()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_num TEXT;
  max_km NUMERIC := 0;
  trip_item JSONB;
  c_km NUMERIC;
BEGIN
  v_num := TRIM(UPPER(NEW.vehicle_number));
  IF v_num IS NULL OR v_num = '' THEN
    RETURN NEW;
  END IF;

  -- Iterate through trips array to extract highest closingKm
  IF NEW.trips IS NOT NULL AND jsonb_typeof(NEW.trips) = 'array' THEN
    FOR trip_item IN SELECT * FROM jsonb_array_elements(NEW.trips)
    LOOP
      c_km := COALESCE((trip_item->>'closingKm')::numeric, 0);
      IF c_km > max_km THEN
        max_km := c_km;
      END IF;
    END LOOP;
  END IF;

  -- If max_km is greater than 0, update or insert vehicle current_km
  IF max_km > 0 THEN
    INSERT INTO public.vehicles (registration_number, current_km)
    VALUES (v_num, max_km)
    ON CONFLICT (registration_number)
    DO UPDATE SET
      current_km = GREATEST(public.vehicles.current_km, EXCLUDED.current_km),
      updated_at = timezone('utc'::text, now());
  END IF;

  RETURN NEW;
END;
$$;

-- 8. Auto-Sync Trigger: Safely attach trigger if public.invoices exists
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables 
    WHERE table_schema = 'public' AND table_name = 'invoices'
  ) THEN
    DROP TRIGGER IF EXISTS on_invoice_sync_vehicle_km ON public.invoices;
    CREATE TRIGGER on_invoice_sync_vehicle_km
      AFTER INSERT OR UPDATE OF trips, vehicle_number ON public.invoices
      FOR EACH ROW
      EXECUTE FUNCTION public.sync_vehicle_km_from_invoice();
  END IF;
END $$;

-- 9. Monthly Vehicle Kilometers View
-- Automatically aggregates total KMs run per month for each vehicle from invoices
CREATE OR REPLACE VIEW public.vehicle_monthly_kms AS
WITH expanded_trips AS (
  SELECT
    UPPER(TRIM(i.vehicle_number)) AS vehicle_number,
    COALESCE(
      NULLIF(t->>'date', ''),
      NULLIF(i.bill_date, '')
    ) AS trip_date_str,
    GREATEST(0, COALESCE((t->>'closingKm')::numeric, 0) - COALESCE((t->>'startingKm')::numeric, 0)) AS km_run
  FROM public.invoices i,
       jsonb_array_elements(i.trips) AS t
),
parsed_trips AS (
  SELECT
    vehicle_number,
    km_run,
    CASE
      WHEN trip_date_str ~ '^\d{1,2}-\d{1,2}-\d{4}$' THEN to_date(trip_date_str, 'DD-MM-YYYY')
      WHEN trip_date_str ~ '^\d{4}-\d{1,2}-\d{1,2}$' THEN to_date(trip_date_str, 'YYYY-MM-DD')
      WHEN trip_date_str ~ '^\d{1,2}/\d{1,2}/\d{4}$' THEN to_date(trip_date_str, 'DD/MM/YYYY')
      ELSE NULL
    END AS trip_date
  FROM expanded_trips
)
SELECT
  vehicle_number,
  to_char(trip_date, 'YYYY-MM') AS month_key,
  to_char(trip_date, 'FMMonth YYYY') AS month_name,
  SUM(km_run)::bigint AS total_kms_ran,
  COUNT(*)::int AS trip_count
FROM parsed_trips
WHERE trip_date IS NOT NULL AND km_run > 0
GROUP BY vehicle_number, to_char(trip_date, 'YYYY-MM'), to_char(trip_date, 'FMMonth YYYY')
ORDER BY vehicle_number ASC, month_key DESC;

-- Grant access on the view
GRANT SELECT ON public.vehicle_monthly_kms TO authenticated, anon;

-- Helper function: Query monthly KMs for a specific vehicle or all vehicles
CREATE OR REPLACE FUNCTION public.get_vehicle_monthly_kms(p_vehicle_number TEXT DEFAULT NULL)
RETURNS TABLE (
  vehicle_number TEXT,
  month_name TEXT,
  total_kms_ran BIGINT,
  trip_count INT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    v.vehicle_number,
    v.month_name,
    v.total_kms_ran,
    v.trip_count
  FROM public.vehicle_monthly_kms v
  WHERE p_vehicle_number IS NULL OR v.vehicle_number = UPPER(TRIM(p_vehicle_number))
  ORDER BY v.month_key DESC;
$$;

-- 10. Drivers Table
CREATE TABLE IF NOT EXISTS public.drivers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  rate_per_km NUMERIC NOT NULL DEFAULT 2.50,
  phone TEXT,
  license_number TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_drivers_name ON public.drivers(name);

ALTER TABLE public.drivers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow authenticated read drivers" ON public.drivers;
CREATE POLICY "Allow authenticated read drivers"
  ON public.drivers FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Allow authenticated insert drivers" ON public.drivers;
CREATE POLICY "Allow authenticated insert drivers"
  ON public.drivers FOR INSERT TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Allow authenticated update drivers" ON public.drivers;
CREATE POLICY "Allow authenticated update drivers"
  ON public.drivers FOR UPDATE TO authenticated USING (true);

DROP POLICY IF EXISTS "Allow authenticated delete drivers" ON public.drivers;
CREATE POLICY "Allow authenticated delete drivers"
  ON public.drivers FOR DELETE TO authenticated USING (true);

DROP POLICY IF EXISTS "Allow anon read drivers" ON public.drivers;
CREATE POLICY "Allow anon read drivers"
  ON public.drivers FOR SELECT TO anon USING (true);

DROP POLICY IF EXISTS "Allow anon insert drivers" ON public.drivers;
CREATE POLICY "Allow anon insert drivers"
  ON public.drivers FOR INSERT TO anon WITH CHECK (true);

DROP POLICY IF EXISTS "Allow anon update drivers" ON public.drivers;
CREATE POLICY "Allow anon update drivers"
  ON public.drivers FOR UPDATE TO anon USING (true);

DROP POLICY IF EXISTS "Allow anon delete drivers" ON public.drivers;
CREATE POLICY "Allow anon delete drivers"
  ON public.drivers FOR DELETE TO anon USING (true);

-- 11. Driver Monthly Kilometers & Salary View
-- Aggregates total KMs run and salary earned per month for each driver from invoices
CREATE OR REPLACE VIEW public.driver_monthly_kms AS
WITH expanded_driver_trips AS (
  SELECT
    COALESCE(
      NULLIF(TRIM(t->>'driverName'), ''),
      NULLIF(TRIM(t->>'driverId'), '')
    ) AS driver_name,
    COALESCE(
      NULLIF(t->>'date', ''),
      NULLIF(i.bill_date, '')
    ) AS trip_date_str,
    GREATEST(0, COALESCE((t->>'closingKm')::numeric, 0) - COALESCE((t->>'startingKm')::numeric, 0)) AS km_run,
    COALESCE((t->>'driverRate')::numeric, 2.50) AS rate_per_km
  FROM public.invoices i,
       jsonb_array_elements(i.trips) AS t
),
parsed_driver_trips AS (
  SELECT
    driver_name,
    km_run,
    rate_per_km,
    (km_run * rate_per_km) AS trip_salary,
    CASE
      WHEN trip_date_str ~ '^\d{1,2}-\d{1,2}-\d{4}$' THEN to_date(trip_date_str, 'DD-MM-YYYY')
      WHEN trip_date_str ~ '^\d{4}-\d{1,2}-\d{1,2}$' THEN to_date(trip_date_str, 'YYYY-MM-DD')
      WHEN trip_date_str ~ '^\d{1,2}/\d{1,2}/\d{4}$' THEN to_date(trip_date_str, 'DD/MM/YYYY')
      ELSE NULL
    END AS trip_date
  FROM expanded_driver_trips
  WHERE driver_name IS NOT NULL AND driver_name <> ''
)
SELECT
  driver_name,
  to_char(trip_date, 'YYYY-MM') AS month_key,
  to_char(trip_date, 'FMMonth YYYY') AS month_name,
  SUM(km_run)::bigint AS total_kms_ran,
  ROUND(SUM(trip_salary), 2) AS total_salary,
  COUNT(*)::int AS trip_count
FROM parsed_driver_trips
WHERE trip_date IS NOT NULL AND km_run > 0
GROUP BY driver_name, to_char(trip_date, 'YYYY-MM'), to_char(trip_date, 'FMMonth YYYY')
ORDER BY driver_name ASC, month_key DESC;

GRANT SELECT ON public.driver_monthly_kms TO authenticated, anon;

-- Helper function: Query monthly KMs and salary for a specific driver
CREATE OR REPLACE FUNCTION public.get_driver_monthly_kms(p_driver_name TEXT DEFAULT NULL)
RETURNS TABLE (
  driver_name TEXT,
  month_name TEXT,
  total_kms_ran BIGINT,
  total_salary NUMERIC,
  trip_count INT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    d.driver_name,
    d.month_name,
    d.total_kms_ran,
    d.total_salary,
    d.trip_count
  FROM public.driver_monthly_kms d
  WHERE p_driver_name IS NULL OR UPPER(TRIM(d.driver_name)) = UPPER(TRIM(p_driver_name))
  ORDER BY d.month_key DESC;
$$;

-- ==============================================================================
-- 12. Fuel Entries Table (Independent Bunk Records linked per Vehicle)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.fuel_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_number TEXT NOT NULL,
  entry_date TEXT NOT NULL,
  bill_number TEXT NOT NULL DEFAULT '',
  fuel_type TEXT NOT NULL DEFAULT 'Diesel' CHECK (fuel_type IN ('Diesel', 'Petrol')),
  liters NUMERIC(10, 2) NOT NULL DEFAULT 0,
  rate_per_liter NUMERIC(10, 2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  bunk_name TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_fuel_entries_vehicle ON public.fuel_entries(vehicle_number);
CREATE INDEX IF NOT EXISTS idx_fuel_entries_date ON public.fuel_entries(entry_date);

ALTER TABLE public.fuel_entries ENABLE ROW LEVEL SECURITY;

-- Authenticated access policies
DROP POLICY IF EXISTS "Allow authenticated read fuel_entries" ON public.fuel_entries;
CREATE POLICY "Allow authenticated read fuel_entries"
  ON public.fuel_entries FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Allow authenticated insert fuel_entries" ON public.fuel_entries;
CREATE POLICY "Allow authenticated insert fuel_entries"
  ON public.fuel_entries FOR INSERT TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Allow authenticated update fuel_entries" ON public.fuel_entries;
CREATE POLICY "Allow authenticated update fuel_entries"
  ON public.fuel_entries FOR UPDATE TO authenticated USING (true);

DROP POLICY IF EXISTS "Allow authenticated delete fuel_entries" ON public.fuel_entries;
CREATE POLICY "Allow authenticated delete fuel_entries"
  ON public.fuel_entries FOR DELETE TO authenticated USING (true);

-- Anonymous access policies (for client-side dev & fallback)
DROP POLICY IF EXISTS "Allow anon read fuel_entries" ON public.fuel_entries;
CREATE POLICY "Allow anon read fuel_entries"
  ON public.fuel_entries FOR SELECT TO anon USING (true);

DROP POLICY IF EXISTS "Allow anon insert fuel_entries" ON public.fuel_entries;
CREATE POLICY "Allow anon insert fuel_entries"
  ON public.fuel_entries FOR INSERT TO anon WITH CHECK (true);

DROP POLICY IF EXISTS "Allow anon update fuel_entries" ON public.fuel_entries;
CREATE POLICY "Allow anon update fuel_entries"
  ON public.fuel_entries FOR UPDATE TO anon USING (true);

DROP POLICY IF EXISTS "Allow anon delete fuel_entries" ON public.fuel_entries;
CREATE POLICY "Allow anon delete fuel_entries"
  ON public.fuel_entries FOR DELETE TO anon USING (true);

-- ==============================================================================
-- 13. Master Fuel Bunks Table (Optional Master Station Names)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.fuel_bunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_fuel_bunks_name ON public.fuel_bunks(name);

ALTER TABLE public.fuel_bunks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow authenticated read fuel_bunks" ON public.fuel_bunks;
CREATE POLICY "Allow authenticated read fuel_bunks"
  ON public.fuel_bunks FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Allow authenticated insert fuel_bunks" ON public.fuel_bunks;
CREATE POLICY "Allow authenticated insert fuel_bunks"
  ON public.fuel_bunks FOR INSERT TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Allow authenticated update fuel_bunks" ON public.fuel_bunks;
CREATE POLICY "Allow authenticated update fuel_bunks"
  ON public.fuel_bunks FOR UPDATE TO authenticated USING (true);

DROP POLICY IF EXISTS "Allow authenticated delete fuel_bunks" ON public.fuel_bunks;
CREATE POLICY "Allow authenticated delete fuel_bunks"
  ON public.fuel_bunks FOR DELETE TO authenticated USING (true);

DROP POLICY IF EXISTS "Allow anon read fuel_bunks" ON public.fuel_bunks;
CREATE POLICY "Allow anon read fuel_bunks"
  ON public.fuel_bunks FOR SELECT TO anon USING (true);

DROP POLICY IF EXISTS "Allow anon insert fuel_bunks" ON public.fuel_bunks;
CREATE POLICY "Allow anon insert fuel_bunks"
  ON public.fuel_bunks FOR INSERT TO anon WITH CHECK (true);

DROP POLICY IF EXISTS "Allow anon update fuel_bunks" ON public.fuel_bunks;
CREATE POLICY "Allow anon update fuel_bunks"
  ON public.fuel_bunks FOR UPDATE TO anon USING (true);

DROP POLICY IF EXISTS "Allow anon delete fuel_bunks" ON public.fuel_bunks;
CREATE POLICY "Allow anon delete fuel_bunks"
  ON public.fuel_bunks FOR DELETE TO anon USING (true);

-- ==============================================================================
-- 14. Repairs & Maintenance Entries Table (Linked per Vehicle)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.maintenance_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_number TEXT NOT NULL,
  entry_date TEXT NOT NULL,
  bill_number TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'General Routine Maintenance',
  description TEXT DEFAULT '',
  amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  workshop_name TEXT DEFAULT '',
  odometer_km BIGINT DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_maintenance_vehicle ON public.maintenance_entries(vehicle_number);
CREATE INDEX IF NOT EXISTS idx_maintenance_date ON public.maintenance_entries(entry_date);

ALTER TABLE public.maintenance_entries ENABLE ROW LEVEL SECURITY;

-- Authenticated access policies
DROP POLICY IF EXISTS "Allow authenticated read maintenance_entries" ON public.maintenance_entries;
CREATE POLICY "Allow authenticated read maintenance_entries"
  ON public.maintenance_entries FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Allow authenticated insert maintenance_entries" ON public.maintenance_entries;
CREATE POLICY "Allow authenticated insert maintenance_entries"
  ON public.maintenance_entries FOR INSERT TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Allow authenticated update maintenance_entries" ON public.maintenance_entries;
CREATE POLICY "Allow authenticated update maintenance_entries"
  ON public.maintenance_entries FOR UPDATE TO authenticated USING (true);

DROP POLICY IF EXISTS "Allow authenticated delete maintenance_entries" ON public.maintenance_entries;
CREATE POLICY "Allow authenticated delete maintenance_entries"
  ON public.maintenance_entries FOR DELETE TO authenticated USING (true);

-- Anonymous access policies (for client-side dev & fallback)
DROP POLICY IF EXISTS "Allow anon read maintenance_entries" ON public.maintenance_entries;
CREATE POLICY "Allow anon read maintenance_entries"
  ON public.maintenance_entries FOR SELECT TO anon USING (true);

DROP POLICY IF EXISTS "Allow anon insert maintenance_entries" ON public.maintenance_entries;
CREATE POLICY "Allow anon insert maintenance_entries"
  ON public.maintenance_entries FOR INSERT TO anon WITH CHECK (true);

DROP POLICY IF EXISTS "Allow anon update maintenance_entries" ON public.maintenance_entries;
CREATE POLICY "Allow anon update maintenance_entries"
  ON public.maintenance_entries FOR UPDATE TO anon USING (true);

DROP POLICY IF EXISTS "Allow anon delete maintenance_entries" ON public.maintenance_entries;
CREATE POLICY "Allow anon delete maintenance_entries"
  ON public.maintenance_entries FOR DELETE TO anon USING (true);

-- ==============================================================================
-- 15. Fleet & Business Expenses Table
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.expense_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_number TEXT NOT NULL DEFAULT 'GENERAL',
  entry_date TEXT NOT NULL,
  voucher_number TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'FASTag & Highway Toll',
  description TEXT DEFAULT '',
  amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  payment_mode TEXT NOT NULL DEFAULT 'Cash',
  paid_to TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_expenses_vehicle ON public.expense_entries(vehicle_number);
CREATE INDEX IF NOT EXISTS idx_expenses_date ON public.expense_entries(entry_date);
CREATE INDEX IF NOT EXISTS idx_expenses_category ON public.expense_entries(category);

ALTER TABLE public.expense_entries ENABLE ROW LEVEL SECURITY;

-- Authenticated access policies
DROP POLICY IF EXISTS "Allow authenticated read expense_entries" ON public.expense_entries;
CREATE POLICY "Allow authenticated read expense_entries"
  ON public.expense_entries FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Allow authenticated insert expense_entries" ON public.expense_entries;
CREATE POLICY "Allow authenticated insert expense_entries"
  ON public.expense_entries FOR INSERT TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Allow authenticated update expense_entries" ON public.expense_entries;
CREATE POLICY "Allow authenticated update expense_entries"
  ON public.expense_entries FOR UPDATE TO authenticated USING (true);

DROP POLICY IF EXISTS "Allow authenticated delete expense_entries" ON public.expense_entries;
CREATE POLICY "Allow authenticated delete expense_entries"
  ON public.expense_entries FOR DELETE TO authenticated USING (true);

-- Anonymous access policies (for client-side dev & fallback)
DROP POLICY IF EXISTS "Allow anon read expense_entries" ON public.expense_entries;
CREATE POLICY "Allow anon read expense_entries"
  ON public.expense_entries FOR SELECT TO anon USING (true);

DROP POLICY IF EXISTS "Allow anon insert expense_entries" ON public.expense_entries;
CREATE POLICY "Allow anon insert expense_entries"
  ON public.expense_entries FOR INSERT TO anon WITH CHECK (true);

DROP POLICY IF EXISTS "Allow anon update expense_entries" ON public.expense_entries;
CREATE POLICY "Allow anon update expense_entries"
  ON public.expense_entries FOR UPDATE TO anon USING (true);

DROP POLICY IF EXISTS "Allow anon delete expense_entries" ON public.expense_entries;
CREATE POLICY "Allow anon delete expense_entries"
  ON public.expense_entries FOR DELETE TO anon USING (true);

-- ==============================================================================
-- 16. Profit & Loss Analytics Reporting View & Functions
-- ==============================================================================
ALTER TABLE public.invoices ADD COLUMN IF NOT EXISTS branch TEXT DEFAULT '';
ALTER TABLE public.invoices ADD COLUMN IF NOT EXISTS tds_percentage NUMERIC DEFAULT 1.0;

CREATE OR REPLACE VIEW public.vehicle_profit_and_loss_summary AS
SELECT
  v.registration_number,
  COALESCE(i.total_freight, 0) AS total_revenue,
  COALESCE(f.total_fuel, 0) AS total_fuel,
  COALESCE(m.total_maintenance, 0) AS total_maintenance,
  COALESCE(e.total_expenses, 0) AS total_expenses,
  (COALESCE(i.total_freight, 0) - (COALESCE(f.total_fuel, 0) + COALESCE(m.total_maintenance, 0) + COALESCE(e.total_expenses, 0))) AS net_profit
FROM public.vehicles v
LEFT JOIN (
  SELECT
    vehicle_number,
    SUM(
      ROUND(
        GREATEST(0,
          COALESCE(net_amount, 0)::numeric - COALESCE((
            SELECT SUM(CASE WHEN (t->>'tollEnabled')::boolean IS TRUE THEN COALESCE((t->>'tollAmount')::numeric, 0) ELSE 0 END)
            FROM jsonb_array_elements(COALESCE(trips, '[]'::jsonb)) AS t
          ), 0)
        ) * (1.0 - COALESCE(NULLIF(raw_data->>'tdsPercentage', '')::numeric, 1.0) / 100.0)
      )
    ) AS total_freight
  FROM public.invoices
  GROUP BY vehicle_number
) i ON UPPER(TRIM(i.vehicle_number)) = UPPER(TRIM(v.registration_number))
LEFT JOIN (
  SELECT vehicle_number, SUM(COALESCE(total_amount, 0)::numeric) AS total_fuel
  FROM public.fuel_entries
  GROUP BY vehicle_number
) f ON UPPER(TRIM(f.vehicle_number)) = UPPER(TRIM(v.registration_number))
LEFT JOIN (
  SELECT vehicle_number, SUM(COALESCE(amount, 0)::numeric) AS total_maintenance
  FROM public.maintenance_entries
  GROUP BY vehicle_number
) m ON UPPER(TRIM(m.vehicle_number)) = UPPER(TRIM(v.registration_number))
LEFT JOIN (
  SELECT vehicle_number, SUM(COALESCE(amount, 0)::numeric) AS total_expenses
  FROM public.expense_entries
  GROUP BY vehicle_number
) e ON UPPER(TRIM(e.vehicle_number)) = UPPER(TRIM(v.registration_number));

-- ==============================================================================
-- 17. Fleet Executive Overview KPIs View
-- ==============================================================================
CREATE OR REPLACE VIEW public.fleet_overview_kpis AS
SELECT
  (SELECT COUNT(*) FROM public.vehicles) AS total_vehicles,
  (SELECT COUNT(*) FROM public.drivers WHERE status = 'active') AS active_drivers,
  (SELECT COUNT(*) FROM public.invoices) AS total_invoices,
  (
    SELECT COALESCE(SUM(
      ROUND(
        GREATEST(0,
          COALESCE(net_amount, 0)::numeric - COALESCE((
            SELECT SUM(CASE WHEN (t->>'tollEnabled')::boolean IS TRUE THEN COALESCE((t->>'tollAmount')::numeric, 0) ELSE 0 END)
            FROM jsonb_array_elements(COALESCE(trips, '[]'::jsonb)) AS t
          ), 0)
        ) * (1.0 - COALESCE(NULLIF(raw_data->>'tdsPercentage', '')::numeric, 1.0) / 100.0)
      )
    ), 0)
    FROM public.invoices
  ) AS total_revenue,
  (SELECT COALESCE(SUM(total_amount), 0) FROM public.fuel_entries) AS total_fuel_cost,
  (SELECT COALESCE(SUM(liters), 0) FROM public.fuel_entries) AS total_fuel_liters,
  (SELECT COALESCE(SUM(amount), 0) FROM public.maintenance_entries) AS total_maintenance_cost,
  (SELECT COALESCE(SUM(amount), 0) FROM public.expense_entries) AS total_expenses_cost,
  (
    (
      SELECT COALESCE(SUM(
        ROUND(
          GREATEST(0,
            COALESCE(net_amount, 0)::numeric - COALESCE((
              SELECT SUM(CASE WHEN (t->>'tollEnabled')::boolean IS TRUE THEN COALESCE((t->>'tollAmount')::numeric, 0) ELSE 0 END)
              FROM jsonb_array_elements(COALESCE(trips, '[]'::jsonb)) AS t
            ), 0)
          ) * (1.0 - COALESCE(NULLIF(raw_data->>'tdsPercentage', '')::numeric, 1.0) / 100.0)
        )
      ), 0)
      FROM public.invoices
    ) -
    (
      (SELECT COALESCE(SUM(total_amount), 0) FROM public.fuel_entries) +
      (SELECT COALESCE(SUM(amount), 0) FROM public.maintenance_entries) +
      (SELECT COALESCE(SUM(amount), 0) FROM public.expense_entries)
    )
  ) AS net_operating_profit;

-- ==============================================================================
-- 18. Master Trip Sheet (Excel Ledger) Dynamic Columns & Cell Overrides
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.trip_sheet_columns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  column_key TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL,
  data_type TEXT NOT NULL DEFAULT 'text' CHECK (data_type IN ('text', 'number', 'currency')),
  sort_order INT NOT NULL DEFAULT 0,
  is_default BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_trip_sheet_columns_order ON public.trip_sheet_columns(sort_order);

ALTER TABLE public.trip_sheet_columns ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow authenticated read trip_sheet_columns" ON public.trip_sheet_columns;
CREATE POLICY "Allow authenticated read trip_sheet_columns"
  ON public.trip_sheet_columns FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Allow authenticated insert trip_sheet_columns" ON public.trip_sheet_columns;
CREATE POLICY "Allow authenticated insert trip_sheet_columns"
  ON public.trip_sheet_columns FOR INSERT TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Allow authenticated update trip_sheet_columns" ON public.trip_sheet_columns;
CREATE POLICY "Allow authenticated update trip_sheet_columns"
  ON public.trip_sheet_columns FOR UPDATE TO authenticated USING (true);

DROP POLICY IF EXISTS "Allow authenticated delete trip_sheet_columns" ON public.trip_sheet_columns;
CREATE POLICY "Allow authenticated delete trip_sheet_columns"
  ON public.trip_sheet_columns FOR DELETE TO authenticated USING (true);

DROP POLICY IF EXISTS "Allow anon read trip_sheet_columns" ON public.trip_sheet_columns;
CREATE POLICY "Allow anon read trip_sheet_columns"
  ON public.trip_sheet_columns FOR SELECT TO anon USING (true);

DROP POLICY IF EXISTS "Allow anon insert trip_sheet_columns" ON public.trip_sheet_columns;
CREATE POLICY "Allow anon insert trip_sheet_columns"
  ON public.trip_sheet_columns FOR INSERT TO anon WITH CHECK (true);

DROP POLICY IF EXISTS "Allow anon update trip_sheet_columns" ON public.trip_sheet_columns;
CREATE POLICY "Allow anon update trip_sheet_columns"
  ON public.trip_sheet_columns FOR UPDATE TO anon USING (true);

DROP POLICY IF EXISTS "Allow anon delete trip_sheet_columns" ON public.trip_sheet_columns;
CREATE POLICY "Allow anon delete trip_sheet_columns"
  ON public.trip_sheet_columns FOR DELETE TO anon USING (true);

CREATE TABLE IF NOT EXISTS public.trip_sheet_cell_values (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  row_key TEXT NOT NULL,
  column_key TEXT NOT NULL,
  value TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  UNIQUE(row_key, column_key)
);

CREATE INDEX IF NOT EXISTS idx_trip_sheet_cells_row ON public.trip_sheet_cell_values(row_key);
CREATE INDEX IF NOT EXISTS idx_trip_sheet_cells_col ON public.trip_sheet_cell_values(column_key);

ALTER TABLE public.trip_sheet_cell_values ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow authenticated read trip_sheet_cell_values" ON public.trip_sheet_cell_values;
CREATE POLICY "Allow authenticated read trip_sheet_cell_values"
  ON public.trip_sheet_cell_values FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Allow authenticated insert trip_sheet_cell_values" ON public.trip_sheet_cell_values;
CREATE POLICY "Allow authenticated insert trip_sheet_cell_values"
  ON public.trip_sheet_cell_values FOR INSERT TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Allow authenticated update trip_sheet_cell_values" ON public.trip_sheet_cell_values;
CREATE POLICY "Allow authenticated update trip_sheet_cell_values"
  ON public.trip_sheet_cell_values FOR UPDATE TO authenticated USING (true);

DROP POLICY IF EXISTS "Allow authenticated delete trip_sheet_cell_values" ON public.trip_sheet_cell_values;
CREATE POLICY "Allow authenticated delete trip_sheet_cell_values"
  ON public.trip_sheet_cell_values FOR DELETE TO authenticated USING (true);

DROP POLICY IF EXISTS "Allow anon read trip_sheet_cell_values" ON public.trip_sheet_cell_values;
CREATE POLICY "Allow anon read trip_sheet_cell_values"
  ON public.trip_sheet_cell_values FOR SELECT TO anon USING (true);

DROP POLICY IF EXISTS "Allow anon insert trip_sheet_cell_values" ON public.trip_sheet_cell_values;
CREATE POLICY "Allow anon insert trip_sheet_cell_values"
  ON public.trip_sheet_cell_values FOR INSERT TO anon WITH CHECK (true);

DROP POLICY IF EXISTS "Allow anon update trip_sheet_cell_values" ON public.trip_sheet_cell_values;
CREATE POLICY "Allow anon update trip_sheet_cell_values"
  ON public.trip_sheet_cell_values FOR UPDATE TO anon USING (true);

DROP POLICY IF EXISTS "Allow anon delete trip_sheet_cell_values" ON public.trip_sheet_cell_values;
CREATE POLICY "Allow anon delete trip_sheet_cell_values"
  ON public.trip_sheet_cell_values FOR DELETE TO anon USING (true);

-- ============================================================================
-- 19. DOCUMENTS VAULT (CUSTOM CATEGORIES + VEHICLE/CATEGORY DOCUMENTS)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.document_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_document_categories_order ON public.document_categories(sort_order);

ALTER TABLE public.document_categories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow authenticated read document_categories" ON public.document_categories;
CREATE POLICY "Allow authenticated read document_categories"
  ON public.document_categories FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Allow authenticated insert document_categories" ON public.document_categories;
CREATE POLICY "Allow authenticated insert document_categories"
  ON public.document_categories FOR INSERT TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Allow authenticated update document_categories" ON public.document_categories;
CREATE POLICY "Allow authenticated update document_categories"
  ON public.document_categories FOR UPDATE TO authenticated USING (true);

DROP POLICY IF EXISTS "Allow authenticated delete document_categories" ON public.document_categories;
CREATE POLICY "Allow authenticated delete document_categories"
  ON public.document_categories FOR DELETE TO authenticated USING (true);

DROP POLICY IF EXISTS "Allow anon read document_categories" ON public.document_categories;
CREATE POLICY "Allow anon read document_categories"
  ON public.document_categories FOR SELECT TO anon USING (true);

DROP POLICY IF EXISTS "Allow anon insert document_categories" ON public.document_categories;
CREATE POLICY "Allow anon insert document_categories"
  ON public.document_categories FOR INSERT TO anon WITH CHECK (true);

DROP POLICY IF EXISTS "Allow anon update document_categories" ON public.document_categories;
CREATE POLICY "Allow anon update document_categories"
  ON public.document_categories FOR UPDATE TO anon USING (true);

DROP POLICY IF EXISTS "Allow anon delete document_categories" ON public.document_categories;
CREATE POLICY "Allow anon delete document_categories"
  ON public.document_categories FOR DELETE TO anon USING (true);

CREATE TABLE IF NOT EXISTS public.documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  folder_key TEXT NOT NULL,
  folder_type TEXT NOT NULL DEFAULT 'vehicle' CHECK (folder_type IN ('vehicle', 'category')),
  title TEXT NOT NULL,
  doc_type TEXT NOT NULL DEFAULT 'Other',
  source_type TEXT NOT NULL DEFAULT 'drive_link' CHECK (source_type IN ('drive_link', 'pdf')),
  drive_url TEXT DEFAULT '',
  file_name TEXT DEFAULT '',
  file_size BIGINT DEFAULT 0,
  mime_type TEXT DEFAULT '',
  file_data TEXT DEFAULT '',
  expiry_date TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_documents_folder_key ON public.documents(folder_key);
CREATE INDEX IF NOT EXISTS idx_documents_order ON public.documents(sort_order);

ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow authenticated read documents" ON public.documents;
CREATE POLICY "Allow authenticated read documents"
  ON public.documents FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Allow authenticated insert documents" ON public.documents;
CREATE POLICY "Allow authenticated insert documents"
  ON public.documents FOR INSERT TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Allow authenticated update documents" ON public.documents;
CREATE POLICY "Allow authenticated update documents"
  ON public.documents FOR UPDATE TO authenticated USING (true);

DROP POLICY IF EXISTS "Allow authenticated delete documents" ON public.documents;
CREATE POLICY "Allow authenticated delete documents"
  ON public.documents FOR DELETE TO authenticated USING (true);

DROP POLICY IF EXISTS "Allow anon read documents" ON public.documents;
CREATE POLICY "Allow anon read documents"
  ON public.documents FOR SELECT TO anon USING (true);

DROP POLICY IF EXISTS "Allow anon insert documents" ON public.documents;
CREATE POLICY "Allow anon insert documents"
  ON public.documents FOR INSERT TO anon WITH CHECK (true);

DROP POLICY IF EXISTS "Allow anon update documents" ON public.documents;
CREATE POLICY "Allow anon update documents"
  ON public.documents FOR UPDATE TO anon USING (true);

DROP POLICY IF EXISTS "Allow anon delete documents" ON public.documents;
CREATE POLICY "Allow anon delete documents"
  ON public.documents FOR DELETE TO anon USING (true);

-- ============================================================================
-- 20. Driver Advances Table (Monthly Salary Advances Paid to Drivers)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.driver_advances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_id UUID REFERENCES public.drivers(id) ON DELETE CASCADE,
  driver_name TEXT NOT NULL,
  month_key TEXT NOT NULL, -- Format: YYYY-MM (e.g., 2026-11)
  amount NUMERIC NOT NULL DEFAULT 0,
  notes TEXT DEFAULT '',
  advance_date TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_driver_advances_driver_month
  ON public.driver_advances(driver_id, month_key);

ALTER TABLE public.driver_advances ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow authenticated read driver_advances" ON public.driver_advances;
CREATE POLICY "Allow authenticated read driver_advances"
  ON public.driver_advances FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Allow authenticated insert driver_advances" ON public.driver_advances;
CREATE POLICY "Allow authenticated insert driver_advances"
  ON public.driver_advances FOR INSERT TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Allow authenticated update driver_advances" ON public.driver_advances;
CREATE POLICY "Allow authenticated update driver_advances"
  ON public.driver_advances FOR UPDATE TO authenticated USING (true);

DROP POLICY IF EXISTS "Allow authenticated delete driver_advances" ON public.driver_advances;
CREATE POLICY "Allow authenticated delete driver_advances"
  ON public.driver_advances FOR DELETE TO authenticated USING (true);

DROP POLICY IF EXISTS "Allow anon read driver_advances" ON public.driver_advances;
CREATE POLICY "Allow anon read driver_advances"
  ON public.driver_advances FOR SELECT TO anon USING (true);

DROP POLICY IF EXISTS "Allow anon insert driver_advances" ON public.driver_advances;
CREATE POLICY "Allow anon insert driver_advances"
  ON public.driver_advances FOR INSERT TO anon WITH CHECK (true);

DROP POLICY IF EXISTS "Allow anon update driver_advances" ON public.driver_advances;
CREATE POLICY "Allow anon update driver_advances"
  ON public.driver_advances FOR UPDATE TO anon USING (true);

DROP POLICY IF EXISTS "Allow anon delete driver_advances" ON public.driver_advances;
CREATE POLICY "Allow anon delete driver_advances"
  ON public.driver_advances FOR DELETE TO anon USING (true);









