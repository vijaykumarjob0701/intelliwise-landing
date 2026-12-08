// Local test server for backend/apps-script/Code.gs. Not deployed.
// It runs the real Code.gs against an in-memory fake of the Apps Script services
// (SpreadsheetApp, PropertiesService, CacheService, LockService, ContentService, Utilities).
//   node backend/dev-server.js          -> http://localhost:8787/exec
const http = require('http'), fs = require('fs'), path = require('path'), vm = require('vm');

const store = {};                         // sheet name -> array of rows
const props = {}, cache = {};
function makeSheet(name) {
  store[name] = store[name] || [];
  const rows = store[name];
  return {
    getLastRow: () => rows.length,
    getLastColumn: () => (rows[0] || []).length,
    appendRow: r => { rows.push(r); },
    setFrozenRows() {},
    getRange: (r, c, nr = 1, nc = 1) => ({
      getValues: () => rows.slice(r - 1, r - 1 + nr).map(x => x.slice(c - 1, c - 1 + nc)),
      getValue: () => (rows[r - 1] || [])[c - 1],
      setValue: v => { rows[r - 1][c - 1] = v; },
      clearContent: () => { rows[r - 1][c - 1] = ''; },
    }),
    deleteRow: r => { rows.splice(r - 1, 1); },
  };
}
const ss = {
  getId: () => 'dev', getUrl: () => 'dev://sheet',
  getSheetByName: n => (n in store ? makeSheet(n) : null),
  insertSheet: n => makeSheet(n),
  getSheets: () => Object.keys(store).map(makeSheet),
  deleteSheet() {},
};
const ctx = {
  console, Logger: { log: console.log }, Date, Math, JSON, String, Number, Object,
  SpreadsheetApp: { create: () => ss, openById: () => ss },
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; } }) },
  CacheService: { getScriptCache: () => ({ get: k => cache[k] || null, put: (k, v) => { cache[k] = v; } }) },
  LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
  Utilities: { getUuid: () => require('crypto').randomUUID() },
  ContentService: { MimeType: { JSON: 'json' }, createTextOutput: s => ({ s, setMimeType() { return this; }, getContent() { return s; } }) },
};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, 'apps-script', 'Code.gs'), 'utf8'), ctx);
ctx.setup();

http.createServer((req, res) => {
  const cors = { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' };
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/dump') { res.writeHead(200, cors); return res.end(JSON.stringify(store, null, 1)); }
  if (url.pathname !== '/exec') { res.writeHead(404, cors); return res.end('{}'); }
  if (req.method === 'GET') {
    const out = ctx.doGet({ parameter: Object.fromEntries(url.searchParams) });
    res.writeHead(200, cors); return res.end(out.getContent());
  }
  let data = ''; req.on('data', c => data += c);
  req.on('end', () => {
    const out = ctx.doPost({ postData: { contents: data } });
    res.writeHead(200, cors); res.end(out.getContent());
  });
}).listen(8787, () => console.log('dev backend on http://localhost:8787/exec'));
