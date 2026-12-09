/**
 * The Intelliwise Apps page: backend for ideas, votes and early sign-ups.
 *
 * Runs as a Google Apps Script web app. Data lives in a Google Sheet that only you can open.
 * No paid service, no login for visitors.
 *
 * Setup is in README.md (about 5 minutes). Short version:
 *   1. script.google.com -> New project -> paste this file.
 *   2. Run setup() once and allow access. It creates the sheet and the 5 starter ideas.
 *   3. Deploy -> New deployment -> Web app -> Execute as: Me, Who has access: Anyone.
 *   4. Copy the /exec URL into apps/index.html (IW_APPS.endpoint).
 */

var SEED_IDEAS = [
  // id must match the data-idea attribute of the card in apps/index.html
  { id: 'prompt-gym',      title: 'Prompt Gym',      pitch: 'Short daily prompt-writing drills. You write a prompt, run it, and see how it scored against a clear rubric.' },
  { id: 'rag-debugger',    title: 'RAG Debugger',    pitch: 'Load your documents and a question. See which chunks were found, which were missed, and why the answer went wrong.' },
  { id: 'agent-stepper',   title: 'Agent Stepper',   pitch: 'Watch an AI agent loop one step at a time: the plan, each tool call, the cost, and where it fails.' },
  { id: 'travel-agent',    title: 'Travel Agent',    pitch: 'It first builds your travel personality from a short profile and an optional quiz. Then it suggests trips and plans that fit you, with a day-by-day timeline.' }
];

var LEVELS = ['would_use', 'would_use_regularly', 'keep_me_posted'];
// Old name from before the "I'd use it regularly" wording. Accepted and stored as the new name.
var LEVEL_ALIASES = { would_pay: 'would_use_regularly' };
// Where the visitor came from: the utm_* tags on the link they clicked, plus the site that linked to us.
// These are always added at the END of a row, so existing columns keep their positions.
var ATTR_FIELDS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'referrer'];
var SHEETS = {
  Ideas:   ['id', 'title', 'pitch', 'status', 'source', 'submitted_at', 'contact'].concat(ATTR_FIELDS),
  Votes:   ['time', 'idea_id', 'browser'].concat(ATTR_FIELDS),
  Signups: ['time', 'email', 'idea_id', 'level'].concat(ATTR_FIELDS),
  Log:     ['time', 'event']
};
var MAX_WRITES_PER_MINUTE = 40;       // whole site, spam brake
var MAX_WRITES_PER_BROWSER_PER_HOUR = 30;

/* ---------- one-time setup ---------- */

function setup() {
  var props = PropertiesService.getScriptProperties();
  var ss = SpreadsheetApp.openById(props.getProperty('SHEET_ID') || SpreadsheetApp.create('Intelliwise Apps: ideas, votes, sign-ups').getId());
  props.setProperty('SHEET_ID', ss.getId());
  Object.keys(SHEETS).forEach(function (name) {
    var sh = ss.getSheetByName(name) || ss.insertSheet(name);
    if (sh.getLastRow() === 0) {
      sh.appendRow(SHEETS[name]);
      sh.setFrozenRows(1);
    }
  });
  ensureHeaders(ss);
  var first = ss.getSheetByName('Sheet1');
  if (first && ss.getSheets().length > 1) ss.deleteSheet(first);
  var ideas = ss.getSheetByName('Ideas');
  var have = ideas.getLastRow() > 1 ? ideas.getRange(2, 1, ideas.getLastRow() - 1, 1).getValues().map(function (r) { return r[0]; }) : [];
  SEED_IDEAS.forEach(function (i) {
    if (have.indexOf(i.id) < 0) ideas.appendRow([i.id, i.title, i.pitch, 'approved', 'seed', new Date(), '']);
  });
  Logger.log('Sheet ready: ' + ss.getUrl());
}

/* ---------- web app entry points ---------- */

// GET ?action=ideas  ->  { ok, counts: {id: {votes, signups}}, ideas: [approved visitor ideas] }
function doGet(e) {
  var action = (e && e.parameter && e.parameter.action) || 'ideas';
  if (action !== 'ideas') return out({ ok: false, error: 'unknown_action' });
  return out(readPublic());
}

// POST (text/plain JSON)  { action: 'vote' | 'submit' | 'signup' | 'remove', ... }
function doPost(e) {
  var body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return out({ ok: false, error: 'bad_json' }); }

  // Honeypot: real people leave this empty. Say "ok" so bots learn nothing.
  if (body.website) return out({ ok: true });
  // Form filled in under 2 seconds after the page opened: almost certainly a bot.
  if (typeof body.elapsed === 'number' && body.elapsed < 2000) return out({ ok: true });

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return out({ ok: false, error: 'busy' });
  try {
    ensureHeaders();   // adds the utm_*/referrer header names to existing sheets if they are missing
    if (!allowWrite(String(body.browser || ''))) return out({ ok: false, error: 'slow_down' });
    switch (body.action) {
      case 'vote':   return out(vote(body));
      case 'submit': return out(submitIdea(body));
      case 'signup': return out(signup(body));
      case 'remove': return out(removeEmail(body));
      default:       return out({ ok: false, error: 'unknown_action' });
    }
  } finally {
    lock.releaseLock();
  }
}

/* ---------- actions ---------- */

function vote(b) {
  var ideaId = cleanId(b.ideaId), browser = cleanId(b.browser);
  if (!ideaId || !browser || !ideaExists(ideaId)) return { ok: false, error: 'bad_request' };
  var sh = sheet('Votes');
  // One vote per idea per browser. Not bullet-proof (someone can clear their storage),
  // but it stops casual double voting. Review the Votes sheet if a count looks odd.
  var rows = sh.getLastRow() > 1 ? sh.getRange(2, 2, sh.getLastRow() - 1, 2).getValues() : [];
  for (var i = 0; i < rows.length; i++) if (rows[i][0] === ideaId && rows[i][1] === browser) return readPublic({ already: true });
  sh.appendRow([new Date(), ideaId, browser].concat(attrRow(sh, 'Votes', b)));
  return readPublic();
}

function submitIdea(b) {
  var title = clean(b.title, 80), pitch = clean(b.pitch, 300);
  if (title.length < 3 || pitch.length < 10) return { ok: false, error: 'too_short' };
  var contact = clean(b.email, 120);
  if (contact && !validEmail(contact)) return { ok: false, error: 'bad_email' };
  var id = 'v-' + Utilities.getUuid().slice(0, 8);
  // Visitor ideas wait for you to review them. Change status to "approved" in the Ideas sheet to show one on the page.
  var ideasSh = sheet('Ideas');
  ideasSh.appendRow([id, title, pitch, 'pending', 'visitor', new Date(), contact].concat(attrRow(ideasSh, 'Ideas', b)));
  return { ok: true, pending: true };
}

function signup(b) {
  var email = clean(b.email, 120).toLowerCase();
  var ideaId = cleanId(b.ideaId) || 'any';
  var wanted = LEVEL_ALIASES[b.level] || b.level;
  var level = LEVELS.indexOf(wanted) >= 0 ? wanted : 'keep_me_posted';
  if (!validEmail(email)) return { ok: false, error: 'bad_email' };
  if (ideaId !== 'any' && !ideaExists(ideaId)) return { ok: false, error: 'bad_request' };
  var sh = sheet('Signups');
  var rows = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 4).getValues() : [];
  for (var i = 0; i < rows.length; i++) {
    if (rows[i][1] === email && rows[i][2] === ideaId) {            // same email + idea: update, do not double count
      sh.getRange(i + 2, 1).setValue(new Date());
      sh.getRange(i + 2, 4).setValue(level);
      fillEmptyAttr(sh, i + 2, b);   // keep the first known source; only fill blanks
      return readPublic({ updated: true });
    }
  }
  sh.appendRow([new Date(), email, ideaId, level].concat(attrRow(sh, 'Signups', b)));
  return readPublic();
}

function removeEmail(b) {
  var email = clean(b.email, 120).toLowerCase();
  if (!validEmail(email)) return { ok: false, error: 'bad_email' };
  var sh = sheet('Signups');
  for (var r = sh.getLastRow(); r >= 2; r--) if (sh.getRange(r, 2).getValue() === email) sh.deleteRow(r);
  var ideas = sheet('Ideas');
  for (var q = ideas.getLastRow(); q >= 2; q--) if (String(ideas.getRange(q, 7).getValue()).toLowerCase() === email) ideas.getRange(q, 7).clearContent();
  return { ok: true };
}

/* ---------- reading ---------- */

function readPublic(extra) {
  var counts = {}, visitorIdeas = [];
  var ideas = tableRows('Ideas');
  ideas.forEach(function (r) {
    if (r[3] !== 'approved') return;
    counts[r[0]] = { votes: 0, signups: 0 };
    if (r[4] === 'visitor') visitorIdeas.push({ id: r[0], title: r[1], pitch: r[2] });
  });
  tableRows('Votes').forEach(function (r) { if (counts[r[1]]) counts[r[1]].votes++; });
  tableRows('Signups').forEach(function (r) { if (counts[r[2]]) counts[r[2]].signups++; });
  var res = { ok: true, counts: counts, ideas: visitorIdeas };
  if (extra) for (var k in extra) res[k] = extra[k];
  return res;
}

/* ---------- helpers ---------- */

function sheet(name) {
  var id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  if (!id) throw new Error('Run setup() first.');
  return SpreadsheetApp.openById(id).getSheetByName(name);
}
function tableRows(name) {
  var sh = sheet(name);
  return sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).getValues() : [];
}
function ideaExists(id) {
  return tableRows('Ideas').some(function (r) { return r[0] === id && r[3] === 'approved'; });
}
function allowWrite(browser) {
  var cache = CacheService.getScriptCache();
  var minute = 'w:' + Math.floor(Date.now() / 60000);
  var n = Number(cache.get(minute) || 0);
  if (n >= MAX_WRITES_PER_MINUTE) return false;
  cache.put(minute, String(n + 1), 120);
  if (browser) {
    var key = 'b:' + browser.slice(0, 40) + ':' + Math.floor(Date.now() / 3600000);
    var m = Number(cache.get(key) || 0);
    if (m >= MAX_WRITES_PER_BROWSER_PER_HOUR) return false;
    cache.put(key, String(m + 1), 3700);
  }
  return true;
}
// Adds any header names from SHEETS that are missing from a sheet's header row, to the right of the last used column.
// Never moves, renames or deletes existing headers or data, so it is safe to run on the live sheet.
function ensureHeaders(ss) {
  ss = ss || SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('SHEET_ID'));
  Object.keys(SHEETS).forEach(function (name) {
    var sh = ss.getSheetByName(name);
    if (!sh || sh.getLastRow() === 0) return;
    var width = Math.max(sh.getLastColumn(), 1);
    var have = sh.getRange(1, 1, 1, width).getValues()[0].map(function (h) { return String(h).trim(); });
    while (have.length && have[have.length - 1] === '') have.pop();
    SHEETS[name].forEach(function (h) {
      if (have.indexOf(h) < 0) { have.push(h); sh.getRange(1, have.length).setValue(h); }
    });
  });
}

/* ---------- where the visitor came from (utm_* and referrer) ---------- */

function attrValues(b) {
  return ATTR_FIELDS.map(function (k) { return k === 'referrer' ? cleanHost(b.referrer) : clean(b[k], 100); });
}
// Column number (1-based) of each attribution header in this sheet, found by name. 0 = header missing.
function attrCols(sh) {
  var have = sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), 1)).getValues()[0].map(function (h) { return String(h).trim(); });
  return ATTR_FIELDS.map(function (k) { return have.indexOf(k) + 1; });
}
// For appendRow: the tail of the new row, starting right after the sheet's fixed leading columns,
// so each value lands under its own header (by name), even if someone added or moved columns by hand.
function attrRow(sh, name, b) {
  var cols = attrCols(sh), vals = attrValues(b), width = Math.max.apply(null, cols);
  var fixed = SHEETS[name].length - ATTR_FIELDS.length;
  var row = [];
  for (var c = fixed + 1; c <= width; c++) {
    var i = cols.indexOf(c);
    row.push(i >= 0 ? vals[i] : '');
  }
  return row;
}
function fillEmptyAttr(sh, rowNumber, b) {
  var cols = attrCols(sh), vals = attrValues(b);
  cols.forEach(function (c, i) {
    if (!c || !vals[i]) return;
    var cell = sh.getRange(rowNumber, c);
    if (String(cell.getValue()) === '') cell.setValue(vals[i]);
  });
}
function cleanHost(s) {
  var t = String(s == null ? '' : s).trim().toLowerCase();
  t = t.replace(/^[a-z]+:\/\//, '').split(/[\/?#]/)[0].replace(/:\d+$/, '');
  return /^[a-z0-9.-]{1,100}$/.test(t) ? t : '';
}

function clean(s, max) {
  var t = String(s == null ? '' : s).replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
  return /^[=+\-@]/.test(t) ? "'" + t : t;   // a cell that starts with = would run as a formula in Sheets
}
function cleanId(s) { s = String(s == null ? '' : s); return /^[A-Za-z0-9_-]{1,48}$/.test(s) ? s : ''; }
function validEmail(s) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s) && s.length <= 120; }
function out(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }
