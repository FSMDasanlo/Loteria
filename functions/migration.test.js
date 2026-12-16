const test = require("node:test");
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { migrateAccount } = require("./migration");

function database(initial = {}) {
  const documents = new Map(Object.entries(structuredClone(initial)));
  return {
    documents,
    doc: path => path,
    async runTransaction(callback) {
      const writes = [];
      const result = await callback({
        get: async path => ({
          exists: documents.has(path),
          data: () => documents.get(path)
        }),
        set: (path, value) => writes.push(() => documents.set(path, value)),
        create: (path, value) => writes.push(() => {
          assert.equal(documents.has(path), false);
          documents.set(path, value);
        }),
        delete: path => writes.push(() => documents.delete(path))
      });
      writes.forEach(write => write());
      return result;
    }
  };
}

function legacy() {
  return {
    "usuarios/antiguo": {
      salt: "sal",
      passwordHash: createHash("sha256").update("sal:clave").digest("hex")
    },
    "loteria/antiguo": {
      payload: { 2025: { tickets: [{ number: "12345" }] }, 2026: { tickets: [] } },
      updatedAt: 1
    }
  };
}

test("copia todos los datos, conserva el origen y permite reintentar sin duplicar", async () => {
  const db = database(legacy());
  assert.deepEqual(await migrateAccount(db, "google-uid", "antiguo", "clave"), {});
  assert.deepEqual(db.documents.get("loteria/google-uid").payload, legacy()["loteria/antiguo"].payload);
  assert.deepEqual(db.documents.get("loteria/antiguo"), legacy()["loteria/antiguo"]);
  assert.deepEqual(await migrateAccount(db, "google-uid", "antiguo", "clave"), {});
  assert.equal((await migrateAccount(db, "otro-uid", "antiguo", "clave")).error, "failed-precondition");
});

test("no sobrescribe el destino ni reclama el origen", async () => {
  const existing = { payload: { 2026: { tickets: [{ number: "54321" }] } } };
  const db = database({ ...legacy(), "loteria/google-uid": existing });
  assert.equal((await migrateAccount(db, "google-uid", "antiguo", "clave")).error, "already-exists");
  assert.deepEqual(db.documents.get("loteria/google-uid"), existing);
  assert.equal(db.documents.has("migraciones/antiguo"), false);
});

test("rechaza contraseñas incorrectas y limita intentos", async () => {
  const db = database(legacy());
  for (let i = 0; i < 5; i++) {
    assert.equal((await migrateAccount(db, "google-uid", "antiguo", "incorrecta")).error, "permission-denied");
  }
  assert.equal((await migrateAccount(db, "google-uid", "antiguo", "clave")).error, "resource-exhausted");
  assert.equal(db.documents.has("loteria/google-uid"), false);
});

test("no reclama cuentas sin datos guardados", async () => {
  const docs = legacy();
  delete docs["loteria/antiguo"];
  const db = database(docs);
  assert.equal((await migrateAccount(db, "google-uid", "antiguo", "clave")).error, "not-found");
  assert.equal(db.documents.has("migraciones/antiguo"), false);
});
