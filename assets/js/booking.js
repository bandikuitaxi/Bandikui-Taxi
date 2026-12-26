(function () {
  var DATA = window.BC_DATA;
  var sb = window.BC_SB;
  var esc = (window.BC_UTIL && window.BC_UTIL.escapeHtml) || function (s) { return String(s || ""); };
  if (!DATA) return;

  var STORAGE_KEY = "bandikuicabs_bookings_v5";
  var DRAFT_KEY = "bandikuicabs_draft_v5";
  var AVATAR_COLORS = ["#2563eb", "#16a34a", "#f59e0b", "#7c3aed", "#e11d48", "#0891b2"];

  var state = {
    curStep: 1,
    rideMode: "instant",
    tripType: "oneway",
    taxiFilter: "other",
    availFilter: "now",
    preferredDriverId: 0,
    ac: false,
    destKm: 0,
    pkgKm: 0,
    places: DATA.destinations.slice(),
    vehicles: [],
    pendingPayload: null
  };

  var elTabNew = document.getElementById("tab-btn-new");
  var elTabTrack = document.getElementById("tab-btn-track");
  var elPanelNew = document.getElementById("panel-new");
  var elPanelTrack = document.getElementById("panel-track");
  var elProgressBar = document.getElementById("bk-progress-bar");

  var elName = document.getElementById("bk-name");
  var elPhone = document.getElementById("bk-phone");
  var elPickup = document.getElementById("bk-pickup");
  var elPickupSugg = document.getElementById("bk-pickup-suggestions");
  var elTrainWrap = document.getElementById("bk-train-wrap");
  var elTrain = document.getElementById("bk-train");
  var elDest = document.getElementById("bk-dest");
  var elDestSugg = document.getElementById("bk-dest-suggestions");
  var elPaxMale = document.getElementById("bk-pax-male");
  var elPaxFemale = document.getElementById("bk-pax-female");
  var elPaxChild = document.getElementById("bk-pax-child");
  var elPaxSummary = document.getElementById("bk-pax-summary");
  var elTripSel = document.getElementById("bk-trip-sel");
  var elDateRow = document.getElementById("bk-schedule-fields");
  var elDate = document.getElementById("bk-date");
  var elHour = document.getElementById("bk-hour");
  var elMin = document.getElementById("bk-min");
  var elAmpm = document.getElementById("bk-ampm");
  var elReturnWrap = document.getElementById("bk-return-wrap");
  var elReturnDate = document.getElementById("bk-return-date");
  var elNotes = document.getElementById("bk-notes");

  var elSumRoute = document.getElementById("bk-sum-route");
  var elEstFare = document.getElementById("bk-est-fare");
  var elEstNote = document.getElementById("bk-est-note");
  var elPaxHint = document.getElementById("bk-pax-hint");
  var elVTypeGrid = document.getElementById("bk-vtype-grid");
  var elDriverGrid = document.getElementById("bk-driver-grid");
  var elSortSel = document.getElementById("bk-sort-sel");
  var elStep3Summary = document.getElementById("bk-step3-summary");

  var elOverlay = document.getElementById("bk-overlay");
  var elModalDef = document.getElementById("bk-modal-default");
  var elModalOk = document.getElementById("bk-modal-success");
  var elConfirmBtn = document.getElementById("bk-m-confirm-btn");

  var elTrackPhone = document.getElementById("bk-track-phone");
  var elTrackBtn = document.getElementById("bk-track-btn");
  var elTrackResults = document.getElementById("bk-track-results");

  function norm(s) {
    return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  }

  function refreshIcons() {
    if (typeof lucide !== "undefined") lucide.createIcons();
  }

  var _bkToastTimer = null;
  function showToast(msg) {
    var el = document.getElementById("bc-toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "bc-toast";
      el.setAttribute("role", "status");
      document.body.appendChild(el);
    }
    el.textContent = String(msg || "");
    el.className = "is-error";
    void el.offsetWidth;
    el.classList.add("is-show");
    clearTimeout(_bkToastTimer);
    _bkToastTimer = setTimeout(function () {
      el.classList.remove("is-show");
    }, 3000);
  }

  function switchTab(tab) {
    var isTrack = tab === "track";
    elTabNew.classList.toggle("active", !isTrack);
    elTabTrack.classList.toggle("active", isTrack);
    elPanelNew.style.display = isTrack ? "none" : "block";
    elPanelTrack.style.display = isTrack ? "block" : "none";
    if (isTrack) renderTrackedBookings();
  }

  elTabNew.addEventListener("click", function () { switchTab("new"); });
  elTabTrack.addEventListener("click", function () { switchTab("track"); });

  function goToStep(stepNum) {
    state.curStep = stepNum;
    [1, 2, 3].forEach(function (i) {
      var node = document.getElementById("bk-pstep-" + i);
      var pane = document.getElementById("bk-step" + i);
      if (node) {
        node.classList.remove("active", "done", "clickable");
        var dot = node.querySelector(".bc-step-dot");
        if (i < stepNum) {
          node.classList.add("done", "clickable");
          if (dot) dot.innerHTML = "&#10003;";
        } else if (i === stepNum) {
          node.classList.add("active");
          if (dot) dot.textContent = String(i);
        } else {
          if (dot) dot.textContent = String(i);
        }
      }
      if (pane) {
        pane.style.display = i === stepNum ? "block" : "none";
      }
    });
    if (stepNum === 2) renderVehicleGrid();
    if (stepNum === 3) renderDriverList();
    if (elProgressBar) {
      elProgressBar.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
    refreshIcons();
  }

  [1, 2, 3].forEach(function (i) {
    var node = document.getElementById("bk-pstep-" + i);
    if (node) {
      node.addEventListener("click", function () {
        if (i < state.curStep) goToStep(i);
      });
    }
  });

  // Dates setup
  var today = new Date().toISOString().split("T")[0];
  if (elDate) { elDate.min = today; elDate.value = today; }
  if (elReturnDate) { elReturnDate.min = today; elReturnDate.value = today; }

  // Match place across DATA.destinations, DATA.packages & Supabase places
  function findPlaceMatch(query) {
    var qNorm = norm(query);
    if (!qNorm) return null;

    var exact = state.places.find(function (p) {
      return norm(p.id) === qNorm || norm(p.name) === qNorm;
    });
    if (exact) return exact;

    var pkgMatch = (DATA.packages || []).find(function (p) {
      return norm(p.name) === qNorm || norm(p.name).indexOf(qNorm) !== -1;
    });
    if (pkgMatch) return { name: pkgMatch.name, km: pkgMatch.km, isPkg: true };

    var partial = state.places.find(function (p) {
      var pn = norm(p.name);
      return pn.indexOf(qNorm) !== -1 || (pn.length >= 4 && qNorm.indexOf(pn) !== -1);
    });
    if (partial) return partial;

    // Keyword token overlap fallback (e.g. "jaipur-airport" -> "Jaipur" or "Mehndipur Balaji")
    var words = qNorm.split(" ").filter(function (w) { return w.length >= 4; });
    if (words.length) {
      return state.places.find(function (p) {
        var pn = norm(p.name);
        return words.some(function (w) { return pn.indexOf(w) !== -1; });
      }) || null;
    }
    return null;
  }

  function isMultiStopDest(val) {
    var s = String(val || "").trim();
    return /^custom\s*:/i.test(s) || /\s(?:\+|->|\u2192)\s/.test(s);
  }

  function resolveDestinationKm(val) {
    if (state.pkgKm > 0) return state.pkgKm;
    if (isMultiStopDest(val)) return 0;
    var match = findPlaceMatch(val);
    var baseKm = match ? (match.km || 0) : 0;
    var rName = match ? match.name : val;
    if (window.BC_UTIL && window.BC_UTIL.resolveRouteKm) {
      return window.BC_UTIL.resolveRouteKm(rName, baseKm);
    }
    return baseKm;
  }

  function syncActiveLocationTags() {
    var util = window.BC_UTIL || {};
    document.querySelectorAll("#bk-pickup-tags [data-pickup-preset]").forEach(function (btn) {
      var preset = btn.getAttribute("data-pickup-preset");
      var hit = util.matchPickupPreset ? util.matchPickupPreset(elPickup.value, preset) : (norm(preset) === norm(elPickup.value));
      btn.classList.toggle("active", !!hit);
    });

    document.querySelectorAll("#bk-dest-tags [data-dest-preset]").forEach(function (btn) {
      var preset = btn.getAttribute("data-dest-preset");
      var hit = util.matchDestPreset ? util.matchDestPreset(elDest.value, preset) : (norm(preset) === norm(elDest.value));
      btn.classList.toggle("active", !!hit);
    });
  }

  function toggleTrainField() {
    var p = (elPickup.value || "").toLowerCase();
    var isStation = p.indexOf("station") !== -1 || p.indexOf("junction") !== -1 || p.indexOf("platform") !== -1 || p.indexOf("exit gate") !== -1;
    if (elTrainWrap) {
      elTrainWrap.style.display = isStation ? "block" : "none";
      if (!isStation && elTrainWrap.open) elTrainWrap.open = false;
      if (isStation && elTrain && elTrain.value.trim()) elTrainWrap.open = true;
    }
  }

  if (window.BC_UTIL && window.BC_UTIL.bindPickupSuggest && elPickupSugg) {
    window.BC_UTIL.bindPickupSuggest(elPickup, elPickupSugg, function () {
      toggleTrainField();
      syncActiveLocationTags();
      updateStep1Fare();
      saveDraft();
    });
  }

  // Clickable Pickup Tags -> instant auto-fill
  document.querySelectorAll("#bk-pickup-tags [data-pickup-preset]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      elPickup.value = btn.getAttribute("data-pickup-preset");
      if (elPickupSugg) elPickupSugg.classList.remove("show");
      toggleTrainField();
      syncActiveLocationTags();
      updateStep1Fare();
      saveDraft();
    });
  });

  // Select destination from tag or suggestion -> instant auto-fill
  function selectDestination(name, km, isPkg) {
    var matched = findPlaceMatch(name);
    elDest.value = matched ? matched.name : name;
    state.pkgKm = isPkg ? (km || (matched && matched.km) || 0) : 0;
    state.destKm = km || (matched && matched.km) || 0;
    elDestSugg.classList.remove("show");
    syncActiveLocationTags();
    updateStep1Fare();
    saveDraft();
  }

  // Clickable Destination Tags -> instant auto-fill
  document.querySelectorAll("#bk-dest-tags [data-dest-preset]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var val = btn.getAttribute("data-dest-preset");
      var matched = findPlaceMatch(val);
      selectDestination(matched ? matched.name : val, matched ? matched.km : 0, false);
    });
  });

  // Interactive Destination Suggestions Dropdown (Bandikui Taxi App Style)
  function renderDestSuggestions() {
    var q = (elDest.value || "").trim().toLowerCase();
    var matches = state.places.filter(function (p) {
      return !q || p.name.toLowerCase().indexOf(q) !== -1;
    });

    var html = matches.slice(0, 12).map(function (p) {
      return (
        '<button type="button" class="bc-sugg-item" data-sugg-name="' + esc(p.name) + '" data-sugg-km="' + esc(p.km || 0) + '">' +
          '<span>' + esc(p.name) + '</span>' +
          '<span class="bc-sugg-km">' + esc(p.km || 0) + ' km</span>' +
        '</button>'
      );
    }).join("");

    if (!html) {
      html = '<div style="padding:13px 16px;font-size:13.5px;color:#64748b;">Custom destination &bull; Continue for instant WhatsApp fare quote</div>';
    }
    elDestSugg.innerHTML = html;
    elDestSugg.querySelectorAll("[data-sugg-name]").forEach(function (item) {
      item.addEventListener("click", function () {
        selectDestination(item.getAttribute("data-sugg-name"), Number(item.getAttribute("data-sugg-km")) || 0, false);
      });
    });
  }

  elDest.addEventListener("focus", function () {
    renderDestSuggestions();
    elDestSugg.classList.add("show");
  });
  elDest.addEventListener("click", function () {
    renderDestSuggestions();
    elDestSugg.classList.add("show");
  });
  elDest.addEventListener("input", function () {
    state.pkgKm = 0;
    state.destKm = resolveDestinationKm(elDest.value);
    renderDestSuggestions();
    elDestSugg.classList.add("show");
    syncActiveLocationTags();
    updateStep1Fare();
    saveDraft();
  });
  document.addEventListener("click", function (e) {
    var wrap = elDest ? elDest.closest(".bc-dest-wrap") : null;
    if (wrap && !wrap.contains(e.target)) {
      elDestSugg.classList.remove("show");
    }
  });

  function mapVehicleToClass(v) {
    var text = ((v.type || "") + " " + (v.model || "")).toLowerCase();
    if (text.indexOf("van") !== -1 || text.indexOf("eeco") !== -1 || text.indexOf("omni") !== -1 || text.indexOf("other") !== -1) return "other";
    if (text.indexOf("tempo") !== -1 || text.indexOf("traveller") !== -1 || (v.seats || 0) >= 10) return "tempo";
    if (text.indexOf("suv") !== -1 || text.indexOf("ertiga") !== -1 || text.indexOf("innova") !== -1 || (v.seats || 0) >= 6) return "suv";
    if (text.indexOf("hatch") !== -1 || text.indexOf("swift") !== -1 || text.indexOf("wagon") !== -1 || text.indexOf("alto") !== -1) return "hatchback";
    return "sedan";
  }

  function clampPaxVal(el) {
    if (!el) return 0;
    var n = parseInt(el.value, 10);
    if (isNaN(n) || n < 0) n = 0;
    if (n > 50) n = 50;
    return n;
  }

  function getPaxInfo() {
    var m = clampPaxVal(elPaxMale);
    var f = clampPaxVal(elPaxFemale);
    var c = clampPaxVal(elPaxChild);
    var total = m + f + c;
    return {
      male: m,
      female: f,
      child: c,
      total: total,
      label: total + " Guest" + (total === 1 ? "" : "s") + " (" + m + "M, " + f + "F" + (c > 0 ? ", " + c + "C" : "") + ")",
      fullText: m + " Male, " + f + " Female, " + c + " Children (Total: " + total + ")"
    };
  }

  function updatePaxUI() {
    var info = getPaxInfo();
    if (elPaxSummary) {
      elPaxSummary.innerHTML =
        "<span>Total: " + info.total + " Passenger" + (info.total === 1 ? "" : "s") + "</span>" +
        "<span>" + info.male + " Male &bull; " + info.female + " Female &bull; " + info.child + " Child</span>";
    }
  }

  function recommendedTaxiForPax(paxCount) {
    if (paxCount >= 9) return "tempo";
    if (paxCount >= 5) return state.taxiFilter === "suv" ? "suv" : "other";
    return "other";
  }

  function activeFleetObj() {
    var fid = state.taxiFilter === "all" ? recommendedTaxiForPax(Math.max(1, getPaxInfo().total)) : state.taxiFilter;
    return DATA.fleet.find(function (f) { return f.id === fid; }) || DATA.fleet[0];
  }

  function computeTripFareRange(oneWayKm, tripType, pkgKm, withAcOpt) {
    var useAc = (typeof withAcOpt === "boolean") ? withAcOpt : !!state.ac;
    var acAdd = useAc ? 100 : 0;
    if (window.BC_UTIL && window.BC_UTIL.calcFareRange) {
      var rName = (elDest && elDest.value) ? elDest.value.trim() : "";
      var taxiMult = (state.taxiFilter && state.taxiFilter !== "all" && window.BC_UTIL.getTaxiMult)
        ? window.BC_UTIL.getTaxiMult(state.taxiFilter)
        : 1;
      return window.BC_UTIL.calcFareRange(oneWayKm, tripType, pkgKm, taxiMult, rName, useAc);
    }
    var cfg = { min_rate: 35, max_rate: 40, return_buf: 100, min_fare: 400 };
    try {
      var cached = JSON.parse(localStorage.getItem("bt_fare_config_v1") || "null");
      if (cached && Number(cached.min_rate) > 0 && Number(cached.max_rate) >= Number(cached.min_rate)) {
        cfg.min_rate = Number(cached.min_rate);
        cfg.max_rate = Number(cached.max_rate);
        if (Number(cached.return_buf) >= 0) cfg.return_buf = Number(cached.return_buf);
        if (Number(cached.min_fare) >= 0) cfg.min_fare = Number(cached.min_fare);
      }
    } catch (e) {}
    if ((Number(pkgKm) || 0) > 0) {
      var pLo = Math.max(cfg.min_fare, Math.round(pkgKm * (cfg.min_rate / 2))) + cfg.return_buf + acAdd;
      var pHi = Math.max(cfg.min_fare, Math.round(pkgKm * (cfg.max_rate / 2))) + cfg.return_buf + acAdd;
      return { min: pLo, max: Math.max(pLo, pHi) };
    }
    var k = Number(oneWayKm) || 0;
    if (k <= 0) return { min: 0, max: 0 };
    var loRt = Math.max(cfg.min_fare, Math.round(k * cfg.min_rate)) + cfg.return_buf;
    var hiRt = Math.max(cfg.min_fare, Math.round(k * cfg.max_rate)) + cfg.return_buf;
    if (tripType === "oneway") {
      var lo = Math.max(cfg.min_fare, loRt - cfg.return_buf) + acAdd;
      var hi = Math.max(cfg.min_fare, hiRt - cfg.return_buf) + acAdd;
      return { min: lo, max: Math.max(lo, hi) };
    }
    return { min: loRt + acAdd, max: Math.max(loRt, hiRt) + acAdd };
  }

  function formatFareRangeText(range) {
    if (window.BC_UTIL && window.BC_UTIL.formatFareRange) {
      return window.BC_UTIL.formatFareRange(range);
    }
    if (!range || !(range.max > 0)) return "";
    var lo = Number(range.min) > 0 ? Number(range.min) : Number(range.max);
    var hi = Math.max(lo, Number(range.max));
    if (lo === hi) return "\u20B9" + hi.toLocaleString("en-IN");
    return "\u20B9" + lo.toLocaleString("en-IN") + " \u2013 \u20B9" + hi.toLocaleString("en-IN");
  }

  function computeTripFare(oneWayKm, tripType, pkgKm) {
    return computeTripFareRange(oneWayKm, tripType, pkgKm).max;
  }

  function shortLocLabel(str, fallback) {
    var s = String(str || "").replace(/\([^)]*\)/g, "").replace(/\brailway station\b/gi, "").replace(/\btaxi stand\b/gi, "").replace(/\bbus stand\b/gi, "").split(",")[0].trim();
    return s || fallback || "Pickup";
  }

  function updateTripPlanHint() {
    var hintEl = document.getElementById("bk-trip-hint");
    if (!hintEl) return;
    if (state.tripType === "oneway") {
      hintEl.innerHTML = '<strong>One-Way Drop:</strong> Drop only at your destination &mdash; no return wait.<span>सिर्फ पहुँचाने का किराया &mdash; वापसी इंतज़ार नहीं।</span>';
    } else if (state.tripType === "multiday") {
      hintEl.innerHTML = '<strong>Multi-Day Tour:</strong> Go + stay for more than 1 day + return back.<span>एक दिन से ज़्यादा रुककर वापस आना।</span>';
    } else {
      hintEl.innerHTML = '<strong>Same-Day Return (Round Trip):</strong> Taxi takes you, waits at parking, and drops you back the same day.<span>उसी दिन जाना + पार्किंग में इंतज़ार + वापस छोड़ना।</span>';
    }
  }

  function updateStep1Fare() {
    updateTripPlanHint();
    var pickup = (elPickup.value || "Bandikui").trim();
    var dest = (elDest.value || "Destination").trim();
    elSumRoute.textContent = pickup + " → " + (dest || "Destination");

    var km = resolveDestinationKm(elDest.value);
    state.destKm = km;
    var taxi = activeFleetObj();
    var tripLabel = state.tripType === "oneway" ? "One-Way Drop" : (state.tripType === "multiday" ? "Multi-Day Tour" : "Return Trip");

    if (km > 0 || state.pkgKm > 0) {
      var range = computeTripFareRange(km, state.tripType, state.pkgKm);
      elEstFare.textContent = formatFareRangeText(range);
      elEstNote.textContent = (state.pkgKm > 0 ? state.pkgKm : km) + " km • " + tripLabel + " • " + taxi.shortName + " (" + (state.ac ? "AC" : "Non-AC") + ")";
    } else {
      elEstFare.textContent = "Ask Quote";
      elEstNote.textContent = "Custom destination (" + tripLabel + ") • Instant quote on WhatsApp";
    }
  }

  // Ride mode, Trip Plan, AC & Input listeners
  document.querySelectorAll("[data-ride-mode]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      state.rideMode = btn.getAttribute("data-ride-mode");
      document.querySelectorAll("[data-ride-mode]").forEach(function (b) { b.classList.toggle("selected", b === btn); });
      elDateRow.style.display = state.rideMode === "scheduled" ? "grid" : "none";
      saveDraft();
    });
  });

  document.querySelectorAll("[data-ac-pref]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      state.ac = btn.getAttribute("data-ac-pref") === "ac";
      document.querySelectorAll("[data-ac-pref]").forEach(function (b) {
        b.classList.toggle("selected", (b.getAttribute("data-ac-pref") === "ac") === state.ac);
      });
      updateStep1Fare();
      saveDraft();
    });
  });

  if (elTripSel) {
    elTripSel.addEventListener("change", function () {
      state.tripType = elTripSel.value;
      elReturnWrap.style.display = state.tripType === "multiday" ? "block" : "none";
      updateStep1Fare();
      saveDraft();
    });
  }

  elPickup.addEventListener("input", function () {
    toggleTrainField();
    syncActiveLocationTags();
    updateStep1Fare();
    saveDraft();
  });

  [elPaxMale, elPaxFemale, elPaxChild].forEach(function (el) {
    if (!el) return;
    el.addEventListener("input", function () { updatePaxUI(); updateStep1Fare(); saveDraft(); });
    el.addEventListener("change", function () { el.value = String(clampPaxVal(el)); updatePaxUI(); updateStep1Fare(); saveDraft(); });
    el.addEventListener("blur", function () { el.value = String(clampPaxVal(el)); updatePaxUI(); updateStep1Fare(); saveDraft(); });
  });

  document.querySelectorAll("[data-pax-step]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var target = document.getElementById(btn.getAttribute("data-pax-target"));
      if (!target) return;
      var delta = parseInt(btn.getAttribute("data-pax-step"), 10) || 0;
      var next = Math.max(0, Math.min(50, clampPaxVal(target) + delta));
      target.value = String(next);
      updatePaxUI();
      updateStep1Fare();
      saveDraft();
    });
  });

  [elName, elPhone, elTrain, elDate, elHour, elMin, elAmpm, elReturnDate, elNotes].forEach(function (el) {
    if (!el) return;
    el.addEventListener("input", function () { updateStep1Fare(); saveDraft(); });
    el.addEventListener("change", function () { updateStep1Fare(); saveDraft(); });
  });

  // Draft Auto-Save / Restore
  function saveDraft() {
    try {
      var paxInfo = getPaxInfo();
      localStorage.setItem(DRAFT_KEY, JSON.stringify({
        name: elName.value,
        phone: elPhone.value,
        pickup: elPickup.value,
        train: elTrain ? elTrain.value : "",
        dest: elDest.value,
        paxMale: paxInfo.male,
        paxFemale: paxInfo.female,
        paxChild: paxInfo.child,
        tripType: state.tripType,
        rideMode: state.rideMode,
        ac: state.ac,
        date: elDate ? elDate.value : "",
        hour: elHour ? elHour.value : "08",
        min: elMin ? elMin.value : "00",
        ampm: elAmpm ? elAmpm.value : "AM",
        notes: elNotes ? elNotes.value : ""
      }));
    } catch (e) {}
  }

  function loadDraft(skipRouteFields) {
    try {
      var raw = localStorage.getItem(DRAFT_KEY);
      if (!raw) return;
      var d = JSON.parse(raw);
      if (d.name && !elName.value) elName.value = d.name;
      if (d.phone && !elPhone.value) elPhone.value = d.phone;
      if (!skipRouteFields) {
        if (d.pickup) {
          elPickup.value = d.pickup === "Bandikui Railway Station" ? "Bandikui Railway Station (Exit Gate, Platform 1)" : d.pickup;
        }
        if (d.dest) elDest.value = d.dest;
      }
      if (d.train && elTrain) elTrain.value = d.train;
      if (typeof d.paxMale === "number" && elPaxMale) elPaxMale.value = String(d.paxMale);
      if (typeof d.paxFemale === "number" && elPaxFemale) elPaxFemale.value = String(d.paxFemale);
      if (typeof d.paxChild === "number" && elPaxChild) elPaxChild.value = String(d.paxChild);
      updatePaxUI();
      if (d.notes && elNotes) elNotes.value = d.notes;
      if (d.date && elDate && d.date >= today) elDate.value = d.date;
      if (d.hour && elHour) elHour.value = d.hour;
      if (d.min && elMin) elMin.value = d.min;
      if (d.ampm && elAmpm) elAmpm.value = d.ampm;
      if (d.tripType && elTripSel) {
        state.tripType = d.tripType;
        elTripSel.value = d.tripType;
        elReturnWrap.style.display = d.tripType === "multiday" ? "block" : "none";
      }
      if (d.rideMode) {
        state.rideMode = d.rideMode;
        document.querySelectorAll("[data-ride-mode]").forEach(function (b) {
          b.classList.toggle("selected", b.getAttribute("data-ride-mode") === state.rideMode);
        });
        elDateRow.style.display = state.rideMode === "scheduled" ? "grid" : "none";
      }
      if (typeof d.ac === "boolean") {
        state.ac = d.ac;
        document.querySelectorAll("[data-ac-pref]").forEach(function (b) {
          b.classList.toggle("selected", (b.getAttribute("data-ac-pref") === "ac") === state.ac);
        });
      }
    } catch (e) {}
  }

  // Step 1 Validation -> Step 2
  document.getElementById("bk-to-step2").addEventListener("click", function () {
    var name = elName.value.trim();
    var phone = elPhone.value.replace(/\D/g, "").slice(-10);
    var pickup = elPickup.value.trim();
    var dest = elDest.value.trim();

    if (!name) { showToast("Please enter your name."); elName.focus(); return; }
    if (!/^[6-9]\d{9}$/.test(phone)) { showToast("Please enter a valid 10-digit WhatsApp / mobile number."); elPhone.focus(); return; }
    if (!pickup) { showToast("Please enter or tap a pickup location."); elPickup.focus(); return; }
    if (!dest) { showToast("Please type or tap a destination."); elDest.focus(); return; }

    if (state.rideMode === "scheduled" && (!elDate.value || elDate.value < today)) {
      showToast("Please choose today or a future pickup date.");
      elDate.focus();
      return;
    }

    var paxInfo = getPaxInfo();
    if (paxInfo.total < 1) {
      showToast("Please add at least 1 passenger (Male, Female, or Children).");
      if (elPaxMale) elPaxMale.focus();
      return;
    }
    var pax = paxInfo.total;
    if (pax >= 9 && state.taxiFilter === "all") state.taxiFilter = "tempo";
    else if (pax >= 5 && pax <= 8 && (state.taxiFilter === "hatchback" || state.taxiFilter === "sedan")) state.taxiFilter = "other";

    saveDraft();
    var pref = state.preferredDriverId ? state.vehicles.find(function (v) { return String(v.id) === String(state.preferredDriverId); }) : null;
    goToStep(pref ? 3 : 2);
  });

  document.getElementById("bk-back-1").addEventListener("click", function () { goToStep(1); });
  document.getElementById("bk-back-2").addEventListener("click", function () { goToStep(2); });

  // STEP 2: Render Vehicle Selection Grid (Maruti Eeco 1st)
  function renderVehicleGrid() {
    var paxInfo = getPaxInfo();
    var pax = paxInfo.total;
    var recId = recommendedTaxiForPax(pax);
    if (elPaxHint) {
      if (pax >= 9) elPaxHint.textContent = "Recommended for " + paxInfo.label + ": Tempo Traveller";
      else if (pax >= 5) elPaxHint.textContent = "Recommended for " + paxInfo.label + ": Maruti Eeco / Van or Family SUV";
      else elPaxHint.textContent = "Maruti Eeco Recommended pick • Showing all inspected taxis for " + paxInfo.label;
    }

    var totalOnline = state.vehicles.filter(function (v) { return v.available; }).length;
    var html = DATA.fleet.map(function (f, idx) {
      var sel = state.taxiFilter === f.id ? "sel" : "";
      var matching = state.vehicles.filter(function (v) { return mapVehicleToClass(v) === f.id; });
      var onlineCount = matching.filter(function (v) { return v.available; }).length;
      var badge = idx === 0
        ? (onlineCount > 0 ? "Recommended • " + onlineCount + " Online" : "Recommended")
        : (f.id === recId && pax >= 5 ? "Best Fit" : (matching.length ? onlineCount + " Online" : "Ready Now"));
      return (
        '<button type="button" class="bc-vcard ' + sel + '" data-vclass="' + esc(f.id) + '">' +
          '<div class="bc-vcard-img"><img src="../' + esc(f.img) + '" alt="' + esc(f.shortName) + '" /></div>' +
          '<div>' +
            '<div class="bc-vname">' + esc(f.shortName) + '</div>' +
            '<div class="bc-vsub">' + esc(f.seats) + ' &bull; ' + esc(f.luggage) + '</div>' +
          '</div>' +
          '<div class="bc-vlive" style="background:' + (onlineCount > 0 || idx === 0 ? "#f0fdf4;color:#16a34a" : "#eff6ff;color:#2563eb") + ';">' + esc(badge) + '</div>' +
        '</button>'
      );
    }).join("");

    html +=
      '<button type="button" class="bc-vcard ' + (state.taxiFilter === "all" ? "sel" : "") + '" data-vclass="all">' +
        '<div class="bc-vicon"><i data-lucide="car-front" style="width:24px;height:24px;"></i></div>' +
        '<div><div class="bc-vname">All Vehicles</div><div class="bc-vsub">Compare every option</div></div>' +
        '<div class="bc-vlive" style="background:#f8fafc;color:#111827;">' + (state.vehicles.length ? totalOnline + " Online" : "Live Fleet") + '</div>' +
      '</button>';

    elVTypeGrid.innerHTML = html;
    elVTypeGrid.querySelectorAll("[data-vclass]").forEach(function (card) {
      card.addEventListener("click", function () {
        state.taxiFilter = card.getAttribute("data-vclass");
        renderVehicleGrid();
      });
    });
    refreshIcons();
  }

  document.getElementById("bk-to-step3").addEventListener("click", function () {
    goToStep(3);
  });

  // Step 3 Filters & Sorting
  document.querySelectorAll("[data-avail]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      state.availFilter = btn.getAttribute("data-avail");
      document.querySelectorAll("[data-avail]").forEach(function (b) { b.classList.toggle("act", b === btn); });
      renderDriverList();
    });
  });

  if (elSortSel) {
    elSortSel.addEventListener("change", renderDriverList);
  }

  function renderDriverList() {
    var km = resolveDestinationKm(elDest.value);
    var mult = state.pkgKm > 0 ? 1 : (state.tripType === "oneway" ? 1 : 2);
    var totalKm = km > 0 ? km * mult : 0;

    if (elStep3Summary) {
      elStep3Summary.textContent =
        (elPickup.value || "Bandikui") + " → " + (elDest.value || "Destination") +
        (totalKm ? " (" + totalKm + " km)" : "") +
        " • " + (state.ac ? "AC" : "Non-AC") +
        " • " + getPaxInfo().label;
    }

    var sort = elSortSel ? elSortSel.value : "rating";
    var list = state.vehicles.filter(function (v) {
      if (state.taxiFilter !== "all" && mapVehicleToClass(v) !== state.taxiFilter) return false;
      if (state.availFilter === "now" && !v.available) return false;
      if (state.availFilter === "verified" && !v.badge) return false;
      return true;
    });

    list.sort(function (a, b) {
      if (state.preferredDriverId) {
        var aPref = String(a.id) === String(state.preferredDriverId);
        var bPref = String(b.id) === String(state.preferredDriverId);
        if (aPref !== bPref) return aPref ? -1 : 1;
      }
      if (a.available !== b.available && sort === "rating") return a.available ? -1 : 1;
      var rateA = (state.ac && a.has_ac && a.ac_km > 0) ? a.ac_km : a.base_km;
      var rateB = (state.ac && b.has_ac && b.ac_km > 0) ? b.ac_km : b.base_km;
      if (sort === "price-asc") return rateA - rateB;
      if (sort === "price-desc") return rateB - rateA;
      if (sort === "trips") return (b.trips || 0) - (a.trips || 0);
      return (b.rating || 0) - (a.rating || 0);
    });

    var cardsHtml = list.map(function (v) {
      var usingAc = state.ac && v.has_ac && v.ac_km > 0;
      var estRange = (km > 0 || state.pkgKm > 0) ? computeTripFareRange(km, state.tripType, state.pkgKm, usingAc) : { min: 0, max: 0 };
      var estLabel = estRange.max > 0 ? formatFareRangeText(estRange) : "Ask Quote";
      var initial = (v.driver || "D").charAt(0).toUpperCase();
      var bg = AVATAR_COLORS[(v.driver || "D").charCodeAt(0) % AVATAR_COLORS.length];
      var tickSvg = (window.BC_UTIL && window.BC_UTIL.VERIFIED_TICK_SVG) || '<svg style="width:16px;height:16px;flex-shrink:0;" viewBox="0 0 16 16" fill="none"><path fill="#2563eb" d="M8 0l2 1.3 2.4-.1 1 2.2 2 1.3-.4 2.4 1 2.2-1.6 1.8-.3 2.4-2.3.7-1.5 1.8-2.3-.7-2.3.7-1.5-1.8-2.3-.7-.3-2.4L0 9.3l1-2.2-.4-2.4 2-1.3 1-2.2 2.4.1L8 0z"/><path fill="#fff" d="M10.4 5.2L7.2 8.6 6.1 7.5a.7.7 0 0 0-.9 1l1.5 1.6a.7.7 0 0 0 1 0l3.7-3.9a.7.7 0 0 0-1-1z"/></svg>';
      var verifiedTick = v.badge ? tickSvg : "";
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
      var avatarHtml = drvAvatar
        ? '<div class="bc-davatar" style="background:' + bg + ';"><img src="' + esc(drvAvatar) + '" alt="' + esc(v.driver || "Driver") + '" /></div>'
        : '<div class="bc-davatar" style="background:' + bg + ';">' + esc(initial) + '</div>';

      var isPreferred = state.preferredDriverId && String(v.id) === String(state.preferredDriverId);
      return (
        '<div class="bc-dcard"' + (isPreferred ? ' style="border-color:#16a34a;box-shadow:0 10px 26px -10px rgba(22,163,74,0.28);"' : '') + '>' +
          (isPreferred ? '<div style="background:#dcfce7;color:#166534;font-size:11px;font-weight:800;padding:4px 10px;border-radius:9999px;width:max-content;margin-bottom:8px;">&#9733; Selected Preferred Driver</div>' : '') +
          '<div class="bc-dtop">' +
            avatarHtml +
            '<div style="flex:1;min-width:0;">' +
              '<div class="bc-dname">' + esc(v.driver) + ' ' + verifiedTick + '</div>' +
              '<div class="bc-dmodel">' + esc(v.model) + (v.year ? ' (' + esc(v.year) + ')' : '') + '</div>' +
            '</div>' +
            '<span class="bc-dtag ' + (v.available ? "on" : "off") + '">' + (v.available ? "● Online" : "● Schedule") + '</span>' +
          '</div>' +
          '<div class="bc-dtags">' +
            '<span class="bc-dtag ' + (usingAc ? "ac" : "nonac") + '">' + (usingAc ? "AC Equipped" : "Non-AC") + '</span>' +
            '<span class="bc-dtag seats">' + esc(v.seats || 4) + ' Seats</span>' +
            '<span class="bc-dtag seats">&#9733; ' + esc(v.rating || 4.8) + ' (' + esc(v.trips || 50) + '+ trips)</span>' +
          '</div>' +
          '<div class="bc-drate">' +
            '<div>' +
              '<div class="bc-drate-amt" style="font-size:15px;">' + (usingAc ? "AC Included" : "Standard Non-AC") + '</div>' +
              '<div class="bc-drate-lbl">' + (state.tripType === "oneway" ? "&#8377;0 Start &bull; Pay 100% at Drop" : "&#8377;0 Start &bull; 100% Before Darshan/Drop") + '</div>' +
            '</div>' +
            '<div style="text-align:right;">' +
              '<div style="font-family:\'Space Grotesk\',sans-serif;font-size:clamp(15.5px,3.8vw,18px);font-weight:700;color:#16a34a;white-space:nowrap;">' + esc(estLabel) + '</div>' +
              '<div class="bc-drate-lbl">' + (km > 0 ? (state.tripType === "oneway" ? "Est. One-Way" : "Est. Round Trip") : "Custom Route") + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="bc-dactions">' +
            '<button type="button" class="bc-btn bc-btn-wa" data-pick-driver="' + esc(v.id) + '" style="width:100%;justify-content:center;padding:12px 16px;border-radius:9999px;">Confirm ' + esc(v.driver.split(" ")[0]) + ' &rarr;</button>' +
          '</div>' +
        '</div>'
      );
    }).join("");

    // Always include an Instant Dispatch Card so user can book even if filtered class is busy
    var fallbackTaxi = activeFleetObj();
    var fRange = (km > 0 || state.pkgKm > 0) ? computeTripFareRange(km, state.tripType, state.pkgKm) : { min: 0, max: 0 };
    var fLabel = fRange.max > 0 ? formatFareRangeText(fRange) : "Ask Quote";
    var dispatchCard =
      '<div class="bc-dcard" style="border-style:dashed;background:#fffdf5;">' +
        '<div class="bc-dtop">' +
          '<div class="bc-davatar" style="background:#fef08a;color:#0f172a;border:1px solid #eab308;">BC</div>' +
          '<div style="flex:1;min-width:0;">' +
            '<div class="bc-dname">Instant Bandikui Taxi Dispatch <span class="bc-rec-pill">Fastest</span></div>' +
            '<div class="bc-dmodel">' + esc(fallbackTaxi.name) + ' &bull; Nearest Station / Stand Driver</div>' +
          '</div>' +
        '</div>' +
        '<div class="bc-drate">' +
          '<div><div class="bc-drate-amt" style="font-size:15px;">' + (state.ac ? "AC Equipped" : "Non-AC") + '</div><div class="bc-drate-lbl">10&ndash;15 Min Arrival</div></div>' +
          '<div style="text-align:right;"><div style="font-family:\'Space Grotesk\',sans-serif;font-size:clamp(15.5px,3.8vw,18px);font-weight:700;color:#16a34a;white-space:nowrap;">' + esc(fLabel) + '</div><div class="bc-drate-lbl">WhatsApp +91 80940 06019</div></div>' +
        '</div>' +
        '<div style="padding:14px 18px 18px;">' +
          '<button type="button" class="bc-btn bc-btn-ink" data-pick-driver="dispatch" style="width:100%;padding:13px;border-radius:9999px;">Assign Nearest Available Driver &rarr;</button>' +
        '</div>' +
      '</div>';

    var step3Note = (km > 0 || state.pkgKm > 0)
      ? '<div class="bc-fare-disclaimer" style="margin-top:4px;"><p><strong>Estimated Fare Only:</strong> Indicative range, not final. Actual fare varies slightly by toll tax, parking, waiting, halts &amp; route. Confirm final fare with your driver on Call or WhatsApp before trip start.</p><p><strong>नोट:</strong> अंतिम किराया ट्रिप शुरू होने से पहले ड्राइवर से कॉल या व्हाट्सएप पर तय कर लें।</p></div>'
      : '';
    var emptyMsg = state.availFilter === "now"
      ? 'No drivers online right now &mdash; tap <strong>All</strong> above to schedule any driver, or use Instant Dispatch below.'
      : 'No exact filter match &mdash; tap <strong>All</strong> above or use Instant Dispatch below.';
    elDriverGrid.innerHTML = (cardsHtml || '<div style="padding:16px;text-align:center;font-size:13px;color:#475569;background:#f8fafc;border:1px solid #e2e8f0;border-radius:14px;">' + emptyMsg + '</div>') + dispatchCard + step3Note;

    elDriverGrid.querySelectorAll("[data-pick-driver]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var raw = btn.getAttribute("data-pick-driver");
        openConfirmModal(raw === "dispatch" ? null : Number(raw));
      });
    });
    refreshIcons();
  }

  // Modal Confirm Flow
  function openConfirmModal(vehicleId) {
    var v = vehicleId !== null ? state.vehicles.find(function (x) { return x.id === vehicleId; }) : null;
    var taxi = activeFleetObj();
    var usingAc = v ? (state.ac && v.has_ac && v.ac_km > 0) : state.ac;

    var pickup = elPickup.value.trim();
    var dest = elDest.value.trim();
    var km = resolveDestinationKm(dest);
    var estRange = (km > 0 || state.pkgKm > 0) ? computeTripFareRange(km, state.tripType, state.pkgKm, usingAc) : { min: 0, max: 0 };
    var estFare = estRange.max;
    var estFareText = estFare > 0 ? formatFareRangeText(estRange) : "";

    var timeLabel = (elHour.value || "08") + ":" + (elMin.value || "00") + " " + (elAmpm.value || "AM");
    var scheduleStr = state.rideMode === "scheduled" ? ((elDate.value || today) + " at " + timeLabel) : "Instant (~10–15 Min)";
    var tripLabel = state.tripType === "oneway" ? "One-Way Drop" : (state.tripType === "multiday" ? "Multi-Day Outstation" : "Same-Day Return");

    document.getElementById("bk-m-driver").textContent = v ? v.driver : "Bandikui Taxi Instant Dispatch";
    document.getElementById("bk-m-vehicle").textContent = (v ? v.model : taxi.shortName) + " • " + (usingAc ? "With AC" : "Non-AC");
    document.getElementById("bk-m-from").textContent = pickup;
    document.getElementById("bk-m-to").textContent = dest;

    var paxInfo = getPaxInfo();
    var chips = [
      paxInfo.label,
      usingAc ? "AC" : "Non-AC",
      scheduleStr,
      tripLabel
    ];
    document.getElementById("bk-m-chips").innerHTML = chips.map(function (c) {
      return '<span class="bc-m-chip">' + esc(c) + '</span>';
    }).join("");

    document.getElementById("bk-m-price").innerHTML = estFare
      ? '<div class="bc-price-box bc-price-box-compact">' +
          '<div class="bc-price-kicker">Estimated Fare (' + esc(tripLabel) + ')</div>' +
          '<div class="bc-price-amt">' + esc(estFareText) + '</div>' +
          '<div class="bc-price-sub">' + (state.tripType === "oneway" ? "&#8377;0 START &bull; PAY 100% AT DROP" : "&#8377;0 START &bull; 100% AT DROP &bull; &#8377;0 RETURN") + '</div>' +
        '</div>'
      : '<div class="bc-price-box bc-price-box-compact">' +
          '<div class="bc-price-kicker">Fare Dispatch</div>' +
          '<div class="bc-price-amt">Ask Quote</div>' +
          '<div class="bc-price-sub">FINAL FARE CONFIRMED WITH DRIVER</div>' +
        '</div>';

    var phone = elPhone.value.replace(/\D/g, "").slice(-10);
    var reqDriverName = v ? String(v.driver || "").trim() : "";
    var reqDriverNote = reqDriverName ? (" | Req: " + reqDriverName) : "";
    state.pendingPayload = {
      customer_name: elName.value.trim().slice(0, 60),
      customer_phone: phone,
      pickup: pickup.slice(0, 120),
      destination: dest.slice(0, 120),
      vehicle_id: v ? v.id : 1,
      driver_name: "",
      driver_phone: "",
      requested_driver: reqDriverName,
      vehicle_model: v ? v.model : taxi.shortName,
      passengers: Math.max(1, paxInfo.total),
      trip_type: state.rideMode === "instant" ? "instant" : "schedule",
      ac_preference: usingAc,
      travel_datetime: (scheduleStr + " (" + tripLabel + ") | Pax: " + paxInfo.fullText + (elTrain && elTrainWrap.style.display !== "none" && elTrain.value.trim() ? " | Train: " + elTrain.value.trim() : "") + " | Pol:OK" + reqDriverNote).slice(0, 160),
      estimated_fare: estFare,
      status: "pending",
      _estFareText: estFareText,
      _reqDriver: v ? v.driver : "Bandikui Taxi Dispatch",
      _notes: (elNotes ? elNotes.value.trim() : ""),
      _paxText: paxInfo.fullText
    };

    var directWaEl = document.getElementById("bk-m-direct-wa");
    if (directWaEl) {
      directWaEl.href = "https://wa.me/" + DATA.whatsapp + "?text=" + encodeURIComponent(buildWhatsAppMsg(state.pendingPayload, "NEW"));
    }

    var policyChk = document.getElementById("bk-policy-accept");
    var policyBox = document.getElementById("bk-policy-box");
    state._modalCtx = {
      pickupShort: shortLocLabel(pickup, "Bandikui"),
      destShort: shortLocLabel(dest, "Destination"),
      isOneWay: state.tripType === "oneway",
      estRange: estRange,
      estFareText: estFareText
    };
    renderModalPolicyLang(state._modalLang || getSavedPolicyLang());
    if (policyChk) policyChk.checked = false;
    if (policyBox) policyBox.classList.remove("is-err");
    if (elConfirmBtn) {
      elConfirmBtn.classList.toggle("bc-btn-gated", Boolean(policyChk && !policyChk.checked));
    }

    elModalDef.style.display = "block";
    elModalOk.style.display = "none";
    elOverlay.classList.add("show");
    elOverlay.setAttribute("aria-hidden", "false");
    refreshIcons();
  }

  function getSavedPolicyLang() {
    try {
      var v = localStorage.getItem("bt_pp_lang");
      if (v === "hi" || v === "en") return v;
    } catch (e) {}
    return "hi";
  }

  function renderModalPolicyLang(lang) {
    var next = lang === "hi" ? "hi" : "en";
    state._modalLang = next;
    try { localStorage.setItem("bt_pp_lang", next); } catch (e) {}
    var isHi = next === "hi";
    document.querySelectorAll("[data-bm-lang]").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-bm-lang") === next);
    });
    var pLink = document.getElementById("bk-policy-link");
    if (pLink) {
      pLink.href = "payment-policy.html?lang=" + next;
      pLink.innerHTML = isHi ? "पूरा नियम &rarr;" : "Full Policy &rarr;";
    }
    var estLine = document.getElementById("bk-m-est-line");
    if (estLine) {
      estLine.innerHTML = isHi
        ? "<strong>पक्का किराया:</strong> चलने से पहले ड्राइवर से किराया, टोल, पार्किंग व वेटिंग एक साथ तय कर लें।"
        : "<strong>Final fare:</strong> Fix fare, toll, parking &amp; waiting together with driver before start.";
    }
    var ctx = state._modalCtx || { pickupShort: "Bandikui", destShort: "Destination", isOneWay: false, estRange: null, estFareText: "" };
    var pTitle = document.getElementById("bk-policy-title");
    if (pTitle) {
      pTitle.textContent = ctx.isOneWay
        ? (isHi ? "भुगतान नियम (वन-वे)" : "Payment Policy (One-Way)")
        : (isHi ? "राउंड ट्रिप नियम (उतरने पर 100%)" : "Round-Trip Policy (100% at Drop)");
    }
    var policyEx = document.getElementById("bk-policy-example");
    if (policyEx) {
      var fullAmt = ctx.estFareText ? (" " + esc(ctx.estFareText)) : "";
      if (ctx.isOneWay) {
        policyEx.innerHTML = isHi
          ? '<div class="bc-pp-live-title">किराया कब देना है? (One-Way)</div>' +
            '<div class="bc-pp-mini-rows">' +
              '<div class="bc-pp-mrow"><span>1. अभी (बुकिंग) व बैठते समय</span><b>&#8377;0</b></div>' +
              '<div class="bc-pp-mrow is-pay"><span>2. ' + esc(ctx.destShort) + ' पहुँचकर (उतरने से पहले)</span><b>100%' + fullAmt + '</b></div>' +
            '</div>'
          : '<div class="bc-pp-live-title">When to Pay? (One-Way)</div>' +
            '<div class="bc-pp-mini-rows">' +
              '<div class="bc-pp-mrow"><span>1. Now (booking) &amp; at pickup</span><b>&#8377;0</b></div>' +
              '<div class="bc-pp-mrow is-pay"><span>2. ' + esc(ctx.destShort) + ' (before getting down)</span><b>100%' + fullAmt + '</b></div>' +
            '</div>';
      } else {
        policyEx.innerHTML = isHi
          ? '<div class="bc-pp-live-title">किराया कब देना है? (राउंड ट्रिप)</div>' +
            '<div class="bc-pp-mini-rows">' +
              '<div class="bc-pp-mrow"><span>1. अभी (बुकिंग) व बैठते समय</span><b>&#8377;0</b></div>' +
              '<div class="bc-pp-mrow is-pay"><span>2. ' + esc(ctx.destShort) + ' (घूमने उतरने से पहले)</span><b>100%' + fullAmt + '</b></div>' +
              '<div class="bc-pp-mrow is-free"><span>3. वापस ' + esc(ctx.pickupShort) + ' आने पर</span><b>&#8377;0 (खत्म!)</b></div>' +
            '</div>' +
            '<p class="bc-pp-mini-note">बैठते ही कोई पैसा नहीं! ड्राइवर पार्किंग में इंतज़ार कर आपको वापस छोड़ देंगे।</p>'
          : '<div class="bc-pp-live-title">When to Pay? (Round Trip)</div>' +
            '<div class="bc-pp-mini-rows">' +
              '<div class="bc-pp-mrow"><span>1. Now (booking) &amp; at pickup</span><b>&#8377;0</b></div>' +
              '<div class="bc-pp-mrow is-pay"><span>2. ' + esc(ctx.destShort) + ' (before stepping out)</span><b>100%' + fullAmt + '</b></div>' +
              '<div class="bc-pp-mrow is-free"><span>3. Return to ' + esc(ctx.pickupShort) + '</span><b>&#8377;0 (All paid!)</b></div>' +
            '</div>' +
            '<p class="bc-pp-mini-note">Nothing asked at pickup! Driver waits at parking &amp; drops you back.</p>';
      }
      policyEx.style.display = "block";
    }
    var upiLine = document.getElementById("bk-policy-upi");
    if (upiLine) {
      upiLine.innerHTML = isHi
        ? "<strong>नकद / UPI:</strong> पैसे खाते में आने पर ही मान्य (सिर्फ स्क्रीनशॉट नहीं)।"
        : "<strong>Cash / UPI:</strong> Valid only once received in account (not screenshots).";
    }
    var chkLbl = document.getElementById("bk-policy-chk-lbl");
    if (chkLbl) {
      chkLbl.innerHTML = isHi
        ? 'मैंने <a href="payment-policy.html?lang=hi" target="_blank" rel="noopener noreferrer">भुगतान नियम</a> पढ़ लिया है और मुझे स्वीकार है।'
        : 'I have read and accept the <a href="payment-policy.html?lang=en" target="_blank" rel="noopener noreferrer">Payment &amp; Trip Policy</a>.';
    }
  }

  document.querySelectorAll("[data-bm-lang]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      renderModalPolicyLang(btn.getAttribute("data-bm-lang"));
    });
  });

  function closeConfirmModal() {
    elOverlay.classList.remove("show");
    elOverlay.setAttribute("aria-hidden", "true");
  }

  document.getElementById("bk-m-close").addEventListener("click", closeConfirmModal);
  elOverlay.addEventListener("click", function (e) {
    if (e.target === elOverlay) closeConfirmModal();
  });

  function buildWhatsAppMsg(p, refCode) {
    var lines = [
      "*BANDIKUI TAXI BOOKING (" + refCode + ")*",
      "",
      "Name: " + p.customer_name,
      "WhatsApp / Phone: " + p.customer_phone,
      "Pickup: " + p.pickup,
      "Destination: " + p.destination,
      "Schedule: " + p.travel_datetime,
      "Driver / Vehicle: " + (p._reqDriver || p.driver_name || "Bandikui Taxi Dispatch") + " (" + p.vehicle_model + " • " + (p.ac_preference ? "AC" : "Non-AC") + ")",
      "Passengers: " + (p._paxText || p.passengers),
      "Estimated Fare: " + (p._estFareText || (p.estimated_fare ? "₹" + p.estimated_fare.toLocaleString("en-IN") : "Custom Quote")) + " (Indicative only; final fare confirmed on Call/WhatsApp based on toll, parking, waiting & route)"
    ];
    if (p._notes) lines.push("Notes: " + p._notes);
    lines.push("", "Please confirm taxi availability & driver details on WhatsApp.");
    return lines.join("\n");
  }

  function loadLocalBookings() {
    try {
      var raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      return Array.isArray(raw) ? raw : [];
    } catch (e) { return []; }
  }

  var elPolicyChk = document.getElementById("bk-policy-accept");
  var elPolicyBox = document.getElementById("bk-policy-box");
  if (elPolicyChk) {
    elPolicyChk.addEventListener("change", function () {
      if (elPolicyBox) elPolicyBox.classList.remove("is-err");
      if (elConfirmBtn) elConfirmBtn.classList.toggle("bc-btn-gated", !elPolicyChk.checked);
    });
  }

  elConfirmBtn.addEventListener("click", async function () {
    if (elPolicyChk && !elPolicyChk.checked) {
      if (elPolicyBox) {
        elPolicyBox.classList.remove("is-err");
        void elPolicyBox.offsetWidth;
        elPolicyBox.classList.add("is-err");
        elPolicyBox.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      showToast("Please read and accept the Payment Policy first.");
      return;
    }
    if (!state.pendingPayload || state._savingBooking) return;
    state._savingBooking = true;
    var p = state.pendingPayload;
    var orig = elConfirmBtn.innerHTML;
    elConfirmBtn.disabled = true;
    elConfirmBtn.textContent = "Saving Booking...";

    var refId = "BC-" + Math.floor(1000 + Math.random() * 9000);
    var activeCount = 0;

    if (sb && typeof sb.rpc === "function") {
      try {
        var dbPayload = Object.assign({}, p);
        delete dbPayload._notes;
        delete dbPayload._paxText;
        delete dbPayload._reqDriver;
        delete dbPayload._estFareText;
        var ins = await sb.rpc("customer_create_booking", { p_payload: dbPayload });
        if (!ins.error && ins.data) {
          if (ins.data.ok === false && ins.data.error === "limit_reached") {
            elConfirmBtn.disabled = false;
            elConfirmBtn.innerHTML = orig;
            state._savingBooking = false;
            showToast("You already have 5 active bookings on this number. Check Track Status.");
            return;
          }
          if (ins.data.ok && ins.data.id) {
            refId = "#" + ins.data.id;
            activeCount = Math.max(0, (Number(ins.data.count) || 1) - 1);
          }
        }
      } catch (err) {
        console.warn("Supabase booking fallback:", err);
      }
    }

    var localList = loadLocalBookings();
    localList.unshift({
      id: refId,
      name: p.customer_name,
      phone: p.customer_phone,
      pickup: p.pickup,
      destination: p.destination,
      taxiName: p.vehicle_model,
      driverName: p.driver_name,
      ac: p.ac_preference,
      schedule: p.travel_datetime,
      fareText: p._estFareText || (p.estimated_fare ? ("₹" + p.estimated_fare.toLocaleString("en-IN")) : "Quote")
    });
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(localList.slice(0, 20)));
      localStorage.setItem("bc_last_name", p.customer_name);
      localStorage.setItem("bc_last_phone", p.customer_phone);
      localStorage.setItem("bc_last_pickup", p.pickup);
      var profs = JSON.parse(localStorage.getItem("bc_rider_profiles_v1") || "{}");
      profs[p.customer_phone] = { name: p.customer_name, pickup: p.pickup };
      localStorage.setItem("bc_rider_profiles_v1", JSON.stringify(profs));
      localStorage.removeItem(DRAFT_KEY);
    } catch (e) {}

    if (elTrackPhone) elTrackPhone.value = p.customer_phone;
    elConfirmBtn.disabled = false;
    elConfirmBtn.innerHTML = orig;
    setTimeout(function () { state._savingBooking = false; }, 1500);

    var waText = buildWhatsAppMsg(p, refId);
    var trackUrl = (window.location.origin && window.location.origin.indexOf("http") === 0 ? (window.location.origin + window.location.pathname) : "https://bandikui-taxi.pages.dev/p/book-taxi.html") + "#track";
    window._bcLastRideSlip = waText + "\nPayment Policy: Accepted (" + (state.tripType === "oneway" ? "Rs.0 start / 100% at drop" : "Rs.0 start / 100% before darshan or sightseeing / Rs.0 return") + ", UPI valid on receipt)\nTrack Status: " + trackUrl;
    document.getElementById("bk-ref-code").textContent = refId;
    document.getElementById("bk-success-note").textContent = "Status: PENDING \u2022 Saved for " + p.customer_phone + " (Booking " + (activeCount + 1) + "/5 active slots). Track live updates below.";
    var waSendBtn = document.getElementById("bk-wa-send-btn");
    if (waSendBtn) {
      waSendBtn.href = "https://wa.me/" + DATA.whatsapp + "?text=" + encodeURIComponent(waText);
    }
    elModalDef.style.display = "none";
    elModalOk.style.display = "block";
    refreshIcons();
  });

  var shareSlipBtn = document.getElementById("bk-share-slip-btn");
  if (shareSlipBtn) {
    shareSlipBtn.addEventListener("click", async function () {
      var slip = window._bcLastRideSlip || "";
      if (!slip) return;
      if (navigator.share) {
        try {
          await navigator.share({ title: "Bandikui Taxi Ride Slip", text: slip });
          return;
        } catch (e) {}
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        try {
          await navigator.clipboard.writeText(slip);
          var origTxt = shareSlipBtn.textContent;
          shareSlipBtn.textContent = "Ride Slip Copied!";
          setTimeout(function () { shareSlipBtn.textContent = origTxt; }, 2200);
        } catch (e2) {}
      }
    });
  }

  if (elPhone) {
    elPhone.addEventListener("input", async function () {
      var digits = (elPhone.value || "").replace(/\D/g, "");
      if (digits.length !== 10) return;
      try {
        var profs = JSON.parse(localStorage.getItem("bc_rider_profiles_v1") || "{}");
        if (profs[digits]) {
          if (elName && !elName.value.trim()) elName.value = profs[digits].name || "";
          if (elPickup && profs[digits].pickup) elPickup.value = profs[digits].pickup;
          return;
        }
      } catch (e) {}
      var sb = window.BC_SB;
      if (sb && typeof sb.rpc === "function") {
        try {
          var r = await sb.rpc("customer_booking_stats", { p_phone: digits });
          if (r && r.data && (r.data.customer_name || r.data.pickup)) {
            if (elName && !elName.value.trim()) elName.value = r.data.customer_name || "";
            if (elPickup && r.data.pickup) elPickup.value = r.data.pickup;
          }
        } catch (e2) {}
      }
    });
  }

  document.getElementById("bk-go-track-btn").addEventListener("click", function () {
    closeConfirmModal();
    switchTab("track");
  });

  // Track Booking Status & Driver Final Fare Lock Display
  async function renderTrackedBookings() {
    var filterPhone = (elTrackPhone.value || "").replace(/\D/g, "").slice(-10);
    elTrackResults.innerHTML = '<div style="padding:20px;text-align:center;color:#64748b;">Loading bookings...</div>';

    if (sb && typeof sb.rpc === "function" && filterPhone.length === 10) {
      try {
        var res = await sb.rpc("customer_track_bookings", { p_phone: filterPhone });
        if (!res.error && res.data && res.data.length) {
          elTrackResults.innerHTML = res.data.map(function (x) {
            var st = String(x.status || "pending").toLowerCase();
            var curDrv = String(x.driver_name || "").trim();
            var isLocked = (st === "confirmed" || st === "completed") && Number(x.final_fare) > 0;
            var statusLabel = st === "confirmed" ? (isLocked ? "DRIVER APPROVED \u2713" : "CONFIRMED") : (st === "pending" && curDrv ? "DRIVER ALLOTTED" : st.toUpperCase());
            var statusStyle = (st === "completed" || isLocked)
              ? "color:#15803d;background:#f0fdf4;border-color:#86efac;"
              : (st === "confirmed"
                  ? "color:#1d4ed8;background:#eff6ff;border-color:#93c5fd;"
                  : (st === "cancelled"
                      ? "color:#be123c;background:#fff1f2;border-color:#fda4af;"
                      : (curDrv ? "color:#0369a1;background:#f0f9ff;border-color:#7dd3fc;" : "color:#b45309;background:#fffbeb;border-color:#fcd34d;")));
            var drvPhone = String(x.driver_phone || "").replace(/\D/g, "").slice(-10);
            var reqDrv = String(x.requested_driver || "").trim();
            if (!reqDrv && x.travel_datetime && x.travel_datetime.indexOf("| Req:") !== -1) {
              reqDrv = String(x.travel_datetime.split("| Req:")[1] || "").trim();
            }
            var rawSched = String(x.travel_datetime || "Immediate").replace(/\s*\|\s*Pol:OK/i, "").replace(/\s*\|\s*Req:.*$/, "").trim();
            var schedParts = rawSched.split(/\s*\|\s*/).filter(Boolean);
            var tripSchedText = schedParts[0] || "Immediate";
            var paxText = "";
            schedParts.slice(1).forEach(function (part) {
              if (/^pax\s*:/i.test(part)) paxText = part.replace(/^pax\s*:\s*/i, "").trim();
              else tripSchedText += " \u2022 " + part;
            });
            var infoRowsHtml =
              '<div class="bc-slip-row"><span class="bc-slip-row-k">Driver</span><span class="bc-slip-row-v">' + esc(curDrv || "Pending Dispatch") + '</span></div>' +
              '<div class="bc-slip-row"><span class="bc-slip-row-k">Vehicle</span><span class="bc-slip-row-v">' + esc(x.vehicle_model || "-") + ' (' + esc(x.ac_preference || "AC") + ')</span></div>' +
              '<div class="bc-slip-row"><span class="bc-slip-row-k">Trip</span><span class="bc-slip-row-v">' + esc(tripSchedText) + '</span></div>' +
              (paxText ? '<div class="bc-slip-row"><span class="bc-slip-row-k">Passengers</span><span class="bc-slip-row-v">' + esc(paxText) + '</span></div>' : '') +
              (!x.final_fare
                ? '<div class="bc-slip-row"><span class="bc-slip-row-k">Est. Fare</span><span class="bc-slip-row-v">' + (x.estimated_fare ? ('~\u20B9' + Number(x.estimated_fare).toLocaleString("en-IN") + ' (indicative)') : 'Ask Quote') + '</span></div>'
                : '');
            var reassignNoticeHtml = "";
            if (!curDrv && st === "pending") {
              reassignNoticeHtml =
                '<div class="bc-slip-notice is-warn">' +
                  'Pending Admin Dispatch' + (reqDrv ? ' (Requested: ' + esc(reqDrv) + ')' : '') + ' &mdash; A verified driver will be allotted shortly.' +
                  '<div class="bc-slip-notice-hi">प्रतीक्षा: एडमिन द्वारा जल्द ही सत्यापित ड्राइवर आवंटित किया जाएगा।</div>' +
                '</div>';
            } else if (reqDrv && curDrv && reqDrv.toLowerCase() !== curDrv.toLowerCase()) {
              reassignNoticeHtml =
                '<div class="bc-slip-notice is-info">' +
                  'Notice: Your selected driver (' + esc(reqDrv) + ') is unavailable due to an emergency. Your booking has been allotted to verified driver <strong>' + esc(curDrv) + '</strong>.' +
                  '<div class="bc-slip-notice-hi">सूचना: आपके द्वारा चुने गए ड्राइवर (' + esc(reqDrv) + ') आपातकालीन कारण से उपलब्ध नहीं हैं, इसलिए आपकी बुकिंग दूसरे सत्यापित ड्राइवर <strong>' + esc(curDrv) + '</strong> को आवंटित की गई है।</div>' +
                '</div>';
            }
            var drvWaMsg = "Namaste " + (curDrv || "Driver") + ", I am " + (x.customer_name || "your rider") + " for Booking #" + x.id + " (" + x.pickup + " to " + x.destination + ").";
            var drvWaUrl = drvPhone ? ("https://wa.me/91" + drvPhone + "?text=" + encodeURIComponent(drvWaMsg)) : "";
            var actionBtnsHtml = drvPhone
              ? (
                  '<div class="bc-slip-actions">' +
                    '<a class="bc-btn bc-slip-call-btn" href="tel:+91' + esc(drvPhone) + '">Call Driver</a>' +
                    '<a class="bc-btn bc-btn-wa" href="' + drvWaUrl + '" target="_blank" rel="noopener noreferrer">WhatsApp Driver</a>' +
                  '</div>'
                )
              : (
                  '<div class="bc-slip-actions is-single">' +
                    '<a class="bc-btn bc-slip-call-btn" href="support.html">Support Desk</a>' +
                  '</div>'
                );
            var fareLockHtml = x.final_fare
              ? '<div class="bc-slip-farelock"><span>Final Agreed Fare Locked</span><span>&#8377;' + Number(x.final_fare).toLocaleString("en-IN") + ' &#10003;</span></div>'
              : '<div class="bc-slip-farelock is-muted">' + (drvPhone ? 'Contact your allotted driver above to confirm final fare &amp; pickup.' : 'Once a driver is allotted, Call &amp; WhatsApp Driver buttons will appear here.') + '<div class="bc-slip-notice-hi">' + (drvPhone ? 'अंतिम किराया व पिकअप के लिए ऊपर ड्राइवर से संपर्क करें।' : 'ड्राइवर आवंटित होते ही यहीं से कॉल व व्हाट्सएप कर पाएंगे।') + '</div></div>';

            return (
              '<div class="bc-booking-slip">' +
                '<div class="bc-slip-top">' +
                  '<span class="bc-slip-id">#' + esc(x.id) + '</span>' +
                  '<span class="bc-slip-status" style="' + statusStyle + '">' + esc(statusLabel) + '</span>' +
                '</div>' +
                '<div class="bc-slip-route">' + esc(x.pickup) + ' &rarr; ' + esc(x.destination) + '</div>' +
                '<div class="bc-slip-rows">' + infoRowsHtml + '</div>' +
                reassignNoticeHtml +
                actionBtnsHtml +
                fareLockHtml +
              '</div>'
            );
          }).join("");
          return;
        }
      } catch (e) {
        console.warn("Supabase track fallback:", e);
      }
    }

    var list = loadLocalBookings();
    var matches = filterPhone ? list.filter(function (b) { return b.phone === filterPhone; }) : list;
    if (!matches.length) {
      elTrackResults.innerHTML =
        '<div class="bc-callout">No bookings found' +
        (filterPhone ? " for " + esc(filterPhone) : "") +
        '. Book in Step 1 or message directly on <a href="https://wa.me/' + DATA.whatsapp + '" target="_blank" rel="noopener noreferrer" style="text-decoration:underline;">WhatsApp (+91 80940 06019)</a>.</div>';
      return;
    }

    elTrackResults.innerHTML = matches.map(function (b) {
      return (
        '<div class="bc-booking-slip">' +
          '<div class="bc-slip-top">' +
            '<span class="bc-slip-id">' + esc(b.id) + '</span>' +
            '<span class="bc-slip-status" style="color:#b45309;background:#fffbeb;border-color:#fcd34d;">PENDING</span>' +
          '</div>' +
          '<div class="bc-slip-route">' + esc(b.pickup) + ' &rarr; ' + esc(b.destination) + '</div>' +
          '<div class="bc-slip-rows">' +
            '<div class="bc-slip-row"><span class="bc-slip-row-k">Driver</span><span class="bc-slip-row-v">' + esc(b.driverName || "Pending Dispatch") + '</span></div>' +
            '<div class="bc-slip-row"><span class="bc-slip-row-k">Vehicle</span><span class="bc-slip-row-v">' + esc(b.taxiName || b.cabName || "") + ' (' + (b.ac ? 'AC' : 'Non-AC') + ')</span></div>' +
            '<div class="bc-slip-row"><span class="bc-slip-row-k">Trip</span><span class="bc-slip-row-v">' + esc(b.schedule) + '</span></div>' +
            '<div class="bc-slip-row"><span class="bc-slip-row-k">Est. Fare</span><span class="bc-slip-row-v">' + esc(b.fareText) + '</span></div>' +
          '</div>' +
          '<div class="bc-slip-notice is-warn">Waiting for driver allotment. Call &amp; WhatsApp Driver will unlock once allotted.</div>' +
          '<div class="bc-slip-actions is-single">' +
            '<a class="bc-btn bc-slip-call-btn" href="support.html">Support Desk</a>' +
          '</div>' +
        '</div>'
      );
    }).join("");
  }

  if (elTrackBtn) elTrackBtn.addEventListener("click", renderTrackedBookings);

  // Instant Synchronous Auto-Fill from URL + Draft, followed by Live Supabase Hydration
  var params = new URLSearchParams(window.location.search);
  var pDest = params.get("dest") || params.get("to") || params.get("place");
  var pPickup = params.get("pickup") || params.get("from");
  var pPkgKm = parseInt(params.get("pkgKm") || params.get("km") || "0", 10) || 0;
  var hasUrlRoute = Boolean(pDest || pPickup);

  loadDraft(hasUrlRoute);
  updatePaxUI();

  function applyUrlParams() {
    if (pPkgKm > 0 && params.get("pkgKm")) state.pkgKm = pPkgKm;
    if (pPickup) elPickup.value = pPickup.trim().slice(0, 120);
    var pTrain = params.get("train");
    if (pTrain && elTrain) elTrain.value = pTrain.trim().slice(0, 60);
    if (pDest) {
      var cleaned = pDest.replace(/^Bandikui to\s+/i, "").trim().slice(0, 180);
      if (isMultiStopDest(cleaned)) {
        elDest.value = cleaned;
        state.destKm = state.pkgKm > 0 ? state.pkgKm : (pPkgKm || 0);
      } else {
        var match = findPlaceMatch(cleaned);
        elDest.value = (match && state.pkgKm === 0) ? match.name : (match && norm(match.name) === norm(cleaned) ? match.name : cleaned);
        state.destKm = state.pkgKm > 0 ? state.pkgKm : ((match && match.km) || pPkgKm || 0);
      }
    }
    var pDriverId = parseInt(params.get("driverId") || "0", 10) || 0;
    if (pDriverId > 0) state.preferredDriverId = pDriverId;
    var pTaxi = (params.get("taxi") || params.get("cab") || "").toLowerCase();
    if (pTaxi === "van" || pTaxi === "eeco" || pTaxi === "omni") pTaxi = "other";
    if (pTaxi && DATA.fleet.some(function (f) { return f.id === pTaxi; })) {
      state.taxiFilter = pTaxi;
    }
    var pAc = (params.get("ac") || "").toLowerCase();
    if (pAc === "nonac" || pAc === "ac") {
      state.ac = pAc === "ac";
      document.querySelectorAll("[data-ac-pref]").forEach(function (b) {
        b.classList.toggle("selected", b.getAttribute("data-ac-pref") === pAc);
      });
    }
    var pTrip = (params.get("trip") || "").toLowerCase();
    if ((pTrip === "oneway" || pTrip === "sameday" || pTrip === "multiday") && elTripSel) {
      state.tripType = pTrip;
      elTripSel.value = pTrip;
    }
    if (params.get("bookingType") === "scheduled") {
      state.rideMode = "scheduled";
      document.querySelectorAll("[data-ride-mode]").forEach(function (b) {
        b.classList.toggle("selected", b.getAttribute("data-ride-mode") === "scheduled");
      });
      elDateRow.style.display = "grid";
    }
  }

  applyUrlParams();
  toggleTrainField();
  syncActiveLocationTags();
  updateStep1Fare();

  try {
    var lastPhone = localStorage.getItem("bc_last_phone");
    if (lastPhone && elTrackPhone) elTrackPhone.value = lastPhone;
  } catch (e4) {}

  if (window.location.hash === "#track") {
    switchTab("track");
  }

  async function initSupabaseData() {
    if (!sb) return;
    try {
      var res = await Promise.all([
        typeof sb.rpc === "function"
          ? sb.rpc("public_get_vehicles", {})
          : sb.from("vehicles").select("id,driver,model,year,type,has_ac,seats,base_km,ac_km,available,rating,trips,badge,langs"),
        sb.from("places").select("*").order("name")
      ]);
      if (res[0] && !res[0].error && res[0].data && res[0].data.length) {
        state.vehicles = res[0].data.filter(function (v) {
          var l = String(v.langs || "");
          return l.indexOf("REQ:") !== 0 && l.indexOf("PENDING") !== 0;
        });
        if (state.preferredDriverId) {
          var prefV = state.vehicles.find(function (v) { return String(v.id) === String(state.preferredDriverId); });
          if (prefV) {
            if (!(params.get("taxi") || params.get("cab"))) state.taxiFilter = mapVehicleToClass(prefV);
            var step1Btn = document.getElementById("bk-to-step2");
            if (step1Btn && !document.getElementById("bk-pref-driver-banner")) {
              var banner = document.createElement("div");
              banner.id = "bk-pref-driver-banner";
              banner.style.cssText = "background:#f0fdf4;border:1px solid #bbf7d0;color:#166534;border-radius:12px;padding:10px 12px;font-size:12.5px;font-weight:700;margin-bottom:10px;display:flex;align-items:center;justify-content:space-between;gap:8px;";
              banner.innerHTML = '<span>&#9733; Preferred Driver: <strong>' + esc(prefV.driver) + '</strong> (' + esc(prefV.model) + ')</span>';
              step1Btn.parentNode.insertBefore(banner, step1Btn);
            }
          }
        }
        if (state.curStep === 2) renderVehicleGrid();
        if (state.curStep === 3) renderDriverList();
      }
      if (res[1] && !res[1].error && res[1].data && res[1].data.length) {
        state.places = (window.BC_UTIL && window.BC_UTIL.mergePlaces)
          ? window.BC_UTIL.mergePlaces(DATA.destinations, res[1].data)
          : DATA.destinations.slice();
        if (pDest) {
          var liveClean = pDest.replace(/^Bandikui to\s+/i, "").trim();
          if (!isMultiStopDest(liveClean) && state.pkgKm === 0) {
            var liveMatch = findPlaceMatch(liveClean);
            if (liveMatch) {
              elDest.value = liveMatch.name;
              state.destKm = liveMatch.km || state.destKm;
            }
          }
        }
        syncActiveLocationTags();
        updateStep1Fare();
      }
    } catch (e) {
      console.warn("Using offline catalog fallback:", e);
    }
  }

  window.addEventListener("bc:fare-config", function () {
    updateStep1Fare();
    if (state.curStep === 2) renderVehicleGrid();
    if (state.curStep === 3) renderDriverList();
  });

  initSupabaseData();
})();
