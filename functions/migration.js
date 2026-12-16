const { createHash, timingSafeEqual } = require("node:crypto");

const failure = (error, message) => ({ error, message });

async function migrateAccount(db, uid, nick, password) {
  const userRef = db.doc(`usuarios/${nick}`);
  const sourceRef = db.doc(`loteria/${nick}`);
  const destinationRef = db.doc(`loteria/${uid}`);
  const claimRef = db.doc(`migraciones/${nick}`);
  const attemptsRef = db.doc(`intentosMigracion/${uid}`);

  return db.runTransaction(async transaction => {
    const [user, source, destination, claim, attempts] = await Promise.all([
      transaction.get(userRef), transaction.get(sourceRef), transaction.get(destinationRef),
      transaction.get(claimRef), transaction.get(attemptsRef)
    ]);
    const now = Date.now();
    const previous = attempts.data();
    const count = previous && now - previous.startedAt < 15 * 60 * 1000 ? previous.count : 0;
    if (count >= 5) return failure("resource-exhausted", "Demasiados intentos. Espera 15 minutos antes de volver a intentarlo.");

    const credentials = user.data();
    const hash = credentials && typeof credentials.salt === "string" &&
      typeof credentials.passwordHash === "string" && /^[a-f0-9]{64}$/.test(credentials.passwordHash)
      ? createHash("sha256").update(`${credentials.salt}:${password}`).digest()
      : null;
    const expected = hash && Buffer.from(credentials.passwordHash, "hex");
    if (!hash || !timingSafeEqual(hash, expected)) {
      transaction.set(attemptsRef, { count: count + 1, startedAt: count ? previous.startedAt : now });
      return failure("permission-denied", "Usuario o contraseña anteriores incorrectos.");
    }
    if (claim.exists) {
      if (claim.data().uid === uid && destination.exists) return {};
      return failure("failed-precondition", "Esta cuenta anterior ya se ha importado a otra cuenta.");
    }
    if (destination.exists) return failure("already-exists", "Esta cuenta de Google ya tiene datos; no se sobrescribirán.");
    if (!source.exists || !source.data().payload || typeof source.data().payload !== "object") {
      return failure("not-found", "La cuenta anterior no tiene datos guardados en Firestore.");
    }
    transaction.create(destinationRef, { payload: source.data().payload, updatedAt: now });
    transaction.create(claimRef, { uid, migratedAt: now });
    transaction.delete(attemptsRef);
    return {};
  });
}

module.exports = { migrateAccount };
