const { initializeApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { migrateAccount } = require("./migration");

initializeApp();

exports.migrateLegacyAccount = onCall(async request => {
  if (!request.auth || request.auth.token.firebase?.sign_in_provider !== "google.com") {
    throw new HttpsError("unauthenticated", "Debes iniciar sesión con Google.");
  }
  const { nick, password } = request.data || {};
  if (typeof nick !== "string" || !/^[a-z0-9_-]{3,20}$/.test(nick) ||
      typeof password !== "string" || password.length < 4 || password.length > 1024) {
    throw new HttpsError("invalid-argument", "Introduce el usuario y la contraseña anteriores.");
  }
  const result = await migrateAccount(getFirestore(), request.auth.uid, nick, password);
  if (result.error) throw new HttpsError(result.error, result.message);
  return { migrated: true };
});
