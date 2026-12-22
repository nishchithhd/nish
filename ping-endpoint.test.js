const fs = require("fs"), vm = require("vm");
const SRC = fs.readFileSync(__dirname + "/../ping/Code.gs", "utf8");

function load(opts = {}) {
  const mails = [];
  const props = {};
  const sandbox = {
    console, Date, Math, String, Number, JSON, RegExp,
    MailApp: { sendEmail: (m) => { if (opts.mailThrows) throw new Error("quota"); mails.push(m); } },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = v; } }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    ContentService: {
      MimeType: { JSON: "application/json" },
      createTextOutput: (s) => ({ s, setMimeType() { return this; } }),
    },
  };
  vm.createContext(sandbox);
  vm.runInContext(SRC, sandbox);
  return { g: sandbox, mails, props };
}

let pass = 0, fail = 0;
function check(name, cond, extra) { if (cond) { pass++; console.log("PASS " + name); } else { fail++; console.log("FAIL " + name + (extra ? " :: " + extra : "")); } }

// 1. a good ping sends exactly one mail with the tag, thread and id, and no text
{
  const { g, mails } = load();
  const out = JSON.parse(g.doPost({ postData: { contents: JSON.stringify({ t: "work", m: "mabc123def" }) } }).s);
  check("good ping returns ok", out.ok === true, JSON.stringify(out));
  check("one mail sent", mails.length === 1, "n=" + mails.length);
  check("mails the owner", mails[0] && mails[0].to === "nishchithh.d@gmail.com", mails[0] && mails[0].to);
  check("subject carries tag + thread + id", mails[0] && mails[0].subject === "[NWH-PING] work mabc123def", mails[0] && mails[0].subject);
  check("body has thread and id only", mails[0] && /^thread: work\nmessage: mabc123def\n/.test(mails[0].body), mails[0] && JSON.stringify(mails[0].body.slice(0, 60)));
}

// 2. junk thread or message id never sends mail (and never reaches a mail header)
{
  const { g, mails } = load();
  const cases = [{ t: "", m: "mabc123def" }, { t: "a\r\nBcc: x@y.z", m: "mabc123def" }, { t: "work", m: "x" }, { t: "work", m: "has space" }];
  cases.forEach((c, i) => {
    const out = JSON.parse(g.doPost({ postData: { contents: JSON.stringify(c) } }).s);
    check("bad input " + i + " refused", out.ok === false, JSON.stringify(out));
  });
  check("no mail for any bad input", mails.length === 0, "n=" + mails.length);
}

// 3. broken JSON does not crash
{
  const { g, mails } = load();
  const out = JSON.parse(g.doPost({ postData: { contents: "not json" } }).s);
  check("broken body refused cleanly", out.ok === false && mails.length === 0);
}

// 4. the per-minute cap holds at 20
{
  const { g, mails } = load();
  let ok = 0;
  for (let i = 0; i < 25; i++) {
    const out = JSON.parse(g.doPost({ postData: { contents: JSON.stringify({ t: "work", m: "mabc123de" + i }) } }).s);
    if (out.ok) ok++;
  }
  check("cap stops at 20 in a minute", ok === 20 && mails.length === 20, "ok=" + ok + " mails=" + mails.length);
}

// 5. mail failure is reported, not thrown
{
  const { g } = load({ mailThrows: true });
  const out = JSON.parse(g.doPost({ postData: { contents: JSON.stringify({ t: "work", m: "mabc123def" }) } }).s);
  check("mail failure returns ok:false", out.ok === false && out.why === "mail", JSON.stringify(out));
}

// 6. the GET fallback works for the same inputs
{
  const { g, mails } = load();
  const out = JSON.parse(g.doGet({ parameter: { t: "work", m: "mabc123def" } }).s);
  check("GET path sends one mail", out.ok === true && mails.length === 1);
  const none = JSON.parse(g.doGet({ parameter: {} }).s);
  check("GET with no params sends nothing", none.ok === false && mails.length === 1);
}

console.log("\n" + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
