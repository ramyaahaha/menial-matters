// Backend for the notes. It keeps every note in a Google Sheet.
var SHEET_NAME = 'Notes';
var MAX_NAME = 40;
var MAX_NOTE = 600;
var MAX_PER_MINUTE = 20;   // across the whole site, to slow down spam

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.appendRow(['When', 'Entry', 'Name', 'Note', 'Hide? (type x)']);
  }
  return sh;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// Stops text like =1+1 from being treated as a spreadsheet formula
function clean_(s, max) {
  s = String(s || '').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, max);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

// Read the notes for one entry
function doGet(e) {
  var post = String((e && e.parameter && e.parameter.post) || '');
  var rows = sheet_().getDataRange().getValues().slice(1);
  var notes = [];
  rows.forEach(function (r) {
    if (r[1] === post && !String(r[4]).trim() && r[3]) {
      notes.push({ when: new Date(r[0]).toISOString(), name: r[2] || 'Anonymous', note: String(r[3]) });
    }
  });
  return json_({ notes: notes });
}

// Add a note
function doPost(e) {
  var d;
  try { d = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'bad request' }); }
  if (d.website) return json_({ ok: true });            // bots fill in the hidden field, people never see it
  var post = clean_(d.post, 200), name = clean_(d.name, MAX_NAME), note = clean_(d.note, MAX_NOTE);
  if (!post || !note) return json_({ ok: false, error: 'empty' });

  var cache = CacheService.getScriptCache();
  var count = Number(cache.get('count') || 0);
  if (count >= MAX_PER_MINUTE) return json_({ ok: false, error: 'busy' });
  cache.put('count', String(count + 1), 60);

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try { sheet_().appendRow([new Date(), post, name, note, '']); }
  finally { lock.releaseLock(); }
  return json_({ ok: true });
}
