(function () {
  "use strict";

  var STORAGE_AUTH = "bt_drv_auth_v2";
  var STORAGE_CONTACTED = "bt_drv_contacted_v1";
  var STORAGE_RECEIPT_SENT = "bt_drv_receipt_sent_v1";
  var STORAGE_SOUND = "bt_drv_sound_v1";
  var OWNER_WA = "918094006019";

  var VERIFIED_TICK_SVG = '<svg style="width:16px;height:16px;flex-shrink:0;vertical-align:-2px;" viewBox="0 0 16 16" fill="none" aria-label="Verified"><path fill="#2563eb" d="M8 0l2 1.3 2.4-.1 1 2.2 2 1.3-.4 2.4 1 2.2-1.6 1.8-.3 2.4-2.3.7-1.5 1.8-2.3-.7-2.3.7-1.5-1.8-2.3-.7-.3-2.4L0 9.3l1-2.2-.4-2.4 2-1.3 1-2.2 2.4.1L8 0z"/><path fill="#fff" d="M10.4 5.2L7.2 8.6 6.1 7.5a.7.7 0 0 0-.9 1l1.5 1.6a.7.7 0 0 0 1 0l3.7-3.9a.7.7 0 0 0-1-1z"/></svg>';

  var ICON_CALL_SVG = '<svg style="width:24px;height:24px;flex-shrink:0;" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="15" fill="#2563eb"/><path fill="#ffffff" d="M11.62 12.79a12.05 12.05 0 0 0 5.59 5.59l1.86-1.86a.9.9 0 0 1 .92-.21c1 .33 2.08.51 3.19.51a.9.9 0 0 1 .9.9V21a.9.9 0 0 1-.9.9C13.91 21.9 8.1 16.09 8.1 8.82a.9.9 0 0 1 .9-.9h3.18a.9.9 0 0 1 .9.9c0 1.11.18 2.19.51 3.19a.9.9 0 0 1-.21.92l-1.76 1.86z"/></svg>';

  var ICON_WA_SVG = '<svg style="width:24px;height:24px;flex-shrink:0;" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="15" fill="#25D366"/><path fill="#ffffff" d="M16 5.5c-5.79 0-10.5 4.71-10.5 10.5 0 1.98.55 3.84 1.52 5.42L5.5 26.5l5.26-1.45A10.45 10.45 0 0 0 16 26.5c5.79 0 10.5-4.71 10.5-10.5S21.79 5.5 16 5.5zm5.87 14.87c-.25.71-1.47 1.35-2.04 1.44-.53.08-1.2.12-1.94-.12-.45-.14-1.02-.34-1.76-.66-3.09-1.33-5.11-4.46-5.26-4.66-.15-.21-1.26-1.67-1.26-3.19s.8-2.26 1.08-2.57c.28-.31.62-.38.82-.38.2 0 .41 0 .59.01.19.01.45-.07.7.54.26.62.88 2.13.95 2.28.08.15.13.33.03.54-.1.2-.16.33-.31.51-.15.18-.32.4-.46.53-.15.15-.31.32-.13.63.18.31.8 1.32 1.72 2.14 1.18 1.05 2.18 1.38 2.49 1.54.31.15.49.13.67-.08.18-.21.77-.9.98-1.21.21-.31.41-.26.7-.15.29.1 1.81.85 2.12 1.01.31.15.52.23.59.36.08.13.08.75-.17 1.46z"/></svg>';

  var ICON_WA_RING_SVG = '<span style="width:26px;height:26px;border-radius:50%;background:#ffffff;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">' + ICON_WA_SVG + '</span>';

  var state = {
    phone: "",
    sig: "",
    driver: null,
    meta: null,
    rides: [],
    tab: "today",
    rFilter: "active",
    duty: "on",
    contacted: {},
    waChatOpened: {},
    receiptPhotoShared: {},
    broadcasts: [],
    soundOn: true,
    isLoadingFeed: false,
    hasSyncedOnce: false,
    seenWaitIds: {},
    seenAssignedIds: {},
    lastSyncedAt: null,
    syncError: false,
    lastSigs: { top: "", stats: "", bcast: "", rides: "" }
  };

  try {
    var savedC = JSON.parse(localStorage.getItem(STORAGE_CONTACTED) || "{}");
    if (savedC && typeof savedC === "object") state.contacted = savedC;
    var savedRs = JSON.parse(localStorage.getItem(STORAGE_RECEIPT_SENT) || "{}");
    if (savedRs && typeof savedRs === "object") {
      if (savedRs.chat && typeof savedRs.chat === "object") state.waChatOpened = savedRs.chat;
      if (savedRs.photo && typeof savedRs.photo === "object") state.receiptPhotoShared = savedRs.photo;
    }
    state.soundOn = localStorage.getItem(STORAGE_SOUND) !== "0";
  } catch (e) {}

  function persistReceiptStepState() {
    try {
      localStorage.setItem(STORAGE_RECEIPT_SENT, JSON.stringify({
        chat: state.waChatOpened,
        photo: state.receiptPhotoShared
      }));
    } catch (e) {}
  }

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

  function dismissToast() {
    var el = document.getElementById("drv-toast");
    if (!el) return;
    clearTimeout(el._t);
    el.style.display = "none";
    el.style.transform = "";
    el.style.opacity = "1";
  }

  function drvConfirm(msg, opts) {
    return new Promise(function (resolve) {
      var old = document.getElementById("drv-confirm-modal");
      if (old) old.remove();
      var o = opts || {};
      var ov = document.createElement("div");
      ov.id = "drv-confirm-modal";
      ov.style.cssText = "position:fixed;inset:0;z-index:9999;background:rgba(15,23,42,0.52);display:flex;align-items:center;justify-content:center;padding:18px;backdrop-filter:blur(2px);";
      ov.innerHTML =
        '<div role="alertdialog" aria-modal="true" style="background:#fff;border:1px solid #e2e8f0;border-radius:18px;max-width:360px;width:100%;padding:20px 18px;box-shadow:0 24px 60px rgba(15,23,42,0.28);font-family:inherit;">' +
          '<h3 style="margin:0 0 6px;font-size:16.5px;font-weight:800;color:#0f172a;">' + esc(o.title || "Confirm Action") + '</h3>' +
          '<p style="margin:0 0 18px;font-size:13.5px;color:#475569;line-height:1.5;">' + esc(msg) + '</p>' +
          '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">' +
            '<button type="button" data-dc="0" style="padding:11px 12px;background:#f8fafc;border:1px solid #cbd5e1;color:#334155;border-radius:12px;font-weight:700;font-size:13.5px;cursor:pointer;">Cancel</button>' +
            '<button type="button" data-dc="1" style="padding:11px 12px;background:' + (o.danger ? "#dc2626" : "#16a34a") + ';color:#fff;border:none;border-radius:12px;font-weight:800;font-size:13.5px;cursor:pointer;">' + esc(o.okText || "Confirm") + '</button>' +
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
        var b = ev.target.closest("[data-dc]");
        if (b) done(b.getAttribute("data-dc") === "1");
      });
      document.addEventListener("keydown", onKey);
      document.body.appendChild(ov);
    });
  }

  function toast(msg, isErr, title, durationMs) {
    var el = document.getElementById("drv-toast");
    if (!el) return;
    var heading = title || (isErr ? "Attention" : "Bandikui Taxi Alert");
    var iconName = isErr ? "alert-circle" : "check-circle-2";
    el.style.background = isErr ? "#fef2f2" : "#ffffff";
    el.style.color = "#0f172a";
    el.style.borderColor = isErr ? "#fca5a5" : "#cbd5e1";
    el.style.borderLeftColor = isErr ? "#dc2626" : "#16a34a";
    el.style.transform = "";
    el.style.opacity = "1";
    el.innerHTML =
      '<div style="width:36px;height:36px;border-radius:11px;background:' + (isErr ? '#fee2e2;color:#dc2626;' : '#dcfce7;color:#15803d;') + 'display:flex;align-items:center;justify-content:center;flex-shrink:0;">' +
        '<i data-lucide="' + iconName + '" style="width:20px;height:20px;"></i>' +
      '</div>' +
      '<div style="min-width:0;flex:1;">' +
        '<div style="font-size:10.5px;text-transform:uppercase;letter-spacing:0.45px;color:' + (isErr ? '#b91c1c' : '#15803d') + ';">' + esc(heading) + '</div>' +
        '<div style="font-size:13px;font-weight:800;line-height:1.35;margin-top:1px;color:#0f172a;">' + esc(msg) + '</div>' +
      '</div>' +
      '<button type="button" class="drv-toast-x" id="drv-toast-close" aria-label="Dismiss notification">' +
        '<i data-lucide="x" style="width:17px;height:17px;"></i>' +
      '</button>';
    el.style.display = "flex";
    if (window.lucide) lucide.createIcons({ nodes: [el] });
    var closeBtn = document.getElementById("drv-toast-close");
    if (closeBtn) closeBtn.onclick = dismissToast;
    clearTimeout(el._t);
    el._t = setTimeout(dismissToast, typeof durationMs === "number" && durationMs > 0 ? durationMs : 3400);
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

  function getInitials(name) {
    return String(name || "D").trim().split(/\s+/).slice(0, 2).map(function (w) { return w[0] || ""; }).join("").toUpperCase() || "D";
  }

  function playAlertChime(kind) {
    if (!state.soundOn) return;
    try {
      if (navigator && typeof navigator.vibrate === "function") {
        navigator.vibrate(kind === "assigned" ? [140, 60, 140] : [90, 50, 90]);
      }
    } catch (e) {}
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      var ctx = new AC();
      var notes = kind === "assigned" ? [587.33, 880] : [523.25, 659.25];
      notes.forEach(function (freq, idx) {
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        var t0 = ctx.currentTime + idx * 0.13;
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, t0);
        gain.gain.setValueAtTime(0.001, t0);
        gain.gain.exponentialRampToValueAtTime(0.08, t0 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + 0.24);
      });
      setTimeout(function () { try { ctx.close(); } catch (e) {} }, 700);
    } catch (e) {}
  }

  function updateSyncPill(isSyncing) {
    var pill = document.getElementById("drv-sync-pill");
    if (!pill) return;
    if (isSyncing) {
      pill.classList.remove("is-offline");
      pill.textContent = "Syncing...";
      return;
    }
    if (navigator.onLine === false || state.syncError) {
      pill.classList.add("is-offline");
      pill.textContent = navigator.onLine === false ? "Offline \u2022 No Net" : "Offline \u2022 Retry";
      return;
    }
    pill.classList.remove("is-offline");
    if (state.lastSyncedAt) {
      try {
        var t = new Date(state.lastSyncedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
        pill.textContent = "Live \u2022 Synced " + t;
        return;
      } catch (e) {}
    }
    pill.textContent = state.duty === "off" ? "Paused" : "Live \u2022 Ready";
  }

  function notifyOsPopup(title, body, kind) {
    try {
      if (!("Notification" in window) || Notification.permission !== "granted") return;
      if (document.visibilityState === "visible") return;
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.ready.then(function (reg) {
          if (reg && reg.showNotification) {
            reg.showNotification(title, {
              body: body,
              icon: "../assets/img/icon-192.png",
              badge: "../assets/img/icon-192.png",
              tag: "bt-drv-" + (kind || "alert"),
              renotify: true
            });
          }
        }).catch(function () {});
      }
    } catch (e) {}
  }

  function renderNotifyButton() {
    var btn = document.getElementById("drv-notify-btn");
    if (!btn) return;
    if (!("Notification" in window) || Notification.permission === "granted" || Notification.permission === "denied") {
      btn.style.display = "none";
      return;
    }
    btn.style.display = "inline-flex";
  }

  function renderSoundButton() {
    var btn = document.getElementById("drv-sound-btn");
    if (!btn) return;
    btn.classList.toggle("is-muted", !state.soundOn);
    btn.setAttribute("title", state.soundOn ? "Alert Sound ON (tap to mute)" : "Alert Sound Muted (tap to enable)");
    btn.innerHTML = '<i data-lucide="' + (state.soundOn ? "volume-2" : "volume-x") + '" style="width:20px;height:20px;"></i>';
    if (window.lucide) lucide.createIcons({ nodes: [btn] });
    renderNotifyButton();
  }

  function renderTopDriverHeader() {
    var v = state.driver;
    if (!v) return;
    var av = getActiveAvatar();
    var isVer = v.badge === true || /verified|true/i.test(String(v.badge || ""));
    var sig = [
      v.id || "", v.driver || "", v.model || "", v.seats || "", v.has_ac ? 1 : 0, state.phone || "",
      isVer ? "1" : "0", av ? (av.length + ":" + av.slice(-16)) : "", state.soundOn ? "1" : "0"
    ].join("|");
    if (state.lastSigs.top === sig) return;
    state.lastSigs.top = sig;

    var initials = getInitials(v.driver);
    var m = state.meta || parseDriverMeta(v);
    var bnavAv = document.getElementById("drv-bnav-avatar");
    if (bnavAv) bnavAv.innerHTML = av ? ('<img src="' + esc(av) + '" alt="Driver" />') : esc(initials);
    var cardAv = document.getElementById("drv-card-avatar");
    if (cardAv) cardAv.innerHTML = av ? ('<img src="' + esc(av) + '" alt="Driver" />') : esc(initials);
    var cardName = document.getElementById("drv-card-name");
    if (cardName) cardName.textContent = v.driver || "Partner Driver";
    var cardVer = document.getElementById("drv-card-ver");
    if (cardVer) {
      cardVer.innerHTML = isVer ? VERIFIED_TICK_SVG : '<span class="drv-ver-pill unver">Unverified</span>';
    }
    var cardPh = document.getElementById("drv-card-phone");
    if (cardPh) cardPh.textContent = "+91 " + (state.phone || "-");
    var idBadgeTxt = document.getElementById("drv-id-badge-txt");
    if (idBadgeTxt) idBadgeTxt.textContent = "DRIVER ID \u2022 #DRV-" + (v.id || "-");
    var carSub = document.getElementById("drv-car-sub");
    if (carSub) carSub.textContent = (v.model || "Partner Taxi") + (v.year ? (" (" + v.year + ")") : "") + " \u2022 " + (v.seats || 4) + " Seats \u2022 " + (v.has_ac !== false ? "AC" : "Non-AC") + (m.area ? (" \u2022 " + m.area) : "");
    var specTaxi = document.getElementById("drv-spec-taxi");
    if (specTaxi) specTaxi.textContent = (v.model || "Taxi") + (v.year ? (" (" + v.year + ")") : "");
    var specRate = document.getElementById("drv-spec-rate");
    if (specRate) specRate.textContent = Number(v.rating || 5.0).toFixed(1) + " \u2605";
    var specTrips = document.getElementById("drv-spec-trips");
    if (specTrips) specTrips.textContent = Number(v.trips || 0) + " Trips";
    var waShareEl = document.getElementById("drv-share-wa");
    if (waShareEl) {
      waShareEl.href = "https://wa.me/?text=" + encodeURIComponent(buildPartnerShareText());
    }
    renderSoundButton();
  }

  function buildPartnerShareText() {
    var v = state.driver || {};
    var isVer = v.badge === true || /verified|true/i.test(String(v.badge || ""));
    var name = v.driver || "Bandikui Taxi Partner";
    var car = (v.model || "Taxi") + (v.year ? (" " + v.year) : "") + " (" + (v.seats || 4) + " Seats, " + (v.has_ac !== false ? "AC" : "Non-AC") + ")";
    var rate = Number(v.rating || 5.0).toFixed(1);
    var trips = Number(v.trips || 0);
    return [
      "\uD83D\uDE95 *BANDIKUI TAXI \u2014 OFFICIAL DRIVER ID*",
      "",
      "\uD83D\uDC64 *Driver:* " + name + (isVer ? " \u2713 Verified" : ""),
      "\uD83D\uDE98 *Taxi:* " + car,
      "\u2B50 *Rating:* " + rate + " \u2605  |  \uD83D\uDEE3\uFE0F *Trips:* " + trips,
      (state.phone ? ("\uD83D\uDCDE *Call / WhatsApp:* +91 " + state.phone) : ""),
      "",
      "\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501",
      "\uD83C\uDF10 *Book Taxi Online:*",
      "https://bandikuitaxi.github.io/Bandikui-Taxi/",
      "",
      "\uD83E\uDD1D *Join as Driver Partner:*",
      "https://bandikuitaxi.github.io/Bandikui-Taxi/p/join-driver.html"
    ].filter(function (line, idx, arr) {
      if (line !== "") return true;
      return idx > 0 && arr[idx - 1] !== "";
    }).join("\n");
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawVerifiedBadge(ctx, cx, cy, r) {
    ctx.save();
    ctx.beginPath();
    var spikes = 16;
    for (var i = 0; i < spikes; i++) {
      var ang = (i * Math.PI * 2) / spikes;
      var rad = i % 2 === 0 ? r : r * 0.84;
      var px = cx + Math.cos(ang) * rad;
      var py = cy + Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = "#2563eb";
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx - r * 0.36, cy + r * 0.02);
    ctx.lineTo(cx - r * 0.08, cy + r * 0.30);
    ctx.lineTo(cx + r * 0.40, cy - r * 0.28);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 3.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.stroke();
    ctx.restore();
  }

  function loadCanvasImg(src) {
    return new Promise(function (res) {
      if (!src) return res(null);
      var im = new Image();
      im.onload = function () { res(im); };
      im.onerror = function () { res(null); };
      im.src = src;
    });
  }

  function canvasToPngFile(cv, filename) {
    return new Promise(function (resolve) {
      try {
        if (cv && cv.toBlob) {
          cv.toBlob(function (blob) {
            if (blob && typeof File !== "undefined") {
              resolve(new File([blob], filename, { type: "image/png" }));
            } else {
              resolve(null);
            }
          }, "image/png");
        } else {
          resolve(null);
        }
      } catch (e) {
        resolve(null);
      }
    });
  }

  function drawWrappedCanvasText(ctx, text, x, y, maxW, lineH, maxLines) {
    var words = String(text || "-").trim().split(/\s+/);
    var line = "";
    var row = 0;
    for (var i = 0; i < words.length; i++) {
      var test = line ? (line + " " + words[i]) : words[i];
      if (ctx.measureText(test).width > maxW && line) {
        if (row >= maxLines - 1) {
          while (ctx.measureText(line + "...").width > maxW && line.length > 3) line = line.slice(0, -1);
          ctx.fillText(line + "...", x, y + row * lineH);
          return row + 1;
        }
        ctx.fillText(line, x, y + row * lineH);
        line = words[i];
        row++;
      } else {
        line = test;
      }
    }
    if (line) ctx.fillText(line, x, y + row * lineH);
    return row + 1;
  }

  function drawPartnerIdCardPng() {
    return new Promise(function (resolve) {
      try {
        var v = state.driver || {};
        var m = state.meta || parseDriverMeta(v);
        var isVer = v.badge === true || /verified|true/i.test(String(v.badge || ""));
        var av = getActiveAvatar();
        var cv = document.createElement("canvas");
        cv.width = 900;
        cv.height = 600;
        var ctx = cv.getContext("2d");

        Promise.all([loadCanvasImg(av), loadCanvasImg("../assets/img/logo.svg")]).then(function (imgs) {
          var avImg = imgs[0];
          var logoImg = imgs[1];

          ctx.fillStyle = "#f8fafc";
          ctx.fillRect(0, 0, 900, 600);

          // Card surface
          drawRoundedRect(ctx, 18, 18, 864, 564, 28);
          ctx.fillStyle = "#ffffff";
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = "#e2e8f0";
          ctx.stroke();

          ctx.save();
          drawRoundedRect(ctx, 18, 18, 864, 564, 28);
          ctx.clip();

          // Top Amber Header Band
          ctx.fillStyle = "#fef3c7";
          ctx.fillRect(18, 18, 864, 96);
          ctx.fillStyle = "#f59e0b";
          ctx.fillRect(18, 18, 864, 10);

          if (logoImg) {
            drawRoundedRect(ctx, 44, 42, 54, 54, 14);
            ctx.save();
            ctx.clip();
            ctx.drawImage(logoImg, 44, 42, 54, 54);
            ctx.restore();
          }
          var txX = logoImg ? 114 : 44;
          ctx.fillStyle = "#0f172a";
          ctx.font = "800 28px sans-serif";
          ctx.fillText("BANDIKUI TAXI", txX, 68);
          ctx.fillStyle = "#92400e";
          ctx.font = "700 15px sans-serif";
          ctx.fillText("OFFICIAL DRIVER PARTNER ID CARD", txX, 94);

          // ID Pill right
          drawRoundedRect(ctx, 684, 46, 172, 44, 22);
          ctx.fillStyle = "#ffffff";
          ctx.fill();
          ctx.strokeStyle = "#f59e0b";
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = "#0f172a";
          ctx.font = "800 18px sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("ID: #DRV-" + String(v.id || "-"), 770, 74);
          ctx.textAlign = "left";

          // Avatar Circle
          ctx.save();
          ctx.beginPath();
          ctx.arc(132, 252, 82, 0, Math.PI * 2);
          ctx.closePath();
          ctx.clip();
          if (avImg) {
            ctx.drawImage(avImg, 50, 170, 164, 164);
          } else {
            ctx.fillStyle = "#1d4ed8";
            ctx.fillRect(50, 170, 164, 164);
            ctx.fillStyle = "#ffffff";
            ctx.font = "800 54px sans-serif";
            ctx.textAlign = "center";
            ctx.fillText(getInitials(v.driver), 132, 270);
            ctx.textAlign = "left";
          }
          ctx.restore();

          ctx.lineWidth = 6;
          ctx.strokeStyle = isVer ? "#16a34a" : "#f59e0b";
          ctx.beginPath();
          ctx.arc(132, 252, 82, 0, Math.PI * 2);
          ctx.stroke();

          if (isVer) {
            drawVerifiedBadge(ctx, 194, 314, 20);
          }

          // Driver Name + Status Pill + Phone (cleanly spaced, zero overlap)
          var driverName = String(v.driver || "Partner Driver").slice(0, 22);
          ctx.fillStyle = "#0f172a";
          ctx.font = "800 38px sans-serif";
          ctx.fillText(driverName, 248, 172);
          var nameW = ctx.measureText(driverName).width;
          if (isVer) {
            drawVerifiedBadge(ctx, Math.min(836, 248 + nameW + 24), 160, 16);
            drawRoundedRect(ctx, 248, 188, 186, 30, 15);
            ctx.fillStyle = "#dcfce7";
            ctx.fill();
            ctx.fillStyle = "#15803d";
            ctx.font = "800 13.5px sans-serif";
            ctx.fillText("VERIFIED PARTNER \u2713", 264, 208);
          } else {
            drawRoundedRect(ctx, 248, 188, 204, 30, 15);
            ctx.fillStyle = "#fef3c7";
            ctx.fill();
            ctx.fillStyle = "#92400e";
            ctx.font = "800 13.5px sans-serif";
            ctx.fillText("REGISTERED PARTNER", 266, 208);
          }

          if (state.phone) {
            ctx.fillStyle = "#1d4ed8";
            ctx.font = "800 24px sans-serif";
            ctx.fillText("+91 " + state.phone, 248, 250);
          }

          // 2x2 Info Cards (clean spacing + readable typography)
          var isLangOnly = /^(hindi|english|rajasthani|marwari|hinglish|urdu)(\s*[,\/&]\s*(hindi|english|rajasthani|marwari|hinglish|urdu))*$/i.test(String(m.area || "").trim());
          var areaLbl = isLangOnly ? "LANGUAGES" : "SERVICE AREA";
          var areaVal = m.area ? String(m.area).slice(0, 24) : "Bandikui & All Routes";
          var boxY1 = 272, boxY2 = 374;
          var boxes = [
            { x: 248, y: boxY1, w: 300, h: 88, lbl: "TAXI & MODEL", val: String(v.model || "Taxi") + (v.year ? (" (" + v.year + ")") : "") },
            { x: 564, y: boxY1, w: 292, h: 88, lbl: "CAPACITY", val: String(v.seats || 4) + " Seats  \u2022  " + (v.has_ac !== false ? "AC Taxi" : "Non-AC") },
            { x: 248, y: boxY2, w: 300, h: 88, lbl: "RATING & TRIPS", val: Number(v.rating || 5.0).toFixed(1) + " \u2605  \u2022  " + String(Number(v.trips || 0)) + " Trips" },
            { x: 564, y: boxY2, w: 292, h: 88, lbl: areaLbl, val: areaVal }
          ];
          boxes.forEach(function (bx) {
            drawRoundedRect(ctx, bx.x, bx.y, bx.w, bx.h, 15);
            ctx.fillStyle = "#f8fafc";
            ctx.fill();
            ctx.lineWidth = 1.5;
            ctx.strokeStyle = "#cbd5e1";
            ctx.stroke();
            ctx.fillStyle = "#475569";
            ctx.font = "800 14px sans-serif";
            ctx.fillText(bx.lbl, bx.x + 15, bx.y + 30);
            ctx.fillStyle = "#0f172a";
            ctx.font = "800 21px sans-serif";
            ctx.fillText(bx.val, bx.x + 15, bx.y + 64);
          });

          // Bottom Footer Strip
          ctx.fillStyle = "#1d4ed8";
          ctx.fillRect(18, 480, 864, 102);
          ctx.fillStyle = "#facc15";
          ctx.font = "800 23px sans-serif";
          ctx.fillText("Book Online: bandikuitaxi.github.io/Bandikui-Taxi", 44, 524);
          ctx.fillStyle = "#ffffff";
          ctx.font = "700 17px sans-serif";
          ctx.fillText("24x7 Local & Outstation Taxis  \u2022  Bandikui, Dausa & All Routes", 44, 556);
          ctx.restore();

          canvasToPngFile(cv, "bandikui-taxi-partner-id.png").then(resolve);
        });
      } catch (e) {
        resolve(null);
      }
    });
  }

  function drawBookingReceiptPng(b) {
    return new Promise(function (resolve) {
      try {
        var v = state.driver || {};
        var isVer = v.badge === true || /verified|true/i.test(String(v.badge || ""));
        var av = getActiveAvatar();
        var cv = document.createElement("canvas");
        cv.width = 900;
        cv.height = 736;
        var ctx = cv.getContext("2d");

        Promise.all([loadCanvasImg(av), loadCanvasImg("../assets/img/logo.svg")]).then(function (imgs) {
          var avImg = imgs[0];
          var logoImg = imgs[1];
          var fareNum = Number(b.final_fare || b.estimated_fare || 0);
          var fareTxt = fareNum > 0 ? ("\u20B9" + fareNum.toLocaleString("en-IN")) : "Confirmed";
          var custPhone = cleanPhone10(b.customer_phone);
          var tripInfo = getTripModeInfo(b);

          ctx.fillStyle = "#f1f5f9";
          ctx.fillRect(0, 0, 900, 736);

          drawRoundedRect(ctx, 18, 18, 864, 700, 28);
          ctx.fillStyle = "#ffffff";
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = "#cbd5e1";
          ctx.stroke();

          ctx.save();
          drawRoundedRect(ctx, 18, 18, 864, 700, 28);
          ctx.clip();

          // Official Navy & Gold Header
          ctx.fillStyle = "#0f172a";
          ctx.fillRect(18, 18, 864, 102);
          ctx.fillStyle = "#facc15";
          ctx.fillRect(18, 18, 864, 9);

          if (logoImg) {
            drawRoundedRect(ctx, 42, 44, 54, 54, 13);
            ctx.save();
            ctx.clip();
            ctx.drawImage(logoImg, 42, 44, 54, 54);
            ctx.restore();
          }
          var txX = logoImg ? 112 : 42;
          ctx.fillStyle = "#ffffff";
          ctx.font = "800 27px sans-serif";
          ctx.fillText("BANDIKUI TAXI", txX, 70);
          ctx.fillStyle = "#facc15";
          ctx.font = "700 15px sans-serif";
          ctx.fillText("OFFICIAL LOCKED FARE CONFIRMATION", txX, 95);

          // Top-Right Booking ID Pill
          drawRoundedRect(ctx, 668, 48, 190, 44, 22);
          ctx.fillStyle = "#facc15";
          ctx.fill();
          ctx.fillStyle = "#0f172a";
          ctx.font = "800 19px sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("BOOKING #" + String(b.id || "-"), 763, 76);
          ctx.textAlign = "left";

          // Tamper-Proof Locked Fare Highlight Box
          drawRoundedRect(ctx, 42, 138, 816, 104, 18);
          ctx.fillStyle = "#ecfdf5";
          ctx.fill();
          ctx.lineWidth = 2.5;
          ctx.strokeStyle = "#16a34a";
          ctx.stroke();

          ctx.fillStyle = "#15803d";
          ctx.font = "800 14px sans-serif";
          ctx.fillText("FINAL AGREED FARE (LOCKED \u2713)", 64, 174);
          ctx.fillStyle = "#166534";
          ctx.font = "700 16px sans-serif";
          ctx.fillText("Confirmed Official Rate \u2022 Non-Editable Slip", 64, 206);

          ctx.fillStyle = "#15803d";
          ctx.font = "800 48px sans-serif";
          ctx.textAlign = "right";
          ctx.fillText(fareTxt, 834, 206);
          ctx.textAlign = "left";

          // 2-Col Customer + Schedule Cards
          var cCards = [
            {
              x: 42, w: 398, lbl: "CUSTOMER DETAILS",
              l1: String(b.customer_name || "Customer").slice(0, 26),
              l2: custPhone ? ("+91 " + custPhone) : "Verified Customer"
            },
            {
              x: 460, w: 398, lbl: "TRIP & SCHEDULE",
              l1: String(formatWhenLabel(b)).slice(0, 32),
              l2: String(b.passengers || 1) + " Pax \u2022 " + tripInfo.pill + " \u2022 " + (b.ac_preference ? "AC" : "Non-AC")
            }
          ];
          cCards.forEach(function (cd) {
            drawRoundedRect(ctx, cd.x, 260, cd.w, 94, 16);
            ctx.fillStyle = "#f8fafc";
            ctx.fill();
            ctx.lineWidth = 1.5;
            ctx.strokeStyle = "#e2e8f0";
            ctx.stroke();
            ctx.fillStyle = "#64748b";
            ctx.font = "800 12px sans-serif";
            ctx.fillText(cd.lbl, cd.x + 16, 286);
            ctx.fillStyle = "#0f172a";
            ctx.font = "800 20px sans-serif";
            ctx.fillText(cd.l1, cd.x + 16, 314);
            ctx.fillStyle = "#475569";
            ctx.font = "700 15px sans-serif";
            ctx.fillText(cd.l2, cd.x + 16, 338);
          });

          // Pickup & Drop Route Card
          drawRoundedRect(ctx, 42, 372, 816, 166, 18);
          ctx.fillStyle = "#ffffff";
          ctx.fill();
          ctx.lineWidth = 1.5;
          ctx.strokeStyle = "#cbd5e1";
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(72, 412, 8, 0, Math.PI * 2);
          ctx.fillStyle = "#16a34a";
          ctx.fill();
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(72, 424);
          ctx.lineTo(72, 474);
          ctx.lineWidth = 2;
          ctx.strokeStyle = "#94a3b8";
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = "#0f172a";
          ctx.fillRect(65, 478, 14, 14);

          ctx.fillStyle = "#64748b";
          ctx.font = "800 12px sans-serif";
          ctx.fillText("PICKUP LOCATION", 96, 404);
          ctx.fillStyle = "#0f172a";
          ctx.font = "800 19px sans-serif";
          drawWrappedCanvasText(ctx, b.pickup || "-", 96, 428, 742, 23, 2);

          ctx.fillStyle = "#64748b";
          ctx.font = "800 12px sans-serif";
          ctx.fillText("DROP DESTINATION", 96, 480);
          ctx.fillStyle = "#0f172a";
          ctx.font = "800 19px sans-serif";
          drawWrappedCanvasText(ctx, b.destination || "-", 96, 504, 742, 23, 2);

          // Assigned Driver Bar
          drawRoundedRect(ctx, 42, 554, 816, 86, 16);
          ctx.fillStyle = "#fffbeb";
          ctx.fill();
          ctx.lineWidth = 1.5;
          ctx.strokeStyle = "#fcd34d";
          ctx.stroke();

          ctx.save();
          ctx.beginPath();
          ctx.arc(88, 597, 28, 0, Math.PI * 2);
          ctx.closePath();
          ctx.clip();
          if (avImg) {
            ctx.drawImage(avImg, 60, 569, 56, 56);
          } else {
            ctx.fillStyle = "#1d4ed8";
            ctx.fillRect(60, 569, 56, 56);
            ctx.fillStyle = "#ffffff";
            ctx.font = "800 22px sans-serif";
            ctx.textAlign = "center";
            ctx.fillText(getInitials(v.driver), 88, 605);
            ctx.textAlign = "left";
          }
          ctx.restore();

          var dTitle = String(v.driver || "Assigned Driver").slice(0, 24);
          ctx.fillStyle = "#92400e";
          ctx.font = "800 11.5px sans-serif";
          ctx.fillText("ASSIGNED PARTNER DRIVER & TAXI", 132, 578);
          ctx.fillStyle = "#0f172a";
          ctx.font = "800 20px sans-serif";
          ctx.fillText(dTitle, 132, 604);
          if (isVer) {
            drawVerifiedBadge(ctx, Math.min(540, 132 + ctx.measureText(dTitle).width + 18), 597, 12);
          }
          ctx.fillStyle = "#334155";
          ctx.font = "700 15px sans-serif";
          ctx.fillText("+91 " + (state.phone || "-") + "  \u2022  " + String(v.model || "Taxi"), 132, 627);

          ctx.textAlign = "right";
          ctx.fillStyle = "#0f172a";
          ctx.font = "800 16px sans-serif";
          ctx.fillText("Partner #DRV-" + String(v.id || "-"), 836, 604);
          ctx.textAlign = "left";

          // Official Footer
          ctx.fillStyle = "#16a34a";
          ctx.fillRect(18, 658, 864, 60);
          ctx.fillStyle = "#ffffff";
          ctx.font = "800 17px sans-serif";
          ctx.fillText("Bandikui Taxi \u2022 Official Fare Locked Receipt \u2713", 42, 694);
          ctx.font = "700 16px sans-serif";
          ctx.textAlign = "right";
          ctx.fillText("Support: +91 8094006019", 856, 694);
          ctx.textAlign = "left";
          ctx.restore();

          canvasToPngFile(cv, "bandikui-taxi-booking-" + String(b.id || "slip") + "-receipt.png").then(resolve);
        });
      } catch (e) {
        resolve(null);
      }
    });
  }

  var receiptPngCache = {};

  function getCachedReceiptKey(b) {
    return [b && b.id, b && (b.final_fare || b.estimated_fare || 0), (state.driver && state.driver.driver) || "", state.phone || ""].join("|");
  }

  function warmReceiptPng(b) {
    if (!b) return;
    var key = getCachedReceiptKey(b);
    if (receiptPngCache[key]) return;
    drawBookingReceiptPng(b).then(function (f) {
      if (f) receiptPngCache[key] = f;
    });
  }

  function triggerPngDownload(pngFile) {
    if (!pngFile) return;
    try {
      var dlUrl = URL.createObjectURL(pngFile);
      var a = document.createElement("a");
      a.href = dlUrl;
      a.download = pngFile.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(dlUrl); }, 2500);
    } catch (e) {}
  }

  function openReceiptDirectInCustomerWa(b, viaAnchor) {
    if (!b) return;
    var custPhone = cleanPhone10(b.customer_phone);
    var shareText = buildCustomerConfirmWaMsg(b);
    state.waChatOpened[String(b.id)] = true;
    persistReceiptStepState();
    warmReceiptPng(b);
    setTimeout(function () {
      renderBroadcastBar(false);
      renderRides(false);
    }, 300);
    if (!viaAnchor) {
      if (custPhone) {
        window.open("https://wa.me/91" + custPhone + "?text=" + shareText, "_blank", "noopener");
      } else {
        toast("Customer phone number missing.", true);
      }
    }
  }

  async function shareBookingReceiptToCustomer(b, triggerBtn) {
    if (!b) return;
    var bidKey = String(b.id);
    var fareNum = Number(b.final_fare || b.estimated_fare || 0);
    var caption = state.waChatOpened[bidKey]
      ? ("Bandikui Taxi \u2014 Official Fixed Fare Receipt \u2713\nBooking #" + b.id + (fareNum > 0 ? (" | Final Fare: \u20B9" + fareNum.toLocaleString("en-IN") + " (Locked)") : ""))
      : decodeURIComponent(buildCustomerConfirmWaMsg(b));
    var key = getCachedReceiptKey(b);
    var pngFile = receiptPngCache[key];
    if (!pngFile) {
      var origHtml = triggerBtn ? triggerBtn.innerHTML : "";
      if (triggerBtn) {
        triggerBtn.disabled = true;
        triggerBtn.textContent = "Preparing Receipt Image...";
      }
      pngFile = await drawBookingReceiptPng(b);
      if (pngFile) receiptPngCache[key] = pngFile;
      if (triggerBtn) {
        triggerBtn.disabled = false;
        triggerBtn.innerHTML = origHtml;
      }
    }
    if (pngFile && navigator.share && navigator.canShare && navigator.canShare({ files: [pngFile] })) {
      try {
        await navigator.share({
          files: [pngFile],
          title: "Bandikui Taxi \u2014 Booking #" + b.id + " Fare Receipt",
          text: caption
        });
        state.receiptPhotoShared[bidKey] = true;
        persistReceiptStepState();
        renderBroadcastBar(false);
        renderRides(false);
        toast("Receipt photo shared \u2713", false, "Shared", 2200);
        return;
      } catch (e) {
        if (e && e.name === "AbortError") return;
      }
    }
    if (pngFile) {
      triggerPngDownload(pngFile);
      state.receiptPhotoShared[bidKey] = true;
      persistReceiptStepState();
      renderBroadcastBar(false);
      renderRides(false);
      toast("Receipt PNG saved! Customer chat me attach (+) karke bhejein \u2713", false, "PNG Saved", 3600);
    } else {
      toast("Could not generate receipt PNG.", true);
    }
  }

  async function sharePartnerIdCard() {
    var shareText = buildPartnerShareText();
    var pngFile = await drawPartnerIdCardPng();
    if (pngFile && navigator.share && navigator.canShare && navigator.canShare({ files: [pngFile] })) {
      try {
        await navigator.share({
          files: [pngFile],
          title: "Bandikui Taxi — Partner ID Card",
          text: shareText
        });
        return;
      } catch (e) {
        if (e && e.name === "AbortError") return;
      }
    }
    if (navigator.share) {
      try {
        await navigator.share({
          title: "Bandikui Taxi — Partner ID Card",
          text: shareText
        });
        return;
      } catch (e) {
        if (e && e.name === "AbortError") return;
      }
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(shareText);
        toast("ID Card details & links copied! Paste on WhatsApp Status \u2713", false, "Ready to Share");
        return;
      }
    } catch (e) {}
    window.open("https://wa.me/?text=" + encodeURIComponent(shareText), "_blank", "noopener");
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
    var tag = document.getElementById("drv-duty-tag");
    var onLbl = document.getElementById("drv-switch-on-lbl");
    var offLbl = document.getElementById("drv-switch-off-lbl");
    var title = document.getElementById("drv-duty-title");
    var sub = document.getElementById("drv-duty-sub");
    if (card) card.classList.toggle("is-off", !isOn);
    if (btn) {
      btn.classList.toggle("is-on", isOn);
      btn.classList.toggle("is-off", !isOn);
      btn.setAttribute("aria-checked", isOn ? "true" : "false");
    }
    if (onLbl) onLbl.style.opacity = isOn ? "1" : "0.45";
    if (offLbl) offLbl.style.opacity = isOn ? "0.45" : "1";
    if (tag) tag.textContent = isOn ? "ON DUTY" : "OFF DUTY";
    if (title) title.textContent = isOn ? "Ready for Bookings" : "Duty Off";
    if (sub) sub.textContent = isOn
      ? "Ready to accept bookings \u2022 \u0905\u092C \u0906\u092A \u092C\u0941\u0915\u093F\u0902\u0917 \u0932\u0947\u0928\u0947 \u0915\u0947 \u0932\u093F\u090F \u0924\u0948\u092F\u093E\u0930 \u0939\u0948\u0902\u0964 \u0909\u092A\u0932\u092C\u094D\u0927 \u0928 \u0939\u094B\u0902 \u0924\u094B \u092C\u0902\u0926 \u0915\u0930\u0947\u0902\u0964"
      : "Duty paused \u2022 \u0905\u092D\u0940 \u0921\u094D\u092F\u0942\u091F\u0940 \u092C\u0902\u0926 \u0939\u0948\u0964 \u0938\u0935\u093E\u0930\u0940 \u0932\u0947\u0928\u0947 \u0915\u0947 \u0932\u093F\u090F \u0909\u092A\u0932\u092C\u094D\u0927 \u0939\u094B\u0902 \u0924\u094B \u091A\u093E\u0932\u0942 \u0915\u0930\u0947\u0902\u0964";
    updateSyncPill(false);
    renderBroadcastBar();
  }

  var MONTH_MAP = {
    jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06",
    jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12"
  };

  function istYmdFromMs(ms) {
    return new Date(ms + 19800000).toISOString().slice(0, 10);
  }

  function todayIstYmd() {
    return istYmdFromMs(Date.now());
  }

  function getBookingTripYmd(b) {
    if (!b) return todayIstYmd();
    var raw = String(b.travel_datetime || "").split("|")[0].trim();
    if (raw) {
      var isoM = raw.match(/(\d{4}-\d{2}-\d{2})/);
      if (isoM) return isoM[1];
      var norm = raw.replace(/\bSept\b/gi, "Sep");
      var dmy = norm.match(/(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})/);
      if (dmy) {
        var mk = dmy[2].slice(0, 3).toLowerCase();
        var mm = MONTH_MAP[mk];
        if (mm) return dmy[3] + "-" + mm + "-" + String(dmy[1]).padStart(2, "0");
      }
    }
    if (b.created_at) {
      var ms = Date.parse(b.created_at);
      if (!isNaN(ms)) return istYmdFromMs(ms);
    }
    return todayIstYmd();
  }

  function isBackDatedBooking(b) {
    return getBookingTripYmd(b) < todayIstYmd();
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

  function buildDirectionsUrl(b) {
    var p = String((b && b.pickup) || "").trim();
    var d = String((b && b.destination) || "").trim();
    if (!p && !d) return "";
    if (!p) return "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(d);
    if (!d) return "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(p);
    return "https://www.google.com/maps/dir/?api=1&origin=" + encodeURIComponent(p) + "&destination=" + encodeURIComponent(d);
  }

  function renderTimelineRoute(pickup, destination, timeStr) {
    return (
      '<div class="drv-tl-route">' +
        '<div class="drv-tl-row">' +
          '<span class="drv-tl-dot pick"></span>' +
          '<div style="min-width:0;flex:1;"><span class="drv-tl-lbl">Pickup</span><strong>' + esc(pickup || "-") + '</strong></div>' +
        '</div>' +
        '<div class="drv-tl-row">' +
          '<span class="drv-tl-dot drop"></span>' +
          '<div style="min-width:0;flex:1;"><span class="drv-tl-lbl">Drop</span><strong>' + esc(destination || "-") + '</strong></div>' +
        '</div>' +
        (timeStr ? '<div style="font-size:12px;color:#475569;padding-top:4px;border-top:1px dashed #cbd5e1;"><b>When:</b> <strong style="color:#0f172a;">' + esc(timeStr) + '</strong></div>' : '') +
      '</div>'
    );
  }

  function buildCustomerConfirmWaMsg(b) {
    var dName = (state.driver && state.driver.driver) || "Bandikui Taxi Driver";
    var dModel = (state.driver && state.driver.model) || "Taxi";
    var tripInfo = getTripModeInfo(b);
    var fareNum = Number(b.final_fare || b.estimated_fare || 0);
    return encodeURIComponent(
      "*BANDIKUI TAXI \u2014 OFFICIAL FARE RECEIPT \u2713*\n" +
      "*Booking #" + b.id + " \u2014 CONFIRMED*\n\n" +
      "*Passenger:* " + (b.customer_name || "Guest") + " ji\n" +
      "*Pickup:* " + (b.pickup || "-") + "\n" +
      "*Drop:* " + (b.destination || "-") + "\n" +
      "*Date & Time:* " + formatWhenLabel(b) + "\n" +
      "*Trip:* " + tripInfo.pill + " (" + (b.ac_preference ? "AC" : "Non-AC") + ")\n" +
      (fareNum > 0 ? "*Final Fixed Fare:* *\u20B9" + fareNum.toLocaleString("en-IN") + " (Locked \u2713)*\n" : "") +
      "\n*Driver:* " + dName + " (+91 " + (state.phone || "") + ")\n" +
      "*Taxi:* " + dModel + "\n\n" +
      "_Verified fixed fare receipt. Have a safe journey!_"
    );
  }

  function renderAllottedActionBox(b, isReadOnly, showMyRidesLink) {
    if (isReadOnly) return "";
    var st = String(b.status || "pending").toLowerCase();
    var needsReview = st === "pending" || (st === "confirmed" && !(Number(b.final_fare) > 0));
    var custPhone = cleanPhone10(b.customer_phone);
    var mapsUrl = buildDirectionsUrl(b);
    var fare = b.final_fare || b.estimated_fare || "";
    var isContacted = Boolean(state.contacted[String(b.id)]);
    var rider = String(b.customer_name || "Guest").trim();
    var talkWaMsg = encodeURIComponent(
      "Hello " + rider + ", I am " + ((state.driver && state.driver.driver) || "Bandikui Taxi Driver") +
      " (" + ((state.driver && state.driver.model) || "Taxi") + ") calling regarding your Booking #" + b.id +
      " (" + (b.pickup || "") + " -> " + (b.destination || "") + ") fare and timing."
    );

    if (needsReview) {
      return (
        '<div class="drv-offer-box">' +
          '<div class="drv-stepper">' +
            '<span class="drv-step-pill ' + (isContacted ? 'done' : '') + '">' + (isContacted ? '&#10003; 1. Contacted' : '1. Call / WhatsApp') + '</span>' +
            '<span class="drv-step-line ' + (isContacted ? 'done' : '') + '"></span>' +
            '<span class="drv-step-pill ' + (isContacted ? '' : 'muted') + '">2. Lock Fare &amp; Share</span>' +
          '</div>' +
          (custPhone
            ? '<div class="drv-contact-grid">' +
                '<a class="drv-btn-sm drv-btn-call-solid" data-ride-contact="' + esc(b.id) + '" href="tel:+91' + esc(custPhone) + '">' + ICON_CALL_SVG + '<span>Call Customer</span></a>' +
                '<a class="drv-btn-sm drv-btn-wa-solid" data-ride-contact="' + esc(b.id) + '" href="https://wa.me/91' + esc(custPhone) + '?text=' + talkWaMsg + '" target="_blank" rel="noopener">' + ICON_WA_SVG + '<span>WhatsApp</span></a>' +
              '</div>'
            : '') +
          '<div style="font-size:13.5px;font-weight:800;color:#0f172a;margin-bottom:8px;line-height:1.45;">' +
            (isContacted
              ? '\u0915\u093F\u0930\u093E\u092F\u093E \u0935\u0939\u0940 \u0932\u093F\u0916\u0947\u0902 \u091C\u094B \u0915\u0949\u0932 \u092F\u093E WhatsApp \u092A\u0930 \u0924\u092F \u0939\u0941\u0906 \u0939\u0948:<span style="display:block;font-size:12px;font-weight:700;color:#15803d;margin-top:2px;">Enter exact fare fixed on Call / WhatsApp, then Lock &amp; Approve &#10003;</span>'
              : '1. \u092A\u0939\u0932\u0947 \u090A\u092A\u0930 Call \u092F\u093E WhatsApp \u092A\u0930 \u0917\u094D\u0930\u093E\u0939\u0915 \u0938\u0947 \u0915\u093F\u0930\u093E\u092F\u093E \u0924\u092F \u0915\u0930\u0947\u0902\u0964<span style="display:block;font-size:12px;font-weight:700;color:#64748b;margin-top:2px;">Tap Call or WhatsApp above first, then enter final fixed fare below.</span>') +
          '</div>' +
          '<div class="drv-fare-row">' +
            '<span>Final Fare &#8377;</span>' +
            '<input type="number" inputmode="numeric" min="50" data-offer-fare="' + esc(b.id) + '" value="' + esc(fare) + '" placeholder="\u0924\u092F \u0915\u093F\u0930\u093E\u092F\u093E \u0932\u093F\u0916\u0947\u0902"' + (isContacted ? '' : ' disabled') + ' />' +
          '</div>' +
          '<div class="drv-decision-grid">' +
            '<button type="button" class="drv-btn-sm" style="background:#16a34a;color:#ffffff;border-color:#15803d;" data-ride-accept="' + esc(b.id) + '"' + (isContacted ? '' : ' disabled') + '>Lock Fare &amp; Approve &#10003;</button>' +
            '<button type="button" class="drv-btn-sm drv-btn-del" data-ride-reject="' + esc(b.id) + '"' + (isContacted ? '' : ' disabled') + '>Reject</button>' +
          '</div>' +
        '</div>'
      );
    }

    var lockedFareNum = Number(b.final_fare || b.estimated_fare || 0);
    var directWaHref = custPhone ? ("https://wa.me/91" + esc(custPhone) + "?text=" + buildCustomerConfirmWaMsg(b)) : "";
    var chatOpened = Boolean(state.waChatOpened[String(b.id)]);
    var photoShared = Boolean(state.receiptPhotoShared[String(b.id)]);
    var s1Primary = !chatOpened;
    var s2Primary = chatOpened && !photoShared;
    var b1Style = s1Primary
      ? "background:#059669;color:#ffffff;border:1px solid #047857;box-shadow:0 3px 10px rgba(5,150,105,0.22);"
      : "background:#ecfdf5;color:#047857;border:1px solid #6ee7b7;";
    var b2Style = s2Primary
      ? "background:#059669;color:#ffffff;border:1px solid #047857;box-shadow:0 3px 10px rgba(5,150,105,0.22);"
      : (photoShared
          ? "background:#ecfdf5;color:#047857;border:1px solid #6ee7b7;"
          : "background:#ffffff;color:#0f172a;border:1px solid #cbd5e1;");
    warmReceiptPng(b);
    return (
      '<div class="drv-offer-box" style="background:#f8fafc;border:1px solid #cbd5e1;">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:9px;">' +
          '<span style="font-size:13.5px;font-weight:800;color:#0f172a;letter-spacing:-0.01em;">Send Details to Customer</span>' +
          '<span style="font-size:11px;font-weight:800;color:#047857;background:#ecfdf5;border:1px solid #a7f3d0;padding:3px 9px;border-radius:999px;white-space:nowrap;">&#10003; &#8377;' + esc(lockedFareNum.toLocaleString("en-IN")) + ' Locked</span>' +
        '</div>' +
        '<div style="display:grid;grid-template-columns:' + (directWaHref ? '1fr 1fr' : '1fr') + ';gap:8px;margin-bottom:9px;">' +
          (directWaHref
            ? '<a class="drv-btn" href="' + directWaHref + '" target="_blank" rel="noopener" data-share-receipt="' + esc(b.id) + '" style="min-height:46px;padding:0 8px;border-radius:11px;font-size:12.5px;gap:6px;text-decoration:none;white-space:nowrap;' + b1Style + '">' +
                (s1Primary ? ICON_WA_RING_SVG : ICON_WA_SVG) +
                '<span>' + (chatOpened ? '&#10003; Booking Sent' : 'Booking Details') + '</span>' +
              '</a>'
            : '') +
          '<button type="button" class="drv-btn" data-share-receipt-file="' + esc(b.id) + '" style="min-height:46px;padding:0 8px;border-radius:11px;font-size:12.5px;gap:6px;white-space:nowrap;' + b2Style + '">' +
            (s2Primary ? ICON_WA_RING_SVG : ICON_WA_SVG) +
            '<span>' + (photoShared ? '&#10003; Receipt Sent' : 'Official Receipt') + '</span>' +
          '</button>' +
        '</div>' +
        '<div class="drv-actions" style="border-top:1px solid #e2e8f0;padding-top:9px;margin-top:0;">' +
          (custPhone ? '<a class="drv-btn-sm" style="min-height:42px;font-size:13px;background:#ffffff;color:#0f172a;border:1px solid #cbd5e1;" href="tel:+91' + esc(custPhone) + '">' + ICON_CALL_SVG + '<span>Call Customer</span></a>' : '') +
          (mapsUrl ? '<a class="drv-btn-sm' + (custPhone ? '' : ' full') + '" style="min-height:42px;font-size:13px;background:#ffffff;color:#0f172a;border:1px solid #cbd5e1;" href="' + esc(mapsUrl) + '" target="_blank" rel="noopener noreferrer"><i data-lucide="map-pin" style="width:18px;height:18px;color:#d97706;"></i><span>Google Maps</span></a>' : '') +
          (st === "confirmed" ? '<button type="button" class="drv-btn-sm full" style="min-height:44px;font-size:13.5px;background:#0f172a;color:#ffffff;border:1px solid #0f172a;border-radius:11px;" data-ride-done="' + esc(b.id) + '">Mark Ride Completed &#10003;</button>' : '') +
        '</div>' +
      '</div>'
    );
  }

  function renderBroadcastBar(silentMode) {
    var bar = document.getElementById("drv-broadcast-bar");
    var callout = document.getElementById("drv-allot-callout");
    var offersBadge = document.getElementById("drv-offers-badge");
    if (callout) callout.style.display = "none";

    var waitItems = (state.broadcasts || []).filter(function (b) {
      return b.feed_kind === "broadcast_waiting" && !isBackDatedBooking(b);
    }).slice(0, 6);
    var todayYmd = todayIstYmd();
    var myAllottedToday = (state.rides || []).filter(function (b) {
      if ((b.feed_kind || "assigned") !== "assigned") return false;
      var st = String(b.status || "pending").toLowerCase();
      if (st === "cancelled") return false;
      var createdYmd = "";
      if (b.created_at) {
        var cMs = Date.parse(b.created_at);
        if (!isNaN(cMs)) createdYmd = istYmdFromMs(cMs);
      }
      var tripYmd = getBookingTripYmd(b);
      return createdYmd === todayYmd || tripYmd >= todayYmd;
    }).slice(0, 6);
    var allottedAll = (state.broadcasts || []).filter(function (b) {
      var isOtherAllot = b.feed_kind === "broadcast_allotted" || (b.feed_kind === "history" && b.is_allotted);
      if (!isOtherAllot) return false;
      var createdYmd = "";
      if (b.created_at) {
        var cMs = Date.parse(b.created_at);
        if (!isNaN(cMs)) createdYmd = istYmdFromMs(cMs);
      }
      var tripYmd = getBookingTripYmd(b);
      return createdYmd === todayYmd || tripYmd >= todayYmd;
    });
    var allottedSlim = allottedAll.slice(0, 6);
    var vObj = state.driver || {};
    var isVer = vObj.badge === true || /verified|true/i.test(String(vObj.badge || ""));

    if (offersBadge) {
      offersBadge.textContent = waitItems.length > 99 ? "99+" : String(waitItems.length);
      offersBadge.classList.toggle("show", waitItems.length > 0);
    }

    if (!bar) return;

    var sig = [
      state.duty,
      state.isLoadingFeed ? 1 : 0,
      isVer ? 1 : 0,
      waitItems.map(function (b) {
        return [b.id, b.my_requested ? 1 : 0, b.request_count || 0, b.estimated_fare || 0, b.pickup || "", b.destination || "", b.travel_datetime || "", b.customer_name || "", b.passengers || 1, b.ac_preference ? 1 : 0, b.trip_type || ""].join("~");
      }).join(";"),
      myAllottedToday.map(function (b) {
        var bidKey = String(b.id);
        return [b.id, b.status || "", b.final_fare || 0, b.estimated_fare || 0, b.customer_phone || "", b.pickup || "", b.destination || "", b.travel_datetime || "", b.customer_name || "", b.passengers || 1, b.ac_preference ? 1 : 0, b.trip_type || "", state.contacted[bidKey] ? 1 : 0, state.waChatOpened[bidKey] ? 1 : 0, state.receiptPhotoShared[bidKey] ? 1 : 0].join("~");
      }).join(";"),
      allottedSlim.map(function (b) {
        return [b.id, b.pickup || "", b.destination || "", b.travel_datetime || "", b.customer_name || "", b.passengers || 1, b.estimated_fare || 0, b.driver_action || ""].join("~");
      }).join(";"),
      allottedAll.length
    ].join("||");
    if (state.lastSigs.bcast === sig) return;
    var activeBcastEl = document.activeElement;
    if (silentMode && activeBcastEl && activeBcastEl.closest && activeBcastEl.closest("#drv-broadcast-bar") && activeBcastEl.matches && activeBcastEl.matches("[data-offer-fare]")) {
      return;
    }
    state.lastSigs.bcast = sig;

    if (state.isLoadingFeed && !waitItems.length && !myAllottedToday.length && !allottedSlim.length) {
      bar.style.display = "flex";
      bar.innerHTML = [1, 2].map(function () {
        return (
          '<div class="drv-skel-card">' +
            '<div class="drv-skel-bar" style="width:52%;margin-bottom:10px;"></div>' +
            '<div class="drv-skel-bar" style="width:84%;height:10px;margin-bottom:12px;"></div>' +
            '<div class="drv-skel-bar" style="width:100%;height:56px;"></div>' +
          '</div>'
        );
      }).join("");
      return;
    }

    var headBadge = waitItems.length
      ? '<span class="drv-badge drv-b-warn">' + waitItems.length + ' Waiting</span>'
      : (myAllottedToday.length
          ? '<span class="drv-badge drv-b-ok">' + myAllottedToday.length + ' Allotted to You</span>'
          : (state.duty === "off"
              ? '<span class="drv-badge drv-b-err">Duty OFF</span>'
              : '<span class="drv-badge drv-b-ok">Live Watching</span>'));

    var headHtml =
      '<div class="drv-bcast-head">' +
        '<div class="drv-bcast-head-title">' +
          '<span class="drv-live-dot" style="' + (waitItems.length ? "" : "background:#16a34a;box-shadow:0 0 0 4px rgba(22,163,74,0.16);") + '"></span>' +
          '<span>Today\'s Live Dispatch &bull; \u0906\u091C \u0915\u0940 \u092C\u0941\u0915\u093F\u0902\u0917</span>' +
        '</div>' +
        headBadge +
      '</div>';

    var emptyStateHtml = "";
    if (!waitItems.length && !myAllottedToday.length && !allottedSlim.length) {
      if (state.duty === "off") {
        emptyStateHtml =
          '<div class="drv-empty-hero is-off">' +
            '<div class="drv-empty-ico"><i data-lucide="power-off" style="width:30px;height:30px;"></i></div>' +
            '<div>' +
              '<div style="font-size:16px;font-weight:800;color:#0f172a;">You are Off Duty &bull; \u0906\u092A \u0905\u092D\u0940 \u0911\u092B \u0921\u094D\u092F\u0942\u091F\u0940 \u0939\u0948\u0902</div>' +
              '<p style="margin:6px 0 0;font-size:13px;color:#475569;line-height:1.55;">No new waiting bookings right now. Pull down to refresh or turn ON Duty to receive offers.<br />\u0905\u092D\u0940 \u0915\u094B\u0908 \u0928\u0908 \u092C\u0941\u0915\u093F\u0902\u0917 \u0928\u0939\u0940\u0902 \u0939\u0948\u0964 \u0930\u093F\u092B\u094D\u0930\u0947\u0936 \u0915\u0930\u0947\u0902 \u092F\u093E \u0921\u094D\u092F\u0942\u091F\u0940 \u091A\u093E\u0932\u0942 \u0915\u0930\u0947\u0902\u0964</p>' +
            '</div>' +
            '<div style="display:flex;flex-wrap:wrap;justify-content:center;gap:8px;width:100%;margin-top:2px;">' +
              '<button type="button" class="drv-btn drv-btn-green" data-quick-duty-on="1" style="min-height:46px;padding:11px 18px;"><i data-lucide="power" style="width:18px;height:18px;"></i><span>Turn ON Duty</span></button>' +
              '<button type="button" class="drv-btn-sm" data-quick-refresh="1" style="min-height:46px;background:#ffffff;color:#1d4ed8;border-color:#93c5fd;"><i data-lucide="refresh-cw" style="width:17px;height:17px;"></i><span>Refresh &bull; \u0930\u093F\u092B\u094D\u0930\u0947\u0936</span></button>' +
            '</div>' +
          '</div>';
      } else {
        emptyStateHtml =
          '<div class="drv-empty-hero">' +
            '<div class="drv-empty-ico"><i data-lucide="radio" style="width:30px;height:30px;"></i></div>' +
            '<div>' +
              '<div style="font-size:16px;font-weight:800;color:#0f172a;">No New Bookings Right Now &bull; \u0905\u092D\u0940 \u0915\u094B\u0908 \u0928\u0908 \u092C\u0941\u0915\u093F\u0902\u0917 \u0928\u0939\u0940\u0902 \u0939\u0948</div>' +
              '<p style="margin:6px 0 0;font-size:13px;color:#475569;line-height:1.55;">Pull down or tap Refresh to check latest bookings anytime.<br />\u0928\u0908 \u092C\u0941\u0915\u093F\u0902\u0917 \u0926\u0947\u0916\u0928\u0947 \u0915\u0947 \u0932\u093F\u090F \u0928\u0940\u091A\u0947 \u0916\u0940\u0902\u091A\u0915\u0930 \u092F\u093E Refresh \u092C\u091F\u0928 \u0926\u092C\u093E\u0915\u0930 \u0930\u093F\u092B\u094D\u0930\u0947\u0936 \u0915\u0930\u0947\u0902\u0964</p>' +
            '</div>' +
            '<span class="drv-badge drv-b-ok" style="font-size:11.5px;padding:5px 12px;">Live Auto-Sync Active &bull; \u0932\u093E\u0907\u0935 \u0905\u092A\u0921\u0947\u091F \u091A\u093E\u0932\u0942</span>' +
            '<div style="display:flex;flex-wrap:wrap;justify-content:center;gap:8px;width:100%;margin-top:4px;">' +
              '<button type="button" class="drv-btn-sm" data-quick-refresh="1" style="min-height:46px;background:#1d4ed8;color:#ffffff;border-color:#1e40af;"><i data-lucide="refresh-cw" style="width:17px;height:17px;"></i><span>Refresh Now &bull; \u0930\u093F\u092B\u094D\u0930\u0947\u0936 \u0915\u0930\u0947\u0902</span></button>' +
              '<button type="button" class="drv-btn-sm" data-drv-tab="rides" style="min-height:46px;background:#f8fafc;color:#0f172a;border-color:#cbd5e1;"><i data-lucide="navigation" style="width:17px;height:17px;"></i><span>Check My Rides &rarr;</span></button>' +
            '</div>' +
          '</div>';
      }
    }

    var waitHtml = waitItems.map(function (b) {
      var rider = String(b.customer_name || "Customer").trim();
      var pax = Number(b.passengers || 1);
      var whenTxt = formatWhenLabel(b);
      var tripInfo = getTripModeInfo(b);
      var fareNum = Number(b.estimated_fare || 0);
      var reqCnt = Number(b.request_count || 0);
      var isReqd = Boolean(b.my_requested);
      var actionHtml = "";
      if (state.duty === "off") {
        actionHtml =
          '<button type="button" class="drv-req-btn is-locked-off" data-quick-duty-on="1">' +
            '<i data-lucide="power" style="width:18px;height:18px;"></i>' +
            '<span>Turn ON Duty to Request &bull; \u0905\u0928\u0941\u0930\u094B\u0927 \u0939\u0947\u0924\u0941 \u0921\u094D\u092F\u0942\u091F\u0940 \u091A\u093E\u0932\u0942 \u0915\u0930\u0947\u0902</span>' +
          '</button>';
      } else {
        actionHtml = isReqd
          ? '<div class="drv-req-sent">' +
              '<span>&#10003; Request Sent &mdash; Waiting for Allotment / \u0905\u0928\u0941\u0930\u094B\u0927 \u092D\u0947\u091C\u093E \u0917\u092F\u093E</span>' +
              (reqCnt > 1 ? '<span style="font-size:11px;background:#dcfce7;padding:2px 8px;border-radius:9999px;">' + reqCnt + ' Drivers Ready</span>' : '') +
            '</div>'
          : '<button type="button" class="drv-req-btn" data-req-booking="' + esc(b.id) + '">' +
              '<i data-lucide="hand" style="width:18px;height:18px;"></i>' +
              '<span>I Want This Booking &bull; \u092E\u0941\u091D\u0947 \u092F\u0939 \u092C\u0941\u0915\u093F\u0902\u0917 \u091A\u093E\u0939\u093F\u090F</span>' +
            '</button>';
      }

      return (
        '<div class="drv-bcast-chip wait">' +
          '<div class="drv-bcast-top">' +
            '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">' +
              '<span class="drv-bcast-id">Booking #' + esc(b.id) + '</span>' +
              '<span class="drv-badge drv-b-warn">WAITING ALLOTMENT</span>' +
            '</div>' +
            (fareNum > 0 ? '<span class="drv-fare-pill">Est. &#8377;' + esc(fareNum.toLocaleString("en-IN")) + '</span>' : '') +
          '</div>' +
          '<div class="drv-bcast-pills">' +
            '<span class="drv-pill-info drv-pill-rider">Booked by: <strong>' + esc(rider) + '</strong></span>' +
            '<span class="drv-pill-info drv-pill-pax">' + esc(pax) + ' ' + (pax === 1 ? 'Passenger' : 'Passengers') + '</span>' +
            '<span class="drv-pill-info ' + tripInfo.cls + '">' + esc(tripInfo.pill) + '</span>' +
            '<span class="drv-pill-info drv-pill-oneway">' + (b.ac_preference ? "AC" : "Non-AC") + '</span>' +
          '</div>' +
          renderTimelineRoute(b.pickup, b.destination, whenTxt) +
          actionHtml +
          '<div class="drv-bcast-foot">Customer contact stays hidden until Admin allots this booking.</div>' +
        '</div>'
      );
    }).join("");

    var myAllottedHtml = myAllottedToday.map(function (b) {
      var rider = String(b.customer_name || "Customer").trim();
      var pax = Number(b.passengers || 1);
      var whenTxt = formatWhenLabel(b);
      var tripInfo = getTripModeInfo(b);
      var st = String(b.status || "pending").toLowerCase();
      var isDone = st === "completed";
      var isLocked = st === "confirmed" && Number(b.final_fare) > 0;
      var fareVal = Number(b.final_fare || b.estimated_fare || 0);
      var fareTxt = fareVal > 0 ? ((b.final_fare ? "Locked " : "Est. ") + "&#8377;" + esc(fareVal.toLocaleString("en-IN"))) : "";
      var custPhone = isDone ? "" : cleanPhone10(b.customer_phone);
      var statusBadge = isDone
        ? '<span class="drv-badge drv-b-ok">ALLOTTED TO YOU &bull; COMPLETED &#10003;</span>'
        : (isLocked
            ? '<span class="drv-badge drv-b-ok">FARE LOCKED &bull; APPROVED &#10003;</span>'
            : '<span class="drv-badge drv-b-ok">ALLOTTED TO YOU &#10003;</span>');

      return (
        '<div class="drv-bcast-chip" style="border:2px solid #16a34a;background:linear-gradient(180deg,#f0fdf4 0%,#ffffff 34%);">' +
          '<div class="drv-bcast-top">' +
            '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">' +
              '<span class="drv-bcast-id">Booking #' + esc(b.id) + '</span>' +
              statusBadge +
            '</div>' +
            (fareTxt ? '<span class="drv-fare-pill">' + fareTxt + '</span>' : '') +
          '</div>' +
          '<div class="drv-bcast-pills">' +
            '<span class="drv-pill-info drv-pill-rider">Booked by: <strong>' + esc(rider) + '</strong></span>' +
            '<span class="drv-pill-info drv-pill-pax">' + esc(pax) + ' ' + (pax === 1 ? 'Passenger' : 'Passengers') + '</span>' +
            '<span class="drv-pill-info ' + tripInfo.cls + '">' + esc(tripInfo.pill) + '</span>' +
            '<span class="drv-pill-info drv-pill-oneway">' + (b.ac_preference ? "AC" : "Non-AC") + '</span>' +
          '</div>' +
          renderTimelineRoute(b.pickup, b.destination, whenTxt) +
          '<div style="padding:10px 12px;border-radius:11px;background:#ecfdf5;border:1px solid #86efac;color:#166534;font-size:13.5px;font-weight:800;line-height:1.45;">' +
            '&#10003; \u092F\u0939 \u092C\u0941\u0915\u093F\u0902\u0917 \u0906\u092A\u0915\u094B \u0905\u0932\u0949\u091F \u0915\u0930 \u0926\u0940 \u0917\u0908 \u0939\u0948 &bull; Allotted to You' +
            (custPhone ? ' &bull; +91 ' + esc(custPhone) : '') +
          '</div>' +
          renderAllottedActionBox(b, isDone, true) +
          (isDone
            ? '<button type="button" class="drv-btn-sm" data-open-ride="' + esc(b.id) + '" style="width:100%;margin-top:8px;background:#ffffff;color:#1d4ed8;border-color:#bfdbfe;"><span>View Details &rarr;</span></button>'
            : '') +
        '</div>'
      );
    }).join("");

    var tickerHead = allottedSlim.length
      ? '<div style="display:flex;align-items:center;margin-top:6px;padding:0 2px;"><span style="font-size:12.5px;font-weight:800;color:#0f172a;">Allotted to Other Drivers &bull; \u0905\u0928\u094D\u092F \u0921\u094D\u0930\u093E\u0907\u0935\u0930 \u0915\u094B \u0906\u0935\u0902\u091F\u093F\u0924</span></div>'
      : '';

    var tickerHtml = allottedSlim.map(function (b) {
      var rider = String(b.customer_name || "Customer").trim();
      var pax = Number(b.passengers || 1);
      var whenTxt = formatWhenLabel(b);
      var tripInfo = getTripModeInfo(b);
      var fareNum = Number(b.estimated_fare || 0);
      var badgeWaMsg = encodeURIComponent(
        "Hello Bandikui Taxi Team, I am " + (vObj.driver || "Driver") +
        " (+91 " + (state.phone || "") + ", Partner #DRV-" + (vObj.id || "-") + ", " + (vObj.model || "Taxi") + ").\n" +
        "I saw Booking #" + b.id + " was allotted to another driver. I want to get the Verified Blue Badge (✓) to boost my booking allotment priority. Please share the details."
      );
      var upsellBox = isVer ? "" : (
        '<div style="margin-top:9px;padding:11px 12px;border-radius:12px;background:#f8fafc;border:1px solid #cbd5e1;border-left:4px solid #2563eb;">' +
          '<div style="font-size:12.5px;font-weight:700;color:#334155;line-height:1.45;margin-bottom:8px;">' +
            'Boost allotment priority with Verified Blue Badge (&#10003;)<br />' +
            '<span style="color:#475569;font-weight:600;">\u0905\u0917\u0932\u0940 \u092C\u0941\u0915\u093F\u0902\u0917 \u092E\u0947\u0902 \u092A\u094D\u0930\u093E\u0925\u092E\u093F\u0915\u0924\u093E \u0915\u0947 \u0932\u093F\u090F \u092C\u094D\u0932\u0942 \u092C\u0948\u091C (&#10003;) \u0932\u0917\u0935\u093E\u090F\u0901\u0964</span>' +
          '</div>' +
          '<a href="https://wa.me/' + OWNER_WA + '?text=' + badgeWaMsg + '" target="_blank" rel="noopener" class="drv-btn drv-btn-wa-solid" style="width:100%;min-height:46px;font-size:13.5px;border-radius:11px;white-space:nowrap;">' +
            ICON_WA_SVG +
            '<span>Get Verified Badge &bull; \u092C\u0948\u091C \u0932\u0917\u0935\u093E\u090F\u0901</span>' +
          '</a>' +
        '</div>'
      );

      return (
        '<div class="drv-bcast-chip" style="border-color:#cbd5e1;background:#ffffff;">' +
          '<div class="drv-bcast-top">' +
            '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">' +
              '<span class="drv-bcast-id">Booking #' + esc(b.id) + '</span>' +
              '<span class="drv-badge drv-b-info">ALLOTTED TO OTHER</span>' +
            '</div>' +
            (fareNum > 0 ? '<span class="drv-fare-pill">Est. &#8377;' + esc(fareNum.toLocaleString("en-IN")) + '</span>' : '') +
          '</div>' +
          '<div class="drv-bcast-pills">' +
            '<span class="drv-pill-info drv-pill-rider">Booked by: <strong>' + esc(rider) + '</strong></span>' +
            '<span class="drv-pill-info drv-pill-pax">' + esc(pax) + ' ' + (pax === 1 ? 'Passenger' : 'Passengers') + '</span>' +
            '<span class="drv-pill-info ' + tripInfo.cls + '">' + esc(tripInfo.pill) + '</span>' +
            '<span class="drv-pill-info drv-pill-oneway">' + (b.ac_preference ? "AC" : "Non-AC") + '</span>' +
          '</div>' +
          renderTimelineRoute(b.pickup, b.destination, whenTxt) +
          '<div style="padding:9px 11px;border-radius:11px;background:#f1f5f9;border:1px solid #cbd5e1;color:#334155;font-size:12px;font-weight:700;line-height:1.45;">' +
            (b.driver_action === "rejected"
              ? 'You declined this booking &mdash; now allotted to another driver. / \u0906\u092A\u0928\u0947 \u092F\u0939 \u092C\u0941\u0915\u093F\u0902\u0917 \u0905\u0938\u094D\u0935\u0940\u0915\u093E\u0930 \u0915\u0940 \u0925\u0940 \u2014 \u0905\u092C \u0905\u0928\u094D\u092F \u0921\u094D\u0930\u093E\u0907\u0935\u0930 \u0915\u094B \u0906\u0935\u0902\u091F\u093F\u0924 \u0939\u0948\u0964'
              : 'Allotted to another driver &bull; \u092F\u0939 \u092C\u0941\u0915\u093F\u0902\u0917 \u0915\u093F\u0938\u0940 \u0905\u0928\u094D\u092F \u0921\u094D\u0930\u093E\u0907\u0935\u0930 \u0915\u094B \u0906\u0935\u0902\u091F\u093F\u0924 \u0939\u094B \u0917\u0908 \u0939\u0948\u0964') +
          '</div>' +
          upsellBox +
        '</div>'
      );
    }).join("");

    bar.style.display = "flex";
    bar.innerHTML = headHtml + waitHtml + myAllottedHtml + tickerHead + tickerHtml + emptyStateHtml;
    if (window.lucide) lucide.createIcons({ nodes: [bar] });
  }

  function renderStats() {
    var active = 0, done = 0, total = 0, earn = 0;
    state.rides.forEach(function (b) {
      var fk = b.feed_kind || "assigned";
      if (fk !== "assigned" && fk !== "history" && fk !== "broadcast_allotted") return;
      total++;
      if (fk !== "assigned") return;
      var st = String(b.status || "pending").toLowerCase();
      if ((st === "pending" || st === "confirmed") && !isBackDatedBooking(b)) active++;
      else if (st === "completed") {
        done++;
        var f = Number(b.final_fare || b.estimated_fare || 0);
        if (!isNaN(f)) earn += f;
      }
    });
    var sig = [active, done, total, earn, state.rFilter, state.tab].join("|");
    if (state.lastSigs.stats === sig) return;
    state.lastSigs.stats = sig;

    var set = function (id, val) {
      var el = document.getElementById(id);
      if (el) el.textContent = String(val);
    };
    set("ds-active", active);
    set("ds-done", done);
    set("ds-total", total);
    set("ds-earn", "\u20B9" + earn.toLocaleString("en-IN"));

    document.querySelectorAll("[data-stat-filter]").forEach(function (btn) {
      var f = btn.getAttribute("data-stat-filter");
      btn.classList.toggle("is-selected", state.tab === "rides" && f === state.rFilter);
    });

    var badge = document.getElementById("drv-tab-badge");
    if (badge) {
      badge.textContent = active > 99 ? "99+" : String(active);
      badge.classList.toggle("show", active > 0);
    }
  }

  function renderRides(silentMode) {
    var list = document.getElementById("drv-rides-list");
    if (!list) return;
    renderBroadcastBar(silentMode);
    document.querySelectorAll("#drv-ride-chips [data-r-filter]").forEach(function (c) {
      c.classList.toggle("active", c.getAttribute("data-r-filter") === state.rFilter);
    });

    if (state.isLoadingFeed && !state.rides.length) {
      var skelSig = "SKEL|" + state.rFilter;
      if (state.lastSigs.rides === skelSig) return;
      state.lastSigs.rides = skelSig;
      list.innerHTML = [1, 2].map(function () {
        return (
          '<div class="drv-skel-card">' +
            '<div class="drv-skel-bar" style="width:48%;margin-bottom:10px;"></div>' +
            '<div class="drv-skel-bar" style="width:82%;height:10px;margin-bottom:12px;"></div>' +
            '<div class="drv-skel-bar" style="width:100%;height:52px;margin-bottom:10px;"></div>' +
            '<div class="drv-skel-bar" style="width:65%;height:10px;"></div>' +
          '</div>'
        );
      }).join("");
      return;
    }

    if (state.rFilter === "history") state.rFilter = "all";
    var filtered = state.rides.filter(function (b) {
      var fk = b.feed_kind || "assigned";
      var st = String(b.status || "pending").toLowerCase();
      var past = isBackDatedBooking(b);
      if (state.rFilter === "active") return fk === "assigned" && (st === "pending" || st === "confirmed") && !past;
      if (state.rFilter === "completed") return fk === "assigned" && st === "completed";
      return fk === "assigned" || fk === "history" || fk === "broadcast_allotted";
    });

    var ridesSig = [
      state.rFilter,
      filtered.map(function (b) {
        return [
          b.id, b.feed_kind || "assigned", b.driver_action || "", b.is_allotted ? 1 : 0,
          b.status || "", b.final_fare || "", b.estimated_fare || "",
          b.customer_name || "", b.customer_phone || "", b.pickup || "", b.destination || "",
          b.travel_datetime || "", b.passengers || "", b.ac_preference ? 1 : 0, b.trip_type || "",
          state.contacted[String(b.id)] ? 1 : 0,
          state.waChatOpened[String(b.id)] ? 1 : 0,
          state.receiptPhotoShared[String(b.id)] ? 1 : 0
        ].join("~");
      }).join(";")
    ].join("||");

    if (state.lastSigs.rides === ridesSig) return;

    var activeEl = document.activeElement;
    if (silentMode && activeEl && activeEl.closest && activeEl.closest("#drv-rides-list") && activeEl.matches && activeEl.matches("[data-offer-fare]")) {
      return;
    }
    state.lastSigs.rides = ridesSig;

    if (!filtered.length) {
      list.innerHTML = '<div class="drv-empty">' +
        '<div style="width:50px;height:50px;margin:0 auto 10px;border-radius:16px;background:#f1f5f9;color:#475569;display:flex;align-items:center;justify-content:center;"><i data-lucide="car-front" style="width:26px;height:26px;"></i></div>' +
        (state.rFilter === "active"
          ? '<strong style="color:#0f172a;display:block;font-size:15px;margin-bottom:4px;">No Active Rides Allotted Yet</strong>\u0905\u092D\u0940 \u0915\u094B\u0908 \u0938\u0915\u094D\u0930\u093F\u092F \u0930\u093E\u0907\u0921 \u0906\u0935\u0902\u091F\u093F\u0924 \u0928\u0939\u0940\u0902 \u0939\u0948\u0964 \u0928\u0908 \u092C\u0941\u0915\u093F\u0902\u0917 \u0915\u0947 \u0932\u093F\u090F Today\'s Booking \u0926\u0947\u0916\u0947\u0902 \u092F\u093E Refresh \u0915\u0930\u0947\u0902\u0964'
          : '<strong style="color:#0f172a;display:block;font-size:15px;margin-bottom:4px;">No Bookings Found</strong>\u0907\u0938 \u0936\u094D\u0930\u0947\u0923\u0940 \u092E\u0947\u0902 \u0915\u094B\u0908 \u092C\u0941\u0915\u093F\u0902\u0917 \u0928\u0939\u0940\u0902 \u0939\u0948\u0964') +
        '<div style="display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin-top:14px;">' +
          '<button type="button" class="drv-btn-sm" data-drv-tab="today" style="background:#1d4ed8;color:#ffffff;border-color:#1e40af;"><i data-lucide="calendar-clock" style="width:16px;height:16px;"></i><span>Today\'s Booking &rarr;</span></button>' +
          '<button type="button" class="drv-btn-sm" data-quick-refresh="1" style="background:#ffffff;color:#1d4ed8;border-color:#93c5fd;"><i data-lucide="refresh-cw" style="width:16px;height:16px;"></i><span>Refresh &bull; \u0930\u093F\u092B\u094D\u0930\u0947\u0936</span></button>' +
        '</div>' +
      '</div>';
      if (window.lucide) lucide.createIcons({ nodes: [list] });
      return;
    }
    list.innerHTML = filtered.map(function (b) {
      var fk = b.feed_kind || "assigned";
      var st = String(b.status || "pending").toLowerCase();
      var dt = b.created_at ? new Date(b.created_at).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "";
      var fare = b.final_fare || b.estimated_fare || "";
      var fareLabel = fare ? ((b.final_fare ? "Locked " : "Est. ") + "\u20B9" + Number(fare).toLocaleString("en-IN")) : "";

      if (fk === "history" || fk === "broadcast_allotted") {
        var isRej = b.driver_action === "rejected";
        var hCls = isRej ? "drv-b-err" : "drv-b-info";
        var hBadge = isRej ? "REJECTED BY YOU" : "ALLOTTED TO OTHER";
        var hNote = isRej
          ? (b.is_allotted
              ? "You rejected this booking \u2014 later allotted to another driver. / \u0906\u092A\u0928\u0947 \u092F\u0939 \u092C\u0941\u0915\u093F\u0902\u0917 \u0905\u0938\u094D\u0935\u0940\u0915\u093E\u0930 \u0915\u0940 \u0925\u0940 \u2014 \u092C\u093E\u0926 \u092E\u0947\u0902 \u0905\u0928\u094D\u092F \u0921\u094D\u0930\u093E\u0907\u0935\u0930 \u0915\u094B \u0906\u0935\u0902\u091F\u093F\u0924 \u0939\u0941\u0908\u0964"
              : "You rejected this booking \u2014 returned to Dispatch. / \u0906\u092A\u0928\u0947 \u092F\u0939 \u092C\u0941\u0915\u093F\u0902\u0917 \u0905\u0938\u094D\u0935\u0940\u0915\u093E\u0930 \u0915\u0930 \u0926\u0940 \u0925\u0940\u0964")
          : "This booking was allotted to another driver. / \u092F\u0939 \u092C\u0941\u0915\u093F\u0902\u0917 \u0915\u093F\u0938\u0940 \u0905\u0928\u094D\u092F \u0921\u094D\u0930\u093E\u0907\u0935\u0930 \u0915\u094B \u0906\u0935\u0902\u091F\u093F\u0924 \u0915\u0940 \u0917\u0908 \u0939\u0948\u0964";
        return (
          '<div class="drv-card" id="drv-ride-card-' + esc(b.id) + '">' +
            '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">' +
              '<div>' +
                '<strong style="font-size:15px;color:#0f172a;">' + esc(b.customer_name || "Customer") + '</strong>' +
                '<div style="font-size:12px;color:#64748b;font-weight:600;margin-top:2px;">Booking #' + esc(b.id) + (dt ? ' &bull; ' + esc(dt) : '') + ' &bull; ' + esc(b.passengers || 1) + ' Pax</div>' +
              '</div>' +
              '<div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px;">' +
                '<span class="drv-badge ' + hCls + '">' + esc(hBadge) + '</span>' +
                (fareLabel ? '<span class="drv-fare-pill" style="font-size:12px;padding:3px 8px;">' + esc(fareLabel) + '</span>' : '') +
              '</div>' +
            '</div>' +
            renderTimelineRoute(b.pickup, b.destination, formatWhenLabel(b)) +
            '<div style="display:flex;flex-wrap:wrap;gap:6px 12px;font-size:12px;color:#475569;margin-bottom:8px;">' +
              '<span><b>Trip:</b> ' + esc(getTripModeInfo(b).pill) + ' &bull; ' + (b.ac_preference ? "AC" : "Non-AC") + '</span>' +
            '</div>' +
            '<div style="padding:8px 11px;border-radius:10px;background:' + (isRej ? '#fef2f2;color:#991b1b;border:1px solid #fecaca;' : '#f8fafc;color:#334155;border:1px solid #e2e8f0;') + 'font-size:12px;font-weight:700;line-height:1.45;">' +
              esc(hNote) +
            '</div>' +
          '</div>'
        );
      }

      var isPastRecord = isBackDatedBooking(b);
      var isReadOnly = isPastRecord || st === "completed" || st === "cancelled";
      var needsReview = !isReadOnly && (st === "pending" || (st === "confirmed" && !(Number(b.final_fare) > 0)));
      var bCls = st === "completed" ? "drv-b-ok" : (isPastRecord ? "drv-b-info" : (needsReview ? "drv-b-warn" : (st === "confirmed" ? "drv-b-info" : "drv-b-err")));
      var badgeTxt = isPastRecord
        ? (st === "completed" ? "COMPLETED \u2713" : (st === "cancelled" ? "CANCELLED" : "CLOSED RECORD"))
        : (needsReview ? "ALLOTTED \u2022 REVIEW" : (st === "confirmed" ? "APPROVED \u2022 LOCKED \u2713" : st.toUpperCase()));
      var custPhone = isReadOnly ? "" : cleanPhone10(b.customer_phone);
      var mapsUrl = isReadOnly ? "" : buildDirectionsUrl(b);
      var bodyActions = renderAllottedActionBox(b, isReadOnly, false);

      return (
        '<div class="drv-card' + (needsReview ? ' drv-card-offer' : '') + '" id="drv-ride-card-' + esc(b.id) + '">' +
          '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">' +
            '<div style="min-width:0;">' +
              '<strong style="font-size:15.5px;color:#0f172a;">' + esc(b.customer_name || "Customer") + '</strong>' +
              '<div style="font-size:12px;color:#64748b;font-weight:600;margin-top:2px;">#' + esc(b.id) + (dt ? ' &bull; ' + esc(dt) : '') + (custPhone ? ' &bull; +91 ' + esc(custPhone) : '') + '</div>' +
            '</div>' +
            '<div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px;flex-shrink:0;">' +
              '<span class="drv-badge ' + bCls + '">' + esc(badgeTxt) + '</span>' +
              (fareLabel ? '<span class="drv-fare-pill" style="font-size:12px;padding:3px 9px;">' + esc(fareLabel) + '</span>' : '') +
            '</div>' +
          '</div>' +
          renderTimelineRoute(b.pickup, b.destination, b.travel_datetime || "") +
          '<div style="display:flex;flex-wrap:wrap;gap:6px 12px;font-size:12px;color:#475569;align-items:center;">' +
            '<span><b>Trip:</b> ' + esc(getTripModeInfo(b).pill) + ' &bull; ' + (b.ac_preference ? "AC" : "Non-AC") + '</span>' +
            (b.passengers ? '<span><b>Pax:</b> ' + esc(b.passengers) + '</span>' : '') +
            (needsReview && mapsUrl ? '<a href="' + esc(mapsUrl) + '" target="_blank" rel="noopener noreferrer" style="margin-left:auto;font-size:11.5px;font-weight:800;color:#0f172a;text-decoration:none;display:inline-flex;align-items:center;gap:3px;"><i data-lucide="map-pin" style="width:13px;height:13px;color:#d97706;"></i><span>Maps</span></a>' : '') +
          '</div>' +
          bodyActions +
        '</div>'
      );
    }).join("");
    if (window.lucide) lucide.createIcons({ nodes: [list] });
  }

  async function compressAndSaveAvatar(fileInp) {
    var f = fileInp && fileInp.files && fileInp.files[0];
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
          var res = await client.rpc("driver_update_profile", {
            p_phone: state.phone,
            p_new_phone: null,
            p_avatar: dataUrl,
            p_sig: state.sig,
            p_new_name: null
          });
          if (res && !res.error && res.data === "ok") {
            return toast("Profile photo compressed & synced \u2713");
          }
        }
        toast("Saved locally \u2014 server sync pending", true);
      } catch (err) { URL.revokeObjectURL(objU); }
    };
    im.src = objU;
  }

  function renderProfile() {
    var el = document.getElementById("drv-profile-card");
    if (!el || !state.driver) return;
    var v = state.driver;
    var m = state.meta || parseDriverMeta(v);
    var isVer = v.badge === true || /verified|true/i.test(String(v.badge || ""));
    var rawNote = String(m.note || "").trim();
    var isKycAction = rawNote.indexOf("ACTION_NEEDED:") === 0;
    var cleanNote = rawNote.replace(/^ACTION_NEEDED:\s*/i, "").trim();
    var reqWaMsg = encodeURIComponent(
      "Hello Bandikui Taxi Team, I am " + (v.driver || "Driver") + " (+91 " + state.phone + ", Partner #DRV-" + (v.id || "-") + ", " + (v.model || "Taxi") + ").\n" +
      "I want to get the Verified Blue Badge (✓) on my BT Driver Profile to boost my booking priority. Please share the details."
    );
    var docWaMsg = encodeURIComponent(
      "Hello Bandikui Taxi Admin Team, I am " + (v.driver || "Driver") + " (+91 " + state.phone + ", Partner #DRV-" + (v.id || "-") + ").\n" +
      "I am sending my KYC documents as requested."
    );

    el.innerHTML =
      '<div class="drv-card" style="padding:13px;">' +
        '<div style="padding:12px;border-radius:14px;background:' + (isKycAction ? '#fef2f2;border:1.5px solid #fca5a5;' : '#f0fdf4;border:1.5px solid #86efac;') + '">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">' +
            '<span style="font-size:14px;font-weight:800;color:#0f172a;">KYC Status</span>' +
            (isKycAction
              ? '<span class="drv-badge drv-b-err">Unverified &bull; Action Needed</span>'
              : '<span class="drv-badge drv-b-ok">KYC Verified &#10003;</span>') +
          '</div>' +
          (isKycAction
            ? '<div style="margin-top:8px;font-size:13px;font-weight:700;color:#991b1b;line-height:1.45;">' +
                esc(cleanNote || "Documents needed \u2014 please submit your KYC documents to Admin Team.") +
              '</div>' +
              '<a href="https://wa.me/' + OWNER_WA + '?text=' + docWaMsg + '" target="_blank" rel="noopener" class="drv-btn drv-btn-wa-solid" style="width:100%;min-height:46px;margin-top:9px;font-size:13.5px;border-radius:11px;white-space:nowrap;">' +
                ICON_WA_SVG +
                '<span>Submit Docs on WhatsApp &bull; \u0926\u0938\u094D\u0924\u093E\u0935\u0947\u091C\u093C \u092D\u0947\u091C\u0947\u0902</span>' +
              '</a>'
            : '<div style="margin-top:5px;font-size:12.5px;font-weight:700;color:#166534;line-height:1.4;">&#10003; \u0906\u092A\u0915\u093E KYC \u0938\u0924\u094D\u092F\u093E\u092A\u093F\u0924 \u0939\u0948\u0964 \u0915\u094B\u0908 \u0926\u0938\u094D\u0924\u093E\u0935\u0947\u091C\u093C \u092C\u093E\u0915\u0940 \u0928\u0939\u0940\u0902 \u0939\u0948\u0964</div>') +
        '</div>' +
        (isVer
          ? '<div style="margin-top:10px;padding:11px 12px;border-radius:12px;background:#eff6ff;border:1px solid #bfdbfe;color:#1e40af;font-size:13px;font-weight:700;display:flex;align-items:center;gap:8px;">' +
              VERIFIED_TICK_SVG +
              '<span>Verified Blue Badge Active &#10003;</span>' +
            '</div>'
          : '<div style="margin-top:10px;padding:12px;border-radius:14px;background:#f8fafc;border:1px solid #cbd5e1;border-left:4px solid #2563eb;">' +
              '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;">' +
                '<strong style="font-size:13.5px;color:#0f172a;">Verified Blue Badge (&#10003;)</strong>' +
                '<span class="drv-badge drv-b-info">Unverified</span>' +
              '</div>' +
              '<div style="font-size:12.5px;color:#475569;font-weight:600;margin-bottom:9px;">Boost booking priority &bull; \u092C\u094D\u0932\u0942 \u092C\u0948\u091C \u0932\u0917\u0935\u093E\u0928\u0947 \u0915\u0947 \u0932\u093F\u090F \u0938\u0902\u092A\u0930\u094D\u0915 \u0915\u0930\u0947\u0902</div>' +
              '<a href="https://wa.me/' + OWNER_WA + '?text=' + reqWaMsg + '" target="_blank" rel="noopener" class="drv-btn drv-btn-wa-solid" style="width:100%;min-height:46px;font-size:13.5px;border-radius:11px;white-space:nowrap;">' +
                ICON_WA_SVG +
                '<span>Get Verified Badge &bull; \u092C\u0948\u091C \u0932\u0917\u0935\u093E\u090F\u0901</span>' +
              '</a>' +
            '</div>') +
        (!isKycAction && cleanNote ? '<div style="margin-top:10px;padding:10px 12px;border-radius:12px;background:#f8fafc;border:1px solid #cbd5e1;font-size:12.5px;color:#334155;"><b>Dispatch Note:</b> ' + esc(cleanNote) + '</div>' : '') +
      '</div>';

    if (window.lucide) lucide.createIcons({ nodes: [el] });
  }

  function renderTab(silentMode) {
    ["today", "rides", "profile"].forEach(function (t) {
      var pane = document.getElementById("dpane-" + t);
      if (pane) pane.style.display = state.tab === t ? "block" : "none";
      document.querySelectorAll('[data-drv-tab="' + t + '"]').forEach(function (btn) {
        btn.classList.toggle("active", state.tab === t);
      });
    });
    var dutyCard = document.getElementById("drv-duty-card");
    if (dutyCard) dutyCard.style.display = state.tab === "profile" ? "flex" : "none";
    renderStats();
    renderBroadcastBar(silentMode);
    if (state.tab === "rides") renderRides(silentMode);
    else if (state.tab === "profile" && (!silentMode || !document.getElementById("drv-profile-card").hasChildNodes())) renderProfile();
  }

  var syncInFlightPromise = null;

  async function authenticateAndSync(phone10, pinPlain, savedSig, silent) {
    var client = sb();
    if (!client || !phone10) return false;
    if (!pinPlain && syncInFlightPromise) return syncInFlightPromise;
    var work = runAuthenticateAndSync(client, phone10, pinPlain, savedSig, silent);
    if (!pinPlain) syncInFlightPromise = work;
    try {
      return await work;
    } finally {
      if (!pinPlain && syncInFlightPromise === work) syncInFlightPromise = null;
    }
  }

  async function runAuthenticateAndSync(client, phone10, pinPlain, savedSig, silent) {
    var refBtn = document.getElementById("drv-refresh-btn");
    if (refBtn) { refBtn.style.opacity = "0.6"; refBtn.classList.add("drv-spin"); }
    updateSyncPill(true);
    if (silent) document.body.classList.add("drv-no-anim");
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
        state.syncError = true;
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
      state.isLoadingFeed = false;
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

      if (!feedRes || feedRes.error || !Array.isArray(feedRes.data)) {
        state.syncError = true;
        renderTopDriverHeader();
        var waFallbackEl = document.getElementById("drv-owner-wa");
        if (waFallbackEl) {
          waFallbackEl.href = "https://wa.me/" + OWNER_WA + "?text=" + encodeURIComponent(
            "Hello Bandikui Taxi Dispatch Team, this is " + (match.driver || "Driver") + " (+91 " + phone10 + ")."
          );
        }
        document.getElementById("drv-gate").style.display = "none";
        document.getElementById("drv-app").style.display = "block";
        renderDutyCard();
        renderStats();
        renderTab(Boolean(silent));
        if (!silent) toast("Network slow \u2014 showing last saved rides.", true, "Sync Delayed", 2600);
        return false;
      }

      state.lastSyncedAt = Date.now();
      state.syncError = false;

      var prevActiveMap = {};
      (state.rides || []).forEach(function (r) {
        if ((r.feed_kind || "assigned") === "assigned" && !isBackDatedBooking(r)) {
          var rst = String(r.status || "pending").toLowerCase();
          if (rst === "pending" || rst === "confirmed") prevActiveMap[String(r.id)] = true;
        }
      });

      var rawFeed = feedRes.data;
      state.rides = rawFeed;
      state.broadcasts = rawFeed.filter(function (b) {
        return b.feed_kind === "broadcast_waiting" || b.feed_kind === "broadcast_allotted" || (b.feed_kind === "history" && b.is_allotted);
      });
      var newAssigned = state.rides.filter(function (r) { return r.feed_kind === "assigned"; });
      var waitingList = state.broadcasts.filter(function (b) { return b.feed_kind === "broadcast_waiting"; });

      var newActiveMap = {};
      var foundNewAssigned = false;
      var foundNewWaiting = false;
      newAssigned.forEach(function (r) {
        var idStr = String(r.id);
        var rst = String(r.status || "pending").toLowerCase();
        if (!isBackDatedBooking(r) && (rst === "pending" || rst === "confirmed")) {
          newActiveMap[idStr] = true;
        }
        if (state.hasSyncedOnce && !state.seenAssignedIds[idStr] && rst === "pending" && !isBackDatedBooking(r)) {
          foundNewAssigned = true;
        }
        state.seenAssignedIds[idStr] = true;
      });
      var removedActiveIds = [];
      if (state.hasSyncedOnce) {
        Object.keys(prevActiveMap).forEach(function (oldId) {
          if (!newActiveMap[oldId]) {
            removedActiveIds.push(oldId);
            delete state.seenAssignedIds[oldId];
            delete state.contacted[oldId];
            delete state.waChatOpened[oldId];
            delete state.receiptPhotoShared[oldId];
          }
        });
        if (removedActiveIds.length) {
          try { localStorage.setItem(STORAGE_CONTACTED, JSON.stringify(state.contacted)); } catch (e) {}
          persistReceiptStepState();
        }
      }
      waitingList.forEach(function (b) {
        var idStr = String(b.id);
        if (state.hasSyncedOnce && !state.seenWaitIds[idStr] && !isBackDatedBooking(b)) {
          foundNewWaiting = true;
        }
        state.seenWaitIds[idStr] = true;
      });
      state.hasSyncedOnce = true;

      renderTopDriverHeader();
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
      renderTab(Boolean(silent));

      if (foundNewAssigned) {
        var msgAss = "New ride allotted to you! \u0906\u092A\u0915\u094B \u0928\u0908 \u0930\u093E\u0907\u0921 \u0906\u0935\u0902\u091F\u093F\u0924 \u0939\u0941\u0908 \u0939\u0948\u0964";
        playAlertChime("assigned");
        notifyOsPopup("New Ride Allotted!", msgAss, "assigned");
        toast(msgAss, false, "New Allotment");
      } else if (removedActiveIds.length) {
        toast("Booking #" + removedActiveIds[0] + " updated or reassigned by Dispatch.", false, "Dispatch Update");
      } else if (foundNewWaiting) {
        var msgWait = "New booking available! \u0928\u0908 \u0932\u093E\u0907\u0935 \u092C\u0941\u0915\u093F\u0902\u0917 \u0909\u092A\u0932\u092C\u094D\u0927 \u0939\u0948\u0964";
        playAlertChime("waiting");
        notifyOsPopup("New Dispatch Booking", msgWait, "waiting");
        toast(msgWait, false, "Today's Booking");
      } else if (!silent) {
        toast("Live status up to date \u2713", false, "Sync Complete", 1500);
      }
      return true;
    } catch (err) {
      state.isLoadingFeed = false;
      state.syncError = true;
      if (!silent) showGateMsg("Network error: " + (err.message || "Try again"));
      return false;
    } finally {
      state.isLoadingFeed = false;
      updateSyncPill(false);
      if (refBtn) { refBtn.style.opacity = "1"; refBtn.classList.remove("drv-spin"); }
      if (silent) {
        setTimeout(function () { document.body.classList.remove("drv-no-anim"); }, 90);
      }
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
        state.isLoadingFeed = true;
        if (state.meta.duty === "on" || state.meta.duty === "off") state.duty = state.meta.duty;
        else { try { state.duty = localStorage.getItem(dutyStorageKey(savedAuth.phone)) === "off" ? "off" : "on"; } catch (e) {} }
        document.getElementById("drv-gate").style.display = "none";
        document.getElementById("drv-app").style.display = "block";
        renderTopDriverHeader();
        renderDutyCard();
        renderStats();
        renderTab(false);
      }
      authenticateAndSync(savedAuth.phone, "", savedAuth.sig, true);
    }

    var toastEl = document.getElementById("drv-toast");
    if (toastEl) {
      var tX0 = 0, tY0 = 0, tDx = 0, tDy = 0;
      toastEl.addEventListener("touchstart", function (ev) {
        if (!ev.touches || !ev.touches[0]) return;
        tX0 = ev.touches[0].clientX;
        tY0 = ev.touches[0].clientY;
        tDx = 0; tDy = 0;
        toastEl.style.transition = "none";
      }, { passive: true });
      toastEl.addEventListener("touchmove", function (ev) {
        if (!ev.touches || !ev.touches[0]) return;
        tDx = ev.touches[0].clientX - tX0;
        tDy = ev.touches[0].clientY - tY0;
        var moveY = tDy < 0 ? tDy : 0;
        toastEl.style.transform = "translate(" + tDx + "px, " + moveY + "px)";
        toastEl.style.opacity = String(Math.max(0.25, 1 - Math.abs(tDx) / 220 - Math.abs(moveY) / 100));
      }, { passive: true });
      toastEl.addEventListener("touchend", function () {
        toastEl.style.transition = "transform 0.18s ease, opacity 0.18s ease";
        if (Math.abs(tDx) > 55 || tDy < -35) {
          dismissToast();
        } else {
          toastEl.style.transform = "";
          toastEl.style.opacity = "1";
        }
      });
    }

    var notifyBtn = document.getElementById("drv-notify-btn");
    if (notifyBtn) {
      notifyBtn.addEventListener("click", async function () {
        if (!("Notification" in window)) return;
        try {
          var perm = await Notification.requestPermission();
          renderNotifyButton();
          if (perm === "granted") toast("Device notifications enabled \u2713", false, "Alerts Enabled");
          else toast("Notification permission declined", true);
        } catch (e) {}
      });
    }

    var avInp = document.getElementById("drv-avatar-file");
    if (avInp) {
      avInp.addEventListener("change", function () { compressAndSaveAvatar(avInp); });
    }
    var shareNativeBtn = document.getElementById("drv-share-native");
    if (shareNativeBtn) shareNativeBtn.addEventListener("click", sharePartnerIdCard);

    var soundBtn = document.getElementById("drv-sound-btn");
    if (soundBtn) {
      soundBtn.addEventListener("click", function () {
        state.soundOn = !state.soundOn;
        try { localStorage.setItem(STORAGE_SOUND, state.soundOn ? "1" : "0"); } catch (e) {}
        state.lastSigs.top = "";
        renderSoundButton();
        if (state.soundOn) playAlertChime("waiting");
        toast(state.soundOn ? "Sound & vibration alerts ON" : "Sound alerts muted");
      });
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

    async function toggleDriverDuty() {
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
            toast(nextDuty === "on" ? "On Duty \u2014 Live alerts active \u2713" : "Off Duty \u2014 Waiting alerts paused \u2713");
            await authenticateAndSync(state.phone, "", state.sig, true);
            return;
          }
        } catch (err) {}
      }
      toast(nextDuty === "on" ? "Duty ON \u2713" : "Duty OFF \u2713");
    }
    var dutyBtn = document.getElementById("drv-duty-toggle");
    if (dutyBtn) dutyBtn.addEventListener("click", toggleDriverDuty);

    document.addEventListener("click", async function (e) {
      var contactLink = e.target && e.target.closest ? e.target.closest("[data-ride-contact]") : null;
      if (contactLink) {
        var cid = contactLink.getAttribute("data-ride-contact");
        markContacted(cid);
        setTimeout(function () {
          renderBroadcastBar(false);
          renderRides(false);
        }, 250);
        return;
      }

      var t = e.target && e.target.closest ? e.target.closest("[data-quick-duty-on],[data-quick-refresh],[data-share-receipt],[data-share-receipt-file],[data-open-ride],[data-drv-tab],[data-stat-filter],[data-r-filter],[data-req-booking],[data-ride-accept],[data-ride-reject],[data-ride-done]") : null;
      if (!t) return;

      var shareRecId = t.getAttribute("data-share-receipt");
      if (shareRecId) {
        var rShare = (state.rides || []).find(function (x) { return String(x.id) === String(shareRecId); });
        if (rShare) openReceiptDirectInCustomerWa(rShare, t.tagName === "A");
        return;
      }

      var shareRecFileId = t.getAttribute("data-share-receipt-file");
      if (shareRecFileId) {
        var rShareFile = (state.rides || []).find(function (x) { return String(x.id) === String(shareRecFileId); });
        if (rShareFile) await shareBookingReceiptToCustomer(rShareFile, t);
        return;
      }

      var openRideId = t.getAttribute("data-open-ride");
      if (openRideId) {
        var rTarget = (state.rides || []).find(function (x) { return String(x.id) === String(openRideId); });
        var rSt = rTarget ? String(rTarget.status || "pending").toLowerCase() : "pending";
        state.tab = "rides";
        if (rSt === "completed") state.rFilter = "completed";
        else if (rTarget && !isBackDatedBooking(rTarget) && (rSt === "pending" || rSt === "confirmed")) state.rFilter = "active";
        else state.rFilter = "all";
        renderStats();
        renderTab(false);
        setTimeout(function () {
          var cardEl = document.getElementById("drv-ride-card-" + openRideId);
          if (cardEl && cardEl.scrollIntoView) {
            cardEl.scrollIntoView({ behavior: "smooth", block: "center" });
          } else {
            window.scrollTo({ top: 0, behavior: "smooth" });
          }
        }, 60);
        return;
      }

      if (t.getAttribute("data-quick-refresh")) {
        if (state.phone && state.sig) authenticateAndSync(state.phone, "", state.sig, false);
        return;
      }

      if (t.getAttribute("data-quick-duty-on")) {
        var dutyToggleEl = document.getElementById("drv-duty-toggle");
        if (dutyToggleEl) dutyToggleEl.click();
        return;
      }

      var statF = t.getAttribute("data-stat-filter");
      if (statF) {
        state.tab = "rides";
        state.rFilter = statF;
        renderStats();
        renderTab(false);
        var chipsEl = document.getElementById("drv-ride-chips");
        if (chipsEl && chipsEl.scrollIntoView) chipsEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
        return;
      }

      var tab = t.getAttribute("data-drv-tab");
      if (tab) {
        state.tab = tab;
        renderStats();
        renderTab(false);
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }

      var rf = t.getAttribute("data-r-filter");
      if (rf) {
        state.tab = "rides";
        state.rFilter = rf;
        renderTab(false);
        window.scrollTo({ top: 0, behavior: "smooth" });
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
          if (statusTxt === "expired") {
            toast("This back-dated booking has expired.", true);
            await authenticateAndSync(state.phone, "", state.sig, true);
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
        var rAcc = state.rides.find(function (x) { return String(x.id) === String(accId); });
        if (rAcc && isBackDatedBooking(rAcc)) {
          return toast("Back-dated booking is read-only.", true);
        }
        if (!state.contacted[String(accId)]) {
          return toast("Please Call / WhatsApp the customer first to finalize the fare.", true);
        }
        var cardScope = t.closest ? t.closest(".drv-bcast-chip, .drv-card") : null;
        var fInp = (cardScope && cardScope.querySelector('[data-offer-fare="' + accId + '"]')) || document.querySelector('[data-offer-fare="' + accId + '"]');
        var fVal = Number(fInp ? fInp.value : 0);
        if (!fVal || fVal < 50) {
          return toast("Please enter the agreed final fare (minimum \u20B950).", true);
        }
        if (client && typeof client.rpc === "function") {
          try {
            var aRes = await client.rpc("driver_update_ride", {
              p_booking_id: Number(accId),
              p_phone: state.phone,
              p_status: "confirmed",
              p_final_fare: fVal,
              p_sig: state.sig
            });
            if (!aRes || aRes.error || aRes.data !== true) {
              toast("Back-dated or closed booking cannot be edited.", true);
              await authenticateAndSync(state.phone, "", state.sig, true);
              return;
            }
          } catch (err) {
            return toast("Network error updating ride.", true);
          }
        }
        if (rAcc) { rAcc.status = "confirmed"; rAcc.final_fare = fVal; }
        renderStats();
        renderBroadcastBar(false);
        renderRides(false);
        return toast("Fare \u20B9" + fVal + " locked! Customer ko Booking Details aur Official Receipt bhejein \u2713", false, "Fare Locked", 5200);
      }

      var rejId = t.getAttribute("data-ride-reject");
      if (rejId) {
        var rRej = state.rides.find(function (x) { return String(x.id) === String(rejId); });
        if (rRej && isBackDatedBooking(rRej)) {
          return toast("Back-dated booking is read-only.", true);
        }
        if (!state.contacted[String(rejId)]) {
          return toast("Please Call / WhatsApp the customer before rejecting this ride.", true);
        }
        if (!await drvConfirm("Reject Ride #" + rejId + " and return it to Dispatch? It will remain in your history.", { title: "Reject Ride", okText: "Reject", danger: true })) return;
        if (client && typeof client.rpc === "function") {
          try {
            var rejRes = await client.rpc("driver_update_ride", {
              p_booking_id: Number(rejId),
              p_phone: state.phone,
              p_status: "rejected",
              p_final_fare: null,
              p_sig: state.sig
            });
            if (!rejRes || rejRes.error || rejRes.data !== true) {
              toast("Back-dated or closed booking cannot be rejected.", true);
              await authenticateAndSync(state.phone, "", state.sig, true);
              return;
            }
          } catch (err) {
            return toast("Network error updating ride.", true);
          }
        }
        if (rRej) {
          rRej.feed_kind = "history";
          rRej.driver_action = "rejected";
          rRej.is_allotted = false;
          rRej.status = "pending";
          rRej.customer_phone = "";
          rRej.customer_name = "";
        }
        renderStats();
        renderBroadcastBar(false);
        renderRides(false);
        return toast("Ride #" + rejId + " rejected \u2014 saved in History & returned to Dispatch");
      }

      var doneId = t.getAttribute("data-ride-done");
      if (doneId) {
        var rObj = state.rides.find(function (x) { return String(x.id) === String(doneId); });
        if (rObj && isBackDatedBooking(rObj)) {
          return toast("Back-dated booking is read-only.", true);
        }
        if (!await drvConfirm("Mark Ride #" + doneId + " as Completed?", { title: "Complete Ride", okText: "Mark Done", danger: false })) return;
        if (client && typeof client.rpc === "function") {
          try {
            var res = await client.rpc("driver_update_ride", {
              p_booking_id: Number(doneId),
              p_phone: state.phone,
              p_status: "completed",
              p_final_fare: rObj && rObj.final_fare ? Number(rObj.final_fare) : null,
              p_sig: state.sig
            });
            if (!res || res.error || res.data !== true) {
              toast("Back-dated or closed booking cannot be updated.", true);
              await authenticateAndSync(state.phone, "", state.sig, true);
              return;
            }
            if (state.driver) state.driver.trips = (Number(state.driver.trips) || 0) + 1;
          } catch (err) {
            return toast("Network error updating ride.", true);
          }
        }
        if (rObj) rObj.status = "completed";
        renderStats();
        renderBroadcastBar(false);
        renderRides(false);
        toast("Ride #" + doneId + " Completed (+1 trip) \u2713");
      }
    });

    var refBtn = document.getElementById("drv-refresh-btn");
    if (refBtn) refBtn.addEventListener("click", function () {
      if (window.__btSwReg && window.__btSwReg.update) window.__btSwReg.update().catch(function () {});
      if (state.phone && state.sig) authenticateAndSync(state.phone, "", state.sig, false);
    });

    // Pull-to-refresh floating text indicator (prevents whole-screen overscroll pull anywhere)
    var ptrEl = document.getElementById("drv-ptr");
    var ptrTxt = document.getElementById("drv-ptr-txt");
    if (ptrEl) {
      var pStartX = 0, pStartY = 0, pPull = 0, pActive = false, pLoading = false;
      function resetPtr() {
        pActive = false;
        pPull = 0;
        if (!pLoading) {
          ptrEl.style.opacity = "0";
          ptrEl.classList.remove("is-ready", "is-loading");
        }
      }
      document.addEventListener("touchstart", function (ev) {
        if (window.scrollY > 2) { pActive = false; return; }
        if (ev.target && ev.target.closest && ev.target.closest("#drv-toast,input,textarea,select")) { pActive = false; return; }
        if (ev.touches && ev.touches.length === 1) {
          pStartX = ev.touches[0].clientX;
          pStartY = ev.touches[0].clientY;
          pActive = true;
          pPull = 0;
        }
      }, { passive: true });
      document.addEventListener("touchmove", function (ev) {
        if (!pActive || !ev.touches || !ev.touches[0]) return;
        if (window.scrollY > 2) { resetPtr(); return; }
        var dy = ev.touches[0].clientY - pStartY;
        var dx = ev.touches[0].clientX - pStartX;
        if (dy > 6 && Math.abs(dy) > Math.abs(dx) && ev.cancelable) {
          ev.preventDefault();
        }
        if (pLoading || !state.driver) return;
        if (dy <= 14 || Math.abs(dx) > Math.abs(dy)) {
          ptrEl.style.opacity = "0";
          ptrEl.classList.remove("is-ready");
          pPull = 0;
          return;
        }
        pPull = Math.min(88, dy * 0.55);
        var ready = pPull >= 46;
        ptrEl.style.opacity = String(Math.min(1, pPull / 34));
        ptrEl.classList.toggle("is-ready", ready);
        if (ptrTxt) {
          ptrTxt.textContent = ready
            ? "\u21BB Release to refresh \u2022 \u091B\u094B\u0921\u093C\u0947\u0902 \u0914\u0930 \u0930\u093F\u092B\u094D\u0930\u0947\u0936 \u0915\u0930\u0947\u0902"
            : "\u2193 Pull down to refresh \u2022 \u0928\u0940\u091A\u0947 \u0916\u0940\u0902\u091A\u0947\u0902";
        }
      }, { passive: false });
      document.addEventListener("touchend", async function () {
        if (!pActive) return;
        if (pPull >= 46 && state.driver && state.phone && state.sig && !pLoading) {
          pLoading = true;
          pActive = false;
          ptrEl.style.opacity = "1";
          ptrEl.classList.remove("is-ready");
          ptrEl.classList.add("is-loading");
          if (ptrTxt) ptrTxt.textContent = "\u21BB Refreshing bookings... \u2022 \u0930\u093F\u092B\u094D\u0930\u0947\u0936 \u0939\u094B \u0930\u0939\u093E \u0939\u0948...";
          if (window.__btSwReg && window.__btSwReg.update) window.__btSwReg.update().catch(function () {});
          try { await authenticateAndSync(state.phone, "", state.sig, false); } catch (e) {}
          pLoading = false;
          resetPtr();
        } else {
          resetPtr();
        }
      }, { passive: true });
      document.addEventListener("touchcancel", resetPtr, { passive: true });
    }

    var logoutBtn = document.getElementById("drv-logout-btn");
    if (logoutBtn) {
      logoutBtn.addEventListener("click", function () {
        try {
          localStorage.removeItem(STORAGE_AUTH);
          localStorage.removeItem(STORAGE_CONTACTED);
          localStorage.removeItem(STORAGE_RECEIPT_SENT);
        } catch (e) {}
        state.driver = null;
        state.phone = "";
        state.sig = "";
        state.rides = [];
        state.broadcasts = [];
        state.contacted = {};
        state.waChatOpened = {};
        state.receiptPhotoShared = {};
        state.lastSyncedAt = null;
        state.syncError = false;
        state.tab = "today";
        state.hasSyncedOnce = false;
        state.seenWaitIds = {};
        state.seenAssignedIds = {};
        state.lastSigs = { top: "", stats: "", bcast: "", rides: "" };
        renderBroadcastBar();
        document.getElementById("drv-app").style.display = "none";
        document.getElementById("drv-gate").style.display = "flex";
        if (pinInp) pinInp.value = "";
        var gm = document.getElementById("drv-gate-msg");
        if (gm) gm.style.display = "none";
      });
    }

    var deferredPrompt = null;
    var isStandalonePwa = (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || window.navigator.standalone === true;
    var supInstallBtn = document.getElementById("drv-support-install");
    if (supInstallBtn && isStandalonePwa) supInstallBtn.style.display = "none";

    var installFirstCard = document.getElementById("drv-install-first-card");
    var loginFormCard = document.getElementById("drv-login-form");
    var ifStatus = document.getElementById("drv-if-status");
    var showWebLoginBtn = document.getElementById("drv-show-web-login");
    var wantsInstallFirst = false;
    try {
      wantsInstallFirst = new URLSearchParams(window.location.search).get("install") === "1";
    } catch (e) {}

    if (wantsInstallFirst && !isStandalonePwa && installFirstCard && loginFormCard) {
      installFirstCard.style.display = "block";
      loginFormCard.style.display = "none";
    }
    if (showWebLoginBtn && installFirstCard && loginFormCard) {
      showWebLoginBtn.addEventListener("click", function () {
        installFirstCard.style.display = "none";
        loginFormCard.style.display = "block";
      });
    }

    var installBtns = ["drv-install-btn", "drv-gate-install", "drv-support-install", "drv-if-install-btn"]
      .map(function (id) { return document.getElementById(id); })
      .filter(Boolean);

    window.addEventListener("beforeinstallprompt", function (ev) {
      ev.preventDefault();
      deferredPrompt = ev;
      installBtns.forEach(function (b) { b.style.display = "inline-flex"; });
      if (ifStatus && wantsInstallFirst && !isStandalonePwa) {
        ifStatus.style.display = "block";
        ifStatus.textContent = "Ready! Neeche 'Install BT Driver App' dabate hi direct install popup khulega.";
      }
    });

    window.addEventListener("appinstalled", function () {
      deferredPrompt = null;
      installBtns.forEach(function (x) {
        if (x.id === "drv-if-install-btn") x.style.display = "none";
        else if (x.id !== "drv-support-install") x.style.display = "none";
      });
      if (ifStatus) {
        ifStatus.style.display = "block";
        ifStatus.style.background = "#dcfce7";
        ifStatus.style.color = "#15803d";
        ifStatus.textContent = "BT Driver install ho gaya! Ab phone ki Home Screen se 'BT Driver' app khol kar login karein ✓";
      }
      toast("BT Driver App installed! Home Screen se app kholein ✓");
    });

    installBtns.forEach(function (b) {
      b.addEventListener("click", async function () {
        if (!deferredPrompt) {
          var isIos = /iphone|ipad|ipod/i.test(navigator.userAgent || "");
          var msg = isIos
            ? "Safari me Share icon -> 'Add to Home Screen' tap karein."
            : "Chrome menu (⋮) -> 'Install app' / 'Add to Home screen' tap karein. (App pehle se install ho sakta hai — Home Screen check karein.)";
          if (ifStatus && b.id === "drv-if-install-btn") {
            ifStatus.style.display = "block";
            ifStatus.style.background = "#fffbeb";
            ifStatus.style.color = "#92400e";
            ifStatus.style.borderColor = "#fcd34d";
            ifStatus.textContent = msg;
          } else {
            toast(msg);
          }
          return;
        }
        deferredPrompt.prompt();
        var choice = null;
        try { choice = await deferredPrompt.userChoice; } catch (err) {}
        deferredPrompt = null;
        if (choice && choice.outcome === "accepted") {
          if (ifStatus) {
            ifStatus.style.display = "block";
            ifStatus.style.background = "#dcfce7";
            ifStatus.style.color = "#15803d";
            ifStatus.textContent = "Installing BT Driver... 2 second me Home Screen se 'BT Driver' app khol kar login karein ✓";
          }
          installBtns.forEach(function (x) { if (x.id !== "drv-support-install") x.style.display = "none"; });
        }
      });
    });

    window.addEventListener("offline", function () {
      state.syncError = true;
      updateSyncPill(false);
    });
    window.addEventListener("online", function () {
      state.syncError = false;
      updateSyncPill(false);
      if (state.driver && state.phone && state.sig) {
        authenticateAndSync(state.phone, "", state.sig, true);
      }
    });

    setInterval(function () {
      if (state.driver && state.phone && state.sig && document.visibilityState === "visible") {
        authenticateAndSync(state.phone, "", state.sig, true);
      }
    }, 20000);

    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible") {
        if (window.__btSwReg && window.__btSwReg.update) window.__btSwReg.update().catch(function () {});
        if (state.driver && state.phone && state.sig) {
          if (!state.lastSyncedAt || Date.now() - state.lastSyncedAt > 4000) {
            authenticateAndSync(state.phone, "", state.sig, true);
          }
        }
      }
    });

    if ("serviceWorker" in navigator) {
      var hadSwController = Boolean(navigator.serviceWorker.controller);
      var swReloaded = false;
      navigator.serviceWorker.addEventListener("controllerchange", function () {
        if (!hadSwController || swReloaded) return;
        try {
          var lastR = Number(sessionStorage.getItem("bt_sw_reloaded_at") || 0);
          if (Date.now() - lastR < 8000) return;
          sessionStorage.setItem("bt_sw_reloaded_at", String(Date.now()));
        } catch (e) {}
        swReloaded = true;
        window.location.reload();
      });
      navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" }).then(function (reg) {
        window.__btSwReg = reg;
        if (reg && reg.update) reg.update().catch(function () {});
      }).catch(function () {});
    }
  });
})();
