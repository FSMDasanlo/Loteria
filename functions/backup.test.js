const test = require("node:test");
const assert = require("node:assert/strict");
const { readFile } = require("node:fs/promises");
const path = require("node:path");

const backupModule = readFile(path.join(__dirname, "..", "js", "backup.js"), "utf8")
  .then(source => import(`data:text/javascript;base64,${Buffer.from(source).toString("base64")}`));

test("importa años de una copia exportada e ignora metadatos", async () => {
  const { parseBackup } = await backupModule;
  const backup = {
    2025: { first: "12345", fourth: ["12345", ""], tickets: [{ number: "00001", amount: 20 }] },
    2026: { tickets: [] },
    _migrations: { antigua: true }
  };
  assert.deepEqual(parseBackup(JSON.stringify(backup)), { 2025: backup[2025], 2026: backup[2026] });
});

test("rechaza copias inválidas sin aceptar parcialmente los años", async () => {
  const { parseBackup } = await backupModule;
  assert.throws(() => parseBackup("{"), /JSON válido/);
  assert.throws(() => parseBackup('{"otros":{}}'), /ningún año/);
  assert.throws(() => parseBackup('{"2025":{"tickets":[]},"2026":{"tickets":[{"number":"abc"}]}}'), /2026/);
  assert.throws(() => parseBackup('{"2025":{"tickets":[{"number":"12345","amount":-1}]}}'), /2025/);
});

test("sustituye los años importados y conserva los demás y los metadatos", async () => {
  const { mergeImportedYears } = await backupModule;
  const current = { 2025: { tickets: [{ number: "11111" }] }, 2026: { tickets: [] }, _migrations: { ok: true } };
  const imported = { 2025: { tickets: [{ number: "22222" }] } };
  assert.deepEqual(mergeImportedYears(current, imported), {
    2025: imported[2025], 2026: current[2026], _migrations: current._migrations
  });
  assert.equal(current[2025].tickets[0].number, "11111");
  assert.throws(() => mergeImportedYears(null, imported), /nube/);
});
