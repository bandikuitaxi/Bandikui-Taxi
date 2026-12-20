#!/usr/bin/env python3
import json
import os
import urllib.parse
from datetime import date

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ROUTES_FILE = os.path.join(ROOT, "routes-list.json")
OUT_DIR = os.path.join(ROOT, "routes")
SITEMAP_FILE = os.path.join(ROOT, "sitemap.xml")

os.makedirs(OUT_DIR, exist_ok=True)

with open(ROUTES_FILE, "r", encoding="utf-8") as fp:
    routes = json.load(fp)

TEMPLATE = """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Bandikui to {name} Taxi Service | Cab Fare, Distance ({km} km) &amp; Online Booking | BandikuiCabs</title>
  <meta name="description" content="Book Bandikui to {name} cab ({km} km, {time}) for {cat}. {keywords}. Verified AC/Non-AC cabs, transparent estimated fare Rs.{ow_fare} one-way / Rs.{rt_fare} return." />
  <meta name="keywords" content="{keywords}, BandikuiCabs, Bandikui Junction cab, 8094006019" />
  <link rel="canonical" href="https://bandikuicabs.in/routes/bandikui-to-{slug}-taxi.html" />
  <meta property="og:title" content="Bandikui to {name} Taxi ({km} km) | BandikuiCabs" />
  <meta property="og:description" content="Direct cab from Bandikui Junction to {name}. Estimated fare Rs.{ow_fare}. Zero advance, verified drivers." />
  <meta property="og:image" content="https://bandikuicabs.in/assets/img/{img}" />
  <meta name="theme-color" content="#ffffff" />
  <meta name="color-scheme" content="light" />
  <link rel="icon" href="../favicon.ico" />
  <link rel="stylesheet" href="../assets/css/global.css?v=11.5" />
  <script type="application/ld+json">
  {{
    "@context": "https://schema.org",
    "@type": "TaxiService",
    "name": "Bandikui to {name} Taxi - BandikuiCabs",
    "provider": {{
      "@type": "LocalBusiness",
      "name": "BandikuiCabs",
      "telephone": "+91-8094006019",
      "address": "Bandikui Railway Station, Dausa, Rajasthan 303313"
    }},
    "areaServed": ["Bandikui", "{name}", "Dausa", "Rajasthan"],
    "url": "https://bandikuicabs.in/routes/bandikui-to-{slug}-taxi.html"
  }}
  </script>
</head>
<body>
<header class="bc-nav">
  <div class="bc-nav-inner">
    <a class="bc-brand" href="../index.html"><span class="bc-brand-name">Bandikui<span>Cabs</span></span></a>
    <nav class="bc-nav-links">
      <a class="bc-nav-link" href="../index.html">Home</a>
      <a class="bc-nav-link" href="../p/book-cab.html">Book Cab</a>
      <a class="bc-nav-link" href="../p/track.html">Track Ride</a>
      <a class="bc-nav-link" href="../p/drivers.html">Drivers</a>
      <a class="bc-nav-link" href="../p/destinations.html">Destinations</a>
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
  <a href="../p/drivers.html">Drivers</a>
  <a class="active" href="../p/destinations.html">Destinations</a>
  <a href="../p/blog.html">Travel Guides</a>
  <a href="../p/contact.html">Contact</a>
  <a class="bc-mobile-cta" href="https://wa.me/918094006019?text={wa_text}" target="_blank" rel="noopener noreferrer">WhatsApp +91 80940 06019</a>
</div>

<section class="bc-page-hero">
  <span class="bc-tag" style="background:#fefce8;color:#92400e;border-color:#fde047;">{cat} &bull; {km} km &bull; ~{time}</span>
  <h1>Bandikui to {name} Taxi</h1>
  <p>Dedicated {cat} cab service from Bandikui to {name} ({km} km, ~{time}). {keywords}.</p>
</section>

<main class="bc-container bc-section" style="max-width:980px;padding:24px 16px 56px;">
  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:20px;align-items:stretch;">
    <div class="bc-card" style="padding:20px;border-radius:18px;display:flex;flex-direction:column;justify-content:space-between;gap:14px;">
      <div>
        <img src="../assets/img/{img}" alt="Bandikui to {name} Cab" style="width:100%;height:210px;object-fit:cover;border-radius:14px;margin-bottom:14px;" loading="lazy" />
        <h2 style="font-size:20px;margin-bottom:8px;">Estimated Route &amp; Fare</h2>
        <p style="font-size:14px;color:#334155;margin-bottom:12px;"><b>Distance (Google Maps):</b> ~{km} km ({time})</p>
        <div style="background:#fefce8;border:1px solid #fde047;border-radius:12px;padding:12px;">
          <div style="font-size:14px;font-weight:800;color:#0f172a;">Estimated One-Way: ₹{ow_fare} &bull; Return: ₹{rt_fare}</div>
          <p style="font-size:12px;color:#78350f;margin-top:6px;line-height:1.5;"><b>Note:</b> This is an estimated fare. The final fare confirmed by the driver based on route, waiting time, and vehicle type will be final and binding.</p>
          <p style="font-size:12px;color:#78350f;margin-top:4px;line-height:1.5;"><b>नोट:</b> यह एक अनुमानित किराया है। मार्ग, प्रतीक्षा समय और वाहन के अनुसार ड्राइवर द्वारा बताया गया अंतिम किराया ही मान्य होगा।</p>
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
        <iframe title="Bandikui to {name} Map" src="https://maps.google.com/maps?saddr=Bandikui+Railway+Station,+Rajasthan&amp;daddr={map_q}&amp;output=embed" style="width:100%;height:300px;border:1px solid #e2e8f0;border-radius:14px;" loading="lazy"></iframe>
        <p style="font-size:13px;color:#475569;margin-top:12px;line-height:1.5;">Pickup points: Bandikui Railway Station Exit Gate PF 1, Bus Stand, Agra Phatak, Baswa Road, Sikandra Road, nearby hotels &amp; marriage gardens.</p>
      </div>
      <a class="bc-btn bc-btn-outline" href="https://maps.google.com/maps?saddr=Bandikui+Railway+Station,+Rajasthan&amp;daddr={map_q}" target="_blank" rel="noopener noreferrer" style="width:100%;justify-content:center;border-radius:9999px;">Open Route in Google Maps &rarr;</a>
    </div>
  </div>
</main>
<script defer src="https://unpkg.com/lucide@latest"></script>
<script defer src="../assets/js/data.js?v=11.8"></script>
<script defer src="../assets/js/global.js?v=11.8"></script>
</body>
</html>
"""

generated_urls = []
for r in routes:
    km = int(r["km"])
    rt = max(400, km * 40) + 100
    ow = max(400, rt - 100)
    slug = r["slug"]
    html = TEMPLATE.format(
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
        wa_text=urllib.parse.quote(f"Namaste BandikuiCabs! Mujhe Bandikui se {r['name']} ({km} km) ke liye cab chahiye."),
    )
    out_path = os.path.join(OUT_DIR, f"bandikui-to-{slug}-taxi.html")
    with open(out_path, "w", encoding="utf-8") as fp:
        fp.write(html)
    generated_urls.append(f"https://bandikuicabs.in/routes/bandikui-to-{slug}-taxi.html")

# Update sitemap.xml cleanly
today = date.today().isoformat()
base_urls = [
    "https://bandikuicabs.in/",
    "https://bandikuicabs.in/p/book-cab.html",
    "https://bandikuicabs.in/p/track.html",
    "https://bandikuicabs.in/p/drivers.html",
    "https://bandikuicabs.in/p/destinations.html",
    "https://bandikuicabs.in/p/blog.html",
    "https://bandikuicabs.in/p/bandikui-to-mehandipur-balaji-taxi.html",
]
all_urls = base_urls + generated_urls
sitemap_items = "\n".join(
    f"  <url><loc>{u}</loc><lastmod>{today}</lastmod><changefreq>weekly</changefreq></url>"
    for u in all_urls
)
with open(SITEMAP_FILE, "w", encoding="utf-8") as fp:
    fp.write(f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{sitemap_items}\n</urlset>\n')

print(f"Generated {len(generated_urls)} route SEO pages and updated sitemap.xml ({len(all_urls)} total URLs).")
