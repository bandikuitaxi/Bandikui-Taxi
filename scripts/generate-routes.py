#!/usr/bin/env python3
import glob
import json
import os
import urllib.parse
from datetime import date

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ROUTES_FILE = os.path.join(ROOT, "routes-list.json")
OUT_DIR = os.path.join(ROOT, "routes")
SITEMAP_FILE = os.path.join(ROOT, "sitemap.xml")

BASE_URL = "https://bandikuitaxi.github.io/Bandikui-Taxi"
BRAND_NAME = "Bandikui Taxi"
CSS_VER = "17.9"
DATA_VER = "12.3"
JS_VER = "18.8"
DEFAULT_MIN_RATE = 35
DEFAULT_MAX_RATE = 40
DEFAULT_RETURN_BUF = 100
DEFAULT_MIN_FARE = 400


def fmt_fare_range(lo, hi):
    if lo == hi:
        return f"₹{hi:,}"
    return f"₹{lo:,} – ₹{hi:,}"

os.makedirs(OUT_DIR, exist_ok=True)

with open(ROUTES_FILE, "r", encoding="utf-8") as fp:
    routes = json.load(fp)

TEMPLATE = """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' 'unsafe-inline' https://unpkg.com https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; frame-src https://www.google.com https://maps.google.com; connect-src 'self' https://nzoylzpbmrskhmrkgwxp.supabase.co; base-uri 'self';" />
  <meta name="referrer" content="strict-origin-when-cross-origin" />
  <title>Bandikui to {name} Taxi Service | Cab Fare, Distance ({km} km) &amp; Online Booking | {brand}</title>
  <meta name="description" content="Book Bandikui to {name} cab ({km} km, {time}) for {cat}. {keywords}. Verified AC/Non-AC cabs, transparent estimated fare {ow_fare} one-way / {rt_fare} return." />
  <meta name="keywords" content="{keywords}, {brand}, Bandikui Junction cab, 8094006019" />
  <link rel="canonical" href="{base_url}/routes/bandikui-to-{slug}-taxi.html" />
  <meta property="og:title" content="Bandikui to {name} Taxi ({km} km) | {brand}" />
  <meta property="og:description" content="Direct cab from Bandikui Junction to {name}. Estimated fare {ow_fare}. Zero advance, verified drivers." />
  <meta property="og:type" content="website" />
  <meta property="og:url" content="{base_url}/routes/bandikui-to-{slug}-taxi.html" />
  <meta property="og:image" content="{base_url}/assets/img/{img}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:image" content="{base_url}/assets/img/{img}" />
  <meta name="theme-color" content="#ffffff" />
  <meta name="color-scheme" content="light" />
  <link rel="icon" href="../favicon.ico" />
  <link rel="apple-touch-icon" href="../assets/img/icon-192.png" />
  <link rel="manifest" href="../manifest.json" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Space+Grotesk:wght@600;700&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="../assets/css/global.css?v={css_ver}" />
  <script type="application/ld+json">
  {{
    "@context": "https://schema.org",
    "@type": "TaxiService",
    "name": "Bandikui to {name} Taxi - {brand}",
    "provider": {{
      "@type": "LocalBusiness",
      "name": "{brand}",
      "telephone": "+91-8094006019",
      "address": "Bandikui Railway Station, Dausa, Rajasthan 303313"
    }},
    "areaServed": ["Bandikui", "{name}", "Dausa", "Rajasthan"],
    "url": "{base_url}/routes/bandikui-to-{slug}-taxi.html"
  }}
  </script>
  <script type="application/ld+json">
  {faq_ld}
  </script>
</head>
<body>
<header class="bc-nav">
  <div class="bc-nav-inner">
    <a class="bc-brand" href="../index.html"><img src="../assets/img/logo.svg" alt="{brand} Logo" /><span class="bc-brand-name">Bandikui<span>Taxi</span></span></a>
    <nav class="bc-nav-links" aria-label="Main navigation">
      <a class="bc-nav-link" href="../index.html">Home</a>
      <a class="bc-nav-link" href="../p/book-cab.html">Book Cab</a>
      <a class="bc-nav-link" href="../p/track.html">Track Ride</a>
      <a class="bc-nav-link active" href="../p/destinations.html">Routes</a>
    </nav>
    <div class="bc-nav-actions">
      <a class="bc-btn bc-btn-wa bc-nav-wa" href="https://wa.me/918094006019?text={wa_text}" target="_blank" rel="noopener noreferrer">
        <span class="bc-btn-text">WhatsApp +91 80940 06019</span>
      </a>
      <button class="bc-menu-btn" type="button" aria-label="Open menu">
        <i data-lucide="menu"></i>
      </button>
    </div>
  </div>
</header>
<div class="bc-mobile-drawer" id="bc-mobile-drawer">
  <a href="../index.html">Home</a>
  <a href="../p/book-cab.html">Book Cab</a>
  <a href="../p/track.html">Track Ride</a>
  <a class="active" href="../p/destinations.html">Routes</a>
  <a href="../p/better-alternative-to-ola-uber-in.html">Why Us</a>
  <a href="../p/about.html">About &amp; Vision</a>
  <a href="../p/join-driver.html">Join as Driver</a>
  <a href="../p/support.html">Support &amp; Help</a>
  <a class="bc-mobile-cta" href="https://wa.me/918094006019?text=Namaste%20Bandikui%20Taxi%21%20Mujhe%20cab%20book%20karni%20hai%20/%20fare%20jaanna%20hai." target="_blank" rel="noopener noreferrer">WhatsApp Message / WA Call</a>
</div>

<section class="bc-page-hero">
  <span class="bc-tag" style="background:#fefce8;color:#92400e;border-color:#fde047;">{cat} &bull; {km} km &bull; ~{time}</span>
  <h1>Bandikui to {name} Taxi</h1>
  <p>Direct {cat} cab from Bandikui Junction to {name} ({km} km, ~{time}) &mdash; estimated fares, verified drivers &amp; zero advance.</p>
</section>

<main class="bc-container bc-section" style="max-width:980px;padding:20px 16px 36px;">
  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:20px;align-items:stretch;">
    <div class="bc-card" style="padding:20px;border-radius:18px;display:flex;flex-direction:column;justify-content:space-between;gap:14px;">
      <div>
        <img src="../assets/img/{img}" alt="Bandikui to {name} Cab" style="width:100%;height:210px;object-fit:cover;border-radius:14px;margin-bottom:14px;" loading="lazy" />
        <h2 style="font-size:20px;margin-bottom:8px;">Estimated Route &amp; Fare</h2>
        <p style="font-size:14px;color:#334155;margin-bottom:12px;"><b>Distance (Google Maps):</b> ~{km} km ({time})</p>
        <div class="bc-route-fare-box" style="background:#fefce8;border:1px solid #fde047;border-radius:12px;padding:12px;">
          <div class="bc-route-fare-line" style="font-size:14px;font-weight:800;color:#0f172a;">Estimated One-Way: {ow_fare} &bull; Return: {rt_fare}</div>
          <div class="bc-fare-disclaimer" style="margin:8px 0 0;background:#fffbeb;">
            <p><strong>Estimated Fare Only:</strong> This fare range is indicative and not final. Actual fare may be slightly lower or higher depending on toll tax, parking, waiting time, halts, and exact route. Please confirm the final fare directly with your driver on Call or WhatsApp before starting the trip.</p>
            <p><strong>नोट:</strong> यह केवल अनुमानित किराया है, अंतिम नहीं। टोल टैक्स, पार्किंग, वेटिंग, रुकने के समय और रास्ते के अनुसार किराया कम या ज्यादा हो सकता है। कृपया ट्रिप शुरू होने से पहले ड्राइवर से कॉल या व्हाट्सएप पर अंतिम किराया तय कर लें।</p>
          </div>
        </div>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:10px;">
        <a class="bc-btn bc-btn-volt bc-btn-shine" href="../p/book-cab.html?dest={dest_q}&km={km}" style="flex:1;min-width:170px;justify-content:center;border-radius:9999px;">Book Cab to {name} &rarr;</a>
        <a class="bc-btn bc-btn-wa" href="https://wa.me/918094006019?text={wa_text}" target="_blank" rel="noopener noreferrer" style="justify-content:center;border-radius:9999px;">WhatsApp</a>
      </div>
    </div>

    <div class="bc-card" style="padding:20px;border-radius:18px;display:flex;flex-direction:column;justify-content:space-between;gap:14px;">
      <div>
        <h2 style="font-size:20px;margin-bottom:12px;">Google Maps Route</h2>
        <iframe title="Bandikui to {name} Map" src="https://maps.google.com/maps?saddr=Bandikui+Railway+Station,+Rajasthan&amp;daddr={map_q}&amp;output=embed" style="width:100%;height:320px;border:0;border-radius:14px;background:#f1f5f9;" loading="lazy"></iframe>
        <p style="font-size:13px;color:#475569;margin-top:12px;line-height:1.5;">Pickup points: Bandikui Railway Station Exit Gate PF 1, Bus Stand, Agra Phatak, Baswa Road, Sikandra Road, nearby hotels &amp; marriage gardens.</p>
      </div>
      <a class="bc-btn bc-btn-outline" href="https://maps.google.com/maps?saddr=Bandikui+Railway+Station,+Rajasthan&amp;daddr={map_q}" target="_blank" rel="noopener noreferrer" style="width:100%;justify-content:center;border-radius:9999px;">Open Route in Google Maps &rarr;</a>
    </div>
  </div>
</main>
<script defer src="https://unpkg.com/lucide@latest"></script>
<script defer src="../assets/js/data.js?v={data_ver}"></script>
<script defer src="../assets/js/global.js?v={js_ver}"></script>
</body>
</html>
"""

generated_urls = []
for r in routes:
    km = int(r["km"])
    lo_rt = max(DEFAULT_MIN_FARE, round(km * DEFAULT_MIN_RATE)) + DEFAULT_RETURN_BUF
    hi_rt = max(DEFAULT_MIN_FARE, round(km * DEFAULT_MAX_RATE)) + DEFAULT_RETURN_BUF
    lo_ow = max(DEFAULT_MIN_FARE, lo_rt - DEFAULT_RETURN_BUF)
    hi_ow = max(DEFAULT_MIN_FARE, hi_rt - DEFAULT_RETURN_BUF)
    ow = fmt_fare_range(lo_ow, hi_ow)
    rt = fmt_fare_range(lo_rt, hi_rt)
    slug = r["slug"]
    faq_ld = json.dumps({
        "@context": "https://schema.org",
        "@type": "FAQPage",
        "mainEntity": [
            {
                "@type": "Question",
                "name": f"What is the taxi fare from Bandikui to {r['name']}?",
                "acceptedAnswer": {"@type": "Answer", "text": f"Estimated cab fare from Bandikui to {r['name']} ({km} km, ~{r['time']}) is approximately {ow} one-way and {rt} return. Actual fare may be slightly lower or higher based on toll tax, parking, waiting time, halts, and exact route; final fare is confirmed directly with the driver on Call or WhatsApp before trip start."}
            },
            {
                "@type": "Question",
                "name": f"How long does it take to reach {r['name']} from Bandikui Junction?",
                "acceptedAnswer": {"@type": "Answer", "text": f"By private cab, Bandikui to {r['name']} is approximately {km} km and takes around {r['time']} depending on traffic."}
            },
            {
                "@type": "Question",
                "name": "How can I book a Bandikui Taxi cab?",
                "acceptedAnswer": {"@type": "Answer", "text": "Book online directly through Bandikui Taxi with zero advance, or contact 24/7 dispatch on WhatsApp at +91 80940 06019."}
            }
        ]
    }, ensure_ascii=False)
    html = TEMPLATE.format(
        base_url=BASE_URL,
        brand=BRAND_NAME,
        css_ver=CSS_VER,
        data_ver=DATA_VER,
        js_ver=JS_VER,
        faq_ld=faq_ld,
        name=r["name"],
        slug=slug,
        km=km,
        time=r["time"],
        cat=r["cat"],
        img=r["img"],
        keywords=r["keywords"],
        ow_fare=ow,
        rt_fare=rt,
        dest_q=urllib.parse.quote(r["name"]),
        map_q=urllib.parse.quote_plus(r["name"] + ", Rajasthan"),
        wa_text=urllib.parse.quote(f"Namaste {BRAND_NAME}! Mujhe Bandikui se {r['name']} ({km} km) ke liye cab chahiye."),
    )
    out_path = os.path.join(OUT_DIR, f"bandikui-to-{slug}-taxi.html")
    with open(out_path, "w", encoding="utf-8") as fp:
        fp.write(html)
    generated_urls.append(f"{BASE_URL}/routes/bandikui-to-{slug}-taxi.html")

# Update sitemap.xml cleanly while preserving all public pages & blog posts
today = date.today().isoformat()
base_urls = [
    (f"{BASE_URL}/", "weekly"),
    (f"{BASE_URL}/p/book-cab.html", "weekly"),
    (f"{BASE_URL}/p/track.html", "weekly"),
    (f"{BASE_URL}/p/support.html", "weekly"),
    (f"{BASE_URL}/p/destinations.html", "weekly"),
    (f"{BASE_URL}/p/about.html", "weekly"),
    (f"{BASE_URL}/p/better-alternative-to-ola-uber-in.html", "weekly"),
    (f"{BASE_URL}/p/join-driver.html", "monthly"),
    (f"{BASE_URL}/p/privacy.html", "monthly"),
    (f"{BASE_URL}/p/terms.html", "monthly"),
]
all_entries = base_urls + [(u, "weekly") for u in generated_urls]
sitemap_items = "\n".join(
    f"  <url><loc>{u}</loc><lastmod>{today}</lastmod><changefreq>{freq}</changefreq></url>"
    for u, freq in all_entries
)
with open(SITEMAP_FILE, "w", encoding="utf-8") as fp:
    fp.write(f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{sitemap_items}\n</urlset>\n')

print(f"Generated {len(generated_urls)} route SEO pages and updated sitemap.xml ({len(all_entries)} total URLs).")
