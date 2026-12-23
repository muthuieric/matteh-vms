-- 0000_base_tables.sql
-- The tables 0001 alters were first created by hand in the Supabase dashboard, so the
-- repository could not build a database from nothing. This file supplies them.
--
-- For NEW databases only. On an existing database every statement is a no-op
-- (IF NOT EXISTS, and functions are only created when missing), so there is no need to
-- run it there. Column types were inferred from application code: compare them with the
-- live schema before relying on them (query in README.md).

CREATE TABLE IF NOT EXISTS public.companies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  address text,
  contact_name text,
  contact_email text,
  contact_phone text,
  logo_url text,
  require_photo boolean DEFAULT false,
  ask_host boolean DEFAULT false,
  ask_purpose boolean DEFAULT false,
  ask_vehicle boolean DEFAULT false,
  custom_fields jsonb DEFAULT '[]'::jsonb,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.gates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.departments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  company_id uuid REFERENCES public.companies(id) ON DELETE SET NULL,
  gate_id uuid REFERENCES public.gates(id) ON DELETE SET NULL,
  role text NOT NULL DEFAULT 'host',
  full_name text,
  email text,
  phone text,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.hosts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  department_id uuid REFERENCES public.departments(id) ON DELETE CASCADE,
  name text NOT NULL,
  phone text,
  email text,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.visitors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  gate_id uuid REFERENCES public.gates(id) ON DELETE SET NULL,
  host_id uuid REFERENCES public.hosts(id) ON DELETE SET NULL,
  host_name text,
  host_confirmed boolean DEFAULT false,
  name text NOT NULL,
  phone text,
  id_number text,
  document_type text,
  vehicle_reg text,
  purpose text,
  photo_url text,
  custom_data jsonb,
  otp_code text,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz DEFAULT now(),
  checked_in_at timestamptz,
  checked_out_at timestamptz
);

CREATE TABLE IF NOT EXISTS public.red_flags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name text,
  id_number text,
  phone text,
  reason text,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE,
  subject text NOT NULL,
  description text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz DEFAULT now()
);

-- RLS on from the start, so nothing is exposed between this file and 0001.
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hosts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.visitors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.red_flags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;

-- ---------- Helper functions referenced by 0001 and 0002 ----------
-- Created only when missing, so an existing definition is never replaced.
DO $$
DECLARE
  fn text;
BEGIN
  FOREACH fn IN ARRAY ARRAY['get_user_company_id', 'get_my_company_id'] LOOP
    IF to_regprocedure(format('public.%I()', fn)) IS NULL THEN
      EXECUTE format($f$
        CREATE FUNCTION public.%I() RETURNS uuid
        LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
        AS 'SELECT company_id FROM public.profiles WHERE id = auth.uid()'$f$, fn);
    END IF;
  END LOOP;

  FOREACH fn IN ARRAY ARRAY['get_user_role', 'get_my_role'] LOOP
    IF to_regprocedure(format('public.%I()', fn)) IS NULL THEN
      EXECUTE format($f$
        CREATE FUNCTION public.%I() RETURNS text
        LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
        AS 'SELECT role::text FROM public.profiles WHERE id = auth.uid()'$f$, fn);
    END IF;
  END LOOP;

  -- On live projects this name belongs to a dashboard-created event trigger that enables
  -- RLS on new tables. 0002 only needs the function to exist.
  IF to_regprocedure('public.rls_auto_enable()') IS NULL THEN
    EXECUTE $f$
      CREATE FUNCTION public.rls_auto_enable() RETURNS event_trigger
      LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
      AS $body$ BEGIN NULL; END $body$
    $f$;
  END IF;
END $$;
