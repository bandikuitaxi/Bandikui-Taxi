(function () {
  "use strict";

  var AUTH_SALT = "bc_admin_2026_salt_v2";
  var AUTH_HASH = "ddb42cd96b983a8841e1a857fc5329d8296c7e9ff3270fc1b1a06bc14e1cfd22";
  var AUTH_KEY = "bc_admin_auth_v2";
  var REVIEWS_KEY = "bandikuicabs_reviews_v1";

  var state = {
    tab: "bookings",
    bookings: [],
    vehicles: [],
    places: [],
    packages: [],
    reviews: [],
    search: "",
    statusFilter: "all",
    vFilter: "all"
  };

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
          note: obj.note || ""
        };
      } catch (e) {}
    }
    if (raw.indexOf("PENDING") === 0) {
      return { isReq: true, hasMeta: true, st: "pending", area: raw.replace(/^PENDING\|?/, ""), note: "" };
    }
    return { isReq: false, hasMeta: false, st: "approved", area: "", note: "" };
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

  async function sha256Hex(str) {
    var buf = new TextEncoder().encode(str);
    var hashBuf = await crypto.subtle.digest("SHA-256", buf);
    return Array.from(new Uint8Array(hashBuf))
      .map(function (b) { return b.toString(16).padStart(2, "0"); })
      .join("");
  }

  function checkAuth() {
    var gate = document.getElementById("adm-gate");
    var app = document.getElementById("adm-app");
    var authed = sessionStorage.getItem(AUTH_KEY) === "1";
    if (gate) gate.style.display = authed ? "none" : "flex";
    if (app) app.style.display = authed ? "block" : "none";
    if (authed) loadAll();
  }

  var DEFAULT_REVIEWS = [
    { name: "Amit Khandelwal", route: "Devotee from Agra", rating: 5, comment: "Our train reached Bandikui Junction at 4:40 AM. The driver was waiting outside Exit Gate PF 1 with a spotless cab for Mehndipur Balaji darshan." },
    { name: "Sneha Gupta", route: "Jaipur Family Trip", rating: 5, comment: "Booked the Heritage Circuit package for Abhaneri Chand Baori and Bhangarh Fort. Clear upfront fare, courteous driver, and zero hidden charges." },
    { name: "Rajesh Verma", route: "Bandikui Resident", rating: 5, comment: "Just messaged 8094006019 on WhatsApp at the station and got a cab at Exit Gate Platform 1 in 8 minutes. Super convenient!" },
    { name: "Mahendra Sharma", route: "Dausa Group Yatra", rating: 5, comment: "Booked an 8-seater Maruti Eeco for our entire family Balaji yatra. Driver Kalluram was punctual, super polite, and gave us a clean fixed return fare." },
    { name: "Priya Joshi", route: "Frequent Flyer", rating: 5, comment: "Direct Jaipur Airport JAI drop at 2:30 AM from Bandikui—live booking tracking gave complete peace of mind and zero surge pricing." }
  ];

  function loadReviews() {
    try {
      var raw = JSON.parse(localStorage.getItem(REVIEWS_KEY) || "null");
      if (Array.isArray(raw) && raw.length) {
        state.reviews = raw;
      } else {
        state.reviews = DEFAULT_REVIEWS.slice();
      }
    } catch (e) {
      state.reviews = DEFAULT_REVIEWS.slice();
    }
  }

  function saveReviews() {
    localStorage.setItem(REVIEWS_KEY, JSON.stringify(state.reviews));
  }

  async function loadAll() {
    loadReviews();
    var client = sb();
    if (!client) {
      toast("Supabase client load nahi hua. Internet check karein.", true);
      return;
    }
    var btn = document.getElementById("adm-refresh");
    if (btn) btn.textContent = "Loading...";
    try {
      var [bRes, vRes, pRes, kRes] = await Promise.all([
        client.from("bookings").select("*").order("created_at", { ascending: false }).limit(200),
        client.from("vehicles").select("*").order("id", { ascending: true }),
        client.from("places").select("*").order("name", { ascending: true }),
        client.from("packages").select("*").order("id", { ascending: true })
      ]);
      state.bookings = (bRes && bRes.data) || [];
      state.vehicles = (vRes && vRes.data) || [];
      state.places = (pRes && pRes.data) || [];
      state.packages = (kRes && kRes.data) || [];
      renderStats();
      renderTab();
      toast("Live data synced");
    } catch (err) {
      toast("Sync error: " + (err && err.message ? err.message : "unknown"), true);
    } finally {
      if (btn) btn.textContent = "Refresh Data";
    }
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
      if (el) el.textContent = val;
    };
    set("stat-total", total);
    set("stat-pending", pending);
    set("stat-confirmed", confirmed);
    set("stat-completed", completed);
    set("stat-rev", "₹" + rev.toLocaleString("en-IN"));
    var liveList = state.vehicles.filter(function (v) { return !parseReqMeta(v).isReq; });
    var reqList = state.vehicles.filter(function (v) { return parseReqMeta(v).isReq; });
    set("stat-drivers", liveList.filter(function (v) { return v.available !== false; }).length + "/" + liveList.length);
    var vTab = document.querySelector('[data-adm-tab="vehicles"]');
    if (vTab) {
      vTab.textContent = reqList.length ? ("Drivers & Fleet (" + reqList.length + " Req)") : "Drivers & Fleet";
    }
    var reqBtn = document.querySelector('[data-v-filter="requests"]');
    if (reqBtn) reqBtn.textContent = "Requests (" + reqList.length + ")";
  }

  function renderTab() {
    ["bookings", "vehicles", "places", "packages", "reviews"].forEach(function (t) {
      var pane = document.getElementById("pane-" + t);
      var tabBtn = document.querySelector('[data-adm-tab="' + t + '"]');
      if (pane) pane.style.display = state.tab === t ? "block" : "none";
      if (tabBtn) tabBtn.classList.toggle("active", state.tab === t);
    });
    if (state.tab === "bookings") renderBookings();
    else if (state.tab === "vehicles") renderVehicles();
    else if (state.tab === "places") renderPlaces();
    else if (state.tab === "packages") renderPackages();
    else if (state.tab === "reviews") renderReviews();
  }

  function renderBookings() {
    var list = document.getElementById("adm-bookings-list");
    if (!list) return;
    var q = state.search.trim().toLowerCase();
    var filtered = state.bookings.filter(function (b) {
      var st = String(b.status || "pending").toLowerCase();
      if (state.statusFilter !== "all" && st !== state.statusFilter) return false;
      if (!q) return true;
      var hay = [b.id, b.customer_name, b.customer_phone, b.pickup, b.destination, b.driver_name, b.vehicle_name].join(" ").toLowerCase();
      return hay.indexOf(q) !== -1;
    });

    if (!filtered.length) {
      list.innerHTML = '<div class="adm-empty">Koi booking nahi mili.</div>';
      return;
    }

    list.innerHTML = filtered.map(function (b) {
      var st = String(b.status || "pending").toLowerCase();
      var badgeCls = st === "completed" ? "adm-b-ok" : st === "confirmed" ? "adm-b-info" : st === "cancelled" ? "adm-b-err" : "adm-b-warn";
      var phone = String(b.customer_phone || "").replace(/\D/g, "");
      var fare = b.final_fare || b.fare || b.estimated_fare || "";
      var dt = b.created_at ? new Date(b.created_at).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "";
      return (
        '<div class="adm-card" data-bid="' + esc(b.id) + '">' +
          '<div class="adm-card-top">' +
            '<div><strong>' + esc(b.customer_name || "Guest") + '</strong> <span class="adm-muted">#' + esc(b.id) + ' &bull; ' + esc(dt) + '</span></div>' +
            '<span class="adm-badge ' + badgeCls + '">' + esc(st.toUpperCase()) + '</span>' +
          '</div>' +
          '<div class="adm-route"><span><b>Pickup:</b> ' + esc(b.pickup || "-") + '</span><span><b>Drop:</b> ' + esc(b.destination || "-") + '</span></div>' +
          '<div class="adm-meta"><span><b>Phone:</b> ' + esc(b.customer_phone || "-") + '</span><span><b>Cab:</b> ' + esc(b.vehicle_name || b.vehicle_id || "-") + (b.driver_name ? " (" + esc(b.driver_name) + ")" : "") + '</span><span><b>Trip:</b> ' + esc(b.trip_type || "-") + ' &bull; ' + esc(b.ac_pref || "AC") + '</span></div>' +
          '<div class="adm-actions">' +
            '<select class="adm-sel" data-b-status="' + esc(b.id) + '">' +
              '<option value="pending"' + (st === "pending" ? " selected" : "") + '>Pending</option>' +
              '<option value="confirmed"' + (st === "confirmed" ? " selected" : "") + '>Confirmed</option>' +
              '<option value="completed"' + (st === "completed" ? " selected" : "") + '>Completed</option>' +
              '<option value="cancelled"' + (st === "cancelled" ? " selected" : "") + '>Cancelled</option>' +
            '</select>' +
            '<div class="adm-fare-edit">' +
              '<input type="number" class="adm-inp-sm" data-b-fare-inp="' + esc(b.id) + '" value="' + esc(fare) + '" placeholder="Fare ₹" />' +
              '<button type="button" class="adm-btn-sm adm-btn-save" data-b-fare-save="' + esc(b.id) + '">Save ₹</button>' +
            '</div>' +
            (phone ? '<a class="adm-btn-sm adm-btn-call" href="tel:+91' + esc(phone.slice(-10)) + '">Call</a>' : '') +
            (phone ? '<a class="adm-btn-sm adm-btn-wa" href="https://wa.me/91' + esc(phone.slice(-10)) + '" target="_blank" rel="noopener">WhatsApp</a>' : '') +
            '<button type="button" class="adm-btn-sm adm-btn-del" data-b-del="' + esc(b.id) + '">Delete</button>' +
          '</div>' +
        '</div>'
      );
    }).join("");
  }

  function renderVehicles() {
    var list = document.getElementById("adm-vehicles-list");
    if (!list) return;
    document.querySelectorAll("[data-v-filter]").forEach(function (b) {
      var active = b.getAttribute("data-v-filter") === state.vFilter;
      b.classList.toggle("adm-btn-save", active);
    });
    var filtered = state.vehicles.filter(function (v) {
      var meta = parseReqMeta(v);
      if (state.vFilter === "requests") return meta.isReq;
      if (state.vFilter === "live") return !meta.isReq;
      return true;
    });
    if (!filtered.length) {
      list.innerHTML = '<div class="adm-empty">Is filter me koi driver/request nahi mila.</div>';
      return;
    }
    var sorted = filtered.slice().sort(function (a, b) {
      var ap = parseReqMeta(a).isReq ? 1 : 0;
      var bp = parseReqMeta(b).isReq ? 1 : 0;
      if (ap !== bp) return bp - ap;
      return (b.id || 0) - (a.id || 0);
    });
    list.innerHTML = sorted.map(function (v) {
      var avail = v.available !== false;
      var meta = parseReqMeta(v);
      var isReq = meta.isReq;
      var stLabel = {
        pending: "Pending Review",
        reviewing: "Under Verification",
        approved: "Approved ✓",
        rejected: "Rejected"
      }[meta.st] || "Pending Review";
      var isVerified = v.badge === true || /verified|true/i.test(String(v.badge || ""));
      var phoneClean = String(v.phone || "").replace(/\D/g, "").slice(-10);
      var waMsg = encodeURIComponent("Namaste " + (v.driver || "Driver") + ", Bandikui Taxi se aapki driver request (" + (v.model || "Cab") + ") ke baare me update hai.");
      return (
        '<div class="adm-card" style="' + (isReq ? "border:2px solid #f59e0b;background:#fffbeb;" : "") + '">' +
          '<div class="adm-card-top">' +
            '<div><strong>' + esc(v.driver || "Driver") + '</strong> ' +
              (isReq
                ? '<span class="adm-badge adm-b-warn">' + esc(stLabel) + '</span>'
                : (isVerified ? '<span class="adm-badge adm-b-info">Verified ✓</span>' : '<span class="adm-badge adm-b-warn">Unverified</span>')) +
              (phoneClean ? ' <span style="font-size:12px;color:#475569;font-weight:700;">&bull; +91 ' + esc(phoneClean) + '</span>' : '') +
              (meta.area ? '<div style="font-size:12px;color:#92400e;margin-top:3px;">Stand/Exp: ' + esc(meta.area) + '</div>' : '') +
            '</div>' +
            '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
              (isReq
                ? '<button type="button" class="adm-btn-sm adm-btn-wa" data-v-approve="' + esc(v.id) + '">Approve &amp; Go Live ✓</button>'
                : '<button type="button" class="adm-btn-sm ' + (isVerified ? "adm-btn-del" : "adm-btn-call") + '" data-v-verify="' + esc(v.id) + '" data-v-verified="' + (isVerified ? "1" : "0") + '">' +
                    (isVerified ? "Remove Verified" : "Give Verified ✓") +
                  '</button>' +
                  '<button type="button" class="adm-btn-sm ' + (avail ? "adm-btn-wa" : "adm-btn-del") + '" data-v-toggle="' + esc(v.id) + '" data-v-avail="' + (avail ? "1" : "0") + '">' +
                    (avail ? "Online" : "Offline") +
                  '</button>') +
              (phoneClean ? '<a class="adm-btn-sm adm-btn-call" href="tel:+91' + esc(phoneClean) + '">Call</a>' : '') +
              (phoneClean ? '<a class="adm-btn-sm adm-btn-wa" href="https://wa.me/91' + esc(phoneClean) + '?text=' + waMsg + '" target="_blank" rel="noopener">WA</a>' : '') +
            '</div>' +
          '</div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;margin:10px 0;padding:10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;align-items:center;">' +
            '<select data-ve-reqst="' + esc(v.id) + '" style="padding:7px 10px;border-radius:8px;border:1px solid #cbd5e1;font-size:12.5px;font-weight:700;">' +
              '<option value="pending"' + (meta.st === "pending" ? " selected" : "") + '>Pending Review</option>' +
              '<option value="reviewing"' + (meta.st === "reviewing" ? " selected" : "") + '>Under Verification</option>' +
              '<option value="approved"' + (meta.st === "approved" ? " selected" : "") + '>Approved &amp; Live ✓</option>' +
              '<option value="rejected"' + (meta.st === "rejected" ? " selected" : "") + '>Rejected / Hold</option>' +
            '</select>' +
            '<input type="text" data-ve-reqnote="' + esc(v.id) + '" value="' + esc(meta.note || "") + '" placeholder="Driver status message (e.g. Kal RC check / Active now)" style="flex:1;min-width:180px;padding:7px 10px;border-radius:8px;border:1px solid #cbd5e1;font-size:12.5px;" />' +
            '<button type="button" class="adm-btn-sm adm-btn-save" data-v-reqsave="' + esc(v.id) + '">Update Status</button>' +
          '</div>' +
          '<div class="adm-edit-grid">' +
            '<input type="text" data-ve-driver="' + esc(v.id) + '" value="' + esc(v.driver || "") + '" placeholder="Driver Name" />' +
            '<input type="text" data-ve-model="' + esc(v.id) + '" value="' + esc(v.model || "") + '" placeholder="Car Model" />' +
            '<select data-ve-type="' + esc(v.id) + '">' +
              '<option value="other"' + (v.type === "other" ? " selected" : "") + '>Eeco / Van</option>' +
              '<option value="hatchback"' + (v.type === "hatchback" ? " selected" : "") + '>Hatchback</option>' +
              '<option value="sedan"' + (v.type === "sedan" ? " selected" : "") + '>Sedan</option>' +
              '<option value="suv"' + (v.type === "suv" ? " selected" : "") + '>SUV / Ertiga</option>' +
              '<option value="tempo"' + (v.type === "tempo" ? " selected" : "") + '>Tempo</option>' +
            '</select>' +
            '<input type="number" data-ve-seats="' + esc(v.id) + '" value="' + esc(v.seats || 4) + '" placeholder="Seats" />' +
            '<input type="number" step="0.1" data-ve-rating="' + esc(v.id) + '" value="' + esc(v.rating || 5.0) + '" placeholder="Rating" />' +
            '<input type="number" data-ve-trips="' + esc(v.id) + '" value="' + esc(v.trips || 0) + '" placeholder="Trips" />' +
            '<label style="display:flex;align-items:center;gap:6px;font-size:13px;font-weight:700;"><input type="checkbox" data-ve-badge="' + esc(v.id) + '"' + (isVerified ? " checked" : "") + ' /> Verified ✓</label>' +
            '<label style="display:flex;align-items:center;gap:6px;font-size:13px;font-weight:700;"><input type="checkbox" data-ve-ac="' + esc(v.id) + '"' + (v.has_ac !== false ? " checked" : "") + ' /> AC</label>' +
          '</div>' +
          '<div class="adm-actions">' +
            '<button type="button" class="adm-btn-sm adm-btn-save" data-v-save="' + esc(v.id) + '">Save Profile</button>' +
            '<button type="button" class="adm-btn-sm adm-btn-del" data-v-del="' + esc(v.id) + '">Remove Driver</button>' +
          '</div>' +
        '</div>'
      );
    }).join("");
  }

  function renderPlaces() {
    var list = document.getElementById("adm-places-list");
    if (!list) return;
    if (!state.places.length) {
      list.innerHTML = '<div class="adm-empty">Koi place nahi mila.</div>';
      return;
    }
    list.innerHTML = state.places.map(function (p) {
      var pid = p.id || p.name;
      return (
        '<div class="adm-card">' +
          '<div class="adm-edit-grid">' +
            '<input type="text" data-pe-name="' + esc(pid) + '" value="' + esc(p.name || "") + '" placeholder="Place Name" />' +
            '<input type="number" data-pe-km="' + esc(pid) + '" value="' + esc(p.km || p.distance_km || 0) + '" placeholder="Km" />' +
          '</div>' +
          '<div class="adm-actions">' +
            '<button type="button" class="adm-btn-sm adm-btn-save" data-p-save="' + esc(pid) + '">Save Place</button>' +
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
    list.innerHTML = state.packages.map(function (k) {
      return (
        '<div class="adm-card">' +
          '<div class="adm-edit-grid">' +
            '<input type="text" data-ke-name="' + esc(k.id) + '" value="' + esc(k.name || k.title || "") + '" placeholder="Package Name" />' +
            '<input type="number" data-ke-km="' + esc(k.id) + '" value="' + esc(k.km || 0) + '" placeholder="Km" />' +
            '<input type="number" data-ke-price="' + esc(k.id) + '" value="' + esc(k.price || k.fare || 0) + '" placeholder="Price ₹" />' +
          '</div>' +
          '<div class="adm-actions">' +
            '<button type="button" class="adm-btn-sm adm-btn-save" data-k-save="' + esc(k.id) + '">Save Package</button>' +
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
      list.innerHTML = '<div class="adm-empty">Abhi localStorage me koi custom review nahi hai. Upar se naya review add karein.</div>';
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
    var cols = ["id", "created_at", "customer_name", "customer_phone", "pickup", "destination", "trip_type", "vehicle_name", "driver_name", "fare", "final_fare", "status"];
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

  async function pollNewBookings() {
    if (sessionStorage.getItem(AUTH_KEY) !== "1") return;
    var client = sb();
    if (!client) return;
    try {
      var res = await client.from("bookings").select("*").order("created_at", { ascending: false }).limit(200);
      if (!res || !res.data || !res.data.length) return;
      var topId = res.data[0].id;
      if (lastTopBookingId !== null && topId !== lastTopBookingId) {
        state.bookings = res.data;
        renderStats();
        if (state.tab === "bookings") renderBookings();
        playAlertBeep();
        toast("New Booking #" + topId + " (" + (res.data[0].customer_name || "Guest") + ")!");
      }
      lastTopBookingId = topId;
    } catch (e) {}
  }

  setInterval(pollNewBookings, 18000);

  document.addEventListener("DOMContentLoaded", function () {
    var gateForm = document.getElementById("adm-gate-form");
    if (gateForm) {
      gateForm.addEventListener("submit", async function (e) {
        e.preventDefault();
        var em = (document.getElementById("adm-email-inp").value || "").trim().toLowerCase();
        var pw = (document.getElementById("adm-pass-inp").value || "").trim();
        var digest = await sha256Hex(AUTH_SALT + ":" + em + "|" + pw);
        if (digest === AUTH_HASH) {
          sessionStorage.setItem(AUTH_KEY, "1");
          document.getElementById("adm-pass-inp").value = "";
          checkAuth();
        } else {
          toast("Galat Email ya Password!", true);
        }
      });
    }

    var lockBtn = document.getElementById("adm-lock");
    if (lockBtn) {
      lockBtn.addEventListener("click", function () {
        sessionStorage.removeItem(AUTH_KEY);
        checkAuth();
      });
    }

    var refBtn = document.getElementById("adm-refresh");
    if (refBtn) refBtn.addEventListener("click", loadAll);

    var csvBtn = document.getElementById("adm-csv");
    if (csvBtn) csvBtn.addEventListener("click", exportCsv);

    document.querySelectorAll("[data-adm-tab]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.tab = btn.getAttribute("data-adm-tab");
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

    var filterSel = document.getElementById("adm-filter-status");
    if (filterSel) {
      filterSel.addEventListener("change", function () {
        state.statusFilter = filterSel.value;
        renderBookings();
      });
    }

    document.addEventListener("change", async function (e) {
      var bid = e.target && e.target.getAttribute("data-b-status");
      if (!bid) return;
      var client = sb();
      if (!client) return;
      var res = await client.from("bookings").update({ status: e.target.value }).eq("id", bid).select();
      if (res.error) return toast("Status update failed: " + res.error.message, true);
      if (!res.data || !res.data.length) return toast("Supabase RLS blocked UPDATE on bookings! Enable UPDATE policy in Supabase.", true);
      var item = state.bookings.find(function (x) { return String(x.id) === String(bid); });
      if (item) item.status = e.target.value;
      renderStats();
      renderBookings();
      toast("Booking #" + bid + " -> " + e.target.value);
    });

    document.addEventListener("click", async function (e) {
      var t = e.target;
      if (!t) return;

      var rSave = t.getAttribute("data-r-save");
      if (rSave !== null) {
        var idx = Number(rSave);
        if (state.reviews[idx]) {
          state.reviews[idx].name = document.querySelector('[data-re-name="' + idx + '"]').value.trim();
          state.reviews[idx].route = document.querySelector('[data-re-route="' + idx + '"]').value.trim();
          state.reviews[idx].rating = Number(document.querySelector('[data-re-rating="' + idx + '"]').value || 5);
          state.reviews[idx].comment = document.querySelector('[data-re-comment="' + idx + '"]').value.trim();
          saveReviews();
          toast("Review updated!");
        }
        return;
      }

      var rDel = t.getAttribute("data-r-del");
      if (rDel !== null && confirm("Review delete karein?")) {
        state.reviews.splice(Number(rDel), 1);
        saveReviews();
        renderReviews();
        return toast("Review deleted");
      }

      var client = sb();
      if (!client) return;

      var fareBid = t.getAttribute("data-b-fare-save");
      if (fareBid) {
        var val = Number(document.querySelector('[data-b-fare-inp="' + fareBid + '"]').value || 0);
        var res = await client.from("bookings").update({ final_fare: val }).eq("id", fareBid).select();
        if (res.error) return toast("Fare save failed: " + res.error.message, true);
        if (!res.data || !res.data.length) return toast("Supabase RLS blocked UPDATE on bookings! Enable UPDATE policy in Supabase.", true);
        var item = state.bookings.find(function (x) { return String(x.id) === String(fareBid); });
        if (item) item.final_fare = val;
        renderStats();
        return toast("Final fare ₹" + val + " saved!");
      }

      var delBid = t.getAttribute("data-b-del");
      if (delBid && confirm("Booking #" + delBid + " delete karein?")) {
        var res = await client.from("bookings").delete().eq("id", delBid).select();
        if (res.error) return toast("Delete failed: " + res.error.message, true);
        if (!res.data || !res.data.length) return toast("Supabase RLS blocked DELETE on bookings! Enable DELETE policy in Supabase.", true);
        state.bookings = state.bookings.filter(function (x) { return String(x.id) !== String(delBid); });
        renderStats();
        return renderBookings();
      }

      var vVer = t.getAttribute("data-v-verify");
      if (vVer) {
        var nextBadge = t.getAttribute("data-v-verified") !== "1";
        var res = await client.from("vehicles").update({ badge: nextBadge }).eq("id", vVer).select();
        if (res.error) return toast("Badge update failed: " + res.error.message, true);
        if (!res.data || !res.data.length) return toast("Supabase RLS blocked UPDATE on vehicles! Enable UPDATE policy in Supabase.", true);
        var v = state.vehicles.find(function (x) { return String(x.id) === String(vVer); });
        if (v) v.badge = nextBadge;
        renderVehicles();
        return toast(nextBadge ? "Verified badge diya gaya ✓" : "Verified badge hataya gaya");
      }

      var vf = t.getAttribute("data-v-filter");
      if (vf) {
        state.vFilter = vf;
        return renderVehicles();
      }

      var vReqSave = t.getAttribute("data-v-reqsave");
      if (vReqSave) {
        var curV = state.vehicles.find(function (x) { return String(x.id) === String(vReqSave); }) || {};
        var oldMeta = parseReqMeta(curV);
        var newSt = document.querySelector('[data-ve-reqst="' + vReqSave + '"]').value;
        var newNote = document.querySelector('[data-ve-reqnote="' + vReqSave + '"]').value.trim();
        var isApp = newSt === "approved";
        var reqPayload = {
          langs: (isApp ? "APPROVED:" : "REQ:") + JSON.stringify({ st: newSt, area: oldMeta.area || "", note: newNote }),
          available: isApp,
          badge: isApp
        };
        var res = await client.from("vehicles").update(reqPayload).eq("id", vReqSave).select();
        if (res.error) return toast("Status update failed: " + res.error.message, true);
        if (!res.data || !res.data.length) return toast("Supabase RLS blocked UPDATE on vehicles! Enable UPDATE policy in Supabase.", true);
        Object.assign(curV, reqPayload);
        renderStats();
        renderVehicles();
        return toast("Driver request status updated: " + newSt);
      }

      var vApp = t.getAttribute("data-v-approve");
      if (vApp) {
        var curV = state.vehicles.find(function (x) { return String(x.id) === String(vApp); }) || {};
        var oldMeta = parseReqMeta(curV);
        var noteEl = document.querySelector('[data-ve-reqnote="' + vApp + '"]');
        var appNote = noteEl ? noteEl.value.trim() : (oldMeta.note || "");
        var appPayload = {
          langs: "APPROVED:" + JSON.stringify({ st: "approved", area: oldMeta.area || "", note: appNote }),
          available: true,
          badge: true
        };
        var res = await client.from("vehicles").update(appPayload).eq("id", vApp).select();
        if (res.error) return toast("Approve failed: " + res.error.message, true);
        if (!res.data || !res.data.length) return toast("Supabase RLS blocked UPDATE on vehicles! Enable UPDATE policy in Supabase.", true);
        Object.assign(curV, appPayload);
        renderStats();
        renderVehicles();
        return toast("Driver approved & live on site ✓");
      }

      var vTog = t.getAttribute("data-v-toggle");
      if (vTog) {
        var nextAvail = t.getAttribute("data-v-avail") !== "1";
        var res = await client.from("vehicles").update({ available: nextAvail }).eq("id", vTog).select();
        if (res.error) return toast("Update failed: " + res.error.message, true);
        if (!res.data || !res.data.length) return toast("Supabase RLS blocked UPDATE on vehicles! Enable UPDATE policy in Supabase.", true);
        var v = state.vehicles.find(function (x) { return String(x.id) === String(vTog); });
        if (v) v.available = nextAvail;
        renderStats();
        renderVehicles();
        return toast("Driver status updated");
      }

      var vSave = t.getAttribute("data-v-save");
      if (vSave) {
        var payload = {
          driver: document.querySelector('[data-ve-driver="' + vSave + '"]').value.trim(),
          model: document.querySelector('[data-ve-model="' + vSave + '"]').value.trim(),
          type: document.querySelector('[data-ve-type="' + vSave + '"]').value,
          seats: Number(document.querySelector('[data-ve-seats="' + vSave + '"]').value || 4),
          rating: Number(document.querySelector('[data-ve-rating="' + vSave + '"]').value || 5.0),
          trips: Number(document.querySelector('[data-ve-trips="' + vSave + '"]').value || 0),
          badge: document.querySelector('[data-ve-badge="' + vSave + '"]').checked,
          has_ac: document.querySelector('[data-ve-ac="' + vSave + '"]').checked
        };
        var res = await client.from("vehicles").update(payload).eq("id", vSave).select();
        if (res.error) return toast("Profile save failed: " + res.error.message, true);
        if (!res.data || !res.data.length) return toast("Supabase RLS blocked UPDATE on vehicles! Enable UPDATE policy in Supabase.", true);
        var v = state.vehicles.find(function (x) { return String(x.id) === String(vSave); });
        if (v) Object.assign(v, payload);
        renderVehicles();
        return toast("Driver profile saved!");
      }

      var vDel = t.getAttribute("data-v-del");
      if (vDel && confirm("Driver #" + vDel + " remove karein?")) {
        var res = await client.from("vehicles").delete().eq("id", vDel).select();
        if (res.error) return toast("Delete failed: " + res.error.message, true);
        if (!res.data || !res.data.length) return toast("Supabase RLS blocked DELETE on vehicles! Enable DELETE policy in Supabase.", true);
        state.vehicles = state.vehicles.filter(function (x) { return String(x.id) !== String(vDel); });
        renderStats();
        return renderVehicles();
      }

      var pSave = t.getAttribute("data-p-save");
      if (pSave) {
        var pPayload = {
          name: document.querySelector('[data-pe-name="' + pSave + '"]').value.trim(),
          km: Number(document.querySelector('[data-pe-km="' + pSave + '"]').value || 0)
        };
        var res = await client.from("places").update(pPayload).eq("id", pSave).select();
        if (res.error) return toast("Place save failed: " + res.error.message, true);
        if (!res.data || !res.data.length) return toast("Supabase RLS blocked UPDATE on places! Enable UPDATE policy in Supabase.", true);
        var p = state.places.find(function (x) { return String(x.id || x.name) === String(pSave); });
        if (p) Object.assign(p, pPayload);
        return toast("Place updated!");
      }

      var pDel = t.getAttribute("data-p-del");
      if (pDel && confirm("Place delete karein?")) {
        var res = await client.from("places").delete().eq("id", pDel).select();
        if (res.error) return toast("Delete failed: " + res.error.message, true);
        if (!res.data || !res.data.length) return toast("Supabase RLS blocked DELETE on places! Enable DELETE policy in Supabase.", true);
        state.places = state.places.filter(function (x) { return String(x.id || x.name) !== String(pDel); });
        return renderPlaces();
      }

      var kSave = t.getAttribute("data-k-save");
      if (kSave) {
        var kPayload = {
          name: document.querySelector('[data-ke-name="' + kSave + '"]').value.trim(),
          km: Number(document.querySelector('[data-ke-km="' + kSave + '"]').value || 0),
          price: Number(document.querySelector('[data-ke-price="' + kSave + '"]').value || 0)
        };
        var res = await client.from("packages").update(kPayload).eq("id", kSave).select();
        if (res.error) return toast("Package save failed: " + res.error.message, true);
        if (!res.data || !res.data.length) return toast("Supabase RLS blocked UPDATE on packages! Enable UPDATE policy in Supabase.", true);
        var k = state.packages.find(function (x) { return String(x.id) === String(kSave); });
        if (k) Object.assign(k, kPayload);
        return toast("Package updated!");
      }

      var kDel = t.getAttribute("data-k-del");
      if (kDel && confirm("Package delete karein?")) {
        var res = await client.from("packages").delete().eq("id", kDel).select();
        if (res.error) return toast("Delete failed: " + res.error.message, true);
        if (!res.data || !res.data.length) return toast("Supabase RLS blocked DELETE on packages! Enable DELETE policy in Supabase.", true);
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
        var payload = {
          driver: document.getElementById("v-driver").value.trim(),
          phone: (document.getElementById("v-phone") ? document.getElementById("v-phone").value.trim() : "") || "8094006019",
          model: document.getElementById("v-model").value.trim(),
          year: new Date().getFullYear(),
          type: document.getElementById("v-type").value,
          seats: Number(document.getElementById("v-seats").value || 4),
          base_km: 12,
          ac_km: 14,
          langs: "Hindi",
          has_ac: document.getElementById("v-ac").checked,
          available: true,
          rating: 5.0,
          trips: 0,
          badge: true
        };
        var res = await client.from("vehicles").insert([payload]).select();
        if (res.error) return toast("Add driver failed: " + res.error.message, true);
        if (res.data && res.data[0]) state.vehicles.push(res.data[0]);
        addV.reset();
        renderStats();
        renderVehicles();
        toast("Driver added!");
      });
    }

    var addP = document.getElementById("adm-add-place");
    if (addP) {
      addP.addEventListener("submit", async function (e) {
        e.preventDefault();
        var client = sb();
        if (!client) return;
        var payload = {
          name: document.getElementById("p-name").value.trim(),
          km: Number(document.getElementById("p-km").value || 0)
        };
        var res = await client.from("places").insert([payload]).select();
        if (res.error) return toast("Add place failed: " + res.error.message, true);
        if (res.data && res.data[0]) state.places.push(res.data[0]);
        addP.reset();
        renderPlaces();
        toast("Place added!");
      });
    }

    var addK = document.getElementById("adm-add-package");
    if (addK) {
      addK.addEventListener("submit", async function (e) {
        e.preventDefault();
        var client = sb();
        if (!client) return;
        var payload = {
          name: document.getElementById("k-name").value.trim(),
          km: Number(document.getElementById("k-km").value || 80),
          price: Number(document.getElementById("k-price").value || 1700)
        };
        var res = await client.from("packages").insert([payload]).select();
        if (res.error) return toast("Add package failed: " + res.error.message, true);
        if (res.data && res.data[0]) state.packages.push(res.data[0]);
        addK.reset();
        renderPackages();
        toast("Package added!");
      });
    }

    var addR = document.getElementById("adm-add-review");
    if (addR) {
      addR.addEventListener("submit", function (e) {
        e.preventDefault();
        state.reviews.unshift({
          name: document.getElementById("r-name").value.trim(),
          route: document.getElementById("r-route").value.trim(),
          rating: Number(document.getElementById("r-rating").value || 5),
          comment: document.getElementById("r-comment").value.trim()
        });
        saveReviews();
        addR.reset();
        renderReviews();
        toast("Review added!");
      });
    }

    checkAuth();
  });
})();
