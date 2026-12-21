(function () {
  "use strict";

  var STORAGE_AUTH = "bt_drv_auth_v2";
  var STORAGE_CONTACTED = "bt_drv_contacted_v1";
  var OWNER_WA = "918094006019";

  var VERIFIED_TICK_SVG = '<svg style="width:16px;height:16px;flex-shrink:0;vertical-align:-2px;" viewBox="0 0 16 16" fill="none" aria-label="Verified"><path fill="#2563eb" d="M8 0l2 1.3 2.4-.1 1 2.2 2 1.3-.4 2.4 1 2.2-1.6 1.8-.3 2.4-2.3.7-1.5 1.8-2.3-.7-2.3.7-1.5-1.8-2.3-.7-.3-2.4L0 9.3l1-2.2-.4-2.4 2-1.3 1-2.2 2.4.1L8 0z"/><path fill="#fff" d="M10.4 5.2L7.2 8.6 6.1 7.5a.7.7 0 0 0-.9 1l1.5 1.6a.7.7 0 0 0 1 0l3.7-3.9a.7.7 0 0 0-1-1z"/></svg>';

  var state = {
    phone: "",
    sig: "",
    driver: null,
    meta: null,
    rides: [],
    tab: "rides",
    rFilter: "active",
    duty: "on",
    contacted: {},
    broadcasts: []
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
          avatar: obj.avatar || "",
          docs: obj.docs || null
        };
      } catch (e) {}
    }
    if (raw.indexOf("PENDING") === 0) {
      return { isReq: true, st: "pending", area: raw.replace(/^PENDING\|?/, ""), note: "", dl_no: "", duty: "", pin_salt: "", pin_hash: "", avatar: "", docs: null };
    }
    return { isReq: false, st: "approved", area: "", note: "", dl_no: "", duty: "", pin_salt: "", pin_hash: "", avatar: "", docs: null };
  }

  function avatarStorageKey(phone10) {
    return "bt_drv_av_" + phone10;
  }

  function getActiveAvatar() {
    if (state.meta && state.meta.avatar) return state.meta.avatar;
    try { return localStorage.getItem(avatarStorageKey(state.phone)) || ""; } catch (e) { return ""; }
  }

  function renderTopDriverHeader() {
    var v = state.driver;
    if (!v) return;
    var av = getActiveAvatar();
    var initials = String(v.driver || "D").trim().split(/\s+/).slice(0, 2).map(function (w) { return w[0] || ""; }).join("").toUpperCase() || "D";
    var topAv = document.getElementById("drv-top-avatar");
    if (topAv) topAv.innerHTML = av ? ('<img src="' + esc(av) + '" alt="Driver" />') : esc(initials);
    var headEl = document.getElementById("drv-head-name");
    if (headEl) headEl.textContent = v.driver || "BT Driver";
    var isVer = v.badge === true || /verified|true/i.test(String(v.badge || ""));
    var verEl = document.getElementById("drv-head-ver");
    if (verEl) verEl.style.display = isVer ? "inline-flex" : "none";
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
    if (sub) sub.textContent = isOn
      ? "You are On Duty — live booking updates & allotted rides appear below. / आप ड्यूटी पर हैं।"
      : "You are Off Duty — waiting booking alerts are paused. / आप ऑफ ड्यूटी हैं।";
    renderBroadcastBar();
  }

  function isTodayIso(ts) {
    if (!ts) return false;
    try {
      var d = new Date(ts);
      var now = new Date();
      return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
    } catch (e) { return false; }
  }

  function getTripModeInfo(b) {
    var raw = String((b && b.travel_datetime) || "") + " " + String((b && b.trip_type) || "");
    if (/multi[\s-]?day|outstation/i.test(raw)) {
      return { pill: "Multi-Day Round Trip", label: "Multi-Day Round Trip / बहु-दिवसीय वापसी", cls: "drv-pill-round" };
    }
    if (/round|return|same[\s-]?day/i.test(raw)) {
      return { pill: "Round Trip • Return", label: "Round Trip (Return) / आना-जाना (वापसी)", cls: "drv-pill-round" };
    }
    if (/local/i.test(raw)) {
      return { pill: "Local Package", label: "Local Package / लोकल पैकेज", cls: "drv-pill-round" };
    }
    if (/one[\s-]?way|drop/i.test(raw)) {
      return { pill: "One-Way Drop", label: "One-Way Drop / केवल छोड़ना", cls: "drv-pill-oneway" };
    }
    var tLow = String((b && b.trip_type) || "").toLowerCase();
    if (tLow === "instant") {
      return { pill: "Instant Drop", label: "Instant Ride", cls: "drv-pill-oneway" };
    }
    return { pill: "One-Way / Scheduled", label: "Scheduled Ride", cls: "drv-pill-oneway" };
  }

  function formatWhenLabel(b) {
    var sched = String(b.travel_datetime || "").trim();
    if (sched) return sched;
    if (b.created_at) {
      try {
        return new Date(b.created_at).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
      } catch (e) {}
    }
    return "As scheduled";
  }

  function renderBroadcastBar() {
    var bar = document.getElementById("drv-broadcast-bar");
    if (!bar) return;
    var items = (state.broadcasts || []).filter(function (b) {
      if (b.feed_kind === "broadcast_waiting") return state.duty !== "off";
      if (b.feed_kind === "broadcast_allotted") return isTodayIso(b.created_at);
      return false;
    }).slice(0, 6);
    if (!items.length) {
      bar.style.display = "none";
      bar.innerHTML = "";
      return;
    }
    bar.style.display = "flex";
    bar.innerHTML = items.map(function (b) {
      var isWait = b.feed_kind === "broadcast_waiting";
      var rider = String(b.customer_name || "Customer").trim();
      var pax = Number(b.passengers || 1);
      var whenTxt = formatWhenLabel(b);
      var tripInfo = getTripModeInfo(b);
      var fareNum = Number(b.estimated_fare || 0);
      var reqCnt = Number(b.request_count || 0);
      var isReqd = Boolean(b.my_requested);

      var actionHtml = "";
      if (isWait) {
        actionHtml = isReqd
          ? '<div class="drv-req-sent">' +
              '<span>&#10003; Request Sent &mdash; Waiting for Allotment / अनुरोध भेजा गया</span>' +
              (reqCnt > 1 ? '<span style="font-size:11px;background:#dcfce7;padding:2px 8px;border-radius:9999px;">' + reqCnt + ' Drivers Ready</span>' : '') +
            '</div>'
          : '<button type="button" class="drv-req-btn" data-req-booking="' + esc(b.id) + '">' +
              '<span>I Want This Booking &bull; मुझे यह बुकिंग चाहिए</span>' +
            '</button>';
      } else {
        actionHtml =
          '<div style="padding:9px 11px;border-radius:11px;background:#eff6ff;border:1px solid #bfdbfe;color:#1e3a8a;font-size:12px;font-weight:700;line-height:1.45;">' +
            'Allotted to another driver (not allotted to you). / यह बुकिंग किसी अन्य ड्राइवर को आवंटित की गई है।' +
          '</div>';
      }

      return (
        '<div class="drv-bcast-chip ' + (isWait ? 'wait' : 'other') + '">' +
          '<div class="drv-bcast-top">' +
            '<span class="drv-bcast-id">Booking #' + esc(b.id) + '</span>' +
            '<span class="drv-badge ' + (isWait ? 'drv-b-warn' : 'drv-b-info') + '">' +
              (isWait ? 'WAITING ALLOTMENT' : 'ALLOTTED TO OTHER') +
            '</span>' +
          '</div>' +
          '<div class="drv-bcast-pills">' +
            '<span class="drv-pill-info drv-pill-rider">Booked by: <strong>' + esc(rider) + '</strong></span>' +
            '<span class="drv-pill-info drv-pill-pax">' + esc(pax) + ' ' + (pax === 1 ? 'Passenger' : 'Passengers') + '</span>' +
            '<span class="drv-pill-info ' + tripInfo.cls + '">' + esc(tripInfo.pill) + '</span>' +
            (fareNum > 0 ? '<span class="drv-pill-info drv-pill-fare">Est. &#8377;' + esc(fareNum.toLocaleString("en-IN")) + '</span>' : '') +
          '</div>' +
          '<div class="drv-bcast-routebox">' +
            '<div class="drv-bcast-pt"><span class="drv-pt-dot" style="background:#16a34a;"></span><div><span style="font-size:11px;color:#64748b;font-weight:700;display:block;">PICKUP</span><strong>' + esc(b.pickup || "-") + '</strong></div></div>' +
            '<div class="drv-bcast-pt"><span class="drv-pt-dot" style="background:#2563eb;"></span><div><span style="font-size:11px;color:#64748b;font-weight:700;display:block;">DROP</span><strong>' + esc(b.destination || "-") + '</strong></div></div>' +
          '</div>' +
          '<div class="drv-bcast-when">' +
            '<span>When: <strong style="color:#0f172a;">' + esc(whenTxt) + '</strong></span>' +
            '<span>' + esc(tripInfo.pill) + ' &bull; ' + (b.ac_preference ? "AC" : "Non-AC") + '</span>' +
          '</div>' +
          actionHtml +
          (isWait ? '<div class="drv-bcast-foot">Customer contact stays hidden until Admin allots this booking.</div>' : '') +
        '</div>'
      );
    }).join("");
  }

  function renderStats() {
    var active = 0, done = 0, total = 0, earn = 0;
    state.rides.forEach(function (b) {
      if (b.feed_kind === "broadcast_allotted" || b.feed_kind === "broadcast_waiting") return;
      total++;
      if (b.feed_kind === "history") return;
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
    set("ds-total", total);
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
    renderBroadcastBar();
    document.querySelectorAll("#drv-ride-chips [data-r-filter]").forEach(function (c) {
      c.classList.toggle("active", c.getAttribute("data-r-filter") === state.rFilter);
    });
    var filtered = state.rides.filter(function (b) {
      var fk = b.feed_kind || "assigned";
      var st = String(b.status || "pending").toLowerCase();
      if (state.rFilter === "active") return fk === "assigned" && (st === "pending" || st === "confirmed");
      if (state.rFilter === "completed") return fk === "assigned" && st === "completed";
      if (state.rFilter === "history") return fk === "history" || fk === "broadcast_allotted";
      return fk === "assigned" || fk === "history" || fk === "broadcast_allotted";
    });
    if (!filtered.length) {
      list.innerHTML = '<div class="drv-empty">' +
        (state.rFilter === "active"
          ? "No active ride is allotted to you right now. New allotments will appear here. / अभी कोई सक्रिय राइड आवंटित नहीं है।"
          : "No bookings found in this category. / इस श्रेणी में कोई बुकिंग नहीं है।") +
      '</div>';
      return;
    }
    list.innerHTML = filtered.map(function (b) {
      var fk = b.feed_kind || "assigned";
      var st = String(b.status || "pending").toLowerCase();
      var dt = b.created_at ? new Date(b.created_at).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "";
      var fare = b.final_fare || b.estimated_fare || "";

      if (fk === "history" || fk === "broadcast_allotted") {
        var isRej = b.driver_action === "rejected";
        var hCls = isRej ? "drv-b-err" : "drv-b-info";
        var hBadge = isRej ? "REJECTED BY YOU" : "ALLOTTED TO ANOTHER DRIVER";
        var hNote = isRej
          ? (b.is_allotted
              ? "You rejected this booking — later allotted to another driver. / आपने यह बुकिंग अस्वीकार की थी — बाद में अन्य ड्राइवर को आवंटित हुई।"
              : "You rejected this booking — returned to Dispatch. / आपने यह बुकिंग अस्वीकार कर दी थी।")
          : "This booking was not allotted to you — allotted to another driver. / यह बुकिंग आपको नहीं मिली — किसी अन्य ड्राइवर को आवंटित की गई है।";
        return (
          '<div class="drv-card">' +
            '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">' +
              '<div>' +
                '<strong style="font-size:15px;color:#0f172a;">' + esc(b.customer_name || "Customer") + '</strong>' +
                '<div style="font-size:12px;color:#64748b;font-weight:600;margin-top:2px;">Booking #' + esc(b.id) + (dt ? ' &bull; ' + esc(dt) : '') + ' &bull; ' + esc(b.passengers || 1) + ' Pax</div>' +
              '</div>' +
              '<span class="drv-badge ' + hCls + '">' + esc(hBadge) + '</span>' +
            '</div>' +
            '<div class="drv-route-box">' +
              '<div><b>Pickup:</b> ' + esc(b.pickup || "-") + '</div>' +
              '<div><b>Drop:</b> ' + esc(b.destination || "-") + '</div>' +
              '<div><b>When:</b> ' + esc(formatWhenLabel(b)) + '</div>' +
            '</div>' +
            '<div style="display:flex;flex-wrap:wrap;gap:8px 14px;font-size:12.5px;color:#475569;margin-bottom:8px;">' +
              '<span><b>Trip:</b> ' + esc(getTripModeInfo(b).label) + ' &bull; ' + (b.ac_preference ? "AC" : "Non-AC") + '</span>' +
              (fare ? '<span><b>Est. Fare:</b> <strong style="color:#0f172a;">&#8377;' + esc(fare) + '</strong></span>' : '') +
            '</div>' +
            '<div style="padding:8px 11px;border-radius:10px;background:' + (isRej ? '#fef2f2;color:#991b1b;border:1px solid #fecaca;' : '#eff6ff;color:#1e3a8a;border:1px solid #bfdbfe;') + 'font-size:12px;font-weight:700;line-height:1.45;">' +
              esc(hNote) +
            '</div>' +
          '</div>'
        );
      }

      var needsReview = st === "pending" || (st === "confirmed" && !(Number(b.final_fare) > 0));
      var bCls = st === "completed" ? "drv-b-ok" : (needsReview ? "drv-b-warn" : (st === "confirmed" ? "drv-b-info" : "drv-b-err"));
      var badgeTxt = needsReview ? "ALLOTTED TO YOU • REVIEW" : (st === "confirmed" ? "APPROVED • LOCKED ✓" : st.toUpperCase());
      var custPhone = cleanPhone10(b.customer_phone);
      var waMsg = encodeURIComponent(
        "Hello " + (b.customer_name || "Guest") + ", I am " + ((state.driver && state.driver.driver) || "Bandikui Taxi Driver") +
        " (" + ((state.driver && state.driver.model) || "Cab") + ") calling regarding your Booking #" + b.id + " (" + (b.pickup || "") + " -> " + (b.destination || "") + ") fare and timing."
      );
      var isContacted = Boolean(state.contacted[String(b.id)]);

      var bodyActions = "";
      if (needsReview) {
        bodyActions =
          '<div class="drv-offer-box">' +
            '<div style="font-size:12px;font-weight:800;color:#92400e;margin-bottom:8px;">' +
              (isContacted
                ? '&#10003; Customer contacted — lock the final fare and Approve or Reject:'
                : 'Step 1: Call or WhatsApp the customer to finalize the route &amp; fare: / पहले ग्राहक से किराया व समय तय करें:') +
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
            '<span><b>Trip:</b> ' + esc(getTripModeInfo(b).label) + ' &bull; ' + (b.ac_preference ? "AC" : "Non-AC") + '</span>' +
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
      ["selfie", "Driver Selfie"],
      ["dl", "Driving License"],
      ["rc", "Vehicle RC"],
      ["aadhaar", "Aadhaar Front"],
      ["aadhaar_back", "Aadhaar Back"],
      ["car", "Vehicle Photo"]
    ];
    var isVer = v.badge === true || /verified|true/i.test(String(v.badge || ""));
    var av = getActiveAvatar();
    var initials = String(v.driver || "D").trim().split(/\s+/).slice(0, 2).map(function (w) { return w[0] || ""; }).join("").toUpperCase() || "D";
    var reqWaMsg = encodeURIComponent(
      "Hello Bandikui Taxi Owner Team, I am " + (v.driver || "Driver") + " (+91 " + state.phone + ", " + (v.model || "Cab") + ").\n" +
      "I would like to request the Verified Partner Badge ✓ on my BT Driver Profile. Please review and activate verification."
    );
    var buyWaMsg = encodeURIComponent(
      "Hello Bandikui Taxi CEO Team, I am " + (v.driver || "Driver") + " (+91 " + state.phone + ", " + (v.model || "Cab") + ").\n" +
      "I would like to opt for the Fast-Track Verified Partner Badge ✓ plan. Please share the steps and charges."
    );

    el.innerHTML =
      '<div class="drv-card">' +
        '<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">' +
          '<div class="drv-av" id="drv-prof-avatar" style="width:62px;height:62px;font-size:20px;border-width:2.5px;">' +
            (av ? ('<img src="' + esc(av) + '" alt="' + esc(v.driver || "Driver") + '" />') : esc(initials)) +
          '</div>' +
          '<div style="flex:1;min-width:170px;">' +
            '<div style="font-size:11.5px;font-weight:700;color:#64748b;">Partner #DRV-' + esc(v.id) + '</div>' +
            '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:2px;">' +
              '<h3 style="margin:0;font-size:19px;font-weight:800;">' + esc(v.driver || "Driver") + '</h3>' +
              (isVer ? VERIFIED_TICK_SVG : '') +
            '</div>' +
            '<div style="font-size:13px;color:#475569;margin-top:2px;">+91 ' + esc(state.phone) + '</div>' +
          '</div>' +
          '<label class="drv-btn-sm" style="cursor:pointer;background:#eff6ff;color:#1d4ed8;border-color:#93c5fd;">' +
            '<input type="file" id="drv-avatar-file" accept="image/*" style="display:none;" />' +
            '<span>Change Photo</span>' +
          '</label>' +
        '</div>' +
        (isVer
          ? '<div style="margin-top:12px;padding:10px 12px;border-radius:12px;background:#ecfdf5;border:1px solid #86efac;color:#15803d;font-size:12.5px;font-weight:700;display:flex;align-items:center;gap:7px;">' +
              VERIFIED_TICK_SVG +
              '<span>Verified Partner Badge Active &#10003; &mdash; Blue Verified Badge is visible to customers.</span>' +
            '</div>'
          : '<div class="drv-badge-upsell">' +
              '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;">' +
                '<strong style="font-size:13.5px;color:#0f172a;">Verified Partner Badge Inactive</strong>' +
                '<span class="drv-badge drv-b-warn">Unverified</span>' +
              '</div>' +
              '<div style="font-size:12px;color:#475569;line-height:1.45;margin-bottom:9px;">Request verification from the Owner Team or choose a Fast-Track Badge plan:</div>' +
              '<div style="display:grid;grid-template-columns:1fr 1fr;gap:7px;">' +
                '<a href="https://wa.me/' + OWNER_WA + '?text=' + reqWaMsg + '" target="_blank" rel="noopener" class="drv-btn-sm" style="background:#ffffff;color:#1d4ed8;border-color:#93c5fd;">Request Badge</a>' +
                '<a href="https://wa.me/' + OWNER_WA + '?text=' + buyWaMsg + '" target="_blank" rel="noopener" class="drv-btn-sm" style="background:#2563eb;color:#ffffff;border-color:#1d4ed8;">Buy Fast-Track &#9733;</a>' +
              '</div>' +
            '</div>') +
        '<div class="drv-route-box" style="margin-top:12px;">' +
          '<div><b>Vehicle:</b> ' + esc(v.model || "-") + ' (' + esc(v.seats || 4) + ' Seats &bull; ' + (v.has_ac !== false ? "AC" : "Non-AC") + ')</div>' +
          (m.dl_no ? '<div><b>DL No:</b> ' + esc(m.dl_no) + '</div>' : '') +
          (m.area ? '<div><b>Base Stand / Exp:</b> ' + esc(m.area) + '</div>' : '') +
          '<div><b>Completed Trips:</b> ' + esc(v.trips || 0) + ' &bull; <b>Rating:</b> ' + esc(v.rating || 5.0) + ' &#9733;</div>' +
        '</div>' +
        (m.note ? '<div style="padding:10px 12px;border-radius:12px;background:#fefce8;border:1px solid #fde047;font-size:12.5px;color:#854d0e;margin-bottom:10px;"><b>Owner Note:</b> ' + esc(m.note) + '</div>' : '') +
        '<form id="drv-phone-edit-form" style="margin-top:12px;padding:11px;border-radius:13px;background:#f8fafc;border:1px solid #e2e8f0;">' +
          '<label for="drv-new-phone" style="display:block;font-size:12px;font-weight:800;color:#0f172a;margin-bottom:6px;">Change Registered Mobile Number</label>' +
          '<div style="display:flex;gap:7px;flex-wrap:wrap;">' +
            '<input id="drv-new-phone" class="drv-input" type="tel" maxlength="13" value="' + esc(state.phone) + '" placeholder="New 10-digit number" style="flex:1;min-width:160px;padding:9px 11px;font-size:13.5px;" required />' +
            '<button type="submit" id="drv-save-phone-btn" class="drv-btn-sm" style="background:#0f172a;color:#fff;border-color:#0f172a;">Update No.</button>' +
          '</div>' +
        '</form>' +
        '<div style="font-size:12.5px;font-weight:800;color:#0f172a;margin-top:14px;">KYC Documents Status</div>' +
        '<div class="drv-kyc-grid">' +
          kycItems.map(function (it) {
            var ok = Boolean(docs[it[0]]);
            return '<div class="drv-kyc-item' + (ok ? '' : ' miss') + '"><span>' + esc(it[1]) + '</span><span>' + (ok ? 'Verified &#10003;' : 'On File') + '</span></div>';
          }).join("") +
        '</div>' +
      '</div>';

    var avInp = document.getElementById("drv-avatar-file");
    if (avInp) {
      avInp.addEventListener("change", function () {
        var f = avInp.files && avInp.files[0];
        if (!f) return;
        var objU = URL.createObjectURL(f);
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
            URL.revokeObjectURL(objU);
            var dataUrl = cv.toDataURL("image/jpeg", 0.60);
            if (!state.meta) state.meta = {};
            state.meta.avatar = dataUrl;
            try { localStorage.setItem(avatarStorageKey(state.phone), dataUrl); } catch (e) {}
            renderTopDriverHeader();
            renderProfile();
            var client = sb();
            if (client && typeof client.rpc === "function") {
              var res = await client.rpc("driver_update_profile", { p_phone: state.phone, p_new_phone: null, p_avatar: dataUrl, p_sig: state.sig });
              if (res && !res.error && res.data === "ok") {
                return toast("Profile photo compressed & synced ✓");
              }
            }
            toast("Saved locally — server sync pending", true);
          } catch (err) { URL.revokeObjectURL(objU); }
        };
        im.src = objU;
      });
    }

    var phForm = document.getElementById("drv-phone-edit-form");
    if (phForm) {
      phForm.addEventListener("submit", async function (ev) {
        ev.preventDefault();
        var nextPh = cleanPhone10(document.getElementById("drv-new-phone").value);
        if (!/^[6-9]\d{9}$/.test(nextPh)) return toast("Please enter a valid 10-digit mobile number.", true);
        if (nextPh === state.phone) return toast("New number must be different from your current number.", true);
        var client = sb();
        if (!client || typeof client.rpc !== "function") {
          return toast("Server update unavailable — contact Dispatch Team.", true);
        }
        var btn = document.getElementById("drv-save-phone-btn");
        if (btn) { btn.disabled = true; btn.textContent = "Saving..."; }
        try {
          var res = await client.rpc("driver_update_profile", { p_phone: state.phone, p_new_phone: nextPh, p_avatar: null, p_sig: state.sig });
          if (res && res.error) throw new Error(res.error.message || "Update failed");
          if (res && res.data === "duplicate_phone") {
            toast("This mobile number is already registered with another driver.", true);
            return;
          }
          if (!res || res.data !== "ok") {
            toast("Unable to update number — please contact Dispatch Team.", true);
            return;
          }
          try {
            var oldAv = localStorage.getItem(avatarStorageKey(state.phone));
            if (oldAv) localStorage.setItem(avatarStorageKey(nextPh), oldAv);
            localStorage.setItem(STORAGE_AUTH, JSON.stringify({ phone: nextPh, sig: state.sig }));
          } catch (e) {}
          state.phone = nextPh;
          if (state.driver) state.driver.phone = nextPh;
          await authenticateAndSync(nextPh, "", state.sig, true);
          toast("Mobile number updated: +91 " + nextPh + " ✓");
        } catch (err) {
          toast("Error: " + (err.message || "failed"), true);
        } finally {
          if (btn) { btn.disabled = false; btn.textContent = "Update No."; }
        }
      });
    }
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
      var loginRes, feedRes;
      if (pinPlain) {
        loginRes = await client.rpc("driver_login_verify", { p_phone: phone10, p_pin: pinPlain, p_sig: "" });
      } else {
        var pair = await Promise.all([
          client.rpc("driver_login_verify", { p_phone: phone10, p_pin: "", p_sig: savedSig || "" }),
          client.rpc("driver_get_feed", { p_phone: phone10, p_sig: savedSig || "" })
        ]);
        loginRes = pair[0];
        feedRes = pair[1];
      }
      if (loginRes.error) throw new Error(loginRes.error.message || "Auth check failed");
      var authData = loginRes.data || {};
      if (authData.status === "not_found" || authData.status === "invalid_phone") {
        if (!silent) showGateMsg("No registered driver profile found for +91 " + phone10 + ".");
        return false;
      }
      if (authData.status === "pending_review") {
        var stText = authData.app_status === "rejected"
          ? "Your application is currently on hold/rejected. " + (authData.note ? ("Note: " + authData.note) : "Please contact Dispatch Team.")
          : "Your KYC application is under Review. You will receive your Password once Admin approves it.";
        if (silent) {
          document.getElementById("drv-app").style.display = "none";
          document.getElementById("drv-gate").style.display = "flex";
        }
        showGateMsg(stText, "#fef9c3", "#92400e", "#fde047");
        return false;
      }
      if (authData.status === "no_pin") {
        if (silent) {
          try { localStorage.removeItem(STORAGE_AUTH); } catch (e) {}
          document.getElementById("drv-app").style.display = "none";
          document.getElementById("drv-gate").style.display = "flex";
        }
        showGateMsg("Your Driver Password is not set yet. Contact Dispatch Team (+91 8094006019).");
        return false;
      }
      if (authData.status === "bad_pin") {
        if (!silent) showGateMsg("Incorrect Driver Password / PIN. Please try again or contact Dispatch Team.");
        return false;
      }
      if (authData.status === "bad_session") {
        try { localStorage.removeItem(STORAGE_AUTH); } catch (e) {}
        document.getElementById("drv-app").style.display = "none";
        document.getElementById("drv-gate").style.display = "flex";
        showGateMsg("Password changed or session reset. Please sign in again.");
        return false;
      }
      if (authData.status !== "ok" || !authData.driver) {
        if (!silent) showGateMsg("Temporary connection issue. Please try again.");
        return false;
      }

      var expectedSig = authData.sig;
      if (pinPlain) {
        feedRes = await client.rpc("driver_get_feed", { p_phone: phone10, p_sig: expectedSig });
      }
      var match = authData.driver;
      var meta = {
        isReq: false,
        st: "approved",
        area: match.area || "",
        note: match.note || "",
        dl_no: match.dl_no || "",
        duty: match.duty || "",
        avatar: match.avatar || "",
        docs: match.kyc_flags || {}
      };

      state.phone = phone10;
      state.sig = expectedSig;
      state.driver = match;
      state.meta = meta;
      try {
        localStorage.setItem(STORAGE_AUTH, JSON.stringify({
          phone: phone10,
          sig: expectedSig,
          driver: match,
          meta: meta
        }));
      } catch (e) {}

      if (meta.duty === "on" || meta.duty === "off") {
        state.duty = meta.duty;
      } else {
        try {
          var savedDuty = localStorage.getItem(dutyStorageKey(phone10));
          state.duty = savedDuty === "off" ? "off" : "on";
        } catch (e) { state.duty = "on"; }
      }

      var prevAssignedCount = state.rides.filter(function (r) { return r.feed_kind === "assigned"; }).length;
      var rawFeed = (feedRes && !feedRes.error && Array.isArray(feedRes.data)) ? feedRes.data : [];
      state.rides = rawFeed;
      state.broadcasts = rawFeed.filter(function (b) {
        return b.feed_kind === "broadcast_waiting" || b.feed_kind === "broadcast_allotted";
      });
      var newAssignedCount = state.rides.filter(function (r) { return r.feed_kind === "assigned"; }).length;

      renderTopDriverHeader();
      var carSub = document.getElementById("drv-car-sub");
      if (carSub) carSub.textContent = (match.model || "Cab") + " • +91 " + phone10;
      var waEl = document.getElementById("drv-owner-wa");
      if (waEl) {
        waEl.href = "https://wa.me/" + OWNER_WA + "?text=" + encodeURIComponent(
          "Hello Bandikui Taxi Dispatch Team, this is " + (match.driver || "Driver") + " (+91 " + phone10 + ")."
        );
      }

      document.getElementById("drv-gate").style.display = "none";
      document.getElementById("drv-app").style.display = "block";
      renderDutyCard();
      renderStats();
      renderTab();

      if (!silent) toast("Signed in & rides synced ✓");
      else if (newAssignedCount > prevAssignedCount) toast("New ride allotted to you! / आपको नई राइड आवंटित हुई है।");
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
      state.phone = savedAuth.phone;
      state.sig = savedAuth.sig;
      if (savedAuth.driver) {
        state.driver = savedAuth.driver;
        state.meta = savedAuth.meta || {};
        if (state.meta.duty === "on" || state.meta.duty === "off") state.duty = state.meta.duty;
        else { try { state.duty = localStorage.getItem(dutyStorageKey(savedAuth.phone)) === "off" ? "off" : "on"; } catch (e) {} }
        document.getElementById("drv-gate").style.display = "none";
        document.getElementById("drv-app").style.display = "block";
        renderTopDriverHeader();
        var carSub0 = document.getElementById("drv-car-sub");
        if (carSub0) carSub0.textContent = (savedAuth.driver.model || "Cab") + " • +91 " + savedAuth.phone;
        renderDutyCard();
        renderTab();
      }
      authenticateAndSync(savedAuth.phone, "", savedAuth.sig, true);
    }

    if (loginForm) {
      loginForm.addEventListener("submit", async function (e) {
        e.preventDefault();
        var ph = cleanPhone10(phoneInp ? phoneInp.value : "");
        var pw = String(pinInp ? pinInp.value : "").trim();
        if (!/^[6-9]\d{9}$/.test(ph)) {
          showGateMsg("Please enter a valid 10-digit registered mobile number.");
          return;
        }
        if (!pw || pw.length < 4) {
          showGateMsg("Please enter your Driver Password / PIN.");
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
            var r = await client.rpc("driver_set_duty", { p_phone: state.phone, p_duty: nextDuty, p_sig: state.sig });
            if (r && !r.error && r.data === true) {
              toast(nextDuty === "on" ? "On Duty — Live alerts active ✓" : "Off Duty — Waiting alerts paused ✓");
              await authenticateAndSync(state.phone, "", state.sig, true);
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

      var t = e.target && e.target.closest ? e.target.closest("[data-drv-tab],[data-r-filter],[data-req-booking],[data-ride-accept],[data-ride-reject],[data-ride-done]") : null;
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

      var reqBid = t.getAttribute("data-req-booking");
      if (reqBid) {
        if (!client || typeof client.rpc !== "function") {
          return toast("Server connection unavailable", true);
        }
        t.disabled = true;
        t.textContent = "Sending Request...";
        try {
          var rq = await client.rpc("driver_request_booking", {
            p_booking_id: Number(reqBid),
            p_phone: state.phone,
            p_sig: state.sig
          });
          var statusTxt = (rq && rq.data) || "";
          if (statusTxt === "ok" || statusTxt === "already_requested") {
            var item = state.broadcasts.find(function (x) { return String(x.id) === String(reqBid); });
            if (item) {
              item.my_requested = true;
              if (statusTxt === "ok") item.request_count = (Number(item.request_count) || 0) + 1;
            }
            renderBroadcastBar();
            toast("Request sent! Waiting for Admin Allotment ✓");
            return;
          }
          if (statusTxt === "already_allotted") {
            toast("This booking was just allotted to another driver.", true);
            await authenticateAndSync(state.phone, "", state.sig, true);
            return;
          }
          if (statusTxt === "duty_off") {
            toast("Turn ON Duty first to request bookings.", true);
            return;
          }
          toast("Could not send request. Please refresh.", true);
        } catch (err) {
          toast("Request failed: " + (err && err.message ? err.message : "network error"), true);
        } finally {
          t.disabled = false;
        }
        return;
      }

      var accId = t.getAttribute("data-ride-accept");
      if (accId) {
        if (!state.contacted[String(accId)]) {
          return toast("Please Call / WhatsApp the customer first to finalize the fare.", true);
        }
        var fInp = document.querySelector('[data-offer-fare="' + accId + '"]');
        var fVal = Number(fInp ? fInp.value : 0);
        if (!fVal || fVal < 50) {
          return toast("Please enter the agreed final fare (minimum ₹50).", true);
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
              p_final_fare: fVal,
              p_sig: state.sig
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
          return toast("Please Call / WhatsApp the customer before rejecting this ride.", true);
        }
        if (!confirm("Reject Ride #" + rejId + " and return it to Dispatch? It will remain in your history.")) return;
        var rRej = state.rides.find(function (x) { return String(x.id) === String(rejId); });
        if (rRej) {
          rRej.feed_kind = "history";
          rRej.driver_action = "rejected";
          rRej.is_allotted = false;
          rRej.status = "pending";
          rRej.customer_phone = "";
          rRej.customer_name = "";
        }
        renderStats();
        renderRides();
        if (client && typeof client.rpc === "function") {
          try {
            await client.rpc("driver_update_ride", {
              p_booking_id: Number(rejId),
              p_phone: state.phone,
              p_status: "rejected",
              p_final_fare: null,
              p_sig: state.sig
            });
          } catch (err) {}
        }
        return toast("Ride #" + rejId + " rejected — saved in History & returned to Dispatch");
      }

      var doneId = t.getAttribute("data-ride-done");
      if (doneId && confirm("Mark Ride #" + doneId + " as Completed?")) {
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
              p_final_fare: rObj && rObj.final_fare ? Number(rObj.final_fare) : null,
              p_sig: state.sig
            });
            if (res && !res.error && res.data === true) {
              if (state.driver) state.driver.trips = (Number(state.driver.trips) || 0) + 1;
              return toast("Ride #" + doneId + " Completed (+1 trip) ✓");
            }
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
        state.broadcasts = [];
        renderBroadcastBar();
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
          toast("Chrome menu (⋮) -> Tap 'Add to Home screen / Install App'");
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
