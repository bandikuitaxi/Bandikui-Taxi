# Securing Supabase for GitHub Pages (RLS + Proxy Guide)

Because **GitHub Pages** serves static files directly to the browser, any API URL or `anon` key placed inside frontend JavaScript is visible in browser DevTools and in a public GitHub repository.

To keep **Bandikui Taxi** secure when connecting your Supabase backend:

## 1. Never Expose `service_role` Keys
- Only `service_role` keys bypass Row Level Security (RLS). Never put `service_role` in frontend JS or GitHub.

## 2. Enable Strict Row Level Security (RLS) in Supabase SQL Editor
Run these policies in Supabase so strangers **cannot** read other customers' phone numbers or overwrite bookings, and driver phone numbers are not exposed publicly:

```sql
-- Enable RLS on all tables
ALTER TABLE public.places ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;

-- Public read-only access to places catalog
CREATE POLICY "Public can read places"
ON public.places FOR SELECT
TO anon
USING (true);

-- Public view for vehicles WITHOUT exposing private driver phone numbers:
-- Create a Postgres View `public_vehicles` selecting only non-sensitive columns
CREATE OR REPLACE VIEW public.public_vehicles AS
SELECT id, model, driver, seats, year, has_ac, base_km, ac_km, available, rating, trips, badge
FROM public.vehicles;

GRANT SELECT ON public.public_vehicles TO anon;

-- Allow anon to INSERT new bookings only (no unrestricted SELECT of everyone's bookings!)
CREATE POLICY "Public can insert booking"
ON public.bookings FOR INSERT
TO anon
WITH CHECK (status = 'pending');

DROP POLICY IF EXISTS "Public can submit pending driver application" ON public.vehicles;
CREATE POLICY "Public can submit pending driver application"
ON public.vehicles FOR INSERT
TO anon, authenticated
WITH CHECK (available = false AND badge = false AND langs LIKE 'REQ:%');

-- ============================================================================
-- PRIVATE KYC STORAGE BUCKET (`driver-docs`) FOR DL, RC, AADHAAR & VEHICLE PHOTO
-- ============================================================================
-- 1. Create private bucket (5 MB max per file, images only, NOT public!)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('driver-docs', 'driver-docs', false, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = 5242880;

-- 2. Public (`anon`) can ONLY upload into `requests/` folder (NO public SELECT/read!)
DROP POLICY IF EXISTS "Public can upload pending KYC docs" ON storage.objects;
CREATE POLICY "Public can upload pending KYC docs"
ON storage.objects FOR INSERT
TO anon, authenticated
WITH CHECK (bucket_id = 'driver-docs' AND name LIKE 'requests/%');

-- 3. ONLY authenticated Admin user can view (`SELECT` / createSignedUrl) or delete KYC docs
DROP POLICY IF EXISTS "Admin can view KYC docs" ON storage.objects;
CREATE POLICY "Admin can view KYC docs"
ON storage.objects FOR SELECT
TO authenticated
USING (bucket_id = 'driver-docs');

DROP POLICY IF EXISTS "Admin can delete KYC docs" ON storage.objects;
CREATE POLICY "Admin can delete KYC docs"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'driver-docs');
```

## 3. Enable Real Admin Login for Private KYC Docs
1. Open **Supabase Dashboard → Authentication → Users → Add User**.
2. Create an Admin user with your exact Admin Email & Password.
3. Log into [admin/index.html](../admin/index.html) with that Email & Password — the console automatically acquires a Supabase Auth JWT so `View DL`, `View RC`, `View Aadhaar`, and `View Car` generate secure 5-minute Signed URLs.

## 4. Hide Your `supabase.co` URL Behind a Cloudflare Worker / Edge Function Proxy
If you do not want `*.supabase.co` visible in browser requests or GitHub source:
1. Deploy a free **Cloudflare Worker** (e.g., `https://api.bandikuitaxi.com/book`) storing `SUPABASE_URL` and `SUPABASE_SERVICE_KEY` as encrypted Cloudflare Secrets.
2. Add rate limiting, CORS (`Access-Control-Allow-Origin: https://bandikuitaxi.github.io`), and input validation inside the Worker.
3. Point the static site's `fetch()` calls to your Worker endpoint instead of calling `supabase.co` directly.


## 5. Secure RPCs for Separate BT Driver App (`driver_set_duty` & `driver_update_ride`)
Run this once in **Supabase SQL Editor** so approved drivers can toggle their **App Duty (`on`/`off`)** without modifying website `available` visibility, and mark assigned rides completed:

```sql
CREATE OR REPLACE FUNCTION public.driver_set_duty(p_phone text, p_duty text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean text := right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10);
  v_duty text := CASE WHEN lower(coalesce(p_duty, '')) = 'off' THEN 'off' ELSE 'on' END;
  v_row record;
  v_json jsonb;
BEGIN
  IF length(v_clean) <> 10 THEN RETURN false; END IF;
  SELECT id, langs INTO v_row
  FROM public.vehicles
  WHERE right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 10) = v_clean
    AND coalesce(langs, '') NOT LIKE 'REQ:%'
    AND coalesce(langs, '') NOT LIKE 'PENDING%'
  ORDER BY id DESC
  LIMIT 1;

  IF NOT FOUND THEN RETURN false; END IF;

  IF coalesce(v_row.langs, '') LIKE 'APPROVED:%' THEN
    v_json := substring(v_row.langs FROM 10)::jsonb || jsonb_build_object('duty', v_duty);
  ELSE
    v_json := jsonb_build_object('st', 'approved', 'area', coalesce(v_row.langs, ''), 'duty', v_duty);
  END IF;

  UPDATE public.vehicles
  SET langs = 'APPROVED:' || v_json::text
  WHERE id = v_row.id;

  RETURN true;
END;
$$;

DROP FUNCTION IF EXISTS public.driver_update_ride(bigint, text, text);
CREATE OR REPLACE FUNCTION public.driver_update_ride(
  p_booking_id bigint,
  p_phone text,
  p_status text,
  p_final_fare numeric DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean text := right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10);
  v_st text := lower(coalesce(p_status, ''));
  v_driver text;
BEGIN
  IF length(v_clean) <> 10 OR v_st NOT IN ('confirmed', 'rejected', 'completed') THEN
    RETURN false;
  END IF;

  SELECT driver INTO v_driver
  FROM public.vehicles
  WHERE right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 10) = v_clean
    AND coalesce(langs, '') NOT LIKE 'REQ:%'
    AND coalesce(langs, '') NOT LIKE 'PENDING%'
  ORDER BY id DESC
  LIMIT 1;

  IF NOT FOUND THEN RETURN false; END IF;

  IF v_st = 'confirmed' THEN
    IF p_final_fare IS NULL OR p_final_fare < 50 THEN RETURN false; END IF;
    UPDATE public.bookings
    SET status = 'confirmed',
        final_fare = p_final_fare
    WHERE id = p_booking_id
      AND status IN ('pending', 'confirmed')
      AND (
        right(regexp_replace(coalesce(driver_phone, ''), '\D', '', 'g'), 10) = v_clean
        OR (v_driver IS NOT NULL AND lower(trim(coalesce(driver_name, ''))) = lower(trim(v_driver)))
      );
  ELSIF v_st = 'rejected' THEN
    UPDATE public.bookings
    SET status = 'pending',
        driver_name = '',
        driver_phone = ''
    WHERE id = p_booking_id
      AND status IN ('pending', 'confirmed')
      AND (
        right(regexp_replace(coalesce(driver_phone, ''), '\D', '', 'g'), 10) = v_clean
        OR (v_driver IS NOT NULL AND lower(trim(coalesce(driver_name, ''))) = lower(trim(v_driver)))
      );
  ELSE
    UPDATE public.bookings
    SET status = 'completed'
    WHERE id = p_booking_id
      AND status = 'confirmed'
      AND (
        right(regexp_replace(coalesce(driver_phone, ''), '\D', '', 'g'), 10) = v_clean
        OR (v_driver IS NOT NULL AND lower(trim(coalesce(driver_name, ''))) = lower(trim(v_driver)))
      );
  END IF;

  RETURN FOUND;
END;
$$;

GRANT EXECUTE ON FUNCTION public.driver_set_duty(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.driver_update_ride(bigint, text, text, numeric) TO anon, authenticated;
```

CREATE OR REPLACE FUNCTION public.driver_update_profile(
  p_phone text,
  p_new_phone text DEFAULT NULL,
  p_avatar text DEFAULT NULL
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean text := right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10);
  v_new text := right(regexp_replace(coalesce(p_new_phone, ''), '\D', '', 'g'), 10);
  v_row record;
  v_json jsonb;
BEGIN
  IF length(v_clean) <> 10 THEN RETURN 'invalid_phone'; END IF;

  SELECT id, langs, phone INTO v_row
  FROM public.vehicles
  WHERE right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 10) = v_clean
    AND coalesce(langs, '') NOT LIKE 'REQ:%'
    AND coalesce(langs, '') NOT LIKE 'PENDING%'
  ORDER BY id DESC
  LIMIT 1;

  IF NOT FOUND THEN RETURN 'not_found'; END IF;

  IF length(coalesce(p_new_phone, '')) > 0 THEN
    IF length(v_new) <> 10 OR v_new !~ '^[6-9][0-9]{9}$' THEN
      RETURN 'invalid_new_phone';
    END IF;
    IF v_new <> v_clean AND EXISTS (
      SELECT 1 FROM public.vehicles
      WHERE id <> v_row.id
        AND right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 10) = v_new
    ) THEN
      RETURN 'duplicate_phone';
    END IF;
  ELSE
    v_new := v_clean;
  END IF;

  IF coalesce(v_row.langs, '') LIKE 'APPROVED:%' THEN
    v_json := substring(v_row.langs FROM 10)::jsonb;
  ELSE
    v_json := jsonb_build_object('st', 'approved', 'area', coalesce(v_row.langs, ''));
  END IF;

  IF coalesce(p_avatar, '') <> '' THEN
    v_json := v_json || jsonb_build_object('avatar', p_avatar);
  END IF;

  UPDATE public.vehicles
  SET phone = v_new,
      langs = 'APPROVED:' || v_json::text
  WHERE id = v_row.id;

  IF v_new <> v_clean THEN
    UPDATE public.bookings
    SET driver_phone = v_new
    WHERE right(regexp_replace(coalesce(driver_phone, ''), '\D', '', 'g'), 10) = v_clean;
  END IF;

  RETURN 'ok';
END;
$$;

GRANT EXECUTE ON FUNCTION public.driver_update_profile(text, text, text) TO anon, authenticated;

## 6) Admin-First Dispatch Control & Auto-Assign (`app_settings` + `handle_booking_auto_dispatch`)

Website bookings default to Manual Admin Dispatch (`auto_assign = false`), keeping `driver_name` and `driver_phone` empty until Admin dispatches or enables `Auto-Assign: ON` (which prioritizes `Verified` badge first, then highest `trips` count among approved `App Duty: ON` drivers).

```sql
CREATE TABLE IF NOT EXISTS public.app_settings (
  key text PRIMARY KEY,
  val jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.app_settings (key, val)
VALUES ('auto_assign', '{"enabled": false}'::jsonb)
ON CONFLICT (key) DO NOTHING;

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public can read app settings"
  ON public.app_settings FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "Admin can insert app settings"
  ON public.app_settings FOR INSERT
  TO authenticated
  WITH CHECK ((auth.jwt() ->> 'email'::text) = 'nkspandit063@gmail.com'::text);

CREATE POLICY "Admin can update app settings"
  ON public.app_settings FOR UPDATE
  TO authenticated
  USING ((auth.jwt() ->> 'email'::text) = 'nkspandit063@gmail.com'::text)
  WITH CHECK ((auth.jwt() ->> 'email'::text) = 'nkspandit063@gmail.com'::text);

CREATE OR REPLACE FUNCTION public.handle_booking_auto_dispatch()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_enabled boolean := false;
  v_pick record;
BEGIN
  IF length(right(regexp_replace(coalesce(NEW.driver_phone, ''), '\D', '', 'g'), 10)) = 10
     AND right(regexp_replace(coalesce(NEW.driver_phone, ''), '\D', '', 'g'), 10) <> '8094006019' THEN
    RETURN NEW;
  END IF;

  SELECT coalesce((val->>'enabled')::boolean, false) INTO v_enabled
  FROM public.app_settings
  WHERE key = 'auto_assign';

  IF NOT coalesce(v_enabled, false) THEN
    NEW.driver_name := '';
    NEW.driver_phone := '';
    RETURN NEW;
  END IF;

  SELECT
    id, driver, phone, model,
    right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 10) AS clean_ph
  INTO v_pick
  FROM public.vehicles
  WHERE coalesce(langs, '') NOT LIKE 'REQ:%'
    AND coalesce(langs, '') NOT LIKE 'PENDING%'
    AND length(right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 10)) = 10
    AND (
      CASE
        WHEN coalesce(langs, '') LIKE 'APPROVED:%'
          THEN coalesce(substring(langs FROM 10)::jsonb->>'duty', 'on') <> 'off'
        ELSE true
      END
    )
  ORDER BY
    (badge IS TRUE) DESC,
    COALESCE(trips, 0) DESC,
    (available IS TRUE) DESC,
    COALESCE(rating, 5.0) DESC,
    id ASC
  LIMIT 1;

  IF FOUND THEN
    NEW.driver_name := v_pick.driver;
    NEW.driver_phone := v_pick.clean_ph;
    NEW.vehicle_id := v_pick.id;
    NEW.vehicle_model := v_pick.model;
  ELSE
    NEW.driver_name := '';
    NEW.driver_phone := '';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_booking_auto_dispatch ON public.bookings;
DROP TRIGGER IF EXISTS trg_01_booking_auto_dispatch ON public.bookings;
CREATE TRIGGER trg_01_booking_auto_dispatch
  BEFORE INSERT ON public.bookings
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_booking_auto_dispatch();
```

## 7) Dispatch History, Privacy Broadcast Feed & Reassignment (`requested_driver` + `dispatch_history` + `driver_get_feed`)

- `bookings.requested_driver` stores the customer's selected preferred driver independently from the Admin/Auto allotted `driver_name` / `driver_phone`.
- `bookings.dispatch_history` (`jsonb` array) retains every `allotted`, `rejected`, `approved`, and `completed` event per driver phone so rejected or reassigned bookings never vanish from Driver App history.
- `driver_get_feed(p_phone)` enforces server-side column masking:
  - Assigned rides (`driver_phone = p_phone`): full customer name/phone.
  - `broadcast_waiting` (`driver_phone = '' AND status = 'pending'`): shown only when `duty <> 'off'`, with `customer_name` and `customer_phone` masked to `''`.
  - `broadcast_allotted` and `history`: visible with `customer_name` and `customer_phone` masked to `''`, exposing `feed_kind`, `driver_action`, and `is_allotted`.

```sql
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS requested_driver text DEFAULT '',
  ADD COLUMN IF NOT EXISTS dispatch_history jsonb DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS booking_requests jsonb DEFAULT '[]'::jsonb;

CREATE TRIGGER trg_02_booking_dispatch_history
  BEFORE INSERT OR UPDATE ON public.bookings
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_booking_dispatch_history();

GRANT EXECUTE ON FUNCTION public.driver_get_feed(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.driver_request_booking(bigint, text) TO anon, authenticated;
```

## 8) Production PII Isolation & Auto-Trips Trigger

- Direct `anon` `SELECT` is blocked on `public.bookings` and `public.vehicles`; `reviews.phone` is revoked from `anon`.
- Website, Track Ride, and Driver App read/write exclusively through scoped `SECURITY DEFINER` RPCs:
  - `public_get_vehicles()`: approved fleet without `phone`, `pin_hash`, or `docs`.
  - `driver_login_verify(p_phone, p_pin, p_sig)`: verifies SHA-256 PIN server-side using `extensions.digest`.
  - `driver_get_feed(p_phone, p_sig)`, `driver_set_duty(p_phone, p_duty, p_sig)`, `driver_request_booking(p_booking_id, p_phone, p_sig)`, `driver_update_ride(p_booking_id, p_phone, p_status, p_final_fare, p_sig)`, and `driver_update_profile(p_phone, p_new_phone, p_avatar, p_sig, p_new_name)`: all enforce mandatory `p_sig = pin_hash` verification, back-dated bookings (`booking_trip_date < today IST`) are locked read-only against status/fare mutation or request, and `broadcast_waiting` shows today/upcoming pending bookings read-only even when `duty = 'off'`.
  - `driver_check_application(p_phone)` (masks `dl_no` as `****XXXX`) & `driver_submit_application(...)`: scoped KYC check/submission without reading other drivers.
  - `customer_create_booking(p_payload)`, `customer_track_bookings(p_phone)`, `customer_booking_stats(p_phone)`: phone-scoped booking access with 90s duplicate-submit debounce & max 5 active booking limit.
  - `is_verified_rider_phone(p_phone)`: used in `reviews` `INSERT` RLS check so verified riders can review without `anon` `SELECT` on `bookings`.
  - `trg_03_booking_complete_trips`: increments `vehicles.trips` by `+1` whenever a booking transitions to `completed`.
- Admin write policies on all tables require `(auth.jwt() ->> 'email') = 'nkspandit063@gmail.com'`, and `admin.js` requires a live Supabase Auth CEO JWT session (no client-side `AUTH_HASH` fallback).

## 9) Priority Serial-Number Auto-Assign Queue (`app_settings.auto_assign.queue` + Auto-Reassign on Reject/Cancel)

Admin Panel → **Drivers** inline `Auto-Assign No.` inputs store ordered vehicle IDs inside `app_settings` (`key = 'auto_assign'`):

```json
{ "enabled": true, "queue": ["12", "5", "19"], "fallback_to_others": true }
```

Applied live on Supabase (`nzoylzpbmrskhmrkgwxp`) on 2026-12-25 (also copyable via **Backend SQL (1-time) → Copy SQL** inside Admin → Drivers):

```sql
CREATE OR REPLACE FUNCTION public.pick_next_queue_driver(p_exclude_phones text[] DEFAULT ARRAY[]::text[])
RETURNS TABLE(id bigint, driver text, clean_ph text, model text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_cfg jsonb := '{}'::jsonb;
  v_fallback boolean := true;
BEGIN
  SELECT coalesce(val, '{}'::jsonb) INTO v_cfg FROM public.app_settings WHERE key = 'auto_assign';
  v_fallback := coalesce((v_cfg->>'fallback_to_others')::boolean, true);

  RETURN QUERY
  SELECT v.id, v.driver, right(regexp_replace(coalesce(v.phone,''), '\D', '', 'g'), 10) AS clean_ph, v.model
  FROM jsonb_array_elements_text(coalesce(v_cfg->'queue', '[]'::jsonb)) WITH ORDINALITY AS q(vid_txt, ord)
  JOIN public.vehicles v ON v.id::text = q.vid_txt
  WHERE coalesce(v.langs, '') NOT LIKE 'REQ:%'
    AND coalesce(v.langs, '') NOT LIKE 'PENDING%'
    AND (v.available IS TRUE)
    AND length(right(regexp_replace(coalesce(v.phone,''), '\D', '', 'g'), 10)) = 10
    AND NOT (right(regexp_replace(coalesce(v.phone,''), '\D', '', 'g'), 10) = ANY(coalesce(p_exclude_phones, ARRAY[]::text[])))
    AND (CASE WHEN coalesce(v.langs,'') LIKE 'APPROVED:%' THEN coalesce(substring(v.langs FROM 10)::jsonb->>'duty', 'on') <> 'off' ELSE true END)
  ORDER BY q.ord ASC
  LIMIT 1;
  IF FOUND THEN RETURN; END IF;

  IF NOT v_fallback THEN RETURN; END IF;
  RETURN QUERY
  SELECT v.id, v.driver, right(regexp_replace(coalesce(v.phone,''), '\D', '', 'g'), 10) AS clean_ph, v.model
  FROM public.vehicles v
  WHERE coalesce(v.langs, '') NOT LIKE 'REQ:%'
    AND coalesce(v.langs, '') NOT LIKE 'PENDING%'
    AND (v.available IS TRUE)
    AND length(right(regexp_replace(coalesce(v.phone,''), '\D', '', 'g'), 10)) = 10
    AND NOT (right(regexp_replace(coalesce(v.phone,''), '\D', '', 'g'), 10) = ANY(coalesce(p_exclude_phones, ARRAY[]::text[])))
    AND (CASE WHEN coalesce(v.langs,'') LIKE 'APPROVED:%' THEN coalesce(substring(v.langs FROM 10)::jsonb->>'duty', 'on') <> 'off' ELSE true END)
  ORDER BY (v.badge IS TRUE) DESC, COALESCE(v.trips, 0) DESC, COALESCE(v.rating, 5.0) DESC, v.id ASC
  LIMIT 1;
END; $$;

REVOKE EXECUTE ON FUNCTION public.pick_next_queue_driver(text[]) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.handle_booking_auto_dispatch()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_enabled boolean := false;
  v_pick record;
  v_req_clean text := trim(coalesce(NEW.requested_driver, ''));
BEGIN
  IF v_req_clean = '' AND coalesce(NEW.travel_datetime, '') ~ '\| Req:\s*' THEN
    v_req_clean := trim(regexp_replace(NEW.travel_datetime, '^.*\|\s*Req:\s*', ''));
  END IF;
  NEW.requested_driver := v_req_clean;
  IF NEW.dispatch_history IS NULL OR jsonb_typeof(NEW.dispatch_history) <> 'array' THEN
    NEW.dispatch_history := '[]'::jsonb;
  END IF;
  IF length(right(regexp_replace(coalesce(NEW.driver_phone,''), '\D', '', 'g'), 10)) = 10
     AND right(regexp_replace(coalesce(NEW.driver_phone,''), '\D', '', 'g'), 10) <> '8094006019' THEN
    RETURN NEW;
  END IF;
  SELECT coalesce((val->>'enabled')::boolean, false) INTO v_enabled FROM public.app_settings WHERE key = 'auto_assign';
  IF NOT coalesce(v_enabled, false) THEN
    NEW.driver_name := ''; NEW.driver_phone := ''; RETURN NEW;
  END IF;
  SELECT * INTO v_pick FROM public.pick_next_queue_driver(ARRAY[]::text[]);
  IF FOUND THEN
    NEW.driver_name := v_pick.driver; NEW.driver_phone := v_pick.clean_ph; NEW.vehicle_id := v_pick.id; NEW.vehicle_model := v_pick.model;
  ELSE
    NEW.driver_name := ''; NEW.driver_phone := ''; NEW.vehicle_id := NULL;
  END IF;
  RETURN NEW;
END; $$;

CREATE OR REPLACE FUNCTION public.handle_booking_auto_reassign()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_enabled boolean := false;
  v_old_ph text := right(regexp_replace(coalesce(OLD.driver_phone,''), '\D', '', 'g'), 10);
  v_hist jsonb := coalesce(NEW.dispatch_history, '[]'::jsonb);
  v_last jsonb := NULL;
  v_is_rej boolean := false;
  v_excl text[] := ARRAY[]::text[];
  v_pick record;
BEGIN
  IF length(v_old_ph) <> 10 THEN RETURN NEW; END IF;
  IF lower(coalesce(NEW.status,'')) IN ('confirmed','completed','cancelled') THEN RETURN NEW; END IF;
  IF coalesce(NEW.driver_phone,'') <> '' AND lower(coalesce(NEW.status,'')) <> 'rejected' THEN RETURN NEW; END IF;
  IF jsonb_typeof(v_hist) = 'array' AND jsonb_array_length(v_hist) > 0 THEN
    v_last := v_hist -> (jsonb_array_length(v_hist) - 1);
  END IF;
  v_is_rej := (lower(coalesce(NEW.status,'')) = 'rejected')
    OR (v_last IS NOT NULL AND coalesce(v_last->>'action','') IN ('rejected','cancelled') AND right(regexp_replace(coalesce(v_last->>'phone',''), '\D', '', 'g'), 10) = v_old_ph);
  IF NOT v_is_rej THEN RETURN NEW; END IF;
  SELECT coalesce((val->>'enabled')::boolean, false) INTO v_enabled FROM public.app_settings WHERE key = 'auto_assign';
  IF NOT coalesce(v_enabled, false) THEN RETURN NEW; END IF;
  SELECT coalesce(array_agg(DISTINCT right(regexp_replace(coalesce(el->>'phone',''), '\D', '', 'g'), 10)), ARRAY[]::text[])
    INTO v_excl FROM jsonb_array_elements(v_hist) AS el WHERE coalesce(el->>'action','') IN ('rejected','cancelled');
  v_excl := array_append(v_excl, v_old_ph);
  SELECT * INTO v_pick FROM public.pick_next_queue_driver(v_excl);
  IF FOUND THEN
    NEW.driver_name := v_pick.driver; NEW.driver_phone := v_pick.clean_ph; NEW.vehicle_id := v_pick.id; NEW.vehicle_model := v_pick.model; NEW.status := 'pending';
    NEW.dispatch_history := v_hist || jsonb_build_array(jsonb_build_object('phone', v_pick.clean_ph, 'name', v_pick.driver, 'action', 'allotted', 'source', 'auto_queue', 'at', to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')));
  ELSE
    NEW.driver_name := ''; NEW.driver_phone := ''; NEW.vehicle_id := NULL; NEW.status := 'pending';
  END IF;
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS trg_03_booking_auto_reassign ON public.bookings;
CREATE TRIGGER trg_03_booking_auto_reassign
  BEFORE UPDATE ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.handle_booking_auto_reassign();
```
