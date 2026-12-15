// Usage : npm run build, npx vite preview --port 4178, puis node scripts/parcours-navigateur.mjs <dossier des captures>
// Drives the built Mercato in headless Edge through the DevTools protocol: real clicks, screenshots, console errors.
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const OUT = process.argv[2];
const URL = "http://localhost:4178/";
const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const profile = mkdtempSync(join(tmpdir(), "fp-edge-"));
const edge = spawn(
  EDGE,
  [
    "--headless=new",
    "--remote-debugging-port=9333",
    `--user-data-dir=${profile}`,
    "--window-size=1600,1000",
    "--no-first-run",
    "about:blank",
  ],
  { stdio: "ignore" },
);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let targets;
for (let i = 0; i < 40; i++) {
  try {
    targets = await (await fetch("http://127.0.0.1:9333/json")).json();
    if (targets.some((t) => t.type === "page")) break;
  } catch {
    // Edge is still starting: try again.
  }
  await sleep(250);
}
const page = targets.find((t) => t.type === "page");
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const pending = new Map();
const errors = [];
ws.onmessage = (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg);
    pending.delete(msg.id);
  }
  if (msg.method === "Runtime.exceptionThrown")
    errors.push(msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text);
  if (
    msg.method === "Runtime.consoleAPICalled" &&
    (msg.params.type === "error" || msg.params.type === "warning")
  )
    errors.push(msg.params.args.map((a) => a.value ?? a.description).join(" "));
};
const send = (method, params = {}) =>
  new Promise((resolve) => {
    id += 1;
    pending.set(id, resolve);
    ws.send(JSON.stringify({ id, method, params }));
  });
const evaluate = async (expression) => {
  const res = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (res.result?.exceptionDetails) throw new Error(res.result.exceptionDetails.exception?.description);
  return res.result?.result?.value;
};
const shot = async (name) => {
  const res = await send("Page.captureScreenshot", { format: "png" });
  writeFileSync(join(OUT, `${name}.png`), Buffer.from(res.result.data, "base64"));
};
await send("Runtime.enable");
await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", {
  width: 1600,
  height: 1000,
  deviceScaleFactor: 1,
  mobile: false,
});

const HELPERS = `
window.__btn = (text, exact) => [...document.querySelectorAll("button")].find(b => !b.disabled && (exact ? b.textContent.trim() === text : b.textContent.includes(text)));
window.__click = (text, exact) => { const b = __btn(text, exact); if (!b) return false; b.click(); return true; };
window.__set = (el, value) => { const proto = el.tagName === "SELECT" ? HTMLSelectElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, "value").set.call(el, String(value)); el.dispatchEvent(new Event(el.tagName === "SELECT" ? "change" : "input", { bubbles: true })); };
window.__save = () => JSON.parse(localStorage.getItem("mercato.partie"));
`;
const go = async () => {
  await send("Page.navigate", { url: URL });
  await sleep(1200);
  await evaluate(HELPERS);
};
const click = async (text, exact = false) => {
  const ok = await evaluate(`__click(${JSON.stringify(text)}, ${exact})`);
  await sleep(150);
  return ok;
};
const log = (...a) => console.log(...a);

// ---------------------------------------------------------------- setup screen
await go();
await evaluate(`localStorage.clear()`);
await go();
await click("Ajouter un joueur");
await evaluate(
  `[...document.querySelectorAll('input[aria-label^="Nom du joueur"]')].forEach((el, i) => __set(el, ["Zidane", "Mbappé", "Henry"][i]))`,
);
await sleep(200);
await shot("01-accueil");
await click("Coup d'envoi");
await sleep(500);
await shot("02-debut");

// ---------------------------------------------------------------- real turns with animations
const step = async () => {
  if (await click("OK", true)) return "carte";
  if (await click("Acheter")) return "achat";
  if (await evaluate(`!!__btn("Passer", true)`)) {
    // bid once in three, otherwise pass
    if (Math.random() < 0.35 && (await click("Miser", true))) return "mise";
    await click("Passer", true);
    return "passe";
  }
  if (await click("Lancer les dés")) return "lancer";
  if (await click("Relancer")) return "relancer";
  if (await click("Fin de tour")) return "fin";
  if (await evaluate(`!!__btn("accepte")`)) {
    await click("accepte");
    return "accepte";
  }
  if (await evaluate(`!!__btn("Déclarer faillite")`)) {
    await click("Déclarer faillite");
    await click("Oui, faillite");
    return "faillite";
  }
  return null;
};
const counts = {};
for (let i = 0; i < 40; i++) {
  const what = await step();
  counts[what] = (counts[what] ?? 0) + 1;
  await sleep(what === "lancer" || what === "relancer" ? 2600 : 250);
  if (i === 6) await shot("03-animation");
}
log("tours animés", JSON.stringify(counts));
await shot("04-milieu");

// fast mode for the rest
await evaluate(
  `[...document.querySelectorAll("label")].find(l => l.textContent.includes("Vitesse rapide")).querySelector("input").click()`,
);
for (let i = 0; i < 120; i++) {
  const what = await step();
  counts[what] = (counts[what] ?? 0) + 1;
  if (!what) break;
}
log("tours rapides", JSON.stringify(counts));
await shot("05-apres-160-actions");

// ---------------------------------------------------------------- scripted scenario on a prepared state
const prepare = async (fn) => {
  await evaluate(
    `(() => { const s = __save(); (${fn})(s); localStorage.setItem("mercato.partie", JSON.stringify(s)); })()`,
  );
  await go();
  await click("Reprendre la partie");
  await sleep(400);
};
await prepare(`(s) => {
  s.offer = null; s.obligations = []; s.resume = null; s.phase = { t: "roll" }; s.active = 0; s.pendingAuction = undefined;
  s.players.forEach(p => { p.bankrupt = false; p.cash = 3000; p.inJail = false; p.position = 0; });
  s.holdings.forEach(h => { h.owner = null; h.level = 0; h.mortgaged = false; h.shares = {}; });
  s.stock = { centres: 32, stadiums: 12 };
  [37, 39].forEach(i => s.holdings[i].owner = 0);
  [31, 32, 34].forEach(i => s.holdings[i].owner = 1);
  [5, 15].forEach(i => s.holdings[i].owner = 2);
  s.loans = [];
}`);
await click("Propriétés");
await sleep(300);
for (let i = 0; i < 10; i++) {
  await evaluate(
    `(() => { const b = [...document.querySelectorAll("[role=dialog] button")].filter(b => !b.disabled && /^\\+ (Centre|Stade NG)/.test(b.textContent.trim())); b[0]?.click(); })()`,
  );
  await sleep(120);
}
await shot("06-constructions");
const levels = await evaluate(`[__save().holdings[37].level, __save().holdings[39].level, __save().stock]`);
log("niveaux La Liga", JSON.stringify(levels));
await evaluate(`document.querySelector('[aria-label="Fermer"]').click()`);

// trade: player 0 gives 200 M€ for Bernabéu
await click("Échange");
await sleep(300);
await evaluate(
  `(() => { const d = document.querySelector("[role=dialog]"); __set(d.querySelector("select"), 2); })()`,
);
await sleep(200);
await evaluate(
  `(() => { const d = document.querySelector("[role=dialog]"); const inputs = d.querySelectorAll('input[type=number]'); __set(inputs[0], 200); const box = [...d.querySelectorAll("label")].find(l => l.textContent.includes("Santiago")); box.querySelector("input").click(); })()`,
);
await sleep(200);
await shot("07-echange");
await click("Proposer à");
await sleep(200);
await shot("08-proposition");
await click("accepte");
log("Bernabéu à", await evaluate(`__save().holdings[5].owner`));

// loan: player 0 lends 300 at 10 % over 3 turns to player 1
await click("Prêts");
await sleep(300);
await evaluate(
  `(() => { const d = document.querySelector("[role=dialog]"); __set(d.querySelector("select"), 1); const n = d.querySelectorAll('input[type=number]'); __set(n[0], 300); __set(n[1], 10); __set(n[2], 3); })()`,
);
await sleep(200);
await shot("09-pret");
await click("Proposer à");
await click("accepte");
log("prêts", JSON.stringify(await evaluate(`__save().loans`)));

// shares: player 0 sells 30 % of Real Madrid to player 1 for 150
await click("Parts");
await sleep(300);
await evaluate(
  `(() => { const d = document.querySelector("[role=dialog]"); const sel = d.querySelectorAll("select"); __set(sel[0], 39); })()`,
);
await sleep(200);
await evaluate(
  `(() => { const d = document.querySelector("[role=dialog]"); const sel = d.querySelectorAll("select"); __set(sel[2], 1); const n = d.querySelectorAll('input[type=number]'); __set(n[0], 30); __set(n[1], 150); })()`,
);
await sleep(200);
await shot("10-parts");
await click("Proposer à");
await click("accepte");
log("parts du Real", JSON.stringify(await evaluate(`__save().holdings[39].shares`)));

// player 2 owes the Real Madrid rent (SNG, 2000, 30 % to player 1) with only 500: debt mode
await prepare(`(s) => { s.active = 2; s.players[2].position = 39; s.players[2].cash = 500; s.holdings[5].owner = 2;
  s.resume = { t: "end" }; s.phase = { t: "debt" };
  s.obligations = [{ from: 2, splits: [{ to: 0, amount: 1400 }, { to: 1, amount: 600 }], reason: "loyer de Real Madrid (2 000 M€)", creditor: 0, rent: true }]; }`);
await shot("11-dette");
log("phase après loyer", JSON.stringify(await evaluate(`[__save().phase, __save().obligations]`)));
await click("Mes propriétés");
await sleep(300);
await evaluate(
  `(() => { const b = [...document.querySelectorAll("[role=dialog] button")].find(b => !b.disabled && b.textContent.includes("Hypothéquer")); b?.click(); })()`,
);
await sleep(300);
await evaluate(`document.querySelector('[aria-label="Fermer"]')?.click()`);
await shot("12-apres-hypotheque");
await click("Déclarer faillite");
await click("Oui, faillite");
await sleep(400);
log(
  "faillite",
  JSON.stringify(
    await evaluate(
      `[__save().players.map(p => [p.name, p.cash, p.bankrupt]), __save().phase.t, __save().loans]`,
    ),
  ),
);
await shot("13-faillite");

// victory: player 1 owes more than he has
await prepare(`(s) => { s.offer = null; s.active = 1; s.players[1].cash = 1; s.resume = { t: "end" }; s.phase = { t: "debt" };
  s.obligations = [{ from: 1, splits: [{ to: 0, amount: 5000 }], reason: "loyer de test", creditor: 0 }]; }`);
await click("Déclarer faillite");
await click("Oui, faillite");
await sleep(500);
await shot("14-victoire");
log("fin", JSON.stringify(await evaluate(`__save().phase`)));

log("ERREURS CONSOLE:", errors.length ? errors.join("\n") : "aucune");
ws.close();
edge.kill();
process.exit(0);
