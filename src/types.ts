export const ADMIN_EMAIL = 'alfewz18@gmail.com';

export type DailyTaskKey = 'salah' | 'quran' | 'adhkar' | 'qiraat' | 'witr';

export interface DailyTaskDefinition {
  key: DailyTaskKey;
  label: string;
  description: string;
}

export const DAILY_TASKS: DailyTaskDefinition[] = [
  {
    key: 'salah',
    label: 'ሶላትን በወቅቱ መስገድ',
    description: 'አምስቱንም ግዴታ ሶላቶች በወቅታቸውና በትኩረት መስገድ',
  },
  {
    key: 'quran',
    label: 'የ20 ደቂቃ ቁርኣን ሙራጀዓ',
    description: 'በየቀኑ ቢያንስ 20 ደቂቃ የቁርኣን ንባብና ክለሳ ማድረግ',
  },
  {
    key: 'adhkar',
    label: 'አዝካሩ ሶባሕ ወል መሳእ',
    description: 'የጠዋትና የማታ አዝካሮችን በዘላቂነት ማንበብ',
  },
  {
    key: 'qiraat',
    label: 'መደበኛ ቂርኣት በሰዓቱ መገኘት',
    description: 'የቁርኣን ማዕከሉን መደበኛ ክፍለ-ጊዜ በሰዓቱ መከታተል',
  },
  {
    key: 'witr',
    label: 'ከዒሻእ በኋላ ዊትር',
    description: 'ቀኑን በዒባዳ ለማሳረግ የዊትር ሶላት መስገድ',
  },
];

export const EMPTY_TASK_STATE: Record<DailyTaskKey, boolean> = {
  salah: false,
  quran: false,
  adhkar: false,
  qiraat: false,
  witr: false,
};

export interface StudentProfile {
  uid: string;
  fullName: string;
  role: 'student';
  monthlyGoal: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DailyLog {
  id: string;
  uid: string;
  studentName: string;
  day: string; // YYYY-MM-DD
  salah: boolean;
  quran: boolean;
  adhkar: boolean;
  qiraat: boolean;
  witr: boolean;
  registered: number;
  note: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Referral {
  id: string;
  uid: string;
  referrerName: string;
  invitedName: string;
  invitedContact: string;
  monthKey: string; // YYYY-MM
  status: 'submitted' | 'verified';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const LIMITS = {
  FULL_NAME_MAX: 80,
  CONTACT_MAX: 120,
  EMAIL_MAX: 120,
  NOTE_MAX: 400,
  MONTHLY_GOAL_MIN: 1,
  MONTHLY_GOAL_MAX: 50,
  REGISTERED_MAX: 100,
};

export function sanitizeName(value: string): string {
  return value.trim().replace(/\s+/g, ' ').slice(0, LIMITS.FULL_NAME_MAX);
}

export function sanitizeEmail(value: string): string {
  return value.trim().toLowerCase().slice(0, LIMITS.EMAIL_MAX);
}

export function sanitizeContact(value: string): string {
  return value.trim().slice(0, LIMITS.CONTACT_MAX);
}

export function sanitizeNote(value: string): string {
  return value.slice(0, LIMITS.NOTE_MAX);
}

export function isValidEmailFormat(email: string): boolean {
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email);
}

export function getTodayKey(): string {
  return new Date().toLocaleDateString('en-CA');
}

export function getMonthKey(dayKey: string): string {
  return dayKey.slice(0, 7);
}

export function getRecentDayKeys(daysCount: number): string[] {
  const result: string[] = [];
  const base = new Date();
  for (let i = 0; i < daysCount; i += 1) {
    const d = new Date(base);
    d.setDate(base.getDate() - i);
    result.push(d.toLocaleDateString('en-CA'));
  }
  return result;
}

export function countCompletedCoreTasks(log?: Partial<DailyLog> | null): number {
  if (!log) return 0;
  return DAILY_TASKS.reduce((acc, task) => acc + (log[task.key] ? 1 : 0), 0);
}

export function computeStreaks(logs: DailyLog[]): { current: number; best: number } {
  const completedDays = new Set(
    logs.filter((l) => countCompletedCoreTasks(l) === DAILY_TASKS.length).map((l) => l.day),
  );
  if (completedDays.size === 0) return { current: 0, best: 0 };

  const today = getTodayKey();
  const yesterdayDate = new Date();
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterday = yesterdayDate.toLocaleDateString('en-CA');

  let current = 0;
  const cursor = completedDays.has(today) ? today : completedDays.has(yesterday) ? yesterday : '';
  if (cursor) {
    const dateObj = new Date(`${cursor}T12:00:00`);
    while (completedDays.has(dateObj.toLocaleDateString('en-CA'))) {
      current += 1;
      dateObj.setDate(dateObj.getDate() - 1);
    }
  }

  const sorted = Array.from(completedDays).sort();
  let best = 0;
  let run = 0;
  let prevTime: number | null = null;
  for (const dayStr of sorted) {
    const t = new Date(`${dayStr}T12:00:00`).getTime();
    if (prevTime !== null && Math.round((t - prevTime) / 86400000) === 1) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > best) best = run;
    prevTime = t;
  }

  return { current, best };
}
