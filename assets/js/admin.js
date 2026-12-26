(function () {
  "use strict";

  var AUTH_KEY = "bc_admin_auth_v2";
  var PERSIST_AUTH_KEY = "bc_admin_persist_v2";
  var REVIEWS_KEY = "bandikuicabs_reviews_v1";

  function isAdminUnlocked() {
    try {
      if (localStorage.getItem(PERSIST_AUTH_KEY) === "1") return true;
    } catch (e) {}
    try {
      if (sessionStorage.getItem(AUTH_KEY) === "1") return true;
    } catch (e) {}
    return false;
  }

  function setAdminUnlocked(val) {
    try {
      if (val) localStorage.setItem(PERSIST_AUTH_KEY, "1");
      else localStorage.removeItem(PERSIST_AUTH_KEY);
    } catch (e) {}
    try {
      if (val) sessionStorage.setItem(AUTH_KEY, "1");
      else sessionStorage.removeItem(AUTH_KEY);
    } catch (e) {}
  }

  var state = {
    tab: "bookings",
    bookings: [],
    vehicles: [],
    places: [],
    packages: [],
    reviews: [],
    search: "",
    vSearch: "",
    pSearch: "",
    statusFilter: "all",
    vFilter: "all",
    sbAuthed: false,
    sbAuthErr: "",
    soundOn: true,
    sessionPins: {},
    autoAssign: false,
    autoQueue: [],
    autoFallback: true
  };

  function renderAutoAssignBtn() {
    var btns = [document.getElementById("adm-auto-assign-btn"), document.getElementById("adm-aq-toggle-btn")].filter(Boolean);
    var qLen = Array.isArray(state.autoQueue) ? state.autoQueue.length : 0;
    btns.forEach(function (btn) {
      var isCompact = btn.id === "adm-aq-toggle-btn";
      if (state.autoAssign) {
        btn.textContent = isCompact
          ? (qLen > 0 ? ("Auto: ON (" + qLen + ")") : "Auto: ON")
          : (qLen > 0 ? ("Auto-Assign: ON (Queue: " + qLen + ")") : "Auto-Assign: ON (Sr. Queue)");
        btn.style.background = "#16a34a";
        btn.style.color = "#fff";
        btn.style.borderColor = "#15803d";
      } else {
        btn.textContent = isCompact ? "Auto: OFF" : "Auto-Assign: OFF (Manual)";
        btn.style.background = "#fff";
        btn.style.color = "#1e293b";
        btn.style.borderColor = "#cbd5e1";
      }
    });
  }

  function buildAutoAssignPayload(enabledOverride) {
    return {
      enabled: typeof enabledOverride === "boolean" ? enabledOverride : Boolean(state.autoAssign),
      queue: (Array.isArray(state.autoQueue) ? state.autoQueue : []).map(function (id) { return String(id); }),
      fallback_to_others: state.autoFallback !== false
    };
  }

  function getApprovedDriversForQueue() {
    return (state.vehicles || []).filter(function (v) {
      var l = String((v && v.langs) || "");
      return l.indexOf("REQ:") !== 0 && l.indexOf("PENDING") !== 0;
    });
  }

  function syncCleanAutoQueue() {
    var byId = {};
    getApprovedDriversForQueue().forEach(function (v) { byId[String(v.id)] = v; });
    state.autoQueue = (Array.isArray(state.autoQueue) ? state.autoQueue : []).map(String).filter(function (id, idx, arr) {
      return byId[id] && arr.indexOf(id) === idx;
    });
    return byId;
  }

  function isDriverQueueEligible(v) {
    var meta = parseReqMeta(v);
    return Boolean(v && v.available && meta.duty !== "off" && String(v.phone || "").replace(/\D/g, "").slice(-10).length === 10);
  }

  function renderAutoBar() {
    renderAutoAssignBtn();
    var prev = document.getElementById("adm-aq-preview");
    var fbChk = document.getElementById("adm-aq-fallback");
    if (fbChk) fbChk.checked = state.autoFallback !== false;
    var byId = syncCleanAutoQueue();
    var cleanQ = state.autoQueue;
    var approved = getApprovedDriversForQueue();

    if (prev) {
      var firstOnline = cleanQ.map(function (id) { return byId[id]; }).find(isDriverQueueEligible);
      var fbOnline = state.autoFallback !== false ? approved.find(function (v) { return cleanQ.indexOf(String(v.id)) === -1 && isDriverQueueEligible(v); }) : null;
      if (!state.autoAssign) {
        prev.style.color = "#475569";
        prev.innerHTML = 'Manual Dispatch (OFF)' + (cleanQ.length ? (' &bull; ' + cleanQ.length + ' numbered') : '');
      } else if (firstOnline) {
        prev.style.color = "#166534";
        prev.innerHTML = 'Next &rarr; <strong>#' + (cleanQ.indexOf(String(firstOnline.id)) + 1) + ' ' + esc(firstOnline.driver) + '</strong>';
      } else if (fbOnline) {
        prev.style.color = "#92400e";
        prev.innerHTML = 'Fallback &rarr; <strong>' + esc(fbOnline.driver) + '</strong>';
      } else {
        prev.style.color = "#991b1b";
        prev.innerHTML = 'No driver Online &amp; ON Duty';
      }
    }
  }

  var VERIFIED_TICK_SVG = '<svg style="width:15px;height:15px;flex-shrink:0;vertical-align:-2px;" viewBox="0 0 16 16" fill="none" aria-label="Verified"><path fill="#2563eb" d="M8 0l2 1.3 2.4-.1 1 2.2 2 1.3-.4 2.4 1 2.2-1.6 1.8-.3 2.4-2.3.7-1.5 1.8-2.3-.7-2.3.7-1.5-1.8-2.3-.7-.3-2.4L0 9.3l1-2.2-.4-2.4 2-1.3 1-2.2 2.4.1L8 0z"/><path fill="#fff" d="M10.4 5.2L7.2 8.6 6.1 7.5a.7.7 0 0 0-.9 1l1.5 1.6a.7.7 0 0 0 1 0l3.7-3.9a.7.7 0 0 0-1-1z"/></svg>';

  try {
    state.soundOn = localStorage.getItem("bt_adm_sound") !== "0";
    var savedPins = JSON.parse(localStorage.getItem("bt_adm_pins_v1") || sessionStorage.getItem("bt_adm_pins") || "{}");
    if (savedPins && typeof savedPins === "object") state.sessionPins = savedPins;
  } catch (e) {}

  function saveSessionPin(phone10, pin) {
    if (!phone10 || !pin) return;
    state.sessionPins[phone10] = pin;
    try {
      localStorage.setItem("bt_adm_pins_v1", JSON.stringify(state.sessionPins));
      sessionStorage.setItem("bt_adm_pins", JSON.stringify(state.sessionPins));
    } catch (e) {}
  }

  function makeRandomPin() {
    return String(Math.floor(1000 + Math.random() * 9000));
  }

  function makeSalt() {
    return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  }

  function parseReqMeta(v) {
    var raw = String((v && v.langs) || "");
    if (raw.indexOf("REQ:") === 0 || raw.indexOf("APPROVED:") === 0) {
      try {
        var obj = JSON.parse(raw.slice(raw.indexOf(":") + 1));
        return {
          isReq: raw.indexOf("REQ:") === 0,
          hasMeta: true,
          st: obj.st || (raw.indexOf("APPROVED:") === 0 ? "approved" : "pending"),
          area: obj.area || "",
          note: obj.note || "",
          dl_no: obj.dl_no || "",
          duty: obj.duty || "",
          pin_salt: obj.pin_salt || "",
          pin_hash: obj.pin_hash || "",
          avatar: obj.avatar || "",
          docs: obj.docs || null
        };
      } catch (e) {}
    }
    if (raw.indexOf("PENDING") === 0) {
      return { isReq: true, hasMeta: true, st: "pending", area: raw.replace(/^PENDING\|?/, ""), note: "", dl_no: "", duty: "", pin_salt: "", pin_hash: "", avatar: "", docs: null };
    }
    return { isReq: false, hasMeta: false, st: "approved", area: "", note: "", dl_no: "", duty: "", pin_salt: "", pin_hash: "", avatar: "", docs: null };
  }

  function buildUpdatedLangs(v, patch) {
    var raw = String((v && v.langs) || "");
    var prefix = raw.indexOf("REQ:") === 0 ? "REQ:" : "APPROVED:";
    var base = {};
    if (raw.indexOf("REQ:") === 0 || raw.indexOf("APPROVED:") === 0) {
      try { base = JSON.parse(raw.slice(raw.indexOf(":") + 1)) || {}; } catch (e) {}
    } else if (raw.indexOf("PENDING") === 0) {
      prefix = "REQ:";
      base = { st: "pending", area: raw.replace(/^PENDING\|?/, "") };
    } else {
      base = { st: "approved", area: raw || "Bandikui" };
    }
    return prefix + JSON.stringify(Object.assign({}, base, patch || {}));
  }

  function cleanPhone10(p) {
    return String(p || "").replace(/\D/g, "").slice(-10);
  }

  function getDriverAppUrl(phone10) {
    try {
      return new URL("../driver/?phone=" + encodeURIComponent(phone10), window.location.href).href;
    } catch (e) {
      return "https://bandikuitaxi.github.io/Bandikui-Taxi/driver/?phone=" + encodeURIComponent(phone10);
    }
  }

  function updateAuthPill() {
    var el = document.getElementById("adm-sb-auth-pill");
    if (!el) return;
    if (state.sbAuthed) {
      el.innerHTML = '<span style="color:#15803d;">&#128274; Supabase Admin Auth Active &mdash; Encrypted KYC Docs Unlocked</span>';
    } else {
      var errTxt = state.sbAuthErr ? (" (" + esc(state.sbAuthErr) + ")") : "";
      el.innerHTML = '<span style="color:#b45309;">&#9888; Local Fallback Session' + errTxt + ' &mdash; Sign in with Supabase Auth to unlock Private Docs</span>';
    }
  }

  function sb() {
    return window.BC_SB || null;
  }

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function toast(msg, isErr) {
    var el = document.getElementById("adm-toast");
    if (!el) return;
    el.textContent = msg;
    el.style.background = isErr ? "#fef2f2" : "#f0fdf4";
    el.style.color = isErr ? "#b91c1c" : "#15803d";
    el.style.borderColor = isErr ? "#fecaca" : "#bbf7d0";
    el.style.display = "block";
    clearTimeout(el._t);
    el._t = setTimeout(function () {
      el.style.display = "none";
    }, 3200);
  }

  function admConfirm(msg, opts) {
    return new Promise(function (resolve) {
      var old = document.getElementById("adm-confirm-modal");
      if (old) old.remove();
      var o = opts || {};
      var ov = document.createElement("div");
      ov.id = "adm-confirm-modal";
      ov.className = "adm-modal-backdrop";
      ov.style.cssText = "display:flex;align-items:center;justify-content:center;z-index:9999;padding:16px;";
      ov.innerHTML =
        '<div role="alertdialog" aria-modal="true" style="background:#fff;border:1px solid #e2e8f0;border-radius:18px;max-width:380px;width:100%;padding:20px 18px;box-shadow:0 24px 60px rgba(15,23,42,0.28);">' +
          '<h3 style="margin:0 0 6px;font-size:16px;font-weight:800;color:#0f172a;">' + esc(o.title || "Confirm Action") + '</h3>' +
          '<p style="margin:0 0 18px;font-size:13.5px;color:#475569;line-height:1.5;">' + esc(msg) + '</p>' +
          '<div style="display:flex;gap:8px;justify-content:flex-end;">' +
            '<button type="button" data-ac="0" class="adm-btn-sm" style="padding:9px 15px;background:#fff;border:1px solid #cbd5e1;color:#334155;border-radius:10px;cursor:pointer;">Cancel</button>' +
            '<button type="button" data-ac="1" class="adm-btn-sm" style="padding:9px 16px;background:' + (o.danger === false ? "#0f172a" : "#dc2626") + ';color:#fff;border:none;border-radius:10px;font-weight:800;cursor:pointer;">' + esc(o.okText || "Delete") + '</button>' +
          '</div>' +
        '</div>';
      function done(val) {
        document.removeEventListener("keydown", onKey);
        ov.remove();
        resolve(val);
      }
      function onKey(ev) { if (ev.key === "Escape") done(false); }
      ov.addEventListener("click", function (ev) {
        if (ev.target === ov) return done(false);
        var b = ev.target.closest("[data-ac]");
        if (b) done(b.getAttribute("data-ac") === "1");
      });
      document.addEventListener("keydown", onKey);
      document.body.appendChild(ov);
    });
  }

  async function sha256Hex(str) {
    var buf = new TextEncoder().encode(str);
    var hashBuf = await crypto.subtle.digest("SHA-256", buf);
    return Array.from(new Uint8Array(hashBuf))
      .map(function (b) { return b.toString(16).padStart(2, "0"); })
      .join("");
  }

  async function checkAuth() {
    var gate = document.getElementById("adm-gate");
    var app = document.getElementById("adm-app");
    if (isAdminUnlocked()) {
      if (gate) gate.style.display = "none";
      if (app) app.style.display = "block";
    }
    var client = sb();
    state.sbAuthed = false;
    if (client && client.auth && client.auth.getSession) {
      try {
        var sessRes = await client.auth.getSession();
        var sess = sessRes && sessRes.data && sessRes.data.session;
        if (sess && sess.user && String(sess.user.email || "").toLowerCase() === "nkspandit063@gmail.com") {
          state.sbAuthed = true;
          setAdminUnlocked(true);
        } else if (sessRes && !sessRes.error) {
          setAdminUnlocked(false);
        }
      } catch (e) {}
    }
    var authed = state.sbAuthed;
    if (gate) gate.style.display = authed ? "none" : "flex";
    if (app) app.style.display = authed ? "block" : "none";
    updateAuthPill();
    if (authed) loadAll();
  }

  var DEFAULT_REVIEWS = [
    { name: "Amit Khandelwal", route: "Devotee from Agra", rating: 5, comment: "Our train reached Bandikui Junction at 4:40 AM. The driver was waiting outside Exit Gate PF 1 with a spotless taxi for Mehndipur Balaji darshan." },
    { name: "Sneha Gupta", route: "Jaipur Family Trip", rating: 5, comment: "Booked the Heritage Circuit package for Abhaneri Chand Baori and Bhangarh Fort. Clear upfront fare, courteous driver, and zero hidden charges." },
    { name: "Rajesh Verma", route: "Bandikui Resident", rating: 5, comment: "Just messaged 8094006019 on WhatsApp at the station and got a taxi at Exit Gate Platform 1 in 8 minutes. Super convenient!" },
    { name: "Mahendra Sharma", route: "Dausa Group Yatra", rating: 5, comment: "Booked an 8-seater Maruti Eeco for our entire family Balaji yatra. Driver Kalluram was punctual, super polite, and gave us a clean fixed return fare." },
    { name: "Priya Joshi", route: "Frequent Flyer", rating: 5, comment: "Direct Jaipur Airport JAI drop at 2:30 AM from Bandikui—live booking tracking gave complete peace of mind and zero surge pricing." }
  ];

  function loadReviews() {
    try {
      var raw = JSON.parse(localStorage.getItem(REVIEWS_KEY) || "null");
      state.reviews = (Array.isArray(raw) && raw.length) ? raw : DEFAULT_REVIEWS.slice();
    } catch (e) {
      state.reviews = DEFAULT_REVIEWS.slice();
    }
  }

  function saveReviews() {
    try { localStorage.setItem(REVIEWS_KEY, JSON.stringify(state.reviews)); } catch (e) {}
  }

  var CEO_KEY = "bt_ceo_profile_v1";
  function loadCeoProfile() {
    try {
      var obj = JSON.parse(localStorage.getItem(CEO_KEY) || "null");
      if (obj && typeof obj === "object") return obj;
    } catch (e) {}
    return { name: "Nitin Sharma", role: "Founder & CEO", avatar: "" };
  }
  function saveCeoProfile(prof) {
    try { localStorage.setItem(CEO_KEY, JSON.stringify(prof)); } catch (e) {}
  }
  function applyCeoUi(keepInputs) {
    var prof = loadCeoProfile();
    var initials = String(prof.name || "CEO").trim().split(/\s+/).slice(0, 2).map(function (w) { return w[0] || ""; }).join("").toUpperCase() || "CEO";
    ["adm-top-avatar", "adm-sb-avatar", "adm-modal-avatar"].forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      el.innerHTML = (prof.avatar && /^(data:image\/|https?:)/i.test(String(prof.avatar))) ? ('<img src="' + esc(prof.avatar) + '" alt="CEO" />') : esc(initials);
    });
    var topNm = document.getElementById("adm-top-ceo-name");
    if (topNm) topNm.textContent = (prof.name || "CEO").split(" ")[0];
    var sbNm = document.getElementById("adm-sb-ceo-name");
    if (sbNm) sbNm.textContent = prof.name || "Bandikui Taxi";
    var sbRl = document.getElementById("adm-sb-ceo-role");
    if (sbRl) sbRl.textContent = prof.role || "Founder & CEO";
    var mNm = document.getElementById("adm-modal-ceo-name");
    if (mNm) mNm.textContent = prof.name || "Nitin Sharma";
    var mRl = document.getElementById("adm-modal-ceo-role");
    if (mRl) mRl.textContent = (prof.role || "Founder & CEO") + " \u2022 Bandikui Taxi";
    if (!keepInputs) {
      var inpN = document.getElementById("adm-ceo-name-inp");
      if (inpN) inpN.value = prof.name || "";
      var inpR = document.getElementById("adm-ceo-title-inp");
      if (inpR) inpR.value = prof.role || "";
    }
  }
  async function syncCeoProfileToSupabase(prof) {
    var client = sb();
    if (!client) return false;
    var clean = {
      name: String((prof && prof.name) || "Nitin Sharma").trim(),
      role: String((prof && prof.role) || "Founder & CEO").trim(),
      avatar: String((prof && prof.avatar) || "")
    };
    try {
      var res = await client.from("app_settings")
        .update({ val: clean, updated_at: new Date().toISOString() })
        .eq("key", "ceo_profile")
        .select();
      if (res && !res.error && Array.isArray(res.data) && res.data.length) return true;
      var ins = await client.from("app_settings")
        .insert([{ key: "ceo_profile", val: clean }])
        .select();
      return Boolean(ins && !ins.error && Array.isArray(ins.data) && ins.data.length);
    } catch (e) { return false; }
  }

  var FARE_CFG_KEY = "bt_fare_config_v1";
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
  var staticRouteNames = [];
  var staticRouteMeta = {};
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
  var ROUTE_ALIAS_TO_CANON = (function () {
    var m = {};
    Object.keys(ROUTE_OVERRIDE_ALIASES).forEach(function (c) {
      ROUTE_OVERRIDE_ALIASES[c].forEach(function (a) { m[a] = c; });
    });
    return m;
  })();
  function findOvEntry(ovMap, routeName) {
    if (!ovMap || !routeName) return null;
    var k = normKey(routeName);
    if (!k) return null;
    if (ovMap[k]) return { key: k, ov: ovMap[k] };
    var canon = ROUTE_ALIAS_TO_CANON[k];
    if (canon) {
      var list = ROUTE_OVERRIDE_ALIASES[canon] || [];
      for (var i = 0; i < list.length; i++) {
        if (ovMap[list[i]]) return { key: list[i], ov: ovMap[list[i]] };
      }
    }
    return null;
  }
  function resolveRouteMeta(routeName) {
    var k = normKey(routeName);
    if (!k) return null;
    if (staticRouteMeta[k]) return staticRouteMeta[k];
    var canon = ROUTE_ALIAS_TO_CANON[k];
    if (canon && staticRouteMeta[canon]) return staticRouteMeta[canon];
    var pl = state.places.find(function (p) { return p && normKey(p.name) === k; });
    if (pl && Number(pl.km) > 0) return { name: pl.name, km: Number(pl.km), dur: pl.duration || "" };
    if (canon) {
      var list = ROUTE_OVERRIDE_ALIASES[canon] || [];
      for (var i = 0; i < list.length; i++) {
        if (staticRouteMeta[list[i]]) return staticRouteMeta[list[i]];
      }
    }
    return null;
  }
  function updateOvLivePreview() {
    var box = document.getElementById("adm-ov-live-preview");
    if (!box) return;
    var nm = ((document.getElementById("adm-ov-name") || {}).value || "").trim();
    if (!nm) { box.style.display = "none"; return; }
    var cfg = loadFareConfig();
    var meta = resolveRouteMeta(nm);
    var typedKm = Math.round(Number((document.getElementById("adm-ov-km") || {}).value) || 0);
    var km = (isFinite(typedKm) && typedKm >= 1 && typedKm <= 2000) ? typedKm : (meta ? meta.km : 0);
    var baseKmTxt = (typedKm >= 1 && meta && meta.km && typedKm !== meta.km)
      ? (meta.km + " km \u2192 <b>" + km + " km</b>")
      : (km > 0 ? (km + " km") : "custom distance");
    var fOw = km > 0 ? fmtAdminRange(km, true, Object.assign({}, cfg, { route_overrides: {} }), 1, "") : "—";
    var fRt = km > 0 ? fmtAdminRange(km, false, Object.assign({}, cfg, { route_overrides: {} }), 1, "") : "—";
    var owMin = Math.round(Number((document.getElementById("adm-ov-ow-min") || {}).value) || 0);
    var owMax = Math.round(Number((document.getElementById("adm-ov-ow-max") || {}).value) || 0) || owMin;
    var rtMin = Math.round(Number((document.getElementById("adm-ov-rt-min") || {}).value) || 0);
    var rtMax = Math.round(Number((document.getElementById("adm-ov-rt-max") || {}).value) || 0) || rtMin;
    var fmtPair = function (lo, hi, fallback) {
      if (lo >= 50) return "\u20B9" + lo.toLocaleString("en-IN") + (hi > lo ? " \u2013 \u20B9" + hi.toLocaleString("en-IN") : "");
      return "Auto (" + fallback + ")";
    };
    box.style.display = "block";
    box.innerHTML =
      '<strong>' + esc(nm) + '</strong> (' + baseKmTxt + ')<br/>' +
      'Formula (Base): 1-Way <b>' + fOw + '</b> &bull; RT <b>' + fRt + '</b><br/>' +
      'After Save: 1-Way <b style="color:#15803d;">' + fmtPair(owMin, owMax, fOw) + '</b> &bull; RT <b style="color:#15803d;">' + fmtPair(rtMin, rtMax, fRt) + '</b>' +
      '<div style="font-size:10.5px;color:#475569;margin-top:2px;">Distance, time &amp; fare update live everywhere (Sedan/SUV/Tempo auto-scale).</div>';
  }
  function normKey(str) {
    return String(str || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  }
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
  function sanitizeOverrideObj(item, fallbackLabel) {
    if (!item || typeof item !== "object") return null;
    var label = String(item.label || fallbackLabel || "").trim().slice(0, 80);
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
    if (!cat && !dur && !ovKm && !owMin && !rtMin) return null;
    return { label: label, cat: cat, dur: dur, km: ovKm, ow_min: owMin, ow_max: owMax, rt_min: rtMin, rt_max: rtMax };
  }
  function sanitizeRouteOverrides(raw) {
    var out = {};
    if (!raw || typeof raw !== "object") return out;
    Object.keys(raw).slice(0, 150).forEach(function (rawKey) {
      var k = normKey(rawKey);
      if (!k) return;
      var clean = sanitizeOverrideObj(raw[rawKey], rawKey);
      if (clean) out[k] = clean;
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
  function loadFareConfig() {
    try {
      var raw = JSON.parse(localStorage.getItem(FARE_CFG_KEY) || "null");
      if (raw && typeof raw === "object") return sanitizeFareCfg(raw);
    } catch (e) {}
    return sanitizeFareCfg(DEFAULT_FARE_CFG);
  }
  function saveFareConfig(cfg) {
    var clean = sanitizeFareCfg(cfg);
    try { localStorage.setItem(FARE_CFG_KEY, JSON.stringify(clean)); } catch (e) {}
    return clean;
  }
  function fmtAdminRange(km, isOneWay, cfg, mult, routeName) {
    var hit = (routeName && cfg.route_overrides) ? findOvEntry(cfg.route_overrides, routeName) : null;
    var ov = hit ? hit.ov : null;
    var lo = 0, hi = 0;
    if (ov && isOneWay && (ov.ow_min > 0 || ov.ow_max > 0)) {
      lo = ov.ow_min || ov.ow_max;
      hi = ov.ow_max || ov.ow_min;
    } else if (ov && !isOneWay && (ov.rt_min > 0 || ov.rt_max > 0)) {
      lo = ov.rt_min || ov.rt_max;
      hi = ov.rt_max || ov.rt_min;
    } else {
      var loRt = Math.max(cfg.min_fare, Math.round(km * cfg.min_rate)) + cfg.return_buf;
      var hiRt = Math.max(cfg.min_fare, Math.round(km * cfg.max_rate)) + cfg.return_buf;
      lo = isOneWay ? Math.max(cfg.min_fare, loRt - cfg.return_buf) : loRt;
      hi = isOneWay ? Math.max(cfg.min_fare, hiRt - cfg.return_buf) : hiRt;
    }
    var m = Number(mult) > 0 ? Number(mult) : 1;
    if (m !== 1) {
      lo = Math.round((lo * m) / 50) * 50;
      hi = Math.round((hi * m) / 50) * 50;
    }
    if (hi < lo) hi = lo;
    return lo === hi ? ("\u20B9" + hi.toLocaleString("en-IN")) : ("\u20B9" + lo.toLocaleString("en-IN") + " \u2013 \u20B9" + hi.toLocaleString("en-IN"));
  }
  function readFareInputs() {
    var cur = loadFareConfig();
    var cm = {};
    Object.keys(DEFAULT_TAXI_MULTS).forEach(function (k) {
      var el = document.getElementById("adm-cm-" + k);
      cm[k] = el ? Number(el.value) : cur.taxi_mults[k];
    });
    return {
      min_rate: Number((document.getElementById("adm-fare-min") || {}).value),
      max_rate: Number((document.getElementById("adm-fare-max") || {}).value),
      return_buf: Number((document.getElementById("adm-fare-buf") || {}).value),
      min_fare: Number((document.getElementById("adm-fare-floor") || {}).value),
      taxi_mults: cm,
      route_overrides: cur.route_overrides || {}
    };
  }
  function updateFarePreview(cfgOverride) {
    var prev = document.getElementById("adm-fare-preview");
    if (!prev) return;
    var raw = cfgOverride || readFareInputs();
    if (!isFinite(raw.min_rate) || raw.min_rate <= 0 || !isFinite(raw.max_rate) || raw.max_rate < raw.min_rate) {
      prev.innerHTML = '<span style="color:#b91c1c;font-weight:700;">Invalid range: Max Rate must be greater than or equal to Min Rate (&gt; 0).</span>';
      return;
    }
    var cfg = sanitizeFareCfg(raw);
    var jaipurKey = (cfg.route_overrides && cfg.route_overrides[normKey("Jaipur City & Airport JAI")])
      ? "Jaipur City & Airport JAI"
      : "Jaipur";
    prev.innerHTML =
      '<div class="adm-prev-grid">' +
        '<div class="adm-prev-item"><strong>Balaji (35 km)</strong>1-Way <b>' + fmtAdminRange(35, true, cfg, 1, "Mehndipur Balaji Temple") + '</b><br/>RT <b>' + fmtAdminRange(35, false, cfg, 1, "Mehndipur Balaji Temple") + '</b></div>' +
        '<div class="adm-prev-item"><strong>Abhaneri (7 km)</strong>1-Way <b>' + fmtAdminRange(7, true, cfg, 1, "Abhaneri Chand Baori") + '</b><br/>RT <b>' + fmtAdminRange(7, false, cfg, 1, "Abhaneri Chand Baori") + '</b></div>' +
        '<div class="adm-prev-item"><strong>Jaipur (90 km) 1-Way</strong>Base <b>' + fmtAdminRange(90, true, cfg, 1, jaipurKey) + '</b> &bull; Sedan <b>' + fmtAdminRange(90, true, cfg, cfg.taxi_mults.sedan, jaipurKey) + '</b><br/>SUV <b>' + fmtAdminRange(90, true, cfg, cfg.taxi_mults.suv, jaipurKey) + '</b> &bull; Tempo <b>' + fmtAdminRange(90, true, cfg, cfg.taxi_mults.tempo, jaipurKey) + '</b></div>' +
      '</div>';
  }
  function populateRoutesDatalist() {
    var dl = document.getElementById("adm-all-routes-dl");
    if (!dl) return;
    var seen = {};
    var names = [];
    function add(nm) {
      var s = String(nm || "").trim();
      var k = normKey(s);
      if (!s || !k || seen[k]) return;
      seen[k] = true;
      names.push(s);
    }
    staticRouteNames.forEach(add);
    state.places.forEach(function (p) { add(p && p.name); });
    names.sort(function (a, b) { return a.localeCompare(b); });
    dl.innerHTML = names.map(function (n) { return '<option value="' + esc(n) + '"></option>'; }).join("");
  }
  function renderOverridesList() {
    var box = document.getElementById("adm-ov-list");
    var cntEl = document.getElementById("adm-ov-count");
    var cfg = loadFareConfig();
    var ovMap = cfg.route_overrides || {};
    var keys = Object.keys(ovMap).sort(function (a, b) {
      return String(ovMap[a].label || a).localeCompare(String(ovMap[b].label || b));
    });
    if (cntEl) cntEl.textContent = keys.length + " active";
    if (!box) return;
    if (!keys.length) {
      box.innerHTML = '<div style="grid-column:1/-1;font-size:12px;color:#64748b;padding:8px 4px;">No custom route overrides yet. All routes use the global formula above.</div>';
      return;
    }
    box.innerHTML = keys.map(function (k) {
      var ov = ovMap[k];
      var hasPrice = Boolean(ov.ow_min || ov.rt_min);
      var badges = [];
      if (hasPrice) badges.push('<span style="font-size:10px;font-weight:800;background:#dcfce7;color:#166534;border:1px solid #bbf7d0;border-radius:9999px;padding:1px 7px;">CUSTOM FARE</span>');
      if (ov.km > 0) badges.push('<span style="font-size:10px;font-weight:800;background:#dbeafe;color:#1d4ed8;border:1px solid #bfdbfe;border-radius:9999px;padding:1px 7px;">' + ov.km + ' km</span>');
      if (ov.cat) badges.push('<span style="font-size:10px;font-weight:700;background:#f1f5f9;color:#334155;border-radius:9999px;padding:1px 7px;">' + esc(ov.cat) + '</span>');
      if (ov.dur) badges.push('<span style="font-size:10px;font-weight:700;background:#f1f5f9;color:#475569;border-radius:9999px;padding:1px 7px;">' + esc(ov.dur) + '</span>');
      var owTxt = ov.ow_min ? ("\u20B9" + ov.ow_min.toLocaleString("en-IN") + (ov.ow_max > ov.ow_min ? " \u2013 \u20B9" + ov.ow_max.toLocaleString("en-IN") : "")) : "Auto";
      var rtTxt = ov.rt_min ? ("\u20B9" + ov.rt_min.toLocaleString("en-IN") + (ov.rt_max > ov.rt_min ? " \u2013 \u20B9" + ov.rt_max.toLocaleString("en-IN") : "")) : "Auto";
      return (
        '<div style="background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:10px 12px;display:flex;flex-direction:column;gap:6px;">' +
          '<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:6px;">' +
            '<strong style="font-size:13px;color:#0f172a;line-height:1.25;">' + esc(ov.label || k) + '</strong>' +
          '</div>' +
          '<div style="display:flex;flex-wrap:wrap;gap:4px;">' + badges.join("") + '</div>' +
          '<div style="font-size:11.5px;color:#475569;">1-Way: <b>' + owTxt + '</b> &bull; RT: <b>' + rtTxt + '</b></div>' +
          '<div style="display:flex;gap:6px;">' +
            '<button type="button" class="adm-btn-sm" data-ov-edit="' + esc(k) + '" style="flex:1;padding:6px 10px;background:#f8fafc;border:1px solid #cbd5e1;color:#0f172a;">Edit</button>' +
            '<button type="button" class="adm-btn-sm adm-btn-del" data-ov-del="' + esc(k) + '" style="padding:6px 10px;">Remove</button>' +
          '</div>' +
        '</div>'
      );
    }).join("");
  }
  function applyFareConfigUi(cfg) {
    var clean = sanitizeFareCfg(cfg || loadFareConfig());
    var elMin = document.getElementById("adm-fare-min");
    var elMax = document.getElementById("adm-fare-max");
    var elBuf = document.getElementById("adm-fare-buf");
    var elFlr = document.getElementById("adm-fare-floor");
    if (elMin) elMin.value = String(clean.min_rate);
    if (elMax) elMax.value = String(clean.max_rate);
    if (elBuf) elBuf.value = String(clean.return_buf);
    if (elFlr) elFlr.value = String(clean.min_fare);
    Object.keys(DEFAULT_TAXI_MULTS).forEach(function (k) {
      var el = document.getElementById("adm-cm-" + k);
      if (el) el.value = String(clean.taxi_mults[k]);
    });
    updateFarePreview(clean);
    renderOverridesList();
  }
  async function syncFareConfigToSupabase(cfg) {
    var client = sb();
    if (!client) return false;
    var clean = sanitizeFareCfg(cfg);
    try {
      var res = await client.from("app_settings")
        .update({ val: clean, updated_at: new Date().toISOString() })
        .eq("key", "fare_config")
        .select();
      if (res && !res.error && Array.isArray(res.data) && res.data.length) return true;
      var ins = await client.from("app_settings")
        .insert([{ key: "fare_config", val: clean }])
        .select();
      return Boolean(ins && !ins.error && Array.isArray(ins.data) && ins.data.length);
    } catch (e) { return false; }
  }

  async function loadAll() {
    loadReviews();
    var client = sb();
    if (!client) {
      toast("Supabase client load nahi hua. Internet check karein.", true);
      return;
    }
    var btn = document.getElementById("adm-refresh");
    if (btn) btn.style.opacity = "0.6";
    try {
      var [bRes, vRes, pRes, kRes, rRes, sRes] = await Promise.all([
        client.from("bookings").select("*").order("created_at", { ascending: false }).limit(200),
        client.from("vehicles").select("*").order("id", { ascending: true }),
        client.from("places").select("*").order("name", { ascending: true }),
        client.from("packages").select("*").order("id", { ascending: true }),
        client.from("reviews").select("*").order("created_at", { ascending: false }).limit(50),
        client.from("app_settings").select("*").in("key", ["auto_assign", "ceo_profile", "fare_config"])
      ]);
      state.bookings = (bRes && bRes.data) || [];
      state.vehicles = (vRes && vRes.data) || [];
      state.places = (pRes && pRes.data) || [];
      state.packages = (kRes && kRes.data) || [];
      if (rRes && !rRes.error && Array.isArray(rRes.data)) {
        state.reviews = rRes.data;
        saveReviews();
      }
      if (sRes && !sRes.error && Array.isArray(sRes.data)) {
        var autoRow = sRes.data.find(function (x) { return x && x.key === "auto_assign"; });
        if (autoRow && autoRow.val) {
          state.autoAssign = autoRow.val.enabled === true;
          state.autoQueue = Array.isArray(autoRow.val.queue) ? autoRow.val.queue.map(String) : [];
          state.autoFallback = autoRow.val.fallback_to_others !== false;
        }
        var ceoRow = sRes.data.find(function (x) { return x && x.key === "ceo_profile"; });
        if (ceoRow && ceoRow.val) {
          saveCeoProfile({
            name: ceoRow.val.name || "Nitin Sharma",
            role: ceoRow.val.role || "Founder & CEO",
            avatar: ceoRow.val.avatar || ""
          });
          applyCeoUi(false);
        }
        var fareRow = sRes.data.find(function (x) { return x && x.key === "fare_config"; });
        if (fareRow && fareRow.val) {
          var syncedFare = saveFareConfig(fareRow.val);
          applyFareConfigUi(syncedFare);
          var fst = document.getElementById("adm-fare-status");
          if (fst) fst.textContent = "Live synced from Supabase";
        }
      }
      if (state.bookings.length) {
        lastTopBookingId = state.bookings[0].id;
        var initMeta = buildBookingsSig(state.bookings);
        lastBookingsSig = initMeta.sig;
        lastReqTotal = initMeta.reqSum;
      }
      renderAutoAssignBtn();
      renderStats();
      renderTab();
      toast("Live data synced");
    } catch (err) {
      toast("Sync error: " + (err && err.message ? err.message : "unknown"), true);
    } finally {
      if (btn) btn.style.opacity = "1";
    }
  }

  function setBadge(id, cnt) {
    var el = document.getElementById(id);
    if (!el) return;
    el.textContent = cnt > 99 ? "99+" : String(cnt);
    el.classList.toggle("show", cnt > 0);
  }

  function renderStats() {
    var total = state.bookings.length;
    var pending = 0, confirmed = 0, completed = 0, rev = 0;
    state.bookings.forEach(function (b) {
      var st = String(b.status || "pending").toLowerCase();
      if (st === "pending") pending++;
      else if (st === "confirmed") confirmed++;
      else if (st === "completed") completed++;
      var f = Number(b.final_fare || b.fare || b.estimated_fare || 0);
      if (st === "completed" && !isNaN(f)) rev += f;
    });
    var set = function (id, val) {
      var el = document.getElementById(id);
      if (el) el.textContent = String(val);
    };
    set("stat-total", total);
    set("stat-pending", pending);
    set("stat-confirmed", confirmed);
    set("stat-completed", completed);
    set("stat-rev", "\u20B9" + rev.toLocaleString("en-IN"));

    var liveList = state.vehicles.filter(function (v) { return !parseReqMeta(v).isReq; });
    var reqList = state.vehicles.filter(function (v) { return parseReqMeta(v).isReq; });
    set("stat-drivers", liveList.filter(function (v) { return v.available !== false; }).length + "/" + liveList.length);

    setBadge("adm-sb-b-badge", pending);
    setBadge("adm-mob-b-badge", pending);
    setBadge("adm-sb-v-badge", reqList.length);
    setBadge("adm-mob-v-badge", reqList.length);

    var reqBtn = document.querySelector('[data-v-filter="requests"]');
    if (reqBtn) reqBtn.textContent = "Requests (" + reqList.length + ")";
  }

  function renderTab() {
    if (state.tab === "packages") {
      state.tab = "places";
      switchPlacesSubtab("packages");
    }
    ["bookings", "vehicles", "places", "reviews"].forEach(function (t) {
      var pane = document.getElementById("pane-" + t);
      if (pane) pane.style.display = state.tab === t ? "block" : "none";
      document.querySelectorAll('[data-adm-tab="' + t + '"]').forEach(function (tabBtn) {
        tabBtn.classList.toggle("active", state.tab === t);
      });
    });
    if (state.tab === "bookings") renderBookings();
    else if (state.tab === "vehicles") { renderAutoBar(); renderVehicles(); }
    else if (state.tab === "places") { renderPlaces(); renderPackages(); }
    else if (state.tab === "reviews") renderReviews();
    if (window.lucide) lucide.createIcons();
  }

  function renderBookings() {
    var list = document.getElementById("adm-bookings-list");
    if (!list) return;
    document.querySelectorAll("#adm-b-chips [data-b-chip]").forEach(function (c) {
      c.classList.toggle("active", c.getAttribute("data-b-chip") === state.statusFilter);
    });
    var q = state.search.trim().toLowerCase();
    var filtered = state.bookings.filter(function (b) {
      var st = String(b.status || "pending").toLowerCase();
      if (state.statusFilter !== "all" && st !== state.statusFilter) return false;
      if (!q) return true;
      var hay = [b.id, b.customer_name, b.customer_phone, b.pickup, b.destination, b.driver_name, b.vehicle_model, b.vehicle_name].join(" ").toLowerCase();
      return hay.indexOf(q) !== -1;
    });

    if (!filtered.length) {
      list.innerHTML = '<div class="adm-empty">Is filter me koi booking nahi mili.</div>';
      return;
    }

    syncCleanAutoQueue();
    var liveDrivers = state.vehicles.filter(function (v) { return !parseReqMeta(v).isReq; }).slice().sort(function (a, b) {
      var ai = state.autoQueue.indexOf(String(a.id));
      var bi = state.autoQueue.indexOf(String(b.id));
      if (ai !== -1 || bi !== -1) {
        if (ai === -1) return 1;
        if (bi === -1) return -1;
        return ai - bi;
      }
      var aVer = a.badge === true ? 1 : 0;
      var bVer = b.badge === true ? 1 : 0;
      if (bVer !== aVer) return bVer - aVer;
      var aOn = parseReqMeta(a).duty !== "off" ? 1 : 0;
      var bOn = parseReqMeta(b).duty !== "off" ? 1 : 0;
      if (bOn !== aOn) return bOn - aOn;
      return (Number(b.trips) || 0) - (Number(a.trips) || 0);
    });

    list.innerHTML = filtered.map(function (b) {
      var st = String(b.status || "pending").toLowerCase();
      var badgeCls = st === "completed" ? "adm-b-ok" : st === "confirmed" ? "adm-b-info" : st === "cancelled" ? "adm-b-err" : "adm-b-warn";
      var phone = cleanPhone10(b.customer_phone);
      var fare = b.final_fare || b.fare || b.estimated_fare || "";
      var dt = b.created_at ? new Date(b.created_at).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "";
      var vById = b.vehicle_id ? state.vehicles.find(function (x) { return String(x.id) === String(b.vehicle_id); }) : null;
      var vByDrv = b.driver_name ? liveDrivers.find(function (x) { return x.driver === b.driver_name; }) : null;
      var taxiLabel = b.vehicle_model || b.vehicle_name || (vById && vById.model) || (vByDrv && vByDrv.model) || (b.vehicle_id ? "Taxi #" + b.vehicle_id : "-");
      var acLabel = b.ac_preference || b.ac_pref || "AC";
      var drvPhone = cleanPhone10(b.driver_phone || (vByDrv && vByDrv.phone) || "");
      var waConfirmText = encodeURIComponent(
        "Namaste " + (b.customer_name || "Guest") + ", Bandikui Taxi Booking #" + b.id + " (" + (b.pickup || "Bandikui") + " -> " + (b.destination || "") + ") " +
        (st === "confirmed" ? "CONFIRM ho chuki hai!" : "ka update:") +
        (b.driver_name ? " Driver: " + b.driver_name + (drvPhone ? " (+91 " + drvPhone + ")" : "") + "." : "") +
        (fare ? (" " + (b.final_fare ? "Fare" : "Est. Fare") + ": ₹" + fare + ".") : "")
      );
      var drvOpts = '<option value="">Assign Driver...</option>' + liveDrivers.map(function (d) {
        var nm = d.driver || "Driver";
        var dMeta = parseReqMeta(d);
        var sel = (b.driver_name && b.driver_name === nm) ? " selected" : "";
        var qPos = state.autoQueue.indexOf(String(d.id));
        var srTag = qPos !== -1 ? ("#" + (qPos + 1) + " • ") : "";
        var verTag = d.badge === true ? "Verified ✓ • " : "";
        var ridesTag = (Number(d.trips) || 0) + " Rides • ";
        var appTag = (dMeta.duty === "off" ? "App OFF" : "App ON") + " • ";
        var siteTag = d.available !== false ? "Site ON" : "Site OFF";
        return '<option value="' + esc(nm) + '"' + sel + '>' + esc(srTag + nm) + ' [' + verTag + ridesTag + appTag + siteTag + '] - ' + esc(d.model || "Taxi") + '</option>';
      }).join("");

      var reqDrv = String(b.requested_driver || "").trim();
      if (!reqDrv && b.travel_datetime && b.travel_datetime.indexOf("| Req:") !== -1) {
        reqDrv = String(b.travel_datetime.split("| Req:")[1] || "").trim();
      }
      var histArr = Array.isArray(b.dispatch_history) ? b.dispatch_history : [];
      var histHtml = histArr.length
        ? '<div style="margin-top:6px;padding:6px 9px;border-radius:9px;background:#f8fafc;border:1px solid #e2e8f0;font-size:11.5px;color:#475569;line-height:1.4;">' +
            '<b>Dispatch History:</b> ' + histArr.map(function (h) {
              var act = String(h.action || "allotted");
              var nm = h.name || h.phone || "Driver";
              var lbl = act === "rejected" ? ("Rejected by " + nm) : act === "approved" ? ("Approved by " + nm + (h.fare ? " (₹" + h.fare + ")" : "")) : act === "completed" ? ("Completed by " + nm) : ("Allotted to " + nm);
              return '<span style="color:' + (act === "rejected" ? "#b91c1c" : act === "approved" || act === "completed" ? "#15803d" : "#1d4ed8") + ';font-weight:700;">' + esc(lbl) + '</span>';
            }).join(' &rarr; ') +
          '</div>'
        : '';

      var reqList = Array.isArray(b.booking_requests) ? b.booking_requests : [];
      var reqChipsHtml = reqList.length
        ? '<div style="margin-top:8px;padding:8px 10px;border-radius:10px;background:#ecfdf5;border:1px solid #86efac;">' +
            '<div style="font-size:11.5px;font-weight:800;color:#15803d;margin-bottom:6px;">Interested Drivers (' + reqList.length + ' Ready):</div>' +
            '<div style="display:flex;flex-wrap:wrap;gap:6px;">' +
              reqList.map(function (rq) {
                var rPh = cleanPhone10(rq.phone);
                var rNm = rq.name || rPh || "Driver";
                var rTick = rq.badge === true ? VERIFIED_TICK_SVG : '';
                var rTrips = Number(rq.trips) || 0;
                var isAssignedHere = drvPhone && rPh && drvPhone === rPh;
                var rAt = rq.at ? new Date(rq.at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "";
                return (
                  '<div style="display:inline-flex;align-items:center;gap:6px;padding:4px 8px;border-radius:9999px;background:#fff;border:1px solid ' + (isAssignedHere ? '#16a34a' : '#bbf7d0') + ';font-size:11.5px;font-weight:700;color:#0f172a;">' +
                    '<span>' + esc(rNm) + '</span>' +
                    rTick +
                    '<span style="color:#64748b;font-weight:600;">(' + rTrips + ' Rides' + (rAt ? ' • ' + esc(rAt) : '') + ')</span>' +
                    (isAssignedHere
                      ? '<span style="color:#15803d;font-weight:800;">Allotted &#10003;</span>'
                      : '<button type="button" class="adm-btn-sm adm-btn-call" style="padding:2px 8px;font-size:11px;border-radius:9999px;" data-b-quick-allot="' + esc(b.id) + '" data-b-drv="' + esc(rNm) + '" data-b-drvph="' + esc(rPh) + '">Allot &rarr;</button>') +
                  '</div>'
                );
              }).join("") +
            '</div>' +
          '</div>'
        : '';

      return (
        '<div class="adm-card" data-bid="' + esc(b.id) + '">' +
          '<div>' +
            '<div class="adm-card-top">' +
              '<div>' +
                '<strong style="font-size:15.5px;color:#0f172a;">' + esc(b.customer_name || "Guest") + '</strong>' +
                '<div class="adm-muted">#' + esc(b.id) + (dt ? ' &bull; ' + esc(dt) : '') + (phone ? ' &bull; +91 ' + esc(phone) : '') + '</div>' +
              '</div>' +
              '<span class="adm-badge ' + badgeCls + '">' + esc(st.toUpperCase()) + '</span>' +
              ((!b.driver_name && !b.driver_phone && st === "pending") ? '<span class="adm-badge adm-b-warn" style="margin-left:4px;background:#fef3c7;color:#b45309;border:1px solid #f59e0b;">NEEDS DISPATCH</span>' : '') +
            '</div>' +
            '<div class="adm-route-box">' +
              '<div><b>Pickup:</b> ' + esc(b.pickup || "-") + '</div>' +
              '<div><b>Drop:</b> ' + esc(b.destination || "-") + '</div>' +
              (b.travel_datetime ? '<div style="font-size:12px;color:#475569;"><b>Date/Time:</b> ' + esc(String(b.travel_datetime).replace(/\s*\|\s*Req:.*$/, "")) + '</div>' : '') +
            '</div>' +
            '<div class="adm-meta">' +
              '<span><b>Taxi:</b> ' + esc(taxiLabel) + '</span>' +
              '<span><b>Trip:</b> ' + esc(b.trip_type || "-") + ' &bull; ' + esc(acLabel) + (b.passengers ? ' &bull; ' + esc(b.passengers) + ' Pax' : '') + '</span>' +
              (reqDrv ? '<span><b>Customer Choice:</b> <span style="color:#b45309;font-weight:700;">' + esc(reqDrv) + '</span></span>' : '') +
              (b.driver_name ? '<span><b>Allotted Driver:</b> <span style="color:#15803d;font-weight:700;">' + esc(b.driver_name) + '</span></span>' : '') +
            '</div>' +
            reqChipsHtml +
            histHtml +
          '</div>' +
          '<div>' +
            '<div class="adm-assign-row">' +
              '<select class="adm-sel" data-b-assign="' + esc(b.id) + '">' + drvOpts + '</select>' +
              '<select class="adm-sel" data-b-status="' + esc(b.id) + '">' +
                '<option value="pending"' + (st === "pending" ? " selected" : "") + '>Pending</option>' +
                '<option value="confirmed"' + (st === "confirmed" ? " selected" : "") + '>Confirmed</option>' +
                '<option value="completed"' + (st === "completed" ? " selected" : "") + '>Completed</option>' +
                '<option value="cancelled"' + (st === "cancelled" ? " selected" : "") + '>Cancelled</option>' +
              '</select>' +
            '</div>' +
            '<div class="adm-actions">' +
              '<div class="adm-act-primary">' +
                (st === "pending" ? '<button type="button" class="adm-btn-sm adm-btn-call" data-b-quick="' + esc(b.id) + '" data-b-next="confirmed">Confirm &#10003;</button>' : '') +
                (st === "confirmed" ? '<button type="button" class="adm-btn-sm adm-btn-wa" data-b-quick="' + esc(b.id) + '" data-b-next="completed">Complete &#10003;</button>' : '') +
                '<div class="adm-fare-pill">' +
                  '<span>&#8377;</span>' +
                  '<input type="number" data-b-fare-inp="' + esc(b.id) + '" value="' + esc(fare) + '" placeholder="Fare" />' +
                  '<button type="button" class="adm-btn-sm adm-btn-save" data-b-fare-save="' + esc(b.id) + '">Save</button>' +
                '</div>' +
              '</div>' +
              '<div class="adm-act-utils">' +
                (phone ? '<a class="adm-btn-sm adm-btn-call" href="tel:+91' + esc(phone) + '">Call</a>' : '') +
                (phone ? '<a class="adm-btn-sm adm-btn-wa" href="https://wa.me/91' + esc(phone) + '?text=' + waConfirmText + '" target="_blank" rel="noopener">WA</a>' : '') +
                (drvPhone ? '<a class="adm-btn-sm" href="tel:+91' + esc(drvPhone) + '">Call Driver</a>' : '') +
                '<button type="button" class="adm-btn-sm adm-btn-del" style="margin-left:auto;" data-b-del="' + esc(b.id) + '">Del</button>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>'
      );
    }).join("");
  }

  function renderVehicles() {
    var list = document.getElementById("adm-vehicles-list");
    if (!list) return;
    document.querySelectorAll("[data-v-filter]").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-v-filter") === state.vFilter);
    });
    var vq = state.vSearch.trim().toLowerCase();
    var filtered = state.vehicles.filter(function (v) {
      var meta = parseReqMeta(v);
      if (state.vFilter === "requests" && !meta.isReq) return false;
      if (state.vFilter === "live" && meta.isReq) return false;
      if (!vq) return true;
      var hay = [v.driver, v.phone, v.model, v.type, meta.area, meta.dl_no].join(" ").toLowerCase();
      return hay.indexOf(vq) !== -1;
    });
    if (!filtered.length) {
      list.innerHTML = '<div class="adm-empty">Is filter me koi driver/request nahi mila.</div>';
      return;
    }
    syncCleanAutoQueue();
    var sorted = filtered.slice().sort(function (a, b) {
      var ap = parseReqMeta(a).isReq ? 1 : 0;
      var bp = parseReqMeta(b).isReq ? 1 : 0;
      if (ap !== bp) return bp - ap;
      if (!ap && !bp) {
        var ai = state.autoQueue.indexOf(String(a.id));
        var bi = state.autoQueue.indexOf(String(b.id));
        if (ai !== -1 || bi !== -1) {
          if (ai === -1) return 1;
          if (bi === -1) return -1;
          return ai - bi;
        }
        var aOn = (a.available !== false && parseReqMeta(a).duty !== "off") ? 1 : 0;
        var bOn = (b.available !== false && parseReqMeta(b).duty !== "off") ? 1 : 0;
        if (bOn !== aOn) return bOn - aOn;
        var aVer = a.badge === true ? 1 : 0;
        var bVer = b.badge === true ? 1 : 0;
        if (bVer !== aVer) return bVer - aVer;
        var tDiff = (Number(b.trips) || 0) - (Number(a.trips) || 0);
        if (tDiff !== 0) return tDiff;
      }
      return (b.id || 0) - (a.id || 0);
    });
    list.innerHTML = sorted.map(function (v) {
      var avail = v.available !== false;
      var meta = parseReqMeta(v);
      var isReq = meta.isReq;
      var qIdx = !isReq ? state.autoQueue.indexOf(String(v.id)) : -1;
      var autoSrVal = qIdx !== -1 ? String(qIdx + 1) : "";
      var stLabel = {
        pending: "Pending Review",
        reviewing: "Under Verification",
        approved: "Approved ✓",
        rejected: "Rejected"
      }[meta.st] || "Pending Review";
      var isVerified = v.badge === true || /verified|true/i.test(String(v.badge || ""));
      var phoneClean = cleanPhone10(v.phone);
      var drvAppUrl = phoneClean ? getDriverAppUrl(phoneClean) : "";
      var knownPin = phoneClean ? (state.sessionPins[phoneClean] || "") : "";
      var hasPass = Boolean(meta.pin_hash && meta.pin_salt);
      var waMsg = encodeURIComponent(
        isReq
          ? ("Namaste " + (v.driver || "Driver") + ", Bandikui Taxi se aapki driver request (" + (v.model || "Taxi") + ") ke baare me update hai.")
          : ("Namaste " + (v.driver || "Driver") + " ji! Aapka Bandikui Taxi Driver Account APPROVE ho gaya hai.\n" +
             "Login ID (Mobile): " + phoneClean + "\n" +
             (knownPin ? ("Password: " + knownPin + "\n") : "") +
             "BT Driver App: " + drvAppUrl)
      );
      var dutyPill = meta.duty === "on"
        ? '<span class="adm-badge adm-b-ok">App: ON</span>'
        : (meta.duty === "off" ? '<span class="adm-badge adm-b-warn">App: OFF</span>' : '');
      var passPill = !isReq
        ? (knownPin
            ? '<span class="adm-badge adm-b-info">Pass: ' + esc(knownPin) + '</span>'
            : (hasPass ? '<span class="adm-badge adm-b-ok">Pass Set</span>' : '<span class="adm-badge adm-b-err">No Pass</span>'))
        : '';
      var initials = String(v.driver || "D").trim().split(/\s+/).slice(0, 2).map(function (w) { return w[0] || ""; }).join("").toUpperCase() || "D";
      var avHtml = meta.avatar
        ? '<div class="adm-drv-av"><img src="' + esc(meta.avatar) + '" alt="' + esc(v.driver || "Driver") + '" /></div>'
        : '<div class="adm-drv-av">' + esc(initials) + '</div>';
      var docCount = meta.docs ? ["selfie", "dl", "rc", "aadhaar", "aadhaar_back", "car"].filter(function (k) { return Boolean(meta.docs[k]); }).length : 0;
      var rawKycNote = String(meta.note || "").trim();
      var isKycAction = rawKycNote.indexOf("ACTION_NEEDED:") === 0;
      var cleanKycNote = rawKycNote.replace(/^ACTION_NEEDED:\s*/i, "").trim();
      var kycPill = isKycAction ? '<span class="adm-badge adm-b-err">KYC Action Needed</span>' : '';

      return (
        '<div class="adm-card' + (isReq ? " adm-card-req" : "") + '">' +
          '<div>' +
            '<div class="adm-card-top">' +
              '<div style="display:flex;align-items:center;gap:10px;min-width:0;flex:1;">' +
                avHtml +
                '<div style="min-width:0;flex:1;">' +
                  '<div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">' +
                    (qIdx !== -1 ? '<span class="adm-badge" style="background:#fef9c3;color:#854d0e;border:1px solid #eab308;padding:2px 7px;font-size:10.5px;">#' + esc(autoSrVal) + '</span>' : '') +
                    '<strong style="font-size:15px;color:#0f172a;">' + esc(v.driver || "Driver") + '</strong>' +
                    (!isReq && isVerified ? VERIFIED_TICK_SVG : '') +
                    (isReq ? '<span class="adm-badge adm-b-warn">' + esc(stLabel) + '</span>' : '') +
                    (kycPill ? kycPill : '') +
                    (passPill ? passPill : '') +
                    (dutyPill ? dutyPill : '') +
                  '</div>' +
                  '<div class="adm-muted">' + esc(v.model || "Taxi") + ' &bull; ' + esc(v.seats || 4) + 'S &bull; ' + (v.has_ac !== false ? "AC" : "Non-AC") + (phoneClean ? ' &bull; +91 ' + esc(phoneClean) : '') + '</div>' +
                  ((meta.area || meta.dl_no) ? '<div style="font-size:11.5px;color:#64748b;margin-top:2px;">' + (meta.area ? esc(meta.area) : '') + (meta.area && meta.dl_no ? ' &bull; ' : '') + (meta.dl_no ? 'DL: ' + esc(meta.dl_no) : '') + '</div>' : '') +
                '</div>' +
              '</div>' +
              '<div style="flex-shrink:0;">' +
                (isReq
                  ? '<button type="button" class="adm-btn-sm adm-btn-wa" data-v-approve="' + esc(v.id) + '">Approve ✓</button>'
                  : '<button type="button" class="adm-btn-sm ' + (avail ? "adm-btn-wa" : "adm-btn-del") + '" data-v-toggle="' + esc(v.id) + '" data-v-avail="' + (avail ? "1" : "0") + '">' +
                      (avail ? "● Site ON" : "○ Site OFF") +
                    '</button>') +
              '</div>' +
            '</div>' +
            (!isReq
              ? '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:8px;padding:6px 10px;border-radius:11px;background:' + (qIdx !== -1 ? '#fefce8' : '#f8fafc') + ';border:1px solid ' + (qIdx !== -1 ? '#fde047' : '#e2e8f0') + ';">' +
                  '<span style="font-size:11.5px;font-weight:800;color:' + (qIdx !== -1 ? '#854d0e' : '#475569') + ';">Auto-Assign No.</span>' +
                  '<div style="display:inline-flex;align-items:center;gap:5px;">' +
                    '<input type="number" min="1" max="99" inputmode="numeric" data-v-auto-sr="' + esc(v.id) + '" value="' + esc(autoSrVal) + '" placeholder="—" aria-label="Auto assign number for ' + esc(v.driver || "driver") + '" style="width:52px;text-align:center;padding:5px 4px;border-radius:9px;border:1.5px solid ' + (qIdx !== -1 ? '#eab308' : '#cbd5e1') + ';background:#fff;font-size:14px;font-weight:800;color:#0f172a;" />' +
                    '<button type="button" class="adm-btn-sm ' + (qIdx !== -1 ? 'adm-btn-volt' : '') + '" data-v-auto-save="' + esc(v.id) + '" style="padding:5px 10px;font-size:11.5px;">Save</button>' +
                  '</div>' +
                '</div>'
              : '') +
            '<div class="adm-drv-row">' +
              (!isReq
                ? '<button type="button" class="adm-btn-sm adm-btn-volt" data-v-setpin="' + esc(v.id) + '">' + (hasPass ? "Edit Pass" : "Set Pass") + '</button>'
                : '<button type="button" class="adm-btn-sm adm-btn-save" data-v-reqsave="' + esc(v.id) + '" data-v-quick-st="reviewing">Reviewing</button>') +
              (docCount > 0
                ? '<button type="button" class="adm-btn-sm adm-btn-call" data-v-viewall="' + esc(v.id) + '">Docs (' + docCount + ')</button>'
                : '<span class="adm-btn-sm" style="opacity:0.45;cursor:default;">No Docs</span>') +
              (phoneClean ? '<a class="adm-btn-sm adm-btn-call" href="tel:+91' + esc(phoneClean) + '">Call</a>' : '<span></span>') +
              (phoneClean ? '<a class="adm-btn-sm adm-btn-wa" href="https://wa.me/91' + esc(phoneClean) + '?text=' + waMsg + '" target="_blank" rel="noopener">' + (isReq ? 'WA' : 'WA Login') + '</a>' : '<span></span>') +
            '</div>' +
            (isReq
              ? '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:9px;padding:8px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:11px;align-items:center;">' +
                  '<select class="adm-sel" style="flex:1;min-width:120px;" data-ve-reqst="' + esc(v.id) + '">' +
                    '<option value="pending"' + (meta.st === "pending" ? " selected" : "") + '>Pending Review</option>' +
                    '<option value="reviewing"' + (meta.st === "reviewing" ? " selected" : "") + '>Under Verification</option>' +
                    '<option value="approved"' + (meta.st === "approved" ? " selected" : "") + '>Approved &amp; Live ✓</option>' +
                    '<option value="rejected"' + (meta.st === "rejected" ? " selected" : "") + '>Rejected / Hold</option>' +
                  '</select>' +
                  '<input type="text" class="adm-sel" data-ve-reqnote="' + esc(v.id) + '" value="' + esc(meta.note || "") + '" placeholder="Note for driver..." style="flex:1.2;min-width:120px;background:#fff;" />' +
                  '<button type="button" class="adm-btn-sm adm-btn-save" data-v-reqsave="' + esc(v.id) + '">Save</button>' +
                '</div>'
              : '') +
          '</div>' +
          '<div style="margin-top:8px;padding-top:6px;border-top:1px solid #f1f5f9;">' +
            '<details class="adm-sub-details">' +
              '<summary><span>Manage Profile, Badge &amp; Actions</span><i data-lucide="chevron-down" style="width:14px;height:14px;"></i></summary>' +
              '<div style="display:flex;gap:6px;flex-wrap:wrap;margin:8px 0;">' +
                (!isReq
                  ? '<button type="button" class="adm-btn-sm ' + (isVerified ? "adm-btn-del" : "adm-btn-call") + '" data-v-verify="' + esc(v.id) + '" data-v-verified="' + (isVerified ? "1" : "0") + '">' + (isVerified ? "Remove Blue Badge" : "Give Blue Badge ✓") + '</button>'
                  : '') +
                '<label class="adm-btn-sm adm-btn-save" style="cursor:pointer;">' +
                  '<input type="file" accept="image/*" data-ve-photo-inp="' + esc(v.id) + '" style="display:none;" />' +
                  '<span>' + (meta.avatar ? 'Change Photo' : '+ Photo') + '</span>' +
                '</label>' +
                (!isReq && drvAppUrl ? '<button type="button" class="adm-btn-sm" data-v-copylink="' + esc(drvAppUrl) + '">Copy App Link</button>' : '') +
              '</div>' +
              '<div class="adm-edit-grid">' +
                '<div><label style="display:block;font-size:10.5px;font-weight:800;color:#64748b;margin-bottom:3px;">DRIVER NAME *</label><input type="text" data-ve-driver="' + esc(v.id) + '" value="' + esc(v.driver || "") + '" placeholder="Driver Name" /></div>' +
                '<div><label style="display:block;font-size:10.5px;font-weight:800;color:#64748b;margin-bottom:3px;">MOBILE NO. (LOGIN ID) *</label><input type="tel" maxlength="13" data-ve-phone="' + esc(v.id) + '" value="' + esc(phoneClean) + '" placeholder="10-digit mobile" /></div>' +
                '<div><label style="display:block;font-size:10.5px;font-weight:800;color:#64748b;margin-bottom:3px;">CAR MODEL &amp; PLATE</label><input type="text" data-ve-model="' + esc(v.id) + '" value="' + esc(v.model || "") + '" placeholder="Car Model" /></div>' +
                '<div><label style="display:block;font-size:10.5px;font-weight:800;color:#64748b;margin-bottom:3px;">VEHICLE CLASS</label><select data-ve-type="' + esc(v.id) + '">' +
                  '<option value="other"' + (v.type === "other" || v.type === "Van" ? " selected" : "") + '>Eeco / Van</option>' +
                  '<option value="hatchback"' + (v.type === "hatchback" ? " selected" : "") + '>Hatchback</option>' +
                  '<option value="sedan"' + (v.type === "sedan" || v.type === "Sedan" ? " selected" : "") + '>Sedan</option>' +
                  '<option value="suv"' + (v.type === "suv" || v.type === "SUV" ? " selected" : "") + '>SUV / Ertiga</option>' +
                  '<option value="tempo"' + (v.type === "tempo" || v.type === "Tempo" ? " selected" : "") + '>Tempo</option>' +
                '</select></div>' +
                '<div><label style="display:block;font-size:10.5px;font-weight:800;color:#64748b;margin-bottom:3px;">YEAR</label><input type="number" min="2005" max="2030" data-ve-year="' + esc(v.id) + '" value="' + esc(v.year || 2023) + '" placeholder="Year" /></div>' +
                '<div><label style="display:block;font-size:10.5px;font-weight:800;color:#64748b;margin-bottom:3px;">SEATS</label><input type="number" min="2" max="30" data-ve-seats="' + esc(v.id) + '" value="' + esc(v.seats || 4) + '" placeholder="Seats" /></div>' +
                '<div><label style="display:block;font-size:10.5px;font-weight:800;color:#64748b;margin-bottom:3px;">BASE RATE (&#8377;/KM)</label><input type="number" min="0" step="0.5" data-ve-basekm="' + esc(v.id) + '" value="' + esc(v.base_km != null ? v.base_km : 11) + '" placeholder="Base ₹/km" /></div>' +
                '<div><label style="display:block;font-size:10.5px;font-weight:800;color:#64748b;margin-bottom:3px;">AC RATE (&#8377;/KM)</label><input type="number" min="0" step="0.5" data-ve-ackm="' + esc(v.id) + '" value="' + esc(v.ac_km != null ? v.ac_km : 13) + '" placeholder="AC ₹/km" /></div>' +
                '<div><label style="display:block;font-size:10.5px;font-weight:800;color:#64748b;margin-bottom:3px;">RATING</label><input type="number" min="1" max="5" step="0.1" data-ve-rating="' + esc(v.id) + '" value="' + esc(v.rating || 5.0) + '" placeholder="Rating" /></div>' +
                '<div><label style="display:block;font-size:10.5px;font-weight:800;color:#64748b;margin-bottom:3px;">COMPLETED TRIPS</label><input type="number" min="0" data-ve-trips="' + esc(v.id) + '" value="' + esc(v.trips || 0) + '" placeholder="Trips" /></div>' +
                '<div><label style="display:block;font-size:10.5px;font-weight:800;color:#64748b;margin-bottom:3px;">STAND / AREA / EXP</label><input type="text" data-ve-area="' + esc(v.id) + '" value="' + esc(meta.area || "") + '" placeholder="Bandikui / Exp" /></div>' +
                '<div><label style="display:block;font-size:10.5px;font-weight:800;color:#64748b;margin-bottom:3px;">DL NUMBER</label><input type="text" data-ve-dlno="' + esc(v.id) + '" value="' + esc(meta.dl_no || "") + '" placeholder="DL Number" /></div>' +
                '<div><label style="display:block;font-size:10.5px;font-weight:800;color:#64748b;margin-bottom:3px;">APP DUTY STATUS</label><select data-ve-duty="' + esc(v.id) + '">' +
                  '<option value="on"' + (meta.duty !== "off" ? " selected" : "") + '>App Duty: ON</option>' +
                  '<option value="off"' + (meta.duty === "off" ? " selected" : "") + '>App Duty: OFF</option>' +
                '</select></div>' +
                '<div><label style="display:block;font-size:10.5px;font-weight:800;color:#64748b;margin-bottom:3px;">KYC STATUS (DRIVER APP)</label><select data-ve-kyc="' + esc(v.id) + '">' +
                  '<option value="verified"' + (!isKycAction ? " selected" : "") + '>KYC Verified</option>' +
                  '<option value="action"' + (isKycAction ? " selected" : "") + '>Unverified &bull; Documents Needed</option>' +
                '</select></div>' +
                '<div><label style="display:block;font-size:10.5px;font-weight:800;color:#64748b;margin-bottom:3px;">OWNER / KYC NOTE</label><input type="text" data-ve-note="' + esc(v.id) + '" value="' + esc(cleanKycNote) + '" placeholder="Note or required docs message" /></div>' +
                '<label style="display:flex;align-items:center;gap:6px;font-size:12.5px;font-weight:700;"><input type="checkbox" data-ve-badge="' + esc(v.id) + '"' + (isVerified ? " checked" : "") + ' /> Verified</label>' +
                '<label style="display:flex;align-items:center;gap:6px;font-size:12.5px;font-weight:700;"><input type="checkbox" data-ve-ac="' + esc(v.id) + '"' + (v.has_ac !== false ? " checked" : "") + ' /> AC</label>' +
              '</div>' +
              '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">' +
                '<button type="button" class="adm-btn-sm adm-btn-save" style="flex:1;" data-v-save="' + esc(v.id) + '">Save Full Profile</button>' +
                '<button type="button" class="adm-btn-sm adm-btn-del" data-v-del="' + esc(v.id) + '">Remove Driver</button>' +
              '</div>' +
            '</details>' +
          '</div>' +
        '</div>'
      );
    }).join("");
  }

  var STALE_DB_KM = {
    "bhangarh fort": { staleKm: 90, realKm: 34 },
    "mehndipur balaji": { staleKm: 55, realKm: 35 },
    "abhaneri chand baori": { staleKm: 20, realKm: 7 },
    "harshat mata": { staleKm: 22, realKm: 7 },
    "sariska tiger reserve": { staleKm: 95, realKm: 62 },
    "pandupol hanuman": { staleKm: 95, realKm: 58 },
    "dausa fort": { staleKm: 35, realKm: 38 },
    "bhandarej": { staleKm: 15, realKm: 28 },
    "geejgarh": { staleKm: 30, realKm: 22 },
    "neelkanth": { staleKm: 70, realKm: 76 },
    "jhajhirampura": { staleKm: 45, realKm: 19 },
    "kankwari": { staleKm: 100, realKm: 88 },
    "siliserh": { staleKm: 110, realKm: 74 },
    "bhadrawati": { staleKm: 15, realKm: 35 }
  };
  function switchPlacesSubtab(tab) {
    var next = (tab === "formula" || tab === "catalog" || tab === "packages" || tab === "pages") ? tab : "overrides";
    document.querySelectorAll("[data-p-subtab]").forEach(function (b) {
      var on = b.getAttribute("data-p-subtab") === next;
      b.classList.toggle("active", on);
      b.setAttribute("aria-selected", String(on));
    });
    document.querySelectorAll("[data-p-subpane]").forEach(function (p) {
      p.classList.toggle("active", p.getAttribute("data-p-subpane") === next);
    });
    if (next === "pages" && window._initRoutePagesTab) window._initRoutePagesTab();
  }
  function getStaleRealKm(name, km) {
    var n = normKey(name);
    var kNum = Number(km) || 0;
    var keys = Object.keys(STALE_DB_KM);
    for (var i = 0; i < keys.length; i++) {
      if (n.indexOf(keys[i]) !== -1 && kNum === STALE_DB_KM[keys[i]].staleKm) return STALE_DB_KM[keys[i]].realKm;
    }
    return 0;
  }

  function renderPlaces() {
    populateRoutesDatalist();
    var list = document.getElementById("adm-places-list");
    if (!list) return;
    var cfg = loadFareConfig();
    var ovMap = cfg.route_overrides || {};
    var pq = state.pSearch.trim().toLowerCase();
    var filtered = state.places.filter(function (p) {
      return !pq || String(p.name || "").toLowerCase().indexOf(pq) !== -1;
    });
    if (!filtered.length) {
      list.innerHTML = '<div class="adm-empty">Koi place nahi mila.</div>';
      return;
    }
    list.innerHTML = filtered.map(function (p) {
      var pid = p.id || p.name;
      var pName = String(p.name || "");
      var pKm = Number(p.km || p.distance_km || 0);
      var ovHit = findOvEntry(ovMap, pName);
      var ov = ovHit ? ovHit.ov : {};
      var curCat = ov.cat || "";
      var curDur = ov.dur || "";
      var effKm = ov.km > 0 ? ov.km : pKm;
      var realKm = getStaleRealKm(pName, pKm);
      var hasAnyOv = Boolean(ov.km > 0 || ov.ow_min || ov.rt_min || curCat || curDur);
      var owPrev = effKm > 0 || ov.ow_min ? fmtAdminRange(effKm, true, cfg, 1, pName) : "—";
      var rtPrev = effKm > 0 || ov.rt_min ? fmtAdminRange(effKm, false, cfg, 1, pName) : "—";
      var catOpts = ['<option value="">Auto</option>'].concat(ALLOWED_ROUTE_CATS.map(function (c) {
        return '<option value="' + c + '"' + (curCat === c ? ' selected' : '') + '>' + (c === "Town" ? "Town / Village" : c) + '</option>';
      })).join("");
      return (
        '<div class="adm-card" data-old-name="' + esc(pName) + '" style="padding:12px 13px;">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;margin-bottom:6px;">' +
            '<strong style="font-size:13.5px;color:#0f172a;">' + esc(pName) + '</strong>' +
            (hasAnyOv ? '<span style="font-size:10px;font-weight:800;background:#dcfce7;color:#166534;border:1px solid #bbf7d0;border-radius:9999px;padding:1px 7px;">CUSTOM</span>' : '') +
          '</div>' +
          '<div style="font-size:11.5px;color:#475569;margin-bottom:' + (realKm ? '6' : '4') + 'px;">Live 1-Way: <strong style="color:#0f172a;">' + esc(owPrev) + '</strong> &bull; RT: <strong style="color:#0f172a;">' + esc(rtPrev) + '</strong></div>' +
          (realKm
            ? '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:6px;">' +
                '<span class="adm-stale-pill">Old DB: ' + pKm + ' km (Site shows ' + realKm + ' km)</span>' +
                '<button type="button" class="adm-stale-fix" data-p-fix-km="' + esc(pid) + '" data-real-km="' + realKm + '">Use ' + realKm + ' km</button>' +
              '</div>'
            : '') +
          '<div class="adm-edit-grid">' +
            '<input type="text" data-pe-name="' + esc(pid) + '" value="' + esc(pName) + '" placeholder="Place Name" />' +
            '<input type="number" data-pe-km="' + esc(pid) + '" value="' + esc(pKm) + '" placeholder="Km" />' +
            '<input type="text" maxlength="32" data-pe-dur="' + esc(pid) + '" value="' + esc(curDur) + '" placeholder="Time (e.g. 45 mins)" />' +
            '<select data-pe-cat="' + esc(pid) + '">' + catOpts + '</select>' +
          '</div>' +
          '<div class="adm-actions" style="flex-direction:row;flex-wrap:wrap;gap:6px;margin-top:6px;">' +
            '<button type="button" class="adm-btn-sm adm-btn-save" style="flex:1;" data-p-save="' + esc(pid) + '">Save DB</button>' +
            '<button type="button" class="adm-btn-sm" data-p-set-fare="' + esc(pName) + '" style="background:#fefce8;border:1px solid #facc15;color:#713f12;">Set &#8377;</button>' +
            (hasAnyOv ? '<button type="button" class="adm-btn-sm" data-p-clear-ov="' + esc(pName) + '" style="background:#fff;border:1px solid #cbd5e1;color:#334155;">Reset</button>' : '') +
            '<button type="button" class="adm-btn-sm adm-btn-del" data-p-del="' + esc(pid) + '">Delete</button>' +
          '</div>' +
        '</div>'
      );
    }).join("");
  }

  function renderPackages() {
    var list = document.getElementById("adm-packages-list");
    if (!list) return;
    if (!state.packages.length) {
      list.innerHTML = '<div class="adm-empty">Koi package nahi mila.</div>';
      return;
    }
    var cfg = loadFareConfig();
    list.innerHTML = state.packages.map(function (k) {
      var pkgKm = Number(k.km || 0);
      var pkgLo = pkgKm > 0 ? Math.max(cfg.min_fare, Math.round(pkgKm * (cfg.min_rate / 2))) + cfg.return_buf : 0;
      var pkgHi = pkgKm > 0 ? Math.max(cfg.min_fare, Math.round(pkgKm * (cfg.max_rate / 2))) + cfg.return_buf : 0;
      var estTxt = pkgHi > 0
        ? (pkgLo === pkgHi ? ("\u20B9" + pkgHi.toLocaleString("en-IN")) : ("\u20B9" + pkgLo.toLocaleString("en-IN") + " \u2013 \u20B9" + pkgHi.toLocaleString("en-IN")))
        : "—";
      var cleanRoute = String(k.route || "").replace(/7$/, "");
      return (
        '<div class="adm-card" style="padding:12px 13px;">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;margin-bottom:4px;">' +
            '<strong style="font-size:13.5px;color:#0f172a;">' + esc(k.name || k.title || "") + '</strong>' +
            (k.popular ? '<span style="font-size:10px;font-weight:800;background:#fef08a;color:#713f12;border:1px solid #facc15;border-radius:9999px;padding:1px 7px;">POPULAR</span>' : '') +
          '</div>' +
          '<div style="font-size:11.5px;color:#475569;margin-bottom:4px;">Live Est.: <strong style="color:#15803d;">' + esc(estTxt) + '</strong> (' + pkgKm + ' km total)</div>' +
          '<div class="adm-ov-grid" style="margin:6px 0 8px;">' +
            '<label class="adm-full">Name<input type="text" data-ke-name="' + esc(k.id) + '" value="' + esc(k.name || k.title || "") + '" placeholder="Package Name" class="adm-sel" /></label>' +
            '<label class="adm-full">Route<input type="text" data-ke-route="' + esc(k.id) + '" value="' + esc(k.route || "") + '" placeholder="Bandikui → Stop → Bandikui" class="adm-sel" /></label>' +
            '<label>Total Km<input type="number" min="1" data-ke-km="' + esc(k.id) + '" value="' + esc(pkgKm) + '" placeholder="Km" class="adm-sel" /></label>' +
            '<label>Duration<input type="text" data-ke-hours="' + esc(k.id) + '" value="' + esc(k.hours || "") + '" placeholder="4–5 hrs" class="adm-sel" /></label>' +
            '<label class="adm-full" style="flex-direction:row;align-items:center;gap:6px;font-size:12px;color:#0f172a;"><input type="checkbox" data-ke-pop="' + esc(k.id) + '"' + (k.popular ? " checked" : "") + ' style="width:16px;height:16px;accent-color:#16a34a;" /><span>Popular badge</span></label>' +
          '</div>' +
          (cleanRoute !== String(k.route || "") ? '<div style="font-size:10.5px;color:#b45309;margin-bottom:6px;">Tip: Route text ends with stray "7" — clean karke Save dabayein!</div>' : '') +
          '<div class="adm-actions" style="flex-direction:row;gap:6px;">' +
            '<button type="button" class="adm-btn-sm adm-btn-save" style="flex:1;" data-k-save="' + esc(k.id) + '">Save Package</button>' +
            '<button type="button" class="adm-btn-sm adm-btn-del" data-k-del="' + esc(k.id) + '">Delete</button>' +
          '</div>' +
        '</div>'
      );
    }).join("");
  }

  function renderReviews() {
    var list = document.getElementById("adm-reviews-list");
    if (!list) return;
    if (!state.reviews.length) {
      list.innerHTML = '<div class="adm-empty">Abhi koi custom review nahi hai. Upar se naya review add karein.</div>';
      return;
    }
    list.innerHTML = state.reviews.map(function (r, idx) {
      return (
        '<div class="adm-card">' +
          '<div class="adm-edit-grid">' +
            '<input type="text" data-re-name="' + idx + '" value="' + esc(r.name || "") + '" placeholder="Name" />' +
            '<input type="text" data-re-route="' + idx + '" value="' + esc(r.route || "") + '" placeholder="Route" />' +
            '<input type="number" min="1" max="5" data-re-rating="' + idx + '" value="' + esc(r.rating || 5) + '" placeholder="Stars" />' +
            '<input type="text" data-re-comment="' + idx + '" value="' + esc(r.comment || "") + '" placeholder="Comment" />' +
          '</div>' +
          '<div class="adm-actions">' +
            '<button type="button" class="adm-btn-sm adm-btn-save" data-r-save="' + idx + '">Save Review</button>' +
            '<button type="button" class="adm-btn-sm adm-btn-del" data-r-del="' + idx + '">Delete Review</button>' +
          '</div>' +
        '</div>'
      );
    }).join("");
  }

  function exportCsv() {
    if (!state.bookings.length) return toast("Export karne ke liye bookings nahi hain", true);
    var cols = ["id", "created_at", "customer_name", "customer_phone", "pickup", "destination", "trip_type", "vehicle_model", "driver_name", "driver_phone", "estimated_fare", "final_fare", "status"];
    var lines = [cols.join(",")];
    state.bookings.forEach(function (b) {
      lines.push(cols.map(function (c) {
        return '"' + String(b[c] == null ? "" : b[c]).replace(/"/g, '""') + '"';
      }).join(","));
    });
    var blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "bandikui-taxi-bookings-" + new Date().toISOString().slice(0, 10) + ".csv";
    a.click();
  }

  function playAlertBeep() {
    if (!state.soundOn) return;
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      var ctx = new Ctx();
      [880, 1174].forEach(function (freq, i) {
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.12, ctx.currentTime + i * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.14 + 0.16);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + i * 0.14);
        osc.stop(ctx.currentTime + i * 0.14 + 0.17);
      });
    } catch (e) {}
  }

  var lastTopBookingId = null;
  var lastBookingsSig = "";
  var lastReqTotal = null;

  function buildBookingsSig(rows) {
    var reqSum = 0;
    var parts = rows.slice(0, 60).map(function (b) {
      var rl = Array.isArray(b.booking_requests) ? b.booking_requests.length : 0;
      var hl = Array.isArray(b.dispatch_history) ? b.dispatch_history.length : 0;
      reqSum += rl;
      return b.id + ":" + (b.status || "") + ":" + (b.driver_phone || "") + ":" + rl + ":" + hl;
    });
    return { sig: parts.join("|"), reqSum: reqSum };
  }

  async function pollNewBookings() {
    if (!isAdminUnlocked() && !state.sbAuthed) return;
    if (document.visibilityState !== "visible") return;
    var client = sb();
    if (!client) return;
    try {
      var res = await client.from("bookings").select("*").order("created_at", { ascending: false }).limit(200);
      if (!res || !res.data || !res.data.length) return;
      var topId = res.data[0].id;
      var meta = buildBookingsSig(res.data);
      if (lastTopBookingId !== null && topId !== lastTopBookingId) {
        playAlertBeep();
        toast("New Booking #" + topId + " (" + (res.data[0].customer_name || "Guest") + ")!");
      } else if (lastReqTotal !== null && meta.reqSum > lastReqTotal) {
        playAlertBeep();
        toast("Driver requested a booking! Check Interested Drivers.");
      }
      if (lastBookingsSig !== "" && meta.sig !== lastBookingsSig) {
        state.bookings = res.data;
        renderStats();
        var listEl = document.getElementById("adm-bookings-list");
        var activeEl = document.activeElement;
        var editingInList = listEl && activeEl && listEl.contains(activeEl) && /^(INPUT|SELECT|TEXTAREA)$/.test(activeEl.tagName);
        if (state.tab === "bookings" && !editingInList) renderBookings();
      }
      lastTopBookingId = topId;
      lastBookingsSig = meta.sig;
      lastReqTotal = meta.reqSum;
    } catch (e) {}
  }

  setInterval(pollNewBookings, 12000);

  document.addEventListener("DOMContentLoaded", function () {
    var gateForm = document.getElementById("adm-gate-form");
    if (gateForm) {
      gateForm.addEventListener("submit", async function (e) {
        e.preventDefault();
        var em = (document.getElementById("adm-email-inp").value || "").trim().toLowerCase();
        var pw = (document.getElementById("adm-pass-inp").value || "").trim();
        var client = sb();
        var authedOk = false;

        state.sbAuthErr = "";
        if (client && client.auth && client.auth.signInWithPassword) {
          try {
            var aRes = await client.auth.signInWithPassword({ email: em, password: pw });
            var uEmail = aRes && aRes.data && aRes.data.user && String(aRes.data.user.email || "").toLowerCase();
            if (aRes && !aRes.error && aRes.data && aRes.data.session && uEmail === "nkspandit063@gmail.com") {
              state.sbAuthed = true;
              authedOk = true;
            } else if (aRes && aRes.error) {
              state.sbAuthErr = aRes.error.message || "Auth error";
            } else if (aRes && aRes.data && aRes.data.session) {
              try { await client.auth.signOut(); } catch (so) {}
              state.sbAuthErr = "Unauthorized email";
            }
          } catch (err) {
            state.sbAuthErr = (err && err.message) || "Auth exception";
          }
        }

        if (authedOk) {
          setAdminUnlocked(true);
          document.getElementById("adm-pass-inp").value = "";
          checkAuth();
        } else {
          toast(state.sbAuthErr ? ("Login failed: " + state.sbAuthErr) : "Invalid Admin Email or Password!", true);
        }
      });
    }

    var lockBtn = document.getElementById("adm-lock");
    if (lockBtn) {
      lockBtn.addEventListener("click", async function () {
        var client = sb();
        if (client && client.auth && client.auth.signOut) {
          try { await client.auth.signOut(); } catch (err) {}
        }
        state.sbAuthed = false;
        setAdminUnlocked(false);
        checkAuth();
      });
    }

    var docModal = document.getElementById("adm-doc-modal");
    var docClose = document.getElementById("adm-doc-close");
    if (docClose && docModal) {
      docClose.addEventListener("click", function () { docModal.style.display = "none"; });
      docModal.addEventListener("click", function (ev) { if (ev.target === docModal) docModal.style.display = "none"; });
    }

    var refBtn = document.getElementById("adm-refresh");
    if (refBtn) refBtn.addEventListener("click", loadAll);
    var sbRefBtn = document.getElementById("adm-sb-refresh");
    if (sbRefBtn) sbRefBtn.addEventListener("click", loadAll);
    async function saveAutoQueueToSupabase(okMsg, prevState) {
      var client = sb();
      if (!client) {
        if (prevState) { state.autoAssign = prevState.autoAssign; state.autoQueue = prevState.autoQueue; state.autoFallback = prevState.autoFallback; }
        renderAutoBar();
        return toast("Supabase client not ready", true);
      }
      var payloadVal = buildAutoAssignPayload(state.autoAssign);
      var res = await client.from("app_settings")
        .update({ val: payloadVal, updated_at: new Date().toISOString() })
        .eq("key", "auto_assign")
        .select();
      if (res.error || !res.data || !res.data.length) {
        if (prevState) { state.autoAssign = prevState.autoAssign; state.autoQueue = prevState.autoQueue; state.autoFallback = prevState.autoFallback; }
        renderAutoBar();
        if (state.tab === "vehicles") renderVehicles();
        return toast("Save failed: " + ((res.error && res.error.message) || "Admin Supabase login required"), true);
      }
      renderAutoBar();
      if (state.tab === "vehicles") renderVehicles();
      if (okMsg) toast(okMsg);
    }
    var lastAutoSrSaveAt = 0;
    async function applyDriverAutoSr(vid, rawVal) {
      syncCleanAutoQueue();
      var idStr = String(vid);
      var prevQ = state.autoQueue.slice();
      var sr = Math.round(Number(rawVal) || 0);
      var nextQ = prevQ.filter(function (x) { return x !== idStr; });
      if (sr >= 1) {
        var pos = Math.min(sr - 1, nextQ.length);
        nextQ.splice(pos, 0, idStr);
      }
      if (JSON.stringify(nextQ) === JSON.stringify(prevQ)) return;
      var now = Date.now();
      if (now - lastAutoSrSaveAt < 120) return;
      lastAutoSrSaveAt = now;
      var prevState = { autoAssign: state.autoAssign, autoQueue: prevQ, autoFallback: state.autoFallback };
      state.autoQueue = nextQ;
      var finalPos = nextQ.indexOf(idStr);
      var drvObj = state.vehicles.find(function (x) { return String(x.id) === idStr; });
      var drvName = (drvObj && drvObj.driver) ? drvObj.driver : "Driver";
      var msg = finalPos !== -1
        ? (drvName + " set to Auto-Assign #" + (finalPos + 1) + " ✓")
        : (drvName + " removed from Auto-Assign queue ✓");
      await saveAutoQueueToSupabase(msg, prevState);
    }
    async function toggleAutoAssignMaster(triggerBtn) {
      var nextVal = !state.autoAssign;
      var prevState = { autoAssign: state.autoAssign, autoQueue: state.autoQueue.slice(), autoFallback: state.autoFallback };
      if (triggerBtn) triggerBtn.disabled = true;
      try {
        state.autoAssign = nextVal;
        await saveAutoQueueToSupabase(
          nextVal ? "Auto-Assign ON (Sr. No. sequence priority)" : "Auto-Assign OFF (Manual Dispatch mode)",
          prevState
        );
      } finally {
        if (triggerBtn) triggerBtn.disabled = false;
      }
    }
    var autoBtn = document.getElementById("adm-auto-assign-btn");
    if (autoBtn) autoBtn.addEventListener("click", function () { toggleAutoAssignMaster(autoBtn); });
    var aqToggleBtn = document.getElementById("adm-aq-toggle-btn");
    if (aqToggleBtn) aqToggleBtn.addEventListener("click", function () { toggleAutoAssignMaster(aqToggleBtn); });

    var aqFallback = document.getElementById("adm-aq-fallback");
    if (aqFallback) {
      aqFallback.addEventListener("change", function () {
        var prevState = { autoAssign: state.autoAssign, autoQueue: state.autoQueue.slice(), autoFallback: state.autoFallback };
        state.autoFallback = Boolean(aqFallback.checked);
        saveAutoQueueToSupabase(
          state.autoFallback ? "Fallback ON (baaki ON-Duty drivers)" : "Fallback OFF (sirf numbered drivers)",
          prevState
        );
      });
    }
    var vListEl = document.getElementById("adm-vehicles-list");
    if (vListEl) {
      vListEl.addEventListener("keydown", function (ev) {
        if (ev.key !== "Enter") return;
        var inp = ev.target && ev.target.closest ? ev.target.closest("[data-v-auto-sr]") : null;
        if (!inp) return;
        ev.preventDefault();
        inp.blur();
        applyDriverAutoSr(inp.getAttribute("data-v-auto-sr"), inp.value);
      });
      vListEl.addEventListener("change", function (ev) {
        var inp = ev.target && ev.target.closest ? ev.target.closest("[data-v-auto-sr]") : null;
        if (!inp) return;
        applyDriverAutoSr(inp.getAttribute("data-v-auto-sr"), inp.value);
      });
      vListEl.addEventListener("click", function (ev) {
        var btn = ev.target && ev.target.closest ? ev.target.closest("[data-v-auto-save]") : null;
        if (!btn) return;
        var vid = btn.getAttribute("data-v-auto-save");
        var inp = vListEl.querySelector('[data-v-auto-sr="' + vid + '"]');
        if (!inp) return;
        applyDriverAutoSr(vid, inp.value);
      });
    }

    var soundBtn = document.getElementById("adm-sound-btn");
    function updateSoundBtn() {
      if (!soundBtn) return;
      soundBtn.innerHTML = state.soundOn
        ? '<i data-lucide="volume-2" style="width:14px;height:14px;"></i>'
        : '<i data-lucide="volume-x" style="width:14px;height:14px;"></i>';
      soundBtn.style.opacity = state.soundOn ? "1" : "0.55";
      if (window.lucide) lucide.createIcons();
    }
    updateSoundBtn();
    if (soundBtn) {
      soundBtn.addEventListener("click", function () {
        state.soundOn = !state.soundOn;
        try { localStorage.setItem("bt_adm_sound", state.soundOn ? "1" : "0"); } catch (err) {}
        updateSoundBtn();
        toast(state.soundOn ? "New booking alert sound ON" : "Alert sound MUTED");
      });
    }

    var newBModal = document.getElementById("adm-newb-modal");
    var newBClose = document.getElementById("adm-newb-close");
    function openNewBookModal() {
      if (!newBModal) return;
      var drvSel = document.getElementById("nb-driver");
      if (drvSel) {
        var liveD = state.vehicles.filter(function (v) { return !parseReqMeta(v).isReq; });
        drvSel.innerHTML = '<option value="">Assign Driver (Optional)</option>' + liveD.map(function (d) {
          return '<option value="' + esc(d.driver || "") + '">' + esc(d.driver || "Driver") + ' - ' + esc(d.model || "Taxi") + '</option>';
        }).join("");
      }
      newBModal.style.display = "flex";
    }
    var newBOpen1 = document.getElementById("adm-new-book-open");
    var newBOpen2 = document.getElementById("adm-sb-newb");
    if (newBOpen1) newBOpen1.addEventListener("click", openNewBookModal);
    if (newBOpen2) newBOpen2.addEventListener("click", openNewBookModal);
    if (newBClose && newBModal) {
      newBClose.addEventListener("click", function () { newBModal.style.display = "none"; });
      newBModal.addEventListener("click", function (ev) { if (ev.target === newBModal) newBModal.style.display = "none"; });
    }
    var newBForm = document.getElementById("adm-newb-form");
    if (newBForm) {
      newBForm.addEventListener("submit", async function (ev) {
        ev.preventDefault();
        var client = sb();
        if (!client) return;
        var dName = (document.getElementById("nb-driver").value || "").trim();
        var dObj = dName ? state.vehicles.find(function (x) { return x.driver === dName; }) : null;
        var fareNum = Number(document.getElementById("nb-fare").value || 0);
        var payload = {
          customer_name: document.getElementById("nb-name").value.trim(),
          customer_phone: cleanPhone10(document.getElementById("nb-phone").value) || document.getElementById("nb-phone").value.trim(),
          pickup: document.getElementById("nb-pickup").value.trim(),
          destination: document.getElementById("nb-drop").value.trim(),
          trip_type: document.getElementById("nb-trip").value,
          ac_preference: "AC",
          driver_name: dName || "",
          driver_phone: dObj ? cleanPhone10(dObj.phone) : "",
          vehicle_id: dObj ? dObj.id : null,
          vehicle_model: dObj ? (dObj.model || "") : "",
          estimated_fare: fareNum || null,
          final_fare: fareNum || null,
          status: document.getElementById("nb-status").value || "confirmed"
        };
        var res = await client.from("bookings").insert([payload]).select();
        if (res.error) return toast("Booking save failed: " + res.error.message, true);
        if (res.data && res.data[0]) state.bookings.unshift(res.data[0]);
        newBForm.reset();
        document.getElementById("nb-pickup").value = "Bandikui Junction";
        if (newBModal) newBModal.style.display = "none";
        renderStats();
        renderBookings();
        toast("Phone booking added & assigned ✓");
      });
    }

    var csvBtn = document.getElementById("adm-csv");
    if (csvBtn) csvBtn.addEventListener("click", exportCsv);

    document.querySelectorAll("[data-adm-tab]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.tab = btn.getAttribute("data-adm-tab");
        renderTab();
        var wrap = document.querySelector(".adm-wrap");
        if (wrap && window.innerWidth <= 900) {
          wrap.scrollTo({ top: 0, behavior: "smooth" });
        } else {
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
      });
    });

    document.querySelectorAll(".adm-topbar, .adm-bottom-nav").forEach(function (bar) {
      if (bar.dataset.admTouchLocked === "1") return;
      bar.dataset.admTouchLocked = "1";
      var ty = 0;
      bar.addEventListener("touchstart", function (e) {
        if (e.touches && e.touches.length === 1) ty = e.touches[0].clientY;
      }, { passive: true });
      bar.addEventListener("touchmove", function (e) {
        if (!e.touches || !e.touches.length) return;
        if (Math.abs(e.touches[0].clientY - ty) > 2 && e.cancelable) {
          e.preventDefault();
        }
      }, { passive: false });
    });

    (function () {
      if (window.__admKbInit) return;
      window.__admKbInit = true;
      var baseH = window.innerHeight || 0;
      var lastO = window.innerWidth > window.innerHeight ? "l" : "p";
      function syncAdmKb() {
        var curO = window.innerWidth > window.innerHeight ? "l" : "p";
        if (curO !== lastO) {
          lastO = curO;
          baseH = window.innerHeight || 0;
        } else if ((window.innerHeight || 0) > baseH) {
          baseH = window.innerHeight || 0;
        }
        if (window.innerWidth > 900) {
          document.documentElement.classList.remove("adm-kb-open");
          document.documentElement.style.setProperty("--adm-kb-inset", "0px");
          return;
        }
        var el = document.activeElement;
        var isTxt = Boolean(el && (
          el.tagName === "TEXTAREA" ||
          (el.tagName === "INPUT" && !/^(button|checkbox|radio|submit|reset|file|range|color|image)$/i.test(el.type || "")) ||
          el.isContentEditable
        ));
        var vv = window.visualViewport;
        var vvDiff = vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
        var winDiff = Math.max(0, baseH - (window.innerHeight || 0));
        var open = vvDiff > 120 || (isTxt && (vvDiff > 40 || winDiff > 120));
        document.documentElement.classList.toggle("adm-kb-open", open);
        document.documentElement.style.setProperty("--adm-kb-inset", (open && vvDiff > 40) ? (Math.round(vvDiff) + "px") : "0px");
      }
      if (window.visualViewport) {
        window.visualViewport.addEventListener("resize", syncAdmKb);
        window.visualViewport.addEventListener("scroll", syncAdmKb);
      }
      window.addEventListener("resize", syncAdmKb);
      document.addEventListener("focusin", function () { setTimeout(syncAdmKb, 120); });
      document.addEventListener("focusout", function () { setTimeout(syncAdmKb, 120); });
    })();

    document.querySelectorAll("[data-stat-jump]").forEach(function (card) {
      card.addEventListener("click", function () {
        var parts = (card.getAttribute("data-stat-jump") || "bookings:all").split(":");
        state.tab = parts[0] || "bookings";
        if (state.tab === "bookings" && parts[1]) state.statusFilter = parts[1];
        renderTab();
      });
    });

    var searchInp = document.getElementById("adm-search");
    if (searchInp) {
      searchInp.addEventListener("input", function () {
        state.search = searchInp.value;
        renderBookings();
      });
    }

    var vSearchInp = document.getElementById("adm-v-search");
    if (vSearchInp) {
      vSearchInp.addEventListener("input", function () {
        state.vSearch = vSearchInp.value;
        renderVehicles();
      });
    }

    var pSearchInp = document.getElementById("adm-p-search");
    if (pSearchInp) {
      pSearchInp.addEventListener("input", function () {
        state.pSearch = pSearchInp.value;
        renderPlaces();
      });
    }

    async function assignBookingDriver(client, bid, dName, dPhoneHint) {
      var dObj = null;
      if (dPhoneHint) {
        dObj = state.vehicles.find(function (x) { return cleanPhone10(x.phone) === cleanPhone10(dPhoneHint); }) || null;
      }
      if (!dObj && dName) {
        dObj = state.vehicles.find(function (x) { return x.driver === dName; }) || null;
      }
      var finalName = (dObj && dObj.driver) ? dObj.driver : (dName || "");
      var dPhone = dObj ? cleanPhone10(dObj.phone) : cleanPhone10(dPhoneHint || "");
      var aPayload = finalName
        ? { driver_name: finalName, driver_phone: dPhone, vehicle_id: dObj ? dObj.id : undefined, vehicle_model: dObj ? (dObj.model || "") : undefined }
        : { driver_name: "", driver_phone: "" };
      Object.keys(aPayload).forEach(function (k) { if (aPayload[k] === undefined) delete aPayload[k]; });
      var res2 = await client.from("bookings").update(aPayload).eq("id", bid).select();
      if (res2.error) return toast("Assign failed: " + res2.error.message, true);
      if (!res2.data || !res2.data.length) return toast("Supabase RLS blocked UPDATE on bookings!", true);
      var bItem = state.bookings.find(function (x) { return String(x.id) === String(bid); });
      if (bItem) Object.assign(bItem, res2.data[0]);
      renderBookings();
      return toast(finalName ? ("Driver allotted: " + finalName + " ✓") : "Driver unassigned");
    }

    document.addEventListener("change", async function (e) {
      var target = e.target;
      if (!target) return;
      var client = sb();
      if (!client) return;

      var bid = target.getAttribute("data-b-status");
      if (bid) {
        var res = await client.from("bookings").update({ status: target.value }).eq("id", bid).select();
        if (res.error) return toast("Status update failed: " + res.error.message, true);
        if (!res.data || !res.data.length) return toast("Supabase RLS blocked UPDATE on bookings!", true);
        var item = state.bookings.find(function (x) { return String(x.id) === String(bid); });
        if (item) item.status = target.value;
        if (target.value === "completed") loadAll();
        else { renderStats(); renderBookings(); }
        return toast("Booking #" + bid + " -> " + target.value);
      }

      var assignBid = target.getAttribute("data-b-assign");
      if (assignBid) {
        return assignBookingDriver(client, assignBid, target.value, "");
      }

      var photoVid = target.getAttribute("data-ve-photo-inp");
      if (photoVid && target.files && target.files[0]) {
        var pv = state.vehicles.find(function (x) { return String(x.id) === String(photoVid); });
        if (!pv) return;
        var f = target.files[0];
        var objUrl = URL.createObjectURL(f);
        var im = new Image();
        im.onload = async function () {
          try {
            var s = 120;
            var cv = document.createElement("canvas");
            cv.width = s; cv.height = s;
            var cx = cv.getContext("2d");
            var w = im.naturalWidth || im.width, h = im.naturalHeight || im.height;
            var ms = Math.min(w, h);
            cx.drawImage(im, Math.max(0, (w - ms) / 2), Math.max(0, (h - ms) / 2), ms, ms, 0, 0, s, s);
            URL.revokeObjectURL(objUrl);
            var dataUrl = cv.toDataURL("image/jpeg", 0.60);
            var nextLangs = buildUpdatedLangs(pv, { avatar: dataUrl });
            var pRes = await client.from("vehicles").update({ langs: nextLangs }).eq("id", pv.id).select();
            if (pRes.error) return toast("Photo save failed: " + pRes.error.message, true);
            if (!pRes.data || !pRes.data.length) return toast("Supabase RLS blocked UPDATE on vehicles!", true);
            pv.langs = nextLangs;
            renderVehicles();
            toast("Driver profile photo updated ✓");
          } catch (err) {
            URL.revokeObjectURL(objUrl);
            toast("Photo upload error", true);
          }
        };
        im.src = objUrl;
      }
    });

    document.addEventListener("click", async function (e) {
      var rawTarget = e.target;
      if (!rawTarget || !rawTarget.closest) return;
      var t = rawTarget.closest("[data-b-chip],[data-b-quick-allot],[data-b-quick],[data-b-fare-save],[data-b-del],[data-v-filter],[data-v-copylink],[data-v-setpin],[data-v-viewdoc],[data-v-viewall],[data-v-reqsave],[data-v-approve],[data-v-verify],[data-v-toggle],[data-v-save],[data-v-del],[data-ov-edit],[data-ov-del],[data-p-set-fare],[data-p-fix-km],[data-p-clear-ov],[data-p-save],[data-p-del],[data-k-save],[data-k-del],[data-r-save],[data-r-del]");
      if (!t) return;

      var qAllotBid = t.getAttribute("data-b-quick-allot");
      if (qAllotBid) {
        var clientAllot = sb();
        if (!clientAllot) return;
        return assignBookingDriver(clientAllot, qAllotBid, t.getAttribute("data-b-drv") || "", t.getAttribute("data-b-drvph") || "");
      }

      var vPin = t.getAttribute("data-v-setpin");
      if (vPin) {
        var pinV = state.vehicles.find(function (x) { return String(x.id) === String(vPin); });
        if (!pinV) return;
        if (window._openDriverPinModal) window._openDriverPinModal(pinV, false);
        return;
      }

      var vCopy = t.getAttribute("data-v-copylink");
      if (vCopy) {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(vCopy).then(function () {
            toast("Driver App link copied ✓");
          }).catch(function () {
            window.prompt("Copy Driver App Link:", vCopy);
          });
        } else {
          window.prompt("Copy Driver App Link:", vCopy);
        }
        return;
      }

      var bChip = t.getAttribute("data-b-chip");
      if (bChip) {
        state.statusFilter = bChip;
        return renderBookings();
      }

      var rSave = t.getAttribute("data-r-save");
      if (rSave !== null) {
        var idx = Number(rSave);
        var revObj = state.reviews[idx];
        var rClient = sb();
        if (revObj) {
          var rPayload = {
            name: document.querySelector('[data-re-name="' + idx + '"]').value.trim(),
            route: document.querySelector('[data-re-route="' + idx + '"]').value.trim(),
            rating: Number(document.querySelector('[data-re-rating="' + idx + '"]').value || 5),
            comment: document.querySelector('[data-re-comment="' + idx + '"]').value.trim()
          };
          if (revObj.id && rClient) {
            var rUpd = await rClient.from("reviews").update(rPayload).eq("id", revObj.id).select();
            if (rUpd.error) return toast("Review save failed: " + rUpd.error.message, true);
            if (!rUpd.data || !rUpd.data.length) return toast("Admin login required to edit live reviews!", true);
          }
          Object.assign(revObj, rPayload);
          saveReviews();
          toast("Review saved & live synced ✓");
        }
        return;
      }

      var rDel = t.getAttribute("data-r-del");
      if (rDel !== null && await admConfirm("Delete this review permanently?", { title: "Delete Review", okText: "Delete" })) {
        var dIdx = Number(rDel);
        var dRev = state.reviews[dIdx];
        var dClient = sb();
        if (dRev && dRev.id && dClient) {
          var rD = await dClient.from("reviews").delete().eq("id", dRev.id).select();
          if (rD.error) return toast("Delete failed: " + rD.error.message, true);
          if (!rD.data || !rD.data.length) return toast("Admin login required to delete live reviews!", true);
        }
        state.reviews.splice(dIdx, 1);
        saveReviews();
        renderReviews();
        return toast("Review deleted from live site");
      }

      var client = sb();
      if (!client) return;

      var bQuick = t.getAttribute("data-b-quick");
      if (bQuick) {
        var nextSt = t.getAttribute("data-b-next");
        var qRes = await client.from("bookings").update({ status: nextSt }).eq("id", bQuick).select();
        if (qRes.error) return toast("Update failed: " + qRes.error.message, true);
        if (!qRes.data || !qRes.data.length) return toast("Supabase RLS blocked UPDATE on bookings!", true);
        var qItem = state.bookings.find(function (x) { return String(x.id) === String(bQuick); });
        if (qItem) qItem.status = nextSt;
        if (nextSt === "completed") loadAll();
        else { renderStats(); renderBookings(); }
        return toast("Booking #" + bQuick + " -> " + nextSt + " ✓");
      }

      var fareBid = t.getAttribute("data-b-fare-save");
      if (fareBid) {
        var val = Number(document.querySelector('[data-b-fare-inp="' + fareBid + '"]').value || 0);
        var res = await client.from("bookings").update({ final_fare: val }).eq("id", fareBid).select();
        if (res.error) return toast("Fare save failed: " + res.error.message, true);
        if (!res.data || !res.data.length) return toast("Supabase RLS blocked UPDATE on bookings!", true);
        var item = state.bookings.find(function (x) { return String(x.id) === String(fareBid); });
        if (item) item.final_fare = val;
        renderStats();
        return toast("Final fare \u20B9" + val + " saved!");
      }

      var delBid = t.getAttribute("data-b-del");
      if (delBid && await admConfirm("Delete Booking #" + delBid + " permanently?", { title: "Delete Booking", okText: "Delete" })) {
        var res = await client.from("bookings").delete().eq("id", delBid).select();
        if (res.error) return toast("Delete failed: " + res.error.message, true);
        if (!res.data || !res.data.length) return toast("Supabase RLS blocked DELETE on bookings!", true);
        state.bookings = state.bookings.filter(function (x) { return String(x.id) !== String(delBid); });
        renderStats();
        return renderBookings();
      }

      var vf = t.getAttribute("data-v-filter");
      if (vf) {
        state.vFilter = vf;
        return renderVehicles();
      }

      var vVer = t.getAttribute("data-v-verify");
      if (vVer) {
        var nextBadge = t.getAttribute("data-v-verified") !== "1";
        var res = await client.from("vehicles").update({ badge: nextBadge }).eq("id", vVer).select();
        if (res.error) return toast("Badge update failed: " + res.error.message, true);
        if (!res.data || !res.data.length) return toast("Supabase RLS blocked UPDATE on vehicles!", true);
        var v = state.vehicles.find(function (x) { return String(x.id) === String(vVer); });
        if (v) v.badge = nextBadge;
        renderVehicles();
        return toast(nextBadge ? "Verified badge diya gaya ✓" : "Verified badge hataya gaya");
      }

      var vViewDoc = t.getAttribute("data-v-viewdoc");
      var vViewAll = t.getAttribute("data-v-viewall");
      if (vViewDoc || vViewAll) {
        var docVid = vViewDoc || vViewAll;
        var docV = state.vehicles.find(function (x) { return String(x.id) === String(docVid); });
        if (!docV) return;
        var docMeta = parseReqMeta(docV);
        if (!docMeta.docs) return toast("Is driver ke docs uploaded nahi hain", true);
        var modal = document.getElementById("adm-doc-modal");
        var bodyEl = document.getElementById("adm-doc-body");
        var footEl = document.getElementById("adm-doc-footer");
        var titleEl = document.getElementById("adm-doc-title");
        var subEl = document.getElementById("adm-doc-sub");
        if (!modal || !bodyEl) return;

        var labels = { selfie: "Driver Live Selfie", dl: "Driving License (DL)", rc: "Vehicle RC", aadhaar: "Aadhaar Card (Front)", aadhaar_back: "Aadhaar Card (Back)", car: "Vehicle Photo" };
        var keys = vViewDoc
          ? [t.getAttribute("data-doc-type")]
          : ["selfie", "dl", "rc", "aadhaar", "aadhaar_back", "car"].filter(function (k) { return Boolean(docMeta.docs[k]); });
        if (titleEl) titleEl.textContent = (docV.driver || "Driver") + " — KYC Documents";
        if (subEl) subEl.textContent = (docV.model || "") + (docMeta.dl_no ? " • DL: " + docMeta.dl_no : "");
        bodyEl.innerHTML = '<div style="grid-column:1/-1;padding:24px;text-align:center;color:#64748b;font-weight:700;">Generating secure 5-min Signed URL(s)...</div>';
        if (footEl) {
          footEl.innerHTML = docMeta.isReq
            ? '<button type="button" class="adm-btn-sm adm-btn-call" data-v-reqsave="' + esc(docV.id) + '" data-v-quick-st="reviewing">Mark Under Review</button>' +
              '<button type="button" class="adm-btn-sm adm-btn-wa" data-v-approve="' + esc(docV.id) + '">Approve &amp; Go Live ✓</button>'
            : '<span class="adm-badge adm-b-ok">Driver Already Live ✓</span>';
        }
        modal.style.display = "flex";

        if (!client.storage) {
          bodyEl.innerHTML = '<div style="grid-column:1/-1;padding:18px;background:#fef2f2;color:#b91c1c;border-radius:12px;font-weight:700;">Supabase Storage JS client unavailable.</div>';
          return;
        }

        var cardsHtml = [];
        for (var kIdx = 0; kIdx < keys.length; kIdx++) {
          var dk = keys[kIdx];
          var dPath = docMeta.docs[dk];
          if (!dPath) continue;
          var sRes = await client.storage.from("driver-docs").createSignedUrl(dPath, 300);
          if (sRes && sRes.data && sRes.data.signedUrl) {
            cardsHtml.push(
              '<div style="border:1px solid #e2e8f0;border-radius:14px;padding:10px;background:#f8fafc;">' +
                '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">' +
                  '<strong style="font-size:13px;color:#0f172a;">' + esc(labels[dk] || dk) + '</strong>' +
                  '<a href="' + esc(sRes.data.signedUrl) + '" target="_blank" rel="noopener" style="font-size:11.5px;font-weight:700;color:#2563eb;text-decoration:underline;">Open Full &nearr;</a>' +
                '</div>' +
                '<img src="' + esc(sRes.data.signedUrl) + '" alt="' + esc(labels[dk] || dk) + '" style="width:100%;max-height:260px;object-fit:contain;border-radius:10px;background:#ffffff;border:1px solid #e2e8f0;" />' +
              '</div>'
            );
          } else {
            var errMsg = (sRes && sRes.error && sRes.error.message) || "Access denied";
            cardsHtml.push(
              '<div style="border:1px solid #fecaca;border-radius:14px;padding:14px;background:#fef2f2;color:#b91c1c;font-size:12.5px;font-weight:700;">' +
                esc(labels[dk] || dk) + ': ' + esc(errMsg) +
              '</div>'
            );
          }
        }
        bodyEl.innerHTML = cardsHtml.join("") || '<div style="padding:16px;color:#64748b;">No documents found.</div>';
        return;
      }

      var vReqSave = t.getAttribute("data-v-reqsave");
      if (vReqSave) {
        var curV = state.vehicles.find(function (x) { return String(x.id) === String(vReqSave); }) || {};
        var oldMeta = parseReqMeta(curV);
        var quickSt = t.getAttribute("data-v-quick-st");
        var selEl = document.querySelector('[data-ve-reqst="' + vReqSave + '"]');
        var newSt = quickSt || (selEl ? selEl.value : "pending");
        var noteEl = document.querySelector('[data-ve-reqnote="' + vReqSave + '"]');
        var newNote = noteEl ? noteEl.value.trim() : (oldMeta.note || "");
        var isApp = newSt === "approved";
        var genPassReq = (isApp && !oldMeta.pin_hash) ? makeRandomPin() : "";
        var reqSalt = oldMeta.pin_salt || (genPassReq ? makeSalt() : "");
        var reqHash = oldMeta.pin_hash || (genPassReq ? await sha256Hex("bt_drv_pin_v1:" + reqSalt + ":" + genPassReq) : "");
        var reqPayload = {
          langs: (isApp ? "APPROVED:" : "REQ:") + JSON.stringify({
            st: newSt,
            area: oldMeta.area || "",
            note: newNote,
            dl_no: oldMeta.dl_no || "",
            duty: oldMeta.duty || undefined,
            pin_salt: reqSalt || undefined,
            pin_hash: reqHash || undefined,
            avatar: oldMeta.avatar || undefined,
            docs: oldMeta.docs || undefined
          }),
          available: isApp,
          badge: isApp
        };
        var res = await client.from("vehicles").update(reqPayload).eq("id", vReqSave).select();
        if (res.error) return toast("Status update failed: " + res.error.message, true);
        if (!res.data || !res.data.length) return toast("Supabase RLS blocked UPDATE on vehicles!", true);
        Object.assign(curV, reqPayload);
        var reqPh10 = cleanPhone10(curV.phone);
        if (genPassReq && reqPh10) saveSessionPin(reqPh10, genPassReq);
        renderStats();
        renderVehicles();
        if (quickSt && document.getElementById("adm-doc-modal")) {
          document.getElementById("adm-doc-modal").style.display = "none";
        }
        if (genPassReq && window._openDriverPinModal) {
          window._openDriverPinModal(curV, true, genPassReq);
        }
        return toast("Driver request status updated: " + newSt);
      }

      var vApp = t.getAttribute("data-v-approve");
      if (vApp) {
        var curV = state.vehicles.find(function (x) { return String(x.id) === String(vApp); }) || {};
        var oldMeta = parseReqMeta(curV);
        var noteEl = document.querySelector('[data-ve-reqnote="' + vApp + '"]');
        var appNote = noteEl ? noteEl.value.trim() : (oldMeta.note || "");
        var genPin = oldMeta.pin_hash ? "" : makeRandomPin();
        var appSalt = oldMeta.pin_salt || (genPin ? makeSalt() : "");
        var appHash = oldMeta.pin_hash || (genPin ? await sha256Hex("bt_drv_pin_v1:" + appSalt + ":" + genPin) : "");
        var appPayload = {
          langs: "APPROVED:" + JSON.stringify({
            st: "approved",
            area: oldMeta.area || "",
            note: appNote,
            dl_no: oldMeta.dl_no || "",
            duty: oldMeta.duty || "on",
            pin_salt: appSalt || undefined,
            pin_hash: appHash || undefined,
            avatar: oldMeta.avatar || undefined,
            docs: oldMeta.docs || undefined
          }),
          available: true,
          badge: true
        };
        var res = await client.from("vehicles").update(appPayload).eq("id", vApp).select();
        if (res.error) return toast("Approve failed: " + res.error.message, true);
        if (!res.data || !res.data.length) return toast("Supabase RLS blocked UPDATE on vehicles!", true);
        Object.assign(curV, appPayload);
        var appPh10 = cleanPhone10(curV.phone);
        if (genPin && appPh10) saveSessionPin(appPh10, genPin);
        renderStats();
        renderVehicles();
        if (document.getElementById("adm-doc-modal")) {
          document.getElementById("adm-doc-modal").style.display = "none";
        }
        if (window._openDriverPinModal) {
          window._openDriverPinModal(curV, true, genPin || (appPh10 ? state.sessionPins[appPh10] : ""));
        }
        return toast(genPin ? ("Approved ✓ Pass: " + genPin) : "Driver approved & live on site ✓");
      }

      var vTog = t.getAttribute("data-v-toggle");
      if (vTog) {
        var nextAvail = t.getAttribute("data-v-avail") !== "1";
        var res = await client.from("vehicles").update({ available: nextAvail }).eq("id", vTog).select();
        if (res.error) return toast("Update failed: " + res.error.message, true);
        if (!res.data || !res.data.length) return toast("Supabase RLS blocked UPDATE on vehicles!", true);
        var v = state.vehicles.find(function (x) { return String(x.id) === String(vTog); });
        if (v) v.available = nextAvail;
        renderStats();
        renderAutoBar();
        renderVehicles();
        return toast("Driver status updated");
      }

      var vSave = t.getAttribute("data-v-save");
      if (vSave) {
        var curV = state.vehicles.find(function (x) { return String(x.id) === String(vSave); });
        if (!curV) return;
        var driverName = document.querySelector('[data-ve-driver="' + vSave + '"]').value.trim();
        var rawPhone = document.querySelector('[data-ve-phone="' + vSave + '"]').value;
        var newPhone = cleanPhone10(rawPhone);
        var oldPhone = cleanPhone10(curV.phone);
        if (!driverName || driverName.length < 2) return toast("Driver ka naam kam se kam 2 letters ka daalein!", true);
        if (!/^[6-9]\d{9}$/.test(newPhone)) return toast("Valid 10-digit Indian mobile number daalein (6-9 se start)!", true);

        var dup = state.vehicles.find(function (x) {
          return String(x.id) !== String(vSave) && cleanPhone10(x.phone) === newPhone;
        });
        if (dup) {
          return toast("Ye number (" + newPhone + ") pehle se " + (dup.driver || "doosre driver") + " ke paas registered hai!", true);
        }

        var kycSel = (document.querySelector('[data-ve-kyc="' + vSave + '"]') || {}).value || "verified";
        var rawEditNote = (document.querySelector('[data-ve-note="' + vSave + '"]').value || "").trim();
        var defaultDocPrompt = "Documents needed \u2014 please submit your KYC documents to Admin Team.";
        var finalNote = kycSel === "action"
          ? ("ACTION_NEEDED: " + (rawEditNote || defaultDocPrompt))
          : (rawEditNote === defaultDocPrompt ? "" : rawEditNote);
        var nextLangs = buildUpdatedLangs(curV, {
          area: (document.querySelector('[data-ve-area="' + vSave + '"]').value || "").trim(),
          dl_no: (document.querySelector('[data-ve-dlno="' + vSave + '"]').value || "").trim().toUpperCase(),
          duty: document.querySelector('[data-ve-duty="' + vSave + '"]').value || "on",
          note: finalNote
        });

        var payload = {
          driver: driverName,
          phone: newPhone,
          model: document.querySelector('[data-ve-model="' + vSave + '"]').value.trim(),
          type: document.querySelector('[data-ve-type="' + vSave + '"]').value,
          year: Number(document.querySelector('[data-ve-year="' + vSave + '"]').value || 2023),
          seats: Number(document.querySelector('[data-ve-seats="' + vSave + '"]').value || 4),
          base_km: Number(document.querySelector('[data-ve-basekm="' + vSave + '"]').value || 0),
          ac_km: Number(document.querySelector('[data-ve-ackm="' + vSave + '"]').value || 0),
          rating: Number(document.querySelector('[data-ve-rating="' + vSave + '"]').value || 5.0),
          trips: Number(document.querySelector('[data-ve-trips="' + vSave + '"]').value || 0),
          badge: document.querySelector('[data-ve-badge="' + vSave + '"]').checked,
          has_ac: document.querySelector('[data-ve-ac="' + vSave + '"]').checked,
          langs: nextLangs
        };
        var res = await client.from("vehicles").update(payload).eq("id", vSave).select();
        if (res.error) return toast("Profile save failed: " + res.error.message, true);
        if (!res.data || !res.data.length) return toast("Supabase RLS blocked UPDATE on vehicles!", true);
        Object.assign(curV, res.data[0]);

        if (oldPhone && oldPhone !== newPhone) {
          if (state.sessionPins[oldPhone]) {
            state.sessionPins[newPhone] = state.sessionPins[oldPhone];
            delete state.sessionPins[oldPhone];
            saveSessionPins();
          }
          try {
            await client.from("bookings")
              .update({ driver_phone: newPhone, driver_name: driverName })
              .eq("vehicle_id", curV.id)
              .eq("driver_phone", oldPhone)
              .in("status", ["pending", "confirmed"]);
            state.bookings.forEach(function (bk) {
              if (String(bk.vehicle_id) === String(curV.id) && cleanPhone10(bk.driver_phone) === oldPhone && (bk.status === "pending" || bk.status === "confirmed")) {
                bk.driver_phone = newPhone;
                bk.driver_name = driverName;
              }
            });
          } catch (eUpd) {}
        }

        renderVehicles();
        renderBookings();
        return toast("Driver full profile & mobile saved ✓");
      }

      var vDel = t.getAttribute("data-v-del");
      if (vDel && await admConfirm("Remove Driver #" + vDel + " and all uploaded KYC documents?", { title: "Remove Driver", okText: "Remove" })) {
        var delV = state.vehicles.find(function (x) { return String(x.id) === String(vDel); });
        var delMeta = delV ? parseReqMeta(delV) : {};
        var res = await client.from("vehicles").delete().eq("id", vDel).select();
        if (res.error) return toast("Delete failed: " + res.error.message, true);
        if (!res.data || !res.data.length) return toast("Supabase RLS blocked DELETE on vehicles!", true);
        if (delMeta.docs && client.storage) {
          var paths = Object.keys(delMeta.docs).map(function (k) { return delMeta.docs[k]; }).filter(Boolean);
          if (paths.length) {
            try { await client.storage.from("driver-docs").remove(paths); } catch (err) {}
          }
        }
        state.vehicles = state.vehicles.filter(function (x) { return String(x.id) !== String(vDel); });
        if (state.autoQueue.indexOf(String(vDel)) !== -1) {
          state.autoQueue = state.autoQueue.filter(function (id) { return id !== String(vDel); });
          saveAutoQueueToSupabase("", null);
        }
        renderStats();
        renderAutoBar();
        return renderVehicles();
      }

      var pFixKm = t.getAttribute("data-p-fix-km");
      if (pFixKm) {
        var rKm = t.getAttribute("data-real-km") || "";
        var kmInp = document.querySelector('[data-pe-km="' + pFixKm + '"]');
        if (kmInp && rKm) {
          kmInp.value = rKm;
          toast("Set to " + rKm + " km — tap 'Save DB' to update Supabase", false);
        }
        return;
      }

      var pSetFare = t.getAttribute("data-p-set-fare");
      if (pSetFare) {
        switchPlacesSubtab("overrides");
        var hit = findOvEntry(loadFareConfig().route_overrides || {}, pSetFare);
        var sv = function (id, val) { var el = document.getElementById(id); if (el) el.value = val === undefined || val === null ? "" : String(val); };
        sv("adm-ov-name", (hit && hit.ov.label) || pSetFare);
        sv("adm-ov-cat", hit ? (hit.ov.cat || "") : "");
        sv("adm-ov-km", hit && hit.ov.km ? hit.ov.km : "");
        sv("adm-ov-dur", hit ? (hit.ov.dur || "") : "");
        sv("adm-ov-ow-min", hit && hit.ov.ow_min ? hit.ov.ow_min : "");
        sv("adm-ov-ow-max", hit && hit.ov.ow_max && hit.ov.ow_max !== hit.ov.ow_min ? hit.ov.ow_max : "");
        sv("adm-ov-rt-min", hit && hit.ov.rt_min ? hit.ov.rt_min : "");
        sv("adm-ov-rt-max", hit && hit.ov.rt_max && hit.ov.rt_max !== hit.ov.rt_min ? hit.ov.rt_max : "");
        updateOvLivePreview();
        var nmFocus = document.getElementById("adm-ov-ow-min") || document.getElementById("adm-ov-name");
        if (nmFocus) { nmFocus.scrollIntoView({ behavior: "smooth", block: "center" }); nmFocus.focus(); }
        return;
      }

      var ovEdit = t.getAttribute("data-ov-edit");
      if (ovEdit) {
        var curOv = (loadFareConfig().route_overrides || {})[ovEdit];
        if (!curOv) return;
        switchPlacesSubtab("overrides");
        var f = function (id, val) { var el = document.getElementById(id); if (el) el.value = val || ""; };
        f("adm-ov-name", curOv.label || ovEdit);
        f("adm-ov-cat", curOv.cat || "");
        f("adm-ov-km", curOv.km || "");
        f("adm-ov-dur", curOv.dur || "");
        f("adm-ov-ow-min", curOv.ow_min || "");
        f("adm-ov-ow-max", curOv.ow_max || "");
        f("adm-ov-rt-min", curOv.rt_min || "");
        f("adm-ov-rt-max", curOv.rt_max || "");
        updateOvLivePreview();
        var nmEl = document.getElementById("adm-ov-name");
        if (nmEl) { nmEl.scrollIntoView({ behavior: "smooth", block: "center" }); nmEl.focus(); }
        return;
      }

      var ovDel = t.getAttribute("data-ov-del");
      if (ovDel && await admConfirm("Remove custom fare/info override for this route?", { title: "Remove Override", okText: "Remove" })) {
        var cfgDel = loadFareConfig();
        if (cfgDel.route_overrides) delete cfgDel.route_overrides[ovDel];
        var savedDel = saveFareConfig(cfgDel);
        var okDel = await syncFareConfigToSupabase(savedDel);
        renderOverridesList();
        renderPlaces();
        updateFarePreview(savedDel);
        return toast(okDel ? "Override removed & pushed live ✓" : "Removed locally — check Supabase sync", !okDel);
      }

      var pClearOv = t.getAttribute("data-p-clear-ov");
      if (pClearOv && await admConfirm("Clear custom fare/category/time override for " + pClearOv + "?", { title: "Clear Custom Override", okText: "Clear" })) {
        var cfgClr = loadFareConfig();
        if (cfgClr.route_overrides) delete cfgClr.route_overrides[normKey(pClearOv)];
        var savedClr = saveFareConfig(cfgClr);
        var okClr = await syncFareConfigToSupabase(savedClr);
        renderOverridesList();
        renderPlaces();
        updateFarePreview(savedClr);
        return toast(okClr ? "Custom override cleared ✓" : "Cleared locally — check Supabase sync", !okClr);
      }

      var pSave = t.getAttribute("data-p-save");
      if (pSave) {
        var card = t.closest(".adm-card");
        if (!card) return;
        var oldName = card.getAttribute("data-old-name") || "";
        var nmInput = card.querySelector("[data-pe-name]");
        var kmInput = card.querySelector("[data-pe-km]");
        var durInput = card.querySelector("[data-pe-dur]");
        var catInput = card.querySelector("[data-pe-cat]");
        var owMinIn = card.querySelector("[data-pe-ow-min]");
        var owMaxIn = card.querySelector("[data-pe-ow-max]");
        var rtMinIn = card.querySelector("[data-pe-rt-min]");
        var rtMaxIn = card.querySelector("[data-pe-rt-max]");
        var pPayload = {
          name: (nmInput ? nmInput.value : "").trim(),
          km: Number((kmInput ? kmInput.value : 0) || 0)
        };
        if (!pPayload.name || !(pPayload.km > 0)) return toast("Enter valid place name and km", true);
        var res = await client.from("places").update(pPayload).eq("id", pSave).select();
        if (res.error) return toast("Place save failed: " + res.error.message, true);
        if (!res.data || !res.data.length) return toast("Supabase RLS blocked UPDATE on places!", true);
        var p = state.places.find(function (x) { return String(x.id || x.name) === String(pSave); });
        if (p) Object.assign(p, pPayload);

        var cfgP = loadFareConfig();
        var prevHit = findOvEntry(cfgP.route_overrides || {}, oldName || pPayload.name);
        var prevOv = prevHit ? prevHit.ov : {};
        var oldKey = prevHit ? prevHit.key : normKey(oldName);
        var newKey = ROUTE_ALIAS_TO_CANON[normKey(pPayload.name)] || normKey(pPayload.name);
        var hadOld = Boolean(prevHit);
        var nextOv = sanitizeOverrideObj({
          label: pPayload.name,
          cat: catInput ? catInput.value : (prevOv.cat || ""),
          dur: durInput ? durInput.value : (prevOv.dur || ""),
          km: prevOv.km || 0,
          ow_min: owMinIn ? owMinIn.value : (prevOv.ow_min || 0),
          ow_max: owMaxIn ? owMaxIn.value : (prevOv.ow_max || 0),
          rt_min: rtMinIn ? rtMinIn.value : (prevOv.rt_min || 0),
          rt_max: rtMaxIn ? rtMaxIn.value : (prevOv.rt_max || 0)
        }, pPayload.name);
        var ovChanged = Boolean(nextOv || hadOld);
        if (ovChanged) {
          if (!cfgP.route_overrides) cfgP.route_overrides = {};
          if (oldKey && oldKey !== newKey) delete cfgP.route_overrides[oldKey];
          if (nextOv) cfgP.route_overrides[newKey] = nextOv;
          else delete cfgP.route_overrides[newKey];
          var savedP = saveFareConfig(cfgP);
          var okOv = await syncFareConfigToSupabase(savedP);
          renderOverridesList();
          updateFarePreview(savedP);
          renderPlaces();
          return toast(okOv ? "Place & live fare settings saved ✓" : "Place saved, fare sync failed (check login)", !okOv);
        }
        renderPlaces();
        return toast("Place updated!");
      }

      var pDel = t.getAttribute("data-p-del");
      if (pDel && await admConfirm("Delete this destination / route?", { title: "Delete Place", okText: "Delete" })) {
        var cardDel = t.closest(".adm-card");
        var delName = cardDel ? (cardDel.getAttribute("data-old-name") || "") : "";
        var res = await client.from("places").delete().eq("id", pDel).select();
        if (res.error) return toast("Delete failed: " + res.error.message, true);
        if (!res.data || !res.data.length) return toast("Supabase RLS blocked DELETE on places!", true);
        state.places = state.places.filter(function (x) { return String(x.id || x.name) !== String(pDel); });
        var dk = normKey(delName);
        var cfgAfterDel = loadFareConfig();
        if (dk && cfgAfterDel.route_overrides && cfgAfterDel.route_overrides[dk]) {
          delete cfgAfterDel.route_overrides[dk];
          var savedAfterDel = saveFareConfig(cfgAfterDel);
          await syncFareConfigToSupabase(savedAfterDel);
          renderOverridesList();
          updateFarePreview(savedAfterDel);
        }
        return renderPlaces();
      }

      var kSave = t.getAttribute("data-k-save");
      if (kSave) {
        var kPopEl = document.querySelector('[data-ke-pop="' + kSave + '"]');
        var kRouteEl = document.querySelector('[data-ke-route="' + kSave + '"]');
        var kHoursEl = document.querySelector('[data-ke-hours="' + kSave + '"]');
        var kPayload = {
          name: document.querySelector('[data-ke-name="' + kSave + '"]').value.trim(),
          route: kRouteEl ? kRouteEl.value.trim() : "",
          km: Number(document.querySelector('[data-ke-km="' + kSave + '"]').value || 0),
          hours: kHoursEl ? kHoursEl.value.trim() : "",
          popular: Boolean(kPopEl && kPopEl.checked)
        };
        if (!kPayload.name || !(kPayload.km > 0)) return toast("Enter valid package name and km", true);
        var res = await client.from("packages").update(kPayload).eq("id", kSave).select();
        if (res.error) return toast("Package save failed: " + res.error.message, true);
        if (!res.data || !res.data.length) return toast("Supabase RLS blocked UPDATE on packages!", true);
        var k = state.packages.find(function (x) { return String(x.id) === String(kSave); });
        if (k) Object.assign(k, kPayload);
        renderPackages();
        return toast("Package updated live ✓");
      }

      var kDel = t.getAttribute("data-k-del");
      if (kDel && await admConfirm("Delete this tour package?", { title: "Delete Package", okText: "Delete" })) {
        var res = await client.from("packages").delete().eq("id", kDel).select();
        if (res.error) return toast("Delete failed: " + res.error.message, true);
        if (!res.data || !res.data.length) return toast("Supabase RLS blocked DELETE on packages!", true);
        state.packages = state.packages.filter(function (x) { return String(x.id) !== String(kDel); });
        return renderPackages();
      }
    });

    var addV = document.getElementById("adm-add-vehicle");
    if (addV) {
      addV.addEventListener("submit", async function (e) {
        e.preventDefault();
        var client = sb();
        if (!client) return;
        var addPh10 = cleanPhone10(document.getElementById("v-phone") ? document.getElementById("v-phone").value : "");
        var manPin = makeRandomPin();
        var manSalt = makeSalt();
        var manHash = await sha256Hex("bt_drv_pin_v1:" + manSalt + ":" + manPin);
        var payload = {
          driver: document.getElementById("v-driver").value.trim(),
          phone: addPh10 || "8094006019",
          model: document.getElementById("v-model").value.trim(),
          year: new Date().getFullYear(),
          type: document.getElementById("v-type").value,
          seats: Number(document.getElementById("v-seats").value || 4),
          base_km: 12,
          ac_km: 14,
          langs: "APPROVED:" + JSON.stringify({ st: "approved", area: "Bandikui", duty: "on", pin_salt: manSalt, pin_hash: manHash }),
          has_ac: document.getElementById("v-ac").checked,
          available: true,
          rating: 5.0,
          trips: 0,
          badge: true
        };
        var res = await client.from("vehicles").insert([payload]).select();
        if (res.error) return toast("Add driver failed: " + res.error.message, true);
        var createdDrv = (res.data && res.data[0]) || payload;
        state.vehicles.push(createdDrv);
        if (addPh10) saveSessionPin(addPh10, manPin);
        addV.reset();
        renderStats();
        renderVehicles();
        if (window._openDriverPinModal) window._openDriverPinModal(createdDrv, true, manPin);
        toast("Driver added! Password: " + manPin);
      });
    }

    var addP = document.getElementById("adm-add-place");
    if (addP) {
      addP.addEventListener("submit", async function (e) {
        e.preventDefault();
        var client = sb();
        if (!client) return;
        var pName = document.getElementById("p-name").value.trim();
        var pKm = Number(document.getElementById("p-km").value || 0);
        if (!pName || !(pKm > 0)) return toast("Enter valid place name and distance", true);
        var payload = { name: pName, km: pKm };
        var res = await client.from("places").insert([payload]).select();
        if (res.error) return toast("Add place failed: " + res.error.message, true);
        if (res.data && res.data[0]) state.places.push(res.data[0]);

        var newOv = sanitizeOverrideObj({
          label: pName,
          cat: (document.getElementById("p-cat") || {}).value || "",
          dur: (document.getElementById("p-dur") || {}).value || "",
          ow_min: (document.getElementById("p-ow-min") || {}).value || 0,
          ow_max: (document.getElementById("p-ow-max") || {}).value || 0,
          rt_min: (document.getElementById("p-rt-min") || {}).value || 0,
          rt_max: (document.getElementById("p-rt-max") || {}).value || 0
        }, pName);
        var syncedOv = true;
        if (newOv) {
          var cfgNew = loadFareConfig();
          if (!cfgNew.route_overrides) cfgNew.route_overrides = {};
          cfgNew.route_overrides[normKey(pName)] = newOv;
          var savedNew = saveFareConfig(cfgNew);
          syncedOv = await syncFareConfigToSupabase(savedNew);
          renderOverridesList();
          updateFarePreview(savedNew);
        }
        addP.reset();
        renderPlaces();
        toast(newOv ? (syncedOv ? "Place + live override added ✓" : "Place added, override sync failed") : "Place added & synced live ✓", newOv && !syncedOv);
      });
    }

    var addK = document.getElementById("adm-add-package");
    if (addK) {
      addK.addEventListener("submit", async function (e) {
        e.preventDefault();
        var client = sb();
        if (!client) return;
        var kName = (document.getElementById("k-name") || {}).value || "";
        var kRoute = (document.getElementById("k-route") || {}).value || "";
        var kKm = Number((document.getElementById("k-km") || {}).value || 0);
        var kHours = (document.getElementById("k-hours") || {}).value || "";
        var kPop = Boolean((document.getElementById("k-popular") || {}).checked);
        kName = kName.trim();
        kRoute = kRoute.trim();
        kHours = kHours.trim();
        if (!kName || !kRoute || !(kKm > 0)) return toast("Enter package name, route, and total km", true);
        var payload = {
          name: kName,
          route: kRoute,
          km: kKm,
          hours: kHours || "4–5 hrs",
          popular: kPop
        };
        var res = await client.from("packages").insert([payload]).select();
        if (res.error) return toast("Add package failed: " + res.error.message, true);
        if (!res.data || !res.data.length) return toast("Supabase RLS blocked INSERT on packages!", true);
        state.packages.push(res.data[0]);
        addK.reset();
        renderPackages();
        toast("Package added & live ✓");
      });
    }

    var addR = document.getElementById("adm-add-review");
    if (addR) {
      addR.addEventListener("submit", async function (e) {
        e.preventDefault();
        var client = sb();
        var payload = {
          name: document.getElementById("r-name").value.trim(),
          route: document.getElementById("r-route").value.trim(),
          rating: Number(document.getElementById("r-rating").value || 5),
          comment: document.getElementById("r-comment").value.trim()
        };
        if (client) {
          var rIns = await client.from("reviews").insert([payload]).select();
          if (rIns.error) return toast("Add review failed: " + rIns.error.message, true);
          if (!rIns.data || !rIns.data.length) return toast("Admin Supabase Auth login required to add reviews!", true);
          state.reviews.unshift(rIns.data[0]);
        } else {
          state.reviews.unshift(payload);
        }
        saveReviews();
        addR.reset();
        renderReviews();
        toast("Review published live on site ✓");
      });
    }

    var deferredAdminPrompt = null;
    var admInstallBtn = document.getElementById("adm-install-btn");
    var isStandaloneAdm = (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || window.navigator.standalone === true;
    if (admInstallBtn && isStandaloneAdm) admInstallBtn.style.display = "none";

    window.addEventListener("beforeinstallprompt", function (ev) {
      ev.preventDefault();
      deferredAdminPrompt = ev;
      if (admInstallBtn) admInstallBtn.style.display = "inline-flex";
    });
    window.addEventListener("appinstalled", function () {
      deferredAdminPrompt = null;
      if (admInstallBtn) admInstallBtn.style.display = "none";
      toast("BT Admin App installed ✓");
    });
    if (admInstallBtn) {
      admInstallBtn.addEventListener("click", async function () {
        if (deferredAdminPrompt) {
          deferredAdminPrompt.prompt();
          try { await deferredAdminPrompt.userChoice; } catch (err) {}
          deferredAdminPrompt = null;
          return;
        }
        toast("Chrome Menu (⋮) -> 'Install app' / 'Add to Home screen' tap karein (purana app ho to uninstall karke install karein)");
      });
    }
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("./sw.js", { scope: "./", updateViaCache: "none" }).then(function (reg) {
        if (reg && reg.update) reg.update().catch(function () {});
      }).catch(function () {});
    }

    applyCeoUi(false);

    var ceoModal = document.getElementById("adm-ceo-modal");
    var ceoClose = document.getElementById("adm-ceo-close");
    function openCeoModal() {
      applyCeoUi(false);
      var liveFleet = state.vehicles.filter(function (v) { return !parseReqMeta(v).isReq; });
      var verFleet = liveFleet.filter(function (v) { return v.badge === true || /verified|true/i.test(String(v.badge || "")); });
      var ceoRev = 0;
      state.bookings.forEach(function (b) {
        if (String(b.status || "").toLowerCase() === "completed") {
          ceoRev += Number(b.final_fare || b.fare || b.estimated_fare || 0) || 0;
        }
      });
      var sf = document.getElementById("ceo-stat-fleet");
      var sv = document.getElementById("ceo-stat-ver");
      var sr = document.getElementById("ceo-stat-rev");
      if (sf) sf.textContent = String(liveFleet.length);
      if (sv) sv.textContent = String(verFleet.length);
      if (sr) sr.textContent = "\u20B9" + ceoRev.toLocaleString("en-IN");
      if (ceoModal) ceoModal.style.display = "flex";
    }
    var ceoTrig1 = document.getElementById("adm-ceo-trigger");
    var ceoTrig2 = document.getElementById("adm-sb-ceo-card");
    if (ceoTrig1) ceoTrig1.addEventListener("click", openCeoModal);
    if (ceoTrig2) ceoTrig2.addEventListener("click", openCeoModal);
    if (ceoClose && ceoModal) {
      ceoClose.addEventListener("click", function () { ceoModal.style.display = "none"; });
      ceoModal.addEventListener("click", function (ev) { if (ev.target === ceoModal) ceoModal.style.display = "none"; });
    }
    var ceoFile = document.getElementById("adm-ceo-file");
    if (ceoFile) {
      ceoFile.addEventListener("change", function () {
        var f = ceoFile.files && ceoFile.files[0];
        if (!f) return;
        var objU = URL.createObjectURL(f);
        var im = new Image();
        im.onload = async function () {
          try {
            var s = 180;
            var cv = document.createElement("canvas");
            cv.width = s; cv.height = s;
            var cx = cv.getContext("2d");
            var w = im.naturalWidth || im.width, h = im.naturalHeight || im.height;
            var ms = Math.min(w, h);
            cx.drawImage(im, Math.max(0, (w - ms) / 2), Math.max(0, (h - ms) / 2), ms, ms, 0, 0, s, s);
            URL.revokeObjectURL(objU);
            var prof = loadCeoProfile();
            var typedNm = (document.getElementById("adm-ceo-name-inp") && document.getElementById("adm-ceo-name-inp").value || "").trim();
            var typedRl = (document.getElementById("adm-ceo-title-inp") && document.getElementById("adm-ceo-title-inp").value || "").trim();
            if (typedNm) prof.name = typedNm;
            if (typedRl) prof.role = typedRl;
            prof.avatar = cv.toDataURL("image/jpeg", 0.78);
            saveCeoProfile(prof);
            applyCeoUi(true);
            var synced = await syncCeoProfileToSupabase(prof);
            toast(synced ? "CEO Photo live synced across site ✓" : "Saved locally — Supabase Admin Auth required to sync live", !synced);
          } catch (err) { URL.revokeObjectURL(objU); }
        };
        im.src = objU;
      });
    }
    var ceoForm = document.getElementById("adm-ceo-form");
    if (ceoForm) {
      ceoForm.addEventListener("submit", async function (ev) {
        ev.preventDefault();
        var prof = loadCeoProfile();
        prof.name = (document.getElementById("adm-ceo-name-inp").value || "").trim() || "Nitin Sharma";
        prof.role = (document.getElementById("adm-ceo-title-inp").value || "").trim() || "Founder & CEO";
        saveCeoProfile(prof);
        applyCeoUi(false);
        var saveBtn = ceoForm.querySelector('button[type="submit"]');
        if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = "Syncing Live..."; }
        var synced = await syncCeoProfileToSupabase(prof);
        if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = "Save CEO Profile \u2192"; }
        if (ceoModal) ceoModal.style.display = "none";
        toast(synced ? "CEO Profile live synced across all devices & website ✓" : "Saved locally — login via Supabase Auth to sync live", !synced);
      });
    }

    var fareForm = document.getElementById("adm-fare-form");
    var fareResetBtn = document.getElementById("adm-fare-reset");
    var fareStatus = document.getElementById("adm-fare-status");
    var ovForm = document.getElementById("adm-ov-form");
    var ovClearBtn = document.getElementById("adm-ov-clear");
    applyFareConfigUi(loadFareConfig());
    fetch("../routes-list.json?v=12.3").then(function (r) { return r.ok ? r.json() : []; }).then(function (arr) {
      if (Array.isArray(arr)) {
        staticRouteNames = arr.map(function (x) { return x && x.name ? String(x.name) : ""; }).filter(Boolean);
        arr.forEach(function (x) {
          if (x && x.name && Number(x.km) > 0) {
            staticRouteMeta[normKey(x.name)] = { name: String(x.name), km: Number(x.km), dur: String(x.time || "") };
          }
        });
        populateRoutesDatalist();
        updateOvLivePreview();
      }
    }).catch(function () {});
    ["adm-ov-name", "adm-ov-km", "adm-ov-ow-min", "adm-ov-ow-max", "adm-ov-rt-min", "adm-ov-rt-max"].forEach(function (fid) {
      var el = document.getElementById(fid);
      if (el) el.addEventListener("input", updateOvLivePreview);
    });
    document.querySelectorAll("[data-p-subtab]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        switchPlacesSubtab(btn.getAttribute("data-p-subtab"));
      });
    });
    document.querySelectorAll("[data-ov-pick]").forEach(function (chip) {
      chip.addEventListener("click", function () {
        var nm = chip.getAttribute("data-ov-pick") || "";
        var cur = findOvEntry(loadFareConfig().route_overrides || {}, nm);
        var setVal = function (id, val) { var el = document.getElementById(id); if (el) el.value = val === undefined || val === null ? "" : String(val); };
        setVal("adm-ov-name", (cur && cur.ov.label) || nm);
        setVal("adm-ov-cat", cur ? (cur.ov.cat || "") : "");
        setVal("adm-ov-km", cur && cur.ov.km ? cur.ov.km : "");
        setVal("adm-ov-dur", cur ? (cur.ov.dur || "") : "");
        setVal("adm-ov-ow-min", cur && cur.ov.ow_min ? cur.ov.ow_min : "");
        setVal("adm-ov-ow-max", cur && cur.ov.ow_max && cur.ov.ow_max !== cur.ov.ow_min ? cur.ov.ow_max : "");
        setVal("adm-ov-rt-min", cur && cur.ov.rt_min ? cur.ov.rt_min : "");
        setVal("adm-ov-rt-max", cur && cur.ov.rt_max && cur.ov.rt_max !== cur.ov.rt_min ? cur.ov.rt_max : "");
        updateOvLivePreview();
        var owEl = document.getElementById("adm-ov-ow-min");
        if (owEl) owEl.focus();
      });
    });
    ["adm-fare-min", "adm-fare-max", "adm-fare-buf", "adm-fare-floor", "adm-cm-other", "adm-cm-hatchback", "adm-cm-sedan", "adm-cm-suv", "adm-cm-tempo"].forEach(function (fid) {
      var el = document.getElementById(fid);
      if (el) el.addEventListener("input", function () { updateFarePreview(); });
    });
    async function commitFareConfig(rawCfg, isReset) {
      if (!isFinite(rawCfg.min_rate) || rawCfg.min_rate <= 0 || rawCfg.min_rate > 500) {
        toast("Min Rate must be between 1 and 500", true); return;
      }
      if (!isFinite(rawCfg.max_rate) || rawCfg.max_rate < rawCfg.min_rate || rawCfg.max_rate > 500) {
        toast("Max Rate must be >= Min Rate (max 500)", true); return;
      }
      if (!isFinite(rawCfg.return_buf) || rawCfg.return_buf < 0 || !isFinite(rawCfg.min_fare) || rawCfg.min_fare < 0) {
        toast("Buffer and minimum floor cannot be negative", true); return;
      }
      if (isReset) {
        var existing = loadFareConfig();
        rawCfg = Object.assign({}, DEFAULT_FARE_CFG, {
          taxi_mults: Object.assign({}, DEFAULT_TAXI_MULTS),
          route_overrides: existing.route_overrides || {}
        });
      }
      var clean = saveFareConfig(rawCfg);
      applyFareConfigUi(clean);
      renderPlaces();
      var saveBtn = document.getElementById("adm-fare-save");
      if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = "Pushing Live..."; }
      var synced = await syncFareConfigToSupabase(clean);
      if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = "Save & Push Live \u2192"; }
      if (fareStatus) fareStatus.textContent = synced ? "Live across website ✓" : "Saved locally only (Supabase sync failed)";
      toast(
        synced
          ? (isReset ? "Reset to default (35\u201340 + default multipliers) & pushed live \u2713" : "Fare formula & taxi multipliers pushed live \u2713")
          : "Saved locally \u2014 check Supabase login/connection to push live",
        !synced
      );
    }
    if (fareForm) {
      fareForm.addEventListener("submit", async function (ev) {
        ev.preventDefault();
        await commitFareConfig(readFareInputs(), false);
      });
    }
    if (fareResetBtn) {
      fareResetBtn.addEventListener("click", async function () {
        await commitFareConfig(DEFAULT_FARE_CFG, true);
      });
    }
    if (ovForm) {
      ovForm.addEventListener("submit", async function (ev) {
        ev.preventDefault();
        var nm = (document.getElementById("adm-ov-name") || {}).value || "";
        nm = nm.trim();
        var k = ROUTE_ALIAS_TO_CANON[normKey(nm)] || normKey(nm);
        if (!nm || !k) return toast("Enter a route / destination name", true);
        var cleanOv = sanitizeOverrideObj({
          label: nm,
          cat: (document.getElementById("adm-ov-cat") || {}).value || "",
          km: (document.getElementById("adm-ov-km") || {}).value || 0,
          dur: (document.getElementById("adm-ov-dur") || {}).value || "",
          ow_min: (document.getElementById("adm-ov-ow-min") || {}).value || 0,
          ow_max: (document.getElementById("adm-ov-ow-max") || {}).value || 0,
          rt_min: (document.getElementById("adm-ov-rt-min") || {}).value || 0,
          rt_max: (document.getElementById("adm-ov-rt-max") || {}).value || 0
        }, nm);
        if (!cleanOv) return toast("Enter distance (km), category, travel time, or at least one fare override (\u20B950+)", true);
        var cfgOv = loadFareConfig();
        if (!cfgOv.route_overrides) cfgOv.route_overrides = {};
        // Remove any old alias duplicate key under the same canonical group
        var grp = ROUTE_ALIAS_TO_CANON[k];
        if (grp && ROUTE_OVERRIDE_ALIASES[grp]) {
          ROUTE_OVERRIDE_ALIASES[grp].forEach(function (aliasK) {
            if (aliasK !== k && cfgOv.route_overrides[aliasK]) delete cfgOv.route_overrides[aliasK];
          });
        }
        cfgOv.route_overrides[k] = cleanOv;
        var savedOv = saveFareConfig(cfgOv);
        var btnOv = document.getElementById("adm-ov-save");
        if (btnOv) { btnOv.disabled = true; btnOv.textContent = "Pushing Live..."; }
        var okOv = await syncFareConfigToSupabase(savedOv);
        if (btnOv) { btnOv.disabled = false; btnOv.textContent = "Save & Push Live Everywhere \u2192"; }
        renderOverridesList();
        renderPlaces();
        updateFarePreview(savedOv);
        ovForm.reset();
        updateOvLivePreview();
        toast(okOv ? ("Custom fare live across site for " + nm + " \u2713") : "Saved locally \u2014 check Supabase login", !okOv);
      });
    }
    if (ovClearBtn && ovForm) {
      ovClearBtn.addEventListener("click", function () { ovForm.reset(); updateOvLivePreview(); });
    }

    var pinModal = document.getElementById("adm-pin-modal");
    var pinClose = document.getElementById("adm-pin-close");
    var pinForm = document.getElementById("adm-pin-form");
    var pinInp = document.getElementById("adm-pin-inp");
    var pinRand = document.getElementById("adm-pin-rand");
    var pinResBox = document.getElementById("adm-pin-result");
    var pinSummary = document.getElementById("adm-pin-summary");
    var pinCopyBtn = document.getElementById("adm-pin-copy");
    var pinWaBtn = document.getElementById("adm-pin-wa");
    var activePinDriver = null;
    var activeShareText = "";

    function showPinReadyCard(v, passPlain) {
      var ph10 = cleanPhone10(v && v.phone);
      var appUrl = ph10 ? getDriverAppUrl(ph10) : "";
      var txt = "Bandikui Taxi BT Driver Login\n" +
        "Driver: " + ((v && v.driver) || "Partner") + "\n" +
        "Login ID (Mobile): " + ph10 + "\n" +
        "Password: " + passPlain + "\n" +
        "App Link: " + appUrl;
      activeShareText = txt;
      if (pinSummary) pinSummary.textContent = "Login ID: " + ph10 + " | Password: " + passPlain + " | App: " + appUrl;
      if (pinWaBtn && ph10) {
        pinWaBtn.href = "https://wa.me/91" + ph10 + "?text=" + encodeURIComponent(
          "Namaste " + ((v && v.driver) || "Driver") + " ji! Aapka Bandikui Taxi Driver App ready hai.\n" +
          "Login ID (Mobile): " + ph10 + "\n" +
          "Password: " + passPlain + "\n" +
          "BT Driver App: " + appUrl
        );
      }
      if (pinResBox) pinResBox.style.display = "block";
    }

    window._openDriverPinModal = function (v, alreadySaved, knownPass) {
      if (!pinModal || !v) return;
      activePinDriver = v;
      var ph10 = cleanPhone10(v.phone);
      var dn = document.getElementById("adm-pin-drv-name");
      var dp = document.getElementById("adm-pin-phone");
      if (dn) dn.textContent = v.driver || "Driver";
      if (dp) dp.textContent = ph10 ? ("+91 " + ph10) : "-";
      var defPass = knownPass || (ph10 ? state.sessionPins[ph10] : "") || makeRandomPin();
      if (pinInp) pinInp.value = defPass;
      if (alreadySaved && knownPass) {
        showPinReadyCard(v, knownPass);
      } else if (pinResBox) {
        pinResBox.style.display = "none";
      }
      pinModal.style.display = "flex";
    };

    if (pinClose && pinModal) {
      pinClose.addEventListener("click", function () { pinModal.style.display = "none"; });
      pinModal.addEventListener("click", function (ev) { if (ev.target === pinModal) pinModal.style.display = "none"; });
    }
    if (pinRand && pinInp) {
      pinRand.addEventListener("click", function () { pinInp.value = makeRandomPin(); });
    }
    if (pinCopyBtn) {
      pinCopyBtn.addEventListener("click", function () {
        if (!activeShareText) return;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(activeShareText).then(function () { toast("Login ID & Password copied ✓"); });
        }
      });
    }
    if (pinForm) {
      pinForm.addEventListener("submit", async function (ev) {
        ev.preventDefault();
        if (!activePinDriver) return;
        var client = sb();
        if (!client) return;
        var cleanPass = String(pinInp ? pinInp.value : "").trim();
        if (cleanPass.length < 4) return toast("Password kam se kam 4 characters ka rakhein!", true);
        var btn = document.getElementById("adm-pin-save-btn");
        if (btn) { btn.disabled = true; btn.textContent = "Saving..."; }
        try {
          var pSalt = makeSalt();
          var pHash = await sha256Hex("bt_drv_pin_v1:" + pSalt + ":" + cleanPass);
          var pMeta = parseReqMeta(activePinDriver);
          var newLangs = "APPROVED:" + JSON.stringify({
            st: "approved",
            area: pMeta.area || (pMeta.hasMeta ? "" : String(activePinDriver.langs || "")),
            note: pMeta.note || "",
            dl_no: pMeta.dl_no || "",
            duty: pMeta.duty || "on",
            pin_salt: pSalt,
            pin_hash: pHash,
            avatar: pMeta.avatar || undefined,
            docs: pMeta.docs || undefined
          });
          var pRes = await client.from("vehicles").update({ langs: newLangs }).eq("id", activePinDriver.id).select();
          if (pRes.error) return toast("Password save failed: " + pRes.error.message, true);
          if (!pRes.data || !pRes.data.length) return toast("Supabase RLS blocked UPDATE on vehicles!", true);
          activePinDriver.langs = newLangs;
          var ph10 = cleanPhone10(activePinDriver.phone);
          if (ph10) saveSessionPin(ph10, cleanPass);
          renderVehicles();
          showPinReadyCard(activePinDriver, cleanPass);
          toast("Driver Password set: " + cleanPass + " ✓");
        } finally {
          if (btn) { btn.disabled = false; btn.textContent = "Save Password & Activate \u2192"; }
        }
      });
    }

    // --- GitHub Static Route Page CMS (assets/img + routes/*.html + routes-list.json + sitemap.xml) ---
    (function initRoutePagesCms() {
      var GH_OWNER = "bandikuitaxi";
      var GH_REPO = "Bandikui-Taxi";
      var GH_BRANCH = "main";
      var GH_TOKEN_KEY = "bt_gh_token_v1";
      var BASE_SITE_URL = "https://bandikuitaxi.github.io/Bandikui-Taxi";
      var LIVE_CSS_VER = "19.8";
      var LIVE_DATA_VER = "12.5";
      var LIVE_JS_VER = "20.8";
      var DEFAULT_PICKUP_LINE = "Pickup points: Bandikui Railway Station Exit Gate PF 1, Bus Stand, Agra Phatak, Baswa Road, Sikandra Road, nearby hotels & marriage gardens.";

      var rpCatalog = [];
      var rpLoaded = false;
      var rpEditingSlug = "";
      var rpPendingImg = null;
      var rpCurrentImg = "dest-village.jpg";
      var rpSearchTerm = "";
      var cfMode = "checking"; // "checking" | "ready" | "needs_secret" | "unavailable"

      function getGhToken() {
        try { return String(localStorage.getItem(GH_TOKEN_KEY) || "").trim(); } catch (e) { return ""; }
      }
      async function getSbJwt() {
        var client = sb();
        if (!client || !client.auth || !client.auth.getSession) return "";
        try {
          var sr = await client.auth.getSession();
          return (sr && sr.data && sr.data.session && sr.data.session.access_token) || "";
        } catch (e) { return ""; }
      }
      async function checkCfStatus() {
        var jwt = await getSbJwt();
        if (!jwt) { cfMode = "unavailable"; renderGhPill(); return false; }
        try {
          var r = await fetch("../api/publish-route?action=status", {
            headers: { Authorization: "Bearer " + jwt },
            cache: "no-store"
          });
          if (r.status === 404) { cfMode = "unavailable"; renderGhPill(); return false; }
          var d = await r.json().catch(function () { return null; });
          if (r.ok && d && d.configured === true) {
            cfMode = "ready";
            renderGhPill(d.error || "");
            return true;
          }
          if (d && d.configured === false) {
            cfMode = "needs_secret";
            renderGhPill(d.error || "");
            return false;
          }
          cfMode = "needs_secret";
          renderGhPill((d && d.error) || ("HTTP " + r.status));
          return false;
        } catch (e) {
          cfMode = "unavailable";
          renderGhPill();
          return false;
        }
      }
      async function cfReadFile(path) {
        var jwt = await getSbJwt();
        if (!jwt) return { ok: false, err: "Admin login required" };
        try {
          var r = await fetch("../api/publish-route?action=file&path=" + encodeURIComponent(path), {
            headers: { Authorization: "Bearer " + jwt },
            cache: "no-store"
          });
          var d = await r.json().catch(function () { return null; });
          if (!r.ok || !d || !d.ok) return { ok: false, err: (d && d.error) || ("HTTP " + r.status) };
          return { ok: true, missing: Boolean(d.missing), text: d.text || "" };
        } catch (e) {
          return { ok: false, err: "Network error" };
        }
      }
      function utf8ToB64(str) {
        var bytes = new TextEncoder().encode(String(str || ""));
        var bin = "";
        for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
        return btoa(bin);
      }
      function b64ToUtf8(b64) {
        var bin = atob(String(b64 || "").replace(/\s/g, ""));
        var bytes = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return new TextDecoder("utf-8").decode(bytes);
      }
      function slugifyRoute(s) {
        return String(s || "").toLowerCase().trim()
          .replace(/&/g, " and ")
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "")
          .slice(0, 60);
      }
      function fmtInrRange(lo, hi) {
        lo = Math.round(Number(lo) || 0);
        hi = Math.round(Number(hi) || lo);
        if (lo === hi) return "\u20B9" + hi.toLocaleString("en-IN");
        return "\u20B9" + lo.toLocaleString("en-IN") + " \u2013 \u20B9" + hi.toLocaleString("en-IN");
      }
      function renderGhPill(detailMsg) {
        var pill = document.getElementById("adm-gh-pill");
        var tokInp = document.getElementById("adm-gh-token-inp");
        var noteEl = document.getElementById("adm-cf-mode-note");
        var hasTok = Boolean(getGhToken());
        if (pill) {
          if (cfMode === "ready") {
            pill.textContent = "Cloudflare Ready \u2713";
            pill.style.background = "#dcfce7"; pill.style.color = "#166534"; pill.style.borderColor = "#86efac";
          } else if (cfMode === "needs_secret") {
            pill.textContent = "Add GITHUB_TOKEN";
            pill.style.background = "#fef3c7"; pill.style.color = "#92400e"; pill.style.borderColor = "#fcd34d";
          } else if (hasTok) {
            pill.textContent = "Token Ready \u2713";
            pill.style.background = "#dcfce7"; pill.style.color = "#166534"; pill.style.borderColor = "#86efac";
          } else if (cfMode === "checking") {
            pill.textContent = "Checking...";
            pill.style.background = "#f1f5f9"; pill.style.color = "#475569"; pill.style.borderColor = "#cbd5e1";
          } else {
            pill.textContent = "Not Set";
            pill.style.background = "#fef3c7"; pill.style.color = "#92400e"; pill.style.borderColor = "#fcd34d";
          }
        }
        if (noteEl) {
          if (cfMode === "ready") {
            noteEl.style.display = "block";
            noteEl.style.background = "#f0fdf4"; noteEl.style.borderColor = "#bbf7d0"; noteEl.style.color = "#166534";
            noteEl.innerHTML = "<strong>Cloudflare Auto-Publish ON &#10003;</strong> &mdash; Kisi bhi phone me bina token paste kiye seedha Admin login se 1 atomic commit me live publish hoga!";
          } else if (cfMode === "needs_secret") {
            noteEl.style.display = "block";
            noteEl.style.background = "#fffbeb"; noteEl.style.borderColor = "#fde68a"; noteEl.style.color = "#92400e";
            noteEl.textContent = "Cloudflare endpoint live hai — " + (detailMsg || "bas Cloudflare Settings me GITHUB_TOKEN Secret add karein.");
          } else {
            noteEl.style.display = "none";
          }
        }
        if (tokInp && hasTok && !tokInp.value) tokInp.placeholder = "Fallback token saved on this device";
      }
      async function ghGetFile(path) {
        var tok = getGhToken();
        if (!tok) return { ok: false, status: 0, err: "GitHub token not set" };
        var url = "https://api.github.com/repos/" + GH_OWNER + "/" + GH_REPO + "/contents/" + path.split("/").map(encodeURIComponent).join("/") + "?ref=" + encodeURIComponent(GH_BRANCH);
        var r = await fetch(url, {
          headers: { Authorization: "Bearer " + tok, Accept: "application/vnd.github+json" },
          cache: "no-store"
        });
        if (r.status === 404) return { ok: true, missing: true, sha: null, content: "" };
        if (!r.ok) {
          var em = "HTTP " + r.status;
          try { var j = await r.json(); if (j && j.message) em = j.message; } catch (e) {}
          return { ok: false, status: r.status, err: em };
        }
        var data = await r.json();
        return { ok: true, missing: false, sha: data.sha || null, b64: data.content || "", text: data.content ? b64ToUtf8(data.content) : "" };
      }
      async function ghPutFile(path, b64Content, message, existingSha) {
        var tok = getGhToken();
        if (!tok) return { ok: false, err: "GitHub token not set" };
        var url = "https://api.github.com/repos/" + GH_OWNER + "/" + GH_REPO + "/contents/" + path.split("/").map(encodeURIComponent).join("/");
        var body = { message: message, content: String(b64Content).replace(/\s/g, ""), branch: GH_BRANCH };
        if (existingSha) body.sha = existingSha;
        var r = await fetch(url, {
          method: "PUT",
          headers: { Authorization: "Bearer " + tok, Accept: "application/vnd.github+json", "Content-Type": "application/json" },
          body: JSON.stringify(body)
        });
        if (!r.ok) {
          var em = "HTTP " + r.status;
          try { var j = await r.json(); if (j && j.message) em = j.message; } catch (e) {}
          return { ok: false, err: em };
        }
        return { ok: true, data: await r.json() };
      }
      function parseRouteHtmlMeta(html) {
        var out = { heroDesc: "", pickup: DEFAULT_PICKUP_LINE, guideTitle: "", guideBody: "" };
        try {
          var doc = new DOMParser().parseFromString(html, "text/html");
          var heroP = doc.querySelector(".bc-page-hero p");
          if (heroP) out.heroDesc = heroP.textContent.trim();
          var cards = doc.querySelectorAll("main .bc-card");
          if (cards[1]) {
            var ps = cards[1].querySelectorAll("p");
            if (ps[0]) out.pickup = ps[0].textContent.trim();
          }
          var guide = doc.querySelector(".bc-route-guide-card");
          if (guide) {
            var gh = guide.querySelector("h2");
            if (gh) out.guideTitle = gh.textContent.trim();
            var gb = guide.querySelector(".bc-route-guide-body");
            if (gb) {
              var lines = [];
              gb.childNodes.forEach(function (node) {
                if (node.nodeType !== 1) return;
                if (node.tagName === "P") {
                  var t = node.textContent.trim();
                  if (t) lines.push(t);
                } else if (node.tagName === "UL") {
                  node.querySelectorAll("li").forEach(function (li) {
                    var lt = li.textContent.trim();
                    if (lt) lines.push("- " + lt);
                  });
                }
              });
              out.guideBody = lines.join("\n\n");
            }
          }
        } catch (e) {}
        return out;
      }
      function guideTextToHtml(raw) {
        var lines = String(raw || "").split(/\r?\n/);
        var out = [];
        var inList = false;
        lines.forEach(function (line) {
          var t = line.trim();
          if (!t) {
            if (inList) { out.push("</ul>"); inList = false; }
            return;
          }
          if (/^[-*•]\s+/.test(t)) {
            if (!inList) { out.push("<ul>"); inList = true; }
            out.push("<li>" + esc(t.replace(/^[-*•]\s+/, "")) + "</li>");
          } else {
            if (inList) { out.push("</ul>"); inList = false; }
            out.push("<p>" + esc(t) + "</p>");
          }
        });
        if (inList) out.push("</ul>");
        return out.join("");
      }
      function buildRoutePageHtml(r) {
        var cfg = loadFareConfig();
        var km = Math.max(1, Math.round(Number(r.km) || 1));
        var ovHit = findOvEntry(cfg.route_overrides || {}, r.name);
        var ov = ovHit ? ovHit.ov : null;
        var minRt = Math.max(cfg.min_fare, Math.round(km * cfg.min_rate)) + cfg.return_buf;
        var maxRt = Math.max(cfg.min_fare, Math.round(km * cfg.max_rate)) + cfg.return_buf;
        var loOw = (ov && ov.ow_min > 0) ? ov.ow_min : Math.max(cfg.min_fare, minRt - cfg.return_buf);
        var hiOw = (ov && ov.ow_max > 0) ? ov.ow_max : Math.max(cfg.min_fare, maxRt - cfg.return_buf);
        var loRt = (ov && ov.rt_min > 0) ? ov.rt_min : minRt;
        var hiRt = (ov && ov.rt_max > 0) ? ov.rt_max : maxRt;
        var ow = fmtInrRange(loOw, hiOw);
        var rt = fmtInrRange(loRt, hiRt);
        var heroDesc = r.heroDesc || ("Direct " + r.cat + " taxi from Bandikui Junction to " + r.name + " (" + km + " km, ~" + r.time + ") — estimated fares, verified drivers & zero advance.");
        var pickupText = r.pickup || DEFAULT_PICKUP_LINE;
        var destQ = encodeURIComponent(r.name);
        var mapQ = encodeURIComponent(r.name + ", Rajasthan").replace(/%20/g, "+");
        var waText = encodeURIComponent("Namaste Bandikui Taxi! Mujhe Bandikui se " + r.name + " (" + km + " km) ke liye taxi chahiye.");
        var faqLd = JSON.stringify({
          "@context": "https://schema.org",
          "@type": "FAQPage",
          "mainEntity": [
            {
              "@type": "Question",
              "name": "What is the taxi fare from Bandikui to " + r.name + "?",
              "acceptedAnswer": { "@type": "Answer", "text": "Estimated taxi fare from Bandikui to " + r.name + " (" + km + " km, ~" + r.time + ") is approximately " + ow + " one-way and " + rt + " return. Actual fare may vary based on toll tax, parking, waiting time, halts, and exact route; final fare is confirmed directly with the driver on Call or WhatsApp before trip start." }
            },
            {
              "@type": "Question",
              "name": "How long does it take to reach " + r.name + " from Bandikui Junction?",
              "acceptedAnswer": { "@type": "Answer", "text": "By private taxi, Bandikui to " + r.name + " is approximately " + km + " km and takes around " + r.time + " depending on traffic." }
            },
            {
              "@type": "Question",
              "name": "How can I book a Bandikui Taxi?",
              "acceptedAnswer": { "@type": "Answer", "text": "Book online directly through Bandikui Taxi with zero advance, or contact 24/7 dispatch on WhatsApp at +91 80940 06019." }
            }
          ]
        });
        var taxiLd = JSON.stringify({
          "@context": "https://schema.org",
          "@type": "TaxiService",
          "name": "Bandikui to " + r.name + " Taxi - Bandikui Taxi",
          "provider": {
            "@type": "LocalBusiness",
            "name": "Bandikui Taxi",
            "telephone": "+91-8094006019",
            "address": "Bandikui Railway Station, Dausa, Rajasthan 303313"
          },
          "areaServed": ["Bandikui", r.name, "Dausa", "Rajasthan"],
          "url": BASE_SITE_URL + "/routes/bandikui-to-" + r.slug + "-taxi.html"
        });
        var guideHtml = "";
        var gBodyHtml = guideTextToHtml(r.guideBody);
        if (r.guideTitle || gBodyHtml) {
          guideHtml =
            '\n  <section class="bc-card bc-route-guide-card" aria-label="Trip Tips and Travel Guide">\n' +
            '    <span class="bc-eyebrow" style="margin-bottom:8px;">Trip Tips &amp; Local Guide</span>\n' +
            '    <h2>' + esc(r.guideTitle || ("Bandikui to " + r.name + " Taxi Guide")) + '</h2>\n' +
            '    <div class="bc-route-guide-body">' + gBodyHtml + '</div>\n' +
            '  </section>\n';
        }
        return (
          '<!DOCTYPE html>\n<html lang="en">\n<head>\n' +
          '  <meta charset="UTF-8" />\n' +
          '  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover" />\n' +
          '  <meta http-equiv="Content-Security-Policy" content="default-src \'self\'; script-src \'self\' \'unsafe-inline\' https://unpkg.com https://cdn.jsdelivr.net; style-src \'self\' \'unsafe-inline\' https://fonts.googleapis.com; font-src \'self\' https://fonts.gstatic.com; img-src \'self\' data: blob:; frame-src https://www.google.com https://maps.google.com; connect-src \'self\' https://nzoylzpbmrskhmrkgwxp.supabase.co; base-uri \'self\';" />\n' +
          '  <meta name="referrer" content="strict-origin-when-cross-origin" />\n' +
          '  <title>Bandikui to ' + esc(r.name) + ' Taxi Service | Fare, Distance (' + km + ' km) &amp; Online Booking | Bandikui Taxi</title>\n' +
          '  <meta name="description" content="Book Bandikui to ' + esc(r.name) + ' taxi (' + km + ' km, ' + esc(r.time) + ') for ' + esc(r.cat) + '. ' + esc(r.keywords) + '. Verified AC/Non-AC taxis, estimated fare ' + esc(ow) + ' one-way / ' + esc(rt) + ' return." />\n' +
          '  <meta name="keywords" content="' + esc(r.keywords) + ', Bandikui Taxi, Bandikui Junction taxi, 8094006019" />\n' +
          '  <link rel="canonical" href="' + BASE_SITE_URL + '/routes/bandikui-to-' + esc(r.slug) + '-taxi.html" />\n' +
          '  <meta property="og:title" content="Bandikui to ' + esc(r.name) + ' Taxi (' + km + ' km) | Bandikui Taxi" />\n' +
          '  <meta property="og:description" content="Direct taxi from Bandikui Junction to ' + esc(r.name) + '. Estimated fare ' + esc(ow) + '. Zero advance, verified drivers." />\n' +
          '  <meta property="og:type" content="website" />\n' +
          '  <meta property="og:url" content="' + BASE_SITE_URL + '/routes/bandikui-to-' + esc(r.slug) + '-taxi.html" />\n' +
          '  <meta property="og:image" content="' + BASE_SITE_URL + '/assets/img/' + esc(r.img) + '" />\n' +
          '  <meta name="twitter:card" content="summary_large_image" />\n' +
          '  <meta name="twitter:image" content="' + BASE_SITE_URL + '/assets/img/' + esc(r.img) + '" />\n' +
          '  <meta name="theme-color" content="#ffffff" />\n' +
          '  <meta name="color-scheme" content="light" />\n' +
          '  <link rel="icon" href="../favicon.ico" />\n' +
          '  <link rel="apple-touch-icon" href="../assets/img/icon-192.png" />\n' +
          '  <link rel="manifest" href="../manifest.json" />\n' +
          '  <link rel="preconnect" href="https://fonts.googleapis.com" />\n' +
          '  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />\n' +
          '  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Space+Grotesk:wght@600;700&display=swap" rel="stylesheet" />\n' +
          '  <link rel="stylesheet" href="../assets/css/global.css?v=' + LIVE_CSS_VER + '" />\n' +
          '  <script type="application/ld+json">' + taxiLd + '</script>\n' +
          '  <script type="application/ld+json">' + faqLd + '</script>\n' +
          '</head>\n<body>\n' +
          '<header class="bc-nav">\n  <div class="bc-nav-inner">\n' +
          '    <a class="bc-brand" href="../index.html"><img src="../assets/img/logo.svg" alt="Bandikui Taxi Logo" /><span class="bc-brand-name">Bandikui<span>Taxi</span></span></a>\n' +
          '    <nav class="bc-nav-links" aria-label="Main navigation">\n' +
          '      <a class="bc-nav-link" href="../index.html">Home</a>\n' +
          '      <a class="bc-nav-link" href="../p/book-taxi.html">Book Taxi</a>\n' +
          '      <a class="bc-nav-link" href="../p/track.html">Track Ride</a>\n' +
          '      <a class="bc-nav-link active" href="../p/destinations.html">Routes</a>\n' +
          '    </nav>\n' +
          '    <div class="bc-nav-actions">\n' +
          '      <a class="bc-btn bc-btn-wa bc-nav-wa bc-nav-support-pill" href="../p/support.html"><span class="bc-btn-text">Help &amp; Support</span></a>\n' +
          '      <button class="bc-menu-btn" type="button" aria-label="Open menu"><i data-lucide="menu"></i></button>\n' +
          '    </div>\n  </div>\n</header>\n' +
          '<div class="bc-mobile-drawer" id="bc-mobile-drawer">\n' +
          '  <a href="../index.html">Home</a>\n  <a href="../p/book-taxi.html">Book Taxi</a>\n  <a href="../p/track.html">Track Ride</a>\n  <a class="active" href="../p/destinations.html">Routes</a>\n  <a href="../p/fare-calculator.html">Fare Calculator</a>\n  <a href="../p/better-alternative-to-ola-uber-in.html">Why Us</a>\n  <a href="../p/about.html">About &amp; Vision</a>\n  <a href="../p/join-driver.html">Join as Driver</a>\n  <a href="../p/support.html">Support &amp; Help</a>\n  <a class="bc-mobile-cta" href="../p/support.html">Need Help? Support Desk</a>\n</div>\n\n' +
          '<section class="bc-page-hero">\n' +
          '  <span class="bc-tag" style="background:#fefce8;color:#92400e;border-color:#fde047;">' + esc(r.cat) + ' &bull; ' + km + ' km &bull; ~' + esc(r.time) + '</span>\n' +
          '  <h1>Bandikui to ' + esc(r.name) + ' Taxi</h1>\n' +
          '  <p>' + esc(heroDesc) + '</p>\n' +
          '</section>\n\n' +
          '<main class="bc-container bc-section" style="max-width:980px;padding:20px 16px 36px;">\n' +
          '  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:20px;align-items:stretch;">\n' +
          '    <div class="bc-card" style="padding:20px;border-radius:18px;display:flex;flex-direction:column;justify-content:space-between;gap:14px;">\n' +
          '      <div>\n' +
          '        <img src="../assets/img/' + esc(r.img) + '" alt="Bandikui to ' + esc(r.name) + ' Taxi" style="width:100%;height:210px;object-fit:cover;border-radius:14px;margin-bottom:14px;" loading="lazy" />\n' +
          '        <h2 style="font-size:20px;margin-bottom:8px;">Estimated Route &amp; Fare</h2>\n' +
          '        <p style="font-size:14px;color:#334155;margin-bottom:12px;"><b>Distance (Google Maps):</b> ~' + km + ' km (' + esc(r.time) + ')</p>\n' +
          '        <div class="bc-route-fare-box" style="background:#fefce8;border:1px solid #fde047;border-radius:12px;padding:12px;">\n' +
          '          <div class="bc-route-fare-line" style="font-size:14px;font-weight:800;color:#0f172a;">Estimated One-Way: ' + esc(ow) + ' &bull; Return: ' + esc(rt) + '</div>\n' +
          '          <div class="bc-fare-disclaimer" style="margin:8px 0 0;background:#fffbeb;">\n' +
          '            <p><strong>Estimated Fare Only:</strong> This fare range is indicative and not final. Actual fare may be slightly lower or higher depending on toll tax, parking, waiting time, halts, and exact route. Please confirm the final fare directly with your driver on Call or WhatsApp before starting the trip.</p>\n' +
          '            <p><strong>नोट:</strong> यह केवल अनुमानित किराया है, अंतिम नहीं। टोल टैक्स, पार्किंग, वेटिंग, रुकने के समय और रास्ते के अनुसार किराया कम या ज्यादा हो सकता है। कृपया ट्रिप शुरू होने से पहले ड्राइवर से कॉल या व्हाट्सएप पर अंतिम किराया तय कर लें।</p>\n' +
          '          </div>\n' +
          '        </div>\n' +
          '      </div>\n' +
          '      <div style="display:flex;flex-wrap:wrap;gap:10px;">\n' +
          '        <a class="bc-btn bc-btn-volt bc-btn-shine" href="../p/book-taxi.html?dest=' + destQ + '&km=' + km + '" style="flex:1;min-width:170px;justify-content:center;border-radius:9999px;">Book Taxi to ' + esc(r.name) + ' &rarr;</a>\n' +
          '        <a class="bc-btn bc-btn-wa" href="https://wa.me/918094006019?text=' + waText + '" target="_blank" rel="noopener noreferrer" style="justify-content:center;border-radius:9999px;">WhatsApp</a>\n' +
          '      </div>\n' +
          '    </div>\n\n' +
          '    <div class="bc-card" style="padding:20px;border-radius:18px;display:flex;flex-direction:column;justify-content:space-between;gap:14px;">\n' +
          '      <div>\n' +
          '        <h2 style="font-size:20px;margin-bottom:12px;">Google Maps Route</h2>\n' +
          '        <iframe title="Bandikui to ' + esc(r.name) + ' Map" src="https://maps.google.com/maps?saddr=Bandikui+Railway+Station,+Rajasthan&amp;daddr=' + mapQ + '&amp;output=embed" style="width:100%;height:320px;border:0;border-radius:14px;background:#f1f5f9;" loading="lazy"></iframe>\n' +
          '        <p style="font-size:13px;color:#475569;margin-top:12px;line-height:1.5;">' + esc(pickupText) + '</p>\n' +
          '      </div>\n' +
          '      <a class="bc-btn bc-btn-outline" href="https://maps.google.com/maps?saddr=Bandikui+Railway+Station,+Rajasthan&amp;daddr=' + mapQ + '" target="_blank" rel="noopener noreferrer" style="width:100%;justify-content:center;border-radius:9999px;">Open Route in Google Maps &rarr;</a>\n' +
          '    </div>\n' +
          '  </div>\n' +
          guideHtml +
          '</main>\n' +
          '<script defer src="https://unpkg.com/lucide@latest"></script>\n' +
          '<script defer src="../assets/js/data.js?v=' + LIVE_DATA_VER + '"></script>\n' +
          '<script defer src="../assets/js/global.js?v=' + LIVE_JS_VER + '"></script>\n' +
          '</body>\n</html>\n'
        );
      }

      function renderRoutePagesList() {
        var box = document.getElementById("adm-rp-list");
        if (!box) return;
        var q = rpSearchTerm.trim().toLowerCase();
        var filtered = rpCatalog.filter(function (r) {
          if (!q) return true;
          return [r.name, r.slug, r.cat, r.keywords].join(" ").toLowerCase().indexOf(q) !== -1;
        });
        if (!filtered.length) {
          box.innerHTML = '<div class="adm-empty">Koi route page nahi mila.</div>';
          return;
        }
        box.innerHTML = filtered.map(function (r) {
          var imgFile = String(r.img || "dest-village.jpg").replace(/^(\.\.\/)?(assets\/img\/)?/, "");
          return (
            '<div class="adm-card" style="padding:11px;display:flex;flex-direction:column;gap:8px;">' +
              '<div style="display:flex;gap:10px;align-items:center;">' +
                '<img src="../assets/img/' + esc(imgFile) + '" alt="' + esc(r.name) + '" loading="lazy" style="width:74px;height:52px;object-fit:cover;border-radius:10px;background:#e2e8f0;flex-shrink:0;" />' +
                '<div style="min-width:0;flex:1;">' +
                  '<strong style="font-size:13.5px;color:#0f172a;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + esc(r.name) + '</strong>' +
                  '<div style="font-size:11.5px;color:#64748b;margin-top:2px;">' + esc(r.km) + ' km &bull; ' + esc(r.time) + '</div>' +
                  '<div style="font-size:10.5px;font-weight:700;color:#2563eb;margin-top:2px;">' + esc(r.cat) + '</div>' +
                '</div>' +
              '</div>' +
              '<div style="display:flex;gap:6px;">' +
                '<button type="button" class="adm-btn-sm adm-btn-volt" data-rp-edit="' + esc(r.slug) + '" style="flex:1;padding:7px 10px;">Edit Page &amp; Photo</button>' +
                '<a href="../routes/bandikui-to-' + esc(r.slug) + '-taxi.html" target="_blank" rel="noopener" class="adm-btn-sm" style="padding:7px 10px;">View &nearr;</a>' +
              '</div>' +
            '</div>'
          );
        }).join("");
      }

      async function loadRoutesCatalog() {
        var box = document.getElementById("adm-rp-list");
        if (box && !rpCatalog.length) box.innerHTML = '<div class="adm-empty">Loading 63+ route pages...</div>';
        try {
          if (cfMode === "ready") {
            var cfL = await cfReadFile("routes-list.json");
            if (cfL.ok && !cfL.missing && cfL.text) {
              rpCatalog = JSON.parse(cfL.text);
              rpLoaded = true;
              renderRoutePagesList();
              return;
            }
          }
          if (getGhToken()) {
            var gh = await ghGetFile("routes-list.json");
            if (gh.ok && !gh.missing && gh.text) {
              rpCatalog = JSON.parse(gh.text);
              rpLoaded = true;
              renderRoutePagesList();
              return;
            }
          }
          var r = await fetch("../routes-list.json?t=" + Date.now(), { cache: "no-store" });
          if (r.ok) {
            rpCatalog = await r.json();
            rpLoaded = true;
          }
        } catch (e) {}
        renderRoutePagesList();
      }

      async function openRouteEditor(routeObj) {
        var card = document.getElementById("adm-rp-editor-card");
        var edTitle = document.getElementById("adm-rp-ed-title");
        var liveLink = document.getElementById("adm-rp-live-link");
        var slugInp = document.getElementById("adm-rp-slug");
        var imgPrev = document.getElementById("adm-rp-img-prev");
        var imgMeta = document.getElementById("adm-rp-img-meta");
        var stEl = document.getElementById("adm-rp-status");
        var fileInp = document.getElementById("adm-rp-img-file");
        if (!card) return;
        rpPendingImg = null;
        if (fileInp) fileInp.value = "";
        if (stEl) stEl.textContent = "";

        var isNew = !routeObj;
        rpEditingSlug = isNew ? "" : String(routeObj.slug);
        rpCurrentImg = isNew ? "dest-village.jpg" : String(routeObj.img || "dest-village.jpg").replace(/^(\.\.\/)?(assets\/img\/)?/, "");
        if (edTitle) edTitle.textContent = isNew ? "+ Add New Route Page" : ("Edit: " + routeObj.name);
        if (liveLink) {
          liveLink.style.display = isNew ? "none" : "inline-flex";
          if (!isNew) liveLink.href = "../routes/bandikui-to-" + routeObj.slug + "-taxi.html";
        }
        var sv = function (id, val) { var el = document.getElementById(id); if (el) el.value = val == null ? "" : String(val); };
        sv("adm-rp-name", isNew ? "" : routeObj.name);
        sv("adm-rp-slug", isNew ? "" : routeObj.slug);
        if (slugInp) slugInp.readOnly = !isNew;
        sv("adm-rp-km", isNew ? "" : routeObj.km);
        sv("adm-rp-time", isNew ? "" : routeObj.time);
        sv("adm-rp-cat", isNew ? "Nearby Village" : routeObj.cat);
        sv("adm-rp-keywords", isNew ? "" : (routeObj.keywords || ""));
        sv("adm-rp-hero-desc", "");
        sv("adm-rp-pickup", DEFAULT_PICKUP_LINE);
        sv("adm-rp-guide-title", "");
        sv("adm-rp-guide-body", "");
        if (imgPrev) imgPrev.src = "../assets/img/" + rpCurrentImg;
        if (imgMeta) imgMeta.textContent = "Current: " + rpCurrentImg;
        card.style.display = "block";
        card.scrollIntoView({ behavior: "smooth", block: "start" });

        if (!isNew) {
          if (stEl) stEl.textContent = "Loading existing page content...";
          try {
            var htmlTxt = "";
            if (cfMode === "ready") {
              var cfH = await cfReadFile("routes/bandikui-to-" + routeObj.slug + "-taxi.html");
              if (cfH.ok && !cfH.missing) htmlTxt = cfH.text;
            }
            if (!htmlTxt && getGhToken()) {
              var ghH = await ghGetFile("routes/bandikui-to-" + routeObj.slug + "-taxi.html");
              if (ghH.ok && !ghH.missing) htmlTxt = ghH.text;
            }
            if (!htmlTxt) {
              var fr = await fetch("../routes/bandikui-to-" + encodeURIComponent(routeObj.slug) + "-taxi.html?t=" + Date.now(), { cache: "no-store" });
              if (fr.ok) htmlTxt = await fr.text();
            }
            if (htmlTxt) {
              var meta = parseRouteHtmlMeta(htmlTxt);
              sv("adm-rp-hero-desc", meta.heroDesc);
              sv("adm-rp-pickup", meta.pickup || DEFAULT_PICKUP_LINE);
              sv("adm-rp-guide-title", meta.guideTitle);
              sv("adm-rp-guide-body", meta.guideBody);
            }
            if (stEl) stEl.textContent = "";
          } catch (e) {
            if (stEl) stEl.textContent = "";
          }
        }
      }

      window._initRoutePagesTab = async function () {
        renderGhPill();
        await checkCfStatus();
        if (!rpLoaded) loadRoutesCatalog();
        else renderRoutePagesList();
      };

      var ghSaveBtn = document.getElementById("adm-gh-save-btn");
      var ghClearBtn = document.getElementById("adm-gh-clear-btn");
      var ghStatus = document.getElementById("adm-gh-status");
      if (ghSaveBtn) {
        ghSaveBtn.addEventListener("click", async function () {
          var inp = document.getElementById("adm-gh-token-inp");
          var tok = String((inp && inp.value) || getGhToken()).trim();
          if (!tok) return toast("GitHub token paste karein!", true);
          try { localStorage.setItem(GH_TOKEN_KEY, tok); } catch (e) {}
          if (ghStatus) ghStatus.textContent = "Testing connection...";
          ghSaveBtn.disabled = true;
          try {
            var test = await ghGetFile("routes-list.json");
            if (!test.ok) {
              if (ghStatus) ghStatus.textContent = "Failed: " + test.err;
              return toast("Token check failed: " + test.err, true);
            }
            if (inp) inp.value = "";
            if (ghStatus) ghStatus.textContent = "Connected to " + GH_OWNER + "/" + GH_REPO + " \u2713";
            renderGhPill();
            if (test.text) { rpCatalog = JSON.parse(test.text); rpLoaded = true; renderRoutePagesList(); }
            toast("GitHub Publish ready \u2713");
          } finally {
            ghSaveBtn.disabled = false;
          }
        });
      }
      if (ghClearBtn) {
        ghClearBtn.addEventListener("click", function () {
          try { localStorage.removeItem(GH_TOKEN_KEY); } catch (e) {}
          var inp = document.getElementById("adm-gh-token-inp");
          if (inp) inp.value = "";
          if (ghStatus) ghStatus.textContent = "Token removed from this device.";
          renderGhPill();
          toast("GitHub token cleared");
        });
      }

      var rpSearch = document.getElementById("adm-rp-search");
      if (rpSearch) rpSearch.addEventListener("input", function () { rpSearchTerm = rpSearch.value; renderRoutePagesList(); });
      var rpNewBtn = document.getElementById("adm-rp-new-btn");
      if (rpNewBtn) rpNewBtn.addEventListener("click", function () { openRouteEditor(null); });
      var rpCloseBtn = document.getElementById("adm-rp-close-btn");
      if (rpCloseBtn) rpCloseBtn.addEventListener("click", function () {
        var c = document.getElementById("adm-rp-editor-card");
        if (c) c.style.display = "none";
      });
      var rpListBox = document.getElementById("adm-rp-list");
      if (rpListBox) {
        rpListBox.addEventListener("click", function (ev) {
          var b = ev.target && ev.target.closest ? ev.target.closest("[data-rp-edit]") : null;
          if (!b) return;
          var sl = b.getAttribute("data-rp-edit");
          var found = rpCatalog.find(function (x) { return String(x.slug) === sl; });
          if (found) openRouteEditor(found);
        });
      }
      var rpNameInp = document.getElementById("adm-rp-name");
      if (rpNameInp) {
        rpNameInp.addEventListener("input", function () {
          if (rpEditingSlug) return;
          var sl = document.getElementById("adm-rp-slug");
          if (sl) sl.value = slugifyRoute(rpNameInp.value);
        });
      }

      var rpFileInp = document.getElementById("adm-rp-img-file");
      if (rpFileInp) {
        rpFileInp.addEventListener("change", function () {
          var file = rpFileInp.files && rpFileInp.files[0];
          if (!file) return;
          var keepOrig = Boolean((document.getElementById("adm-rp-keep-orig") || {}).checked);
          var imgPrev = document.getElementById("adm-rp-img-prev");
          var imgMeta = document.getElementById("adm-rp-img-meta");
          if (keepOrig) {
            if (file.size > 307200) {
              rpFileInp.value = "";
              return toast("Original image 300 KB se chhoti rakhein ya auto-resize tick hatayein!", true);
            }
            var ext = /webp/i.test(file.type) ? "webp" : (/png/i.test(file.type) ? "png" : "jpg");
            var reader = new FileReader();
            reader.onload = function () {
              var du = String(reader.result || "");
              var b64 = du.indexOf(",") !== -1 ? du.split(",")[1] : du;
              rpPendingImg = { b64: b64, ext: ext, kb: Math.round(file.size / 1024), previewUrl: du };
              if (imgPrev) imgPrev.src = du;
              if (imgMeta) imgMeta.textContent = "Ready: " + rpPendingImg.kb + " KB (." + ext + " original)";
            };
            reader.readAsDataURL(file);
            return;
          }
          var objU = URL.createObjectURL(file);
          var im = new Image();
          im.onload = function () {
            try {
              var tw = 960, th = 540;
              var cv = document.createElement("canvas");
              cv.width = tw; cv.height = th;
              var cx = cv.getContext("2d");
              var sw = im.naturalWidth || im.width, sh = im.naturalHeight || im.height;
              var scale = Math.max(tw / sw, th / sh);
              var cw = tw / scale, ch = th / scale;
              var sx = Math.max(0, (sw - cw) / 2), sy = Math.max(0, (sh - ch) / 2);
              cx.drawImage(im, sx, sy, cw, ch, 0, 0, tw, th);
              URL.revokeObjectURL(objU);
              var du = cv.toDataURL("image/jpeg", 0.80);
              var b64 = du.split(",")[1];
              var kb = Math.round((b64.length * 3) / 4 / 1024);
              rpPendingImg = { b64: b64, ext: "jpg", kb: kb, previewUrl: du };
              if (imgPrev) imgPrev.src = du;
              if (imgMeta) imgMeta.textContent = "Ready: 960\u00D7540 JPEG (~" + kb + " KB)";
            } catch (err) {
              URL.revokeObjectURL(objU);
              toast("Image process failed", true);
            }
          };
          im.src = objU;
        });
      }

      var rpForm = document.getElementById("adm-rp-form");
      if (rpForm) {
        rpForm.addEventListener("submit", async function (ev) {
          ev.preventDefault();
          var stEl = document.getElementById("adm-rp-status");
          var pubBtn = document.getElementById("adm-rp-publish-btn");
          if (cfMode !== "ready" && !getGhToken()) {
            await checkCfStatus();
          }
          if (cfMode !== "ready" && !getGhToken()) {
            var cfgBox = document.getElementById("adm-gh-cfg-box");
            if (cfgBox) { cfgBox.open = true; cfgBox.scrollIntoView({ behavior: "smooth", block: "start" }); }
            return toast(cfMode === "needs_secret" ? "Cloudflare me GITHUB_TOKEN Secret add karein (ya niche fallback token dalein)!" : "Pehle Publish Setup me token save karein!", true);
          }
          var name = (document.getElementById("adm-rp-name").value || "").trim();
          var slug = slugifyRoute(rpEditingSlug || document.getElementById("adm-rp-slug").value || name);
          var km = Math.round(Number(document.getElementById("adm-rp-km").value) || 0);
          var time = (document.getElementById("adm-rp-time").value || "").trim();
          var cat = (document.getElementById("adm-rp-cat").value || "Nearby Village").trim();
          var keywords = (document.getElementById("adm-rp-keywords").value || "").trim() || ("Bandikui to " + name + " taxi, " + name + " taxi booking");
          var heroDesc = (document.getElementById("adm-rp-hero-desc").value || "").trim();
          var pickup = (document.getElementById("adm-rp-pickup").value || "").trim() || DEFAULT_PICKUP_LINE;
          var guideTitle = (document.getElementById("adm-rp-guide-title").value || "").trim();
          var guideBody = (document.getElementById("adm-rp-guide-body").value || "").trim();
          if (!name || !slug || !(km > 0) || !time) return toast("Name, slug, km aur travel time bharna zaroori hai!", true);

          var isNew = !rpEditingSlug;
          var finalImg = rpPendingImg ? ("route-" + slug + "." + rpPendingImg.ext) : rpCurrentImg;
          if (pubBtn) { pubBtn.disabled = true; pubBtn.textContent = "Publishing..."; }
          try {
            var pagePath = "routes/bandikui-to-" + slug + "-taxi.html";
            var pageHtml = buildRoutePageHtml({
              name: name, slug: slug, km: km, time: time, cat: cat, img: finalImg,
              keywords: keywords, heroDesc: heroDesc, pickup: pickup, guideTitle: guideTitle, guideBody: guideBody
            });
            var entry = { name: name, slug: slug, km: km, time: time, cat: cat, img: finalImg, keywords: keywords };
            var freshList = null;

            if (cfMode === "ready") {
              if (stEl) stEl.textContent = "Publishing atomically via Cloudflare Pages...";
              var jwtPub = await getSbJwt();
              if (!jwtPub) throw new Error("Admin session expired — please re-login");
              var cfRes = await fetch("../api/publish-route", {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  Authorization: "Bearer " + jwtPub
                },
                body: JSON.stringify({
                  slug: slug,
                  isNew: isNew,
                  routeEntry: entry,
                  html: pageHtml,
                  image: rpPendingImg ? { b64: rpPendingImg.b64, ext: rpPendingImg.ext } : null
                })
              });
              var cfData = await cfRes.json().catch(function () { return null; });
              if (!cfRes.ok || !cfData || !cfData.ok) {
                throw new Error((cfData && cfData.error) || ("Cloudflare publish failed (HTTP " + cfRes.status + ")"));
              }
              freshList = cfData.routesList || rpCatalog;
              finalImg = cfData.img || finalImg;
            } else {
              if (rpPendingImg) {
                if (stEl) stEl.textContent = "1/4 Uploading thumbnail assets/img/" + finalImg + "...";
                var existingImg = await ghGetFile("assets/img/" + finalImg);
                if (!existingImg.ok) throw new Error("Image check failed: " + existingImg.err);
                var upImg = await ghPutFile("assets/img/" + finalImg, rpPendingImg.b64, "route-cms: update thumbnail for " + name, existingImg.sha);
                if (!upImg.ok) throw new Error("Image upload failed: " + upImg.err);
              }

              if (stEl) stEl.textContent = "2/4 Updating routes-list.json...";
              var rlFile = await ghGetFile("routes-list.json");
              if (!rlFile.ok || rlFile.missing) throw new Error("routes-list.json read failed: " + (rlFile.err || "missing"));
              freshList = JSON.parse(rlFile.text);
              var eIdx = freshList.findIndex(function (x) { return x && x.slug === slug; });
              if (eIdx !== -1) freshList[eIdx] = entry;
              else freshList.push(entry);
              var putList = await ghPutFile("routes-list.json", utf8ToB64(JSON.stringify(freshList, null, 2) + "\n"), "route-cms: " + (isNew ? "add " : "update ") + name + " in routes-list.json", rlFile.sha);
              if (!putList.ok) throw new Error("routes-list.json save failed: " + putList.err);

              if (stEl) stEl.textContent = "3/4 Publishing " + pagePath + "...";
              var existingPage = await ghGetFile(pagePath);
              if (!existingPage.ok) throw new Error("Route page check failed: " + existingPage.err);
              var putPage = await ghPutFile(pagePath, utf8ToB64(pageHtml), "route-cms: publish " + name + " page", existingPage.sha);
              if (!putPage.ok) throw new Error("Route page publish failed: " + putPage.err);

              if (isNew) {
                if (stEl) stEl.textContent = "4/4 Adding URL to sitemap.xml...";
                var smFile = await ghGetFile("sitemap.xml");
                if (smFile.ok && !smFile.missing) {
                  var locUrl = BASE_SITE_URL + "/" + pagePath;
                  if (smFile.text.indexOf(locUrl) === -1) {
                    var today = new Date().toISOString().slice(0, 10);
                    var newSm = smFile.text.replace("</urlset>", "  <url><loc>" + locUrl + "</loc><lastmod>" + today + "</lastmod><changefreq>weekly</changefreq></url>\n</urlset>");
                    await ghPutFile("sitemap.xml", utf8ToB64(newSm), "route-cms: add " + slug + " to sitemap.xml", smFile.sha);
                  }
                }
              }
            }

            rpCatalog = freshList;
            rpEditingSlug = slug;
            rpCurrentImg = finalImg;
            rpPendingImg = null;
            var imgMeta = document.getElementById("adm-rp-img-meta");
            if (imgMeta) imgMeta.textContent = "Current: " + finalImg;
            var liveLink = document.getElementById("adm-rp-live-link");
            if (liveLink) { liveLink.style.display = "inline-flex"; liveLink.href = "../" + pagePath; }
            var slInp = document.getElementById("adm-rp-slug");
            if (slInp) slInp.readOnly = true;
            renderRoutePagesList();
            if (stEl) stEl.textContent = "Published live \u2713 — ~30\u201360 sec me GitHub Pages & Cloudflare Pages par dikhega.";
            toast("Route page published live \u2713");
          } catch (err) {
            if (stEl) stEl.textContent = "Error: " + (err && err.message ? err.message : "unknown");
            toast("Publish failed: " + (err && err.message ? err.message : "error"), true);
          } finally {
            if (pubBtn) { pubBtn.disabled = false; pubBtn.textContent = "Save & Publish Live \u2192"; }
          }
        });
      }
    })();

    checkAuth();
  });
})();
