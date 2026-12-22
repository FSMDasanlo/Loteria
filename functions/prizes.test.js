const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = readFileSync(path.join(__dirname, "..", "js", "app.js"), "utf8");

function appWith(tickets) {
  const context = vm.createContext({ localStorage: { getItem: () => null }, Intl, fixtureTickets: tickets });
  const setup = source.slice(source.indexOf("\n") + 1, source.indexOf("function render()"));
  vm.runInContext(`${setup}
    data[2026] = { ...emptyYear(), first: "12345", tickets: fixtureTickets };
    globalThis.app = { tickets, spentAmount, grossPrizeFor, grossOnSpent, earnedFor, earnedOnSpent, totalEarned, totalEarnedOnSpent, renderTickets, renderSummary, renderPrizes };
  `, context);
  return context.app;
}

test("calcula ambos premios brutos y netos usando sus importes respectivos", () => {
  const app = appWith([
    { number: "12345", amount: 10, given: 5, commission: 2, received: 1 },
    { number: "12345", amount: 0, given: 2, received: 5 },
    { number: "99999", amount: 20, given: 10 }
  ]);
  const [winning, zero, losing] = app.tickets();
  assert.equal(app.spentAmount(winning), 16);
  assert.equal(app.grossPrizeFor(winning), 200000);
  assert.equal(app.grossOnSpent(winning), 320000);
  assert.equal(app.earnedFor(winning), 168000);
  assert.equal(app.earnedOnSpent(winning), 264000);
  assert.equal(app.spentAmount(zero), 0);
  assert.equal(app.grossOnSpent(zero), 0);
  assert.equal(app.grossOnSpent(losing), 0);
  assert.equal(app.totalEarned(), 168000);
  assert.equal(app.totalEarnedOnSpent(), 264000);
});

test("muestra ambos premios en orden y en los resúmenes", () => {
  const app = appWith([{ number: "12345", amount: 10, given: 5, commission: 2, received: 1 }]);
  const table = app.renderTickets();
  assert.match(table, /Importe jugado<\/th><th>Tu premio<\/th><th>Gastado<\/th><th>Premio total<\/th>/);
  assert.match(table, /200\.000,00\s*€.*16,00\s*€.*320\.000,00\s*€/);
  const summary = app.renderSummary();
  assert.match(summary, /Tu premio neto estimado.*168\.000,00\s*€/);
  assert.match(summary, /Premio neto según lo gastado:.*264\.000,00\s*€/);
  assert.match(summary, /Tu premio: 168\.000,00\s*€.*Según gastado: 264\.000,00\s*€/);
  const prizes = app.renderPrizes();
  assert.match(prizes, /id="prizeEarnedTotal">168\.000,00\s*€/);
  assert.match(prizes, /id="prizeEarnedOnSpentTotal">264\.000,00\s*€/);
});

test("suma pedrea y reintegro incluso cuando no hay importe jugado", () => {
  const app = appWith([{ number: "99995", amount: 0, given: 3, pedrea: true }]);
  const [ticket] = app.tickets();
  assert.equal(app.grossPrizeFor(ticket), 0);
  assert.equal(app.grossOnSpent(ticket), 18);
  assert.equal(app.earnedOnSpent(ticket), 18);
  assert.equal(app.totalEarnedOnSpent(), 18);
});
