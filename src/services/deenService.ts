import {
  DailyLog,
  DailyTaskKey,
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
const ADMIN_TOKEN_KEY = 'alfewz_admin_token';

function safeStorageGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeStorageSet(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // ignore storage restrictions
  }
}

function safeStorageRemove(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // ignore storage restrictions
  }
}

async function apiJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers ?? {}),
    },
  });
  const body = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(body.error || `Request failed (${res.status})`);
  }
  return body;
}

// --- Student Identity & Sync (No Email Required) ---

export function getOrCreateStudentToken(): string {
  const existing = safeStorageGet(STUDENT_ID_KEY);
  if (existing && /^[a-zA-Z0-9_-]{16,128}$/.test(existing)) {
    return existing;
  }
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
  const token = `std_${randomPart}`.slice(0, 48);
  safeStorageSet(STUDENT_ID_KEY, token);
  return token;
}

export function getSavedStudentProfile(): StudentProfile | null {
  const name = sanitizeName(safeStorageGet(STUDENT_NAME_KEY) || '');
  if (!name) return null;
  const uid = getOrCreateStudentToken();
  const goalRaw = Number(safeStorageGet(STUDENT_GOAL_KEY) || 3);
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
  safeStorageRemove(STUDENT_NAME_KEY);
}

export async function registerOrLoadStudentProfile(fullName: string): Promise<StudentProfile> {
  const uid = getOrCreateStudentToken();
  const cleanName = sanitizeName(fullName);
  if (!cleanName) throw new Error('እባክዎ ሙሉ ስምዎን ያስገቡ');

  safeStorageSet(STUDENT_NAME_KEY, cleanName);
  const { profile } = await apiJson<{ profile: StudentProfile }>('/api/student/profile', {
    method: 'POST',
    body: JSON.stringify({ uid, fullName: cleanName }),
  });
  safeStorageSet(STUDENT_GOAL_KEY, String(profile.monthlyGoal || 3));
  return profile;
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
  safeStorageSet(STUDENT_NAME_KEY, cleanName);
  safeStorageSet(STUDENT_GOAL_KEY, String(clampedGoal));
  await apiJson<{ profile: StudentProfile }>('/api/student/profile', {
    method: 'POST',
    body: JSON.stringify({ uid, fullName: cleanName, monthlyGoal: clampedGoal }),
  });
}

export async function fetchStudentData(
  uid: string,
): Promise<{ logs: DailyLog[]; referrals: Referral[]; profile: StudentProfile | null }> {
  const cacheLogsKey = `alfewz_logs_${uid}`;
  const cacheRefsKey = `alfewz_refs_${uid}`;
  try {
    const data = await apiJson<{
      profile: StudentProfile | null;
      logs: DailyLog[];
      referrals: Referral[];
    }>(`/api/student/data/${encodeURIComponent(uid)}`);
    safeStorageSet(cacheLogsKey, JSON.stringify(data.logs));
    safeStorageSet(cacheRefsKey, JSON.stringify(data.referrals));
    return data;
  } catch (err) {
    try {
      const logsRaw = safeStorageGet(cacheLogsKey);
      const refsRaw = safeStorageGet(cacheRefsKey);
      if (logsRaw || refsRaw) {
        const parsedLogs = logsRaw ? JSON.parse(logsRaw) : [];
        const parsedRefs = refsRaw ? JSON.parse(refsRaw) : [];
        return {
          profile: null,
          logs: Array.isArray(parsedLogs) ? (parsedLogs as DailyLog[]) : [],
          referrals: Array.isArray(parsedRefs) ? (parsedRefs as Referral[]) : [],
        };
      }
    } catch {
      // ignore parse errors
    }
    throw err;
  }
}

export async function saveDailyLog(params: {
  uid: string;
  studentName: string;
  day: string;
  tasks: Record<DailyTaskKey, boolean>;
  registered: number;
  note: string;
}): Promise<DailyLog> {
  const cleanName = sanitizeName(params.studentName) || 'ተማሪ';
  const cleanNote = sanitizeNote(params.note);
  const clampedRegistered = Math.max(
    0,
    Math.min(LIMITS.REGISTERED_MAX, Math.round(params.registered)),
  );

  const { log } = await apiJson<{ log: DailyLog }>('/api/student/logs', {
    method: 'POST',
    body: JSON.stringify({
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
    }),
  });

  try {
    const cacheLogsKey = `alfewz_logs_${params.uid}`;
    const existingRaw = safeStorageGet(cacheLogsKey);
    const parsedExisting = existingRaw ? JSON.parse(existingRaw) : [];
    const existingList: DailyLog[] = Array.isArray(parsedExisting)
      ? (parsedExisting as DailyLog[])
      : [];
    const nextList = [log, ...existingList.filter((i) => i.day !== log.day)].sort((a, b) =>
      b.day.localeCompare(a.day),
    );
    safeStorageSet(cacheLogsKey, JSON.stringify(nextList));
  } catch {
    // ignore cache write error
  }

  return log;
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

  const { referral } = await apiJson<{ referral: Referral }>('/api/student/referrals', {
    method: 'POST',
    body: JSON.stringify({
      uid: params.uid,
      referrerName: sanitizeName(params.referrerName) || 'ተማሪ',
      invitedName: cleanInvitedName,
      invitedContact: cleanContact,
      dayKey: params.dayKey,
    }),
  });
  return referral;
}

export async function deleteStudentReferral(uid: string, referralId: string): Promise<void> {
  await apiJson<{ ok: boolean }>(
    `/api/student/referrals/${encodeURIComponent(referralId)}?uid=${encodeURIComponent(uid)}`,
    { method: 'DELETE' },
  );
}

// --- Admin Email-Only Auth & Reporting ---

export function getAdminToken(): string {
  return safeStorageGet(ADMIN_TOKEN_KEY) || '';
}

export function clearAdminToken(): void {
  safeStorageRemove(ADMIN_TOKEN_KEY);
}

export async function getAdminAuthStatus(): Promise<{
  hasPassword: boolean;
  adminEmail: string;
  authenticated: boolean;
  email: string | null;
}> {
  const token = getAdminToken();
  return apiJson('/api/admin/status', {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
}

export async function setupAdminAccount(
  email: string,
  password: string,
): Promise<{ token: string; email: string }> {
  const res = await apiJson<{ token: string; email: string }>('/api/admin/setup', {
    method: 'POST',
    body: JSON.stringify({ email: sanitizeEmail(email), password }),
  });
  safeStorageSet(ADMIN_TOKEN_KEY, res.token);
  return res;
}

export async function loginAdminAccount(
  email: string,
  password: string,
): Promise<{ token: string; email: string }> {
  const res = await apiJson<{ token: string; email: string }>('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ email: sanitizeEmail(email), password }),
  });
  safeStorageSet(ADMIN_TOKEN_KEY, res.token);
  return res;
}

export async function changeAdminPassword(newPassword: string): Promise<void> {
  const token = getAdminToken();
  await apiJson<{ ok: boolean }>('/api/admin/change-password', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ newPassword }),
  });
}

export async function fetchAdminReports(day: string): Promise<{
  dailyLogs: DailyLog[];
  recentLogs: DailyLog[];
  referrals: Referral[];
}> {
  const token = getAdminToken();
  return apiJson(`/api/admin/reports?day=${encodeURIComponent(day)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function updateReferralStatusByAdmin(
  referralId: string,
  status: 'submitted' | 'verified',
): Promise<void> {
  const token = getAdminToken();
  await apiJson(`/api/admin/referrals/${encodeURIComponent(referralId)}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ status }),
  });
}
