import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

import { getApp, getApps, initializeApp } from "firebase/app";

import * as FirebaseAuth from "firebase/auth";

import {
  Auth,
  browserLocalPersistence,
  getAuth,
  initializeAuth,
  Persistence,
} from "firebase/auth";

import { clearIndexedDbPersistence, type Firestore, getFirestore, initializeFirestore, persistentLocalCache, persistentMultipleTabManager, terminate } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyDdFP1deKKY4Qpopkclo9tDfaMIWG0NDBE",

  authDomain: "expense-tracker-15f49.firebaseapp.com",

  projectId: "expense-tracker-15f49",

  storageBucket: "expense-tracker-15f49.firebasestorage.app",

  messagingSenderId: "692538487477",

  appId: "1:692538487477:web:8cf423b5799e1c408c44fc",
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

let authInstance: Auth;

const { getReactNativePersistence } = FirebaseAuth as typeof FirebaseAuth & {
  getReactNativePersistence: (
    storage: typeof AsyncStorage,
  ) => Persistence;
};

try {
  authInstance = initializeAuth(app, {
    persistence:
      Platform.OS === "web"
        ? browserLocalPersistence
        : getReactNativePersistence(AsyncStorage),
  });
} catch {
  authInstance = getAuth(app);
}

export const auth = authInstance;

const createFirestore = (): Firestore => {
  try {
    // Optional fields are often undefined; Firestore rejects them by default.
    return initializeFirestore(app, {
      ignoreUndefinedProperties: true,
      // Browsers keep a copy, so opening the app downloads only what changed.
      // Native apps already store everything in SQLite.
      ...(Platform.OS === "web" && typeof indexedDB !== "undefined"
        ? { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) }
        : {}),
    });
  } catch {
    // Already initialized, for example after a fast refresh.
    return getFirestore(app);
  }
};

export const db = createFirestore();

/** Removes the browser copy after signing out, then restarts with a clean app. */
export const clearBrowserCopy = async () => {
  if (Platform.OS !== "web") return;

  try {
    await terminate(db);
    await clearIndexedDbPersistence(db);
  } catch (error) {
    // Another open tab can still be using it.
    console.log("Browser copy was not cleared:", error);
  }

  window.location.replace("/");
};
