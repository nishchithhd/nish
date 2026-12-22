const fs = require("fs");
const vm = require("vm");

const SRC = fs.readFileSync(__dirname + "/../relay.js", "utf8");

function load(cfg, fetchImpl) {
  const calls = [];
  const sandbox = {
    document: { createElement: () => ({ getContext: () => null }) },
    Promise, Date, Math, String, Number, JSON, encodeURIComponent, console,
    setTimeout, clearTimeout,
  };
  sandbox.window = sandbox;
  sandbox.fetch = (url, opts) => {
    calls.push({ url: String(url), opts: opts || {}, at: Date.now() });
    return fetchImpl(String(url), opts || {});
  };
  sandbox.NWH_RELAY = cfg;
  vm.createContext(sandbox);
  vm.runInContext(SRC, sandbox);
  return { relay: sandbox.NWHRelay, calls };
}

const baseCfg = { projectId: "nwh-relay", apiKey: "k", pollMs: 1200, giveUpMs: 75000 };
let pass = 0, fail = 0;
function check(name, cond, extra) {
  if (cond) { pass++; console.log("PASS " + name); }
  else { fail++; console.log("FAIL " + name + (extra ? " :: " + extra : "")); }
}

(async function () {
  // 1. ping fires once, carries only thread + message id, never the text
  {
    const hang = new Promise(() => {});
    const { relay, calls } = load({ ...baseCfg, pingUrl: "https://endpoint.test/exec" }, (url) => {
      if (url.includes("firestore")) return Promise.resolve({ ok: true });
      return hang; // ping never settles: proves send does not wait for it
    });
    const t0 = Date.now();
    const id = await relay.send("work", "secret words here");
    const elapsed = Date.now() - t0;
    const pings = calls.filter((c) => c.url.startsWith("https://endpoint.test"));
    check("send resolves while ping is still open", elapsed < 50, "elapsed=" + elapsed);
    check("exactly one ping", pings.length === 1, "n=" + pings.length);
    check("ping uses POST", pings[0] && pings[0].opts.method === "POST");
    check("ping is no-cors", pings[0] && pings[0].opts.mode === "no-cors");
    check("ping keepalive", pings[0] && pings[0].opts.keepalive === true);
    const body = pings[0] ? JSON.parse(pings[0].opts.body) : {};
    check("body keys are t and m only", JSON.stringify(Object.keys(body).sort()) === '["m","t"]', JSON.stringify(body));
    check("body carries the thread", body.t === "work", String(body.t));
    check("body carries the message id", body.m === id, String(body.m));
    check("message text never in the ping", !JSON.stringify(pings[0] || {}).includes("secret words"));
  }

  // 2. a ping that rejects does not fail the send
  {
    const { relay } = load({ ...baseCfg, pingUrl: "https://endpoint.test/exec" }, (url) => {
      if (url.includes("firestore")) return Promise.resolve({ ok: true });
      return Promise.reject(new Error("network down"));
    });
    let threw = null;
    let id = null;
    try { id = await relay.send("work", "hello"); } catch (e) { threw = e; }
    check("rejected ping leaves send resolved", !threw && typeof id === "string", String(threw));
  }

  // 3. a ping that throws synchronously does not fail the send
  {
    const { relay } = load({ ...baseCfg, pingUrl: "https://endpoint.test/exec" }, (url) => {
      if (url.includes("firestore")) return Promise.resolve({ ok: true });
      throw new Error("fetch blew up");
    });
    let threw = null;
    try { await relay.send("work", "hello"); } catch (e) { threw = e; }
    check("throwing ping leaves send resolved", !threw, String(threw));
  }

  // 4. no pingUrl means no ping at all (feature off is the default)
  {
    const { relay, calls } = load(baseCfg, () => Promise.resolve({ ok: true }));
    await relay.send("work", "hello");
    check("empty pingUrl sends nothing extra", calls.length === 1, "calls=" + calls.length);
  }

  // 5. a failed Firestore write still rejects, and sends no ping
  {
    const { relay, calls } = load({ ...baseCfg, pingUrl: "https://endpoint.test/exec" }, () => Promise.resolve({ ok: false, status: 403 }));
    let threw = null;
    try { await relay.send("work", "hello"); } catch (e) { threw = e; }
    check("failed write still rejects", !!threw);
    check("no ping when the write failed", calls.length === 1, "calls=" + calls.length);
  }

  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})();
