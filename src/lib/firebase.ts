import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAnalytics, isSupported, type Analytics } from 'firebase/analytics';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyBJ4jtb-jf7auNfPzB66GyiesGEOACGI_g',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'chessbangla-77a0c.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'chessbangla-77a0c',
  storageBucket:
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'chessbangla-77a0c.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '465797775673',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:465797775673:web:4621f9096f0adda39da8e8',
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || 'G-2PQSRXKQ9X',
};

// Initialize Firebase
const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
let analytics: Analytics | null = null;

if (typeof window !== 'undefined' && firebaseConfig.measurementId) {
  void isSupported()
    .then((supported) => {
      if (supported) {
        analytics = getAnalytics(app);
      }
    })
    .catch(() => {
      analytics = null;
    });
}

export { app, analytics };
