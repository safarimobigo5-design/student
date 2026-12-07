import { FormEvent, useMemo, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { updateStudentProfile } from '../services/deenService';
import {
  computeStreaks,
  countCompletedCoreTasks,
  DAILY_TASKS,
  DailyLog,
  getRecentDayKeys,
  LIMITS,
  Referral,
  StudentProfile,
} from '../types';

interface ProgressHistoryViewProps {
  profile: StudentProfile;
  logs: DailyLog[];
  referrals: Referral[];
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onProfileUpdated: (updated: StudentProfile) => void;
  onSwitchStudentName: () => void;
}

export function ProgressHistoryView({
  profile,
  logs,
  referrals,
  darkMode,
  onToggleDarkMode,
  onProfileUpdated,
  onSwitchStudentName,
}: ProgressHistoryViewProps) {
  const [fullName, setFullName] = useState(profile.fullName);
  const [monthlyGoal, setMonthlyGoal] = useState(profile.monthlyGoal || 3);
  const [profileStatus, setProfileStatus] = useState<string | null>(null);

  const last30Days = useMemo(() => getRecentDayKeys(30).reverse(), []);
  const logsByDay = useMemo(() => {
    const map = new Map<string, DailyLog>();
    for (const l of logs) map.set(l.day, l);
    return map;
  }, [logs]);

  const streaks = useMemo(() => computeStreaks(logs), [logs]);
  const totalDaysLogged = logs.length;
  const perfectDays = logs.filter((l) => countCompletedCoreTasks(l) === 5).length;

  const taskTotals = useMemo(() => {
    return DAILY_TASKS.map((task) => {
      const doneCount = logs.filter((l) => l[task.key]).length;
      const pct = totalDaysLogged > 0 ? Math.round((doneCount / totalDaysLogged) * 100) : 0;
      return { ...task, doneCount, pct };
    });
  }, [logs, totalDaysLogged]);

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    setProfileStatus('በማስቀመጥ ላይ…');
    try {
      await updateStudentProfile(profile.uid, fullName, monthlyGoal);
      onProfileUpdated({
        ...profile,
        fullName: fullName.trim().slice(0, LIMITS.FULL_NAME_MAX),
        monthlyGoal,
      });
      setProfileStatus('መረጃው ተስተካክሏል ✓');
    } catch {
      setProfileStatus('ማስቀመጥ አልተቻለም።');
    }
  }

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 pb-24 lg:px-8 lg:pb-12">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 pb-4 dark:border-emerald-950">
        <div>
          <h1 className="text-2xl font-bold text-stone-900 dark:text-stone-100">
            የ30 ቀን ታሪክ እና መገለጫ
          </h1>
          <p className="mt-0.5 text-sm text-stone-500 dark:text-stone-400">
            {profile.fullName} · አልፈውዝ የቁርአን ማዕከል
          </p>
        </div>

        <button
          type="button"
          onClick={onToggleDarkMode}
          className="flex min-h-[42px] items-center gap-2 rounded-xl border border-stone-200 bg-white px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50 dark:border-emerald-950 dark:bg-[#13201B] dark:text-stone-200 dark:hover:bg-emerald-950/50"
        >
          {darkMode ? <Sun className="size-4" /> : <Moon className="size-4" />}
          <span>{darkMode ? 'ብርሃን ገጽታ' : 'ጨለማ ገጽታ'}</span>
        </button>
      </div>

      {/* Overview Stats */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-emerald-950 dark:bg-[#13201B]">
          <p className="text-xs text-stone-500 dark:text-stone-400">አሁን ያለ Streak</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#1D6B53] tabular-nums dark:text-emerald-400">
            {streaks.current} ቀን
          </p>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-emerald-950 dark:bg-[#13201B]">
          <p className="text-xs text-stone-500 dark:text-stone-400">ሙሉ 5/5 ቀናት</p>
          <p className="mt-1 font-mono text-2xl font-bold text-stone-900 tabular-nums dark:text-stone-100">
            {perfectDays} / {totalDaysLogged}
          </p>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-emerald-950 dark:bg-[#13201B]">
          <p className="text-xs text-stone-500 dark:text-stone-400">ምርጥ ተከታታይ ሪከርድ</p>
          <p className="mt-1 font-mono text-2xl font-bold text-stone-900 tabular-nums dark:text-stone-100">
            {streaks.best} ቀን
          </p>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-emerald-950 dark:bg-[#13201B]">
          <p className="text-xs text-stone-500 dark:text-stone-400">ጠቅላላ የተጋበዙ ተማሪዎች</p>
          <p className="mt-1 font-mono text-2xl font-bold text-stone-900 tabular-nums dark:text-stone-100">
            {referrals.length}
          </p>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-12">
        <section className="space-y-6 lg:col-span-7">
          <div className="rounded-xl border border-stone-200 bg-white p-5 dark:border-emerald-950 dark:bg-[#13201B]">
            <h2 className="text-base font-bold text-stone-900 dark:text-stone-100">
              ያለፉት 30 ቀናት ካርታ
            </h2>
            <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
              በእያንዳንዱ ቀን የተጠናቀቁ ተግባራት ብዛት (ከ0 እስከ 5)
            </p>
            <div className="mt-4 grid grid-cols-6 gap-2 sm:grid-cols-10">
              {last30Days.map((dayKey) => {
                const log = logsByDay.get(dayKey);
                const count = countCompletedCoreTasks(log);
                const d = new Date(`${dayKey}T12:00:00`);
                const tone =
                  count === 5
                    ? 'bg-[#1D6B53] text-white border-[#1D6B53]'
                    : count >= 3
                      ? 'bg-[#1D6B53]/30 text-stone-900 border-[#1D6B53]/40 dark:text-emerald-100'
                      : count >= 1
                        ? 'bg-amber-100 text-amber-900 border-amber-200 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-900'
                        : 'bg-stone-50 text-stone-400 border-stone-200 dark:bg-[#0D1512] dark:border-emerald-950';
                return (
                  <div
                    key={dayKey}
                    title={`${dayKey}: ${count}/5`}
                    className={`flex flex-col items-center justify-center rounded-lg border py-2 text-xs ${tone}`}
                  >
                    <span className="font-mono font-semibold tabular-nums">{d.getDate()}</span>
                    <span className="font-mono text-[10px] opacity-80 tabular-nums">{count}/5</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-stone-200 bg-white p-5 dark:border-emerald-950 dark:bg-[#13201B]">
            <h2 className="text-base font-bold text-stone-900 dark:text-stone-100">
              የእያንዳንዱ ተግባር አፈጻጸም
            </h2>
            <div className="mt-4 space-y-3.5">
              {taskTotals.map((t) => (
                <div key={t.key} className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium text-stone-800 dark:text-stone-200">{t.label}</span>
                    <span className="font-mono text-xs text-stone-500 tabular-nums dark:text-stone-400">
                      {t.doneCount} ቀን ({t.pct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-stone-100 dark:bg-[#0D1512]">
                    <div
                      className="h-full rounded-full bg-[#1D6B53] dark:bg-emerald-500"
                      style={{ width: `${t.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="space-y-4 lg:col-span-5">
          <form
            onSubmit={(e) => void handleSaveProfile(e)}
            className="space-y-4 rounded-xl border border-stone-200 bg-white p-5 dark:border-emerald-950 dark:bg-[#13201B]"
          >
            <h2 className="text-base font-bold text-stone-900 dark:text-stone-100">
              የተማሪ መገለጫ
            </h2>
            <div>
              <label htmlFor="profile-name" className="block text-sm font-medium text-stone-700 dark:text-stone-300">
                ሙሉ ስም
              </label>
              <input
                id="profile-name"
                type="text"
                required
                maxLength={LIMITS.FULL_NAME_MAX}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-stone-200 bg-stone-50/70 px-3 py-2.5 text-sm outline-none focus:border-[#1D6B53] dark:border-emerald-950 dark:bg-[#0D1512] dark:text-stone-100"
              />
            </div>

            <div>
              <label htmlFor="profile-goal" className="block text-sm font-medium text-stone-700 dark:text-stone-300">
                ወርሃዊ የተማሪ ማስመዝገብ ግብ
              </label>
              <input
                id="profile-goal"
                type="number"
                min={LIMITS.MONTHLY_GOAL_MIN}
                max={LIMITS.MONTHLY_GOAL_MAX}
                value={monthlyGoal}
                onChange={(e) => setMonthlyGoal(Number(e.target.value) || 3)}
                className="mt-1.5 w-full rounded-xl border border-stone-200 bg-stone-50/70 px-3 py-2.5 font-mono text-sm tabular-nums outline-none focus:border-[#1D6B53] dark:border-emerald-950 dark:bg-[#0D1512] dark:text-stone-100"
              />
            </div>

            {profileStatus && (
              <p className="text-xs text-stone-600 dark:text-stone-300">{profileStatus}</p>
            )}

            <button
              type="submit"
              className="min-h-[44px] w-full rounded-xl bg-[#1D6B53] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#165441]"
            >
              መረጃ አስቀምጥ
            </button>
          </form>

          <div className="rounded-xl border border-stone-200 bg-white p-5 dark:border-emerald-950 dark:bg-[#13201B]">
            <h2 className="text-base font-bold text-stone-900 dark:text-stone-100">
              ስም ቀይር
            </h2>
            <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
              ይህንን ስልክ ወይም ኮምፒውተር ለሌላ ተማሪ ለመስጠት ከፈለጉ ስም ቀይር የሚለውን ይጫኑ።
            </p>
            <button
              type="button"
              onClick={onSwitchStudentName}
              className="mt-4 min-h-[44px] w-full rounded-xl border border-stone-300 px-4 py-2.5 text-sm font-semibold text-stone-800 hover:bg-stone-50 dark:border-emerald-950 dark:text-stone-200 dark:hover:bg-emerald-950/50"
            >
              ስም ቀይር
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}
