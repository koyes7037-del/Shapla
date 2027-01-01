import { initializeApp, deleteApp } from 'firebase/app';
import { initializeAuth, getReactNativePersistence, signInWithEmailAndPassword, createUserWithEmailAndPassword, deleteUser, signOut } from 'firebase/auth';
import { collection, doc, getDoc, getDocs, query, where, setDoc, deleteDoc, writeBatch, serverTimestamp } from 'firebase/firestore';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { firebaseApp, auth, db } from './firebase';

const phoneEmail = phone => {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length < 8) throw new Error('Enter a valid mobile number.');
  return 'u' + digits + '@login.shapla.app';
};

export async function createAdminAuth({ phone, pin, name, company }) {
  if (!/^\d{6,}$/.test(String(pin || ''))) throw new Error('Password must be at least 6 characters.');
  const safeName = String(name || '').trim();
  const safeCompany = String(company || '').trim();
  if (!safeName || !safeCompany) throw new Error('Admin name and company name are required.');
  const credential = await createUserWithEmailAndPassword(auth, phoneEmail(phone), String(pin));
  const uid = credential.user.uid;
  const companyId = companyKey(safeCompany);
  try {
    await setDoc(doc(db, 'users', uid), {
      name: safeName,
      phone: String(phone).trim(),
      company: safeCompany,
      companyId,
      role: 'admin',
      workspaceId: uid,
      active: true,
      createdAt: serverTimestamp(),
    });
    await signOut(auth);
    return uid;
  } catch (error) {
    try { await deleteUser(credential.user); } catch (cleanupError) {}
    try { await signOut(auth); } catch (signOutError) {}
    throw error;
  }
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

export const companyKey = value => encodeURIComponent(String(value || '').trim().toLocaleLowerCase());

export async function createEmployeeAccount({ phone, pin, name, workspaceId, company, companyId, monthlyTarget }) {
  if (!/^\d{6,}$/.test(String(pin || ''))) throw new Error('Employee PIN must be at least 6 digits.');
  const safeCompanyId = String(companyId || companyKey(company)).trim();
  if (!safeCompanyId) throw new Error('Employee company assignment is required.');
  const secondary = initializeApp(firebaseApp.options, 'employee-' + Date.now());
  try {
    const secondaryAuth = initializeAuth(secondary, { persistence: getReactNativePersistence(AsyncStorage) });
    const credential = await createUserWithEmailAndPassword(secondaryAuth, phoneEmail(phone), String(pin));
    const targetAmount = Math.max(0, Number(monthlyTarget) || 0);
    const now = new Date();
    const monthKey = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
    const profile = { name: String(name).trim(), phone: String(phone).trim(), role: 'employee', workspaceId, company: String(company || '').trim(), companyId: safeCompanyId, monthlyTarget: targetAmount, monthlyTargetMonth: monthKey, monthlyTargets: { [monthKey]: targetAmount }, active: true, createdAt: serverTimestamp() };
    try {
      await setDoc(doc(db, 'users', credential.user.uid), profile);
      await signOut(secondaryAuth);
      return { id: credential.user.uid, ...profile, createdAt: null };
    } catch (error) {
      try { await deleteUser(credential.user); } catch (cleanupError) {}
      try { await signOut(secondaryAuth); } catch (signOutError) {}
      throw error;
    }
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
  const uid = String(employeeUid);
  const safeWorkspaceId = String(workspaceId);
  const ref = doc(db, 'users', uid);
  const snap = await getDoc(ref);
  if (!snap.exists() || snap.data().workspaceId !== safeWorkspaceId || snap.data().role !== 'employee') {
    throw new Error('Employee account not found in this workspace.');
  }
  // Never remove an employee profile while activity records still exist.
  for (const kind of ['outlets', 'orders', 'invoices', 'dueCollections', 'deliveries']) {
    const records = await getDocs(collection(db, 'workspaces', safeWorkspaceId, 'employeeData', uid, kind));
    if (!records.empty) throw new Error('এই কর্মীর রেকর্ড পাওয়া গেছে। ইতিহাস মুছে যাওয়ার ঝুঁকি থাকায় ডিলিট বন্ধ রাখা হয়েছে।');
  }
  await deleteDoc(ref);
  return { success: true, profileDeleted: true, authDeletionRequired: true };
}

export async function saveEmployeeMonthlyTarget(employeeUid, workspaceId, monthKey, targetAmount) {
  if (!employeeUid || !workspaceId || !/^\d{4}-\d{2}$/.test(String(monthKey))) throw new Error('Employee and month details are required.');
  const amount = Number(targetAmount);
  if (!Number.isFinite(amount) || amount < 0) throw new Error('Monthly target must be zero or more.');
  const ref = doc(db, 'users', String(employeeUid));
  const snap = await getDoc(ref);
  if (!snap.exists() || snap.data().workspaceId !== workspaceId || snap.data().role !== 'employee') throw new Error('Employee account not found in this workspace.');
  const monthlyTargets = { ...(snap.data().monthlyTargets || {}), [monthKey]: amount };
  await setDoc(ref, { monthlyTargets, monthlyTarget: amount, monthlyTargetMonth: monthKey, updatedAt: serverTimestamp() }, { merge: true });
  return { employeeUid: String(employeeUid), monthKey: String(monthKey), targetAmount: amount, monthlyTargets };
}


// Scoped records keep employee-owned activity separate from workspace-wide legacy arrays.
function requireWorkspaceProfile(profile) {
  const workspaceId = String(profile?.workspaceId || profile?.uid || '').trim();
  const uid = String(profile?.uid || '').trim();
  if (!workspaceId || !uid || profile?.active === false) {
    throw new Error('Active account and workspace details are required.');
  }
  return { workspaceId, uid, role: profile.role, companyId: String(profile.companyId || '').trim() };
}

function assertRecordCollection(kind) {
  const allowed = ['outlets', 'orders', 'invoices', 'dueCollections', 'deliveries', 'attendance', 'locationRequests'];
  if (!allowed.includes(kind)) throw new Error('Unsupported employee record type.');
  return kind;
}

export async function listScopedRecords(profile, kind, employeeUid) {
  const { workspaceId, uid, role } = requireWorkspaceProfile(profile);
  const safeKind = assertRecordCollection(kind);
  let owners;
  if (role === 'admin') {
    if (employeeUid) owners = [String(employeeUid)];
    else owners = [uid, ...(await listEmployees(workspaceId)).map(item => item.id)];
  } else if (role === 'employee') {
    if (employeeUid && String(employeeUid) !== uid) throw new Error('Employees can only view their own records.');
    owners = [uid];
  } else {
    throw new Error('Unsupported account role.');
  }
  const result = [];
  for (const ownerUid of owners) {
    const path = collection(db, 'workspaces', workspaceId, 'employeeData', ownerUid, safeKind);
    const snaps = await getDocs(path);
    snaps.forEach(s => result.push({ id: s.id, ...s.data(), ownerUid }));
  }
  return result;
}

export async function saveScopedRecord(profile, kind, record, employeeUid) {
  const { workspaceId, uid, role } = requireWorkspaceProfile(profile);
  const safeKind = assertRecordCollection(kind);
  const ownerUid = role === 'admin' && employeeUid ? String(employeeUid) : uid;
  if (role !== 'admin' && role !== 'employee') throw new Error('Unsupported account role.');
  if (role === 'employee' && ownerUid !== uid) throw new Error('Employees can only save their own records.');
  const id = String(record?.id || '').trim();
  if (!id) throw new Error('Record ID is required.');
  const payload = { ...record, id, ownerUid, workspaceId, updatedAt: serverTimestamp() };
  await setDoc(doc(db, 'workspaces', workspaceId, 'employeeData', ownerUid, safeKind, id), payload, { merge: true });
  return payload;
}

export async function deleteScopedRecord(profile, kind, recordId, employeeUid) {
  const { workspaceId, uid, role } = requireWorkspaceProfile(profile);
  const safeKind = assertRecordCollection(kind);
  const ownerUid = role === 'admin' && employeeUid ? String(employeeUid) : uid;
  if (role !== 'admin' && role !== 'employee') throw new Error('Unsupported account role.');
  if (role === 'employee' && ownerUid !== uid) throw new Error('Employees can only delete their own records.');
  await deleteDoc(doc(db, 'workspaces', workspaceId, 'employeeData', ownerUid, safeKind, String(recordId)));
}

export async function saveCompanyProducts(profile, products) {
  const { workspaceId, role } = requireWorkspaceProfile(profile);
  if (role !== 'admin') throw new Error('Only administrators can update company products.');
  const items = Array.isArray(products) ? products : [];
  if (!items.length) return true;
  const batch = writeBatch(db);
  for (const product of items) {
    const companyId = String(product?.companyId || '').trim();
    const id = String(product?.id || '').trim();
    if (!companyId || !id) throw new Error('Company and product IDs are required.');
    batch.set(doc(db, 'workspaces', workspaceId, 'companies', companyId, 'products', id), {
      ...product, id, companyId, workspaceId, updatedAt: serverTimestamp()
    }, { merge: true });
  }
  await batch.commit();
  return true;
}

export async function listCompanyProducts(profile, companyId) {
  const { workspaceId, role, companyId: assignedCompanyId } = requireWorkspaceProfile(profile);
  const safeCompanyId = String(companyId || assignedCompanyId).trim();
  if (!safeCompanyId) throw new Error('Company assignment is required.');
  if (role === 'employee' && safeCompanyId !== assignedCompanyId) {
    throw new Error('Employees can only view products for their assigned company.');
  }
  const snaps = await getDocs(collection(db, 'workspaces', workspaceId, 'companies', safeCompanyId, 'products'));
  return snaps.docs.map(s => ({ id: s.id, ...s.data(), companyId: safeCompanyId }));
}

export async function saveCompanyProduct(profile, companyId, product) {
  const { workspaceId, role } = requireWorkspaceProfile(profile);
  if (role !== 'admin') throw new Error('Only administrators can manage company products.');
  const safeCompanyId = String(companyId || '').trim();
  const id = String(product?.id || '').trim();
  if (!safeCompanyId || !id) throw new Error('Company and product IDs are required.');
  const payload = { ...product, id, companyId: safeCompanyId, workspaceId, updatedAt: serverTimestamp() };
  await setDoc(doc(db, 'workspaces', workspaceId, 'companies', safeCompanyId, 'products', id), payload, { merge: true });
  return payload;
}

export async function listAssignedSlabs(profile) {
  const { workspaceId, uid, role } = requireWorkspaceProfile(profile);
  const slabs = collection(db, 'workspaces', workspaceId, 'slabs');
  const snaps = role === 'admin'
    ? await getDocs(slabs)
    : await getDocs(query(slabs, where('assignedEmployeeUids', 'array-contains', uid)));
  return snaps.docs.map(s => ({ id: s.id, ...s.data() }));
}

export async function saveSlab(profile, slab) {
  const { workspaceId, role } = requireWorkspaceProfile(profile);
  if (role !== 'admin') throw new Error('Only administrators can create or assign Slabs.');
  const id = String(slab?.id || '').trim();
  const target = Number(slab?.targetAmount);
  if (!id || !Number.isFinite(target) || target <= 0) throw new Error('A Slab ID and positive target amount are required.');
  const assignedEmployeeUids = Array.isArray(slab.assignedEmployeeUids)
    ? [...new Set(slab.assignedEmployeeUids.map(String).filter(Boolean))]
    : [];
  const payload = { ...slab, id, targetAmount: target, assignedEmployeeUids, workspaceId, updatedAt: serverTimestamp() };
  await setDoc(doc(db, 'workspaces', workspaceId, 'slabs', id), payload, { merge: true });
  return payload;
}

export async function approveEmployeeLocation(adminProfile, employeeUid, workLocation) {
 const { workspaceId, role } = requireWorkspaceProfile(adminProfile);
 if(role!=='admin'||!employeeUid) throw new Error('Only administrators can approve workplace GPS.');
 const ref=doc(db,'users',String(employeeUid)),snap=await getDoc(ref);
 if(!snap.exists()||snap.data().workspaceId!==workspaceId||snap.data().role!=='employee') throw new Error('Employee not found.');
 await setDoc(ref,{workLocation:{latitude:Number(workLocation.latitude),longitude:Number(workLocation.longitude),approved:true,approvedAt:workLocation.approvedAt||new Date().toISOString()}},{merge:true});
 return true;
}
