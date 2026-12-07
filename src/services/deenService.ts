import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  isSignInWithEmailLink,
  sendEmailVerification,
  sendPasswordResetEmail,
  sendSignInLinkToEmail,
  signInWithEmailAndPassword,
  signInWithEmailLink,
  signInWithPopup,
  signOut,
  updatePassword,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { ADMIN_EMAIL, auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  DailyLog,
  DailyTaskKey,
  getMonthKey,
  getRecentDayKeys,
  LIMITS,
  Referral,
  sanitizeContact,
  sanitizeEmail,
  sanitizeName,
  sanitizeNote,
  StudentProfile,
} from '../types';

const STUDENT_ID_KEY = 'alfewz_student_id';
const STUDENT_NAME_KEY = 'alfewz_student_name';
const STUDENT_GOAL_KEY = 'alfewz_student_goal';
const REFERRAL_IDS_KEY = 'alfewz_referral_ids';
const PENDING_EMAIL_KEY = 'alfewz_admin_pending_email';

// --- Student Local Identity & Firestore Sync (No Email Required) ---

export function getOrCreateStudentToken(): string {
  const existing = window.localStorage.getItem(STUDENT_ID_KEY);
  if (existing && /^[a-zA-Z0-9_-]{16,128}$/.test(existing)) {
    return existing;
  }
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
  const token = `std_${randomPart}`.slice(0, 48);
  window.localStorage.setItem(STUDENT_ID_KEY, token);
  return token;
}

export function getSavedStudentProfile(): StudentProfile | null {
  const name = sanitizeName(window.localStorage.getItem(STUDENT_NAME_KEY) || '');
  if (!name) return null;
  const uid = getOrCreateStudentToken();
  const goalRaw = Number(window.localStorage.getItem(STUDENT_GOAL_KEY) || 3);
  const monthlyGoal = Number.isFinite(goalRaw)
    ? Math.max(LIMITS.MONTHLY_GOAL_MIN, Math.min(LIMITS.MONTHLY_GOAL_MAX, Math.round(goalRaw)))
    : 3;
  return {
    uid,
    fullName: name,
    role: 'student',
    monthlyGoal,
  };
}

export function clearSavedStudentProfile(): void {
  window.localStorage.removeItem(STUDENT_NAME_KEY);
}

export async function registerOrLoadStudentProfile(fullName: string): Promise<StudentProfile> {
  const uid = getOrCreateStudentToken();
  const cleanName = sanitizeName(fullName);
  if (!cleanName) throw new Error('እባክዎ ሙሉ ስምዎን ያስገቡ');

  window.localStorage.setItem(STUDENT_NAME_KEY, cleanName);
  const path = `students/${uid}`;
  try {
    const ref = doc(db, 'students', uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data() as StudentProfile;
      if (data.fullName !== cleanName) {
        await updateDoc(ref, {
          fullName: cleanName,
          updatedAt: serverTimestamp(),
        });
      }
      const goal = data.monthlyGoal || 3;
      window.localStorage.setItem(STUDENT_GOAL_KEY, String(goal));
      return { uid, fullName: cleanName, role: 'student', monthlyGoal: goal };
    }
    await setDoc(ref, {
      uid,
      fullName: cleanName,
      role: 'student',
      monthlyGoal: 3,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    window.localStorage.setItem(STUDENT_GOAL_KEY, '3');
    return { uid, fullName: cleanName, role: 'student', monthlyGoal: 3 };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateStudentProfile(
  uid: string,
  fullName: string,
  monthlyGoal: number,
): Promise<void> {
  const cleanName = sanitizeName(fullName);
  if (!cleanName) throw new Error('ስም ባዶ መሆን አይችልም');
  const clampedGoal = Math.max(
    LIMITS.MONTHLY_GOAL_MIN,
    Math.min(LIMITS.MONTHLY_GOAL_MAX, Math.round(monthlyGoal)),
  );
  window.localStorage.setItem(STUDENT_NAME_KEY, cleanName);
  window.localStorage.setItem(STUDENT_GOAL_KEY, String(clampedGoal));
  const path = `students/${uid}`;
  try {
    const ref = doc(db, 'students', uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        fullName: cleanName,
        monthlyGoal: clampedGoal,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid,
        fullName: cleanName,
        role: 'student',
        monthlyGoal: clampedGoal,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchStudentRecentLogs(uid: string, daysCount = 30): Promise<DailyLog[]> {
  const days = getRecentDayKeys(daysCount);
  const cacheKey = `alfewz_logs_${uid}`;
  try {
    const snaps = await Promise.all(
      days.map((day) => getDoc(doc(db, 'dailyLogs', `${uid}_${day}`))),
    );
    const results: DailyLog[] = [];
    for (const snap of snaps) {
      if (snap.exists()) {
        results.push({
          id: snap.id,
          ...(snap.data() as Omit<DailyLog, 'id'>),
        });
      }
    }
    results.sort((a, b) => b.day.localeCompare(a.day));
    window.localStorage.setItem(cacheKey, JSON.stringify(results));
    return results;
  } catch (error) {
    try {
      const cached = window.localStorage.getItem(cacheKey);
      if (cached) {
        return JSON.parse(cached) as DailyLog[];
      }
    } catch {
      // ignore cache parse error
    }
    handleFirestoreError(error, OperationType.GET, `dailyLogs/${uid}`);
  }
}

export async function saveDailyLog(params: {
  uid: string;
  studentName: string;
  day: string;
  tasks: Record<DailyTaskKey, boolean>;
  registered: number;
  note: string;
  existsAlready: boolean;
}): Promise<DailyLog> {
  const logId = `${params.uid}_${params.day}`;
  const path = `dailyLogs/${logId}`;
  const cleanName = sanitizeName(params.studentName) || 'ተማሪ';
  const cleanNote = sanitizeNote(params.note);
  const clampedRegistered = Math.max(
    0,
    Math.min(LIMITS.REGISTERED_MAX, Math.round(params.registered)),
  );

  const savedObj: DailyLog = {
    id: logId,
    uid: params.uid,
    studentName: cleanName,
    day: params.day,
    salah: Boolean(params.tasks.salah),
    quran: Boolean(params.tasks.quran),
    adhkar: Boolean(params.tasks.adhkar),
    qiraat: Boolean(params.tasks.qiraat),
    witr: Boolean(params.tasks.witr),
    registered: clampedRegistered,
    note: cleanNote,
  };

  // Always update local cache immediately for instant resilience
  try {
    const cacheKey = `alfewz_logs_${params.uid}`;
    const existingRaw = window.localStorage.getItem(cacheKey);
    const existingList: DailyLog[] = existingRaw ? (JSON.parse(existingRaw) as DailyLog[]) : [];
    const nextList = [savedObj, ...existingList.filter((i) => i.day !== params.day)].sort((a, b) =>
      b.day.localeCompare(a.day),
    );
    window.localStorage.setItem(cacheKey, JSON.stringify(nextList));
  } catch {
    // ignore cache write error
  }

  try {
    const ref = doc(db, 'dailyLogs', logId);
    const docExists = params.existsAlready ? true : (await getDoc(ref)).exists();
    if (!docExists) {
      await setDoc(ref, {
        uid: params.uid,
        studentName: cleanName,
        day: params.day,
        salah: Boolean(params.tasks.salah),
        quran: Boolean(params.tasks.quran),
        adhkar: Boolean(params.tasks.adhkar),
        qiraat: Boolean(params.tasks.qiraat),
        witr: Boolean(params.tasks.witr),
        registered: clampedRegistered,
        note: cleanNote,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        studentName: cleanName,
        salah: Boolean(params.tasks.salah),
        quran: Boolean(params.tasks.quran),
        adhkar: Boolean(params.tasks.adhkar),
        qiraat: Boolean(params.tasks.qiraat),
        witr: Boolean(params.tasks.witr),
        registered: clampedRegistered,
        note: cleanNote,
        updatedAt: serverTimestamp(),
      });
    }
    return savedObj;
  } catch (error) {
    handleFirestoreError(
      error,
      params.existsAlready ? OperationType.UPDATE : OperationType.CREATE,
      path,
    );
  }
}

function getStoredReferralIds(uid: string): string[] {
  try {
    const raw = window.localStorage.getItem(`${REFERRAL_IDS_KEY}_${uid}`);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function setStoredReferralIds(uid: string, ids: string[]): void {
  window.localStorage.setItem(`${REFERRAL_IDS_KEY}_${uid}`, JSON.stringify(ids.slice(0, 100)));
}

export async function fetchStudentReferrals(uid: string): Promise<Referral[]> {
  const ids = getStoredReferralIds(uid);
  if (ids.length === 0) return [];
  try {
    const snaps = await Promise.all(ids.map((id) => getDoc(doc(db, 'referrals', id))));
    const validIds: string[] = [];
    const items: Referral[] = [];
    for (const snap of snaps) {
      if (snap.exists()) {
        validIds.push(snap.id);
        items.push({
          id: snap.id,
          ...(snap.data() as Omit<Referral, 'id'>),
        });
      }
    }
    setStoredReferralIds(uid, validIds);
    items.sort((a, b) => b.id.localeCompare(a.id));
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `referrals/${uid}`);
  }
}

export async function addStudentReferral(params: {
  uid: string;
  referrerName: string;
  invitedName: string;
  invitedContact: string;
  dayKey: string;
}): Promise<Referral> {
  const cleanInvitedName = sanitizeName(params.invitedName);
  const cleanContact = sanitizeContact(params.invitedContact);
  if (!cleanInvitedName) throw new Error('የተጋበዘው ተማሪ ሙሉ ስም ያስፈልጋል');

  const referralId = `${params.uid}_${Date.now()}`;
  const path = `referrals/${referralId}`;
  const monthKey = getMonthKey(params.dayKey);
  const referrerName = sanitizeName(params.referrerName) || 'ተማሪ';
  try {
    await setDoc(doc(db, 'referrals', referralId), {
      uid: params.uid,
      referrerName,
      invitedName: cleanInvitedName,
      invitedContact: cleanContact,
      monthKey,
      status: 'submitted',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const ids = getStoredReferralIds(params.uid);
    setStoredReferralIds(params.uid, [referralId, ...ids]);
    return {
      id: referralId,
      uid: params.uid,
      referrerName,
      invitedName: cleanInvitedName,
      invitedContact: cleanContact,
      monthKey,
      status: 'submitted',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteStudentReferral(uid: string, referralId: string): Promise<void> {
  const path = `referrals/${referralId}`;
  try {
    await deleteDoc(doc(db, 'referrals', referralId));
    const ids = getStoredReferralIds(uid).filter((id) => id !== referralId);
    setStoredReferralIds(uid, ids);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Admin Email-Only Auth & Reporting ---

export async function signInAdminWithGoogleEmail(): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, provider);
  return cred.user;
}

export async function signInAdminWithEmailPassword(email: string, password: string): Promise<User> {
  const cleanEmail = sanitizeEmail(email);
  const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
  return cred.user;
}

export async function registerAdminWithEmailPassword(email: string, password: string): Promise<User> {
  const cleanEmail = sanitizeEmail(email);
  const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
  await sendEmailVerification(cred.user);
  return cred.user;
}

export async function sendAdminEmailLink(email: string): Promise<void> {
  const cleanEmail = sanitizeEmail(email);
  await sendSignInLinkToEmail(auth, cleanEmail, {
    url: `${window.location.origin}/admin`,
    handleCodeInApp: true,
  });
  window.localStorage.setItem(PENDING_EMAIL_KEY, cleanEmail);
}

export function isIncomingEmailLink(): boolean {
  return isSignInWithEmailLink(auth, window.location.href);
}

export function getStoredPendingEmail(): string {
  return window.localStorage.getItem(PENDING_EMAIL_KEY) || '';
}

export async function completeEmailLinkSignIn(providedEmail?: string): Promise<User | null> {
  if (!isSignInWithEmailLink(auth, window.location.href)) return null;
  const email = sanitizeEmail(providedEmail || window.localStorage.getItem(PENDING_EMAIL_KEY) || '');
  if (!email) {
    throw new Error('NEED_EMAIL_CONFIRMATION');
  }
  const result = await signInWithEmailLink(auth, email, window.location.href);
  window.localStorage.removeItem(PENDING_EMAIL_KEY);
  window.history.replaceState({}, document.title, window.location.pathname);
  return result.user;
}

export async function resendVerificationEmail(): Promise<void> {
  if (!auth.currentUser) return;
  await sendEmailVerification(auth.currentUser);
}

export async function refreshEmailVerification(): Promise<boolean> {
  if (!auth.currentUser) return false;
  await auth.currentUser.reload();
  await auth.currentUser.getIdToken(true);
  return Boolean(auth.currentUser.emailVerified);
}

export async function requestPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, sanitizeEmail(email));
}

export async function changeAdminPassword(newPassword: string): Promise<void> {
  if (!auth.currentUser) throw new Error('Not authenticated');
  await updatePassword(auth.currentUser, newPassword);
}

export async function signOutAdmin(): Promise<void> {
  await signOut(auth);
}

export async function checkIsAdmin(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  if (user.email?.toLowerCase() === ADMIN_EMAIL) return true;
  const path = `admins/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchAdminLogsForDay(day: string): Promise<DailyLog[]> {
  const path = 'dailyLogs';
  try {
    const q = query(collection(db, path), where('day', '==', day), limit(250));
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<DailyLog, 'id'>),
    }));
    rows.sort((a, b) => a.studentName.localeCompare(b.studentName));
    return rows;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAdminRecentLogs(): Promise<DailyLog[]> {
  const path = 'dailyLogs';
  try {
    const q = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(400));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<DailyLog, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAdminReferrals(): Promise<Referral[]> {
  const path = 'referrals';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(250));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Referral, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateReferralStatusByAdmin(
  referralId: string,
  status: 'submitted' | 'verified',
): Promise<void> {
  const path = `referrals/${referralId}`;
  try {
    await updateDoc(doc(db, 'referrals', referralId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function mapAuthErrorAmharic(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code)
      : '';
  const msg = error instanceof Error ? error.message : String(error);

  if (code === 'auth/permission-denied-on-the-service') {
    return 'የአገልግሎቱ ፍቃድ አልተገኘም። እባክዎ የመግቢያ ገጹን አድሰው በአድሚን ኢሜይል (alfewz18@gmail.com) ይግቡ።';
  }
  if (code === 'auth/operation-not-allowed' || code === 'auth/configuration-not-found') {
    return 'AUTH_PROVIDER_DISABLED';
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'ኢሜይል ወይም የይለፍ ቃል ትክክል አይደለም።';
  }
  if (code === 'auth/email-already-in-use') {
    return 'ይህ ኢሜይል ቀድሞ ተመዝግቧል። «ግባ» የሚለውን ይጠቀሙ።';
  }
  if (code === 'auth/weak-password') {
    return 'የይለፍ ቃሉ ቢያንስ 6 ፊደላት/ቁጥሮች መሆን አለበት።';
  }
  if (code === 'auth/invalid-email') {
    return 'እባክዎ ትክክለኛ የኢሜይል አድራሻ ያስገቡ።';
  }
  if (code === 'auth/popup-closed-by-user') {
    return 'የመግቢያ መስኮቱ ተዘግቷል። እባክዎ እንደገና ይሞክሩ።';
  }
  if (code === 'auth/popup-blocked') {
    return 'ብቅ-ባይ መስኮቱ (Popup) በአሳሹ ታግዷል። እባክዎ ፍቀዱና እንደገና ይሞክሩ።';
  }
  if (code === 'auth/too-many-requests') {
    return 'ብዙ ሙከራዎች ተደርገዋል። ትንሽ ቆይተው እንደገና ይሞክሩ።';
  }
  if (msg === 'NEED_EMAIL_CONFIRMATION') {
    return 'መግባትዎን ለማጠናቀቅ ኢሜይልዎን ያስገቡ።';
  }
  return 'መግባት አልተቻለም። ኢሜይልዎን አረጋግጠው እንደገና ይሞክሩ።';
}
