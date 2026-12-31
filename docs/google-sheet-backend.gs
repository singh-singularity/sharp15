/**
 * Sharp15 — Google Sheet backup (prototype).
 *
 * Setup (full steps: docs/google-sheet-setup.md):
 * 1. Make a new Google Sheet.
 * 2. Extensions → Apps Script. Delete the sample code, paste this file, Save.
 * 3. Deploy → New deployment → Web app.
 *      Execute as: Me
 *      Who has access: Anyone
 * 4. Copy the Web app URL (it ends with /exec).
 *    Put it in NEXT_PUBLIC_SHEET_URL.
 *
 * Anyone with the URL can read or write a row if they know the 8-letter code.
 * Use this for a small prototype only, with test data.
 * One cell holds the whole state, so each device gets about 45,000 characters.
 */

var SHEET_NAME = 'devices';
var MAX_CHARS = 45000;
var CODE_RE = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/;

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON,
  );
}

function getSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.appendRow(['code', 'updatedAt', 'savedAt', 'state']);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function readRow_(code) {
  var sheet = getSheet_();
  var last = sheet.getLastRow();
  if (last < 2) return null;
  var values = sheet.getRange(2, 1, last - 1, 4).getValues();
  for (var i = 0; i < values.length; i += 1) {
    if (String(values[i][0]) === code) {
      return {
        row: i + 2,
        updatedAt: Number(values[i][1]),
        savedAt: String(values[i][2]),
        raw: String(values[i][3]),
      };
    }
  }
  return null;
}

/** GET ?action=read&code=XXXXXXXX */
function doGet(e) {
  try {
    var p = (e && e.parameter) || {};
    if (p.action !== 'read') return json_({ ok: false, error: 'bad-action' });
    var code = String(p.code || '').toUpperCase();
    if (!CODE_RE.test(code)) return json_({ ok: false, error: 'bad-code' });
    var row = readRow_(code);
    if (!row) return json_({ ok: false, error: 'not-found' });
    var state;
    try {
      state = JSON.parse(row.raw);
    } catch (err) {
      return json_({ ok: false, error: 'bad-state' });
    }
    return json_({
      ok: true,
      code: code,
      updatedAt: row.updatedAt,
      savedAt: row.savedAt,
      state: state,
    });
  } catch (err) {
    return json_({ ok: false, error: 'server' });
  }
}

/** POST body: { action: 'save', code, updatedAt, state } */
function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    var body;
    try {
      body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    } catch (err) {
      return json_({ ok: false, error: 'bad-json' });
    }
    if (body.action !== 'save') return json_({ ok: false, error: 'bad-action' });
    var code = String(body.code || '').toUpperCase();
    if (!CODE_RE.test(code)) return json_({ ok: false, error: 'bad-code' });
    if (typeof body.updatedAt !== 'number' || !isFinite(body.updatedAt)) {
      return json_({ ok: false, error: 'bad-time' });
    }
    if (!body.state || typeof body.state !== 'object') {
      return json_({ ok: false, error: 'bad-state' });
    }
    var text = JSON.stringify(body.state);
    if (text.length > MAX_CHARS) return json_({ ok: false, error: 'too-big' });
    var sheet = getSheet_();
    var row = readRow_(code);
    var now = new Date().toISOString();
    if (row) {
      // Never let an older copy replace a newer one.
      if (body.updatedAt < row.updatedAt) {
        return json_({ ok: true, code: code, savedAt: row.savedAt, skipped: true });
      }
      sheet.getRange(row.row, 1, 1, 4).setValues([[code, body.updatedAt, now, text]]);
    } else {
      sheet.appendRow([code, body.updatedAt, now, text]);
    }
    return json_({ ok: true, code: code, savedAt: now });
  } catch (err) {
    return json_({ ok: false, error: 'server' });
  } finally {
    try {
      lock.releaseLock();
    } catch (err) {
      // ignore
    }
  }
}
