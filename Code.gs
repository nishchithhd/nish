/**
 * NWH ping.
 *
 * The hub page calls this the moment a message is written. It sends one short
 * email to the owner's inbox, and that email is what wakes the relay in
 * seconds instead of at the next five-minute check.
 *
 * Nothing he typed passes through here. The request carries the thread name
 * and the message id only; the relay reads the message itself from Firestore.
 * So no message text ever arrives as an email, and nothing here can be read
 * as an instruction.
 *
 * Deploy: Deploy > New deployment > Web app, Execute as "Me",
 * Who has access "Anyone". Paste the /exec URL into relay-config.js.
 */

var TO = "nishchithh.d@gmail.com";
var TAG = "[NWH-PING]";
var PER_MINUTE = 20;                        /* a flood stop, not a rate plan */
var THREAD = /^[a-z0-9_-]{1,40}$/;
var MESSAGE = /^[a-z0-9]{6,40}$/;

function doPost(e) {
  var data;
  try {
    data = JSON.parse((e && e.postData && e.postData.contents) || "{}");
  } catch (err) {
    return reply(false, "body");
  }
  return handle(data.t, data.m);
}

function doGet(e) {
  var p = (e && e.parameter) || {};
  return handle(p.t, p.m);
}

function handle(t, m) {
  var thread = String(t || "");
  var id = String(m || "");
  if (!THREAD.test(thread)) return reply(false, "thread");
  if (!MESSAGE.test(id)) return reply(false, "message");
  if (!underLimit()) return reply(false, "limit");
  try {
    MailApp.sendEmail({
      to: TO,
      subject: TAG + " " + thread + " " + id,
      body: "thread: " + thread + "\nmessage: " + id +
            "\ntime: " + new Date().toISOString() +
            "\n\nSent by the hub page because a message was written there. Nothing else is in this mail."
    });
  } catch (err) {
    return reply(false, "mail");
  }
  return reply(true, "sent");
}

/* One email per written message. If something hammers the URL, the extra
   calls stop at 20 a minute rather than filling his inbox. */
function underLimit() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(2000)) return false;
  try {
    var props = PropertiesService.getScriptProperties();
    var start = Number(props.getProperty("start") || 0);
    var count = Number(props.getProperty("count") || 0);
    var now = Date.now();
    if (!start || now - start > 60000) { start = now; count = 0; }
    count += 1;
    props.setProperty("start", String(start));
    props.setProperty("count", String(count));
    return count <= PER_MINUTE;
  } finally {
    lock.releaseLock();
  }
}

function reply(ok, why) {
  return ContentService.createTextOutput(JSON.stringify({ ok: ok, why: why }))
    .setMimeType(ContentService.MimeType.JSON);
}
