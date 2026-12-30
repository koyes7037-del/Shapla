import { initializeApp, getApp, getApps } from 'firebase/app';
import { initializeAuth, getAuth, getReactNativePersistence } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import AsyncStorage from '@react-native-async-storage/async-storage';

const firebaseConfig = {
  apiKey: 'AIzaSyAexlUQdd-lIPbNpjcbmH2mo6Dy-7NwscU',
  authDomain: 'shapla-5517d.firebaseapp.com',
  projectId: 'shapla-5517d',
  storageBucket: 'shapla-5517d.firebasestorage.app',
  messagingSenderId: '877072569708',
  appId: '1:877072569708:android:324f52d64f8f96f3d8cf49',
};

export const firebaseApp = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = (() => {
  try {
    return initializeAuth(firebaseApp, {
      persistence: getReactNativePersistence(AsyncStorage),
    });
  } catch (error) {
    return getAuth(firebaseApp);
  }
})();
export const db = getFirestore(firebaseApp);
