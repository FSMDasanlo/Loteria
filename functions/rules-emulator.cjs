const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { migrateAccount } = require("./migration");

const project = process.env.GCLOUD_PROJECT || "demo-loteria";
const base = `http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/projects/${project}/databases/(default)/documents`;
const encode = value => Buffer.from(JSON.stringify(value)).toString("base64url");
function token(uid, provider) {
  const now = Math.floor(Date.now() / 1000);
  return `${encode({ alg: "none", typ: "JWT" })}.${encode({
    iss: `https://securetoken.google.com/${project}`,
    aud: project, auth_time: now, iat: now, exp: now + 3600,
    sub: uid, user_id: uid, firebase: { sign_in_provider: provider }
  })}.`;
}
async function request(path, auth, method = "GET") {
  return fetch(`${base}/${path}`, {
    method,
    headers: { Authorization: `Bearer ${auth}`, "Content-Type": "application/json" },
    ...(method === "PATCH" ? { body: JSON.stringify({ fields: { value: { stringValue: "test" } } }) } : {})
  });
}

(async () => {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Ejecuta esta prueba con el emulador de Firestore");
  assert.equal((await request("loteria/alice", "owner", "PATCH")).status, 200);
  assert.equal((await request("usuarios/antiguo", "owner", "PATCH")).status, 200);
  const alice = token("alice", "google.com");
  const bob = token("bob", "google.com");
  const anonymous = token("alice", "anonymous");
  assert.equal((await request("loteria/alice", alice)).status, 200);
  assert.equal((await request("loteria/alice", alice, "PATCH")).status, 200);
  assert.equal((await request("loteria/alice", bob)).status, 403);
  assert.equal((await request("loteria/alice", bob, "PATCH")).status, 403);
  assert.equal((await request("loteria/alice", anonymous)).status, 403);
  assert.equal((await request("usuarios/antiguo", alice)).status, 403);
  initializeApp({ projectId: project });
  const db = getFirestore();
  await db.doc("usuarios/antiguo").set({
    salt: "sal",
    passwordHash: createHash("sha256").update("sal:clave").digest("hex")
  });
  const payload = { "2025": { tickets: [{ number: "12345" }] } };
  await db.doc("loteria/antiguo").set({ payload });
  const results = await Promise.all([
    migrateAccount(db, "first", "antiguo", "clave"),
    migrateAccount(db, "second", "antiguo", "clave")
  ]);
  assert.equal(results.filter(result => !result.error).length, 1);
  assert.equal(results.filter(result => result.error === "failed-precondition").length, 1);
  const claim = await db.doc("migraciones/antiguo").get();
  const destination = await db.doc(`loteria/${claim.data().uid}`).get();
  assert.deepEqual(destination.data().payload, payload);
  assert.deepEqual((await db.doc("loteria/antiguo").get()).data().payload, payload);
  await db.terminate();
  console.log("Reglas de Firestore verificadas.");
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
