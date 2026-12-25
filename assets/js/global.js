(function () {
  var DATA = window.BC_DATA || {};
  var sb = window.BC_SB || null;
  var WA_NUMBER = DATA.whatsapp || "918094006019";

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  var DEFAULT_PICKUP = "Bandikui Railway Station (Exit Gate, Platform 1)";
  function normalizeSiteUrl(url) {
    if (!url || url.origin !== window.location.origin) return url;
    var p = url.pathname || "/";
    if (/\/p\/(posts|routes|assets)\//i.test(p)) {
      p = p.replace(/\/p\/(posts|routes|assets)\//gi, "/$1/");
    }
    if (/\/p\/p\//i.test(p)) {
      p = p.replace(/\/p\/p\//gi, "/p/");
    }
    if (/\/(posts|routes)\/\1\//i.test(p)) {
      p = p.replace(/\/(posts|routes)\/\1\//gi, "/$1/");
    }
    url.pathname = p;
    return url;
  }

  function getSiteRoot() {
    var sc = document.querySelector('script[src*="assets/js/global.js"]');
    if (sc && sc.src) {
      var cut = sc.src.indexOf("assets/js/global.js");
      if (cut !== -1) return sc.src.slice(0, cut).replace(/\/(p|posts|routes)\/?$/i, "/");
    }
    var p = window.location.pathname || "/";
    if (p.indexOf("/Bandikui-Taxi/") === 0 || p === "/Bandikui-Taxi") {
      return window.location.origin + "/Bandikui-Taxi/";
    }
    if (p.indexOf("/Bandikui Taxi/") === 0 || p === "/Bandikui Taxi") {
      return window.location.origin + "/Bandikui Taxi/";
    }
    var idx = p.search(/\/(p|posts|routes)\//i);
    if (idx !== -1) return window.location.origin + p.slice(0, idx + 1);
    return window.location.origin + p.replace(/[^/]*$/, "");
  }
  var VERIFIED_TICK_SVG = '<svg style="width:16px;height:16px;flex-shrink:0;vertical-align:-2px;" viewBox="0 0 16 16" fill="none" aria-label="Verified"><path fill="#2563eb" d="M8 0l2 1.3 2.4-.1 1 2.2 2 1.3-.4 2.4 1 2.2-1.6 1.8-.3 2.4-2.3.7-1.5 1.8-2.3-.7-2.3.7-1.5-1.8-2.3-.7-.3-2.4L0 9.3l1-2.2-.4-2.4 2-1.3 1-2.2 2.4.1L8 0z"/><path fill="#fff" d="M10.4 5.2L7.2 8.6 6.1 7.5a.7.7 0 0 0-.9 1l1.5 1.6a.7.7 0 0 0 1 0l3.7-3.9a.7.7 0 0 0-1-1z"/></svg>';

  function normText(str) {
    return String(str || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  }

  var FARE_CFG_STORAGE_KEY = "bt_fare_config_v1";
  var DEFAULT_TAXI_MULTS = { other: 1, hatchback: 1, sedan: 1.17, suv: 1.42, tempo: 2 };
  var ALLOWED_ROUTE_CATS = ["City", "Temple", "Heritage", "Hospital", "Wildlife", "Town"];
  var DEFAULT_FARE_CFG = {
    min_rate: 35,
    max_rate: 40,
    return_buf: 100,
    min_fare: 400,
    taxi_mults: { other: 1, hatchback: 1, sedan: 1.17, suv: 1.42, tempo: 2 },
    route_overrides: {}
  };
  var FARE_DISCLAIMER_HTML =
    '<p><strong>Estimated Fare Only:</strong> This fare range is indicative and not final. Actual fare may be slightly lower or higher depending on toll tax, parking, waiting time, halts, and exact route. Please confirm the final fare directly with your driver on Call or WhatsApp before starting the trip.</p>' +
    '<p><strong>नोट:</strong> यह केवल अनुमानित किराया है, अंतिम नहीं। टोल टैक्स, पार्किंग, वेटिंग, रुकने के समय और रास्ते के अनुसार किराया कम या ज्यादा हो सकता है। कृपया ट्रिप शुरू होने से पहले ड्राइवर से कॉल या व्हाट्सएप पर अंतिम किराया तय कर लें।</p>';

  function sanitizeTaxiMults(raw) {
    var src = (raw && typeof raw === "object") ? raw : {};
    var out = {};
    Object.keys(DEFAULT_TAXI_MULTS).forEach(function (k) {
      var v = Number(src[k]);
      if (!isFinite(v) || v < 0.5 || v > 5) v = DEFAULT_TAXI_MULTS[k];
      out[k] = Math.round(v * 100) / 100;
    });
    return out;
  }

  function sanitizeRouteOverrides(raw) {
    var out = {};
    if (!raw || typeof raw !== "object") return out;
    var keys = Object.keys(raw).slice(0, 150);
    keys.forEach(function (rawKey) {
      var k = normText(rawKey);
      var item = raw[rawKey];
      if (!k || !item || typeof item !== "object") return;
      var label = String(item.label || rawKey).trim().slice(0, 80);
      var catRaw = String(item.cat || "").trim();
      var cat = ALLOWED_ROUTE_CATS.find(function (c) { return c.toLowerCase() === catRaw.toLowerCase(); }) || "";
      var dur = String(item.dur || "").trim().slice(0, 32);
      var kmRaw = Math.round(Number(item.km) || 0);
      var ovKm = (isFinite(kmRaw) && kmRaw >= 1 && kmRaw <= 2000) ? kmRaw : 0;
      function posInt(x) {
        var n = Math.round(Number(x) || 0);
        return (isFinite(n) && n >= 50 && n <= 200000) ? n : 0;
      }
      var owMin = posInt(item.ow_min);
      var owMax = posInt(item.ow_max);
      var rtMin = posInt(item.rt_min);
      var rtMax = posInt(item.rt_max);
      if (owMin && !owMax) owMax = owMin;
      if (owMax && !owMin) owMin = owMax;
      if (owMax < owMin) owMax = owMin;
      if (rtMin && !rtMax) rtMax = rtMin;
      if (rtMax && !rtMin) rtMin = rtMax;
      if (rtMax < rtMin) rtMax = rtMin;
      if (!cat && !dur && !ovKm && !owMin && !rtMin) return;
      out[k] = { label: label, cat: cat, dur: dur, km: ovKm, ow_min: owMin, ow_max: owMax, rt_min: rtMin, rt_max: rtMax };
    });
    return out;
  }

  function sanitizeFareCfg(raw) {
    var src = (raw && typeof raw === "object") ? raw : {};
    var minR = Number(src.min_rate);
    var maxR = Number(src.max_rate);
    var buf = Number(src.return_buf);
    var floor = Number(src.min_fare);
    if (!isFinite(minR) || minR <= 0 || minR > 500) minR = DEFAULT_FARE_CFG.min_rate;
    if (!isFinite(maxR) || maxR <= 0 || maxR > 500) maxR = DEFAULT_FARE_CFG.max_rate;
    if (maxR < minR) maxR = minR;
    if (!isFinite(buf) || buf < 0 || buf > 10000) buf = DEFAULT_FARE_CFG.return_buf;
    if (!isFinite(floor) || floor < 0 || floor > 50000) floor = DEFAULT_FARE_CFG.min_fare;
    return {
      min_rate: Math.round(minR * 100) / 100,
      max_rate: Math.round(maxR * 100) / 100,
      return_buf: Math.round(buf),
      min_fare: Math.round(floor),
      taxi_mults: sanitizeTaxiMults(src.taxi_mults || src.cab_mults),
      route_overrides: sanitizeRouteOverrides(src.route_overrides)
    };
  }

  var FARE_CFG = (function () {
    try {
      var raw = JSON.parse(localStorage.getItem(FARE_CFG_STORAGE_KEY) || "null");
      if (raw && typeof raw === "object") return sanitizeFareCfg(raw);
    } catch (e) {}
    return sanitizeFareCfg(DEFAULT_FARE_CFG);
  })();

  var fareConfigListeners = [];
  var fareConfigSyncedAt = 0;

  function getFareConfig() {
    return sanitizeFareCfg(FARE_CFG);
  }

  function getTaxiMult(taxiId) {
    var cm = (FARE_CFG && FARE_CFG.taxi_mults) || DEFAULT_TAXI_MULTS;
    var v = Number(cm[taxiId]);
    if (isFinite(v) && v >= 0.5 && v <= 5) return v;
    var d = Number(DEFAULT_TAXI_MULTS[taxiId]);
    return (isFinite(d) && d > 0) ? d : 1;
  }

  var ROUTE_OVERRIDE_ALIASES = {
    "dausa": ["dausa", "dausa city", "dausa city district hq"],
    "mehndipur balaji temple": ["mehndipur balaji temple", "mehndipur balaji", "balaji", "balaji darshan", "shri mehndipur balaji"],
    "abhaneri chand baori": ["abhaneri chand baori", "abhaneri", "abhaneri chand baori harshat mata", "chand baori"],
    "harshat mata temple abhaneri": ["harshat mata temple abhaneri", "harshat mata temple", "harshat mata"],
    "bhangarh fort": ["bhangarh fort", "bhangarh"],
    "narayani mata temple": ["narayani mata temple", "narayani mata temple alwar", "narayani mata"],
    "sariska tiger reserve": ["sariska tiger reserve", "sariska", "sariska tiger reserve pandupol"],
    "pandupol hanuman ji temple": ["pandupol hanuman ji temple", "pandupol hanuman temple", "pandupol"],
    "jaipur city airport jai": ["jaipur city airport jai", "jaipur city airport", "jaipur", "jaipur airport", "jaipur airport jai"],
    "ranthambore national park": ["ranthambore national park", "ranthambore"],
    "agra taj mahal": ["agra taj mahal", "agra taj mahal fatehpur sikri", "agra", "taj mahal"],
    "khatu shyam ji temple": ["khatu shyam ji temple", "khatu shyam ji", "khatu shyam", "khatu"],
    "salasar balaji temple": ["salasar balaji temple", "salasar balaji", "salasar"],
    "ajmer sharif pushkar temple": ["ajmer sharif pushkar temple", "ajmer sharif pushkar", "ajmer pushkar", "ajmer", "pushkar"],
    "delhi igi airport t3": ["delhi igi airport t3", "delhi ncr igi airport del", "delhi airport", "delhi igi airport", "igi airport", "delhi"]
  };
  var ROUTE_ALIAS_TO_GROUP = (function () {
    var m = {};
    Object.keys(ROUTE_OVERRIDE_ALIASES).forEach(function (canon) {
      ROUTE_OVERRIDE_ALIASES[canon].forEach(function (a) { m[a] = canon; });
    });
    return m;
  })();

  function getRouteOverride(routeName) {
    if (!routeName) return null;
    var map = FARE_CFG && FARE_CFG.route_overrides;
    if (!map || typeof map !== "object") return null;
    var k = normText(routeName);
    if (!k) return null;
    if (map[k]) return map[k];
    var group = ROUTE_ALIAS_TO_GROUP[k];
    if (group) {
      var list = ROUTE_OVERRIDE_ALIASES[group] || [];
      for (var i = 0; i < list.length; i++) {
        if (map[list[i]]) return map[list[i]];
      }
    }
    return null;
  }

  function resolveRouteKm(routeName, fallbackKm) {
    var ov = getRouteOverride(routeName);
    if (ov && Number(ov.km) > 0) return Number(ov.km);
    return Number(fallbackKm) || 0;
  }

  function resolveRouteDur(routeName, fallbackDur) {
    var ov = getRouteOverride(routeName);
    if (ov && ov.dur) return String(ov.dur);
    return String(fallbackDur || "");
  }

  function onFareConfigChange(fn) {
    if (typeof fn === "function" && fareConfigListeners.indexOf(fn) === -1) {
      fareConfigListeners.push(fn);
    }
  }

  function notifyFareConfigListeners() {
    fareConfigListeners.forEach(function (fn) {
      try { fn(getFareConfig()); } catch (e) {}
    });
    try {
      window.dispatchEvent(new CustomEvent("bc:fare-config", { detail: getFareConfig() }));
    } catch (e) {}
  }

  function calcFareRange(oneWayKm, tripType, pkgKm, mult, routeName) {
    var pk = Number(pkgKm) || 0;
    var km = pk <= 0 ? resolveRouteKm(routeName, oneWayKm) : (Number(oneWayKm) || 0);
    var m = Number(mult) > 0 ? Number(mult) : 1;
    var cfg = FARE_CFG;
    var isOw = tripType === "oneway" || tripType === "one-way" || tripType === "1-way";
    var minBase = 0;
    var maxBase = 0;
    var ov = (pk <= 0 && routeName) ? getRouteOverride(routeName) : null;
    if (ov && isOw && (ov.ow_min > 0 || ov.ow_max > 0)) {
      minBase = ov.ow_min > 0 ? ov.ow_min : ov.ow_max;
      maxBase = ov.ow_max > 0 ? ov.ow_max : ov.ow_min;
    } else if (ov && !isOw && (ov.rt_min > 0 || ov.rt_max > 0)) {
      minBase = ov.rt_min > 0 ? ov.rt_min : ov.rt_max;
      maxBase = ov.rt_max > 0 ? ov.rt_max : ov.rt_min;
    } else if (pk > 0) {
      minBase = Math.max(cfg.min_fare, Math.round(pk * (cfg.min_rate / 2))) + cfg.return_buf;
      maxBase = Math.max(cfg.min_fare, Math.round(pk * (cfg.max_rate / 2))) + cfg.return_buf;
    } else if (km > 0) {
      var minRt = Math.max(cfg.min_fare, Math.round(km * cfg.min_rate)) + cfg.return_buf;
      var maxRt = Math.max(cfg.min_fare, Math.round(km * cfg.max_rate)) + cfg.return_buf;
      minBase = isOw ? Math.max(cfg.min_fare, minRt - cfg.return_buf) : minRt;
      maxBase = isOw ? Math.max(cfg.min_fare, maxRt - cfg.return_buf) : maxRt;
    } else {
      return { min: 0, max: 0 };
    }
    if (m !== 1) {
      minBase = Math.round((minBase * m) / 50) * 50;
      maxBase = Math.round((maxBase * m) / 50) * 50;
    }
    if (maxBase < minBase) maxBase = minBase;
    return { min: minBase, max: maxBase };
  }

  function formatFareRange(range) {
    if (!range || !(range.max > 0)) return "";
    var lo = Number(range.min) > 0 ? Number(range.min) : Number(range.max);
    var hi = Math.max(lo, Number(range.max));
    if (lo === hi) return "\u20B9" + hi.toLocaleString("en-IN");
    return "\u20B9" + lo.toLocaleString("en-IN") + " \u2013 \u20B9" + hi.toLocaleString("en-IN");
  }

  function calcFare(oneWayKm, tripType, pkgKm) {
    return calcFareRange(oneWayKm, tripType, pkgKm, 1).max;
  }

  function updateStaticPhotoCardFares() {
    document.querySelectorAll("[data-fare-km]").forEach(function (el) {
      var km = Number(el.getAttribute("data-fare-km")) || 0;
      if (km <= 0) return;
      var trip = el.getAttribute("data-fare-trip") || "sameday";
      var rName = el.getAttribute("data-fare-name") || "";
      var effKm = resolveRouteKm(rName, km);
      var txt = formatFareRange(calcFareRange(effKm, trip, 0, 1, rName));
      if (txt) el.textContent = txt + " \u2192";
      var card = el.closest(".bc-photo-card");
      var pill = card ? card.querySelector(".bc-photo-pill") : null;
      if (pill) {
        if (!pill.dataset.origPill) pill.dataset.origPill = pill.textContent.trim();
        var orig = pill.dataset.origPill;
        var durPart = orig.indexOf("\u2022") !== -1 ? orig.split("\u2022").slice(1).join("\u2022").trim() : "";
        var effDur = resolveRouteDur(rName, durPart);
        pill.textContent = effKm + " km" + (effDur ? (" \u2022 " + effDur) : "");
      }
    });
  }

  var STALE_SEED_PLACES = {
    "bhangarh fort": { staleKm: 90, km: 34, duration: "50 mins" },
    "mehndipur balaji": { staleKm: 55, km: 35, duration: "45 mins" },
    "abhaneri chand baori": { staleKm: 20, km: 7, duration: "15 mins" },
    "harshat mata": { staleKm: 22, km: 7, duration: "15 mins" },
    "sariska tiger reserve": { staleKm: 95, km: 62, duration: "1 hr 25 mins" },
    "pandupol hanuman": { staleKm: 95, km: 58, duration: "1 hr 20 mins" },
    "dausa fort": { staleKm: 35, km: 38, duration: "45 mins" },
    "bhandarej": { staleKm: 15, km: 28, duration: "38 mins" },
    "geejgarh": { staleKm: 30, km: 22, duration: "32 mins" },
    "neelkanth": { staleKm: 70, km: 76, duration: "1 hr 40 mins" },
    "jhajhirampura": { staleKm: 45, km: 19, duration: "28 mins" },
    "kankwari": { staleKm: 100, km: 88, duration: "2 hrs" },
    "siliserh": { staleKm: 110, km: 74, duration: "1 hr 45 mins" },
    "bhadrawati": { staleKm: 15, km: 35, duration: "45 mins" }
  };

  function getStaleSeedFix(name, remoteKm) {
    var n = normText(name);
    if (!n) return null;
    var kmNum = Number(remoteKm) || 0;
    var fKeys = Object.keys(STALE_SEED_PLACES);
    for (var i = 0; i < fKeys.length; i++) {
      var fk = fKeys[i];
      if (n.indexOf(fk) !== -1) {
        var fix = STALE_SEED_PLACES[fk];
        if (kmNum === fix.staleKm) return fix;
      }
    }
    return null;
  }

  function mergePlaces(canonical, remote) {
    var base = (Array.isArray(canonical) ? canonical : []).map(function (item) {
      return Object.assign({}, item);
    });
    if (!Array.isArray(remote) || !remote.length) return base;
    var keys = ["abhaneri", "chand baori", "harshat", "balaji", "mehndipur", "mehandipur", "bhangarh", "dausa", "narayani", "sariska", "pandupol", "jaipur", "ranthambore", "agra", "taj", "khatu", "delhi", "igi", "ajmer", "pushkar", "salasar"];
    var byNorm = {};
    var seenKeys = {};
    base.forEach(function (d) {
      var n = normText(d.name);
      var ov = getRouteOverride(d.name);
      if (ov && (ov.cat || ov.dur || ov.km > 0)) {
        if (ov.cat) { d.category = ov.cat.toLowerCase(); d.type = ov.cat.toLowerCase(); }
        if (ov.dur) d.duration = ov.dur;
        if (ov.km > 0) d.km = ov.km;
      }
      if (n) byNorm[n] = d;
      keys.forEach(function (k) { if (n.indexOf(k) !== -1) seenKeys[k] = true; });
    });
    remote.forEach(function (p) {
      var n = normText(p.name);
      if (!n) return;
      var remoteKm = Number(p.km || p.distance_km || 0);
      var staleFix = getStaleSeedFix(p.name, remoteKm);
      var ov = getRouteOverride(p.name);
      if (byNorm[n]) {
        if (staleFix) {
          byNorm[n].km = staleFix.km;
          if (!ov || !ov.dur) byNorm[n].duration = staleFix.duration;
        } else if (remoteKm > 0) {
          byNorm[n].km = remoteKm;
        }
        if (ov && ov.cat) { byNorm[n].category = ov.cat.toLowerCase(); byNorm[n].type = ov.cat.toLowerCase(); }
        if (ov && ov.dur) byNorm[n].duration = ov.dur;
        if (ov && ov.km > 0) byNorm[n].km = ov.km;
        return;
      }
      var hasDupKey = keys.some(function (k) { return n.indexOf(k) !== -1 && seenKeys[k]; });
      if (hasDupKey) return;
      var copy = Object.assign({}, p);
      if (staleFix) {
        copy.km = staleFix.km;
        copy.duration = staleFix.duration;
      } else if (remoteKm > 0) {
        copy.km = remoteKm;
      }
      if (ov && ov.cat) { copy.category = ov.cat.toLowerCase(); copy.type = ov.cat.toLowerCase(); }
      if (ov && ov.dur) copy.duration = ov.dur;
      if (ov && ov.km > 0) copy.km = ov.km;
      byNorm[n] = copy;
      base.push(copy);
    });
    return base;
  }

  function mergePackages(canonical, remote) {
    var base = Array.isArray(canonical) ? canonical.slice() : [];
    if (!Array.isArray(remote) || !remote.length) return base;
    var seen = {};
    base.forEach(function (p) { seen[normText(p.name)] = true; });
    remote.forEach(function (p) {
      var n = normText(p.name);
      if (n && !seen[n]) { seen[n] = true; base.push(p); }
    });
    return base;
  }

  function matchPlace(list, query) {
    var q = normText(query);
    if (!q || !Array.isArray(list)) return null;
    var exact = list.find(function (p) { return normText(p.name) === q; });
    if (exact) return exact;
    var contains = list.find(function (p) {
      var pn = normText(p.name);
      return pn.indexOf(q) !== -1 || q.indexOf(pn) !== -1;
    });
    if (contains) return contains;
    var words = q.split(" ").filter(function (w) { return w.length >= 4 && w !== "bandikui" && w !== "temple" && w !== "fort"; });
    if (words.length) {
      return list.find(function (p) {
        var pn = normText(p.name);
        return words.some(function (w) { return pn.indexOf(w) !== -1; });
      }) || null;
    }
    return null;
  }

  function matchPickupPreset(currentVal, presetVal) {
    var cur = normText(currentVal);
    var pre = normText(presetVal);
    if (!cur || !pre) return false;
    if (cur === pre) return true;
    if (pre.indexOf("exit gate") !== -1) {
      return cur.indexOf("exit gate") !== -1 || cur.indexOf("platform 1") !== -1 || cur === "bandikui railway station";
    }
    if (pre.indexOf("taxi stand") !== -1) return cur.indexOf("taxi stand") !== -1;
    if (pre.indexOf("agra phatak") !== -1) return cur.indexOf("agra phatak") !== -1;
    if (pre.indexOf("bus stand") !== -1) return cur.indexOf("bus stand") !== -1;
    return false;
  }

  function matchDestPreset(currentVal, presetVal) {
    var cur = normText(currentVal);
    var pre = normText(presetVal);
    if (!cur || !pre) return false;
    if (cur.indexOf("salasar") !== -1 && pre.indexOf("mehndipur") !== -1) return false;
    if (cur.indexOf("mehndipur") !== -1 && pre.indexOf("salasar") !== -1) return false;
    return cur === pre || cur.indexOf(pre) !== -1 || pre.indexOf(cur) !== -1;
  }

  function bindPickupSuggest(inputEl, suggEl, onSelect) {
    if (!inputEl || !suggEl || !Array.isArray(DATA.pickups)) return;
    function isExactPickup(q) {
      return DATA.pickups.some(function (item) { return normText(item.name) === q; });
    }
    function render(showIfValid) {
      var q = normText(inputEl.value);
      if (!q || isExactPickup(q)) {
        suggEl.innerHTML = "";
        suggEl.classList.remove("show");
        return;
      }
      var qClean = q.replace(/\bbandikui\b/g, "").trim();
      var matches = DATA.pickups.filter(function (item) {
        var hay = normText(item.name + " " + (item.alias || "") + " " + (item.tag || ""));
        if (hay.indexOf(q) !== -1) return true;
        if (!qClean) return false;
        return qClean.split(" ").some(function (w) { return w.length >= 2 && hay.indexOf(w) !== -1; });
      });
      var html = matches.slice(0, 6).map(function (item) {
        return (
          '<button type="button" class="bc-sugg-item" data-pickup-pick="' + escapeHtml(item.name) + '">' +
            '<span>' + escapeHtml(item.name) + '</span>' +
            '<span class="bc-sugg-km">' + escapeHtml(item.tag) + '</span>' +
          '</button>'
        );
      }).join("");
      if (!matches.length && q.length >= 2) {
        html = '<div style="padding:12px 14px;font-size:13px;color:#64748b;">Using custom pickup: <strong>' + escapeHtml(inputEl.value.trim()) + '</strong></div>';
      }
      suggEl.innerHTML = html;
      suggEl.querySelectorAll("[data-pickup-pick]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          inputEl.value = btn.getAttribute("data-pickup-pick");
          suggEl.innerHTML = "";
          suggEl.classList.remove("show");
          if (typeof onSelect === "function") onSelect(inputEl.value);
        });
      });
      if (showIfValid && html) suggEl.classList.add("show");
      else suggEl.classList.remove("show");
    }
    inputEl.addEventListener("focus", function () { render(true); });
    inputEl.addEventListener("click", function () { render(true); });
    inputEl.addEventListener("input", function () { render(true); });
    document.addEventListener("click", function (e) {
      var wrap = inputEl.closest(".bc-dest-wrap") || inputEl.parentNode;
      if (wrap && !wrap.contains(e.target)) suggEl.classList.remove("show");
    });
  }

  window.BC_UTIL = {
    DEFAULT_PICKUP: DEFAULT_PICKUP,
    VERIFIED_TICK_SVG: VERIFIED_TICK_SVG,
    FARE_DISCLAIMER_HTML: FARE_DISCLAIMER_HTML,
    DEFAULT_TAXI_MULTS: DEFAULT_TAXI_MULTS,
    getFareConfig: getFareConfig,
    getTaxiMult: getTaxiMult,
    getRouteOverride: getRouteOverride,
    resolveRouteKm: resolveRouteKm,
    resolveRouteDur: resolveRouteDur,
    onFareConfigChange: onFareConfigChange,
    calcFareRange: calcFareRange,
    formatFareRange: formatFareRange,
    calcFare: calcFare,
    escapeHtml: escapeHtml,
    normText: normText,
    mergePlaces: mergePlaces,
    mergePackages: mergePackages,
    matchPlace: matchPlace,
    matchPickupPreset: matchPickupPreset,
    matchDestPreset: matchDestPreset,
    bindPickupSuggest: bindPickupSuggest
  };

  if (typeof lucide !== "undefined") {
    lucide.createIcons();
  } else {
    document.addEventListener("DOMContentLoaded", function () {
      if (typeof lucide !== "undefined") lucide.createIcons();
    });
  }

  var yearEl = document.getElementById("bc-year");
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  var appScrollEl = null;
  var mobileShellMq = window.matchMedia ? window.matchMedia("(max-width: 1024px)") : null;
  var scrollHudUpdater = null;
  var revealWatcherHandler = null;

  function isMobileShellActive() {
    return Boolean(appScrollEl && mobileShellMq && mobileShellMq.matches);
  }
  function getScrollTop() {
    return isMobileShellActive() ? appScrollEl.scrollTop : (window.scrollY || window.pageYOffset || 0);
  }
  function getScrollMax() {
    return isMobileShellActive()
      ? (appScrollEl.scrollHeight - appScrollEl.clientHeight)
      : (document.documentElement.scrollHeight - window.innerHeight);
  }
  function scrollPageTo(top, behavior) {
    var opts = { top: top, behavior: behavior || "auto" };
    if (isMobileShellActive()) {
      appScrollEl.scrollTo(opts);
    } else {
      window.scrollTo(opts);
    }
  }
  function lockChromeTouchMove(el) {
    if (!el || el.dataset.bcTouchLocked === "1") return;
    el.dataset.bcTouchLocked = "1";
    var ty = 0;
    el.addEventListener("touchstart", function (e) {
      if (e.touches && e.touches.length === 1) ty = e.touches[0].clientY;
    }, { passive: true });
    el.addEventListener("touchmove", function (e) {
      if (!e.touches || !e.touches.length) return;
      if (Math.abs(e.touches[0].clientY - ty) > 2 && e.cancelable) {
        e.preventDefault();
      }
    }, { passive: false });
  }
  function initAppScrollShell() {
    if (!document.body) return;
    var headerEl = document.querySelector(".bc-nav, .bc-book-topbar");
    var mainEl = document.querySelector("main");
    if (!headerEl || !mainEl) return;

    lockChromeTouchMove(headerEl);
    lockChromeTouchMove(document.querySelector(".bc-mobile-bottom-nav"));

    if (!appScrollEl) {
      appScrollEl = document.getElementById("bc-app-scroll");
    }
    if (!appScrollEl) {
      appScrollEl = document.createElement("div");
      appScrollEl.id = "bc-app-scroll";
      var directHero = document.querySelector("body > .bc-page-hero");
      var footerEl = document.querySelector("body > footer.bc-footer");
      var insertBeforeNode = directHero || mainEl;
      document.body.insertBefore(appScrollEl, insertBeforeNode);
      if (directHero) appScrollEl.appendChild(directHero);
      appScrollEl.appendChild(mainEl);
      if (footerEl) appScrollEl.appendChild(footerEl);
    }

    document.documentElement.classList.add("bc-shell-on");

    if (appScrollEl.dataset.bcScrollBound !== "1") {
      appScrollEl.dataset.bcScrollBound = "1";
      var shellTick = false;
      appScrollEl.addEventListener("scroll", function () {
        if (shellTick) return;
        shellTick = true;
        requestAnimationFrame(function () {
          shellTick = false;
          if (scrollHudUpdater) scrollHudUpdater();
          if (revealWatcherHandler) revealWatcherHandler();
        });
      }, { passive: true });

      var baseHeight = window.innerHeight || 0;
      var lastOrient = window.innerWidth > window.innerHeight ? "l" : "p";
      function updateKeyboardInset() {
        var curOrient = window.innerWidth > window.innerHeight ? "l" : "p";
        if (curOrient !== lastOrient) {
          lastOrient = curOrient;
          baseHeight = window.innerHeight || 0;
        } else if ((window.innerHeight || 0) > baseHeight) {
          baseHeight = window.innerHeight || 0;
        }
        if (!isMobileShellActive()) {
          document.documentElement.classList.remove("bc-kb-open");
          document.documentElement.style.setProperty("--bc-kb-inset", "0px");
          return;
        }
        var active = document.activeElement;
        var isTextInput = Boolean(active && (
          active.tagName === "TEXTAREA" ||
          (active.tagName === "INPUT" && !/^(button|checkbox|radio|submit|reset|file|range|color|image)$/i.test(active.type || "")) ||
          active.isContentEditable
        ));
        var vv = window.visualViewport;
        var vvDiff = vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
        var winDiff = Math.max(0, baseHeight - (window.innerHeight || 0));
        var kbOpen = vvDiff > 120 || (isTextInput && (vvDiff > 40 || winDiff > 120));
        document.documentElement.classList.toggle("bc-kb-open", kbOpen);
        document.documentElement.style.setProperty("--bc-kb-inset", (kbOpen && vvDiff > 40) ? (Math.round(vvDiff) + "px") : "0px");
      }
      if (window.visualViewport) {
        window.visualViewport.addEventListener("resize", updateKeyboardInset);
        window.visualViewport.addEventListener("scroll", updateKeyboardInset);
      }
      window.addEventListener("resize", updateKeyboardInset);
      document.addEventListener("focusin", function () { setTimeout(updateKeyboardInset, 120); });
      document.addEventListener("focusout", function () { setTimeout(updateKeyboardInset, 120); });
      if (mobileShellMq) {
        var onMqChange = function () {
          updateKeyboardInset();
          if (scrollHudUpdater) scrollHudUpdater();
          if (revealWatcherHandler) revealWatcherHandler();
        };
        if (mobileShellMq.addEventListener) mobileShellMq.addEventListener("change", onMqChange);
        else if (mobileShellMq.addListener) mobileShellMq.addListener(onMqChange);
      }
    }

    if (scrollHudUpdater) scrollHudUpdater();
  }

  var navEl = document.querySelector(".bc-nav");
  var scrollProgEl = document.createElement("div");
  scrollProgEl.className = "bc-scroll-prog";
  scrollProgEl.setAttribute("aria-hidden", "true");
  if (navEl) navEl.appendChild(scrollProgEl);

  if (navEl) {
    var navTick = false;
    function updateScrollHud() {
      navTick = false;
      var sy = getScrollTop();
      navEl.classList.toggle("scrolled", sy > 14);
      var docH = getScrollMax();
      var prog = docH > 0 ? Math.min(1, Math.max(0, sy / docH)) : 0;
      scrollProgEl.style.transform = "scaleX(" + prog.toFixed(4) + ")";
    }
    scrollHudUpdater = updateScrollHud;
    window.addEventListener("scroll", function () {
      if (navTick) return;
      navTick = true;
      requestAnimationFrame(updateScrollHud);
    }, { passive: true });
    updateScrollHud();
  }

  var menuBtn = document.querySelector(".bc-menu-btn");
  var drawer = document.getElementById("bc-mobile-drawer");
  if (menuBtn && drawer) {
    menuBtn.innerHTML =
      '<svg class="bc-menu-svg" viewBox="0 0 24 20" aria-hidden="true">' +
        '<line class="line line--top" x1="2" y1="3" x2="22" y2="3"></line>' +
        '<line class="line line--middle" x1="2" y1="10" x2="22" y2="10"></line>' +
        '<line class="line line--bottom" x1="2" y1="17" x2="22" y2="17"></line>' +
      '</svg>';
    var backdrop = document.getElementById("bc-drawer-backdrop");
    if (!backdrop) {
      backdrop = document.createElement("div");
      backdrop.id = "bc-drawer-backdrop";
      document.body.appendChild(backdrop);
      backdrop.addEventListener("click", function () { setDrawerState(false); });
    }
    function setDrawerState(open) {
      drawer.classList.toggle("open", open);
      backdrop.classList.toggle("open", open);
      menuBtn.classList.toggle("is-open", open);
      menuBtn.setAttribute("aria-expanded", open ? "true" : "false");
    }
    menuBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      setDrawerState(!drawer.classList.contains("open"));
    });
    document.addEventListener("click", function (e) {
      if (drawer.classList.contains("open") && !drawer.contains(e.target) && !menuBtn.contains(e.target)) {
        setDrawerState(false);
      }
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && drawer.classList.contains("open")) setDrawerState(false);
    });
  }

  function initHomeMain() {
    var mainEl = document.querySelector("main");
    if (mainEl && mainEl.dataset.bcHomeInit === "1") return;
    if (mainEl && document.getElementById("bc-hero-quick-form")) mainEl.dataset.bcHomeInit = "1";

    document.querySelectorAll(".bc-faq-q").forEach(function (btn) {
      if (btn.dataset.bcFaqBound === "1") return;
      btn.dataset.bcFaqBound = "1";
      btn.addEventListener("click", function () {
        var item = btn.closest(".bc-faq-item");
        if (item) item.classList.toggle("active");
      });
    });

    // Homepage Ola/Uber/Rapido-style Ride Box + Live Supabase Places & Packages Sync
    var qcForm = document.getElementById("bc-hero-quick-form");
    var pkgGrid = document.getElementById("bc-packages-grid");
    var ROOT = getSiteRoot();

    var activePkgMode = "ready"; // "ready" | "custom"
    var selectedPkgIdx = 0;
    var customStops = ["", ""];
    var allComboPlaces = (DATA.destinations || []).slice();

    function mergeComboPlaces(extraArr) {
      var seen = {};
      var merged = [];
      (allComboPlaces || []).concat(extraArr || []).forEach(function (item) {
        if (!item || !item.name) return;
        var k = normText(item.name);
        if (!k || seen[k]) return;
        seen[k] = true;
        merged.push({
          name: String(item.name).trim(),
          km: Number(item.km) || 0,
          time: item.time || item.duration || ""
        });
      });
      allComboPlaces = merged;
    }

    function parsePackageStops(routeText) {
      var raw = String(routeText || "").replace(/7$/, "");
      var parts = raw.split(/\s*(?:→|->|,|\+)\s*/).map(function (s) { return s.trim(); }).filter(Boolean);
      var stops = parts.filter(function (s) {
        var low = normText(s);
        return low && low !== "bandikui" && low !== "bandikui station" && low !== "bandikui hub";
      });
      return stops;
    }

    function renderDynamicPkgSvg(stops) {
      var wrap = document.getElementById("bc-pmap-svg-wrap");
      if (!wrap) return;
      var totalPts = stops.length + 2; // Hub + stops + Return Hub
      var W = 600, H = 74, padX = 36;
      var pts = [];
      for (var i = 0; i < totalPts; i++) {
        var x = totalPts > 1 ? Math.round(padX + ((W - padX * 2) * i) / (totalPts - 1)) : W / 2;
        var y = (i === 0 || i === totalPts - 1) ? 46 : (i % 2 === 1 ? 24 : 50);
        pts.push({ x: x, y: y });
      }
      var d = "M" + pts[0].x + " " + pts[0].y;
      for (var j = 1; j < pts.length; j++) {
        var mx = Math.round((pts[j - 1].x + pts[j].x) / 2);
        d += " C " + mx + " " + pts[j - 1].y + ", " + mx + " " + pts[j].y + ", " + pts[j].x + " " + pts[j].y;
      }
      var nodesSvg = pts.map(function (pt, idx) {
        if (idx === 0 || idx === pts.length - 1) {
          return (
            '<circle class="bc-svg-ping" cx="' + pt.x + '" cy="' + pt.y + '" r="10" fill="#16a34a" opacity="0.28" />' +
            '<circle cx="' + pt.x + '" cy="' + pt.y + '" r="8" fill="#16a34a" stroke="#ffffff" stroke-width="2.5" />' +
            '<text x="' + pt.x + '" y="' + (pt.y + 3.5) + '" text-anchor="middle" fill="#ffffff" font-family="Plus Jakarta Sans, sans-serif" font-size="9" font-weight="800">H</text>'
          );
        }
        var isUnknown = stops[idx - 1] && stops[idx - 1].custom;
        var fill = isUnknown ? "#f59e0b" : "#0f172a";
        var txtFill = isUnknown ? "#0f172a" : "#facc15";
        return (
          '<circle cx="' + pt.x + '" cy="' + pt.y + '" r="11" fill="' + fill + '" stroke="#ffffff" stroke-width="2.5" />' +
          '<text x="' + pt.x + '" y="' + (pt.y + 4) + '" text-anchor="middle" fill="' + txtFill + '" font-family="Plus Jakarta Sans, sans-serif" font-size="11" font-weight="800">' + idx + '</text>'
        );
      }).join("");
      wrap.innerHTML =
        '<svg class="bc-pmap-svg" viewBox="0 0 ' + W + ' ' + H + '" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Dynamic round-trip route map">' +
          '<defs><linearGradient id="bcDynPkgGrad" x1="0" y1="0" x2="' + W + '" y2="0" gradientUnits="userSpaceOnUse">' +
            '<stop offset="0%" stop-color="#16a34a"/><stop offset="50%" stop-color="#f59e0b"/><stop offset="100%" stop-color="#16a34a"/>' +
          '</linearGradient></defs>' +
          '<path d="' + d + '" stroke="#cbd5e1" stroke-width="4.5" stroke-linecap="round" />' +
          '<path d="' + d + '" stroke="url(#bcDynPkgGrad)" stroke-width="4.5" stroke-linecap="round" />' +
          nodesSvg +
        '</svg>';
    }

    function updatePackageMapCard() {
      var kindEl = document.getElementById("bc-pmap-kind");
      var titleEl = document.getElementById("bc-pmap-title");
      var metaEl = document.getElementById("bc-pmap-meta");
      var fareEl = document.getElementById("bc-pmap-fare");
      var listEl = document.getElementById("bc-pmap-stops-list");
      var basisEl = document.getElementById("bc-pmap-basis");
      var bookEl = document.getElementById("bc-pmap-book");
      var bookTxt = document.getElementById("bc-pmap-book-txt");
      if (!titleEl || !listEl || !bookEl) return;

      var filledCustom = customStops.map(function (s) { return String(s || "").trim(); }).filter(Boolean);
      if (activePkgMode === "custom" && filledCustom.length > 0) {
        var resolvedStops = filledCustom.map(function (rawName) {
          var m = matchPlace(allComboPlaces, rawName);
          if (m && Number(m.km) > 0) {
            var effKm = resolveRouteKm(m.name, m.km);
            var owRange = calcFareRange(effKm, "oneway", 0, 1, m.name);
            return { name: m.name, km: effKm, range: owRange, custom: false };
          }
          return { name: rawName, km: 0, range: null, custom: true };
        });
        var knownStops = resolvedStops.filter(function (s) { return !s.custom; });
        var hasUnknown = resolvedStops.some(function (s) { return s.custom; });
        var sumMin = 0, sumMax = 0, sumKm = 0;
        knownStops.forEach(function (s) {
          sumMin += s.range.min;
          sumMax += s.range.max;
          sumKm += s.km;
        });
        var retBuf = Number((getFareConfig() || {}).return_buf || 100);
        var comboMin = knownStops.length ? (sumMin + retBuf) : 0;
        var comboMax = knownStops.length ? (sumMax + retBuf) : 0;
        var comboLabel = !knownStops.length
          ? "Ask Quote"
          : (hasUnknown
              ? (formatFareRange({ min: comboMin, max: comboMax }) + "+")
              : formatFareRange({ min: comboMin, max: comboMax }));

        if (kindEl) kindEl.textContent = "Custom Package";
        titleEl.textContent = resolvedStops.map(function (s) { return s.name; }).join(" + ");
        metaEl.textContent = (sumKm > 0 ? ("~" + (sumKm * 2) + " km est. round") : "Custom distance") + " • " + resolvedStops.length + " stop" + (resolvedStops.length > 1 ? "s" : "") + " • Bandikui return";
        fareEl.textContent = comboLabel;
        renderDynamicPkgSvg(resolvedStops);
        listEl.innerHTML =
          '<span class="bc-pmap-node is-hub">Bandikui Hub</span><span class="bc-pmap-arrow">&rarr;</span>' +
          resolvedStops.map(function (s, i) {
            var sub = s.custom ? "Custom • Quote" : (s.km + " km • " + formatFareRange(s.range));
            return '<span class="bc-pmap-node' + (s.custom ? ' is-custom' : '') + '"><strong>' + (i + 1) + '.</strong> ' + escapeHtml(s.name) + ' <small>(' + escapeHtml(sub) + ')</small></span><span class="bc-pmap-arrow">&rarr;</span>';
          }).join("") +
          '<span class="bc-pmap-node is-hub">Bandikui</span>';
        if (basisEl) {
          basisEl.style.display = "block";
          basisEl.textContent = knownStops.length
            ? ("Fare list breakdown: " + knownStops.map(function (s) { return s.name + " " + formatFareRange(s.range); }).join(" + ") + " + \u20B9" + retBuf + " return" + (hasUnknown ? " (+ custom stop quote)" : ""))
            : "Ye gaav/stop abhi fare list me nahi hai — driver Call/WhatsApp par seedha exact fare batayega.";
        }
        var destParam = "Custom: " + resolvedStops.map(function (s) { return s.name; }).join(" + ");
        var passPkgKm = (!hasUnknown && sumKm > 0) ? Math.round(sumKm * 2) : 0;
        bookEl.href = ROOT + "p/book-taxi.html?dest=" + encodeURIComponent(destParam) + (passPkgKm > 0 ? "&pkgKm=" + passPkgKm : "") + "&trip=sameday";
        if (bookTxt) bookTxt.textContent = hasUnknown ? "Book & Get Custom Quote \u2192" : "Book Custom Package \u2192";
        return;
      }

      var pkg = activePkgList[selectedPkgIdx] || activePkgList[0];
      if (!pkg) return;
      var pRouteText = String(pkg.route || "").replace(/7$/, "");
      var rawStopNames = parsePackageStops(pRouteText);
      var pkgStops = rawStopNames.map(function (nm) {
        var m = matchPlace(allComboPlaces, nm);
        var effKm = m && Number(m.km) > 0 ? resolveRouteKm(m.name, m.km) : 0;
        return { name: m ? m.name : nm, km: effKm, custom: false };
      });
      if (!pkgStops.length) pkgStops = [{ name: pkg.name, km: 0, custom: false }];
      var pRange = calcFareRange(0, "sameday", pkg.km || 70, 1);
      if (kindEl) kindEl.textContent = pkg.popular ? "Popular Ready Package" : "Ready Package";
      titleEl.textContent = pkg.name;
      metaEl.textContent = (pkg.km || 0) + " km round • " + (pkg.hours || "Same-day") + " • Bandikui return";
      fareEl.textContent = formatFareRange(pRange) || "Ask Quote";
      renderDynamicPkgSvg(pkgStops);
      listEl.innerHTML =
        '<span class="bc-pmap-node is-hub">Bandikui Hub</span><span class="bc-pmap-arrow">&rarr;</span>' +
        pkgStops.map(function (s, i) {
          return '<span class="bc-pmap-node"><strong>' + (i + 1) + '.</strong> ' + escapeHtml(s.name) + (s.km > 0 ? ' <small>(' + s.km + ' km)</small>' : '') + '</span><span class="bc-pmap-arrow">&rarr;</span>';
        }).join("") +
        '<span class="bc-pmap-node is-hub">Bandikui</span>';
      if (basisEl) {
        basisEl.style.display = "none";
        basisEl.textContent = "";
      }
      bookEl.href = ROOT + "p/book-taxi.html?dest=" + encodeURIComponent(pkg.name) + "&pkgKm=" + encodeURIComponent(pkg.km || 0) + "&trip=sameday";
      if (bookTxt) bookTxt.textContent = "Book This Package \u2192";
    }

    function renderPackages(list) {
      if (!pkgGrid) return;
      if (selectedPkgIdx >= list.length) selectedPkgIdx = 0;
      pkgGrid.innerHTML = list.map(function (p, idx) {
        var routeText = String(p.route || "").replace(/7$/, "");
        var estRange = calcFareRange(0, "sameday", p.km || 70, 1);
        var estLabel = formatFareRange(estRange) || "Ask Quote";
        var isSel = activePkgMode === "ready" && idx === selectedPkgIdx;
        return (
          '<button type="button" class="bc-route-card bc-route-card-btn' + (isSel ? ' is-selected' : '') + '" data-pkg-idx="' + idx + '">' +
            '<div class="bc-route-left">' +
              '<div class="bc-route-pin"><i data-lucide="compass"></i></div>' +
              '<div>' +
                '<div class="bc-route-title">' + escapeHtml(p.name) + (p.popular ? ' <span class="bc-rec-pill">Popular</span>' : '') + '</div>' +
                '<div class="bc-route-meta">' + escapeHtml(routeText) + ' &bull; ' + escapeHtml(p.km) + ' km &bull; ' + escapeHtml(p.hours) + '</div>' +
              '</div>' +
            '</div>' +
            '<div class="bc-route-price"><strong>' + escapeHtml(estLabel) + '</strong><span>' + (isSel ? 'On Map &#10003;' : 'View Map &darr;') + '</span></div>' +
          '</button>'
        );
      }).join("");
      pkgGrid.querySelectorAll("[data-pkg-idx]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          selectedPkgIdx = Number(btn.getAttribute("data-pkg-idx")) || 0;
          activePkgMode = "ready";
          renderPackages(activePkgList);
          updatePackageMapCard();
          var mc = document.getElementById("bc-pkg-map-card");
          if (mc && window.innerWidth <= 768) mc.scrollIntoView({ behavior: "smooth", block: "nearest" });
        });
      });
      if (typeof lucide !== "undefined") lucide.createIcons();
      if (window.BC_ANIM_REFRESH) window.BC_ANIM_REFRESH();
      updatePackageMapCard();
    }

    var cpStopsBox = document.getElementById("bc-cp-stops");
    var cpAddBtn = document.getElementById("bc-cp-add-btn");
    var cpClearBtn = document.getElementById("bc-cp-clear-btn");

    function renderCustomStopInputs() {
      if (!cpStopsBox) return;
      cpStopsBox.innerHTML = customStops.map(function (val, idx) {
        var placeholder = idx === 0 ? "Stop 1 (e.g. Abhaneri)" : idx === 1 ? "Stop 2 (e.g. Kolwa)" : "Stop " + (idx + 1) + " (type village/place)";
        return (
          '<div class="bc-cp-stop-row">' +
            '<span class="bc-cp-stop-num">' + (idx + 1) + '</span>' +
            '<div class="bc-cp-stop-wrap bc-dest-wrap">' +
              '<input type="text" class="bc-input" data-cp-idx="' + idx + '" value="' + escapeHtml(val) + '" placeholder="' + placeholder + '" maxlength="80" autocomplete="off" />' +
              '<div class="bc-suggestions" data-cp-sugg="' + idx + '"></div>' +
            '</div>' +
            (customStops.length > 2 ? '<button type="button" class="bc-cp-remove" data-cp-del="' + idx + '" aria-label="Remove stop">&times;</button>' : '') +
          '</div>'
        );
      }).join("");
      if (cpAddBtn) cpAddBtn.disabled = customStops.length >= 4;

      cpStopsBox.querySelectorAll("[data-cp-idx]").forEach(function (inp) {
        var idx = Number(inp.getAttribute("data-cp-idx"));
        var sugg = cpStopsBox.querySelector('[data-cp-sugg="' + idx + '"]');
        function renderStopSugg() {
          if (!sugg) return;
          var q = normText(inp.value);
          var exact = matchPlace(allComboPlaces, inp.value);
          if (!q || (exact && normText(exact.name) === q)) {
            sugg.innerHTML = "";
            sugg.classList.remove("show");
            return;
          }
          var matches = allComboPlaces.filter(function (p) {
            var pn = normText(p.name);
            if (pn.indexOf(q) !== -1) return true;
            return q.split(" ").some(function (w) { return w.length >= 2 && pn.indexOf(w) !== -1; });
          });
          var html = matches.slice(0, 6).map(function (p) {
            var ek = resolveRouteKm(p.name, p.km);
            return '<button type="button" class="bc-sugg-item" data-cp-pick="' + escapeHtml(p.name) + '"><span>' + escapeHtml(p.name) + '</span><span class="bc-sugg-km">' + (ek > 0 ? ek + ' km' : '') + '</span></button>';
          }).join("");
          if (!html && q.length >= 2) {
            html = '<div style="padding:10px 12px;font-size:12.5px;color:#64748b;">Custom stop: <strong>' + escapeHtml(inp.value.trim()) + '</strong> (Quote on Call/WA)</div>';
          }
          sugg.innerHTML = html;
          sugg.querySelectorAll("[data-cp-pick]").forEach(function (b) {
            b.addEventListener("click", function () {
              var chosen = b.getAttribute("data-cp-pick");
              inp.value = chosen;
              customStops[idx] = chosen;
              sugg.innerHTML = "";
              sugg.classList.remove("show");
              activePkgMode = "custom";
              renderPackages(activePkgList);
            });
          });
          if (html) sugg.classList.add("show");
          else sugg.classList.remove("show");
        }
        inp.addEventListener("focus", renderStopSugg);
        inp.addEventListener("input", function () {
          customStops[idx] = inp.value;
          renderStopSugg();
          if (customStops.some(function (s) { return String(s || "").trim().length > 0; })) {
            activePkgMode = "custom";
          } else {
            activePkgMode = "ready";
          }
          if (pkgGrid) {
            pkgGrid.querySelectorAll("[data-pkg-idx]").forEach(function (card, ci) {
              var on = activePkgMode === "ready" && ci === selectedPkgIdx;
              card.classList.toggle("is-selected", on);
              var sp = card.querySelector(".bc-route-price span");
              if (sp) sp.textContent = on ? "On Map \u2713" : "View Map \u2193";
            });
          }
          updatePackageMapCard();
        });
      });

      cpStopsBox.querySelectorAll("[data-cp-del]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var dIdx = Number(btn.getAttribute("data-cp-del"));
          if (customStops.length > 2) {
            customStops.splice(dIdx, 1);
            if (!customStops.some(function (s) { return String(s || "").trim().length > 0; })) activePkgMode = "ready";
            renderCustomStopInputs();
            renderPackages(activePkgList);
          }
        });
      });
    }

    if (cpStopsBox) {
      renderCustomStopInputs();
      document.addEventListener("click", function (ev) {
        if (!cpStopsBox.contains(ev.target)) {
          cpStopsBox.querySelectorAll(".bc-suggestions").forEach(function (el) { el.classList.remove("show"); });
        }
      });
      fetch(ROOT + "routes-list.json?v=12.3").then(function (r) { return r.ok ? r.json() : []; }).then(function (arr) {
        if (Array.isArray(arr) && arr.length) {
          mergeComboPlaces(arr);
          updatePackageMapCard();
        }
      }).catch(function () {});
    }
    if (cpAddBtn) {
      cpAddBtn.addEventListener("click", function () {
        if (customStops.length >= 4) return;
        customStops.push("");
        renderCustomStopInputs();
      });
    }
    if (cpClearBtn) {
      cpClearBtn.addEventListener("click", function () {
        customStops = ["", ""];
        activePkgMode = "ready";
        renderCustomStopInputs();
        renderPackages(activePkgList);
      });
    }

  var activePkgList = DATA.packages ? DATA.packages.slice() : [];
  if (pkgGrid && activePkgList.length) {
    renderPackages(activePkgList);
    onFareConfigChange(function () {
      if (document.body.contains(pkgGrid)) renderPackages(activePkgList);
    });
  }

  if (qcForm && DATA.fleet && DATA.destinations) {
    var destInput = document.getElementById("qc-dest");
    var destSuggEl = document.getElementById("qc-dest-sugg");
    var pickupSuggEl = document.getElementById("qc-pickup-sugg");
    var taxiSel = document.getElementById("qc-taxi");
    var acSel = document.getElementById("qc-ac");
    var tripSel = document.getElementById("qc-trip");
    var pickupInput = document.getElementById("qc-pickup");
    var fareOut = document.getElementById("qc-fare-val");
    var metaOut = document.getElementById("qc-fare-meta");
    var waBtn = document.getElementById("qc-wa-btn");

    var livePlaces = DATA.destinations.slice();
    var livePackages = DATA.packages ? DATA.packages.slice() : [];

    function updateQuickFare() {
      var taxiObj = DATA.fleet.find(function (f) { return f.id === taxiSel.value; }) || DATA.fleet[0];
      var isAc = acSel.value === "ac";
      var destObj = matchPlace(livePlaces, destInput.value);

      if (!destObj) {
        fareOut.textContent = "Ask Quote";
        metaOut.textContent = taxiObj.shortName + " (" + (isAc ? "AC" : "Non-AC") + ") • Instant WhatsApp quote";
        return { destObj: null, estText: "Ask Quote on WhatsApp", estNum: 0, taxiObj: taxiObj };
      }

      var isRound = tripSel.value === "round";
      var effKm = resolveRouteKm(destObj.name, destObj.km || 35);
      var estRange = calcFareRange(effKm, isRound ? "sameday" : "oneway", 0, getTaxiMult(taxiObj.id), destObj.name);
      var estText = formatFareRange(estRange);
      fareOut.textContent = estText;
      metaOut.textContent = effKm + " km route • " + (isRound ? "Round Trip" : "One-Way Drop") + " • " + taxiObj.shortName + " (" + (isAc ? "AC" : "Non-AC") + ")";
      return { destObj: Object.assign({}, destObj, { km: effKm }), estText: estText, estNum: estRange.max, estRange: estRange, taxiObj: taxiObj };
    }

    function syncHeroLocTags() {
      document.querySelectorAll("[data-qc-pickup]").forEach(function (btn) {
        btn.classList.toggle("active", matchPickupPreset(pickupInput.value, btn.getAttribute("data-qc-pickup")));
      });
      document.querySelectorAll("[data-qc-dest]").forEach(function (btn) {
        btn.classList.toggle("active", matchDestPreset(destInput.value, btn.getAttribute("data-qc-dest")));
      });
    }

    function renderHeroDestSuggestions() {
      if (!destSuggEl) return;
      var q = normText(destInput.value);
      var exact = matchPlace(livePlaces, destInput.value);
      if (!q || (exact && normText(exact.name) === q)) {
        destSuggEl.innerHTML = "";
        destSuggEl.classList.remove("show");
        return;
      }
      var matches = livePlaces.filter(function (p) {
        var pn = normText(p.name);
        if (pn.indexOf(q) !== -1) return true;
        return q.split(" ").some(function (w) { return w.length >= 2 && pn.indexOf(w) !== -1; });
      });
      var html = matches.slice(0, 6).map(function (p) {
        return (
          '<button type="button" class="bc-sugg-item" data-qdest-pick="' + escapeHtml(p.name) + '">' +
            '<span>' + escapeHtml(p.name) + '</span>' +
            '<span class="bc-sugg-km">' + escapeHtml(resolveRouteKm(p.name, p.km)) + ' km</span>' +
          '</button>'
        );
      }).join("");
      if (!html && q.length >= 2) {
        html = '<div style="padding:12px 14px;font-size:13px;color:#64748b;">Custom destination: <strong>' + escapeHtml(destInput.value.trim()) + '</strong> (Quote on WhatsApp / Next step)</div>';
      }
      destSuggEl.innerHTML = html;
      destSuggEl.querySelectorAll("[data-qdest-pick]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          destInput.value = btn.getAttribute("data-qdest-pick");
          destSuggEl.innerHTML = "";
          destSuggEl.classList.remove("show");
          syncHeroLocTags();
          updateQuickFare();
        });
      });
      if (html) destSuggEl.classList.add("show");
      else destSuggEl.classList.remove("show");
    }

    function fillHeroDestination(placeQuery) {
      var match = matchPlace(livePlaces, placeQuery);
      destInput.value = match ? match.name : String(placeQuery || "").trim();
      if (destSuggEl) { destSuggEl.innerHTML = ""; destSuggEl.classList.remove("show"); }
      syncHeroLocTags();
      updateQuickFare();
    }

    bindPickupSuggest(pickupInput, pickupSuggEl, function () {
      syncHeroLocTags();
      updateQuickFare();
    });

    destInput.addEventListener("focus", function () { renderHeroDestSuggestions(); });
    destInput.addEventListener("click", function () { renderHeroDestSuggestions(); });
    destInput.addEventListener("input", function () {
      renderHeroDestSuggestions();
      syncHeroLocTags();
      updateQuickFare();
    });
    document.addEventListener("click", function (e) {
      var wrap = destInput.closest(".bc-dest-wrap");
      if (destSuggEl && wrap && !wrap.contains(e.target)) destSuggEl.classList.remove("show");
    });

    syncHeroLocTags();
    updateQuickFare();
    onFareConfigChange(function () {
      if (document.body.contains(fareOut)) updateQuickFare();
    });

    [taxiSel, acSel, tripSel].forEach(function (el) {
      el.addEventListener("change", function () {
        syncHeroLocTags();
        updateQuickFare();
      });
    });

    var toggleQcTrain = function () {
      var w = document.getElementById("qc-train-wrap");
      if (!w || !pickupInput) return;
      var pv = (pickupInput.value || "").toLowerCase();
      var show = pv.indexOf("station") !== -1 || pv.indexOf("railway") !== -1 || pv.indexOf("junction") !== -1;
      w.style.display = show ? "" : "none";
      if (!show && w.open) w.open = false;
      var qcT = document.getElementById("qc-train");
      if (show && qcT && qcT.value.trim()) w.open = true;
    };

    if (pickupInput) {
      toggleQcTrain();
      pickupInput.addEventListener("input", function () {
        syncHeroLocTags();
        toggleQcTrain();
      });
    }

    document.querySelectorAll("[data-qc-pickup]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        pickupInput.value = btn.getAttribute("data-qc-pickup");
        if (pickupSuggEl) pickupSuggEl.classList.remove("show");
        syncHeroLocTags();
        toggleQcTrain();
      });
    });

    document.querySelectorAll("[data-qc-dest]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        fillHeroDestination(btn.getAttribute("data-qc-dest"));
      });
    });

    document.querySelectorAll("[data-hero-dest]").forEach(function (el) {
      el.addEventListener("click", function () {
        fillHeroDestination(el.getAttribute("data-hero-dest"));
        if (qcForm) qcForm.scrollIntoView({ behavior: "smooth", block: "center" });
      });
    });

    // Quick WhatsApp Modal (Collects passenger info before opening WhatsApp)
    var qcWaOverlay = document.getElementById("qc-wa-overlay");
    var qcWaClose = document.getElementById("qc-wa-close");
    var qcWaModalForm = document.getElementById("qc-wa-modal-form");
    var qcNameIn = document.getElementById("qc-m-name");
    var qcPhoneIn = document.getElementById("qc-m-phone");
    var qcNoteIn = document.getElementById("qc-m-note");

    document.querySelectorAll("[data-qc-pax]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var inp = document.getElementById(btn.getAttribute("data-qc-target"));
        if (!inp) return;
        var cur = parseInt(inp.value, 10) || 0;
        var delta = parseInt(btn.getAttribute("data-qc-pax"), 10) || 0;
        inp.value = String(Math.max(0, Math.min(50, cur + delta)));
      });
    });

    function closeQcWaModal() {
      if (!qcWaOverlay) return;
      qcWaOverlay.classList.remove("show");
      qcWaOverlay.setAttribute("aria-hidden", "true");
    }
    if (qcWaClose) qcWaClose.addEventListener("click", closeQcWaModal);
    if (qcWaOverlay) {
      qcWaOverlay.addEventListener("click", function (e) {
        if (e.target === qcWaOverlay) closeQcWaModal();
      });
    }

    if (waBtn) {
      waBtn.addEventListener("click", function () {
        var pickup = (pickupInput.value || DEFAULT_PICKUP).trim();
        var drop = (destInput.value || "").trim();
        if (!drop) { showToast("Please type or select a drop destination first.", "error"); destInput.focus(); return; }
        var info = updateQuickFare();
        if (!qcWaOverlay) return;
        document.getElementById("qc-m-route").textContent = pickup + " → " + drop;
        document.getElementById("qc-m-taxi").textContent = info.taxiObj.shortName + " (" + (acSel.value === "ac" ? "AC" : "Non-AC") + ") • " + (tripSel.value === "round" ? "Return" : "One-Way");
        document.getElementById("qc-m-fare").textContent = info.estText;
        var qcTrain = document.getElementById("qc-train");
        if (qcTrain && qcTrain.value.trim() && qcNoteIn) {
          qcNoteIn.value = qcTrain.value.trim().slice(0, 100);
        }
        try {
          var savedName = localStorage.getItem("bc_last_name");
          var savedPhone = localStorage.getItem("bc_last_phone");
          if (savedName && qcNameIn && !qcNameIn.value) qcNameIn.value = savedName;
          if (savedPhone && qcPhoneIn && !qcPhoneIn.value) qcPhoneIn.value = savedPhone;
        } catch (err) {}
        qcWaOverlay.classList.add("show");
        qcWaOverlay.setAttribute("aria-hidden", "false");
        if (qcNameIn) qcNameIn.focus();
      });
    }

    if (qcWaModalForm) {
      qcWaModalForm.addEventListener("submit", function (e) {
        e.preventDefault();
        var name = (qcNameIn ? qcNameIn.value : "").trim();
        var phone = (qcPhoneIn ? qcPhoneIn.value : "").replace(/\D/g, "").slice(-10);
        var m = Math.max(0, parseInt((document.getElementById("qc-m-male") || {}).value || "0", 10) || 0);
        var f = Math.max(0, parseInt((document.getElementById("qc-m-female") || {}).value || "0", 10) || 0);
        var c = Math.max(0, parseInt((document.getElementById("qc-m-child") || {}).value || "0", 10) || 0);
        var total = m + f + c;
        if (!name) { showToast("Please enter your name.", "error"); if (qcNameIn) qcNameIn.focus(); return; }
        if (!/^[6-9]\d{9}$/.test(phone)) { showToast("Please enter a valid 10-digit WhatsApp / mobile number.", "error"); if (qcPhoneIn) qcPhoneIn.focus(); return; }
        if (total < 1) { showToast("Please enter at least 1 passenger.", "error"); return; }

        var pickup = (pickupInput.value || DEFAULT_PICKUP).trim().slice(0, 120);
        var drop = (destInput.value || "Custom").trim().slice(0, 120);
        var info = updateQuickFare();
        var paxText = m + " Male, " + f + " Female, " + c + " Children (Total: " + total + ")";
        var note = (qcNoteIn ? qcNoteIn.value : "").trim().slice(0, 100);
        var modeLabel = tripSel.value === "round" ? "Same-Day / Round Trip" : "One-Way Drop";
        var scheduleText = (note || "Instant (~10-15 Min)") + " (" + modeLabel + ") | Pax: " + paxText;

        var msg =
          "*BANDIKUI TAXI QUICK BOOKING*\n\n" +
          "Name: " + name + "\n" +
          "Mobile / WhatsApp: " + phone + "\n" +
          "Pickup: " + pickup + "\n" +
          "Destination: " + drop + "\n" +
          "Trip: " + modeLabel + "\n" +
          "Vehicle: " + info.taxiObj.name + " (" + (acSel.value === "ac" ? "AC" : "Non-AC") + ")\n" +
          "Passengers: " + paxText + "\n" +
          (note ? "Timing / Train: " + note + "\n" : "") +
          "Estimated Fare: " + info.estText + " (Indicative only; final fare confirmed on Call/WhatsApp based on toll, parking, waiting & route)\n\nPlease confirm driver details.";

        try {
          var prevList = JSON.parse(localStorage.getItem("bandikuicabs_bookings_v5") || "[]");
          if (!Array.isArray(prevList)) prevList = [];
          prevList.unshift({
            id: "BC-" + Math.floor(1000 + Math.random() * 9000),
            name: name,
            phone: phone,
            pickup: pickup,
            destination: drop,
            taxiName: info.taxiObj.shortName,
            driverName: "WhatsApp Quick Dispatch",
            ac: acSel.value === "ac",
            schedule: scheduleText,
            fareText: info.estText
          });
          localStorage.setItem("bandikuicabs_bookings_v5", JSON.stringify(prevList.slice(0, 20)));
          localStorage.setItem("bc_last_name", name);
          localStorage.setItem("bc_last_phone", phone);
        } catch (err) {}

        if (sb && typeof sb.rpc === "function") {
          if (qcWaSend.dataset.busy === "1") return;
          qcWaSend.dataset.busy = "1";
          setTimeout(function () { qcWaSend.dataset.busy = ""; }, 2000);
          try {
            sb.rpc("customer_create_booking", {
              p_payload: {
                customer_name: name.slice(0, 60),
                customer_phone: phone,
                pickup: pickup,
                destination: drop,
                vehicle_id: 1,
                requested_driver: "",
                vehicle_model: info.taxiObj.shortName,
                passengers: total,
                trip_type: note ? "schedule" : "instant",
                ac_preference: acSel.value === "ac",
                travel_datetime: scheduleText.slice(0, 120),
                estimated_fare: info.estNum
              }
            }).then(function () {}, function () {});
          } catch (err2) {}
        }

        closeQcWaModal();
        window.open("https://wa.me/" + WA_NUMBER + "?text=" + encodeURIComponent(msg), "_blank", "noopener,noreferrer");
      });
    }

    qcForm.addEventListener("submit", function (e) {
      e.preventDefault();
      var base = qcForm.getAttribute("data-book-url") || (ROOT + "p/book-taxi.html");
      if (!/^https?:/i.test(base)) base = ROOT + base.replace(/^\/+/, "");
      var typedDest = (destInput.value || "").trim().slice(0, 120);
      var dObj = matchPlace(livePlaces, typedDest);
      var params = new URLSearchParams({
        dest: dObj ? dObj.name : typedDest,
        taxi: taxiSel.value,
        ac: acSel.value,
        trip: tripSel.value === "round" ? "sameday" : "oneway",
        pickup: (pickupInput.value || DEFAULT_PICKUP).trim().slice(0, 120)
      });
      if (dObj && dObj.km) params.set("km", String(dObj.km));
      var qcTrain = document.getElementById("qc-train");
      if (qcTrain && qcTrain.value.trim()) params.set("train", qcTrain.value.trim().slice(0, 60));
      window.location.href = base + "?" + params.toString();
    });

    if (sb) {
      Promise.all([
        sb.from("places").select("*").order("name"),
        sb.from("packages").select("*").order("id")
      ]).then(function (results) {
        if (results[0] && !results[0].error && results[0].data && results[0].data.length) {
          livePlaces = mergePlaces(DATA.destinations, results[0].data);
        }
        if (results[1] && !results[1].error && results[1].data && results[1].data.length) {
          livePackages = mergePackages(DATA.packages, results[1].data);
          activePkgList = livePackages.slice();
          renderPackages(activePkgList);
        }
        syncHeroLocTags();
        updateQuickFare();
      }).catch(function () {});
    }
  } else if (sb && pkgGrid) {
    sb.from("packages").select("*").order("id").then(function (res) {
      if (res && !res.error && res.data && res.data.length) {
        activePkgList = mergePackages(DATA.packages, res.data);
        renderPackages(activePkgList);
      }
    }).catch(function () {});
  }

  // Sync Supabase live places into custom package combo autocomplete too
  if (sb && typeof sb.from === "function" && document.getElementById("bc-cp-stops")) {
    Promise.resolve(sb.from("places").select("name,km")).then(function (pr) {
      if (pr && !pr.error && Array.isArray(pr.data) && pr.data.length) {
        mergeComboPlaces(pr.data);
        updatePackageMapCard();
      }
    }).catch(function () {});
  }

  // Homepage Tabbed Explore Switch (Popular Destinations / Darshan & Custom Packages)
  var exploreTabs = document.querySelectorAll(".bc-explore-tab");
  if (exploreTabs.length) {
    exploreTabs.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var target = btn.getAttribute("data-explore");
        exploreTabs.forEach(function (b) { b.classList.toggle("active", b === btn); });
        var pRoutes = document.getElementById("bc-pane-routes");
        var pPkgs = document.getElementById("bc-pane-packages");
        if (pRoutes) {
          pRoutes.style.display = target === "routes" ? "block" : "none";
          if (target === "routes") { pRoutes.classList.remove("bc-pane-fade-in"); void pRoutes.offsetWidth; pRoutes.classList.add("bc-pane-fade-in"); }
        }
        if (pPkgs) {
          pPkgs.style.display = target === "packages" ? "block" : "none";
          if (target === "packages") {
            pPkgs.classList.remove("bc-pane-fade-in");
            void pPkgs.offsetWidth;
            pPkgs.classList.add("bc-pane-fade-in");
            updatePackageMapCard();
          }
        }
        if (window.BC_ANIM_REFRESH) window.BC_ANIM_REFRESH();
      });
    });
  }

  // Unified 2-Window Interactive Fleet Garage (Vertical Scrollable Vehicles <-> Vertical Scrollable Drivers)
  var vehiclesGrid = document.getElementById("bc-garage-vehicles-grid");
  var liveDriversGrid = document.getElementById("bc-live-drivers-grid");
  var liveCountBadge = document.getElementById("bc-live-count-badge");
  if ((vehiclesGrid || liveDriversGrid) && DATA.fleet) {
    var gTaxiId = "all";
    var gMode = "vehicle"; // "vehicle" | "driver"
    var garageVehicles = [];
    var garageViewVehicle = document.getElementById("bc-garage-view-vehicle");
    var garageViewDriver = document.getElementById("bc-garage-view-driver");
    var AVATAR_COLORS = ["#2563eb", "#16a34a", "#f59e0b", "#7c3aed", "#e11d48", "#0891b2"];
    var CLASS_LABELS = {
      other: "Eeco / Van",
      hatchback: "Hatchback",
      sedan: "Sedan",
      suv: "SUV",
      tempo: "Tempo"
    };

    function classifyGarageVehicle(v) {
      var txt = ((v.type || "") + " " + (v.model || "")).toLowerCase();
      if (txt.indexOf("van") !== -1 || txt.indexOf("eeco") !== -1 || txt.indexOf("omni") !== -1 || txt.indexOf("other") !== -1) return "other";
      if (txt.indexOf("tempo") !== -1 || txt.indexOf("traveller") !== -1 || (v.seats || 0) >= 10) return "tempo";
      if (txt.indexOf("suv") !== -1 || txt.indexOf("ertiga") !== -1 || txt.indexOf("innova") !== -1 || (v.seats || 0) >= 6) return "suv";
      if (txt.indexOf("hatch") !== -1 || txt.indexOf("swift") !== -1 || txt.indexOf("wagon") !== -1 || txt.indexOf("alto") !== -1) return "hatchback";
      return "sedan";
    }

    function setGarageMode(mode) {
      gMode = mode === "driver" ? "driver" : "vehicle";
      document.querySelectorAll("[data-garage-mode]").forEach(function (b) {
        var active = b.getAttribute("data-garage-mode") === gMode;
        b.classList.toggle("active", active);
        b.setAttribute("aria-selected", String(active));
      });
      if (garageViewVehicle) garageViewVehicle.classList.toggle("active", gMode === "vehicle");
      if (garageViewDriver) garageViewDriver.classList.toggle("active", gMode === "driver");

      if (gMode === "driver") {
        document.querySelectorAll("[data-garage-taxi]").forEach(function (t) {
          t.classList.toggle("active", t.getAttribute("data-garage-taxi") === gTaxiId);
        });
        renderGarageDrivers();
      } else {
        renderGarageVehicles();
      }
    }

    var SHORT_VEH_BTN = {
      other: "Eeco",
      hatchback: "Hatchback",
      sedan: "Sedan",
      suv: "SUV",
      tempo: "Tempo"
    };

    function renderGarageVehicles() {
      if (!vehiclesGrid) return;
      vehiclesGrid.innerHTML = DATA.fleet.map(function (taxi) {
        var imgSrc = /^https?:/i.test(taxi.img) ? taxi.img : (ROOT + taxi.img.replace(/^\.?\//, ""));
        var drvCount = garageVehicles.filter(function (v) { return classifyGarageVehicle(v) === taxi.id; }).length;
        var vBtnName = SHORT_VEH_BTN[taxi.id] || taxi.shortName;
        var drvLabel = drvCount
          ? ("See " + vBtnName + " Drivers (" + drvCount + ") \u2192")
          : ("See " + vBtnName + " Drivers \u2192");
        var bookHref = ROOT + "p/book-taxi.html?taxi=" + encodeURIComponent(taxi.id);

        return (
          '<div class="bc-gv-card">' +
            '<div class="bc-gv-top">' +
              '<a class="bc-gv-thumb" href="' + escapeHtml(bookHref) + '">' +
                '<img src="' + escapeHtml(imgSrc) + '" alt="' + escapeHtml(taxi.name) + '" loading="lazy" decoding="async" />' +
              '</a>' +
              '<div style="flex:1;min-width:0;">' +
                '<div class="bc-gv-title">' + escapeHtml(taxi.name) + '</div>' +
                '<div class="bc-gv-meta">' + escapeHtml(taxi.seats) + ' &bull; ' + escapeHtml(taxi.luggage) + '</div>' +
                '<div class="bc-gv-desc">' + escapeHtml(taxi.bestFor) + '</div>' +
              '</div>' +
            '</div>' +
            '<div class="bc-gv-foot">' +
              '<button type="button" class="bc-gv-drv-btn" data-view-taxi-drivers="' + escapeHtml(taxi.id) + '">' + escapeHtml(drvLabel) + '</button>' +
              '<a class="bc-gv-book-cta" href="' + escapeHtml(bookHref) + '">Book Ride &rarr;</a>' +
            '</div>' +
          '</div>'
        );
      }).join("");

      vehiclesGrid.querySelectorAll("[data-view-taxi-drivers]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          gTaxiId = btn.getAttribute("data-view-taxi-drivers") || "all";
          setGarageMode("driver");
        });
      });
      if (window.BC_ANIM_REFRESH) window.BC_ANIM_REFRESH();
    }

    function renderGarageDrivers() {
      if (!liveDriversGrid) return;
      var activeTaxiId = gTaxiId === "all" ? "other" : gTaxiId;
      var taxi = DATA.fleet.find(function (f) { return f.id === activeTaxiId; }) || DATA.fleet[0];

      if (!garageVehicles.length) return;

      var filtered = garageVehicles.slice();
      if (gTaxiId !== "all") {
        filtered = filtered.filter(function (v) { return classifyGarageVehicle(v) === gTaxiId; });
      }

      filtered.sort(function (a, b) {
        if (a.available !== b.available) return a.available ? -1 : 1;
        if ((b.rating || 0) !== (a.rating || 0)) return (b.rating || 0) - (a.rating || 0);
        return (b.trips || 0) - (a.trips || 0);
      });

      if (!filtered.length) {
        liveDriversGrid.innerHTML =
          '<div class="bc-gd-card" style="grid-column:1 / -1;">' +
            '<div class="bc-gd-top">' +
              '<div class="bc-gd-avatar" style="background:#fef08a;color:#0f172a;border:1px solid #eab308;">BC</div>' +
              '<div style="flex:1;min-width:0;">' +
                '<div class="bc-gd-name"><span class="bc-gd-name-txt">Instant Dispatch &bull; ' + escapeHtml(taxi.shortName) + '</span> ' + VERIFIED_TICK_SVG + '</div>' +
                '<div class="bc-gd-model">Nearest verified ' + escapeHtml(taxi.shortName) + ' assigned within 10 mins of booking.</div>' +
              '</div>' +
              '<span class="bc-online-pill">10-Min Ready</span>' +
            '</div>' +
            '<div class="bc-gd-foot">' +
              '<button type="button" class="bc-gd-empty-btn" id="bc-gd-show-all-btn">Show All Drivers</button>' +
              '<a class="bc-gd-cta" href="' + ROOT + 'p/book-taxi.html?taxi=' + encodeURIComponent(taxi.id) + '">Book ' + escapeHtml(taxi.shortName) + ' &rarr;</a>' +
            '</div>' +
          '</div>';
        var showAllBtn = document.getElementById("bc-gd-show-all-btn");
        if (showAllBtn) {
          showAllBtn.addEventListener("click", function () {
            gTaxiId = "all";
            document.querySelectorAll("[data-garage-taxi]").forEach(function (t) {
              t.classList.toggle("active", t.getAttribute("data-garage-taxi") === "all");
            });
            renderGarageDrivers();
          });
        }
        return;
      }

      liveDriversGrid.innerHTML = filtered.map(function (v) {
        var cls = classifyGarageVehicle(v);
        var init = (v.driver || "D").charAt(0).toUpperCase();
        var bg = AVATAR_COLORS[(v.driver || "D").charCodeAt(0) % AVATAR_COLORS.length];
        var drvAvatar = (v.avatar && /^(data:image\/|https?:)/i.test(String(v.avatar))) ? String(v.avatar) : "";
        if (!drvAvatar) {
          try {
            var lStr = String(v.langs || "");
            if (lStr.indexOf("APPROVED:") === 0 || lStr.indexOf("REQ:") === 0) {
              var lObj = JSON.parse(lStr.slice(lStr.indexOf(":") + 1));
              if (lObj && lObj.avatar && /^(data:image\/|https?:)/i.test(String(lObj.avatar))) drvAvatar = lObj.avatar;
            }
          } catch (e) {}
        }
        var avHtml = drvAvatar
          ? '<div class="bc-gd-avatar" style="background:' + bg + ';"><img src="' + escapeHtml(drvAvatar) + '" alt="' + escapeHtml(v.driver || "Driver") + '" /></div>'
          : '<div class="bc-gd-avatar" style="background:' + bg + ';">' + escapeHtml(init) + '</div>';
        var useAc = Boolean(v.has_ac && v.ac_km > 0);
        var rate = useAc ? v.ac_km : (v.base_km || taxi.nonAcRate || 12);
        var acParam = useAc ? "ac" : "nonac";
        var bookHref = ROOT + "p/book-taxi.html?taxi=" + encodeURIComponent(cls) + "&ac=" + acParam + "&driverId=" + encodeURIComponent(v.id);

        return (
          '<a class="bc-gd-card" href="' + bookHref + '" data-driver-id="' + escapeHtml(v.id) + '">' +
            '<div>' +
              '<div class="bc-gd-top">' +
                avHtml +
                '<div style="flex:1;min-width:0;">' +
                  '<div class="bc-gd-name"><span class="bc-gd-name-txt">' + escapeHtml(v.driver) + '</span>' + (v.badge ? ' ' + VERIFIED_TICK_SVG : '') + '</div>' +
                  '<div class="bc-gd-model">' + escapeHtml(v.model) + (v.year ? ' (' + escapeHtml(v.year) + ')' : '') + '</div>' +
                '</div>' +
                '<span class="bc-online-pill" style="' + (v.available ? "" : "background:#fefce8;color:#a16207;border-color:#fde047;") + '">' + (v.available ? "\u25cf Online" : "Schedule") + '</span>' +
              '</div>' +
              '<div class="bc-gd-chips" style="margin-top:10px;">' +
                '<span class="bc-gd-chip cls">' + escapeHtml(CLASS_LABELS[cls] || "Taxi") + '</span>' +
                '<span class="bc-gd-chip ' + (v.has_ac ? 'ac' : '') + '">' + (v.has_ac ? 'AC Ready' : 'Non-AC') + '</span>' +
                '<span class="bc-gd-chip">' + escapeHtml(v.seats || 4) + ' Seats</span>' +
                '<span class="bc-gd-chip">&#9733; ' + escapeHtml(v.rating || 4.9) + ' (' + escapeHtml(v.trips || 50) + '+)</span>' +
              '</div>' +
            '</div>' +
            '<div class="bc-gd-foot">' +
              '<span class="bc-gd-rate">Est. \u20B9' + escapeHtml(rate) + '/km</span>' +
              '<span class="bc-gd-cta">Book Driver &rarr;</span>' +
            '</div>' +
          '</a>'
        );
      }).join("");

      if (window.BC_ANIM_REFRESH) window.BC_ANIM_REFRESH();
    }

    document.querySelectorAll("[data-garage-mode]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var mode = btn.getAttribute("data-garage-mode");
        if (mode === "driver" && gMode !== "driver") {
          gTaxiId = "all";
        }
        setGarageMode(mode);
      });
    });

    document.querySelectorAll("[data-garage-taxi]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        gTaxiId = btn.getAttribute("data-garage-taxi") || "all";
        document.querySelectorAll("[data-garage-taxi]").forEach(function (t) {
          t.classList.toggle("active", t.getAttribute("data-garage-taxi") === gTaxiId);
        });
        renderGarageDrivers();
      });
    });

    var FLEET_CACHE_KEY = "bt_fleet_cache_v1";
    var fleetSyncDone = false;

    function updateFleetBadge(fromLive) {
      if (!liveCountBadge) return;
      if (garageVehicles.length) {
        var onlineCnt = garageVehicles.filter(function (v) { return v.available; }).length;
        if (onlineCnt > 0) {
          liveCountBadge.textContent = onlineCnt + " Driver" + (onlineCnt === 1 ? "" : "s") + " Online Now";
        } else {
          liveCountBadge.textContent = garageVehicles.length + " Verified Driver" + (garageVehicles.length === 1 ? "" : "s");
        }
      } else if (fromLive) {
        liveCountBadge.textContent = "10-Min Dispatch Ready";
      } else {
        liveCountBadge.textContent = "24/7 Local Fleet";
      }
    }

    function applyFleetRows(rows, persist) {
      var cleaned = (Array.isArray(rows) ? rows : [])
        .filter(function (v) {
          var l = String((v && v.langs) || "");
          return l.indexOf("REQ:") !== 0 && l.indexOf("PENDING") !== 0;
        })
        .sort(function (a, b) {
          if (Boolean(a.available) !== Boolean(b.available)) return a.available ? -1 : 1;
          return (b.rating || 0) - (a.rating || 0);
        });
      if (!cleaned.length) return false;
      garageVehicles = cleaned;
      if (persist) {
        try { localStorage.setItem(FLEET_CACHE_KEY, JSON.stringify({ ts: Date.now(), rows: cleaned })); } catch (e) {}
      }
      updateFleetBadge(true);
      renderGarageVehicles();
      renderGarageDrivers();
      return true;
    }

    try {
      var rawFleet = localStorage.getItem(FLEET_CACHE_KEY);
      if (rawFleet) {
        var parsedFleet = JSON.parse(rawFleet);
        if (parsedFleet && Array.isArray(parsedFleet.rows) && parsedFleet.rows.length) {
          applyFleetRows(parsedFleet.rows, false);
        }
      }
    } catch (e) {}

    renderGarageVehicles();
    setGarageMode("vehicle");

    if (sb && typeof sb.rpc === "function") {
      var fleetTimer = setTimeout(function () {
        if (!fleetSyncDone) updateFleetBadge(true);
      }, 6000);
      sb.rpc("public_get_vehicles", {})
        .then(function (res) {
          fleetSyncDone = true;
          clearTimeout(fleetTimer);
          if (res && !res.error && res.data && applyFleetRows(res.data, true)) return;
          updateFleetBadge(true);
        })
        .catch(function () {
          fleetSyncDone = true;
          clearTimeout(fleetTimer);
          updateFleetBadge(true);
        });
    } else {
      updateFleetBadge(true);
    }
  }

  // Interactive Corridor Route Radar
  var radarNodes = document.querySelectorAll(".bc-radar-node");
  if (radarNodes.length) {
    var activeRadarNode = radarNodes[0];
    function refreshRadarNodeLabels() {
      radarNodes.forEach(function (n) {
        if (!n.dataset.origLabel) {
          n.dataset.origLabel = (n.textContent || "").replace(/\s*\(\d+\s*km\)\s*$/i, "").trim();
        }
        var rn = n.getAttribute("data-rname");
        var rkm = resolveRouteKm(rn, Number(n.getAttribute("data-rkm")) || 35);
        if (n.dataset.origLabel) n.textContent = n.dataset.origLabel + " (" + rkm + " km)";
      });
    }
    function selectRadarNode(node) {
      activeRadarNode = node;
      radarNodes.forEach(function (n) { n.classList.toggle("active", n === node); });
      var name = node.getAttribute("data-rname");
      var km = resolveRouteKm(name, Number(node.getAttribute("data-rkm")) || 35);
      var time = resolveRouteDur(name, node.getAttribute("data-rtime") || "~45 mins");
      var trip = node.getAttribute("data-rtrip") || "sameday";
      var estRound = calcFareRange(km, "sameday", 0, 1, name);
      var estOneWay = calcFareRange(km, "oneway", 0, 1, name);

      document.getElementById("bc-r-title").textContent = "Bandikui → " + name;
      document.getElementById("bc-r-meta").textContent = km + " km each way • " + time + " • " + (trip === "oneway" ? "One-Way Drop" : "Same-Day Return");
      document.getElementById("bc-r-hatch").textContent = formatFareRange(estRound);
      document.getElementById("bc-r-sedan").textContent = formatFareRange(estOneWay);
      document.getElementById("bc-r-book").href = ROOT + "p/book-taxi.html?dest=" + encodeURIComponent(name) + "&km=" + km + "&trip=" + trip;
    }

    radarNodes.forEach(function (n) {
      n.addEventListener("click", function () { selectRadarNode(n); });
    });
    refreshRadarNodeLabels();
    selectRadarNode(radarNodes[0]);
    onFareConfigChange(function () {
      refreshRadarNodeLabels();
      if (activeRadarNode && document.body.contains(activeRadarNode)) selectRadarNode(activeRadarNode);
    });
  }
  updateStaticPhotoCardFares();
  onFareConfigChange(updateStaticPhotoCardFares);
  }
  initHomeMain();

  function isBookingAppPage() {
    return Boolean((document.body && document.body.classList.contains("bc-app-book")) || /\/book-taxi(?:\.html)?$/i.test(window.location.pathname || ""));
  }

  function isSupportPage() {
    return Boolean((document.body && document.body.classList.contains("bc-support-page")) || /\/support(?:\.html)?$/i.test(window.location.pathname || ""));
  }

  // Floating Bilingual WhatsApp Concierge Widget v2 (hidden during focused booking flow and dedicated support page)
  if (!isBookingAppPage() && !isSupportPage() && !document.getElementById("bc-wa-widget")) {
    var waSvg = '<svg viewBox="0 0 32 32"><path fill="#fff" d="M16.001 3C9.373 3 4 8.373 4 15c0 2.386.702 4.61 1.912 6.474L4 29l7.727-1.876A11.94 11.94 0 0 0 16.001 27C22.628 27 28 21.627 28 15S22.628 3 16.001 3Zm6.995 16.478c-.29.816-1.44 1.5-2.354 1.696-.626.132-1.443.238-4.195-.9-3.523-1.457-5.79-5.036-5.966-5.269-.171-.234-1.44-1.914-1.44-3.653 0-1.738.913-2.593 1.238-2.95.29-.318.63-.397.842-.397.211 0 .422.002.607.011.195.01.457-.074.715.545.29.699.983 2.412 1.069 2.587.086.176.144.381.029.615-.115.234-.172.38-.343.585-.171.205-.36.457-.514.615-.171.176-.35.367-.15.72.2.352.887 1.464 1.905 2.372 1.309 1.167 2.412 1.529 2.766 1.7.354.176.56.147.769-.088.211-.234.9-1.05 1.14-1.41.24-.36.48-.3.81-.18.33.117 2.096.988 2.457 1.167.36.176.6.264.688.41.086.147.086.85-.204 1.667Z"/></svg>';
    var widget = document.createElement("div");
    widget.id = "bc-wa-widget";
    widget.innerHTML =
      '<div id="bc-teaser">' +
        '<button id="bc-teaser-close" aria-label="Close hint">&#10005;</button>' +
        '<div id="bc-teaser-avatar">WA</div>' +
        '<div><p id="bc-teaser-text">Ask about fare, AC or timing &mdash; WhatsApp Text / WA Call</p><div class="bc-teaser-sub" id="bc-teaser-sub">24/7 Dispatch: +91 80940 06019</div></div>' +
      '</div>' +
      '<div id="bc-wa-card" role="dialog" aria-label="Bandikui Taxi WhatsApp Assistant">' +
        '<div id="bc-wa-card-head">' +
          '<button id="bc-wa-close" aria-label="Close">&#10005;</button>' +
          '<div id="bc-head-avatar">BC</div>' +
          '<div><div style="font-weight:800;font-size:15px;">Bandikui Taxi WhatsApp</div><div style="font-size:11px;opacity:.92;" id="bc-wa-subhead">Text or WA Call &bull; +91 80940 06019</div></div>' +
        '</div>' +
        '<div id="bc-lang-select">' +
          '<p style="text-align:center;font-size:13px;font-weight:700;color:#0d1321;">Choose language / \u092d\u093e\u0937\u093e \u091a\u0941\u0928\u0947\u0902</p>' +
          '<button type="button" class="bc-lang-btn" data-lang="en">English</button>' +
          '<button type="button" class="bc-lang-btn" data-lang="hi">\u0939\u093f\u0928\u094d\u0926\u0940</button>' +
        '</div>' +
        '<div id="bc-body">' +
          '<div style="display:flex;justify-content:flex-end;padding:6px 14px 0;"><button type="button" id="bc-wa-lang-switch" style="background:none;border:none;font-size:11px;color:#64748b;text-decoration:underline;">Change language</button></div>' +
          '<div id="bc-tabs">' +
            '<button type="button" class="bc-active" data-pane="fare" id="bc-t-fare">Check Fare</button>' +
            '<button type="button" data-pane="chat" id="bc-t-chat">Chat</button>' +
            '<button type="button" data-pane="book" id="bc-t-book">Quick Book</button>' +
          '</div>' +
          '<div id="bc-panes">' +
            '<div id="bc-p-fare">' +
              '<div class="bc-quick-tags" style="margin-top:0;margin-bottom:10px;">' +
                '<button type="button" class="bc-loc-tag" data-w-route="Bandikui|Mehndipur Balaji">Bandikui &rarr; Mehndipur</button>' +
                '<button type="button" class="bc-loc-tag" data-w-route="Bandikui|Jaipur">Bandikui &rarr; Jaipur</button>' +
                '<button type="button" class="bc-loc-tag" data-w-route="Bandikui|Abhaneri">Bandikui &rarr; Abhaneri</button>' +
                '<button type="button" class="bc-loc-tag" data-w-route="Bandikui|Dausa">Bandikui &rarr; Dausa</button>' +
              '</div>' +
              '<div class="bc-form-group"><label id="bc-lbl-from">From</label><input class="bc-input" id="bc-w-from" value="Bandikui" maxlength="80" /></div>' +
              '<div class="bc-form-group"><label id="bc-lbl-to">Destination</label><input class="bc-input" id="bc-w-to" placeholder="e.g. Mehndipur Balaji / Jaipur" maxlength="80" /></div>' +
              '<button type="button" class="bc-wa-submit" id="bc-w-fare-go">' + waSvg + '<span id="bc-b-fare">Get Fare on WhatsApp</span></button>' +
            '</div>' +
            '<div id="bc-p-chat" style="display:none;">' +
              '<div class="bc-quick-tags" id="bc-w-chat-chips" style="margin-top:0;margin-bottom:10px;">' +
                '<button type="button" class="bc-loc-tag" data-q-en="Is AC available in the taxi?" data-q-hi="\u0917\u093e\u0921\u093c\u0940 \u092e\u0947\u0902 AC \u0939\u0948 \u0915\u094d\u092f\u093e?">AC available?</button>' +
                '<button type="button" class="bc-loc-tag" data-q-en="How long will it take to get a taxi right now?" data-q-hi="\u0905\u092d\u0940 \u0915\u0948\u092c \u092e\u093f\u0932\u0928\u0947 \u092e\u0947\u0902 \u0915\u093f\u0924\u0928\u0940 \u0926\u0947\u0930 \u0932\u0917\u0947\u0917\u0940?">Wait time now?</button>' +
                '<button type="button" class="bc-loc-tag" data-q-en="Is a taxi available for an outstation trip?" data-q-hi="\u0906\u0909\u091f\u0938\u094d\u091f\u0947\u0936\u0928 \u091f\u094d\u0930\u093f\u092a \u0915\u0947 \u0932\u093f\u090f \u0917\u093e\u0921\u093c\u0940 \u0909\u092a\u0932\u092c\u094d\u0927 \u0939\u0948 \u0915\u094d\u092f\u093e?">Outstation?</button>' +
                '<button type="button" class="bc-loc-tag" data-q-en="How much luggage space is there?" data-q-hi="\u0938\u093e\u092e\u093e\u0928 \u0915\u0940 \u091c\u0917\u0939 \u0915\u093f\u0924\u0928\u0940 \u0939\u0948?">Luggage space?</button>' +
              '</div>' +
              '<div class="bc-form-group"><label id="bc-lbl-msg">Your Message</label><textarea class="bc-input" id="bc-w-chat-msg" rows="3" placeholder="Type your question..." maxlength="240"></textarea></div>' +
              '<button type="button" class="bc-wa-submit" id="bc-w-chat-go">' + waSvg + '<span id="bc-b-chat">Send on WhatsApp</span></button>' +
            '</div>' +
            '<div id="bc-p-book" style="display:none;">' +
              '<div style="display:flex;gap:6px;margin-bottom:10px;" id="bc-w-type-row">' +
                '<button type="button" class="bc-loc-tag active" data-w-btype="Instant (10 Min)" style="flex:1;justify-content:center;">Instant</button>' +
                '<button type="button" class="bc-loc-tag" data-w-btype="Scheduled" style="flex:1;justify-content:center;">Scheduled</button>' +
              '</div>' +
              '<div class="bc-form-group"><label id="bc-lbl-name">Your Name</label><input class="bc-input" id="bc-w-name" placeholder="Full Name" maxlength="60" /></div>' +
              '<div class="bc-form-group"><label id="bc-lbl-pick">Pickup</label><input class="bc-input" id="bc-w-pick" value="' + DEFAULT_PICKUP + '" maxlength="100" /></div>' +
              '<div class="bc-form-group"><label id="bc-lbl-drop">Drop</label><input class="bc-input" id="bc-w-drop" placeholder="Destination" maxlength="100" /></div>' +
              '<div class="bc-grid-2" id="bc-w-sched-row" style="display:none;margin-bottom:10px;">' +
                '<div class="bc-form-group" style="margin:0;"><label>Date</label><input class="bc-input" id="bc-w-date" type="date" style="padding:9px;" /></div>' +
                '<div class="bc-form-group" style="margin:0;"><label>Time</label><input class="bc-input" id="bc-w-time" type="time" style="padding:9px;" /></div>' +
              '</div>' +
              '<div class="bc-form-group"><label id="bc-lbl-taxi">Taxi Type</label><select class="bc-select" id="bc-w-taxi"><option selected>Maruti Eeco / Van (7-8 Seater)</option><option>Mini / Hatchback</option><option>Premium Sedan</option><option>SUV (Innova / Ertiga)</option><option>Tempo Traveller</option></select></div>' +
              '<button type="button" class="bc-wa-submit" id="bc-w-book-go">' + waSvg + '<span id="bc-b-book">Send Request on WhatsApp</span></button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div id="bc-wa-fab" role="button" tabindex="0" aria-label="Open WhatsApp Booking">' + waSvg + '</div>';

    document.body.appendChild(widget);

    var teaser = document.getElementById("bc-teaser");
    var fab = document.getElementById("bc-wa-fab");
    var closeBtn = document.getElementById("bc-wa-close");
    var teaserClose = document.getElementById("bc-teaser-close");

    setTimeout(function () { teaser.classList.add("bc-show"); }, 2200);
    setTimeout(function () { teaser.classList.remove("bc-show"); }, 10000);

    teaserClose.addEventListener("click", function (e) { e.stopPropagation(); teaser.classList.remove("bc-show"); });
    teaser.addEventListener("click", function () { widget.classList.add("bc-open"); });
    fab.addEventListener("click", function () { widget.classList.toggle("bc-open"); });
    closeBtn.addEventListener("click", function () { widget.classList.remove("bc-open"); });

    var lang = "en";
    var wBookType = "Instant (10 Min)";

    function applyWidgetLang(selected) {
      lang = selected;
      var hi = lang === "hi";
      document.getElementById("bc-t-fare").textContent = hi ? "\u0915\u093f\u0930\u093e\u092f\u093e" : "Check Fare";
      document.getElementById("bc-t-chat").textContent = hi ? "\u091a\u0948\u091f" : "Chat";
      document.getElementById("bc-t-book").textContent = hi ? "\u0915\u0948\u092c \u092c\u0941\u0915" : "Quick Book";
      document.getElementById("bc-b-fare").textContent = hi ? "WhatsApp \u092a\u0930 \u0915\u093f\u0930\u093e\u092f\u093e \u092a\u0942\u091b\u0947\u0902" : "Get Fare on WhatsApp";
      document.getElementById("bc-b-chat").textContent = hi ? "WhatsApp \u092a\u0930 \u092d\u0947\u091c\u0947\u0902" : "Send on WhatsApp";
      document.getElementById("bc-b-book").textContent = hi ? "WhatsApp \u092a\u0930 \u092c\u0941\u0915\u093f\u0902\u0917 \u092d\u0947\u091c\u0947\u0902" : "Send Request on WhatsApp";
      document.getElementById("bc-wa-lang-switch").textContent = hi ? "\u092d\u093e\u0937\u093e \u092c\u0926\u0932\u0947\u0902" : "Change language";
    }

    widget.querySelectorAll(".bc-lang-btn").forEach(function (b) {
      b.addEventListener("click", function () {
        applyWidgetLang(b.getAttribute("data-lang"));
        widget.classList.add("bc-lang-picked");
      });
    });

    document.getElementById("bc-wa-lang-switch").addEventListener("click", function () {
      widget.classList.remove("bc-lang-picked");
    });

    var tabs = widget.querySelectorAll("#bc-tabs button");
    tabs.forEach(function (t) {
      t.addEventListener("click", function () {
        tabs.forEach(function (x) { x.classList.remove("bc-active"); });
        t.classList.add("bc-active");
        var p = t.getAttribute("data-pane");
        document.getElementById("bc-p-fare").style.display = p === "fare" ? "block" : "none";
        document.getElementById("bc-p-chat").style.display = p === "chat" ? "block" : "none";
        document.getElementById("bc-p-book").style.display = p === "book" ? "block" : "none";
      });
    });

    var wFrom = document.getElementById("bc-w-from");
    var wTo = document.getElementById("bc-w-to");
    var wPick = document.getElementById("bc-w-pick");
    var wDrop = document.getElementById("bc-w-drop");

    if (wFrom && wPick) wFrom.addEventListener("input", function () { wPick.value = wFrom.value; });
    if (wTo && wDrop) wTo.addEventListener("input", function () { wDrop.value = wTo.value; });

    widget.querySelectorAll("[data-w-route]").forEach(function (chip) {
      chip.addEventListener("click", function () {
        var parts = chip.getAttribute("data-w-route").split("|");
        if (parts.length === 2) {
          wFrom.value = parts[0];
          wTo.value = parts[1];
          wPick.value = parts[0];
          wDrop.value = parts[1];
        }
      });
    });

    widget.querySelectorAll("#bc-w-chat-chips [data-q-en]").forEach(function (chip) {
      chip.addEventListener("click", function () {
        var q = chip.getAttribute(lang === "hi" ? "data-q-hi" : "data-q-en");
        var box = document.getElementById("bc-w-chat-msg");
        box.value = q;
        box.focus();
      });
    });

    widget.querySelectorAll("[data-w-btype]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        wBookType = btn.getAttribute("data-w-btype");
        widget.querySelectorAll("[data-w-btype]").forEach(function (b) { b.classList.toggle("active", b === btn); });
        document.getElementById("bc-w-sched-row").style.display = wBookType === "Scheduled" ? "grid" : "none";
      });
    });

    document.getElementById("bc-w-fare-go").addEventListener("click", function () {
      var from = (wFrom.value || "Bandikui").trim();
      var to = wTo.value.trim();
      if (!to) { showToast(lang === "hi" ? "\u0915\u0943\u092a\u092f\u093e \u0917\u0902\u0924\u0935\u094d\u092f \u0938\u094d\u0925\u093e\u0928 \u0932\u093f\u0916\u0947\u0902\u0964" : "Please enter a destination.", "error"); return; }
      var msg = lang === "hi"
        ? "\u0928\u092e\u0938\u094d\u0924\u0947 Bandikui Taxi! " + from + " \u0938\u0947 " + to + " \u0915\u093e \u0915\u093f\u0930\u093e\u092f\u093e \u0915\u093f\u0924\u0928\u093e \u0939\u094b\u0917\u093e?"
        : "Namaste Bandikui Taxi! What is the taxi fare from " + from + " to " + to + "?";
      window.open("https://wa.me/" + WA_NUMBER + "?text=" + encodeURIComponent(msg), "_blank", "noopener,noreferrer");
    });

    document.getElementById("bc-w-chat-go").addEventListener("click", function () {
      var typed = document.getElementById("bc-w-chat-msg").value.trim();
      var msg = typed
        ? ("Namaste Bandikui Taxi! " + typed)
        : (lang === "hi" ? "\u0928\u092e\u0938\u094d\u0924\u0947 Bandikui Taxi! \u092e\u0941\u091d\u0947 \u0915\u0948\u092c \u0915\u093f\u0930\u093e\u092f\u0947 \u0914\u0930 \u0938\u092e\u092f \u0915\u0940 \u091c\u093e\u0928\u0915\u093e\u0930\u0940 \u091a\u093e\u0939\u093f\u090f\u0964" : "Namaste Bandikui Taxi! I'd like details about fare, AC and pickup timing.");
      window.open("https://wa.me/" + WA_NUMBER + "?text=" + encodeURIComponent(msg), "_blank", "noopener,noreferrer");
    });

    document.getElementById("bc-w-book-go").addEventListener("click", function () {
      var name = document.getElementById("bc-w-name").value.trim();
      var pick = wPick.value.trim();
      var drop = wDrop.value.trim();
      var taxi = document.getElementById("bc-w-taxi").value;
      var dVal = document.getElementById("bc-w-date").value;
      var tVal = document.getElementById("bc-w-time").value;
      if (!name || !pick || !drop) { showToast(lang === "hi" ? "\u0915\u0943\u092a\u092f\u093e \u0938\u092d\u0940 \u091c\u093e\u0928\u0915\u093e\u0930\u0940 \u092d\u0930\u0947\u0902\u0964" : "Please enter name, pickup and drop.", "error"); return; }
      var msg = "Namaste Bandikui Taxi! Quick Taxi Booking:\nName: " + name + "\nType: " + wBookType + (wBookType === "Scheduled" ? ("\nDate/Time: " + (dVal || "-") + " " + (tVal || "-")) : "") + "\nPickup: " + pick + "\nDrop: " + drop + "\nTaxi: " + taxi;
      window.open("https://wa.me/" + WA_NUMBER + "?text=" + encodeURIComponent(msg), "_blank", "noopener,noreferrer");
    });
  }

  function isHomePath(pathname) {
    var p = String(pathname || "").toLowerCase().replace(/\/+$/, "");
    return p === "" || p === "/index.html" || p.endsWith("/bandikui-taxi") || p.endsWith("/bandikui-taxi/index.html") || p.endsWith("/bandikuicabs") || p.endsWith("/bandikuicabs/index.html");
  }

  function isHomePage() {
    if (isBookingAppPage()) return false;
    return Boolean(document.getElementById("qc-taxi")) || isHomePath(window.location.pathname);
  }

  // PWA Install Banner (Shown briefly on Homepage only; never blocks subpages)
  var deferredPrompt = null;
  var pwaAutoHideTimer = null;
  function hidePwaBanner() {
    clearTimeout(pwaAutoHideTimer);
    var b = document.getElementById("bc-pwa-banner");
    if (b) b.remove();
  }
  function triggerPwaInstall(subEl) {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      deferredPrompt.userChoice.then(function (choice) {
        if (choice && choice.outcome === "accepted") {
          hidePwaBanner();
          try { sessionStorage.setItem("bc_pwa_sess_hide", "1"); } catch (err) {}
        }
        deferredPrompt = null;
      });
    } else if (subEl) {
      subEl.textContent = "Tap browser menu (\u22EE) \u2192 Add to Home screen / Install App";
      subEl.style.color = "#111827";
    } else {
      showToast("Browser menu (\u22EE) \u2192 Install App / Add to Home screen");
    }
  }
  function showPwaBanner() {
    if (isBookingAppPage() || !isHomePage()) return;
    if (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) return;
    if (window.navigator && window.navigator.standalone) return;
    try { if (sessionStorage.getItem("bc_pwa_sess_hide") === "1") return; } catch (err) {}
    if (document.getElementById("bc-pwa-banner")) return;

    var banner = document.createElement("div");
    banner.id = "bc-pwa-banner";
    banner.style.cssText = "position:fixed;bottom:14px;left:12px;right:12px;margin:0 auto;z-index:980;background:#fff;border:1.5px solid #e2e8f0;border-radius:14px;padding:8px 11px;box-shadow:0 12px 28px rgba(17,24,39,.15);display:flex;align-items:center;gap:9px;max-width:340px;";
    banner.innerHTML =
      '<div style="width:34px;height:34px;border-radius:9px;background:#111827;color:#facc15;font-weight:800;font-size:13px;display:flex;align-items:center;justify-content:center;flex-shrink:0;">BC</div>' +
      '<div style="flex:1;min-width:0;"><strong style="display:block;font-size:13px;color:#111827;">Bandikui Taxi App</strong><span id="bc-pwa-sub" style="display:block;font-size:11px;color:#64748b;">Install for 1-tap booking</span></div>' +
      '<button type="button" id="bc-pwa-install" style="background:#facc15;color:#111827;border:none;padding:6px 12px;border-radius:9999px;font-size:11.5px;font-weight:800;flex-shrink:0;">Install</button>' +
      '<button type="button" id="bc-pwa-close" aria-label="Dismiss" style="background:none;border:none;color:#94a3b8;font-size:15px;padding:2px;flex-shrink:0;">&#10005;</button>';
    document.body.appendChild(banner);

    document.getElementById("bc-pwa-install").addEventListener("click", function () {
      triggerPwaInstall(document.getElementById("bc-pwa-sub"));
    });
    document.getElementById("bc-pwa-close").addEventListener("click", function () {
      hidePwaBanner();
      try { sessionStorage.setItem("bc_pwa_sess_hide", "1"); } catch (err) {}
    });
    clearTimeout(pwaAutoHideTimer);
    pwaAutoHideTimer = setTimeout(hidePwaBanner, 8000);
  }

  function injectDrawerInstallBtn() {
    var drawerEl = document.getElementById("bc-mobile-drawer");
    if (!drawerEl || document.getElementById("bc-drawer-install-btn")) return;
    if (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) return;
    if (window.navigator && window.navigator.standalone) return;
    var btn = document.createElement("a");
    btn.id = "bc-drawer-install-btn";
    btn.href = "#install-app";
    btn.textContent = "Install Bandikui Taxi App";
    btn.addEventListener("click", function (e) {
      e.preventDefault();
      drawerEl.classList.remove("open");
      triggerPwaInstall(null);
    });
    var cta = drawerEl.querySelector(".bc-mobile-cta");
    if (cta) drawerEl.insertBefore(btn, cta);
    else drawerEl.appendChild(btn);
  }

  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault();
    if (isBookingAppPage()) return;
    deferredPrompt = e;
    if (isHomePage()) setTimeout(showPwaBanner, 900);
  });

  if (isHomePage()) {
    setTimeout(showPwaBanner, 1500);
  }
  injectDrawerInstallBtn();

  // =========================================================================
  // Animmaster Motion System: 3D SplitText Hero, Rotating Header CTA,
  // rAF Shiny-Text Sweep, ScrollWatcher Reveals & Spotlight Card Glow
  // =========================================================================
  function prefersReducedMotion() {
    return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function initHeroChoreography() {
    if (prefersReducedMotion()) return;
    var heroVisual = document.querySelector(".bc-hero-visual, .bc-page-hero");
    if (!heroVisual) return;
    var h1 = heroVisual.querySelector("h1");
    if (!h1 || h1.getAttribute("data-split-done") === "1") return;
    h1.setAttribute("data-split-done", "1");

    var line2 = h1.querySelector(".hl");
    if (line2 && !line2.classList.contains("bc-anim-color")) line2.classList.add("bc-anim-color");

    var targetNode = null;
    for (var i = 0; i < h1.childNodes.length; i++) {
      var n = h1.childNodes[i];
      if (n.nodeType === 3 && n.nodeValue && n.nodeValue.trim().length > 0) {
        targetNode = n;
        break;
      }
    }

    var pieces = [];
    var isCompact = window.innerWidth <= 768 || (targetNode && targetNode.nodeValue.trim().length > 26);
    if (targetNode && typeof Element.prototype.animate === "function") {
      var frag = document.createDocumentFragment();
      var words = targetNode.nodeValue.split(/(\s+)/);
      for (var w = 0; w < words.length; w++) {
        var token = words[w];
        if (!token) continue;
        if (/^\s+$/.test(token)) {
          frag.appendChild(document.createTextNode(token));
        } else {
          var wordSpan = document.createElement("span");
          wordSpan.className = "bc-word";
          if (isCompact) {
            wordSpan.className = "bc-word bc-hero-char";
            wordSpan.textContent = token;
            pieces.push(wordSpan);
          } else {
            for (var c = 0; c < token.length; c++) {
              var ch = document.createElement("span");
              ch.className = "bc-hero-char";
              ch.textContent = token.charAt(c);
              wordSpan.appendChild(ch);
              pieces.push(ch);
            }
          }
          frag.appendChild(wordSpan);
        }
      }
      targetNode.parentNode.replaceChild(frag, targetNode);

      var maxStagger = isCompact ? 180 : Math.min(480, Math.max(180, pieces.length * 18));
      for (var k = 0; k < pieces.length; k++) {
        (function (el, idx) {
          var rx = isCompact ? 65 : Math.round((Math.random() - 0.5) * 720);
          var ry = isCompact ? 22 : Math.round((Math.random() - 0.5) * 60);
          var delay = isCompact ? idx * 55 : Math.round(Math.random() * maxStagger);
          var anim = el.animate([
            { opacity: 0, transform: "perspective(900px) translate3d(0," + ry + "px,0) rotateX(" + rx + "deg)" },
            { opacity: 1, transform: "perspective(900px) translate3d(0,0,0) rotateX(0deg)" }
          ], {
            duration: isCompact ? 650 : 880,
            delay: delay,
            easing: "cubic-bezier(0.16, 1, 0.3, 1)",
            fill: "both"
          });
          anim.onfinish = function () {
            el.style.opacity = "";
            el.style.transform = "";
          };
        })(pieces[k], k);
      }
    }

    function animateEl(el, delayMs, yPx) {
      if (!el || typeof el.animate !== "function") return;
      var anim = el.animate([
        { opacity: 0, transform: "translate3d(0," + yPx + "px,0)" },
        { opacity: 1, transform: "translate3d(0,0,0)" }
      ], {
        duration: 680,
        delay: delayMs,
        easing: "cubic-bezier(0.16, 1, 0.3, 1)",
        fill: "both"
      });
      anim.onfinish = function () {
        el.style.opacity = "";
        el.style.transform = "";
      };
    }

    animateEl(line2, 220, 16);
    animateEl(heroVisual.querySelector(".bc-hero-badge-top, .bc-eyebrow"), 40, 10);
    animateEl(heroVisual.querySelector("p.lead, p"), 320, 12);
    var pills = heroVisual.querySelectorAll(".bc-glass-pill");
    for (var p = 0; p < pills.length; p++) {
      animateEl(pills[p], 380 + p * 60, 10);
    }
    animateEl(document.querySelector(".bc-ride-box"), 240, 18);
  }

  function initRotateTextHeader() {
    var navWa = document.querySelector(".bc-nav-wa");
    if (navWa && !navWa.hasAttribute("data-rotate-text")) {
      navWa.setAttribute("data-rotate-text", "Help & Support|10-Min Station Pickup|Book Online \u2022 0% Surge");
    }
    var targets = document.querySelectorAll("[data-rotate-text]");
    if (!targets.length || prefersReducedMotion()) return;
    targets.forEach(function (el) {
      if (el.getAttribute("data-rotate-init") === "1") return;
      el.setAttribute("data-rotate-init", "1");
      var textSpan = el.querySelector(".bc-btn-text") || el.querySelector("span");
      if (!textSpan) return;
      textSpan.classList.add("bc-btn-text");
      var raw = el.getAttribute("data-rotate-text") || "";
      var phrases = raw.split("|").map(function (s) { return s.trim(); }).filter(Boolean);
      if (phrases.length < 2) return;
      var idx = 0;
      setInterval(function () {
        if (document.hidden) return;
        textSpan.classList.add("fade");
        setTimeout(function () {
          idx = (idx + 1) % phrases.length;
          textSpan.textContent = phrases[idx];
          textSpan.classList.remove("fade");
        }, 320);
      }, 3400);
    });
  }

  function initShinyTextSweep() {
    document.querySelectorAll(".bc-section-head h2, .bc-cta-banner h2, #bc-garage-title").forEach(function (h) {
      if (!h.classList.contains("bc-shiny-text")) h.classList.add("bc-shiny-text");
    });
    var shinyNodes = document.querySelectorAll(".bc-shiny-text");
    if (!shinyNodes.length || prefersReducedMotion()) return;
    if (typeof IntersectionObserver !== "undefined") {
      var shinyObs = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          entry.target.classList.toggle("in-view", entry.isIntersecting);
        });
      }, { threshold: 0, rootMargin: "40px 0px" });
      shinyNodes.forEach(function (n) { shinyObs.observe(n); });
    } else {
      shinyNodes.forEach(function (n) { n.classList.add("in-view"); });
    }
  }

  var watcherObs = null;
  function tagWatchedElements() {
    var groups = [
      ".bc-section-head",
      ".bc-photo-grid .bc-photo-card",
      ".bc-garage-controls",
      ".bc-garage-stage",
      ".bc-bento-grid .bc-bento-card",
      ".bc-cards-3 .bc-card",
      ".bc-cards-2 .bc-route-card",
      ".bc-cards-4 .bc-card",
      ".bc-faq-item",
      ".bc-compare-row",
      ".bc-contact-tile",
      ".bc-step-card",
      ".bc-svg-route-wrap",
      ".bc-slider-wrap",
      ".bc-cta-banner .bc-container",
      ".bc-footer-grid > div"
    ];
    var staggerIdx = 0;
    var newlyTagged = [];
    groups.forEach(function (sel) {
      var list = document.querySelectorAll(sel);
      for (var i = 0; i < list.length; i++) {
        var el = list[i];
        if (el.hasAttribute("data-anim-watcher")) continue;
        el.setAttribute("data-anim-watcher", "once");
        var delayMs = Math.min(210, (staggerIdx % 4) * 55);
        el.style.setProperty("--anim-delay", delayMs + "ms");
        staggerIdx++;
        newlyTagged.push(el);
      }
    });
    return newlyTagged;
  }

  function revealVisibleWatched() {
    var vh = window.innerHeight || document.documentElement.clientHeight || 900;
    document.querySelectorAll("[data-anim-watcher]:not(.--watcher-view)").forEach(function (el) {
      var rect = el.getBoundingClientRect();
      if (rect.top <= vh + 40) {
        el.classList.add("--watcher-view");
        if (watcherObs) watcherObs.unobserve(el);
      }
    });
  }

  function initScrollWatcher() {
    if (prefersReducedMotion()) return;
    tagWatchedElements();
    document.documentElement.classList.add("bc-watch-ready");

    if (typeof IntersectionObserver !== "undefined") {
      watcherObs = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("--watcher-view");
            watcherObs.unobserve(entry.target);
          }
        });
      }, { threshold: 0.04, rootMargin: "40px 0px -10px 0px" });

      document.querySelectorAll("[data-anim-watcher]").forEach(function (el) {
        watcherObs.observe(el);
      });
    } else {
      document.querySelectorAll("[data-anim-watcher]").forEach(function (el) {
        el.classList.add("--watcher-view");
      });
    }

    revealWatcherHandler = revealVisibleWatched;
    revealVisibleWatched();
    setTimeout(revealVisibleWatched, 350);

    var watchScrollTick = false;
    window.addEventListener("scroll", function () {
      if (watchScrollTick) return;
      watchScrollTick = true;
      requestAnimationFrame(function () {
        watchScrollTick = false;
        revealVisibleWatched();
      });
    }, { passive: true });
  }

  function attachSpotlightHover() {
    if (!window.matchMedia || !window.matchMedia("(any-hover: hover) and (pointer: fine)").matches || prefersReducedMotion()) return;
    var cards = document.querySelectorAll(".bc-photo-card, .bc-card, .bc-bento-card, .bc-mini-driver, .bc-route-card, .bc-garage-stage, .bc-radar-card");
    cards.forEach(function (card) {
      if (card.getAttribute("data-spot-init") === "1") return;
      card.setAttribute("data-spot-init", "1");
      var canTilt = card.classList.contains("bc-photo-card") || card.classList.contains("bc-bento-card") || card.classList.contains("bc-card");
      var framePending = false;
      var hovering = false;
      var lastX = 0;
      var lastY = 0;

      card.addEventListener("pointerenter", function () {
        hovering = true;
        if (canTilt) card.style.transition = "transform 0.14s ease-out, box-shadow 0.45s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.35s ease, opacity 0.35s ease";
      });

      card.addEventListener("pointermove", function (e) {
        hovering = true;
        var rect = card.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        lastX = ((e.clientX - rect.left) / rect.width) * 100;
        lastY = ((e.clientY - rect.top) / rect.height) * 100;
        if (framePending) return;
        framePending = true;
        requestAnimationFrame(function () {
          framePending = false;
          if (!hovering) return;
          card.style.setProperty("--mx", lastX.toFixed(1) + "%");
          card.style.setProperty("--my", lastY.toFixed(1) + "%");
          if (canTilt) {
            var rotY = ((lastX - 50) / 50) * 3.0;
            var rotX = ((50 - lastY) / 50) * 3.0;
            card.style.transform = "perspective(900px) rotateX(" + rotX.toFixed(2) + "deg) rotateY(" + rotY.toFixed(2) + "deg) translateY(-4px)";
          }
        });
      });

      card.addEventListener("pointerleave", function () {
        hovering = false;
        if (canTilt) {
          card.style.transition = "";
          card.style.transform = "";
        }
      });
    });
  }

  var refreshQueued = false;
  window.BC_ANIM_REFRESH = function () {
    if (refreshQueued) return;
    refreshQueued = true;
    requestAnimationFrame(function () {
      refreshQueued = false;
      var added = tagWatchedElements();
      if (watcherObs) {
        added.forEach(function (el) { watcherObs.observe(el); });
      } else {
        added.forEach(function (el) { el.classList.add("--watcher-view"); });
      }
      revealVisibleWatched();
      attachSpotlightHover();
      initSpringPhysics();
    });
  };

  // Lightweight Procedural WebGL Aurora Shader for Hero Backdrop
  function initHeroWebGL() {
    if (prefersReducedMotion()) return;
    var hero = document.querySelector(".bc-mobility-hero");
    if (!hero) return;
    var canvas = document.getElementById("bc-hero-webgl");
    if (!canvas) {
      canvas = document.createElement("canvas");
      canvas.id = "bc-hero-webgl";
      canvas.setAttribute("aria-hidden", "true");
      hero.insertBefore(canvas, hero.firstChild);
    }
    var gl = null;
    try {
      gl = canvas.getContext("webgl", { alpha: true, antialias: false, depth: false, stencil: false, powerPreference: "low-power" })
        || canvas.getContext("experimental-webgl", { alpha: true, antialias: false, depth: false });
    } catch (e) { return; }
    if (!gl) return;

    var vsSrc = "attribute vec2 p;void main(){gl_Position=vec4(p,0.0,1.0);}";
    var fsSrc =
      "precision mediump float;" +
      "uniform float t;uniform vec2 r;" +
      "void main(){" +
      "  vec2 uv=gl_FragCoord.xy/r;" +
      "  float w1=sin(uv.x*3.4+t*0.55)*cos(uv.y*2.6-t*0.4);" +
      "  float w2=sin((uv.x+uv.y)*4.2-t*0.7);" +
      "  float g=smoothstep(-0.3,0.9,w1*0.55+w2*0.45);" +
      "  vec3 cyan=vec3(0.0,0.83,1.0);" +
      "  vec3 gold=vec3(0.98,0.80,0.08);" +
      "  vec3 col=mix(cyan,gold,smoothstep(0.2,0.85,uv.x*0.7+w2*0.3));" +
      "  gl_FragColor=vec4(col*g*0.38,g*0.35);" +
      "}";

    function compile(type, src) {
      var s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) return null;
      return s;
    }
    var vs = compile(gl.VERTEX_SHADER, vsSrc);
    var fs = compile(gl.FRAGMENT_SHADER, fsSrc);
    if (!vs || !fs) return;
    var prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);

    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(prog, "p");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    var uT = gl.getUniformLocation(prog, "t");
    var uR = gl.getUniformLocation(prog, "r");
    var inView = true;
    var glRaf = null;
    var start = performance.now();

    function resize() {
      var rect = hero.getBoundingClientRect();
      var cw = Math.max(160, Math.floor((rect.width || 640) * 0.42));
      var ch = Math.max(120, Math.floor((rect.height || 360) * 0.42));
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
        gl.viewport(0, 0, cw, ch);
      }
    }
    resize();
    window.addEventListener("resize", resize, { passive: true });

    function draw(now) {
      if (!inView || document.hidden) { glRaf = null; return; }
      gl.uniform1f(uT, (now - start) * 0.001);
      gl.uniform2f(uR, canvas.width, canvas.height);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      glRaf = requestAnimationFrame(draw);
    }
    function startGl() {
      if (glRaf === null && inView && !document.hidden) glRaf = requestAnimationFrame(draw);
    }
    function stopGl() {
      if (glRaf !== null) { cancelAnimationFrame(glRaf); glRaf = null; }
    }

    if (typeof IntersectionObserver !== "undefined") {
      new IntersectionObserver(function (entries) {
        inView = entries[0] && entries[0].isIntersecting;
        if (inView) startGl(); else stopGl();
      }, { threshold: 0 }).observe(hero);
    }
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) stopGl(); else startGl();
    });
    startGl();
  }

  // Interactive Snap + Physics Review Carousel Slider + Unified Verified Review Hub
  function createReviewSlideEl(r) {
    var slide = document.createElement("div");
    slide.className = "bc-card bc-slide bc-rev-card";
    var stars = "";
    var n = Math.max(1, Math.min(5, Number(r.rating) || 5));
    for (var i = 0; i < n; i++) stars += "&#9733;";
    var initials = String(r.name || "R").trim().split(/\s+/).slice(0, 2).map(function (w) { return w.charAt(0).toUpperCase(); }).join("") || "R";
    slide.setAttribute("data-rating", String(n));
    slide.innerHTML =
      '<div class="bc-rev-card-body">' +
        '<div class="bc-rev-card-top">' +
          '<div class="bc-stars" aria-label="' + n + ' out of 5 stars">' + stars + '</div>' +
          '<span class="bc-rev-trip-tag">Verified Ride</span>' +
        '</div>' +
        '<p class="bc-review-quote">&ldquo;' + escapeHtml(r.comment) + '&rdquo;</p>' +
      '</div>' +
      '<div class="bc-reviewer">' +
        '<div class="bc-avatar">' + escapeHtml(initials) + '</div>' +
        '<div><strong style="display:inline-flex;align-items:center;gap:5px;">' + escapeHtml(r.name) + ' ' + VERIFIED_TICK_SVG + '</strong><small style="color:#64748b;display:block;">' + escapeHtml(r.route || "Verified Rider") + '</small></div>' +
      '</div>';
    return slide;
  }

  function initReviewSlider() {
    var wrap = document.getElementById("bc-review-slider");
    if (!wrap) return;
    var track = wrap.querySelector(".bc-slider-track");
    var viewport = wrap.querySelector(".bc-slider-viewport");
    var dotsBox = wrap.querySelector(".bc-slider-dots");
    var prevBtn = wrap.querySelector(".bc-slider-prev");
    var nextBtn = wrap.querySelector(".bc-slider-next");
    if (!viewport || !track) return;

    try {
      var savedReviews = JSON.parse(localStorage.getItem("bandikuicabs_reviews_v1") || "[]");
      if (Array.isArray(savedReviews)) {
        savedReviews.slice().reverse().forEach(function (rev) {
          if (rev && rev.name && rev.comment) track.insertBefore(createReviewSlideEl(rev), track.firstChild);
        });
      }
    } catch (err) {}

    var slides = wrap.querySelectorAll(".bc-slide");
    if (!slides.length) return;

    var avgEl = document.getElementById("bc-rev-avg-score");
    var countEl = document.getElementById("bc-rev-count-label");
    function updateReviewSummary() {
      slides = wrap.querySelectorAll(".bc-slide");
      var total = slides.length;
      var sum = 0;
      slides.forEach(function (s) {
        var r = Number(s.getAttribute("data-rating")) || 5;
        sum += Math.max(1, Math.min(5, r));
      });
      var avg = total ? (sum / total).toFixed(1) : "5.0";
      if (avgEl) avgEl.textContent = avg;
      if (countEl) countEl.textContent = total + " Verified Rider Reviews \u2022 100% Real Bookings";
    }
    updateReviewSummary();

    var curIdx = 0;
    var autoTimer = null;
    var paused = false;
    var isWriting = false;

    function perView() {
      if (window.innerWidth <= 640) return 1;
      if (window.innerWidth <= 1024) return 2;
      return 3;
    }
    function maxIdx() {
      return Math.max(0, slides.length - perView());
    }
    function buildDots() {
      if (!dotsBox) return;
      var count = maxIdx() + 1;
      dotsBox.innerHTML = "";
      for (var i = 0; i < count; i++) {
        (function (idx) {
          var d = document.createElement("button");
          d.type = "button";
          d.className = "bc-slider-dot" + (idx === curIdx ? " active" : "");
          d.setAttribute("aria-label", "Go to slide " + (idx + 1));
          d.addEventListener("click", function () { goTo(idx); });
          dotsBox.appendChild(d);
        })(i);
      }
    }
    function syncDots() {
      if (!dotsBox) return;
      var dots = dotsBox.querySelectorAll(".bc-slider-dot");
      dots.forEach(function (d, i) { d.classList.toggle("active", i === curIdx); });
    }
    function goTo(idx) {
      slides = wrap.querySelectorAll(".bc-slide");
      var mx = maxIdx();
      curIdx = Math.max(0, Math.min(mx, idx));
      var slideEl = slides[curIdx];
      if (slideEl) viewport.scrollTo({ left: slideEl.offsetLeft, behavior: "smooth" });
      syncDots();
    }

    if (prevBtn) prevBtn.addEventListener("click", function () { goTo(curIdx <= 0 ? maxIdx() : curIdx - 1); });
    if (nextBtn) nextBtn.addEventListener("click", function () { goTo(curIdx >= maxIdx() ? 0 : curIdx + 1); });

    var scTick = false;
    viewport.addEventListener("scroll", function () {
      if (scTick) return;
      scTick = true;
      requestAnimationFrame(function () {
        scTick = false;
        var sl = viewport.scrollLeft;
        var best = 0;
        var bestDist = Infinity;
        for (var i = 0; i <= maxIdx(); i++) {
          var d = Math.abs(slides[i].offsetLeft - sl);
          if (d < bestDist) { bestDist = d; best = i; }
        }
        if (best !== curIdx) { curIdx = best; syncDots(); }
      });
    }, { passive: true });

    wrap.addEventListener("pointerenter", function () { paused = true; });
    wrap.addEventListener("pointerleave", function () { paused = false; });
    wrap.addEventListener("touchstart", function () { paused = true; }, { passive: true });

    window.addEventListener("resize", function () {
      curIdx = Math.min(curIdx, maxIdx());
      buildDots();
    }, { passive: true });

    buildDots();
    if (window.BC_SB) {
      window.BC_SB.from("reviews")
        .select("id,name,route,rating,comment,created_at")
        .order("created_at", { ascending: false })
        .limit(25)
        .then(function (res) {
          if (!res || res.error || !Array.isArray(res.data) || !res.data.length) return;
          track.innerHTML = "";
          res.data.forEach(function (rev) {
            if (rev && rev.name && rev.comment) track.appendChild(createReviewSlideEl(rev));
          });
          updateReviewSummary();
          curIdx = 0;
          buildDots();
          goTo(0);
        })
        .catch(function () {});
    }
    if (!prefersReducedMotion()) {
      autoTimer = setInterval(function () {
        if (paused || isWriting || document.hidden) return;
        goTo(curIdx >= maxIdx() ? 0 : curIdx + 1);
      }, 5200);
    }

    // Unified Segmented Mode Switcher (Read Reviews <-> Write Verified Review)
    var revTabRead = document.getElementById("bc-rev-tab-read");
    var revReadPane = document.getElementById("bc-rev-read-pane");
    var revOpenBtn = document.getElementById("bc-rev-open-btn");
    var revVerifyWrap = document.getElementById("bc-rev-verify-wrap");
    var revCancelBtn = document.getElementById("bc-rev-cancel-btn");
    var revStep1 = document.getElementById("bc-rev-step-1");
    var revStep2 = document.getElementById("bc-rev-step-2");
    var revPhone = document.getElementById("bc-rev-phone");
    var revVerifyBtn = document.getElementById("bc-rev-verify-btn");
    var revStatus = document.getElementById("bc-rev-status");
    var revForm = document.getElementById("bc-rev-form");
    var revName = document.getElementById("bc-rev-name");
    var revRoute = document.getElementById("bc-rev-route");
    var revText = document.getElementById("bc-rev-text");
    var revRatingText = document.getElementById("bc-rev-rating-text");
    if (!revPhone || !revVerifyBtn || !revForm) return;

    function setHubMode(mode) {
      isWriting = (mode === "write");
      if (revReadPane) revReadPane.classList.toggle("active", !isWriting);
      if (revVerifyWrap) revVerifyWrap.classList.toggle("open", isWriting);
      if (revTabRead) {
        revTabRead.classList.toggle("active", !isWriting);
        revTabRead.setAttribute("aria-selected", String(!isWriting));
      }
      if (revOpenBtn) {
        revOpenBtn.classList.toggle("active", isWriting);
        revOpenBtn.setAttribute("aria-selected", String(isWriting));
      }
      if (isWriting && revPhone && !verifiedPhone) {
        setTimeout(function () { revPhone.focus(); }, 60);
      } else if (!isWriting) {
        requestAnimationFrame(function () { goTo(curIdx); });
      }
    }

    if (revTabRead) revTabRead.addEventListener("click", function () { setHubMode("read"); });
    if (revOpenBtn) revOpenBtn.addEventListener("click", function () { setHubMode("write"); });
    if (revCancelBtn) revCancelBtn.addEventListener("click", function () { setHubMode("read"); });

    var verifiedPhone = null;
    var selectedStars = 5;
    var STAR_LABELS = {
      1: "1/5 \u2022 Needs Improvement",
      2: "2/5 \u2022 Fair",
      3: "3/5 \u2022 Good Ride",
      4: "4/5 \u2022 Very Good",
      5: "5/5 \u2022 Excellent Ride"
    };

    function updateStarButtons(rating) {
      selectedStars = rating;
      document.querySelectorAll("#bc-rev-stars [data-star]").forEach(function (sBtn) {
        sBtn.classList.toggle("lit", Number(sBtn.getAttribute("data-star")) <= rating);
      });
      if (revRatingText) revRatingText.textContent = STAR_LABELS[rating] || "5/5 \u2022 Excellent Ride";
    }
    document.querySelectorAll("#bc-rev-stars [data-star]").forEach(function (sBtn) {
      sBtn.addEventListener("click", function () {
        updateStarButtons(Number(sBtn.getAttribute("data-star")) || 5);
      });
    });

    function syncStepPills(isVerified) {
      if (revStep1) {
        revStep1.classList.toggle("done", isVerified);
        revStep1.classList.toggle("active", !isVerified);
        revStep1.textContent = isVerified ? "1. Trip Verified \u2713" : "1. Verify Booked Number";
      }
      if (revStep2) {
        revStep2.classList.toggle("active", isVerified);
        revStep2.classList.remove("done");
      }
    }

    revPhone.addEventListener("input", function () {
      var cleanNow = revPhone.value.replace(/\D/g, "").slice(-10);
      if (verifiedPhone && cleanNow !== verifiedPhone) {
        verifiedPhone = null;
        revForm.classList.remove("open");
        syncStepPills(false);
        if (revStatus) { revStatus.className = "bc-rev-status"; revStatus.textContent = ""; }
      }
    });

    revVerifyBtn.addEventListener("click", async function () {
      var phone10 = revPhone.value.replace(/\D/g, "").slice(-10);
      verifiedPhone = null;
      revForm.classList.remove("open");
      syncStepPills(false);
      if (!/^[6-9]\d{9}$/.test(phone10)) {
        revStatus.className = "bc-rev-status err";
        revStatus.textContent = "Please enter a valid 10-digit mobile number first.";
        revPhone.focus();
        return;
      }

      var origLabel = revVerifyBtn.textContent;
      revVerifyBtn.disabled = true;
      revVerifyBtn.textContent = "Checking...";
      var found = null;

      try {
        var localList = JSON.parse(localStorage.getItem("bandikuicabs_bookings_v5") || "[]");
        if (Array.isArray(localList)) {
          found = localList.find(function (b) { return b && b.phone === phone10; }) || null;
        }
      } catch (e1) {}

      if (!found && sb && typeof sb.rpc === "function") {
        try {
          var q = await sb.rpc("customer_booking_stats", { p_phone: phone10 });
          if (!q.error && q.data && Number(q.data.count) > 0) {
            found = { name: q.data.customer_name, destination: q.data.destination };
          }
        } catch (e2) {}
      }

      revVerifyBtn.disabled = false;
      revVerifyBtn.textContent = origLabel;

      if (!found) {
        revStatus.className = "bc-rev-status err";
        revStatus.textContent = "No booking found for +91 " + phone10 + ". Only riders who booked a taxi on Bandikui Taxi can post a review.";
        return;
      }

      verifiedPhone = phone10;
      syncStepPills(true);
      revStatus.className = "bc-rev-status ok";
      revStatus.textContent = "Booking verified for +91 " + phone10 + "! Rate your trip below.";
      if (revName && !revName.value && found.name) revName.value = found.name;
      if (revRoute && !revRoute.value && found.destination) revRoute.value = "Bandikui \u2192 " + found.destination;
      revForm.classList.add("open");
      if (revText) revText.focus();
    });

    revForm.addEventListener("submit", async function (e) {
      e.preventDefault();
      if (!verifiedPhone) {
        revStatus.className = "bc-rev-status err";
        revStatus.textContent = "Please verify your booked mobile number first.";
        return;
      }
      var nameVal = (revName ? revName.value : "").trim().slice(0, 50);
      var routeVal = (revRoute ? revRoute.value : "").trim().slice(0, 60) || "Verified Rider";
      var commentVal = (revText ? revText.value : "").trim().slice(0, 320);
      if (!nameVal || commentVal.length < 5) {
        showToast("Please write your name and a short review comment.", "error");
        return;
      }

      var newRev = { name: nameVal, route: routeVal, comment: commentVal, rating: selectedStars, phone: verifiedPhone };
      if (window.BC_SB) {
        try {
          await window.BC_SB.from("reviews").insert([newRev]);
        } catch (err) {}
      }
      try {
        var list = JSON.parse(localStorage.getItem("bandikuicabs_reviews_v1") || "[]");
        if (!Array.isArray(list)) list = [];
        list.unshift(newRev);
        localStorage.setItem("bandikuicabs_reviews_v1", JSON.stringify(list.slice(0, 15)));
      } catch (e3) {}

      track.insertBefore(createReviewSlideEl(newRev), track.firstChild);
      updateReviewSummary();
      buildDots();
      if (revText) revText.value = "";
      revForm.classList.remove("open");
      syncStepPills(false);
      if (revStatus) { revStatus.className = "bc-rev-status"; revStatus.textContent = ""; }
      setHubMode("read");
      goTo(0);
      showToast("Thank you! Your verified review is now live.", "success");
    });
  }

  // Real Spring-Damper Physics on Magnetic Buttons (sleeps cleanly at 0ms idle)
  function initSpringPhysics() {
    if (!window.matchMedia || !window.matchMedia("(any-hover: hover) and (pointer: fine)").matches || prefersReducedMotion()) return;
    var els = document.querySelectorAll(".bc-btn-volt, .bc-btn-ink, .bc-slider-arrow");
    els.forEach(function (el) {
      if (el.getAttribute("data-phys-init") === "1") return;
      el.setAttribute("data-phys-init", "1");
      var tx = 0, ty = 0, cx = 0, cy = 0, vx = 0, vy = 0, raf = null;

      function step() {
        var fx = (tx - cx) * 0.18;
        var fy = (ty - cy) * 0.18;
        vx = (vx + fx) * 0.72;
        vy = (vy + fy) * 0.72;
        cx += vx;
        cy += vy;
        if (Math.abs(tx - cx) < 0.04 && Math.abs(ty - cy) < 0.04 && Math.abs(vx) < 0.04 && Math.abs(vy) < 0.04) {
          cx = tx; cy = ty;
          el.style.transform = (tx === 0 && ty === 0) ? "" : ("translate3d(" + cx.toFixed(2) + "px," + cy.toFixed(2) + "px,0)");
          raf = null;
          return;
        }
        el.style.transform = "translate3d(" + cx.toFixed(2) + "px," + cy.toFixed(2) + "px,0)";
        raf = requestAnimationFrame(step);
      }
      function wake() { if (raf === null) raf = requestAnimationFrame(step); }

      el.addEventListener("pointermove", function (e) {
        var r = el.getBoundingClientRect();
        if (!r.width || !r.height) return;
        var dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
        var dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
        tx = Math.max(-5, Math.min(5, dx * 5));
        ty = Math.max(-4, Math.min(4, dy * 4));
        wake();
      });
      el.addEventListener("pointerleave", function () {
        tx = 0; ty = 0;
        wake();
      });
    });
  }

  // Desktop Pointer Radial Halo Follower
  function initMouseHalo() {
    if (!window.matchMedia || !window.matchMedia("(any-hover: hover) and (pointer: fine)").matches || prefersReducedMotion()) return;
    var halo = document.createElement("div");
    halo.className = "bc-cursor-glow";
    halo.setAttribute("aria-hidden", "true");
    document.body.appendChild(halo);

    var mx = -300, my = -300, pending = false, hideTimer = null;
    window.addEventListener("pointermove", function (e) {
      mx = e.clientX - 110;
      my = e.clientY - 110;
      halo.style.opacity = "1";
      clearTimeout(hideTimer);
      hideTimer = setTimeout(function () { halo.style.opacity = "0"; }, 1100);
      if (pending) return;
      pending = true;
      requestAnimationFrame(function () {
        pending = false;
        halo.style.transform = "translate3d(" + mx + "px," + my + "px,0)";
      });
    }, { passive: true });
    document.addEventListener("mouseleave", function () { halo.style.opacity = "0"; });
  }

  function isPjaxShellUrl(url) {
    if (!url || url.origin !== window.location.origin) return false;
    var p = (url.pathname || "").toLowerCase();
    if (/\/(admin|driver)(?:\/|$)/i.test(p)) return false;
    if (/\/p\/(book-taxi|admin|delete-account)(?:\.html)?$/i.test(p)) return false;
    return p === "/" || p.endsWith("/index.html") || p.endsWith("/bandikui-taxi/") || p.endsWith("/bandikuicabs/") ||
      /\/(p|routes|posts)\/[^/]+\.html$/i.test(p);
  }

  var topLoaderTimer = null;
  function showTopLoader() {
    var bar = document.getElementById("bc-top-loader");
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "bc-top-loader";
      document.body.appendChild(bar);
    }
    clearTimeout(topLoaderTimer);
    bar.style.width = "25%";
    bar.classList.add("is-active");
    topLoaderTimer = setTimeout(function () { bar.style.width = "75%"; }, 90);
  }

  function hideTopLoader() {
    var bar = document.getElementById("bc-top-loader");
    if (!bar) return;
    clearTimeout(topLoaderTimer);
    bar.style.width = "100%";
    setTimeout(function () {
      bar.classList.remove("is-active");
      setTimeout(function () { bar.style.width = "0%"; }, 180);
    }, 120);
  }

  var toastTimer = null;
  function showToast(msg, type) {
    var el = document.getElementById("bc-toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "bc-toast";
      el.setAttribute("role", "status");
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.className = "";
    if (type === "error") el.classList.add("is-error");
    else if (type === "success") el.classList.add("is-success");
    void el.offsetWidth;
    el.classList.add("is-show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove("is-show"); }, 2600);
  }
  window.BC_TOAST = showToast;

  // Smooth Page Transitions + bfcache safety
  function initPageTransitions() {
    if (prefersReducedMotion()) return;
    var veil = document.createElement("div");
    veil.id = "bc-page-veil";
    veil.setAttribute("aria-hidden", "true");
    document.body.appendChild(veil);

    window.addEventListener("pageshow", function () {
      veil.classList.remove("is-leaving");
    });

    document.addEventListener("click", function (e) {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var a = e.target.closest("a[href]");
      if (!a) return;
      var href = a.getAttribute("href");
      if (!href || href.charAt(0) === "#" || a.target === "_blank" || a.hasAttribute("download")) return;
      if (/^(mailto:|tel:|javascript:)/i.test(href)) return;
      try {
        var url = normalizeSiteUrl(new URL(href, window.location.href));
        if (url.origin !== window.location.origin) return;
        if (url.pathname === window.location.pathname && url.hash) return;
        if (isPjaxShellUrl(url) && !isBookingAppPage()) return;
        e.preventDefault();
        if (a.closest(".bc-mobile-bottom-nav")) {
          showTopLoader();
          window.location.href = url.href;
          return;
        }
        showTopLoader();
        veil.classList.add("is-leaving");
        setTimeout(function () { window.location.href = url.href; }, 165);
        setTimeout(function () { veil.classList.remove("is-leaving"); }, 1200);
      } catch (err) {}
    });
  }

  // Text Stat Count-Up Animation on Scroll
  function initCountUps() {
    var nodes = document.querySelectorAll("[data-count-to]");
    if (!nodes.length || prefersReducedMotion() || typeof IntersectionObserver === "undefined") return;
    var cObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var el = entry.target;
        cObs.unobserve(el);
        var target = parseFloat(el.getAttribute("data-count-to")) || 0;
        var suffix = el.getAttribute("data-count-suffix") || "";
        var prefix = el.getAttribute("data-count-prefix") || "";
        var startTs = null;
        var dur = 850;
        function frame(ts) {
          if (!startTs) startTs = ts;
          var p = Math.min(1, (ts - startTs) / dur);
          var ease = 1 - Math.pow(1 - p, 3);
          var val = Math.round(target * ease);
          el.textContent = prefix + val.toLocaleString("en-IN") + suffix;
          if (p < 1) requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
      });
    }, { threshold: 0.25 });
    nodes.forEach(function (n) { cObs.observe(n); });
  }

  function initHomeEffects() {
    var ROOT = getSiteRoot();
    var heroBookBtn = document.querySelector(".bc-hero-book-btn");
    if (heroBookBtn && heroBookBtn.dataset.bcBound !== "1") {
      heroBookBtn.dataset.bcBound = "1";
      heroBookBtn.addEventListener("click", function (e) {
        var qp = document.getElementById("qc-pickup");
        var qd = document.getElementById("qc-dest");
        var qc = document.getElementById("qc-taxi");
        var qt = document.getElementById("qc-trip");
        var qa = document.getElementById("qc-ac");
        if (!qp && !qd) return;
        e.preventDefault();
        var params = new URLSearchParams();
        if (qp && qp.value.trim()) params.set("pickup", qp.value.trim());
        if (qd && qd.value.trim()) params.set("dest", qd.value.trim());
        if (qc && qc.value) params.set("taxi", qc.value);
        if (qt && qt.value) params.set("trip", qt.value);
        if (qa && qa.value) params.set("ac", qa.value);
        window.location.href = ROOT + "p/book-taxi.html?" + params.toString();
      });
    }

    var trackBtn = document.getElementById("bc-hero-track-btn");
    var trackOverlay = document.getElementById("bc-track-overlay");
    var trackClose = document.getElementById("bc-track-close");
    var trackForm = document.getElementById("bc-track-form");
    var trackPhone = document.getElementById("bc-track-phone");
    var trackResults = document.getElementById("bc-track-results");

    if (trackBtn && trackOverlay && trackBtn.dataset.bcBound !== "1") {
      trackBtn.dataset.bcBound = "1";
      var closeTrack = function () {
        trackOverlay.classList.remove("open");
        trackOverlay.setAttribute("aria-hidden", "true");
      };
      trackBtn.addEventListener("click", function () {
        if (trackPhone && !trackPhone.value) {
          try { trackPhone.value = localStorage.getItem("bc_last_phone") || ""; } catch (e) {}
        }
        trackOverlay.classList.add("open");
        trackOverlay.setAttribute("aria-hidden", "false");
        if (trackPhone && trackPhone.value.replace(/\D/g, "").length >= 10 && trackForm) {
          trackForm.dispatchEvent(new Event("submit"));
        }
      });
      if (trackClose) trackClose.addEventListener("click", closeTrack);
      trackOverlay.addEventListener("click", function (e) {
        if (e.target === trackOverlay) closeTrack();
      });
      if (trackForm && trackResults) {
        trackForm.addEventListener("submit", async function (e) {
          e.preventDefault();
          var digits = (trackPhone.value || "").replace(/\D/g, "").slice(-10);
          if (digits.length !== 10) {
            trackResults.innerHTML = '<div style="padding:12px;background:#fef2f2;color:#b91c1c;border-radius:12px;font-size:13px;font-weight:700;">Please enter a valid 10-digit mobile number. / कृपया सही 10-अंकीय मोबाइल नंबर दर्ज करें।</div>';
            return;
          }
          trackResults.innerHTML = '<div style="padding:14px;text-align:center;color:#64748b;font-size:13px;font-weight:600;">Checking live bookings...</div>';
          var sbLive = window.BC_SB;
          if (!sbLive) {
            trackResults.innerHTML = '<div style="padding:12px;color:#b91c1c;font-size:13px;">Unable to connect to live server.</div>';
            return;
          }
          try {
            try { localStorage.setItem("bc_last_phone", digits); } catch (e) {}
            var res = await sbLive.rpc("customer_track_bookings", { p_phone: digits });
            if (res && res.error) throw new Error(res.error.message || "Connection error");
            var rows = (res && res.data) || [];
            if (!rows.length) {
              trackResults.innerHTML = '<div style="padding:16px;text-align:center;background:#f8fafc;border-radius:12px;color:#64748b;font-size:13px;font-weight:600;">No booking found for +91 ' + escapeHtml(digits) + '. / इस नंबर पर कोई बुकिंग नहीं मिली।</div>';
              return;
            }
            trackResults.innerHTML = rows.map(function (b) {
            var st = String(b.status || "pending").toLowerCase();
            var curDrv = String(b.driver_name || "").trim();
            var isLocked = (st === "confirmed" || st === "completed") && Number(b.final_fare) > 0;
            var stLabel = st === "confirmed" ? (isLocked ? "DRIVER APPROVED ✓" : "CONFIRMED") : (st === "pending" && curDrv ? "DRIVER ALLOTTED" : st.toUpperCase());
            var bg = st === "completed" ? "#dcfce7;color:#15803d" : st === "confirmed" ? "#dbeafe;color:#1d4ed8" : st === "cancelled" ? "#fee2e2;color:#b91c1c" : (curDrv ? "#e0f2fe;color:#0369a1" : "#fef9c3;color:#a16207");
            var fare = b.final_fare || b.fare || b.estimated_fare || "";
            var drvPhone = String(b.driver_phone || "").replace(/\D/g, "").slice(-10);
            var reqDrv = String(b.requested_driver || "").trim();
            if (!reqDrv && b.travel_datetime && b.travel_datetime.indexOf("| Req:") !== -1) {
              reqDrv = String(b.travel_datetime.split("| Req:")[1] || "").trim();
            }
            var reassignNote = "";
            if (!curDrv && st === "pending") {
              reassignNote = '<div style="margin-top:6px;padding:7px 10px;border-radius:9px;background:#fefce8;border:1px solid #fde047;font-size:11.5px;color:#854d0e;font-weight:600;">Pending Admin Dispatch — Verified driver allotment is in progress.</div>';
            } else if (reqDrv && curDrv && reqDrv.toLowerCase() !== curDrv.toLowerCase()) {
              reassignNote = '<div style="margin-top:6px;padding:7px 10px;border-radius:9px;background:#eff6ff;border:1px solid #93c5fd;font-size:11.5px;color:#1e3a8a;font-weight:600;">Your selected driver (' + escapeHtml(reqDrv) + ') is unavailable due to an emergency. Allotted to verified driver <strong>' + escapeHtml(curDrv) + '</strong>.<div style="font-weight:500;margin-top:2px;">आपातकालीन कारण से चुने गए ड्राइवर उपलब्ध नहीं हैं; आपकी बुकिंग दूसरे सत्यापित ड्राइवर को आवंटित की गई है।</div></div>';
            }
            return (
              '<div style="border:1px solid #e2e8f0;border-radius:14px;padding:12px 14px;margin-bottom:10px;background:#fff;">' +
                '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">' +
                  '<strong style="font-size:14px;">#' + escapeHtml(b.id) + ' &bull; ' + escapeHtml(b.customer_name || "Rider") + '</strong>' +
                  '<span style="font-size:11px;font-weight:800;padding:3px 10px;border-radius:9999px;background:' + bg + ';">' + escapeHtml(stLabel) + '</span>' +
                '</div>' +
                '<div style="font-size:13px;color:#334155;margin-bottom:4px;"><b>Route:</b> ' + escapeHtml(b.pickup || "-") + ' &rarr; ' + escapeHtml(b.destination || "-") + '</div>' +
                '<div style="font-size:12.5px;color:#64748b;"><b>Taxi:</b> ' + escapeHtml(b.vehicle_model || b.vehicle_name || "-") + (b.driver_name ? " (" + escapeHtml(b.driver_name) + ")" : " (Pending Admin Dispatch)") + (fare ? " &bull; <b>" + (b.final_fare ? "Fare Locked:" : "Est. Fare:") + "</b> " + (b.final_fare ? "" : "~") + "₹" + escapeHtml(fare) + (b.final_fare ? "" : " (final confirmed by driver)") : "") + '</div>' +
                reassignNote +
                (drvPhone ? '<div style="margin-top:8px;"><a href="tel:+91' + escapeHtml(drvPhone) + '" class="bc-btn bc-btn-outline" style="padding:6px 12px;font-size:12px;border-radius:9999px;">Call Driver (+91 ' + escapeHtml(drvPhone) + ')</a></div>' : '') +
              '</div>'
            );
            }).join("");
          } catch (err) {
            trackResults.innerHTML = '<div style="padding:12px;color:#b91c1c;font-size:13px;">Error: ' + escapeHtml(err.message || "failed") + '</div>';
          }
        });
      }
    }

  }

  function bootAnimmaster() {
    initHeroChoreography();
    initRotateTextHeader();
    initShinyTextSweep();
    initScrollWatcher();
    initReviewSlider();
    initCountUps();
    initPageTransitions();

    if (typeof requestIdleCallback === "function") {
      requestIdleCallback(function () {
        attachSpotlightHover();
        initSpringPhysics();
      }, { timeout: 500 });
    } else {
      setTimeout(function () {
        attachSpotlightHover();
        initSpringPhysics();
      }, 120);
    }

    initHomeEffects();

    var shallowGrids = document.querySelectorAll("#dest-grid, #blog-grid");
    if (shallowGrids.length && typeof MutationObserver !== "undefined") {
      var mo = new MutationObserver(function () { window.BC_ANIM_REFRESH(); });
      shallowGrids.forEach(function (g) { mo.observe(g, { childList: true }); });
    }
  }

  var trkAutoTimer = null;
  function initTrackPage() {
    var form = document.getElementById("trk-form");
    var inp = document.getElementById("trk-phone");
    var out = document.getElementById("trk-results");
    if (!form || !inp || !out || form.dataset.bcBound === "1") return;
    form.dataset.bcBound = "1";

    async function lookup(digits, silent) {
      if (digits.length !== 10) {
        out.innerHTML = '<div class="trk-item" style="background:#fef2f2;border-color:#fecaca;color:#b91c1c;font-weight:700;">Please enter a valid 10-digit mobile number. / कृपया सही 10-अंकीय मोबाइल नंबर दर्ज करें।</div>';
        return;
      }
      if (!silent) {
        out.innerHTML =
          '<div class="bc-skel-card"><div class="bc-skel-line w-60"></div><div class="bc-skel-line w-85"></div><div class="bc-skel-line w-40"></div></div>' +
          '<div class="bc-skel-card"><div class="bc-skel-line w-60"></div><div class="bc-skel-line w-85"></div><div class="bc-skel-line w-40"></div></div>';
      }
      try { localStorage.setItem("bc_last_phone", digits); } catch (e) {}
      var sbLive = window.BC_SB;
      if (!sbLive) {
        out.innerHTML = '<div class="trk-item" style="color:#b91c1c;font-weight:700;">Unable to connect to live server. <button type="button" id="trk-retry-btn" class="bc-btn bc-btn-outline" style="margin-left:8px;padding:6px 12px;font-size:12px;">Retry</button></div>';
        var rb0 = document.getElementById("trk-retry-btn");
        if (rb0) rb0.addEventListener("click", function () { lookup(digits, false); });
        return;
      }
      try {
        var res = await sbLive.rpc("customer_track_bookings", { p_phone: digits });
        if (res && res.error) throw new Error(res.error.message || "Server error");
        var rows = (res && res.data) || [];
        if (!rows.length) {
          clearInterval(trkAutoTimer);
          out.innerHTML = '<div class="trk-item" style="text-align:center;color:#64748b;font-weight:600;">No booking found for +91 ' + escapeHtml(digits) + '. / इस नंबर पर कोई बुकिंग नहीं मिली।</div>';
          return;
        }
        var focusBid = "";
        try { focusBid = new URLSearchParams(window.location.search).get("bid") || ""; } catch (e) {}
        if (focusBid) {
          rows = rows.slice().sort(function (a, b) {
            return (String(b.id) === String(focusBid) ? 1 : 0) - (String(a.id) === String(focusBid) ? 1 : 0);
          });
        }
        var hasActive = rows.some(function (b) {
          var s = String(b.status || "pending").toLowerCase();
          return s === "pending" || s === "confirmed";
        });
        document.querySelectorAll('.bc-mobile-bottom-nav .bc-bottom-item[href*="track"]').forEach(function (el) {
          el.classList.toggle("has-active-ride", hasActive);
        });
        var liveHeader = hasActive ? '<div class="trk-live-pill"><span class="trk-live-dot"></span>Live &bull; Auto-updating every 15s</div>' : '';
        out.innerHTML = liveHeader + rows.map(function (b) {
          var st = String(b.status || "pending").toLowerCase();
          var curDrv = String(b.driver_name || "").trim();
          var isLocked = (st === "confirmed" || st === "completed") && Number(b.final_fare) > 0;
          var stLabel = st === "confirmed" ? (isLocked ? "DRIVER APPROVED ✓" : "CONFIRMED") : (st === "pending" && curDrv ? "DRIVER ALLOTTED" : st.toUpperCase());
          var bg = st === "completed" ? "#dcfce7;color:#15803d" : st === "confirmed" ? "#dbeafe;color:#1d4ed8" : st === "cancelled" ? "#fee2e2;color:#b91c1c" : (curDrv ? "#e0f2fe;color:#0369a1" : "#fef9c3;color:#a16207");
          var fare = b.final_fare || b.fare || b.estimated_fare || "";
          var drvPhone = String(b.driver_phone || "").replace(/\D/g, "").slice(-10);
          var dt = b.created_at ? new Date(b.created_at).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "";
          var reqDrv = String(b.requested_driver || "").trim();
          if (!reqDrv && b.travel_datetime && b.travel_datetime.indexOf("| Req:") !== -1) {
            reqDrv = String(b.travel_datetime.split("| Req:")[1] || "").trim();
          }
          var noticeHtml = "";
          if (!curDrv && st === "pending") {
            noticeHtml =
              '<div style="margin-top:8px;padding:8px 11px;border-radius:10px;background:#fefce8;border:1px solid #fde047;font-size:12.5px;color:#854d0e;font-weight:600;line-height:1.45;">' +
                'Pending Admin Dispatch' + (reqDrv ? ' (Requested: ' + escapeHtml(reqDrv) + ')' : '') + ' — A verified driver will be allotted shortly.' +
                '<div style="font-size:11.5px;margin-top:2px;font-weight:500;">प्रतीक्षा: एडमिन द्वारा जल्द ही सत्यापित ड्राइवर आवंटित किया जाएगा।</div>' +
              '</div>';
          } else if (reqDrv && curDrv && reqDrv.toLowerCase() !== curDrv.toLowerCase()) {
            noticeHtml =
              '<div style="margin-top:8px;padding:8px 11px;border-radius:10px;background:#eff6ff;border:1px solid #93c5fd;font-size:12.5px;color:#1e3a8a;font-weight:600;line-height:1.45;">' +
                'Notice: The driver you selected (' + escapeHtml(reqDrv) + ') is unavailable due to an emergency. Your booking has been allotted to verified driver <strong>' + escapeHtml(curDrv) + '</strong>.' +
                '<div style="font-size:11.5px;margin-top:2px;font-weight:500;">सूचना: आपके द्वारा चुने गए ड्राइवर (' + escapeHtml(reqDrv) + ') आपातकालीन कारण से उपलब्ध नहीं हैं, इसलिए आपकी सुविधा के लिए बुकिंग दूसरे सत्यापित ड्राइवर <strong>' + escapeHtml(curDrv) + '</strong> को आवंटित कर दी गई है।</div>' +
              '</div>';
          }
          var isFocused = Boolean(focusBid && String(b.id) === String(focusBid));
          return (
            '<div class="trk-item"' + (isFocused ? ' style="border:2px solid #16a34a;box-shadow:0 8px 22px rgba(22,163,74,0.12);"' : '') + '>' +
              '<div class="trk-item-top">' +
                '<div><strong style="font-size:15px;">#' + escapeHtml(b.id) + ' &bull; ' + escapeHtml(b.customer_name || "Rider") + '</strong> <span style="font-size:12px;color:#64748b;">' + escapeHtml(dt) + '</span></div>' +
                '<span class="trk-badge" style="background:' + bg + ';">' + escapeHtml(stLabel) + '</span>' +
              '</div>' +
              '<div class="trk-row"><b>Route:</b> ' + escapeHtml(b.pickup || "-") + ' &rarr; ' + escapeHtml(b.destination || "-") + '</div>' +
              '<div class="trk-row"><b>Taxi &amp; Driver:</b> ' + escapeHtml(b.vehicle_model || b.vehicle_name || "-") + (b.driver_name ? " (" + escapeHtml(b.driver_name) + ")" : " (Pending Admin Dispatch)") + '</div>' +
              '<div class="trk-row"><b>Trip:</b> ' + escapeHtml(b.trip_type || "-") + ' &bull; ' + escapeHtml(b.ac_preference || b.ac_pref || "AC") + (fare ? ' &bull; <b>' + (b.final_fare ? "Fare Locked:" : "Est. Fare:") + '</b> <strong style="color:#15803d;">' + (b.final_fare ? "" : "~") + '₹' + escapeHtml(fare) + '</strong>' + (b.final_fare ? "" : ' <span style="font-size:11px;color:#64748b;">(indicative)</span>') : "") + '</div>' +
              noticeHtml +
              (b.final_fare && st === "confirmed" ? '<div style="margin-top:8px;padding:8px 11px;border-radius:10px;background:#f0fdf4;border:1px solid #bbf7d0;font-size:12.5px;color:#15803d;font-weight:700;">Driver Approved &amp; Final Fare Locked: &#8377;' + escapeHtml(b.final_fare) + '</div>' : '') +
              '<div style="margin-top:10px;padding-top:10px;border-top:1px solid #f1f5f9;display:flex;gap:8px;flex-wrap:wrap;">' +
                (drvPhone
                  ? '<a href="tel:+91' + escapeHtml(drvPhone) + '" class="bc-btn bc-btn-outline" style="padding:8px 14px;border-radius:9999px;font-size:12.5px;">Call Driver</a>' +
                    '<a href="https://wa.me/91' + escapeHtml(drvPhone) + '?text=' + encodeURIComponent("Namaste " + (curDrv || "Driver") + ", I am " + (b.customer_name || "your rider") + " for Booking #" + b.id + " (" + (b.pickup || "") + " to " + (b.destination || "") + ").") + '" target="_blank" rel="noopener noreferrer" class="bc-btn bc-btn-wa" style="padding:8px 14px;border-radius:9999px;font-size:12.5px;">WhatsApp Driver</a>'
                  : '<a href="' + getSiteRoot() + 'p/support.html" class="bc-btn bc-btn-outline" style="padding:8px 14px;border-radius:9999px;font-size:12.5px;">Support Desk</a>') +
              '</div>' +
            '</div>'
          );
        }).join("");

        clearInterval(trkAutoTimer);
        if (hasActive) {
          trkAutoTimer = setInterval(function () {
            var curOut = document.getElementById("trk-results");
            if (!curOut || !document.body.contains(curOut)) {
              clearInterval(trkAutoTimer);
              return;
            }
            if (document.visibilityState === "visible") lookup(digits, true);
          }, 15000);
        }
      } catch (err) {
        if (!silent) {
          out.innerHTML = '<div class="trk-item" style="color:#b91c1c;font-weight:600;">Unable to connect to live server (' + escapeHtml((err && err.message) || "network error") + '). <button type="button" id="trk-retry-btn" class="bc-btn bc-btn-outline" style="margin-left:8px;padding:6px 12px;font-size:12px;">Retry</button></div>';
          var rb = document.getElementById("trk-retry-btn");
          if (rb) rb.addEventListener("click", function () { lookup(digits, false); });
        }
      }
    }

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      lookup((inp.value || "").replace(/\D/g, "").slice(-10));
    });

    var refBtn = document.getElementById("trk-refresh-btn");
    if (refBtn) {
      refBtn.addEventListener("click", function () {
        var d = (inp.value || "").replace(/\D/g, "").slice(-10);
        if (d.length === 10) {
          lookup(d).then(function () { showToast("Booking status refreshed", "success"); });
        } else {
          showToast("10-digit mobile number enter karein", "error");
        }
      });
    }

    try {
      var spTrk = new URLSearchParams(window.location.search);
      var urlPh = (spTrk.get("phone") || "").replace(/\D/g, "").slice(-10);
      var saved = (localStorage.getItem("bc_last_phone") || "").replace(/\D/g, "").slice(-10);
      var initPh = urlPh.length === 10 ? urlPh : saved;
      if (initPh.length === 10) {
        inp.value = initPh;
        lookup(initPh);
      }
    } catch (e) {}
  }

  var destExtraLoaded = false;
  var destKnownSlugs = {};
  function initDestinationsPage() {
    var grid = document.getElementById("dest-grid");
    if (!grid || !window.BC_DATA || grid.dataset.bcBound === "1") return;
    grid.dataset.bcBound = "1";
    var ROOT = getSiteRoot();
    var sbLive = window.BC_SB;
    var cat = "all", q = "";
    var placesList = (window.BC_DATA.destinations || []).slice();

    function render() {
      var list = placesList.map(function (d) {
        var ov = getRouteOverride(d.name);
        if (!ov || (!ov.cat && !ov.dur && !(ov.km > 0))) return d;
        var clone = Object.assign({}, d);
        if (ov.cat) { clone.category = ov.cat.toLowerCase(); clone.type = ov.cat.toLowerCase(); }
        if (ov.dur) clone.duration = ov.dur;
        if (ov.km > 0) clone.km = ov.km;
        return clone;
      }).filter(function (d) {
        var c = (d.category || d.type || "").toLowerCase();
        var tags = Array.isArray(d.tags) ? d.tags.join(" ").toLowerCase() : "";
        if (cat !== "all" && c !== cat && !tags.includes(cat) && !(cat === "temple" && tags.includes("religious")) && !(cat === "wildlife" && tags.includes("nature"))) return false;
        var text = (d.name + " " + (d.desc || d.desc_text || "") + " " + (d.tag || d.type || "")).toLowerCase();
        if (q && !text.includes(q)) return false;
        return true;
      });
      if (!list.length) {
        grid.innerHTML = '<div class="bc-card" style="grid-column:1/-1;text-align:center;">No matching destinations found. <a href="' + ROOT + 'p/book-taxi.html" style="text-decoration:underline;font-weight:700;">Book custom destination &rarr;</a></div>';
        return;
      }
      grid.innerHTML = list.map(function (d, idx) {
        var c = (d.category || "").toLowerCase();
        var nLow = (d.name || "").toLowerCase();
        var imgFile = String(d.img || "dest-village.jpg").replace(/^(\.\.\/)?(assets\/img\/)?/, "");
        if (!d.img) {
          if (nLow.indexOf("khatu") !== -1) imgFile = "dest-khatu.jpg";
          else if (nLow.indexOf("salasar") !== -1) imgFile = "dest-salasar.jpg";
          else if (nLow.indexOf("balaji") !== -1 || nLow.indexOf("mata") !== -1 || nLow.indexOf("ajmer") !== -1 || nLow.indexOf("pandupol") !== -1 || nLow.indexOf("mahavir") !== -1 || nLow.indexOf("kaila") !== -1 || c === "temple") imgFile = "dest-balaji.jpg";
          else if (nLow.indexOf("abhaneri") !== -1) imgFile = "dest-abhaneri.jpg";
          else if (nLow.indexOf("jaipur") !== -1 || nLow.indexOf("agra") !== -1) imgFile = "dest-jaipur.jpg";
          else if (nLow.indexOf("bhangarh") !== -1 || nLow.indexOf("sariska") !== -1 || nLow.indexOf("ranthambore") !== -1 || c === "wildlife" || c === "heritage") imgFile = "dest-safari.jpg";
          else if (c === "hospital") imgFile = "dest-hospital.jpg";
          else if (nLow.indexOf("delhi") !== -1 || nLow.indexOf("airport") !== -1) imgFile = "dest-airport.jpg";
        }

        var tripParam = c === "city" ? "oneway" : "sameday";
        var roundEst = formatFareRange(calcFareRange(d.km || 20, "sameday", 0, 1, d.name));
        var oneWayEst = formatFareRange(calcFareRange(d.km || 20, "oneway", 0, 1, d.name));
        var tagText = d.tag ? (d.tag + " • " + (d.highlight || "Popular")) : (d.type || "Destination");
        var descText = d.desc || d.desc_text || "";
        var href = ROOT + "p/book-taxi.html?dest=" + encodeURIComponent(d.name) + "&km=" + encodeURIComponent(d.km || 0) + "&trip=" + tripParam;
        var SLUG_MAP = {
          "mehndipur balaji temple": "mehndipur-balaji",
          "mehndipur balaji": "mehndipur-balaji",
          "abhaneri chand baori & harshat mata": "abhaneri-chand-baori",
          "abhaneri chand baori": "abhaneri-chand-baori",
          "harshat mata temple": "harshat-mata-abhaneri",
          "bhangarh fort": "bhangarh-fort",
          "dausa city & district hq": "dausa",
          "dausa fort": "dausa",
          "geejgarh fort": "geejgarh",
          "narayani mata temple (alwar)": "narayani-mata",
          "sariska tiger reserve & pandupol": "sariska-tiger-reserve",
          "sariska tiger reserve": "sariska-tiger-reserve",
          "pandupol hanuman temple": "pandupol-hanuman-ji",
          "jaipur city & airport (jai)": "jaipur",
          "ranthambore national park": "ranthambore",
          "agra taj mahal & fatehpur sikri": "agra",
          "khatu shyam ji temple": "khatu-shyam-ji",
          "delhi ncr & igi airport (del)": "delhi-igi-airport",
          "ajmer sharif & pushkar": "ajmer-pushkar",
          "salasar balaji temple": "salasar-balaji"
        };
        var fallbackSlug = SLUG_MAP[nLow] || (d.name || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
        var hasRoutePage = Boolean(d.routeUrl || SLUG_MAP[nLow] || destKnownSlugs[fallbackSlug]);
        var routeRaw = d.routeUrl ? d.routeUrl.replace(/^\.\.\//, "") : ("routes/bandikui-to-" + fallbackSlug + "-taxi.html");
        var routeLink = /^https?:/i.test(routeRaw) ? routeRaw : (ROOT + routeRaw);
        routeLink = routeLink.replace(/\/p\/routes\//g, '/routes/').replace(/\/p\/p\//g, '/p/');
        var mapFallbackUrl = "https://maps.google.com/?saddr=Bandikui+Railway+Station,+Rajasthan&daddr=" + encodeURIComponent(d.mapQuery || (d.name + ", Rajasthan"));
        var secondBtn = hasRoutePage
          ? '<a class="bc-btn bc-btn-outline" href="' + escapeHtml(routeLink) + '" style="flex:1;padding:10px 12px;font-size:13px;justify-content:center;">View Route &rarr;</a>'
          : '<a class="bc-btn bc-btn-outline" href="' + escapeHtml(mapFallbackUrl) + '" target="_blank" rel="noopener noreferrer" style="flex:1;padding:10px 12px;font-size:13px;justify-content:center;">View Map &nearr;</a>';
        var eager = idx < 6 ? ' fetchpriority="high"' : '';
        var imgSrc = (ROOT + 'assets/img/' + imgFile).replace(/\/p\/assets\//g, '/assets/');
        return '<div class="bc-card" style="display:flex;flex-direction:column;justify-content:space-between;padding:18px;">' +
          '<div>' +
            '<div class="bc-fleet-photo" style="margin-bottom:14px;"><img src="' + imgSrc + '" alt="' + escapeHtml(d.name) + '"' + eager + ' onerror="if(!this.dataset.retried){this.dataset.retried=1;this.src=this.src.split(\'?\')[0]+\'?r=1\';}" /></div>' +
            '<span class="bc-tag bc-tag-link">' + escapeHtml(tagText) + '</span>' +
            '<h3>' + escapeHtml(d.name) + '</h3>' +
            '<div class="bc-dest-fare-meta">' +
              '<div>' + escapeHtml(d.km) + ' km' + (d.duration ? ' &bull; ' + escapeHtml(d.duration) : '') + '</div>' +
              '<div>Round: <strong>' + escapeHtml(roundEst) + '</strong> &bull; 1-Way: <strong>' + escapeHtml(oneWayEst) + '</strong></div>' +
            '</div>' +
            '<p style="margin-bottom:16px;">' + escapeHtml(descText) + '</p>' +
          '</div>' +
          '<div style="display:flex;gap:8px;">' +
            '<a class="bc-btn bc-btn-volt" href="' + escapeHtml(href) + '" style="flex:1;padding:10px 12px;font-size:13px;justify-content:center;">Book Taxi &rarr;</a>' +
            secondBtn +
          '</div>' +
        '</div>';
      }).join("");
    }

    document.querySelectorAll("#dest-chips .bc-chip-btn").forEach(function (b) {
      b.addEventListener("click", function () {
        cat = b.getAttribute("data-cat");
        document.querySelectorAll("#dest-chips .bc-chip-btn").forEach(function (x) { x.classList.toggle("active", x === b); });
        render();
      });
    });

    var searchInp = document.getElementById("dest-search");
    var suggBox = document.getElementById("dest-sugg-box");
    if (searchInp) {
      searchInp.addEventListener("input", function (e) {
        q = e.target.value.trim().toLowerCase();
        render();
        if (!suggBox) return;
        if (!q) { suggBox.classList.remove("open"); suggBox.innerHTML = ""; return; }
        var matches = placesList.filter(function (d) { return (d.name || "").toLowerCase().indexOf(q) !== -1; }).slice(0, 6);
        if (!matches.length) { suggBox.classList.remove("open"); suggBox.innerHTML = ""; return; }
        suggBox.innerHTML = matches.map(function (m) {
          return '<div class="bc-sugg-item" data-sugg-name="' + escapeHtml(m.name) + '"><span>' + escapeHtml(m.name) + '</span><small style="color:#64748b;">' + escapeHtml(m.km || 0) + ' km</small></div>';
        }).join("");
        suggBox.classList.add("open");
      });
    }
    if (suggBox && searchInp) {
      suggBox.addEventListener("click", function (e) {
        var item = e.target.closest("[data-sugg-name]");
        if (!item) return;
        var val = item.getAttribute("data-sugg-name");
        searchInp.value = val;
        q = val.toLowerCase();
        suggBox.classList.remove("open");
        render();
      });
    }

    function finalizeDest() {
      placesList = (window.BC_DATA.destinations || []).slice();
      render();
      if (sbLive) {
        sbLive.from("places").select("*").order("name").then(function (res) {
          if (res && !res.error && res.data && res.data.length) {
            placesList = mergePlaces(window.BC_DATA.destinations, res.data);
            render();
          }
        }).catch(function () {});
      }
    }

    if (destExtraLoaded) {
      finalizeDest();
      onFareConfigChange(function () { if (document.body.contains(grid)) render(); });
      return;
    }
    grid.innerHTML =
      '<div class="bc-skel-card"><div class="bc-skel-img"></div><div class="bc-skel-line w-60"></div><div class="bc-skel-line w-85"></div></div>' +
      '<div class="bc-skel-card"><div class="bc-skel-img"></div><div class="bc-skel-line w-60"></div><div class="bc-skel-line w-85"></div></div>' +
      '<div class="bc-skel-card"><div class="bc-skel-img"></div><div class="bc-skel-line w-60"></div><div class="bc-skel-line w-85"></div></div>';
    fetch(ROOT + "routes-list.json?v=12.3").then(function (r) { return r.json(); }).then(function (extraRoutes) {
      destExtraLoaded = true;
      if (Array.isArray(extraRoutes) && extraRoutes.length) {
        var existingNames = {};
        (window.BC_DATA.destinations || []).forEach(function (d) {
          existingNames[String(d.name || "").toLowerCase()] = true;
        });
        extraRoutes.forEach(function (r) {
          if (r && r.slug) destKnownSlugs[String(r.slug)] = true;
          var nm = String(r.name || "");
          if (!nm || existingNames[nm.toLowerCase()]) return;
          var c = String(r.cat || "").toLowerCase();
          var catKey = c.indexOf("hospital") !== -1 ? "hospital" : c.indexOf("temple") !== -1 ? "temple" : (c.indexOf("nearby") !== -1 || c.indexOf("district") !== -1) ? "town" : (c.indexOf("heritage") !== -1 || c.indexOf("wildlife") !== -1) ? (c.indexOf("wildlife") !== -1 ? "wildlife" : "heritage") : "city";
          window.BC_DATA.destinations.push({
            name: nm,
            km: Number(r.km || 15),
            category: catKey,
            type: catKey,
            desc: r.cat + " (" + r.time + ") — Dedicated route page & 10-min Bandikui pickup.",
            img: r.img || "",
            routeUrl: "routes/bandikui-to-" + r.slug + "-taxi.html"
          });
          existingNames[nm.toLowerCase()] = true;
        });
      }
      finalizeDest();
      onFareConfigChange(function () { if (document.body.contains(grid)) render(); });
    }).catch(function () {
      destExtraLoaded = true;
      finalizeDest();
      onFareConfigChange(function () { if (document.body.contains(grid)) render(); });
    });
  }

  var FC_TAXI_CLASSES = [
    { id: "other", label: "Eeco / Van" },
    { id: "hatchback", label: "Hatchback" },
    { id: "sedan", label: "Sedan" },
    { id: "suv", label: "SUV" },
    { id: "tempo", label: "Tempo" }
  ];
  var fcPlacesCache = null;
  var fcPlacesLoading = false;
  var fcPlacesWaiters = [];

  function enrichFarePlacesWithOverrides(list) {
    return (Array.isArray(list) ? list : []).map(function (item) {
      var ov = getRouteOverride(item.name);
      if (!ov) return item;
      var cat = ov.cat || item.cat;
      var dur = ov.dur || item.duration;
      var effKm = ov.km > 0 ? Number(ov.km) : item.km;
      return Object.assign({}, item, {
        km: effKm,
        cat: cat,
        catKey: fcCatKey(cat, item.name),
        duration: dur,
        hasOverride: Boolean(ov.km > 0 || ov.ow_min || ov.rt_min)
      });
    });
  }

  function fcCatKey(rawCat, name) {
    var c = String(rawCat || "").toLowerCase();
    var n = String(name || "").toLowerCase();
    if (c.indexOf("hospital") !== -1 || n.indexOf("hospital") !== -1) return "hospital";
    if (c.indexOf("temple") !== -1 || n.indexOf("balaji") !== -1 || n.indexOf("mata") !== -1 || n.indexOf("mandir") !== -1 || n.indexOf("khatu") !== -1 || n.indexOf("salasar") !== -1) return "temple";
    if (c.indexOf("wildlife") !== -1 || n.indexOf("sariska") !== -1 || n.indexOf("ranthambore") !== -1) return "wildlife";
    if (c.indexOf("heritage") !== -1 || n.indexOf("fort") !== -1 || n.indexOf("baori") !== -1 || n.indexOf("taj") !== -1) return "heritage";
    if (c.indexOf("nearby") !== -1 || c.indexOf("village") !== -1 || c.indexOf("town") !== -1 || c.indexOf("marriage") !== -1) return "town";
    return "city";
  }

  function loadAllFarePlaces(cb) {
    if (fcPlacesCache && fcPlacesCache.length) {
      if (typeof cb === "function") cb(enrichFarePlacesWithOverrides(fcPlacesCache));
      return;
    }
    if (typeof cb === "function") fcPlacesWaiters.push(cb);
    if (fcPlacesLoading) return;
    fcPlacesLoading = true;
    var ROOT = getSiteRoot();
    var baseList = (DATA.destinations || []).map(function (d) {
      return {
        name: String(d.name || ""),
        km: Number(d.km) || 0,
        duration: String(d.duration || ""),
        cat: String(d.category || d.type || "city"),
        catKey: fcCatKey(d.category || d.type, d.name),
        slug: "",
        routeUrl: String(d.routeUrl || "")
      };
    }).filter(function (x) { return x.name && x.km > 0; });

    function flush(finalList) {
      fcPlacesCache = finalList;
      fcPlacesLoading = false;
      var enriched = enrichFarePlacesWithOverrides(finalList);
      var q = fcPlacesWaiters.slice();
      fcPlacesWaiters = [];
      q.forEach(function (fn) { try { fn(enriched); } catch (e) {} });
    }

    function mergeAndFinish(extraRoutes, sbPlaces) {
      var byKey = {};
      var merged = [];
      function addItem(item, allowKmOverride) {
        var k = normText(item.name);
        if (!k || !(Number(item.km) > 0)) return;
        if (byKey[k]) {
          if (allowKmOverride && Number(item.km) > 0) byKey[k].km = Number(item.km);
          if (!byKey[k].routeUrl && item.routeUrl) byKey[k].routeUrl = item.routeUrl;
          if (!byKey[k].slug && item.slug) byKey[k].slug = item.slug;
          if (!byKey[k].duration && item.duration) byKey[k].duration = item.duration;
          if (allowKmOverride && item.rawCat) {
            byKey[k].cat = item.rawCat;
            byKey[k].catKey = fcCatKey(item.rawCat, byKey[k].name);
          }
          return;
        }
        byKey[k] = item;
        merged.push(item);
      }
      if (Array.isArray(extraRoutes)) {
        extraRoutes.forEach(function (r) {
          addItem({
            name: String(r.name || ""),
            km: Number(r.km) || 0,
            duration: String(r.time || ""),
            cat: String(r.cat || "Route"),
            catKey: fcCatKey(r.cat, r.name),
            slug: String(r.slug || ""),
            routeUrl: r.slug ? ("routes/bandikui-to-" + r.slug + "-taxi.html") : ""
          }, false);
        });
      }
      baseList.forEach(function (b) { addItem(b, false); });
      if (Array.isArray(sbPlaces)) {
        sbPlaces.forEach(function (p) {
          var pKm = Number(p.km || p.distance_km || 0);
          var staleFix = getStaleSeedFix(p.name, pKm);
          var rawCat = String(p.category || p.type || "").trim();
          addItem({
            name: String(p.name || ""),
            km: staleFix ? staleFix.km : pKm,
            duration: staleFix ? staleFix.duration : String(p.duration || ""),
            cat: rawCat || "Custom Route",
            rawCat: rawCat,
            catKey: fcCatKey(rawCat, p.name),
            slug: "",
            routeUrl: ""
          }, !staleFix);
        });
      }
      merged.sort(function (a, b) {
        if (a.km !== b.km) return a.km - b.km;
        return a.name.localeCompare(b.name);
      });
      flush(merged);
    }

    var pJson = fetch(ROOT + "routes-list.json?v=12.3").then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; });
    var pSb = (window.BC_SB && typeof window.BC_SB.from === "function")
      ? window.BC_SB.from("places").select("*").order("name").then(function (res) { return (res && !res.error && Array.isArray(res.data)) ? res.data : []; }).catch(function () { return []; })
      : Promise.resolve([]);

    Promise.all([pJson, pSb]).then(function (res) {
      mergeAndFinish(res[0], res[1]);
    }).catch(function () {
      mergeAndFinish([], []);
    });
  }

  function initFareCalculators() {
    var ROOT = getSiteRoot();
    var widgets = document.querySelectorAll("[data-bc-fc-widget]");
    var tableHost = document.getElementById("bc-fc-table-wrap");
    if (!widgets.length && !tableHost) return;

    var sharedTaxi = "other";
    var tableUpdater = null;
    var pageWidgetUpdater = null;

    function syncAllTaxiPills(nextTaxi) {
      sharedTaxi = nextTaxi;
      document.querySelectorAll("[data-fc-taxi]").forEach(function (b) {
        b.classList.toggle("active", b.getAttribute("data-fc-taxi") === nextTaxi);
      });
    }

    widgets.forEach(function (w) {
      if (w.dataset.fcBound === "1") return;
      w.dataset.fcBound = "1";

      var destIn = w.querySelector("[data-fc-dest]");
      var suggEl = w.querySelector("[data-fc-sugg]");
      var kmIn = w.querySelector("[data-fc-custom-km]");
      var customWrap = w.querySelector("[data-fc-custom-wrap]");
      var fareOut = w.querySelector("[data-fc-fare]");
      var altOut = w.querySelector("[data-fc-alt]");
      var metaOut = w.querySelector("[data-fc-meta]");
      var bookBtn = w.querySelector("[data-fc-book]");
      var waLink = w.querySelector("[data-fc-wa]");

      var places = (DATA.destinations || []).map(function (d) {
        return { name: String(d.name || ""), km: Number(d.km) || 0, duration: String(d.duration || ""), cat: String(d.category || "Route"), catKey: fcCatKey(d.category, d.name) };
      }).filter(function (x) { return x.name && x.km > 0; });

      var selTrip = "round";
      var selTaxi = sharedTaxi;
      var matchedPlace = matchPlace(places, (destIn && destIn.value) || "Mehndipur Balaji Temple") || places[0] || null;

      function getTaxiObj() {
        var found = FC_TAXI_CLASSES.find(function (c) { return c.id === selTaxi; }) || FC_TAXI_CLASSES[0];
        return { id: found.id, label: found.label, mult: getTaxiMult(found.id) };
      }

      function renderResult() {
        var taxiObj = getTaxiObj();
        var typed = (destIn && destIn.value || "").trim();
        var customKmRaw = kmIn ? Number(kmIn.value) : 0;
        var usingCustom = Boolean(customWrap && customWrap.open && isFinite(customKmRaw) && customKmRaw > 0);
        var km = 0;
        var label = typed || "Destination";
        var dur = "";

        if (usingCustom) {
          km = Math.max(15, Math.min(1200, Math.round(customKmRaw)));
          label = typed || ("Custom Route (" + km + " km)");
        } else {
          matchedPlace = typed ? matchPlace(places, typed) : null;
          if (matchedPlace) {
            km = Number(matchedPlace.km) || 0;
            label = matchedPlace.name;
            dur = matchedPlace.duration || "";
          }
        }

        if (km <= 0) {
          if (fareOut) fareOut.textContent = "Select Route";
          if (altOut) altOut.textContent = "Pick a destination above or enter approx. km (min 15 km)";
          if (metaOut) metaOut.textContent = taxiObj.label + " \u2022 " + (selTrip === "oneway" ? "1-Way Drop" : "Round Trip");
          if (bookBtn) {
            bookBtn.href = ROOT + "p/book-taxi.html?trip=" + (selTrip === "oneway" ? "oneway" : "sameday") + "&taxi=" + encodeURIComponent(selTaxi) + (typed ? "&dest=" + encodeURIComponent(typed) : "");
          }
          if (waLink) {
            waLink.href = "https://wa.me/" + WA_NUMBER + "?text=" + encodeURIComponent("Namaste Bandikui Taxi Support! Mujhe custom route (" + (typed || "destination") + ") ke liye help chahiye.");
          }
          return;
        }

        var routeKeyName = usingCustom ? "" : label;
        var owRange = calcFareRange(km, "oneway", 0, taxiObj.mult, routeKeyName);
        var rtRange = calcFareRange(km, "round", 0, taxiObj.mult, routeKeyName);
        var primaryText = formatFareRange(selTrip === "oneway" ? owRange : rtRange);
        var altText = selTrip === "oneway"
          ? ("Alternate Round Trip: " + formatFareRange(rtRange))
          : ("Alternate 1-Way Drop: " + formatFareRange(owRange));

        if (fareOut) fareOut.textContent = primaryText;
        if (altOut) altOut.textContent = altText;
        if (metaOut) metaOut.textContent = km + " km" + (dur ? " \u2022 " + dur : "") + " \u2022 " + (selTrip === "oneway" ? "1-Way Drop" : "Round Trip") + " \u2022 " + taxiObj.label;
        if (bookBtn) {
          var qs = new URLSearchParams({
            dest: label,
            km: String(km),
            trip: selTrip === "oneway" ? "oneway" : "sameday",
            taxi: selTaxi
          });
          bookBtn.href = ROOT + "p/book-taxi.html?" + qs.toString();
        }
        if (waLink) {
          waLink.href = "https://wa.me/" + WA_NUMBER + "?text=" + encodeURIComponent("Namaste Bandikui Taxi Support! Mujhe " + label + " (" + km + " km, " + taxiObj.label + ", " + (selTrip === "oneway" ? "1-Way" : "Round Trip") + ") booking mein help chahiye.");
        }
      }

      function renderSugg() {
        if (!suggEl || !destIn) return;
        var q = normText(destIn.value);
        var exact = matchPlace(places, destIn.value);
        var showAll = !q || (exact && normText(exact.name) === q);
        var matches = places.filter(function (p) {
          if (showAll) return true;
          return normText(p.name + " " + p.cat).indexOf(q) !== -1;
        }).slice(0, 12);
        if (!matches.length) {
          suggEl.innerHTML = '<div class="bc-fc-sugg-empty">Not listed — open "Enter approx. distance" below (min 15 km).</div>';
        } else {
          suggEl.innerHTML = matches.map(function (p) {
            var ow = formatFareRange(calcFareRange(p.km, "oneway", 0, getTaxiObj().mult, p.name));
            return (
              '<button type="button" class="bc-sugg-item" data-fc-pick="' + escapeHtml(p.name) + '">' +
                '<span>' + escapeHtml(p.name) + ' <small style="color:#64748b;">(' + escapeHtml(p.km) + ' km)</small></span>' +
                '<span class="bc-sugg-km">' + escapeHtml(ow) + '</span>' +
              '</button>'
            );
          }).join("");
          suggEl.querySelectorAll("[data-fc-pick]").forEach(function (btn) {
            btn.addEventListener("click", function () {
              destIn.value = btn.getAttribute("data-fc-pick") || "";
              if (customWrap) customWrap.open = false;
              if (kmIn) kmIn.value = "";
              suggEl.classList.remove("show");
              renderResult();
            });
          });
        }
      }

      if (destIn) {
        destIn.addEventListener("focus", function () { renderSugg(); if (suggEl) suggEl.classList.add("show"); });
        destIn.addEventListener("click", function () { renderSugg(); if (suggEl) suggEl.classList.add("show"); });
        destIn.addEventListener("input", function () { renderSugg(); if (suggEl) suggEl.classList.add("show"); renderResult(); });
        document.addEventListener("click", function (ev) {
          if (!w.contains(ev.target) && suggEl) suggEl.classList.remove("show");
        });
      }

      w.querySelectorAll("[data-fc-chip]").forEach(function (chip) {
        chip.addEventListener("click", function () {
          if (destIn) destIn.value = chip.getAttribute("data-fc-chip") || "";
          if (customWrap) customWrap.open = false;
          if (kmIn) kmIn.value = "";
          if (suggEl) suggEl.classList.remove("show");
          renderResult();
        });
      });

      w.querySelectorAll("[data-fc-trip]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          selTrip = btn.getAttribute("data-fc-trip") || "round";
          w.querySelectorAll("[data-fc-trip]").forEach(function (b) { b.classList.toggle("active", b === btn); });
          renderResult();
        });
      });

      w.querySelectorAll("[data-fc-taxi]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          selTaxi = btn.getAttribute("data-fc-taxi") || "other";
          w.querySelectorAll("[data-fc-taxi]").forEach(function (b) { b.classList.toggle("active", b === btn); });
          if (w.getAttribute("data-bc-fc-widget") === "page") {
            syncAllTaxiPills(selTaxi);
            if (typeof tableUpdater === "function") tableUpdater(selTaxi);
          }
          renderResult();
        });
      });

      if (kmIn) {
        kmIn.addEventListener("input", renderResult);
        kmIn.addEventListener("blur", function () {
          var v = Number(kmIn.value);
          if (kmIn.value && (!isFinite(v) || v < 15)) {
            kmIn.value = "15";
            showToast("Minimum approx. distance is 15 km.", "error");
            renderResult();
          }
        });
      }
      if (customWrap) customWrap.addEventListener("toggle", renderResult);

      if (w.getAttribute("data-bc-fc-widget") === "page") {
        pageWidgetUpdater = function (nextTaxi) {
          selTaxi = nextTaxi;
          w.querySelectorAll("[data-fc-taxi]").forEach(function (b) { b.classList.toggle("active", b.getAttribute("data-fc-taxi") === nextTaxi); });
          renderResult();
        };
      }

      loadAllFarePlaces(function (fullList) {
        places = fullList;
        renderResult();
      });
      onFareConfigChange(function () {
        if (!document.body.contains(w)) return;
        if (fcPlacesCache && fcPlacesCache.length) places = enrichFarePlacesWithOverrides(fcPlacesCache);
        renderResult();
      });
      renderResult();
    });

    if (tableHost && tableHost.dataset.fcTableBound !== "1") {
      tableHost.dataset.fcTableBound = "1";
      var tbody = document.getElementById("bc-fc-table-body");
      var countEl = document.getElementById("bc-fc-table-count");
      var searchEl = document.getElementById("fc-table-search");
      var catChips = tableHost.querySelectorAll("[data-fc-cat]");
      var tableTaxiBtns = tableHost.querySelectorAll("[data-fc-taxi]");
      var tCat = "all";
      var tQuery = "";
      var tTaxi = sharedTaxi;
      var tPlaces = [];

      function getTTaxiObj() {
        var found = FC_TAXI_CLASSES.find(function (c) { return c.id === tTaxi; }) || FC_TAXI_CLASSES[0];
        return { id: found.id, label: found.label, mult: getTaxiMult(found.id) };
      }

      function renderTable() {
        if (!tbody) return;
        var taxiObj = getTTaxiObj();
        var filtered = tPlaces.filter(function (p) {
          if (tCat !== "all" && p.catKey !== tCat) return false;
          if (tQuery && normText(p.name + " " + p.cat).indexOf(tQuery) === -1) return false;
          return true;
        });
        if (countEl) countEl.textContent = filtered.length + " route" + (filtered.length === 1 ? "" : "s") + " \u2022 " + taxiObj.label;
        if (!filtered.length) {
          tbody.innerHTML = '<div class="bc-fc-empty">No matching route found. Use the custom approx. distance calculator above.</div>';
          return;
        }
        tbody.innerHTML = filtered.map(function (p) {
          var ow = formatFareRange(calcFareRange(p.km, "oneway", 0, taxiObj.mult, p.name));
          var rt = formatFareRange(calcFareRange(p.km, "round", 0, taxiObj.mult, p.name));
          var rLink = p.routeUrl ? (ROOT + p.routeUrl.replace(/^\.\//, "")) : "";
          var bookHref = ROOT + "p/book-taxi.html?dest=" + encodeURIComponent(p.name) + "&km=" + encodeURIComponent(p.km) + "&trip=sameday&taxi=" + encodeURIComponent(tTaxi);
          return (
            '<div class="bc-fc-row">' +
              '<div class="bc-fc-row-main">' +
                (rLink
                  ? '<a class="bc-fc-row-name" href="' + escapeHtml(rLink) + '">' + escapeHtml(p.name) + '</a>'
                  : '<span class="bc-fc-row-name">' + escapeHtml(p.name) + '</span>') +
                '<div class="bc-fc-row-meta">' + escapeHtml(p.km) + ' km' + (p.duration ? ' &bull; ' + escapeHtml(p.duration) : '') + ' &bull; ' + escapeHtml(p.cat) + '</div>' +
              '</div>' +
              '<div class="bc-fc-row-fares">' +
                '<div class="bc-fc-fare-cell"><small>1-Way</small><strong>' + escapeHtml(ow) + '</strong></div>' +
                '<div class="bc-fc-fare-cell is-rt"><small>Round Trip</small><strong>' + escapeHtml(rt) + '</strong></div>' +
              '</div>' +
              '<a class="bc-fc-row-book" href="' + escapeHtml(bookHref) + '">Book &rarr;</a>' +
            '</div>'
          );
        }).join("");
      }

      tableUpdater = function (nextTaxi) {
        tTaxi = nextTaxi;
        tableTaxiBtns.forEach(function (b) { b.classList.toggle("active", b.getAttribute("data-fc-taxi") === nextTaxi); });
        renderTable();
      };

      catChips.forEach(function (chip) {
        chip.addEventListener("click", function () {
          tCat = chip.getAttribute("data-fc-cat") || "all";
          catChips.forEach(function (x) { x.classList.toggle("active", x === chip); });
          renderTable();
        });
      });

      tableTaxiBtns.forEach(function (btn) {
        btn.addEventListener("click", function () {
          tTaxi = btn.getAttribute("data-fc-taxi") || "other";
          syncAllTaxiPills(tTaxi);
          renderTable();
          if (typeof pageWidgetUpdater === "function") pageWidgetUpdater(tTaxi);
        });
      });

      if (searchEl) {
        searchEl.addEventListener("input", function () {
          tQuery = normText(searchEl.value);
          renderTable();
        });
      }

      loadAllFarePlaces(function (fullList) {
        tPlaces = fullList;
        renderTable();
      });
      onFareConfigChange(function () {
        if (!document.body.contains(tableHost)) return;
        if (fcPlacesCache && fcPlacesCache.length) tPlaces = enrichFarePlacesWithOverrides(fcPlacesCache);
        renderTable();
      });
    }
  }

  function initSupportPage() {
    var desk = document.getElementById("bc-support-desk");
    if (!desk) return;
    if (desk.dataset.bcBound === "1") {
      if (window.BC_SYNC_SUPPORT_TAB) window.BC_SYNC_SUPPORT_TAB(window.location.search, window.location.hash);
      return;
    }
    desk.dataset.bcBound = "1";

    var sLang = "en";
    var sBookType = "Instant (10 Min)";

    function applySupportLang(selected) {
      sLang = selected;
      var hi = sLang === "hi";
      document.getElementById("bc-st-fare").textContent = hi ? "\u0915\u093f\u0930\u093e\u092f\u093e" : "Fare";
      document.getElementById("bc-st-chat").textContent = hi ? "\u091a\u0948\u091f" : "Chat";
      document.getElementById("bc-st-book").textContent = hi ? "\u092c\u0941\u0915\u093f\u0902\u0917" : "Book";
      var stEmail = document.getElementById("bc-st-email");
      if (stEmail) stEmail.textContent = hi ? "\u0908\u092e\u0947\u0932" : "Email";
      var sbFare = document.getElementById("bc-sb-fare");
      if (sbFare) sbFare.textContent = hi ? "WhatsApp \u092a\u0930 \u0915\u093f\u0930\u093e\u092f\u093e \u092a\u0942\u091b\u0947\u0902" : "Get Fare on WhatsApp";
      document.getElementById("bc-sb-chat").textContent = hi ? "WhatsApp \u092a\u0930 \u092d\u0947\u091c\u0947\u0902" : "Send on WhatsApp";
      document.getElementById("bc-sb-book").textContent = hi ? "WhatsApp \u092a\u0930 \u092c\u0941\u0915\u093f\u0902\u0917 \u092d\u0947\u091c\u0947\u0902" : "Send Request on WhatsApp";
      var sbEmail = document.getElementById("bc-sb-email");
      if (sbEmail) sbEmail.textContent = hi ? "Gmail \u0921\u094d\u0930\u093e\u092b\u094d\u091f \u0916\u094b\u0932\u0947\u0902 \u0914\u0930 \u092d\u0947\u091c\u0947\u0902" : "Open Email Draft & Send";
      desk.querySelectorAll("[data-s-lang]").forEach(function (b) {
        b.classList.toggle("active", b.getAttribute("data-s-lang") === sLang);
      });
    }

    desk.querySelectorAll("[data-s-lang]").forEach(function (b) {
      b.addEventListener("click", function () {
        applySupportLang(b.getAttribute("data-s-lang"));
      });
    });

    var sTabs = desk.querySelectorAll("[data-s-pane]");
    function switchSupportPane(pane) {
      desk.setAttribute("data-active-pane", pane);
      sTabs.forEach(function (x) { x.classList.toggle("active", x.getAttribute("data-s-pane") === pane); });
      document.getElementById("bc-sp-fare").style.display = pane === "fare" ? "block" : "none";
      document.getElementById("bc-sp-chat").style.display = pane === "chat" ? "block" : "none";
      document.getElementById("bc-sp-book").style.display = pane === "book" ? "block" : "none";
      var emPane = document.getElementById("bc-sp-email");
      if (emPane) emPane.style.display = pane === "email" ? "block" : "none";
    }
    sTabs.forEach(function (t) {
      t.addEventListener("click", function () {
        switchSupportPane(t.getAttribute("data-s-pane"));
      });
    });
    window.BC_SYNC_SUPPORT_TAB = function (searchStr, hashStr) {
      try {
        var qs = new URLSearchParams(searchStr || window.location.search || "");
        var tab = qs.get("tab");
        if (tab === "email" || tab === "fare" || tab === "chat" || tab === "book") {
          switchSupportPane(tab);
          if (hashStr === "#bc-support-desk" || tab === "email") {
            setTimeout(function () {
              if (document.body.contains(desk)) desk.scrollIntoView({ behavior: "smooth", block: "start" });
            }, 60);
          }
        }
      } catch (e) {}
    };
    window.BC_SYNC_SUPPORT_TAB(window.location.search, window.location.hash);
    var emailTile = document.getElementById("bc-tile-email");
    if (emailTile) {
      emailTile.addEventListener("click", function (e) {
        e.preventDefault();
        switchSupportPane("email");
        desk.scrollIntoView({ behavior: "smooth", block: "start" });
        var emN = document.getElementById("bc-em-name");
        if (emN) setTimeout(function () { emN.focus(); }, 350);
      });
    }
    desk.querySelectorAll("#bc-em-chips [data-em-subj]").forEach(function (chip) {
      chip.addEventListener("click", function () {
        var sj = document.getElementById("bc-em-subj");
        if (sj) { sj.value = chip.getAttribute("data-em-subj") || ""; }
        var msg = document.getElementById("bc-em-msg");
        if (msg) msg.focus();
      });
    });
    var emSendBtn = document.getElementById("bc-em-send");
    if (emSendBtn) {
      emSendBtn.addEventListener("click", function () {
        var nm = ((document.getElementById("bc-em-name") || {}).value || "").trim();
        var ref = ((document.getElementById("bc-em-ref") || {}).value || "").trim();
        var sj = ((document.getElementById("bc-em-subj") || {}).value || "").trim();
        var bodyTxt = ((document.getElementById("bc-em-msg") || {}).value || "").trim();
        if (!nm || !sj || !bodyTxt) {
          showToast(sLang === "hi" ? "\u0915\u0943\u092a\u092f\u093e \u0928\u093e\u092e, \u0935\u093f\u0937\u092f \u0914\u0930 \u0938\u0902\u0926\u0947\u0936 \u0932\u093f\u0916\u0947\u0902\u0964" : "Please enter your name, subject and message.", "error");
          return;
        }
        var supportTo = ["nkspandit063", "gmail.com"].join("@");
        var fullBody =
          "Namaste Bandikui Taxi Support,\n\n" +
          bodyTxt + "\n\n" +
          "---\n" +
          "Name: " + nm + "\n" +
          (ref ? "Mobile / Booking ID: " + ref + "\n" : "") +
          "Sent from: Bandikui Taxi Support Page";
        var mailUrl = "mailto:" + supportTo + "?subject=" + encodeURIComponent("[Bandikui Taxi] " + sj) + "&body=" + encodeURIComponent(fullBody);
        showToast(sLang === "hi" ? "Mail \u0910\u092a \u0916\u0941\u0932 \u0930\u0939\u093e \u0939\u0948 \u2014 Send \u0926\u092c\u093e\u0915\u0930 \u092d\u0947\u091c \u0926\u0947\u0902!" : "Opening your Mail / Gmail app with draft ready — tap Send!", "success");
        window.location.href = mailUrl;
      });
    }

    var swFrom = document.getElementById("bc-sw-from");
    var swTo = document.getElementById("bc-sw-to");
    var swPick = document.getElementById("bc-sw-pick");
    var swDrop = document.getElementById("bc-sw-drop");
    if (swPick && !swPick.value) swPick.value = DEFAULT_PICKUP;
    if (swFrom && swPick) swFrom.addEventListener("input", function () { swPick.value = swFrom.value; });
    if (swTo && swDrop) swTo.addEventListener("input", function () { swDrop.value = swTo.value; });

    desk.querySelectorAll("[data-s-route]").forEach(function (chip) {
      chip.addEventListener("click", function () {
        var parts = chip.getAttribute("data-s-route").split("|");
        if (parts.length === 2) {
          swFrom.value = parts[0];
          swTo.value = parts[1];
          swPick.value = parts[0];
          swDrop.value = parts[1];
        }
      });
    });

    desk.querySelectorAll("#bc-sw-chat-chips [data-sq-en]").forEach(function (chip) {
      chip.addEventListener("click", function () {
        var q = chip.getAttribute(sLang === "hi" ? "data-sq-hi" : "data-sq-en");
        var box = document.getElementById("bc-sw-chat-msg");
        box.value = q;
        box.focus();
      });
    });

    desk.querySelectorAll("[data-sw-btype]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        sBookType = btn.getAttribute("data-sw-btype");
        desk.querySelectorAll("[data-sw-btype]").forEach(function (b) { b.classList.toggle("active", b === btn); });
        document.getElementById("bc-sw-sched-row").style.display = sBookType === "Scheduled" ? "grid" : "none";
      });
    });

    var swFareGo = document.getElementById("bc-sw-fare-go");
    if (swFareGo) {
      swFareGo.addEventListener("click", function () {
        var from = ((swFrom && swFrom.value) || "Bandikui").trim();
        var to = (swTo && swTo.value || "").trim();
        if (!to) { showToast(sLang === "hi" ? "\u0915\u0943\u092a\u092f\u093e \u0917\u0902\u0924\u0935\u094d\u092f \u0938\u094d\u0925\u093e\u0928 \u0932\u093f\u0916\u0947\u0902\u0964" : "Please enter a destination.", "error"); return; }
        var msg = sLang === "hi"
          ? "\u0928\u092e\u0938\u094d\u0924\u0947 Bandikui Taxi! " + from + " \u0938\u0947 " + to + " \u0915\u093e \u0915\u093f\u0930\u093e\u092f\u093e \u0915\u093f\u0924\u0928\u093e \u0939\u094b\u0917\u093e?"
          : "Namaste Bandikui Taxi! What is the taxi fare from " + from + " to " + to + "?";
        window.open("https://wa.me/" + WA_NUMBER + "?text=" + encodeURIComponent(msg), "_blank", "noopener,noreferrer");
      });
    }

    document.getElementById("bc-sw-chat-go").addEventListener("click", function () {
      var typed = document.getElementById("bc-sw-chat-msg").value.trim();
      var msg = typed
        ? ("Namaste Bandikui Taxi! " + typed)
        : (sLang === "hi" ? "\u0928\u092e\u0938\u094d\u0924\u0947 Bandikui Taxi! \u092e\u0941\u091d\u0947 \u0915\u0948\u092c \u0915\u093f\u0930\u093e\u092f\u0947 \u0914\u0930 \u0938\u092e\u092f \u0915\u0940 \u091c\u093e\u0928\u0915\u093e\u0930\u0940 \u091a\u093e\u0939\u093f\u090f\u0964" : "Namaste Bandikui Taxi! I'd like details about fare, AC and pickup timing.");
      window.open("https://wa.me/" + WA_NUMBER + "?text=" + encodeURIComponent(msg), "_blank", "noopener,noreferrer");
    });

    document.getElementById("bc-sw-book-go").addEventListener("click", function () {
      var name = document.getElementById("bc-sw-name").value.trim();
      var pick = swPick.value.trim();
      var drop = swDrop.value.trim();
      var taxi = document.getElementById("bc-sw-taxi").value;
      var dVal = document.getElementById("bc-sw-date").value;
      var tVal = document.getElementById("bc-sw-time").value;
      if (!name || !pick || !drop) { showToast(sLang === "hi" ? "\u0915\u0943\u092a\u092f\u093e \u0938\u092d\u0940 \u091c\u093e\u0928\u0915\u093e\u0930\u0940 \u092d\u0930\u0947\u0902\u0964" : "Please enter name, pickup and drop.", "error"); return; }
      var msg = "Namaste Bandikui Taxi! Quick Taxi Booking:\nName: " + name + "\nType: " + sBookType + (sBookType === "Scheduled" ? ("\nDate/Time: " + (dVal || "-") + " " + (tVal || "-")) : "") + "\nPickup: " + pick + "\nDrop: " + drop + "\nTaxi: " + taxi;
      window.open("https://wa.me/" + WA_NUMBER + "?text=" + encodeURIComponent(msg), "_blank", "noopener,noreferrer");
    });
  }

  function initMobileBottomNav() {
    if (isBookingAppPage() || !document.body) return;
    document.body.classList.add("bc-has-bottom-nav");
    var nav = document.querySelector(".bc-mobile-bottom-nav");
    if (!nav) {
      var ROOT = getSiteRoot();
      var p = (location.pathname || "").toLowerCase();
      var isDest = p.indexOf("destinations") !== -1 || p.indexOf("fare-calculator") !== -1 || p.indexOf("/routes/") !== -1 || p.indexOf("/posts/") !== -1;
      var isTrack = p.indexOf("track") !== -1;
      var isSupport = p.indexOf("support") !== -1 || p.indexOf("contact") !== -1;
      var isHome = !isDest && !isTrack && !isSupport && (p.endsWith("/") || p.endsWith("/index.html") || p.indexOf("/p/") === -1);

      nav = document.createElement("nav");
      nav.className = "bc-mobile-bottom-nav";
      nav.setAttribute("aria-label", "Mobile bottom navigation");
      nav.innerHTML =
        '<a class="bc-bottom-item' + (isHome ? " active" : "") + '" href="' + ROOT + 'index.html"><i data-lucide="home"></i><span>Home</span></a>' +
        '<a class="bc-bottom-item" href="' + ROOT + 'p/book-taxi.html"><i data-lucide="car"></i><span>Book</span></a>' +
        '<a class="bc-bottom-item' + (isTrack ? " active" : "") + '" href="' + ROOT + 'p/track.html"><i data-lucide="map-pin"></i><span>Track</span></a>' +
        '<a class="bc-bottom-item' + (isDest ? " active" : "") + '" href="' + ROOT + 'p/destinations.html"><i data-lucide="compass"></i><span>Routes</span></a>' +
        '<a class="bc-bottom-item bc-bottom-support' + (isSupport ? " active" : "") + '" href="' + ROOT + 'p/support.html"><i data-lucide="life-buoy"></i><span>Support</span></a>';
      document.body.appendChild(nav);
      if (typeof lucide !== "undefined") lucide.createIcons();
    }
  }

  function initPaymentPolicyPage() {
    var wrap = document.getElementById("bc-pp-page");
    if (!wrap || wrap.dataset.ppBound === "1") return;
    wrap.dataset.ppBound = "1";
    var tabs = wrap.querySelectorAll("[data-pp-lang]");
    var panes = wrap.querySelectorAll("[data-pp-pane]");
    var modeBtns = wrap.querySelectorAll("[data-pp-mode]");
    var fareBtns = wrap.querySelectorAll("[data-pp-fare]");
    var fareInp = document.getElementById("ppx-fare-inp");
    var journeyEl = document.getElementById("ppx-journey");
    var optNote = document.getElementById("ppx-opt-note");
    if (!tabs.length || !panes.length) return;

    var curLang = "hi";
    var curMode = "round";
    var curFare = 1400;

    function fmtRs(n) {
      return "\u20B9" + Math.round(n).toLocaleString("en-IN");
    }

    function renderJourney() {
      var hi = curLang === "hi";
      var hTitle = document.getElementById("ppx-hero-title");
      var hSub = document.getElementById("ppx-hero-sub");
      var sKick = document.getElementById("ppx-sim-kicker");
      var sTitle = document.getElementById("ppx-sim-title");
      var mRound = document.getElementById("ppx-mode-round");
      var mOw = document.getElementById("ppx-mode-ow");
      var fLbl = document.getElementById("ppx-fare-lbl");
      if (hTitle) hTitle.textContent = hi ? "भुगतान नियम (Payment Policy)" : "Payment & Trip Policy";
      if (hSub) hSub.textContent = hi
        ? "बैठते ही कोई पैसा नहीं — नीचे Live Guide से 10 सेकंड में साफ समझें कि किराया कब देना है।"
        : "No awkward payment at pickup — tap below to see exactly when to pay step-by-step.";
      if (sKick) sKick.textContent = hi ? "Live Guide • खुद देखें" : "Interactive Guide";
      if (sTitle) sTitle.textContent = hi ? "पैसा कब देना है?" : "When Do You Pay?";
      if (mRound) mRound.textContent = hi ? "राउंड ट्रिप" : "Round Trip";
      if (mOw) mOw.textContent = hi ? "वन-वे ड्रॉप" : "One-Way Drop";
      if (fLbl) fLbl.textContent = hi ? "कुल किराया चुनें:" : "Pick total fare:";
      if (fareInp) fareInp.placeholder = hi ? "अन्य राशि लिखें" : "Custom fare";

      if (!journeyEl) return;
      var total = Math.max(200, Math.min(50000, Math.round(Number(curFare) || 1400)));
      var steps = [];
      if (curMode === "oneway") {
        steps = hi
          ? [
              { dot: "1", cls: "is-zero", title: "अभी — वेबसाइट पर बुकिंग", sub: "ऑनलाइन एक रुपया भी नहीं देना है", amt: fmtRs(0), tag: "FREE" },
              { dot: "2", cls: "is-zero", title: "पिकअप पर (गाड़ी में बैठते समय)", sub: "बैठते ही कोई पैसा नहीं — आराम से सफर शुरू करें", amt: fmtRs(0), tag: "FREE" },
              { dot: "\u2713", cls: "is-pay-last", title: "जगह पहुँचकर (गाड़ी से उतरने से पहले)", sub: "सीधे ड्राइवर को नकद या UPI — पूरा किराया खत्म!", amt: fmtRs(total), tag: "100%" }
            ]
          : [
              { dot: "1", cls: "is-zero", title: "Now — Online Booking", sub: "Pay nothing on the website", amt: fmtRs(0), tag: "FREE" },
              { dot: "2", cls: "is-zero", title: "At Pickup (boarding the taxi)", sub: "Nothing asked when you sit — start your ride comfortably", amt: fmtRs(0), tag: "FREE" },
              { dot: "\u2713", cls: "is-pay-last", title: "At Drop Point (before stepping out)", sub: "Pay full fare by Cash or UPI — trip & payment done!", amt: fmtRs(total), tag: "100%" }
            ];
        if (optNote) {
          optNote.innerHTML = hi
            ? "<strong>कुल दिया:</strong> " + fmtRs(total) + " (एक ही बार में पहुँचने पर) &bull; नकद या UPI (पैसे खाते में आने पर मान्य)।"
            : "<strong>Total paid:</strong> " + fmtRs(total) + " once at drop &bull; Cash or UPI (valid only once received in account).";
        }
      } else {
        steps = hi
          ? [
              { dot: "1", cls: "is-zero", title: "अभी — वेबसाइट पर बुकिंग", sub: "अभी कुछ नहीं देना, बुकिंग Pending सेव होगी", amt: fmtRs(0), tag: "FREE" },
              { dot: "2", cls: "is-zero", title: "पिकअप पर (गाड़ी में बैठकर चलते समय)", sub: "बैठते ही कुछ नहीं देना — आराम से सफर शुरू करें", amt: fmtRs(0), tag: "FREE" },
              { dot: "3", cls: "is-pay-last", title: "जगह पहुँचकर (घूमने / दर्शन उतरने से पहले)", sub: "पूरा " + fmtRs(total) + " यहीं एक साथ दें — वापस आने पर झंझट नहीं!", amt: fmtRs(total), tag: "100%" },
              { dot: "\u2713", cls: "is-free", title: "वापस आने पर (घर / स्टेशन)", sub: "ड्राइवर आराम से इंतज़ार कर वापस छोड़ देंगे — अब कुछ नहीं देना!", amt: fmtRs(0), tag: "DONE" }
            ]
          : [
              { dot: "1", cls: "is-zero", title: "Now — Online Booking", sub: "Pay nothing now; booking saves as Pending", amt: fmtRs(0), tag: "FREE" },
              { dot: "2", cls: "is-zero", title: "At Pickup (boarding the taxi)", sub: "Nothing asked when starting — enjoy your ride", amt: fmtRs(0), tag: "FREE" },
              { dot: "3", cls: "is-pay-last", title: "At Destination (before stepping out)", sub: "Pay full " + fmtRs(total) + " before darshan or sightseeing — all settled!", amt: fmtRs(total), tag: "100%" },
              { dot: "\u2713", cls: "is-free", title: "Back at Pickup (Return)", sub: "Driver waits & drops you back — nothing more to pay!", amt: fmtRs(0), tag: "DONE" }
            ];
        if (optNote) {
          optNote.innerHTML = hi
            ? "<strong>सीधा नियम:</strong> शुरू में <strong>&#8377;0</strong> &bull; घूमने उतरने से पहले एक ही बार <strong>" + fmtRs(total) + " (100%)</strong> दें &bull; वापसी पर <strong>&#8377;0</strong>! (टोल/पार्किंग/वेटिंग पहले तय कर लें।)"
            : "<strong>Simple rule:</strong> <strong>&#8377;0</strong> at pickup &bull; pay <strong>" + fmtRs(total) + " (100%)</strong> once before stepping out &bull; <strong>&#8377;0</strong> on return! (Fix toll, parking &amp; waiting upfront.)";
        }
      }

      journeyEl.innerHTML = steps.map(function (s, idx) {
        var last = idx === steps.length - 1;
        return (
          '<div class="bc-ppx-step ' + s.cls + (last ? ' is-last' : '') + '">' +
            '<div class="bc-ppx-rail"><span class="bc-ppx-dot">' + s.dot + '</span>' + (last ? '' : '<span class="bc-ppx-line"></span>') + '</div>' +
            '<div class="bc-ppx-sbody"><strong>' + s.title + '</strong><span>' + s.sub + '</span></div>' +
            '<div class="bc-ppx-sbadge"><b>' + s.amt + '</b><small>' + s.tag + '</small></div>' +
          '</div>'
        );
      }).join("");
    }

    function setLang(lang) {
      curLang = lang === "en" ? "en" : "hi";
      tabs.forEach(function (t) {
        var on = t.getAttribute("data-pp-lang") === curLang;
        t.classList.toggle("active", on);
        t.setAttribute("aria-selected", String(on));
      });
      panes.forEach(function (p) {
        p.classList.toggle("active", p.getAttribute("data-pp-pane") === curLang);
      });
      try { localStorage.setItem("bt_pp_lang", curLang); } catch (e) {}
      renderJourney();
    }

    tabs.forEach(function (btn) {
      btn.addEventListener("click", function () { setLang(btn.getAttribute("data-pp-lang")); });
    });
    modeBtns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        curMode = btn.getAttribute("data-pp-mode") === "oneway" ? "oneway" : "round";
        modeBtns.forEach(function (b) { b.classList.toggle("active", b === btn); });
        renderJourney();
      });
    });
    fareBtns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        curFare = Number(btn.getAttribute("data-pp-fare")) || 1400;
        if (fareInp) fareInp.value = String(curFare);
        fareBtns.forEach(function (b) { b.classList.toggle("active", b === btn); });
        renderJourney();
      });
    });
    if (fareInp) {
      fareInp.addEventListener("input", function () {
        var raw = String(fareInp.value || "").trim();
        var v = Number(raw);
        if (raw !== "" && isFinite(v) && v >= 200) {
          curFare = Math.min(50000, v);
          fareBtns.forEach(function (b) { b.classList.toggle("active", Number(b.getAttribute("data-pp-fare")) === curFare); });
          renderJourney();
        } else if (raw !== "") {
          fareBtns.forEach(function (b) { b.classList.remove("active"); });
        }
      });
    }

    var initial = "hi";
    try {
      var qLang = new URLSearchParams(window.location.search).get("lang");
      if (qLang === "hi" || qLang === "en") initial = qLang;
      else {
        var saved = localStorage.getItem("bt_pp_lang");
        if (saved === "hi" || saved === "en") initial = saved;
      }
      var qMode = new URLSearchParams(window.location.search).get("mode");
      if (qMode === "oneway" || qMode === "round") {
        curMode = qMode;
        modeBtns.forEach(function (b) { b.classList.toggle("active", b.getAttribute("data-pp-mode") === curMode); });
      }
    } catch (e) {}
    setLang(initial);
  }

  function initPjaxNavigation() {
    if (isBookingAppPage()) return;
    var ROOT = getSiteRoot();
    var viewCache = {};
    var htmlCache = {};
    var inflightHtml = {};
    var scrollCache = {};

    function cacheKey(urlStr) {
      try {
        var u = new URL(urlStr, window.location.href);
        var p = u.pathname;
        if (p.endsWith("/index.html")) p = p.slice(0, -10);
        return u.origin + p;
      } catch (e) {
        return urlStr;
      }
    }

    function resolveRelativeUrls(rootEl, baseUrl) {
      if (!rootEl) return;
      rootEl.querySelectorAll("img[src], source[src]").forEach(function (el) {
        var val = el.getAttribute("src");
        if (val && !/^(data:|https?:|blob:)/i.test(val)) {
          try { el.setAttribute("src", normalizeSiteUrl(new URL(val, baseUrl)).href); } catch (e) {}
        }
      });
      rootEl.querySelectorAll("a[href]").forEach(function (el) {
        var val = el.getAttribute("href");
        if (val && val.charAt(0) !== "#" && !/^(mailto:|tel:|javascript:|https?:)/i.test(val)) {
          try { el.setAttribute("href", normalizeSiteUrl(new URL(val, baseUrl)).href); } catch (e) {}
        }
      });
      rootEl.querySelectorAll("form[data-book-url]").forEach(function (el) {
        var val = el.getAttribute("data-book-url");
        if (val && !/^https?:/i.test(val)) {
          try { el.setAttribute("data-book-url", normalizeSiteUrl(new URL(val, baseUrl)).href); } catch (e) {}
        }
      });
    }

    function syncActiveNav(url) {
      var p = (url.pathname || "").toLowerCase();
      var isDest = p.indexOf("destinations") !== -1 || p.indexOf("fare-calculator") !== -1 || p.indexOf("/routes/") !== -1 || p.indexOf("/posts/") !== -1;
      var isTrack = p.indexOf("track") !== -1;
      var isSupport = p.indexOf("support") !== -1 || p.indexOf("contact") !== -1;
      var isHome = !isDest && !isTrack && !isSupport && (p.endsWith("/") || p.endsWith("/index.html") || p.indexOf("/p/") === -1);

      document.querySelectorAll(".bc-mobile-bottom-nav .bc-bottom-item").forEach(function (a) {
        var h = (a.getAttribute("href") || "").toLowerCase();
        var active = (isHome && h.indexOf("index.html") !== -1) ||
          (isTrack && h.indexOf("track") !== -1) ||
          (isDest && h.indexOf("destinations") !== -1) ||
          (isSupport && h.indexOf("support") !== -1);
        a.classList.toggle("active", active);
      });

      document.querySelectorAll(".bc-nav-links .bc-nav-link, #bc-mobile-drawer a").forEach(function (a) {
        var h = (a.getAttribute("href") || "").toLowerCase();
        if (a.classList.contains("bc-mobile-cta")) return;
        var active = (isHome && h.indexOf("index.html") !== -1) ||
          (isTrack && h.indexOf("track") !== -1) ||
          (isDest && h.indexOf("destinations") !== -1) ||
          (isSupport && h.indexOf("support") !== -1) ||
          (!isHome && p.length > 1 && h.indexOf(p.split("/").pop()) !== -1);
        a.classList.toggle("active", active);
      });

      var drawerEl = document.getElementById("bc-mobile-drawer");
      if (drawerEl) drawerEl.classList.remove("open");
      var bdEl = document.getElementById("bc-drawer-backdrop");
      if (bdEl) bdEl.classList.remove("open");
      var menuBtnEl = document.querySelector(".bc-menu-btn");
      if (menuBtnEl) {
        menuBtnEl.classList.remove("is-open");
        menuBtnEl.setAttribute("aria-expanded", "false");
      }
    }

    function initDestHubTabs() {
      var tabRoutes = document.getElementById("dest-tab-routes");
      var tabGuides = document.getElementById("dest-tab-guides");
      var paneRoutes = document.getElementById("dest-pane-routes");
      var paneGuides = document.getElementById("dest-pane-guides");
      if (!tabRoutes || !tabGuides || !paneRoutes || !paneGuides) return;
      function setHubTab(mode, updateHash) {
        var isGuides = mode === "guides";
        tabRoutes.classList.toggle("active", !isGuides);
        tabRoutes.setAttribute("aria-selected", isGuides ? "false" : "true");
        tabGuides.classList.toggle("active", isGuides);
        tabGuides.setAttribute("aria-selected", isGuides ? "true" : "false");
        paneRoutes.style.display = isGuides ? "none" : "block";
        paneGuides.style.display = isGuides ? "block" : "none";
        if (updateHash) {
          try {
            var nextUrl = window.location.pathname + window.location.search + (isGuides ? "#guides" : "");
            history.replaceState({ bcPjax: true }, "", nextUrl);
          } catch (e) {}
        }
      }
      window.BC_SYNC_DEST_TAB = function (hash) {
        var h = String(hash !== undefined ? hash : window.location.hash || "").toLowerCase();
        setHubTab(h === "#guides" ? "guides" : "routes", false);
      };
      if (tabRoutes.dataset.bcHubBound !== "1") {
        tabRoutes.dataset.bcHubBound = "1";
        tabRoutes.addEventListener("click", function () { setHubTab("routes", true); });
      }
      if (tabGuides.dataset.bcHubBound !== "1") {
        tabGuides.dataset.bcHubBound = "1";
        tabGuides.addEventListener("click", function () { setHubTab("guides", true); });
      }
      window.BC_SYNC_DEST_TAB(window.location.hash);
    }

    function initBlogPage() {
      initDestHubTabs();
      var grid = document.getElementById("blog-grid");
      if (!grid || !window.BC_DATA || grid.dataset.bcBound === "1") return;
      grid.dataset.bcBound = "1";
      var ROOT_BLOG = getSiteRoot().replace(/\/(p|posts|routes)\/?$/i, "/");
      var guides = (window.BC_DATA.guides || []).slice();
      var sbBlog = window.BC_SB;
      var cat = "All", q = "";

      function guideHref(g) {
        if (g.externalLink) {
          var rawExt = String(g.externalLink).trim();
          return /^https?:\/\//i.test(rawExt) ? rawExt : "#";
        }
        var cleanSlug = String(g.slug || "").replace(/^(\.\.\/)*posts\//i, "").replace(/^\/+/, "");
        return ROOT_BLOG + "posts/" + encodeURIComponent(cleanSlug);
      }

      function renderBlog() {
        var list = guides.filter(function (g) {
          if (cat !== "All" && g.category !== cat) return false;
          if (q && !(g.title + " " + g.excerpt + " " + g.category).toLowerCase().includes(q)) return false;
          return true;
        });
        if (!list.length) {
          grid.innerHTML = '<div class="bc-card" style="grid-column:1/-1;text-align:center;">No guides match your search.</div>';
          return;
        }
        grid.innerHTML = list.map(function (g) {
          var href = guideHref(g);
          return '<article class="bc-card" style="display:flex;flex-direction:column;justify-content:space-between;">' +
            '<div>' +
              '<span class="bc-tag">' + escapeHtml(g.category) + ' &bull; ' + escapeHtml(g.readTime || "Guide") + '</span>' +
              '<h3 style="margin-bottom:8px;"><a href="' + escapeHtml(href) + '">' + escapeHtml(g.title) + '</a></h3>' +
              '<p style="margin-bottom:16px;">' + escapeHtml(g.excerpt) + '</p>' +
            '</div>' +
            '<a class="bc-btn bc-btn-ink" href="' + escapeHtml(href) + '" style="width:100%;padding:10px;">Read Guide &rarr;</a>' +
          '</article>';
        }).join("");
        if (window.BC_PREFETCH_URLS) {
          window.BC_PREFETCH_URLS(list.slice(0, 8).map(function (g) {
            return g.externalLink ? null : guideHref(g);
          }).filter(Boolean));
        }
      }

      document.querySelectorAll("#blog-chips .bc-chip-btn").forEach(function (b) {
        b.addEventListener("click", function () {
          cat = b.getAttribute("data-cat");
          document.querySelectorAll("#blog-chips .bc-chip-btn").forEach(function (x) { x.classList.toggle("active", x === b); });
          renderBlog();
        });
      });
      var bSearch = document.getElementById("blog-search");
      if (bSearch) {
        bSearch.addEventListener("input", function (e) {
          q = e.target.value.trim().toLowerCase();
          renderBlog();
        });
      }
      renderBlog();
      if (sbBlog) {
        sbBlog.from("manual_posts").select("*").order("created_at", { ascending: false }).then(function (res) {
          if (res && !res.error && res.data && res.data.length) {
            res.data.forEach(function (p) {
              guides.unshift({
                slug: "",
                externalLink: p.link || "#",
                title: p.title,
                category: Array.isArray(p.category) ? p.category[0] : (p.category || "Travel Tips"),
                readTime: p.post_date || "New",
                excerpt: p.snippet || ""
              });
            });
            renderBlog();
          }
        }).catch(function () {});
      }
    }

    function initJoinDriverPage() {
      var form = document.getElementById("bc-join-driver-form");
      var tabApply = document.getElementById("jd-tab-apply");
      var tabStatus = document.getElementById("jd-tab-status");
      var paneApply = document.getElementById("jd-pane-apply");
      var paneStatus = document.getElementById("jd-pane-status");
      if (!form || form.dataset.bcBound === "1") return;
      form.dataset.bcBound = "1";

      var elName = document.getElementById("jd-name");
      var elPhone = document.getElementById("jd-phone");
      var elType = document.getElementById("jd-type");
      var elModel = document.getElementById("jd-model");
      var elPlate = document.getElementById("jd-plate");
      var elYear = document.getElementById("jd-year");
      var elSeats = document.getElementById("jd-seats");
      var elDlNo = document.getElementById("jd-dl-no");
      var elArea = document.getElementById("jd-area");
      var elAc = document.getElementById("jd-ac");
      var elDocs = document.getElementById("jd-docs");
      var elStatus = document.getElementById("jd-status");
      var elSubmit = document.getElementById("jd-submit");
      var elSuccess = document.getElementById("jd-success");
      var elSuccessMsg = document.getElementById("jd-success-msg");
      var elLiveCard = document.getElementById("jd-live-card");
      var elLookupPhone = document.getElementById("jd-lookup-phone");
      var elLookupBtn = document.getElementById("jd-lookup-btn");
      var elLookupRes = document.getElementById("jd-lookup-result");
      var elOwnerChatBtn = document.getElementById("jd-owner-chat-btn");
      var elPhoneAlert = document.getElementById("jd-phone-alert");
      var elStep2Err = document.getElementById("jd-step2-err");
      var elStep1Next = document.getElementById("jd-step1-next");
      var elStep2Back = document.getElementById("jd-step2-back");
      var elStep2Next = document.getElementById("jd-step2-next");
      var elStep3Back = document.getElementById("jd-step3-back");
      var wizPanes = document.querySelectorAll("[data-jd-step-pane]");
      var wizSteps = document.querySelectorAll("[data-jd-jump]");
      var wizLines = document.querySelectorAll("[data-jd-line]");
      var currentStep = 1;
      var maxReachedStep = 1;
      var checkedPhoneCache = {};

      function setJoinStep(stepNum, scrollToTop) {
        currentStep = stepNum;
        if (stepNum > maxReachedStep) maxReachedStep = stepNum;
        wizPanes.forEach(function (p) {
          p.style.display = Number(p.getAttribute("data-jd-step-pane")) === stepNum ? "block" : "none";
        });
        wizSteps.forEach(function (s) {
          var n = Number(s.getAttribute("data-jd-jump"));
          s.classList.toggle("active", n === stepNum);
          s.classList.toggle("done", n < stepNum);
        });
        wizLines.forEach(function (ln) {
          var n = Number(ln.getAttribute("data-jd-line"));
          ln.classList.toggle("done", n < stepNum);
        });
        if (elStep2Err) elStep2Err.style.display = "none";
        if (elStatus) elStatus.style.display = "none";
        if (scrollToTop) {
          var card = document.querySelector("#jd-pane-apply .jd-app-card");
          if (card && card.scrollIntoView) card.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }

      function validateStep2() {
        var name = (elName ? elName.value : "").trim();
        var phone = (elPhone ? elPhone.value : "").replace(/\D/g, "").slice(-10);
        var model = (elModel ? elModel.value : "").trim();
        var plate = (elPlate ? elPlate.value : "").trim().toUpperCase();
        var dlNo = (elDlNo ? elDlNo.value : "").trim().toUpperCase();
        function failStep2(msg, focusEl) {
          if (elStep2Err) {
            elStep2Err.textContent = msg;
            elStep2Err.style.display = "block";
          }
          if (focusEl && focusEl.scrollIntoView) {
            focusEl.scrollIntoView({ behavior: "smooth", block: "center" });
          }
          if (focusEl && focusEl.focus) focusEl.focus();
          return false;
        }
        if (!compressedDocs.selfie) return failStep2("Please take your selfie photo first.", document.querySelector(".jd-selfie-bar"));
        if (!/^[6-9]\d{9}$/.test(phone)) return failStep2("Enter a valid 10-digit mobile number.", elPhone);
        if (!name || name.length < 2) return failStep2("Enter your full name.", elName);
        if (!model) return failStep2("Enter your vehicle model (e.g. Eeco, Dzire, Ertiga).", elModel);
        if (!plate || plate.length < 4) return failStep2("Enter a valid vehicle RC number.", elPlate);
        if (!dlNo || dlNo.length < 6) return failStep2("Enter a valid Driving License (DL) number.", elDlNo);
        var cached = checkedPhoneCache[phone];
        if (cached && cached.st && cached.st !== "rejected" && cached.hasDocs) {
          if (elPhoneAlert && elPhoneAlert.scrollIntoView) elPhoneAlert.scrollIntoView({ behavior: "smooth", block: "center" });
          return failStep2("This number is already registered (" + cached.st + "). Check Status above.", elPhone);
        }
        return true;
      }

      if (elStep1Next) elStep1Next.addEventListener("click", function () { setJoinStep(2, true); });
      if (elStep2Back) elStep2Back.addEventListener("click", function () { setJoinStep(1, true); });
      if (elStep2Next) elStep2Next.addEventListener("click", function () { if (validateStep2()) setJoinStep(3, true); });
      if (elStep3Back) elStep3Back.addEventListener("click", function () { setJoinStep(2, true); });
      wizSteps.forEach(function (btn) {
        btn.addEventListener("click", function () {
          var target = Number(btn.getAttribute("data-jd-jump"));
          if (target <= currentStep || target <= maxReachedStep) {
            if (target === 3 && currentStep === 2 && !validateStep2()) return;
            setJoinStep(target, false);
          } else if (target === 2) {
            setJoinStep(2, false);
          } else if (target === 3 && validateStep2()) {
            setJoinStep(3, false);
          }
        });
      });

      function switchJdTab(mode) {
        var isSt = mode === "status";
        if (tabApply) tabApply.classList.toggle("active", !isSt);
        if (tabStatus) tabStatus.classList.toggle("active", isSt);
        if (paneApply) paneApply.style.display = isSt ? "none" : "block";
        if (paneStatus) paneStatus.style.display = isSt ? "block" : "none";
      }
      if (tabApply) tabApply.addEventListener("click", function () { switchJdTab("apply"); });
      if (tabStatus) tabStatus.addEventListener("click", function () { switchJdTab("status"); });

      var DEFAULT_SEATS = { other: 7, hatchback: 4, sedan: 4, suv: 7, tempo: 12 };
      var RATE_MAP = {
        other: [10, 12],
        hatchback: [11, 12],
        sedan: [12, 14],
        suv: [15, 17],
        tempo: [21, 24]
      };
      var seatsEdited = false;
      if (elSeats) elSeats.addEventListener("input", function () { seatsEdited = true; });
      if (elType) {
        elType.addEventListener("change", function () {
          if (!seatsEdited && elSeats) elSeats.value = String(DEFAULT_SEATS[elType.value] || 4);
        });
      }

      var taxiPicker = document.getElementById("jd-taxi-picker");
      if (taxiPicker) {
        var taxiTiles = taxiPicker.querySelectorAll("[data-jd-taxi]");
        taxiTiles.forEach(function (tile) {
          tile.addEventListener("click", function () {
            var val = tile.getAttribute("data-jd-taxi") || "other";
            taxiTiles.forEach(function (t) { t.classList.toggle("active", t === tile); });
            if (elType) {
              elType.value = val;
              elType.dispatchEvent(new Event("change"));
            }
          });
        });
      }

      var compressedDocs = { selfie: null, dl: null, rc: null, aadhaar: null, aadhaar_back: null, car: null };
      var selfieAvatarData = "";

      function makeMiniAvatar(file) {
        return new Promise(function (resolve) {
          var url = URL.createObjectURL(file);
          var img = new Image();
          img.onload = function () {
            try {
              var s = 140;
              var canvas = document.createElement("canvas");
              canvas.width = s;
              canvas.height = s;
              var ctx = canvas.getContext("2d");
              var w = img.naturalWidth || img.width;
              var h = img.naturalHeight || img.height;
              var minSide = Math.min(w, h);
              var sx = Math.max(0, (w - minSide) / 2);
              var sy = Math.max(0, (h - minSide) / 2);
              ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, s, s);
              URL.revokeObjectURL(url);
              resolve(canvas.toDataURL("image/jpeg", 0.65));
            } catch (e) { URL.revokeObjectURL(url); resolve(""); }
          };
          img.onerror = function () { URL.revokeObjectURL(url); resolve(""); };
          img.src = url;
        });
      }

      function compressDocImage(file, maxDim, quality) {
        return new Promise(function (resolve, reject) {
          if (!file || !file.type || file.type.indexOf("image/") !== 0) {
            return reject(new Error("Please select a valid image file (JPG/PNG)."));
          }
          var objUrl = URL.createObjectURL(file);
          var img = new Image();
          img.onload = function () {
            try {
              var w = img.naturalWidth || img.width;
              var h = img.naturalHeight || img.height;
              var scale = Math.min(1, maxDim / Math.max(w, h));
              var cw = Math.max(1, Math.round(w * scale));
              var ch = Math.max(1, Math.round(h * scale));
              var canvas = document.createElement("canvas");
              canvas.width = cw;
              canvas.height = ch;
              var ctx = canvas.getContext("2d");
              ctx.fillStyle = "#ffffff";
              ctx.fillRect(0, 0, cw, ch);
              ctx.drawImage(img, 0, 0, cw, ch);
              canvas.toBlob(function (blob) {
                URL.revokeObjectURL(objUrl);
                if (!blob) return reject(new Error("Image compression failed."));
                resolve(blob);
              }, "image/jpeg", quality);
            } catch (err) {
              URL.revokeObjectURL(objUrl);
              reject(err);
            }
          };
          img.onerror = function () {
            URL.revokeObjectURL(objUrl);
            reject(new Error("Could not read image."));
          };
          img.src = objUrl;
        });
      }

      async function uploadDriverDoc(path, blob) {
        var client = window.BC_SB;
        if (client && client.storage) {
          var up = await client.storage.from("driver-docs").upload(path, blob, {
            contentType: "image/jpeg",
            upsert: false
          });
          if (up && !up.error) return path;
          if (up && up.error) throw new Error(up.error.message || "Storage upload failed");
        }
        throw new Error("Supabase Storage client not loaded.");
      }

      function updateKycCounter() {
        var keys = ["dl", "rc", "aadhaar", "aadhaar_back", "car"];
        var ready = keys.filter(function (k) { return Boolean(compressedDocs[k]); }).length;
        var elProg = document.getElementById("jd-kyc-progress");
        if (elProg) {
          elProg.textContent = ready === 5 ? "\u2713 5 / 5 Ready" : (ready + " / 5 Ready");
        }
      }

      document.querySelectorAll(".jd-file-inp").forEach(function (inp) {
        inp.addEventListener("change", async function () {
          var key = inp.getAttribute("data-doc-key");
          var file = inp.files && inp.files[0];
          if (!key || !file) return;
          var badge = document.getElementById("jd-badge-" + key);
          var prev = document.getElementById("jd-prev-" + key);
          var card = inp.closest(".jd-selfie-bar") || inp.closest(".jd-sub-slot") || inp.closest(".jd-doc-card");
          var parentCard = inp.closest(".jd-doc-card");
          if (badge) badge.textContent = "Optimizing...";
          try {
            var blob = await compressDocImage(file, 1200, 0.75);
            compressedDocs[key] = blob;
            if (key === "selfie") selfieAvatarData = await makeMiniAvatar(file);
            if (badge) badge.textContent = "\u2713 Ready";
            if (card) card.classList.add("is-ready");
            if (key === "aadhaar" || key === "aadhaar_back") {
              var aCount = (compressedDocs.aadhaar ? 1 : 0) + (compressedDocs.aadhaar_back ? 1 : 0);
              var bothReady = aCount === 2;
              var combBadge = document.getElementById("jd-aadhaar-combined-badge");
              if (combBadge) combBadge.textContent = bothReady ? "\u2713 Both Ready" : (aCount + " / 2 Ready");
              if (parentCard) parentCard.classList.toggle("is-ready", bothReady);
            }
            if (prev) {
              var pUrl = URL.createObjectURL(blob);
              prev.innerHTML = '<img src="' + pUrl + '" alt="' + escapeHtml(key) + ' preview" />';
            }
            updateKycCounter();
          } catch (err) {
            compressedDocs[key] = null;
            if (badge) badge.textContent = "Retry";
            if (card) card.classList.remove("is-ready");
            if (key === "aadhaar" || key === "aadhaar_back") {
              if (parentCard) parentCard.classList.remove("is-ready");
              var aCount2 = (compressedDocs.aadhaar ? 1 : 0) + (compressedDocs.aadhaar_back ? 1 : 0);
              var combBadge2 = document.getElementById("jd-aadhaar-combined-badge");
              if (combBadge2) combBadge2.textContent = aCount2 + " / 2 Ready";
            }
            updateKycCounter();
            showJdStatus(err.message || "Please select a valid image (JPG/PNG).", true);
          }
        });
      });

      function renderPhoneInlineAlert(row, phone10) {
        if (!elPhoneAlert) return;
        if (!row) {
          elPhoneAlert.style.display = "none";
          return;
        }
        var m = parseDriverMeta(row);
        checkedPhoneCache[phone10] = { st: m.st, hasDocs: Boolean(m.docs) };
        if (m.st === "approved") {
          elPhoneAlert.style.display = "block";
          elPhoneAlert.style.background = "#ecfdf5";
          elPhoneAlert.style.border = "1px solid #86efac";
          elPhoneAlert.style.color = "#166534";
          elPhoneAlert.innerHTML =
            '&#10003; Your profile is already <strong>Approved</strong>. ' +
            '<a href="' + ROOT + 'driver/?install=1&phone=' + encodeURIComponent(phone10) + '" style="color:#0f172a;text-decoration:underline;margin-left:4px;font-weight:800;">Install BT Driver App &rarr;</a>';
        } else if (m.st === "rejected") {
          elPhoneAlert.style.display = "block";
          elPhoneAlert.style.background = "#fef2f2";
          elPhoneAlert.style.border = "1px solid #fecaca";
          elPhoneAlert.style.color = "#991b1b";
          elPhoneAlert.innerHTML =
            'Previous application needs updates' + (m.note ? (': <strong>' + escapeHtml(m.note) + '</strong>') : '.') +
            ' Upload fresh photos and resubmit.';
        } else if (m.docs) {
          elPhoneAlert.style.display = "block";
          elPhoneAlert.style.background = "#fffbeb";
          elPhoneAlert.style.border = "1px solid #fde047";
          elPhoneAlert.style.color = "#92400e";
          elPhoneAlert.innerHTML =
            'An application is already <strong>Pending Review</strong> for this number. ' +
            '<button type="button" data-jd-go-status="' + escapeHtml(phone10) + '" style="background:none;border:0;padding:0;color:#1d4ed8;font-weight:800;text-decoration:underline;cursor:pointer;font-size:12.5px;">Check Live Status &rarr;</button>';
        } else {
          elPhoneAlert.style.display = "none";
        }
      }

      var lastEarlyLookup = "";
      async function checkPhoneEarly(raw) {
        var phone10 = String(raw || "").replace(/\D/g, "").slice(-10);
        if (!/^[6-9]\d{9}$/.test(phone10)) {
          if (elPhoneAlert) elPhoneAlert.style.display = "none";
          return;
        }
        if (phone10 === lastEarlyLookup || !window.BC_SB) return;
        lastEarlyLookup = phone10;
        try {
          var res = await window.BC_SB.rpc("driver_check_application", { p_phone: phone10 });
          var row = (res && res.data && res.data.found) ? res.data : null;
          renderPhoneInlineAlert(row, phone10);
        } catch (e) {}
      }
      if (elPhone) {
        elPhone.addEventListener("input", function () { checkPhoneEarly(elPhone.value); });
        elPhone.addEventListener("blur", function () { checkPhoneEarly(elPhone.value); });
      }
      document.addEventListener("click", function (e) {
        var goBtn = e.target && e.target.closest ? e.target.closest("[data-jd-go-status]") : null;
        if (!goBtn) return;
        var ph = goBtn.getAttribute("data-jd-go-status");
        if (elLookupPhone) elLookupPhone.value = ph;
        switchJdTab("status");
        lookupDriverStatus(ph, elLookupRes);
      });

      function parseDriverMeta(v) {
        if (v && v.st) {
          return {
            st: v.st,
            area: v.area || "",
            note: v.note || "",
            dl_no: v.dl_no || "",
            docs: v.has_docs ? { selfie: true, dl: true, rc: true, aadhaar: true, aadhaar_back: true, car: true } : null
          };
        }
        var raw = String((v && v.langs) || "");
        if (raw.indexOf("REQ:") === 0 || raw.indexOf("APPROVED:") === 0) {
          try {
            var obj = JSON.parse(raw.slice(raw.indexOf(":") + 1));
            return {
              st: obj.st || (raw.indexOf("APPROVED:") === 0 ? "approved" : "pending"),
              area: obj.area || "",
              note: obj.note || "",
              dl_no: obj.dl_no || "",
              docs: obj.docs || null
            };
          } catch (e) {}
        }
        if (raw.indexOf("PENDING") === 0) {
          return { st: "pending", area: raw.replace(/^PENDING\|?/, ""), note: "", dl_no: "", docs: null };
        }
        return { st: "approved", area: "", note: "", dl_no: "", docs: null };
      }

      function updateOwnerHelpLink(phone, name) {
        if (!elOwnerChatBtn) return;
        var txt = "Hello Bandikui Taxi Dispatch Team, " +
          (name ? ("my name is " + name + (phone ? " (+91 " + phone + ")" : "") + ". ") : "") +
          "I need help with my driver application.";
        elOwnerChatBtn.href = "https://wa.me/" + WA_NUMBER + "?text=" + encodeURIComponent(txt);
      }

      function renderDriverStatusHtml(row, phone10) {
        if (!row) {
          return '<div class="bc-card" style="padding:18px;border:1px dashed #cbd5e1;text-align:center;">' +
            '<strong style="display:block;font-size:15px;color:#0f172a;margin-bottom:4px;">No Application Found</strong>' +
            '<p style="font-size:13px;color:#64748b;margin:0;">No driver application is registered with +91 ' + escapeHtml(phone10) + '. Submit a new application or contact WhatsApp Support.</p>' +
          '</div>';
        }
        var meta = parseDriverMeta(row);
        var st = meta.st;
        var badgeCfg = {
          pending: { label: "Pending Review", bg: "#fef9c3", fg: "#92400e", bd: "#fde047", msg: "Your application is queued for review by our dispatch team." },
          reviewing: { label: "Under Verification", bg: "#eff6ff", fg: "#1d4ed8", bd: "#bfdbfe", msg: "Our team is verifying your RC and Driving License details." },
          approved: { label: "Approved & Active ✓", bg: "#dcfce7", fg: "#15803d", bd: "#86efac", msg: "Congratulations! Your driver profile is now live on Bandikui Taxi." },
          rejected: { label: "Action Needed", bg: "#fef2f2", fg: "#b91c1c", bd: "#fecaca", msg: "Your application needs attention. Please contact WhatsApp Support below." }
        }[st] || { label: "Pending Review", bg: "#fef9c3", fg: "#92400e", bd: "#fde047", msg: "Your application is under review." };

        var docCount = meta.docs ? Object.keys(meta.docs).filter(function (k) { return Boolean(meta.docs[k]); }).length : 0;
        var docTotal = meta.docs ? (meta.docs.selfie ? 6 : (Object.prototype.hasOwnProperty.call(meta.docs, "aadhaar_back") ? 5 : Math.max(4, docCount))) : 6;
        var step2Cls = st === "approved" ? "done" : (st === "rejected" ? "" : "cur");
        var step3Cls = st === "approved" ? "done" : (st === "rejected" ? "cur" : "");
        var step3Txt = st === "rejected" ? "3. Action Needed" : "3. Approved &#10003;";

        return (
          '<div class="bc-card" style="padding:18px;border:1.5px solid ' + badgeCfg.bd + ';border-radius:16px;background:#ffffff;">' +
            '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:6px;">' +
              '<div>' +
                '<div style="font-size:12px;font-weight:700;color:#64748b;">Request #DRV-' + escapeHtml(row.id) + '</div>' +
                '<div style="font-size:16.5px;font-weight:800;color:#0f172a;">' + escapeHtml(row.driver) + ' &bull; +91 ' + escapeHtml(phone10) + '</div>' +
              '</div>' +
              '<span style="font-size:12px;font-weight:800;padding:5px 12px;border-radius:9999px;background:' + badgeCfg.bg + ';color:' + badgeCfg.fg + ';border:1px solid ' + badgeCfg.bd + ';">' + badgeCfg.label + '</span>' +
            '</div>' +
            '<div class="jd-timeline">' +
              '<div class="jd-tl-step done">1. Submitted</div>' +
              '<div class="jd-tl-step ' + step2Cls + '">2. KYC Review</div>' +
              '<div class="jd-tl-step ' + step3Cls + '">' + step3Txt + '</div>' +
            '</div>' +
            '<div style="font-size:13px;color:#334155;line-height:1.55;margin-bottom:10px;">' +
              '<div><b>Vehicle:</b> ' + escapeHtml(row.model || "-") + ' (' + escapeHtml(row.seats || 4) + ' Seats, ' + (row.has_ac !== false ? "AC" : "Non-AC") + ')</div>' +
              (meta.dl_no ? '<div><b>DL No:</b> ' + escapeHtml(meta.dl_no) + '</div>' : '') +
              (meta.docs ? '<div><b>KYC Docs:</b> ' + docCount + '/' + docTotal + ' Uploaded Privately &#10003;</div>' : '') +
              (meta.area ? '<div><b>Stand / Exp:</b> ' + escapeHtml(meta.area) + '</div>' : '') +
              '<div style="margin-top:6px;color:#0f172a;">' + badgeCfg.msg + '</div>' +
            '</div>' +
            (meta.note
              ? '<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:10px 12px;font-size:13px;color:#0f172a;margin-bottom:12px;"><strong>Owner Team Message:</strong> ' + escapeHtml(meta.note) + '</div>'
              : '') +
            (st === "approved"
              ? '<div style="background:#f0fdf4;border:1.5px solid #86efac;color:#0f172a;border-radius:14px;padding:14px;margin-bottom:12px;">' +
                  '<div style="font-size:14px;font-weight:800;color:#15803d;margin-bottom:4px;">BT Driver App Ready &#10003;</div>' +
                  '<div style="font-size:12.5px;color:#166534;line-height:1.5;margin-bottom:10px;">Pehle <strong>BT Driver App</strong> install karein, phir <strong>app ke andar</strong> login karein (browser par nahi):</div>' +
                  '<a href="' + ROOT + 'driver/?install=1&phone=' + encodeURIComponent(phone10) + '" class="bc-btn bc-btn-wa" style="width:100%;justify-content:center;padding:12px 16px;border-radius:9999px;font-size:14px;font-weight:800;">Install BT Driver App &rarr;</a>' +
                '</div>'
              : '') +
            '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
              '<button type="button" class="bc-btn bc-btn-outline" data-jd-refresh="' + escapeHtml(phone10) + '" style="padding:9px 14px;font-size:12.5px;border-radius:9999px;">Refresh Live Status</button>' +
            '</div>' +
          '</div>'
        );
      }

      async function lookupDriverStatus(phoneRaw, targetEl) {
        var phone10 = String(phoneRaw || "").replace(/\D/g, "").slice(-10);
        var out = targetEl || elLookupRes;
        if (!out) return;
        if (!/^[6-9]\d{9}$/.test(phone10)) {
          out.innerHTML = '<div style="padding:12px;border-radius:12px;background:#fef2f2;color:#b91c1c;font-size:13px;font-weight:700;">Please enter a valid 10-digit mobile number.</div>';
          return;
        }
        try { localStorage.setItem("bc_last_driver_phone", phone10); } catch (e) {}
        out.innerHTML = '<div style="padding:14px;font-size:13px;color:#64748b;font-weight:700;">Checking live status...</div>';
        if (!window.BC_SB) {
          out.innerHTML = '<div style="padding:12px;border-radius:12px;background:#fef2f2;color:#b91c1c;font-size:13px;font-weight:700;">Unable to connect right now. Please try WhatsApp Support.</div>';
          return;
        }
        try {
          var res = await window.BC_SB.rpc("driver_check_application", { p_phone: phone10 });
          if (res.error) throw new Error(res.error.message || "Lookup error");
          var match = (res.data && res.data.found) ? res.data : null;
          updateOwnerHelpLink(phone10, match && match.driver);
          out.innerHTML = renderDriverStatusHtml(match, phone10);
        } catch (err) {
          out.innerHTML = '<div style="padding:12px;border-radius:12px;background:#fef2f2;color:#b91c1c;font-size:13px;font-weight:700;">Could not load status (' + escapeHtml(err.message || "error") + ').</div>';
        }
      }

      if (elLookupBtn && elLookupPhone) {
        elLookupBtn.addEventListener("click", function () {
          lookupDriverStatus(elLookupPhone.value, elLookupRes);
        });
        elLookupPhone.addEventListener("keydown", function (e) {
          if (e.key === "Enter") { e.preventDefault(); lookupDriverStatus(elLookupPhone.value, elLookupRes); }
        });
      }

      document.addEventListener("click", function (e) {
        var btn = e.target && e.target.closest ? e.target.closest("[data-jd-refresh]") : null;
        if (!btn) return;
        var ph = btn.getAttribute("data-jd-refresh");
        var container = btn.closest("#jd-live-card") || btn.closest("#jd-lookup-result") || elLookupRes;
        lookupDriverStatus(ph, container);
      });

      try {
        var savedDrvPh = localStorage.getItem("bc_last_driver_phone");
        if (savedDrvPh && elLookupPhone && !elLookupPhone.value) {
          elLookupPhone.value = savedDrvPh;
          lookupDriverStatus(savedDrvPh, elLookupRes);
        }
      } catch (e) {}

      function showJdStatus(msg, isErr) {
        if (!elStatus) return;
        elStatus.textContent = msg;
        elStatus.style.display = "block";
        elStatus.style.background = isErr ? "#fef2f2" : "#f0fdf4";
        elStatus.style.color = isErr ? "#b91c1c" : "#15803d";
        elStatus.style.border = "1px solid " + (isErr ? "#fecaca" : "#bbf7d0");
      }

      form.addEventListener("submit", async function (e) {
        e.preventDefault();
        var name = (elName ? elName.value : "").trim();
        var phone = (elPhone ? elPhone.value : "").replace(/\D/g, "").slice(-10);
        var type = elType ? elType.value : "other";
        var model = (elModel ? elModel.value : "").trim();
        var plate = (elPlate ? elPlate.value : "").trim().toUpperCase();
        var year = Number((elYear ? elYear.value : 2023) || 2023);
        var seats = Number((elSeats ? elSeats.value : 4) || 4);
        var dlNo = (elDlNo ? elDlNo.value : "").trim().toUpperCase();
        var area = (elArea ? elArea.value : "").trim();
        var hasAc = elAc ? elAc.checked : true;

        if (!name || name.length < 2 || !/^[6-9]\d{9}$/.test(phone) || !model || !plate || plate.length < 4 || !dlNo || dlNo.length < 6 || !compressedDocs.selfie) {
          setJoinStep(2, true);
          validateStep2();
          return;
        }
        if (!compressedDocs.dl || !compressedDocs.rc || !compressedDocs.aadhaar || !compressedDocs.aadhaar_back || !compressedDocs.car) {
          showJdStatus("Please upload all 5 documents: DL, RC, Aadhaar (Front & Back), and Vehicle Photo.", true);
          return;
        }
        if (elDocs && !elDocs.checked) { showJdStatus("Please tick the confirmation checkbox before submitting.", true); return; }

        if (elSubmit) { elSubmit.disabled = true; elSubmit.textContent = "Checking application..."; }
        if (elStatus) elStatus.style.display = "none";

        var rates = RATE_MAP[type] || [12, 14];
        var fullModel = model + (model.indexOf(plate) === -1 ? " (" + plate + ")" : "");

        try { localStorage.setItem("bc_last_driver_phone", phone); } catch (err) {}
        if (elLookupPhone) elLookupPhone.value = phone;
        updateOwnerHelpLink(phone, name);

        if (!window.BC_SB) {
          showJdStatus("Connection unavailable. Please contact WhatsApp Support below.", true);
          if (elSubmit) { elSubmit.disabled = false; elSubmit.textContent = "Submit Application \u2192"; }
          return;
        }

        try {
          var checkRes = await window.BC_SB.rpc("driver_check_application", { p_phone: phone });
          var existing = (checkRes.data && checkRes.data.found) ? checkRes.data : null;
          var exMeta = existing ? parseDriverMeta(existing) : null;
          var needsDocsUpgrade = Boolean(existing && exMeta && (!exMeta.docs || exMeta.st === "rejected") && exMeta.st !== "approved");
          var savedRow = existing || null;
          var alreadyExists = Boolean(existing && !needsDocsUpgrade);

          if (!existing || needsDocsUpgrade) {
            var ts = Date.now();
            var docOrder = [
              ["selfie", "Driver Selfie (1/6)"],
              ["dl", "Driving License (2/6)"],
              ["rc", "Vehicle RC (3/6)"],
              ["aadhaar", "Aadhaar Front (4/6)"],
              ["aadhaar_back", "Aadhaar Back (5/6)"],
              ["car", "Vehicle Photo (6/6)"]
            ];
            var uploadedPaths = {};
            for (var i = 0; i < docOrder.length; i++) {
              var k = docOrder[i][0];
              if (elSubmit) elSubmit.textContent = "Uploading " + docOrder[i][1] + "...";
              var path = "requests/" + phone + "/" + k + "_" + ts + ".jpg";
              uploadedPaths[k] = await uploadDriverDoc(path, compressedDocs[k]);
            }

            if (elSubmit) elSubmit.textContent = "Submitting application...";
            var reqLangs = "REQ:" + JSON.stringify({ st: "pending", area: area || "Bandikui", note: "", dl_no: dlNo, avatar: selfieAvatarData || undefined, docs: uploadedPaths });
            var insRes = await window.BC_SB.rpc("driver_submit_application", {
              p_driver: name,
              p_phone: phone,
              p_model: fullModel,
              p_year: year,
              p_type: type,
              p_seats: seats,
              p_base_km: rates[0],
              p_ac_km: rates[1],
              p_langs: reqLangs,
              p_has_ac: hasAc
            });
            if (insRes.error || !insRes.data || !insRes.data.ok) {
              var errMsg = (insRes.error && insRes.error.message) || "Insert rejected";
              if (exMeta && exMeta.st === "rejected") {
                showJdStatus("Updated documents uploaded. Please message WhatsApp Support to activate re-verification.", true);
                if (elSubmit) { elSubmit.disabled = false; elSubmit.textContent = "Submit Application \u2192"; }
                return;
              }
              throw new Error(errMsg);
            }
            savedRow = {
              id: insRes.data.id,
              driver: name,
              model: fullModel,
              year: year,
              seats: seats,
              has_ac: hasAc,
              badge: false,
              st: "pending",
              area: area || "Bandikui",
              dl_no: dlNo,
              has_docs: true
            };
          }

          form.style.display = "none";
          var wb = document.getElementById("jd-wiz-bar");
          if (wb) wb.style.display = "none";
          if (elSuccess) elSuccess.style.display = "block";
          if (elSuccessMsg) {
            elSuccessMsg.textContent = alreadyExists
              ? "An application is already registered with this mobile number. Live status is shown below:"
              : "Your application, selfie, and 5 KYC documents have been received for verification. Track live status below:";
          }
          if (elLiveCard) elLiveCard.innerHTML = renderDriverStatusHtml(savedRow, phone);
          if (elLookupRes) elLookupRes.innerHTML = renderDriverStatusHtml(savedRow, phone);
          showToast(alreadyExists ? "Existing application status loaded" : "Application submitted successfully");
        } catch (err) {
          showJdStatus("Upload error: " + (err.message || "Storage/Database error") + ". Please contact WhatsApp Support.", true);
          if (elSubmit) { elSubmit.disabled = false; elSubmit.textContent = "Submit Application \u2192"; }
        }
      });
    }

    window.BC_INIT_BLOG_DRV = function () {
      initBlogPage();
      initJoinDriverPage();
    };

    function initRouteBackPill() {
      if ((window.location.pathname || "").toLowerCase().indexOf("/routes/") === -1) return;
      var hero = document.querySelector("#bc-app-scroll > .bc-page-hero, body > .bc-page-hero");
      if (!hero || hero.querySelector(".bc-route-back-pill")) return;
      var pill = document.createElement("a");
      pill.className = "bc-route-back-pill";
      pill.href = ROOT + "p/destinations.html";
      pill.innerHTML = "&larr; Back to Routes";
      hero.insertBefore(pill, hero.firstChild);
    }

    function initRoutePageEnhancements() {
      if ((window.location.pathname || "").toLowerCase().indexOf("/routes/") === -1) return;
      var mainEl = document.querySelector("main");
      if (!mainEl) return;
      var bookLink = mainEl.querySelector('a[href*="p/book-taxi.html"]');
      if (!bookLink || bookLink.dataset.bcRouteEnhanced === "1") return;
      bookLink.dataset.bcRouteEnhanced = "1";

      var fareBox = mainEl.querySelector(".bc-route-fare-box");
      if (!fareBox) {
        mainEl.querySelectorAll("div").forEach(function (d) {
          if (!fareBox && d.textContent && d.textContent.indexOf("Estimated One-Way:") !== -1 && d.style && d.style.borderRadius) {
            fareBox = d;
          }
        });
      }
      if (!fareBox) return;
      var fareLine = fareBox.querySelector(".bc-route-fare-line") || fareBox.querySelector("div");
      if (!fareLine) return;

      var parsedUrl;
      try {
        parsedUrl = new URL(bookLink.getAttribute("href"), window.location.href);
      } catch (e) { return; }
      var destName = parsedUrl.searchParams.get("dest") || "Destination";
      var km = parseInt(parsedUrl.searchParams.get("km") || "0", 10) || 0;
      if (km <= 0) return;

      var TAXI_OPTS = [
        { id: "other", label: "Eeco / Van" },
        { id: "hatchback", label: "Hatchback" },
        { id: "sedan", label: "Sedan" },
        { id: "suv", label: "SUV" },
        { id: "tempo", label: "Tempo" }
      ];
      var selTaxi = "other";
      var selTrip = "round";

      function taxiPriceRange(taxiId, trip) {
        return calcFareRange(km, trip === "oneway" ? "oneway" : "round", 0, getTaxiMult(taxiId), destName);
      }

      var ctrlWrap = document.createElement("div");
      ctrlWrap.className = "bc-route-ctrl-wrap";
      ctrlWrap.innerHTML =
        '<div class="bc-route-trip-row">' +
          '<button type="button" class="bc-route-chip active" data-rt-trip="round">Round Trip</button>' +
          '<button type="button" class="bc-route-chip" data-rt-trip="oneway">1-Way Drop</button>' +
        '</div>' +
        '<div class="bc-route-taxi-row">' +
          TAXI_OPTS.map(function (c, i) {
            return '<button type="button" class="bc-route-chip' + (i === 0 ? ' active' : '') + '" data-rt-taxi="' + c.id + '">' + c.label + '</button>';
          }).join("") +
        '</div>';
      fareBox.insertBefore(ctrlWrap, fareLine);

      var waBtn = mainEl.querySelector('a[href*="wa.me/"]');
      var ctaRow = bookLink.parentElement;
      if (ctaRow) {
        ctaRow.removeAttribute("style");
        ctaRow.className = "bc-route-cta-grid";
        bookLink.removeAttribute("style");
        bookLink.className = "bc-btn bc-btn-volt bc-btn-shine bc-route-book-primary";
        bookLink.innerHTML = "Book Taxi Now &rarr;";
        if (waBtn) {
          waBtn.removeAttribute("style");
          waBtn.className = "bc-btn bc-btn-wa bc-route-cta-sub";
          waBtn.innerHTML = '<svg style="width:16px;height:16px;flex-shrink:0;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg><span>WhatsApp</span>';
        }
        if (!ctaRow.querySelector('a[href*="support.html"]')) {
          var helpBtn = document.createElement("a");
          helpBtn.className = "bc-btn bc-btn-outline bc-route-cta-sub";
          helpBtn.href = ROOT + "p/support.html";
          helpBtn.innerHTML = '<svg style="width:16px;height:16px;flex-shrink:0;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="4"/><path d="m4.93 4.93 4.24 4.24"/><path d="m14.83 9.17 4.24-4.24"/><path d="m14.83 14.83 4.24 4.24"/><path d="m9.17 14.83-4.24 4.24"/></svg><span>Help</span>';
          ctaRow.appendChild(helpBtn);
        }
      }

      function syncRouteFare() {
        var effKm = resolveRouteKm(destName, km);
        var taxiObj = TAXI_OPTS.find(function (c) { return c.id === selTaxi; }) || TAXI_OPTS[0];
        var ow = calcFareRange(effKm, "oneway", 0, getTaxiMult(taxiObj.id), destName);
        var rt = calcFareRange(effKm, "round", 0, getTaxiMult(taxiObj.id), destName);
        var primaryText = formatFareRange(selTrip === "oneway" ? ow : rt);
        var primaryLabel = selTrip === "oneway" ? "1-Way Drop" : "Round Trip";
        var altText = selTrip === "oneway"
          ? ("Round Trip: " + formatFareRange(rt))
          : ("1-Way Drop: " + formatFareRange(ow));
        fareLine.innerHTML =
          '<div class="bc-route-fare-main">' +
            '<span class="bc-route-fare-big">' + escapeHtml(primaryText) + '</span>' +
            '<span class="bc-route-fare-meta">' + primaryLabel + ' &bull; ' + taxiObj.label + '</span>' +
          '</div>' +
          '<div class="bc-route-fare-alt">Alternate ' + escapeHtml(altText) + '</div>';

        var distP = mainEl.querySelector("p");
        mainEl.querySelectorAll("p").forEach(function (pEl) {
          if (pEl.textContent && pEl.textContent.indexOf("Distance (Google Maps):") !== -1) distP = pEl;
        });
        if (distP && distP.textContent.indexOf("Distance (Google Maps):") !== -1) {
          if (!distP.dataset.origDist) distP.dataset.origDist = distP.textContent.trim();
          var dm = distP.dataset.origDist.match(/\(([^)]+)\)/);
          var effDur = resolveRouteDur(destName, dm ? dm[1].trim() : "");
          distP.innerHTML = "<b>Distance (Google Maps):</b> ~" + effKm + " km" + (effDur ? (" (" + escapeHtml(effDur) + ")") : "");
        }
        var heroTag = document.querySelector(".bc-page-hero .bc-tag");
        if (heroTag) {
          if (!heroTag.dataset.origTag) heroTag.dataset.origTag = heroTag.textContent.trim();
          var parts = heroTag.dataset.origTag.split("\u2022").map(function (x) { return x.trim(); });
          if (parts.length >= 2) {
            parts[1] = effKm + " km";
            var ov = getRouteOverride(destName);
            if (ov && ov.cat) parts[0] = ov.cat;
            if (parts.length >= 3 && ov && ov.dur) parts[2] = "~" + String(ov.dur).replace(/^~\s*/, "");
            heroTag.textContent = parts.join(" \u2022 ");
          }
        }
        var heroSub = document.querySelector(".bc-page-hero p");
        if (heroSub && /\(\d+\s*km[^)]*\)/i.test(heroSub.dataset.origSub || heroSub.textContent)) {
          if (!heroSub.dataset.origSub) heroSub.dataset.origSub = heroSub.textContent;
          var ovSub = getRouteOverride(destName);
          heroSub.textContent = heroSub.dataset.origSub.replace(/\(\d+\s*km([^)]*)\)/i, function (_m, rest) {
            var dTxt = (ovSub && ovSub.dur) ? (", ~" + String(ovSub.dur).replace(/^~\s*/, "")) : rest;
            return "(" + effKm + " km" + dTxt + ")";
          });
        }

        var nextUrl = new URL(bookLink.getAttribute("href"), window.location.href);
        nextUrl.searchParams.set("taxi", selTaxi);
        nextUrl.searchParams.set("km", String(effKm));
        nextUrl.searchParams.set("trip", selTrip === "oneway" ? "oneway" : "sameday");
        bookLink.setAttribute("href", nextUrl.href);

        if (waBtn) {
          var tripLabel = selTrip === "oneway" ? "One-Way" : "Round Trip";
          var msg = "Namaste Bandikui Taxi! Mujhe Bandikui se " + destName + " (" + effKm + " km, " + taxiObj.label + ", " + tripLabel + ") ke liye taxi chahiye.";
          waBtn.href = "https://wa.me/" + WA_NUMBER + "?text=" + encodeURIComponent(msg);
        }
      }

      ctrlWrap.querySelectorAll("[data-rt-taxi]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          selTaxi = btn.getAttribute("data-rt-taxi");
          ctrlWrap.querySelectorAll("[data-rt-taxi]").forEach(function (b) { b.classList.toggle("active", b === btn); });
          syncRouteFare();
        });
      });
      ctrlWrap.querySelectorAll("[data-rt-trip]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          selTrip = btn.getAttribute("data-rt-trip");
          ctrlWrap.querySelectorAll("[data-rt-trip]").forEach(function (b) { b.classList.toggle("active", b === btn); });
          syncRouteFare();
        });
      });
      syncRouteFare();
      onFareConfigChange(function () {
        if (document.body.contains(fareLine)) syncRouteFare();
      });
    }

    function runViewInitializers() {
      initHomeMain();
      initHomeEffects();
      initTrackPage();
      initDestinationsPage();
      initSupportPage();
      initFareCalculators();
      initPaymentPolicyPage();
      if (window.BC_INIT_BLOG_DRV) window.BC_INIT_BLOG_DRV();
      syncPublicCeoProfile();
      syncPublicFareConfig(false);
      initRouteBackPill();
      initRoutePageEnhancements();
      if (typeof lucide !== "undefined") lucide.createIcons();
      if (window.BC_ANIM_REFRESH) window.BC_ANIM_REFRESH();
    }

    function isNoFooterPath(pathname) {
      return !isHomePath(pathname);
    }

    // Normalize all relative URLs on the shell (header, drawer, main, footer, bottom nav)
    // using document.baseURI so <base> (e.g. on 404.html) is respected before pushState.
    var shellBase = document.baseURI || window.location.href;
    resolveRelativeUrls(document.body, shellBase);

    // Store initial view in DOM cache
    var initialMain = document.querySelector("main");
    var initialHero = document.querySelector("#bc-app-scroll > .bc-page-hero, body > .bc-page-hero");
    if (initialHero) resolveRelativeUrls(initialHero, shellBase);
    if (initialMain) {
      viewCache[cacheKey(window.location.href)] = {
        main: initialMain,
        hero: initialHero || null,
        title: document.title,
        isSupport: document.body.classList.contains("bc-support-page"),
        isTrack: document.body.classList.contains("trk-body"),
        noFooter: isNoFooterPath(window.location.pathname)
      };
    }

    function applyView(entry, url, push) {
      var curMain = document.querySelector("main");
      if (!curMain || !entry || !entry.main) return;
      if (push) {
        scrollCache[cacheKey(window.location.href)] = getScrollTop();
      }
      if (curMain !== entry.main) {
        document.querySelectorAll("#bc-app-scroll > .bc-page-hero, body > .bc-page-hero").forEach(function (el) { el.remove(); });
        if (entry.hero) {
          curMain.parentNode.insertBefore(entry.hero, curMain);
        }
        entry.main.classList.remove("bc-pjax-in");
        curMain.replaceWith(entry.main);
        void entry.main.offsetWidth;
        entry.main.classList.add("bc-pjax-in");
      }
      document.title = entry.title || document.title;
      document.body.classList.toggle("bc-support-page", Boolean(entry.isSupport));
      document.body.classList.toggle("trk-body", Boolean(entry.isTrack));
      document.body.classList.toggle("bc-home-page", !entry.noFooter);
      document.body.classList.toggle("bc-no-footer", Boolean(entry.noFooter));
      if (!isHomePage()) hidePwaBanner();
      if (push) history.pushState({ bcPjax: true }, "", url.href);
      syncActiveNav(url);
      var targetY = scrollCache[cacheKey(url.href)] || 0;
      scrollPageTo(targetY, "instant");
      if (scrollHudUpdater) scrollHudUpdater();
      runViewInitializers();
      if (window.BC_SYNC_DEST_TAB && url.pathname.toLowerCase().indexOf("destinations") !== -1) {
        window.BC_SYNC_DEST_TAB(url.hash);
      }
      if (window.BC_SYNC_SUPPORT_TAB && url.pathname.toLowerCase().indexOf("support") !== -1) {
        window.BC_SYNC_SUPPORT_TAB(url.search, url.hash);
      }
    }

    function fetchHtml(urlHref) {
      var key = cacheKey(urlHref);
      if (htmlCache[key]) return Promise.resolve(htmlCache[key]);
      if (inflightHtml[key]) return inflightHtml[key];

      function attempt(useReload) {
        return fetch(urlHref, {
          credentials: "same-origin",
          cache: useReload ? "reload" : "default"
        }).then(function (r) {
          if (!r.ok) throw new Error("HTTP " + r.status);
          return r.text();
        });
      }

      var p = attempt(false).catch(function () {
        return new Promise(function (resolve, reject) {
          setTimeout(function () {
            attempt(true).then(resolve, reject);
          }, 220);
        });
      }).then(function (txt) {
        delete inflightHtml[key];
        htmlCache[key] = txt;
        return txt;
      }, function (err) {
        delete inflightHtml[key];
        throw err;
      });

      inflightHtml[key] = p;
      return p;
    }

    window.BC_PREFETCH_URLS = function (urls) {
      if (!Array.isArray(urls)) return;
      urls.forEach(function (u) {
        if (u && cacheKey(u) !== cacheKey(window.location.href)) {
          fetchHtml(u).catch(function () {});
        }
      });
    };

    function navigatePjax(url, push) {
      var key = cacheKey(url.href);
      if (viewCache[key]) {
        applyView(viewCache[key], url, push);
        return;
      }
      showTopLoader();
      fetchHtml(url.href).then(function (html) {
        hideTopLoader();
        var doc = new DOMParser().parseFromString(html, "text/html");
        var newMain = doc.querySelector("main");
        if (!newMain || doc.querySelector('meta[http-equiv="refresh"]')) { window.location.replace(url.href); return; }
        resolveRelativeUrls(newMain, url.href);
        var newHero = doc.querySelector("body > .bc-page-hero");
        var heroNode = null;
        if (newHero) {
          heroNode = document.importNode(newHero, true);
          resolveRelativeUrls(heroNode, url.href);
        }
        var qcModal = doc.getElementById("bc-qc-wa-modal");
        if (qcModal && !document.getElementById("bc-qc-wa-modal")) {
          document.body.appendChild(document.importNode(qcModal, true));
        }
        var entry = {
          main: document.importNode(newMain, true),
          hero: heroNode,
          title: doc.title || document.title,
          isSupport: doc.body && doc.body.classList.contains("bc-support-page"),
          isTrack: doc.body && doc.body.classList.contains("trk-body"),
          noFooter: isNoFooterPath(url.pathname)
        };
        viewCache[key] = entry;
        applyView(entry, url, push);
      }).catch(function () {
        hideTopLoader();
        window.location.href = url.href;
      });
    }

    document.addEventListener("click", function (e) {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var a = e.target.closest("a[href]");
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      var raw = a.getAttribute("href");
      if (!raw || raw.charAt(0) === "#" || /^(mailto:|tel:|javascript:)/i.test(raw)) return;
      try {
        var url = normalizeSiteUrl(new URL(raw, window.location.href));
        if (!isPjaxShellUrl(url)) return;
        e.preventDefault();
        if (cacheKey(url.href) === cacheKey(window.location.href)) {
          if (window.BC_SYNC_DEST_TAB && url.pathname.toLowerCase().indexOf("destinations") !== -1) {
            window.BC_SYNC_DEST_TAB(url.hash);
            try { history.replaceState({ bcPjax: true }, "", url.href); } catch (e) {}
          }
          if (window.BC_SYNC_SUPPORT_TAB && url.pathname.toLowerCase().indexOf("support") !== -1) {
            window.BC_SYNC_SUPPORT_TAB(url.search, url.hash);
            try { history.replaceState({ bcPjax: true }, "", url.href); } catch (e) {}
            return;
          }
          scrollPageTo(0, "smooth");
          return;
        }
        navigatePjax(url, true);
      } catch (err) {}
    });

    window.addEventListener("popstate", function () {
      var u = normalizeSiteUrl(new URL(window.location.href));
      if (isPjaxShellUrl(u)) navigatePjax(u, false);
    });

    // Instant touch/hover prefetch for internal PJAX links (zero-lag opening)
    document.addEventListener("pointerdown", function (e) {
      var a = e.target && e.target.closest ? e.target.closest("a[href]") : null;
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      var raw = a.getAttribute("href");
      if (!raw || raw.charAt(0) === "#" || /^(mailto:|tel:|javascript:)/i.test(raw)) return;
      try {
        var u = normalizeSiteUrl(new URL(raw, window.location.href));
        if (isPjaxShellUrl(u) && !viewCache[cacheKey(u.href)]) {
          fetchHtml(u.href).catch(function () {});
        }
      } catch (err) {}
    }, { passive: true });

    // Background prefetch all bottom-nav shell tabs + travel guides + route thumbnails so switching is 0ms instant
    setTimeout(function () {
      ["index.html", "p/track.html", "p/destinations.html", "p/fare-calculator.html", "p/support.html"].forEach(function (rel) {
        var target = ROOT + rel;
        if (cacheKey(target) !== cacheKey(window.location.href)) {
          fetchHtml(target).catch(function () {});
        }
      });
      ["dest-balaji.jpg", "dest-abhaneri.jpg", "dest-safari.jpg", "dest-jaipur.jpg", "dest-khatu.jpg", "dest-salasar.jpg", "dest-airport.jpg", "dest-hospital.jpg", "dest-village.jpg"].forEach(function (img) {
        var im = new Image();
        im.src = ROOT + "assets/img/" + img;
      });
    }, 250);
  }

  function applyPublicCeoUi(prof) {
    if (!prof || typeof prof !== "object") return;
    var name = String(prof.name || "Nitin Sharma").trim();
    var role = String(prof.role || "Founder & CEO").trim();
    var avatar = String(prof.avatar || "");
    var initials = name.split(/\s+/).slice(0, 2).map(function (w) { return w[0] || ""; }).join("").toUpperCase() || "NS";
    document.querySelectorAll("[data-ceo-name]").forEach(function (el) { el.textContent = name; });
    document.querySelectorAll("[data-ceo-role]").forEach(function (el) { el.textContent = role; });
    document.querySelectorAll("[data-ceo-role-suffix]").forEach(function (el) { el.textContent = role + ", Bandikui Taxi"; });
    document.querySelectorAll("[data-ceo-avatar]").forEach(function (el) {
      if (avatar && /^(data:image\/|https?:)/i.test(avatar)) {
        el.innerHTML = '<img src="' + escapeHtml(avatar) + '" alt="' + escapeHtml(name) + '" style="width:100%;height:100%;object-fit:cover;display:block;" />';
      } else {
        el.textContent = initials;
      }
    });
  }

  function syncPublicFareConfig(force) {
    if (!window.BC_SB) return;
    if (!force && fareConfigSyncedAt && Date.now() - fareConfigSyncedAt < 10000) return;
    fareConfigSyncedAt = Date.now();
    window.BC_SB.from("app_settings").select("val").eq("key", "fare_config").then(function (res) {
      if (res && !res.error && Array.isArray(res.data) && res.data[0] && res.data[0].val) {
        var next = sanitizeFareCfg(res.data[0].val);
        FARE_CFG = next;
        try { localStorage.setItem(FARE_CFG_STORAGE_KEY, JSON.stringify(next)); } catch (e) {}
        notifyFareConfigListeners();
      }
    }).catch(function () {});
  }

  window.addEventListener("storage", function (ev) {
    if (ev && ev.key === FARE_CFG_STORAGE_KEY && ev.newValue) {
      try {
        FARE_CFG = sanitizeFareCfg(JSON.parse(ev.newValue));
        notifyFareConfigListeners();
      } catch (e) {}
    }
  });
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) syncPublicFareConfig(false);
  });
  window.addEventListener("focus", function () {
    syncPublicFareConfig(false);
  });

  var ceoProfileSyncedAt = 0;
  function syncPublicCeoProfile(force) {
    try {
      var cached = JSON.parse(localStorage.getItem("bt_ceo_profile_v1") || "null");
      if (cached && typeof cached === "object") applyPublicCeoUi(cached);
    } catch (e) {}
    if (!window.BC_SB) return;
    if (!force && ceoProfileSyncedAt && Date.now() - ceoProfileSyncedAt < 10000) return;
    ceoProfileSyncedAt = Date.now();
    window.BC_SB.from("app_settings").select("val").eq("key", "ceo_profile").then(function (res) {
      if (res && !res.error && Array.isArray(res.data) && res.data[0] && res.data[0].val) {
        var prof = res.data[0].val;
        try { localStorage.setItem("bt_ceo_profile_v1", JSON.stringify(prof)); } catch (e2) {}
        applyPublicCeoUi(prof);
      }
    }).catch(function () {});
  }
  window.addEventListener("storage", function (ev) {
    if (ev && ev.key === "bt_ceo_profile_v1" && ev.newValue) {
      try { applyPublicCeoUi(JSON.parse(ev.newValue)); } catch (e) {}
    }
  });
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) syncPublicCeoProfile(false);
  });
  window.addEventListener("focus", function () {
    syncPublicCeoProfile(false);
  });

  function checkActiveRideBadge() {
    if (isBookingAppPage() || !window.BC_SB || typeof window.BC_SB.rpc !== "function") return;
    try {
      var saved = (localStorage.getItem("bc_last_phone") || "").replace(/\D/g, "").slice(-10);
      if (saved.length !== 10) return;
      window.BC_SB.rpc("customer_booking_stats", { p_phone: saved }).then(function (res) {
        var active = Boolean(res && res.data && Number(res.data.active) > 0);
        document.querySelectorAll('.bc-mobile-bottom-nav .bc-bottom-item[href*="track"]').forEach(function (el) {
          el.classList.toggle("has-active-ride", active);
        });
      }).catch(function () {});
    } catch (e) {}
  }

  function initPullToRefresh() {
    if (isBookingAppPage()) return;
    var startY = 0;
    var pulling = false;
    var triggered = false;
    var pill = null;

    function canPtr() {
      var p = (window.location.pathname || "").toLowerCase();
      return getScrollTop() <= 2 && (p.indexOf("track") !== -1 || p.indexOf("destinations") !== -1);
    }

    document.addEventListener("touchstart", function (e) {
      if (!canPtr() || !e.touches || e.touches.length !== 1) return;
      startY = e.touches[0].clientY;
      pulling = true;
      triggered = false;
    }, { passive: true });

    document.addEventListener("touchmove", function (e) {
      if (!pulling || !e.touches || !e.touches.length) return;
      var dy = e.touches[0].clientY - startY;
      if (dy < 16 || getScrollTop() > 2) {
        if (pill) pill.classList.remove("is-visible");
        return;
      }
      if (!pill) {
        pill = document.getElementById("bc-ptr-pill");
        if (!pill) {
          pill = document.createElement("div");
          pill.id = "bc-ptr-pill";
          document.body.appendChild(pill);
        }
      }
      var ready = dy > 70;
      triggered = ready;
      pill.textContent = ready ? "\u21BB Release to refresh" : "\u2193 Pull to refresh";
      pill.style.transform = "translate(-50%, " + Math.min(28, Math.round(dy * 0.3)) + "px)";
      pill.classList.add("is-visible");
    }, { passive: true });

    document.addEventListener("touchend", function () {
      if (!pulling) return;
      pulling = false;
      if (pill) pill.classList.remove("is-visible");
      if (!triggered) return;
      triggered = false;
      var p = (window.location.pathname || "").toLowerCase();
      if (p.indexOf("track") !== -1) {
        var rb = document.getElementById("trk-refresh-btn");
        if (rb) rb.click();
      } else if (p.indexOf("destinations") !== -1) {
        var grid = document.getElementById("dest-grid");
        if (grid) {
          grid.dataset.bcBound = "0";
          initDestinationsPage();
          showToast("Routes refreshed", "success");
        }
      }
    }, { passive: true });
  }

  function initAllPages() {
    var onHome = isHomePath(window.location.pathname) || Boolean(document.getElementById("bc-hero-quick-form"));
    document.body.classList.toggle("bc-home-page", onHome);
    document.body.classList.toggle("bc-no-footer", !onHome);
    if ((window.location.pathname || "").toLowerCase().indexOf("/routes/") !== -1) {
      var rHero = document.querySelector("#bc-app-scroll > .bc-page-hero, body > .bc-page-hero");
      if (rHero && !rHero.querySelector(".bc-route-back-pill")) {
        var rPill = document.createElement("a");
        rPill.className = "bc-route-back-pill";
        rPill.href = getSiteRoot() + "p/destinations.html";
        rPill.innerHTML = "&larr; Back to Routes";
        rHero.insertBefore(rPill, rHero.firstChild);
      }
    }
    var bookBack = document.getElementById("bc-book-back-btn");
    if (bookBack) {
      bookBack.addEventListener("click", function (e) {
        try {
          if (document.referrer && new URL(document.referrer).origin === window.location.origin && window.history.length > 1) {
            e.preventDefault();
            window.history.back();
          }
        } catch (err) {}
      });
    }
    document.addEventListener("click", function (e) {
      if (e.target.closest(".bc-mobile-bottom-nav .bc-bottom-item, .bc-btn, .bc-chip-btn, .bc-support-tabs button, .bc-support-lang button")) {
        try { if (navigator.vibrate) navigator.vibrate(8); } catch (err) {}
      }
    }, { passive: true });

    initTrackPage();
    initDestinationsPage();
    initSupportPage();
    initFareCalculators();
    initPaymentPolicyPage();
    initMobileBottomNav();
    initAppScrollShell();
    bootAnimmaster();
    initPjaxNavigation();
    if (window.BC_INIT_BLOG_DRV) window.BC_INIT_BLOG_DRV();
    checkActiveRideBadge();
    syncPublicCeoProfile();
    syncPublicFareConfig(true);
    initPullToRefresh();

    document.addEventListener("gesturestart", function (e) { e.preventDefault(); });
    window.addEventListener("offline", function () { showToast("You are offline — cached pages active", "error"); });
    window.addEventListener("online", function () { showToast("Back online", "success"); });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initAllPages);
  } else {
    initAllPages();
  }

  if ("serviceWorker" in navigator) {
    var hadSiteSwController = Boolean(navigator.serviceWorker.controller);
    var siteSwReloaded = false;
    navigator.serviceWorker.addEventListener("controllerchange", function () {
      if (!hadSiteSwController || siteSwReloaded) return;
      try {
        var lastR = Number(sessionStorage.getItem("bt_site_sw_reloaded_at") || 0);
        if (Date.now() - lastR < 8000) return;
        sessionStorage.setItem("bt_site_sw_reloaded_at", String(Date.now()));
      } catch (e) {}
      siteSwReloaded = true;
      window.location.reload();
    });
    window.addEventListener("load", function () {
      var swPath = location.pathname.indexOf("/p/") !== -1 || location.pathname.indexOf("/posts/") !== -1 || location.pathname.indexOf("/routes/") !== -1 ? "../sw.js" : "./sw.js";
      navigator.serviceWorker.register(swPath, { updateViaCache: "none" }).then(function (reg) {
        if (reg && reg.update) reg.update().catch(function () {});
      }).catch(function () {});
    });
  }
})();
