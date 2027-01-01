import { initializeApp, deleteApp } from 'firebase/app';
import { initializeAuth, getReactNativePersistence, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut } from 'firebase/auth';
import { collection, doc, getDoc, getDocs, query, where, setDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { firebaseApp, auth, db } from './firebase';

const phoneEmail = phone => {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length < 8) throw new Error('Enter a valid mobile number.');
  return 'u' + digits + '@login.shapla.app';
};

export async function createAdminAuth({ phone, pin }) {
  if (!/^\d{6,}$/.test(String(pin || ''))) throw new Error('PIN must be at least 6 digits.');
  const credential = await createUserWithEmailAndPassword(auth, phoneEmail(phone), String(pin));
  return credential.user.uid;
}

export async function loginWithPhonePin(phone, pin) {
  if (!/^\d{6,}$/.test(String(pin || ''))) throw new Error('PIN must be at least 6 digits.');
  const credential = await signInWithEmailAndPassword(auth, phoneEmail(phone), String(pin));
  const snap = await getDoc(doc(db, 'users', credential.user.uid));
  if (!snap.exists() || snap.data().active === false) {
    await signOut(auth);
    throw new Error('This account is not registered in Shapla. Ask the administrator.');
  }
  const data = snap.data();
  const workspaceId = String(data.workspaceId || (data.role === 'admin' ? credential.user.uid : '')).trim();
  if (!workspaceId) {
    await signOut(auth);
    throw new Error('Account profile is missing its workspace ID. Ask the administrator to correct the account.');
  }
  return { uid: credential.user.uid, ...data, workspaceId };
}

export async function createEmployeeAccount({ phone, pin, name, workspaceId, company }) {
  if (!/^\d{6,}$/.test(String(pin || ''))) throw new Error('Employee PIN must be at least 6 digits.');
  const secondary = initializeApp(firebaseApp.options, 'employee-' + Date.now());
  try {
    const secondaryAuth = initializeAuth(secondary, { persistence: getReactNativePersistence(AsyncStorage) });
    const credential = await createUserWithEmailAndPassword(secondaryAuth, phoneEmail(phone), String(pin));
    const profile = { name: String(name).trim(), phone: String(phone).trim(), role: 'employee', workspaceId, company: company || '', active: true, createdAt: serverTimestamp() };
    await setDoc(doc(db, 'users', credential.user.uid), profile);
    await signOut(secondaryAuth);
    return { id: credential.user.uid, ...profile, createdAt: null };
  } finally {
    await deleteApp(secondary);
  }
}

export async function loadMemberData(profile) {
  const workspaceId = String(profile?.workspaceId || profile?.uid || '').trim();
  const memberUid = String(profile?.uid || '').trim();
  if (!workspaceId || !memberUid) throw new Error('Account profile is missing its workspace ID or user ID.');
  const sharedPath = collection(db, 'workspaces', workspaceId, 'data');
  const sharedSnaps = await getDocs(sharedPath);
  const result = {};
  sharedSnaps.forEach(s => { result[s.id] = s.data().value; });
  if (sharedSnaps.empty && profile.role === 'admin') {
    const legacyPath = collection(db, 'workspaces', workspaceId, 'members', memberUid, 'data');
    const legacySnaps = await getDocs(legacyPath);
    for (const item of legacySnaps.docs) {
      const value = item.data().value;
      result[item.id] = value;
      await setDoc(doc(db, 'workspaces', workspaceId, 'data', item.id), { value, updatedAt: serverTimestamp() });
    }
  }
  return result;
}

export async function saveMemberData(profile, key, value) {
  const workspaceId = String(profile?.workspaceId || profile?.uid || '').trim();
  const memberUid = String(profile?.uid || '').trim();
  if (!workspaceId || !memberUid) throw new Error('Account profile is missing its workspace ID or user ID.');
  await setDoc(doc(db, 'workspaces', workspaceId, 'data', key), { value, updatedAt: serverTimestamp() });
}

export async function listEmployees(workspaceId) {
  const safeWorkspaceId = String(workspaceId || '').trim();
  if (!safeWorkspaceId) return [];
  const q = query(collection(db, 'users'), where('workspaceId', '==', safeWorkspaceId), where('role', '==', 'employee'));
  const snaps = await getDocs(q);
  return snaps.docs.map(s => ({ id: s.id, ...s.data() }));
}

export async function logoutCloud() { await signOut(auth); }

export async function deleteEmployeeAccount(employeeUid, workspaceId) {
  if (!employeeUid || !workspaceId) throw new Error('Employee account details are missing.');
  const ref = doc(db, 'users', employeeUid);
  const snap = await getDoc(ref);
  if (!snap.exists() || snap.data().workspaceId !== workspaceId || snap.data().role !== 'employee') {
    throw new Error('Employee account not found in this workspace.');
  }
  await setDoc(ref, { active: false, updatedAt: serverTimestamp() }, { merge: true });
}
