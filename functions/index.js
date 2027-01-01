const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');

initializeApp();
const db = getFirestore();

exports.deleteEmployeeAccount = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Please sign in as an administrator.');
  const adminUid = request.auth.uid;
  const employeeUid = String(request.data?.employeeUid || '').trim();
  const workspaceId = String(request.data?.workspaceId || '').trim();
  if (!employeeUid || !workspaceId || employeeUid === adminUid) {
    throw new HttpsError('invalid-argument', 'Employee and workspace details are required.');
  }

  const adminRef = db.collection('users').doc(adminUid);
  const employeeRef = db.collection('users').doc(employeeUid);
  const [adminSnap, employeeSnap] = await Promise.all([adminRef.get(), employeeRef.get()]);
  if (!adminSnap.exists) throw new HttpsError('permission-denied', 'Administrator profile was not found.');
  const admin = adminSnap.data();
  if (admin.role !== 'admin' || admin.active !== true || String(admin.workspaceId || adminUid) !== workspaceId || workspaceId !== adminUid) {
    throw new HttpsError('permission-denied', 'Only an active workspace administrator can delete employee accounts.');
  }
  if (!employeeSnap.exists) throw new HttpsError('not-found', 'Employee profile was not found.');
  const employee = employeeSnap.data();
  if (employee.role !== 'employee' || employee.workspaceId !== workspaceId) {
    throw new HttpsError('permission-denied', 'Employee does not belong to this workspace.');
  }

  await employeeRef.set({ active: false, deletionPending: true, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  try {
    await getAuth().deleteUser(employeeUid);
  } catch (error) {
    if (error.code !== 'auth/user-not-found') {
      await employeeRef.set({ active: employee.active !== false, deletionPending: false, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      throw new HttpsError('internal', 'Authentication account could not be deleted. The employee profile was restored.');
    }
  }
  await employeeRef.set({ active: false, deleted: true, deletionPending: false, deletedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  return { success: true, employeeUid };
});
