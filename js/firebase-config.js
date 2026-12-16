import { initializeApp } from "https://www.gstatic.com/firebasejs/10.13.2/firebase-app.js";
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from "https://www.gstatic.com/firebasejs/10.13.2/firebase-auth.js";
import { getFirestore, doc, getDoc, runTransaction, setDoc } from "https://www.gstatic.com/firebasejs/10.13.2/firebase-firestore.js";
import { mergeImportedYears } from "./backup.js";

const firebaseConfig = {
  apiKey: "AIzaSyAOqBPg6riLBuFo1fpRewQegnnbYl2d6fE",
  authDomain: "loteria-navidad-b196c.firebaseapp.com",
  projectId: "loteria-navidad-b196c",
  storageBucket: "loteria-navidad-b196c.firebasestorage.app",
  messagingSenderId: "283129919915",
  appId: "1:283129919915:web:b933a20e916b834be27aee"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

window.LoteriaAuth = {
  ready: () => new Promise((resolve, reject) => {
    const unsubscribe = onAuthStateChanged(auth, user => {
      unsubscribe();
      resolve(user && !user.isAnonymous ? user : null);
    }, reject);
  }),
  signIn: async () => (await signInWithPopup(auth, new GoogleAuthProvider())).user,
  signOut: () => signOut(auth),
  loadData: async uid => {
    const snap = await getDoc(doc(db, "loteria", uid));
    return snap.exists() ? snap.data().payload : null;
  },
  saveData: async (uid, payload, createOnly) => {
    const ref = doc(db, "loteria", uid);
    const value = { payload, updatedAt: Date.now() };
    if (!createOnly) return setDoc(ref, value);
    await runTransaction(db, async transaction => {
      if ((await transaction.get(ref)).exists()) {
        throw new Error("Ya existen datos en la nube. Recarga la página antes de guardar para no sobrescribirlos.");
      }
      transaction.set(ref, value);
    });
  },
  importYears: async (uid, years) => {
    const ref = doc(db, "loteria", uid);
    return runTransaction(db, async transaction => {
      const snap = await transaction.get(ref);
      const existing = snap.exists() ? snap.data() : {};
      const payload = mergeImportedYears(existing.payload ?? {}, years);
      transaction.set(ref, { ...existing, payload, updatedAt: Date.now() });
      return payload;
    });
  }
};
