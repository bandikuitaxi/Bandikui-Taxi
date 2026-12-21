(function () {
  var SUPABASE_URL = "https://nzoylzpbmrskhmrkgwxp.supabase.co";
  var SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im56b3lsenBibXJza2htcmtnd3hwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE4NTkzNDQsImV4cCI6MjA5NzQzNTM0NH0.TSxm-Lb_QVQnoKFJn4tRGAUib4Mosiu7xayCbWWeMFs";

  function createRestFallback() {
    var baseHeaders = {
      apikey: SUPABASE_KEY,
      Authorization: "Bearer " + SUPABASE_KEY,
      "Content-Type": "application/json"
    };

    function Builder(table) {
      this._table = table;
      this._method = "GET";
      this._select = "*";
      this._selectOpts = null;
      this._filters = [];
      this._orders = [];
      this._limit = null;
      this._body = null;
      this._returnRep = false;
    }

    Builder.prototype.select = function (cols, opts) {
      if (this._method === "GET") {
        this._select = cols || "*";
        this._selectOpts = opts || null;
      } else {
        this._returnRep = true;
      }
      return this;
    };

    Builder.prototype.insert = function (rows) {
      this._method = "POST";
      this._body = Array.isArray(rows) ? rows : [rows];
      return this;
    };

    Builder.prototype.update = function (payload) {
      this._method = "PATCH";
      this._body = payload;
      return this;
    };

    Builder.prototype.delete = function () {
      this._method = "DELETE";
      return this;
    };

    Builder.prototype.eq = function (col, val) {
      this._filters.push(encodeURIComponent(col) + "=eq." + encodeURIComponent(String(val)));
      return this;
    };

    Builder.prototype.order = function (col, opts) {
      var dir = opts && opts.ascending === false ? "desc" : "asc";
      this._orders.push(encodeURIComponent(col) + "." + dir);
      return this;
    };

    Builder.prototype.limit = function (n) {
      this._limit = Number(n);
      return this;
    };

    Builder.prototype._exec = function () {
      var params = [];
      if (this._method === "GET") {
        params.push("select=" + encodeURIComponent(this._select));
      }
      this._filters.forEach(function (f) { params.push(f); });
      if (this._orders.length) {
        params.push("order=" + this._orders.join(","));
      }
      if (this._limit && this._limit > 0) {
        params.push("limit=" + this._limit);
      }
      var url = SUPABASE_URL + "/rest/v1/" + encodeURIComponent(this._table) + (params.length ? "?" + params.join("&") : "");
      var headers = Object.assign({}, baseHeaders);
      var prefers = [];
      if (this._returnRep) prefers.push("return=representation");
      if (this._selectOpts && this._selectOpts.count === "exact") prefers.push("count=exact");
      if (prefers.length) headers.Prefer = prefers.join(",");

      var method = (this._selectOpts && this._selectOpts.head) ? "HEAD" : this._method;
      var fetchOpts = { method: method, headers: headers };
      if (this._body !== null && method !== "GET" && method !== "HEAD") {
        fetchOpts.body = JSON.stringify(this._body);
      }

      return fetch(url, fetchOpts).then(function (resp) {
        var count = null;
        var cr = resp.headers.get("content-range");
        if (cr && cr.indexOf("/") !== -1) {
          var total = Number(cr.split("/")[1]);
          if (!isNaN(total)) count = total;
        }
        if (method === "HEAD") {
          return resp.ok
            ? { data: null, error: null, count: count }
            : { data: null, error: { message: "HTTP " + resp.status }, count: null };
        }
        return resp.text().then(function (txt) {
          var parsed = null;
          try { parsed = txt ? JSON.parse(txt) : null; } catch (e) {}
          if (!resp.ok) {
            return { data: null, error: parsed || { message: "HTTP " + resp.status }, count: count };
          }
          return { data: parsed, error: null, count: count };
        });
      }).catch(function (err) {
        return { data: null, error: { message: (err && err.message) || "Network error" }, count: null };
      });
    };

    Builder.prototype.then = function (onFulfilled, onRejected) {
      return this._exec().then(onFulfilled, onRejected);
    };

    Builder.prototype.catch = function (onRejected) {
      return this._exec().catch(onRejected);
    };

    return {
      from: function (table) {
        return new Builder(table);
      },
      rpc: function (fnName, params) {
        var url = SUPABASE_URL + "/rest/v1/rpc/" + encodeURIComponent(fnName);
        return fetch(url, {
          method: "POST",
          headers: Object.assign({}, baseHeaders),
          body: JSON.stringify(params || {})
        }).then(function (resp) {
          return resp.text().then(function (txt) {
            var parsed = null;
            try { parsed = txt ? JSON.parse(txt) : null; } catch (e) {}
            return resp.ok
              ? { data: parsed, error: null }
              : { data: null, error: parsed || { message: "HTTP " + resp.status } };
          });
        }).catch(function (err) {
          return { data: null, error: { message: (err && err.message) || "Network error" } };
        });
      }
    };
  }

  window.BC_SB = null;
  if (window.supabase && typeof window.supabase.createClient === "function") {
    window.BC_SB = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  } else {
    window.BC_SB = createRestFallback();
  }
})();
