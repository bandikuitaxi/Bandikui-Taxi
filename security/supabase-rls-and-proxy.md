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
3. Log into [p/admin.html](../p/admin.html) with that Email & Password — the console automatically acquires a Supabase Auth JWT so `View DL`, `View RC`, `View Aadhaar`, and `View Car` generate secure 5-minute Signed URLs.

## 4. Hide Your `supabase.co` URL Behind a Cloudflare Worker / Edge Function Proxy
If you do not want `*.supabase.co` visible in browser requests or GitHub source:
1. Deploy a free **Cloudflare Worker** (e.g., `https://api.bandikuicabs.com/book`) storing `SUPABASE_URL` and `SUPABASE_SERVICE_KEY` as encrypted Cloudflare Secrets.
2. Add rate limiting, CORS (`Access-Control-Allow-Origin: https://bandikuitaxi.github.io`), and input validation inside the Worker.
3. Point the static site's `fetch()` calls to your Worker endpoint instead of calling `supabase.co` directly.
