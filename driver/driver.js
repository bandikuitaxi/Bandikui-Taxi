(function () {
  "use strict";

  var STORAGE_AUTH = "bt_drv_auth_v2";
  var STORAGE_CONTACTED = "bt_drv_contacted_v1";
  var OWNER_WA = "918094006019";

  var state = {
    phone: "",
    sig: "",
    driver: null,
    meta: null,
    rides: [],
    tab: "rides",
    rFilter: "active",
    duty: "on",
    contacted: {}
  };

  try {
    var savedC = JSON.parse(localStorage.getItem(STORAGE_CONTACTED) || "{}");
    if (savedC && typeof savedC === "object") state.contacted = savedC;
  } catch (e) {}

  function sb() {
    return window.BC_SB || null;
  }

  function cleanPhone10(p) {
    return String(p || "").replace(/\D/g, "").slice(-10);
  }

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  async function sha256Hex(str) {
    var buf = new TextEncoder().encode(str);
    var hashBuf = await crypto.subtle.digest("SHA-256", buf);
    return Array.from(new Uint8Array(hashBuf))
      .map(function (b) { return b.toString(16).padStart(2, "0"); })
      .join("");
  }

  function toast(msg, isErr) {
    var el = document.getElementById("drv-toast");
    if (!el) return;
    el.textContent = msg;
    el.style.background = isErr ? "#fef2f2" : "#f0fdf4";
    el.style.color = isErr ? "#b91c1c" : "#15803d";
    el.style.borderColor = isErr ? "#fecaca" : "#bbf7d0";
    el.style.display = "block";
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.style.display = "none"; }, 3200);
  }

  function showGateMsg(msg, bg, fg, bd) {
    var el = document.getElementById("drv-gate-msg");
    if (!el) return;
    el.textContent = msg;
    el.style.display = "block";
    el.style.background = bg || "#fef2f2";
    el.style.color = fg || "#b91c1c";
    el.style.border = "1px solid " + (bd || "#fecaca");
  }

  function parseDriverMeta(v) {
    var raw = String((v && v.langs) || "");
    if (raw.indexOf("REQ:") === 0 || raw.indexOf("APPROVED:") === 0) {
      try {
        var obj = JSON.parse(raw.slice(raw.indexOf(":") + 1));
        return {
          isReq: raw.indexOf("REQ:") === 0,
          st: obj.st || (raw.indexOf("APPROVED:") === 0 ? "approved" : "pending"),
          area: obj.area || "",
          note: obj.note || "",
          dl_no: obj.dl_no || "",
          duty: obj.duty || "",
          pin_salt: obj.pin_salt || "",
          pin_hash: obj.pin_hash || "",
          docs: obj.docs || null
        };
      } catch (e) {}
    }
    if (raw.indexOf("PENDING") === 0) {
      return { isReq: true, st: "pending", area: raw.replace(/^PENDING\|?/, ""), note: "", dl_no: "", duty: "", pin_salt: "", pin_hash: "", docs: null };
    }
    return { isReq: false, st: "approved", area: "", note: "", dl_no: "", duty: "", pin_salt: "", pin_hash: "", docs: null };
  }

  function dutyStorageKey(phone10) {
    return "bt_drv_duty_" + phone10;
  }

  function markContacted(bid) {
    state.contacted[String(bid)] = true;
    try { localStorage.setItem(STORAGE_CONTACTED, JSON.stringify(state.contacted)); } catch (e) {}
  }

  function renderDutyCard() {
    var isOn = state.duty === "on";
    var card = document.getElementById("drv-duty-card");
    var btn = document.getElementById("drv-duty-toggle");
    var txt = document.getElementById("drv-duty-btn-txt");
    var title = document.getElementById("drv-duty-title");
    var sub = document.getElementById("drv-duty-sub");
    if (card) card.classList.toggle("is-off", !isOn);
    if (btn) {
      btn.classList.toggle("is-on", isOn);
      btn.classList.toggle("is-off", !isOn);
    }
    if (txt) txt.textContent = isOn ? "ON DUTY" : "OFF DUTY";
    if (title) title.textContent = isOn ? "On Duty & Ready" : "Off Duty";
    if (sub) sub.textContent = isOn ? "Aap duty par hain — assigned rides niche dikhengi" : "Abhi aap Off Duty hain — tap karke On Duty karein";
  }

  function renderStats() {
    var active = 0, done = 0, earn = 0;
    state.rides.forEach(function (b) {
      var st = String(b.status || "pending").toLowerCase();
      if (st === "pending" || st === "confirmed") active++;
      else if (st === "completed") {
        done++;
        var f = Number(b.final_fare || b.estimated_fare || 0);
        if (!isNaN(f)) earn += f;
      }
    });
    var set = function (id, val) {
      var el = document.getElementById(id);
      if (el) el.textContent = String(val);
    };
    set("ds-active", active);
    set("ds-done", done);
    set("ds-total", state.rides.length);
    set("ds-earn", "\u20B9" + earn.toLocaleString("en-IN"));

    var badge = document.getElementById("drv-tab-badge");
    if (badge) {
      badge.textContent = active > 99 ? "99+" : String(active);
      badge.classList.toggle("show", active > 0);
    }
  }

  function renderRides() {
    var list = document.getElementById("drv-rides-list");
    if (!list) return;
    document.querySelectorAll("#drv-ride-chips [data-r-filter]").forEach(function (c) {
      c.classList.toggle("active", c.getAttribute("data-r-filter") === state.rFilter);
    });
    var filtered = state.rides.filter(function (b) {
      var st = String(b.status || "pending").toLowerCase();
      if (state.rFilter === "active") return st === "pending" || st === "confirmed";
      if (state.rFilter === "completed") return st === "completed";
      return true;
    });
    if (!filtered.length) {
      list.innerHTML = '<div class="drv-empty">' +
        (state.rFilter === "active"
          ? "Abhi koi active ride assigned nahi hai. Nayi booking milne par yahin dikhegi."
          : "Is category me koi ride nahi mili.") +
      '</div>';
      return;
    }
    list.innerHTML = filtered.map(function (b) {
      var st = String(b.status || "pending").toLowerCase();
      var needsReview = st === "pending" || (st === "confirmed" && !(Number(b.final_fare) > 0));
      var bCls = st === "completed" ? "drv-b-ok" : (needsReview ? "drv-b-warn" : (st === "confirmed" ? "drv-b-info" : "drv-b-err"));
      var badgeTxt = needsReview ? "NEW RIDE OFFER" : (st === "confirmed" ? "APPROVED • LOCKED ✓" : st.toUpperCase());
      var custPhone = cleanPhone10(b.customer_phone);
      var fare = b.final_fare || b.estimated_fare || "";
      var dt = b.created_at ? new Date(b.created_at).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "";
      var waMsg = encodeURIComponent(
        "Namaste " + (b.customer_name || "Guest") + " ji, main " + ((state.driver && state.driver.driver) || "Bandikui Taxi Driver") +
        " (" + ((state.driver && state.driver.model) || "Cab") + ") bol raha hoon aapki Booking #" + b.id + " (" + (b.pickup || "") + " -> " + (b.destination || "") + ") ke kiraye aur timing ke liye."
      );
      var isContacted = Boolean(state.contacted[String(b.id)]);

      var bodyActions = "";
      if (needsReview) {
        bodyActions =
          '<div class="drv-offer-box">' +
            '<div style="font-size:12px;font-weight:800;color:#92400e;margin-bottom:8px;">' +
              (isContacted
                ? '&#10003; Customer contacted — ab final kiraya lock karke Approve ya Reject karein:'
                : 'Step 1: Pehle Customer ko Call / WA karke route &amp; kiraya finalize karein:') +
            '</div>' +
            '<div class="drv-contact-grid">' +
              (custPhone ? '<a class="drv-btn-sm" style="background:#eff6ff;color:#1d4ed8;border-color:#93c5fd;" data-ride-contact="' + esc(b.id) + '" href="tel:+91' + esc(custPhone) + '"><i data-lucide="phone" style="width:14px;height:14px;"></i><span>Call Customer</span></a>' : '') +
              (custPhone ? '<a class="drv-btn-sm" style="background:#f0fdf4;color:#15803d;border-color:#86efac;" data-ride-contact="' + esc(b.id) + '" href="https://wa.me/91' + esc(custPhone) + '?text=' + waMsg + '" target="_blank" rel="noopener"><i data-lucide="message-circle" style="width:14px;height:14px;"></i><span>WhatsApp</span></a>' : '') +
            '</div>' +
            '<div class="drv-fare-row">' +
              '<span>Final Fare &#8377;</span>' +
              '<input type="number" min="50" data-offer-fare="' + esc(b.id) + '" value="' + esc(fare) + '" placeholder="Agreed amount"' + (isContacted ? '' : ' disabled') + ' />' +
            '</div>' +
            '<div class="drv-decision-grid">' +
              '<button type="button" class="drv-btn-sm" style="background:#16a34a;color:#fff;border-color:#15803d;" data-ride-accept="' + esc(b.id) + '"' + (isContacted ? '' : ' disabled') + '>Lock Fare &amp; Approve &#10003;</button>' +
              '<button type="button" class="drv-btn-sm" style="background:#fef2f2;color:#b91c1c;border-color:#fca5a5;" data-ride-reject="' + esc(b.id) + '"' + (isContacted ? '' : ' disabled') + '>Reject Ride</button>' +
            '</div>' +
          '</div>';
      } else {
        bodyActions =
          '<div class="drv-actions">' +
            (custPhone ? '<a class="drv-btn-sm" style="background:#eff6ff;color:#1d4ed8;border-color:#93c5fd;" href="tel:+91' + esc(custPhone) + '"><i data-lucide="phone" style="width:13px;height:13px;"></i><span>Call</span></a>' : '') +
            (custPhone ? '<a class="drv-btn-sm" style="background:#f0fdf4;color:#15803d;border-color:#86efac;" href="https://wa.me/91' + esc(custPhone) + '?text=' + waMsg + '" target="_blank" rel="noopener"><i data-lucide="message-circle" style="width:13px;height:13px;"></i><span>WhatsApp</span></a>' : '') +
            (st === "confirmed" ? '<button type="button" class="drv-btn-sm full" style="background:#2563eb;color:#fff;border-color:#1d4ed8;" data-ride-done="' + esc(b.id) + '">Mark Ride Completed &#10003;</button>' : '') +
          '</div>';
      }

      return (
        '<div class="drv-card' + (needsReview ? ' drv-card-offer' : '') + '">' +
          '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">' +
            '<div>' +
              '<strong style="font-size:15.5px;color:#0f172a;">' + esc(b.customer_name || "Customer") + '</strong>' +
              '<div style="font-size:12px;color:#64748b;font-weight:600;margin-top:2px;">#' + esc(b.id) + (dt ? ' &bull; ' + esc(dt) : '') + (custPhone ? ' &bull; +91 ' + esc(custPhone) : '') + '</div>' +
            '</div>' +
            '<span class="drv-badge ' + bCls + '">' + esc(badgeTxt) + '</span>' +
          '</div>' +
          '<div class="drv-route-box">' +
            '<div><b>Pickup:</b> ' + esc(b.pickup || "-") + '</div>' +
            '<div><b>Drop:</b> ' + esc(b.destination || "-") + '</div>' +
            (b.travel_datetime ? '<div><b>Time:</b> ' + esc(b.travel_datetime) + '</div>' : '') +
          '</div>' +
          '<div style="display:flex;flex-wrap:wrap;gap:8px 14px;font-size:12.5px;color:#475569;">' +
            '<span><b>Trip:</b> ' + esc(b.trip_type || "-") + ' &bull; ' + esc(b.ac_preference || "AC") + '</span>' +
            (fare ? '<span><b>' + (b.final_fare ? "Locked Fare:" : "Est. Fare:") + '</b> <strong style="color:#15803d;">&#8377;' + esc(fare) + '</strong></span>' : '') +
            (b.passengers ? '<span><b>Pax:</b> ' + esc(b.passengers) + '</span>' : '') +
          '</div>' +
          bodyActions +
        '</div>'
      );
    }).join("");
    if (window.lucide) lucide.createIcons();
  }

  function renderProfile() {
    var el = document.getElementById("drv-profile-card");
    if (!el || !state.driver) return;
    var v = state.driver;
    var m = state.meta || parseDriverMeta(v);
    var docs = m.docs || {};
    var kycItems = [
      ["dl", "Driving License"],
      ["rc", "Vehicle RC"],
      ["aadhaar", "Aadhaar Front"],
      ["aadhaar_back", "Aadhaar Back"],
      ["car", "Vehicle Photo"]
    ];
    var isVer = v.badge === true || /verified|true/i.test(String(v.badge || ""));
    el.innerHTML =
      '<div class="drv-card">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">' +
          '<div>' +
            '<div style="font-size:12px;font-weight:700;color:#64748b;">Driver Partner #DRV-' + esc(v.id) + '</div>' +
            '<h3 style="margin:2px 0 0;font-size:20px;font-weight:800;">' + esc(v.driver || "Driver") + '</h3>' +
            '<div style="font-size:13px;color:#475569;margin-top:2px;">+91 ' + esc(state.phone) + '</div>' +
          '</div>' +
          (isVer ? '<span class="drv-badge drv-b-ok">Verified Partner &#10003;</span>' : '<span class="drv-badge drv-b-warn">Approved</span>') +
        '</div>' +
        '<div class="drv-route-box" style="margin-top:12px;">' +
          '<div><b>Vehicle:</b> ' + esc(v.model || "-") + ' (' + esc(v.seats || 4) + ' Seats &bull; ' + (v.has_ac !== false ? "AC" : "Non-AC") + ')</div>' +
          (m.dl_no ? '<div><b>DL No:</b> ' + esc(m.dl_no) + '</div>' : '') +
          (m.area ? '<div><b>Base Stand / Exp:</b> ' + esc(m.area) + '</div>' : '') +
          '<div><b>Completed Trips:</b> ' + esc(v.trips || 0) + ' &bull; <b>Rating:</b> ' + esc(v.rating || 5.0) + ' &#9733;</div>' +
        '</div>' +
        (m.note ? '<div style="padding:10px 12px;border-radius:12px;background:#fefce8;border:1px solid #fde047;font-size:12.5px;color:#854d0e;margin-bottom:10px;"><b>Owner Note:</b> ' + esc(m.note) + '</div>' : '') +
        '<div style="font-size:12.5px;font-weight:800;color:#0f172a;margin-top:12px;">KYC Documents Status</div>' +
        '<div class="drv-kyc-grid">' +
          kycItems.map(function (it) {
            var ok = Boolean(docs[it[0]]);
            return '<div class="drv-kyc-item' + (ok ? '' : ' miss') + '"><span>' + esc(it[1]) + '</span><span>' + (ok ? 'Verified &#10003;' : 'On File') + '</span></div>';
          }).join("") +
        '</div>' +
      '</div>';
  }

  function renderTab() {
    ["rides", "profile", "support"].forEach(function (t) {
      var pane = document.getElementById("dpane-" + t);
      if (pane) pane.style.display = state.tab === t ? "block" : "none";
      document.querySelectorAll('[data-drv-tab="' + t + '"]').forEach(function (btn) {
        btn.classList.toggle("active", state.tab === t);
      });
    });
    if (state.tab === "rides") renderRides();
    else if (state.tab === "profile") renderProfile();
    if (window.lucide) lucide.createIcons();
  }

  async function authenticateAndSync(phone10, pinPlain, savedSig, silent) {
    var client = sb();
    if (!client || !phone10) return false;
    var refBtn = document.getElementById("drv-refresh-btn");
    if (refBtn) refBtn.style.opacity = "0.55";
    try {
      var [vRes, bRes] = await Promise.all([
        client.from("vehicles").select("*").order("id", { ascending: false }),
        client.from("bookings").select("*").order("created_at", { ascending: false }).limit(200)
      ]);
      if (vRes.error) throw new Error(vRes.error.message || "Vehicles query error");
      var rows = vRes.data || [];
      var match = rows.find(function (r) { return cleanPhone10(r.phone) === phone10; });
      if (!match) {
        if (!silent) showGateMsg("Is mobile number (+91 " + phone10 + ") par koi registered driver profile nahi mila.");
        return false;
      }
      var meta = parseDriverMeta(match);
      if (meta.isReq && meta.st !== "approved") {
        var stText = meta.st === "rejected"
          ? "Aapki request abhi hold/rejected hai. " + (meta.note ? ("Note: " + meta.note) : "Kripya Owner Team se baat karein.")
          : "Aapka KYC approval abhi Review me hai. Admin Approve karne par aapko Login Password mil jayega.";
        showGateMsg(stText, "#fef9c3", "#92400e", "#fde047");
        return false;
      }

      if (!meta.pin_hash || !meta.pin_salt) {
        if (!silent) showGateMsg("Aapka Driver Password abhi set nahi hai. Owner Team (+91 8094006019) se apna Password lein.");
        return false;
      }

      var expectedSig = meta.pin_hash;
      if (pinPlain) {
        var computed = await sha256Hex("bt_drv_pin_v1:" + meta.pin_salt + ":" + pinPlain);
        if (computed !== expectedSig) {
          if (!silent) showGateMsg("Galat Driver Password / PIN! Sahi password daalein ya Owner Team se reset karwayein.");
          return false;
        }
      } else if (!savedSig || savedSig !== expectedSig) {
        if (!silent) showGateMsg("Session expire ho gaya hai. Kripya apna Driver Password dobara daalein.");
        try { localStorage.removeItem(STORAGE_AUTH); } catch (e) {}
        return false;
      }

      state.phone = phone10;
      state.sig = expectedSig;
      state.driver = match;
      state.meta = meta;
      try { localStorage.setItem(STORAGE_AUTH, JSON.stringify({ phone: phone10, sig: expectedSig })); } catch (e) {}

      if (meta.duty === "on" || meta.duty === "off") {
        state.duty = meta.duty;
      } else {
        try {
          var savedDuty = localStorage.getItem(dutyStorageKey(phone10));
          state.duty = savedDuty === "off" ? "off" : "on";
        } catch (e) { state.duty = "on"; }
      }

      var drvNameLower = String(match.driver || "").trim().toLowerCase();
      var prevCount = state.rides.length;
      state.rides = (bRes.data || []).filter(function (b) {
        var bp = cleanPhone10(b.driver_phone);
        var bn = String(b.driver_name || "").trim().toLowerCase();
        return (bp && bp === phone10) || (drvNameLower && bn && bn === drvNameLower);
      });

      var headEl = document.getElementById("drv-head-name");
      if (headEl) headEl.textContent = match.driver || "BT Driver";
      var carSub = document.getElementById("drv-car-sub");
      if (carSub) carSub.textContent = (match.model || "Cab") + " • +91 " + phone10;
      var waEl = document.getElementById("drv-owner-wa");
      if (waEl) {
        waEl.href = "https://wa.me/" + OWNER_WA + "?text=" + encodeURIComponent(
          "Namaste Bandikui Taxi Owner Team! Main " + (match.driver || "Driver") + " (+91 " + phone10 + ") bol raha hoon."
        );
      }

      document.getElementById("drv-gate").style.display = "none";
      document.getElementById("drv-app").style.display = "block";
      renderDutyCard();
      renderStats();
      renderTab();

      if (!silent) toast("Signed in & rides synced ✓");
      else if (state.rides.length > prevCount) toast("Nayi ride assign hui hai!");
      return true;
    } catch (err) {
      if (!silent) showGateMsg("Network error: " + (err.message || "Try again"));
      return false;
    } finally {
      if (refBtn) refBtn.style.opacity = "1";
    }
  }

  document.addEventListener("DOMContentLoaded", function () {
    var phoneInp = document.getElementById("drv-phone-inp");
    var pinInp = document.getElementById("drv-pin-inp");
    var eyeBtn = document.getElementById("drv-pin-eye");
    var loginForm = document.getElementById("drv-login-form");

    if (eyeBtn && pinInp) {
      eyeBtn.addEventListener("click", function () {
        var isPwd = pinInp.type === "password";
        pinInp.type = isPwd ? "text" : "password";
        eyeBtn.textContent = isPwd ? "Hide" : "Show";
      });
    }

    var urlPhone = "";
    try {
      var sp = new URLSearchParams(window.location.search);
      urlPhone = cleanPhone10(sp.get("phone") || "");
    } catch (e) {}

    var savedAuth = null;
    try { savedAuth = JSON.parse(localStorage.getItem(STORAGE_AUTH) || "null"); } catch (e) {}

    if (urlPhone && phoneInp) phoneInp.value = urlPhone;
    else if (savedAuth && savedAuth.phone && phoneInp) phoneInp.value = savedAuth.phone;

    if (savedAuth && /^[6-9]\d{9}$/.test(savedAuth.phone) && savedAuth.sig && (!urlPhone || urlPhone === savedAuth.phone)) {
      authenticateAndSync(savedAuth.phone, "", savedAuth.sig, true);
    }

    if (loginForm) {
      loginForm.addEventListener("submit", async function (e) {
        e.preventDefault();
        var ph = cleanPhone10(phoneInp ? phoneInp.value : "");
        var pw = String(pinInp ? pinInp.value : "").trim();
        if (!/^[6-9]\d{9}$/.test(ph)) {
          showGateMsg("Kripya sahi 10-digit registered mobile number daalein.");
          return;
        }
        if (!pw || pw.length < 4) {
          showGateMsg("Kripya apna Driver Password / PIN daalein.");
          return;
        }
        var btn = document.getElementById("drv-login-btn");
        if (btn) { btn.disabled = true; btn.textContent = "Verifying..."; }
        await authenticateAndSync(ph, pw, "", false);
        if (btn) { btn.disabled = false; btn.textContent = "Sign In to Driver App \u2192"; }
      });
    }

    var dutyBtn = document.getElementById("drv-duty-toggle");
    if (dutyBtn) {
      dutyBtn.addEventListener("click", async function () {
        if (!state.phone) return;
        var nextDuty = state.duty === "on" ? "off" : "on";
        state.duty = nextDuty;
        try { localStorage.setItem(dutyStorageKey(state.phone), nextDuty); } catch (e) {}
        renderDutyCard();
        var client = sb();
        if (client && typeof client.rpc === "function") {
          try {
            var r = await client.rpc("driver_set_duty", { p_phone: state.phone, p_duty: nextDuty });
            if (r && !r.error && r.data === true) {
              toast(nextDuty === "on" ? "Duty ON — Aap available hain ✓" : "Duty OFF set ✓");
              return;
            }
          } catch (err) {}
        }
        toast(nextDuty === "on" ? "Duty ON ✓" : "Duty OFF ✓");
      });
    }

    document.addEventListener("click", async function (e) {
      var contactLink = e.target && e.target.closest ? e.target.closest("[data-ride-contact]") : null;
      if (contactLink) {
        var cid = contactLink.getAttribute("data-ride-contact");
        markContacted(cid);
        setTimeout(function () { renderRides(); }, 250);
        return;
      }

      var t = e.target && e.target.closest ? e.target.closest("[data-drv-tab],[data-r-filter],[data-ride-accept],[data-ride-reject],[data-ride-done]") : null;
      if (!t) return;

      var tab = t.getAttribute("data-drv-tab");
      if (tab) {
        state.tab = tab;
        renderTab();
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }

      var rf = t.getAttribute("data-r-filter");
      if (rf) {
        state.rFilter = rf;
        renderRides();
        return;
      }

      var client = sb();

      var accId = t.getAttribute("data-ride-accept");
      if (accId) {
        if (!state.contacted[String(accId)]) {
          return toast("Pehle Customer ko Call / WA karke kiraya final karein!", true);
        }
        var fInp = document.querySelector('[data-offer-fare="' + accId + '"]');
        var fVal = Number(fInp ? fInp.value : 0);
        if (!fVal || fVal < 50) {
          return toast("Kripya final agreed fare (₹) enter karein!", true);
        }
        var rAcc = state.rides.find(function (x) { return String(x.id) === String(accId); });
        if (rAcc) { rAcc.status = "confirmed"; rAcc.final_fare = fVal; }
        renderStats();
        renderRides();
        if (client && typeof client.rpc === "function") {
          try {
            var aRes = await client.rpc("driver_update_ride", {
              p_booking_id: Number(accId),
              p_phone: state.phone,
              p_status: "confirmed",
              p_final_fare: fVal
            });
            if (aRes && !aRes.error && aRes.data === true) {
              return toast("Fare ₹" + fVal + " locked & Ride Approved ✓");
            }
          } catch (err) {}
        }
        return toast("Ride #" + accId + " approved (₹" + fVal + ") ✓");
      }

      var rejId = t.getAttribute("data-ride-reject");
      if (rejId) {
        if (!state.contacted[String(rejId)]) {
          return toast("Direct reject na karein — pehle Customer se Call / WA par baat karein!", true);
        }
        if (!confirm("Customer se baat karne ke baad kya aap Ride #" + rejId + " reject karna chahte hain?")) return;
        state.rides = state.rides.filter(function (x) { return String(x.id) !== String(rejId); });
        renderStats();
        renderRides();
        if (client && typeof client.rpc === "function") {
          try {
            await client.rpc("driver_update_ride", {
              p_booking_id: Number(rejId),
              p_phone: state.phone,
              p_status: "rejected",
              p_final_fare: null
            });
          } catch (err) {}
        }
        return toast("Ride #" + rejId + " rejected & returned to Dispatch");
      }

      var doneId = t.getAttribute("data-ride-done");
      if (doneId && confirm("Ride #" + doneId + " Completed mark karein?")) {
        var rObj = state.rides.find(function (x) { return String(x.id) === String(doneId); });
        if (rObj) rObj.status = "completed";
        renderStats();
        renderRides();
        if (client && typeof client.rpc === "function") {
          try {
            var res = await client.rpc("driver_update_ride", {
              p_booking_id: Number(doneId),
              p_phone: state.phone,
              p_status: "completed",
              p_final_fare: rObj && rObj.final_fare ? Number(rObj.final_fare) : null
            });
            if (res && !res.error && res.data === true) return toast("Ride #" + doneId + " Completed ✓");
          } catch (err) {}
        }
        toast("Ride #" + doneId + " marked Completed ✓");
      }
    });

    var refBtn = document.getElementById("drv-refresh-btn");
    if (refBtn) refBtn.addEventListener("click", function () {
      if (state.phone && state.sig) authenticateAndSync(state.phone, "", state.sig, false);
    });

    var logoutBtn = document.getElementById("drv-logout-btn");
    if (logoutBtn) {
      logoutBtn.addEventListener("click", function () {
        try { localStorage.removeItem(STORAGE_AUTH); } catch (e) {}
        state.driver = null;
        state.phone = "";
        state.sig = "";
        state.rides = [];
        document.getElementById("drv-app").style.display = "none";
        document.getElementById("drv-gate").style.display = "flex";
        if (pinInp) pinInp.value = "";
        var gm = document.getElementById("drv-gate-msg");
        if (gm) gm.style.display = "none";
      });
    }

    var deferredPrompt = null;
    var installBtns = ["drv-install-btn", "drv-gate-install", "drv-support-install"]
      .map(function (id) { return document.getElementById(id); })
      .filter(Boolean);

    window.addEventListener("beforeinstallprompt", function (ev) {
      ev.preventDefault();
      deferredPrompt = ev;
      installBtns.forEach(function (b) { b.style.display = "inline-flex"; });
    });

    installBtns.forEach(function (b) {
      b.addEventListener("click", async function () {
        if (!deferredPrompt) {
          toast("Chrome menu (⋮) -> 'Add to Home screen / Install App' tap karein");
          return;
        }
        deferredPrompt.prompt();
        try { await deferredPrompt.userChoice; } catch (err) {}
        deferredPrompt = null;
        installBtns.forEach(function (x) { if (x.id !== "drv-support-install") x.style.display = "none"; });
      });
    });

    setInterval(function () {
      if (state.driver && state.phone && state.sig && document.visibilityState === "visible") {
        authenticateAndSync(state.phone, "", state.sig, true);
      }
    }, 20000);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" }).then(function (reg) {
        if (reg && reg.update) reg.update().catch(function () {});
      }).catch(function () {});
    }
  });
})();
