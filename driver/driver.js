(function () {
  "use strict";

  var STORAGE_PHONE = "bt_drv_phone_v1";
  var OWNER_WA = "918094006019";

  var state = {
    phone: "",
    driver: null,
    meta: null,
    rides: [],
    tab: "rides",
    rFilter: "active",
    duty: "on"
  };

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

  function toast(msg, isErr) {
    var el = document.getElementById("drv-toast");
    if (!el) return;
    el.textContent = msg;
    el.style.background = isErr ? "#fef2f2" : "#f0fdf4";
    el.style.color = isErr ? "#b91c1c" : "#15803d";
    el.style.borderColor = isErr ? "#fecaca" : "#bbf7d0";
    el.style.display = "block";
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.style.display = "none"; }, 3000);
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
          docs: obj.docs || null
        };
      } catch (e) {}
    }
    if (raw.indexOf("PENDING") === 0) {
      return { isReq: true, st: "pending", area: raw.replace(/^PENDING\|?/, ""), note: "", dl_no: "", duty: "", docs: null };
    }
    return { isReq: false, st: "approved", area: "", note: "", dl_no: "", duty: "", docs: null };
  }

  function dutyStorageKey(phone10) {
    return "bt_drv_duty_" + phone10;
  }

  function renderDutyCard() {
    var isOn = state.duty === "on";
    var btn = document.getElementById("drv-duty-toggle");
    var txt = document.getElementById("drv-duty-btn-txt");
    var title = document.getElementById("drv-duty-title");
    var sub = document.getElementById("drv-duty-sub");
    if (btn) {
      btn.classList.toggle("is-on", isOn);
      btn.classList.toggle("is-off", !isOn);
    }
    if (txt) txt.textContent = isOn ? "ON DUTY" : "OFF DUTY";
    if (title) title.textContent = isOn ? "On Duty & Ready" : "Off Duty";
    if (sub) sub.textContent = isOn ? "Aap duty par hain — nayi bookings yahan dikhengi" : "Abhi aap Off Duty hain — tap karke On Duty karein";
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
          ? "Abhi koi active ride assigned nahi hai. Nayi booking aane par yahin dikhegi."
          : "Is category me koi ride nahi mili.") +
      '</div>';
      return;
    }
    list.innerHTML = filtered.map(function (b) {
      var st = String(b.status || "pending").toLowerCase();
      var bCls = st === "completed" ? "drv-b-ok" : st === "confirmed" ? "drv-b-info" : st === "cancelled" ? "drv-b-err" : "drv-b-warn";
      var custPhone = cleanPhone10(b.customer_phone);
      var fare = b.final_fare || b.estimated_fare || "";
      var dt = b.created_at ? new Date(b.created_at).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "";
      var waMsg = encodeURIComponent(
        "Namaste " + (b.customer_name || "Guest") + " ji, main " + ((state.driver && state.driver.driver) || "Bandikui Taxi Driver") +
        " (" + ((state.driver && state.driver.model) || "Cab") + ") bol raha hoon aapki Booking #" + b.id + " (" + (b.pickup || "") + " -> " + (b.destination || "") + ") ke liye."
      );
      return (
        '<div class="drv-card">' +
          '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">' +
            '<div>' +
              '<strong style="font-size:15.5px;color:#0f172a;">' + esc(b.customer_name || "Customer") + '</strong>' +
              '<div style="font-size:12px;color:#64748b;font-weight:600;margin-top:2px;">#' + esc(b.id) + (dt ? ' &bull; ' + esc(dt) : '') + (custPhone ? ' &bull; +91 ' + esc(custPhone) : '') + '</div>' +
            '</div>' +
            '<span class="drv-badge ' + bCls + '">' + esc(st.toUpperCase()) + '</span>' +
          '</div>' +
          '<div class="drv-route-box">' +
            '<div><b>Pickup:</b> ' + esc(b.pickup || "-") + '</div>' +
            '<div><b>Drop:</b> ' + esc(b.destination || "-") + '</div>' +
            (b.travel_datetime ? '<div><b>Time:</b> ' + esc(b.travel_datetime) + '</div>' : '') +
          '</div>' +
          '<div style="display:flex;flex-wrap:wrap;gap:8px 14px;font-size:12.5px;color:#475569;">' +
            '<span><b>Trip:</b> ' + esc(b.trip_type || "-") + ' &bull; ' + esc(b.ac_preference || "AC") + '</span>' +
            (fare ? '<span><b>Fare:</b> <strong style="color:#15803d;">&#8377;' + esc(fare) + '</strong></span>' : '') +
            (b.passengers ? '<span><b>Pax:</b> ' + esc(b.passengers) + '</span>' : '') +
          '</div>' +
          '<div class="drv-actions">' +
            (custPhone ? '<a class="drv-btn-sm" style="background:#eff6ff;color:#1d4ed8;border-color:#93c5fd;" href="tel:+91' + esc(custPhone) + '"><i data-lucide="phone" style="width:13px;height:13px;"></i><span>Call Customer</span></a>' : '') +
            (custPhone ? '<a class="drv-btn-sm" style="background:#f0fdf4;color:#15803d;border-color:#86efac;" href="https://wa.me/91' + esc(custPhone) + '?text=' + waMsg + '" target="_blank" rel="noopener"><i data-lucide="message-circle" style="width:13px;height:13px;"></i><span>WhatsApp</span></a>' : '') +
            (st === "confirmed" ? '<button type="button" class="drv-btn-sm" style="margin-left:auto;background:#0f172a;color:#fff;border-color:#0f172a;" data-ride-done="' + esc(b.id) + '">Mark Completed &#10003;</button>' : '') +
          '</div>' +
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
            '<h3 style="margin:2px 0 0;font-family:\'Space Grotesk\',sans-serif;font-size:20px;">' + esc(v.driver || "Driver") + '</h3>' +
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

  async function refreshDriverData(silent) {
    var client = sb();
    if (!client || !state.phone) return false;
    var refBtn = document.getElementById("drv-refresh-btn");
    if (refBtn) refBtn.style.opacity = "0.55";
    try {
      var [vRes, bRes] = await Promise.all([
        client.from("vehicles").select("*").order("id", { ascending: false }),
        client.from("bookings").select("*").order("created_at", { ascending: false }).limit(200)
      ]);
      if (vRes.error) throw new Error(vRes.error.message || "Vehicles query error");
      var rows = vRes.data || [];
      var match = rows.find(function (r) { return cleanPhone10(r.phone) === state.phone; });
      if (!match) {
        if (!silent) showGateMsg("Is mobile number (+91 " + state.phone + ") par koi registered driver profile nahi mila.");
        return false;
      }
      var meta = parseDriverMeta(match);
      if (meta.isReq && meta.st !== "approved") {
        var stText = meta.st === "rejected"
          ? "Aapki request abhi hold/rejected hai. " + (meta.note ? ("Note: " + meta.note) : "Kripya Owner Team se baat karein.")
          : "Aapka KYC approval abhi Review me hai. Jaise hi Admin Approve karega, aapka Driver App unlock ho jayega.";
        showGateMsg(stText, "#fef9c3", "#92400e", "#fde047");
        return false;
      }

      state.driver = match;
      state.meta = meta;
      if (meta.duty === "on" || meta.duty === "off") {
        state.duty = meta.duty;
      } else {
        try {
          var savedDuty = localStorage.getItem(dutyStorageKey(state.phone));
          state.duty = savedDuty === "off" ? "off" : "on";
        } catch (e) { state.duty = "on"; }
      }

      var drvNameLower = String(match.driver || "").trim().toLowerCase();
      var prevCount = state.rides.length;
      state.rides = (bRes.data || []).filter(function (b) {
        var bp = cleanPhone10(b.driver_phone);
        var bn = String(b.driver_name || "").trim().toLowerCase();
        return (bp && bp === state.phone) || (drvNameLower && bn && bn === drvNameLower);
      });

      var headEl = document.getElementById("drv-head-name");
      if (headEl) headEl.textContent = match.driver || "BT Driver";
      var carSub = document.getElementById("drv-car-sub");
      if (carSub) carSub.textContent = (match.model || "Cab") + " • +91 " + state.phone;
      var waEl = document.getElementById("drv-owner-wa");
      if (waEl) {
        waEl.href = "https://wa.me/" + OWNER_WA + "?text=" + encodeURIComponent(
          "Namaste Bandikui Taxi Owner Team! Main " + (match.driver || "Driver") + " (+91 " + state.phone + ") bol raha hoon."
        );
      }

      document.getElementById("drv-gate").style.display = "none";
      document.getElementById("drv-app").style.display = "block";
      renderDutyCard();
      renderStats();
      renderTab();

      if (!silent) toast("Profile & rides synced ✓");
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
    var loginForm = document.getElementById("drv-login-form");

    var urlPhone = "";
    try {
      var sp = new URLSearchParams(window.location.search);
      urlPhone = cleanPhone10(sp.get("phone") || "");
    } catch (e) {}

    var storedPhone = "";
    try { storedPhone = cleanPhone10(localStorage.getItem(STORAGE_PHONE) || ""); } catch (e) {}

    var initPhone = urlPhone || storedPhone;
    if (initPhone && phoneInp) phoneInp.value = initPhone;

    if (/^[6-9]\d{9}$/.test(initPhone)) {
      state.phone = initPhone;
      refreshDriverData(true).then(function (ok) {
        if (ok) {
          try { localStorage.setItem(STORAGE_PHONE, initPhone); } catch (e) {}
        }
      });
    }

    if (loginForm) {
      loginForm.addEventListener("submit", async function (e) {
        e.preventDefault();
        var ph = cleanPhone10(phoneInp ? phoneInp.value : "");
        if (!/^[6-9]\d{9}$/.test(ph)) {
          showGateMsg("Kripya sahi 10-digit registered mobile number daalein.");
          return;
        }
        var btn = document.getElementById("drv-login-btn");
        if (btn) { btn.disabled = true; btn.textContent = "Checking Profile..."; }
        state.phone = ph;
        var ok = await refreshDriverData(false);
        if (ok) {
          try { localStorage.setItem(STORAGE_PHONE, ph); } catch (err) {}
        }
        if (btn) { btn.disabled = false; btn.textContent = "Open Driver Panel \u2192"; }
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
            if (r && !r.error) {
              toast(nextDuty === "on" ? "Duty ON — Aap ab available hain ✓" : "Duty OFF set ✓");
              return;
            }
          } catch (err) {}
        }
        toast(nextDuty === "on" ? "Duty ON ✓" : "Duty OFF ✓");
      });
    }

    document.addEventListener("click", async function (e) {
      var t = e.target && e.target.closest ? e.target.closest("[data-drv-tab],[data-r-filter],[data-ride-done]") : null;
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

      var doneId = t.getAttribute("data-ride-done");
      if (doneId && confirm("Ride #" + doneId + " Completed mark karein?")) {
        var rObj = state.rides.find(function (x) { return String(x.id) === String(doneId); });
        if (rObj) rObj.status = "completed";
        renderStats();
        renderRides();
        var client = sb();
        if (client && typeof client.rpc === "function") {
          try {
            var res = await client.rpc("driver_update_ride", { p_booking_id: Number(doneId), p_phone: state.phone, p_status: "completed" });
            if (res && !res.error) return toast("Ride #" + doneId + " Completed ✓");
          } catch (err) {}
        }
        toast("Ride #" + doneId + " marked Completed ✓");
      }
    });

    var refBtn = document.getElementById("drv-refresh-btn");
    if (refBtn) refBtn.addEventListener("click", function () { refreshDriverData(false); });

    var logoutBtn = document.getElementById("drv-logout-btn");
    if (logoutBtn) {
      logoutBtn.addEventListener("click", function () {
        try { localStorage.removeItem(STORAGE_PHONE); } catch (e) {}
        state.driver = null;
        state.phone = "";
        state.rides = [];
        document.getElementById("drv-app").style.display = "none";
        document.getElementById("drv-gate").style.display = "flex";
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
      if (state.driver && state.phone) refreshDriverData(true);
    }, 22000);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" }).then(function (reg) {
        if (reg && reg.update) reg.update().catch(function () {});
      }).catch(function () {});
    }
  });
})();
