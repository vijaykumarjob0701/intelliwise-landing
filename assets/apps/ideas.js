/* Idea pages (/apps/ideas/<id>/): vote, early sign-up and share buttons.
   Uses the same backend, browser id and "already voted" list as /apps/ (localStorage keys iw_apps_browser, iw_apps_voted),
   so a vote on an idea page and a vote on the card count as the same vote. */
(function () {
  "use strict";
  var root = document.querySelector("[data-idea-page]");
  if (!root) return;
  var id = root.getAttribute("data-idea-page");
  var cfg = window.IW_APPS || {};
  var endpoint = cfg.endpoint || "";
  // Local testing only: http://localhost:8000/apps/ideas/prompt-gym/?api=http://localhost:8787/exec
  if (!endpoint && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
    endpoint = new URLSearchParams(location.search).get("api") || "";
  }
  var stub = !endpoint;
  if (stub) document.body.classList.add("stub");
  var loadedAt = Date.now();

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return [].slice.call((r || document).querySelectorAll(s)); }
  function track(name, params) { try { if (window.gtag) gtag("event", name, params || {}); } catch (e) {} }
  var store = { get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
                set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
  var browserId = store.get("iw_apps_browser");
  if (!browserId) {
    browserId = (window.crypto && crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()).replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40);
    store.set("iw_apps_browser", browserId);
  }
  function votedMap() { try { return JSON.parse(store.get("iw_apps_voted") || "{}") || {}; } catch (e) { return {}; } }
  var previewVoted = false;

  // ---- where the visitor came from: utm_* on the link, and the site that linked here ----
  // First touch within this tab's session: the first page view that carries any utm_* tag is kept in sessionStorage,
  // and later page views (with or without utm_* tags) do not replace it. The referrer host is kept the same way,
  // but links from our own sites (*.theintelliwise.com) are not counted as a referrer.
  var ATTR_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"];
  function cleanAttr(v) { return String(v == null ? "" : v).replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, 100); }
  function referrerHost() {
    try {
      if (!document.referrer) return "";
      var h = new URL(document.referrer).hostname.toLowerCase();
      return (h === "theintelliwise.com" || /\.theintelliwise\.com$/.test(h)) ? "" : h.slice(0, 100);
    } catch (e) { return ""; }
  }
  var attribution = (function () {
    var saved = {};
    try { saved = JSON.parse(sessionStorage.getItem("iw_apps_attr") || "{}") || {}; } catch (e) { saved = {}; }
    var q = new URLSearchParams(location.search), fromUrl = {}, hasUtm = false;
    ATTR_KEYS.forEach(function (k) { fromUrl[k] = cleanAttr(q.get(k)); if (fromUrl[k]) hasUtm = true; });
    var savedHasUtm = ATTR_KEYS.some(function (k) { return !!cleanAttr(saved[k]); });
    if (hasUtm && !savedHasUtm) ATTR_KEYS.forEach(function (k) { saved[k] = fromUrl[k]; });
    if (!saved.referrer) saved.referrer = referrerHost();
    try { sessionStorage.setItem("iw_apps_attr", JSON.stringify(saved)); } catch (e) {}
    var out = {};
    ATTR_KEYS.concat(["referrer"]).forEach(function (k) { out[k] = cleanAttr(saved[k]); });
    return out;
  })();

  function call(payload) {
    payload.browser = browserId;
    for (var k in attribution) payload[k] = attribution[k];   // utm_* and referrer, empty strings if none
    payload.elapsed = Date.now() - loadedAt;
    // text/plain keeps this a "simple" request, so the browser sends no CORS preflight (Apps Script cannot answer one).
    return fetch(endpoint, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(payload) })
      .then(function (r) { return r.json(); });
  }
  function say(el, text, kind) { if (!el) return; el.textContent = text; el.className = "msg " + (kind || ""); }
  var ERR = { bad_email: "That email does not look right.", too_short: "Please add a little more detail.", slow_down: "Too many tries. Please wait a minute.",
              busy: "The server is busy. Please try again.", bad_request: "Something went wrong. Please reload the page." };
  function errText(res) { return (res && ERR[res.error]) || "Could not save that. Please try again in a minute."; }
  var PREVIEW_TEXT = "Preview only: this is not connected yet, so nothing was sent.";

  // ---- vote buttons (hero and join section) ----
  var lastCounts = null;
  function paintVotes() {
    var isVoted = !!votedMap()[id] || previewVoted;
    $$("[data-vote]").forEach(function (btn) {
      btn.setAttribute("aria-pressed", isVoted ? "true" : "false");
      $(".lbl-t", btn).textContent = isVoted ? "✓ Voted" : "▲ Vote for this idea";
      var n = $(".n", btn);
      if (lastCounts && lastCounts[id]) { n.hidden = false; n.textContent = lastCounts[id].votes; } else { n.hidden = true; }
    });
    $$("[data-signups]").forEach(function (el) {
      if (lastCounts && lastCounts[id] && lastCounts[id].signups > 0) {
        var s = lastCounts[id].signups;
        el.textContent = s + (s === 1 ? " early sign-up" : " early sign-ups");
      } else { el.textContent = ""; }
    });
  }
  var voteMsg = $("#vote-msg");
  document.addEventListener("click", function (ev) {
    var vbtn = ev.target.closest && ev.target.closest("[data-vote]");
    if (!vbtn) return;
    if (votedMap()[id] || previewVoted) return;          // one vote per idea per browser
    if (stub) { previewVoted = true; paintVotes(); say(voteMsg, PREVIEW_TEXT, "info"); return; }
    $$("[data-vote]").forEach(function (b) { b.disabled = true; });
    call({ action: "vote", ideaId: id }).then(function (res) {
      if (res && res.ok) {
        var v = votedMap(); v[id] = 1; store.set("iw_apps_voted", JSON.stringify(v));
        track("idea_vote", { idea_id: id, page: "idea" });
        lastCounts = res.counts || lastCounts; paintVotes(); say(voteMsg, "Thanks for your vote.", "ok");
      } else say(voteMsg, errText(res), "err");
    }).catch(function () { say(voteMsg, errText(), "err"); })
      .then(function () { $$("[data-vote]").forEach(function (b) { b.disabled = false; }); });
  });

  function load() {
    if (stub) return;
    fetch(endpoint + (endpoint.indexOf("?") < 0 ? "?" : "&") + "action=ideas")
      .then(function (r) { return r.json(); })
      .then(function (res) { if (res && res.ok) { lastCounts = res.counts; paintVotes(); } })
      .catch(function () { /* no counts: the buttons still work */ });
  }

  // ---- early sign-up ----
  var form = $("#idea-signup-form");
  if (form) form.addEventListener("submit", function (ev) {
    ev.preventDefault();
    var msg = $("#idea-su-msg"), btn = $("button[type=submit]", form);
    if (!form.checkValidity()) { form.reportValidity(); return; }
    var d = {};
    $$("input", form).forEach(function (f) { if (f.type === "radio" && !f.checked) return; if (f.name) d[f.name] = f.value; });
    if (stub) { say(msg, PREVIEW_TEXT, "info"); return; }
    btn.disabled = true; say(msg, "Sending…", "info");
    call({ action: "signup", ideaId: id, email: d.email, level: d.level || "keep_me_posted", website: d.website }).then(function (res) {
      if (res && res.ok) {
        track("idea_signup", { idea_id: id, level: d.level || "keep_me_posted", page: "idea" });
        say(msg, "You are on the list. Thank you.", "ok"); form.reset();
        lastCounts = res.counts || lastCounts; paintVotes();
      } else say(msg, errText(res), "err");
    }).catch(function () { say(msg, errText(), "err"); }).then(function () { btn.disabled = false; });
  });

  // ---- share ----
  var pageUrl = (document.querySelector('link[rel="canonical"]') || {}).href || location.href.split(/[?#]/)[0];
  var shareText = (document.querySelector('meta[property="og:title"]') || {}).content || document.title;
  $$("[data-share]").forEach(function (a) {
    var kind = a.getAttribute("data-share");
    if (kind === "x") a.href = "https://twitter.com/intent/tweet?url=" + encodeURIComponent(pageUrl) + "&text=" + encodeURIComponent(shareText);
    if (kind === "linkedin") a.href = "https://www.linkedin.com/sharing/share-offsite/?url=" + encodeURIComponent(pageUrl);
  });
  var copyBtn = $("[data-copy-link]");
  if (copyBtn) copyBtn.addEventListener("click", function () {
    var done = function () { var t = $("[data-copy-msg]"); if (t) { t.textContent = "Link copied."; setTimeout(function () { t.textContent = ""; }, 4000); } track("idea_share", { idea_id: id, method: "copy" }); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(pageUrl).then(done, function () { window.prompt("Copy this link:", pageUrl); });
    } else { window.prompt("Copy this link:", pageUrl); }
  });
  $$("[data-share]").forEach(function (a) { a.addEventListener("click", function () { track("idea_share", { idea_id: id, method: a.getAttribute("data-share") }); }); });

  paintVotes(); load();
})();
