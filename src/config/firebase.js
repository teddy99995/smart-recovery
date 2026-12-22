import { initializeApp, getApps, getApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth } from "firebase/auth";

let firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "AIzaSyB86wjSD0jdCPeOY_7XJBCU9_tWzpbdGFk",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "smart-recovery-9ec63.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "smart-recovery-9ec63",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "smart-recovery-9ec63.firebasestorage.app",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "886544028489",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "1:886544028489:web:72fcbd4a3235a0ba08c098"
};

try {
  if (typeof globalThis !== 'undefined' && globalThis.__firebase_config) {
    firebaseConfig = JSON.parse(globalThis.__firebase_config);
  }
} catch {
  // fallback to default / env config
}

export const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
