import { FormEvent, useEffect, useMemo, useState } from 'react';
import { Check, Mail, Minus, Plus, Trash2, UserPlus, Volume2 } from 'lucide-react';
import { ADMIN_EMAIL } from '../firebase';
import {
  addStudentReferral,
  deleteStudentReferral,
  saveDailyLog,
} from '../services/deenService';
import {
  computeStreaks,
  countCompletedCoreTasks,
  DAILY_TASKS,
  DailyLog,
  DailyTaskKey,
  EMPTY_TASK_STATE,
  getMonthKey,
  getRecentDayKeys,
  getTodayKey,
  LIMITS,
  Referral,
  StudentProfile,
} from '../types';

interface DailyTrackerViewProps {
  profile: StudentProfile;
  logs: DailyLog[];
  referrals: Referral[];
  onLogSaved: (saved: DailyLog) => void;
  onReferralsChanged: (updated: Referral[]) => void;
  onOpenHistory: () => void;
}

export function DailyTrackerView({
  profile,
  logs,
  referrals,
  onLogSaved,
  onReferralsChanged,
  onOpenHistory,
}: DailyTrackerViewProps) {
  const recentDays = useMemo(() => getRecentDayKeys(7), []);
  const [selectedDay, setSelectedDay] = useState<string>(getTodayKey());
  const [saveStatus, setSaveStatus] = useState<string>('');
  const [noteDraft, setNoteDraft] = useState<string>('');

  const [invitedName, setInvitedName] = useState('');
  const [invitedContact, setInvitedContact] = useState('');
  const [refError, setRefError] = useState<string | null>(null);
  const [refBusy, setRefBusy] = useState(false);

  const logsByDay = useMemo(() => {
    const map = new Map<string, DailyLog>();
    for (const item of logs) {
      map.set(item.day, item);
    }
    return map;
  }, [logs]);

  const activeLog = logsByDay.get(selectedDay);
  const monthKey = getMonthKey(selectedDay);
  const monthReferrals = useMemo(
    () => referrals.filter((r) => r.monthKey === monthKey),
    [referrals, monthKey],
  );

  const tasksState: Record<DailyTaskKey, boolean> = activeLog
    ? {
        salah: activeLog.salah,
        quran: activeLog.quran,
        adhkar: activeLog.adhkar,
        qiraat: activeLog.qiraat,
        witr: activeLog.witr,
      }
    : EMPTY_TASK_STATE;

  const registeredCount = activeLog ? activeLog.registered : monthReferrals.length;
  const completedCount = countCompletedCoreTasks(activeLog);
  const streaks = useMemo(() => computeStreaks(logs), [logs]);

  useEffect(() => {
    setNoteDraft(activeLog?.note ?? '');
  }, [selectedDay, activeLog?.note]);

  async function persistDay(
    nextTasks: Record<DailyTaskKey, boolean>,
    nextRegistered: number,
    nextNote: string,
  ) {
    // Optimistic immediate UI update
    const optimistic: DailyLog = {
      id: `${profile.uid}_${selectedDay}`,
      uid: profile.uid,
      studentName: profile.fullName,
      day: selectedDay,
      ...nextTasks,
      registered: nextRegistered,
      note: nextNote,
    };
    onLogSaved(optimistic);
    setSaveStatus('በመላክ ላይ…');
    try {
      const saved = await saveDailyLog({
        uid: profile.uid,
        studentName: profile.fullName,
        day: selectedDay,
        tasks: nextTasks,
        registered: nextRegistered,
        note: nextNote,
        existsAlready: Boolean(activeLog),
      });
      onLogSaved(saved);
      setSaveStatus('ለአድሚን ተልኳል ✓');
    } catch {
      setSaveStatus('አልተላከም፣ እንደገና ይሞክሩ');
    }
  }

  function toggleTask(key: DailyTaskKey) {
    const nextTasks = { ...tasksState, [key]: !tasksState[key] };
    void persistDay(nextTasks, registeredCount, noteDraft);
  }

  function updateRegistered(delta: number) {
    const nextReg = Math.max(0, Math.min(LIMITS.REGISTERED_MAX, registeredCount + delta));
    void persistDay(tasksState, nextReg, noteDraft);
  }

  async function handleAddReferral(e: FormEvent) {
    e.preventDefault();
    setRefError(null);
    setRefBusy(true);
    try {
      const created = await addStudentReferral({
        uid: profile.uid,
        referrerName: profile.fullName,
        invitedName,
        invitedContact,
        dayKey: selectedDay,
      });
      onReferralsChanged([created, ...referrals]);
      setInvitedName('');
      setInvitedContact('');
      const nextReg = Math.max(registeredCount, monthReferrals.length + 1);
      await persistDay(tasksState, nextReg, noteDraft);
    } catch (err) {
      setRefError(err instanceof Error ? err.message : 'መመዝገብ አልተቻለም');
    } finally {
      setRefBusy(false);
    }
  }

  async function handleDeleteReferral(refId: string) {
    await deleteStudentReferral(profile.uid, refId);
    onReferralsChanged(referrals.filter((r) => r.id !== refId));
  }

  const goalTarget = profile.monthlyGoal || 3;
  const referralCountForGoal = Math.max(monthReferrals.length, registeredCount);
  const progressPercent = Math.round((completedCount / DAILY_TASKS.length) * 100);

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 pb-24 lg:px-8 lg:pb-12">
      {/* Header & Date Strip */}
      <section className="flex flex-col gap-4 border-b border-stone-200 pb-5 sm:flex-row sm:items-end sm:justify-between dark:border-emerald-950">
        <div>
          <p className="text-xs font-medium text-stone-500 dark:text-stone-400">
            <span>አልፈውዝ የቁርአን ማዕከል</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{selectedDay}</span>
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-stone-900 sm:text-3xl dark:text-stone-100">
            አሰላሙ ዐለይኩም፣ {profile.fullName}
          </h1>
        </div>

        {/* 7-Day Horizontal Scroller */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {recentDays
            .slice()
            .reverse()
            .map((dayKey) => {
              const d = new Date(`${dayKey}T12:00:00`);
              const dayNum = d.getDate();
              const weekday = d.toLocaleDateString('en-US', { weekday: 'short' });
              const isSelected = dayKey === selectedDay;
              const dayLog = logsByDay.get(dayKey);
              const done = countCompletedCoreTasks(dayLog);
              return (
                <button
                  key={dayKey}
                  type="button"
                  onClick={() => setSelectedDay(dayKey)}
                  className={`flex min-h-[48px] min-w-[54px] shrink-0 flex-col items-center justify-center rounded-xl border px-2.5 py-1.5 text-xs transition-colors ${
                    isSelected
                      ? 'border-[#1D6B53] bg-[#1D6B53] text-white'
                      : 'border-stone-200 bg-white text-stone-700 hover:border-stone-300 dark:border-emerald-950 dark:bg-[#13201B] dark:text-stone-300'
                  }`}
                >
                  <span className="text-[11px] opacity-80">{weekday}</span>
                  <span className="font-mono text-sm font-bold tabular-nums">{dayNum}</span>
                  <span
                    className={`mt-0.5 font-mono text-[10px] tabular-nums ${
                      isSelected ? 'text-emerald-100' : 'text-stone-400'
                    }`}
                  >
                    {done}/5
                  </span>
                </button>
              );
            })}
        </div>
      </section>

      {/* Main 2-Column Workspace */}
      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        <section className="space-y-4 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-stone-900 dark:text-stone-100">
              የዕለቱ 5 ዋና የኢባዳ ተግባራት
            </h2>
            <span className="font-mono text-sm font-semibold text-[#1D6B53] tabular-nums dark:text-emerald-400">
              {completedCount}/{DAILY_TASKS.length} ({progressPercent}%)
            </span>
          </div>

          <ul className="space-y-2.5">
            {DAILY_TASKS.map((task, idx) => {
              const checked = tasksState[task.key];
              return (
                <li key={task.key}>
                  <button
                    type="button"
                    onClick={() => toggleTask(task.key)}
                    className={`flex min-h-[64px] w-full items-center gap-4 rounded-xl border p-4 text-left transition-colors ${
                      checked
                        ? 'border-[#1D6B53] bg-[#1D6B53] text-white'
                        : 'border-stone-200 bg-white text-stone-900 hover:border-[#1D6B53]/50 dark:border-emerald-950 dark:bg-[#13201B] dark:text-stone-100'
                    }`}
                  >
                    <span
                      className={`grid size-9 shrink-0 place-items-center rounded-full border-2 font-mono text-sm font-bold tabular-nums ${
                        checked
                          ? 'border-white bg-white/15 text-white'
                          : 'border-stone-300 text-stone-600 dark:border-emerald-800 dark:text-stone-300'
                      }`}
                    >
                      {checked ? <Check className="size-4" /> : idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold leading-snug">{task.label}</p>
                      <p
                        className={`mt-0.5 text-xs ${
                          checked ? 'text-emerald-100' : 'text-stone-500 dark:text-stone-400'
                        }`}
                      >
                        {task.description}
                      </p>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>

          {/* Task 6: Monthly Referral Counter + Direct Name Entry (No Email Required) */}
          <div className="space-y-4 rounded-xl border border-stone-200 bg-white p-5 dark:border-emerald-950 dark:bg-[#13201B]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-semibold text-stone-900 dark:text-stone-100">
                  6. በዚህ ወር {goalTarget} እና ከዚያ በላይ ተማሪ ማስመዝገብ
                </h3>
                <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
                  የጋበዙትን ተማሪ ስም እዚህ በቀጥታ ይመዝግቡ (ኢሜይል አያስፈልግም)።
                </p>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  aria-label="ቀንስ"
                  onClick={() => updateRegistered(-1)}
                  className="flex size-10 items-center justify-center rounded-full border border-stone-200 text-stone-700 hover:bg-stone-50 dark:border-emerald-950 dark:text-stone-200 dark:hover:bg-emerald-950/50"
                >
                  <Minus className="size-4" />
                </button>
                <span className="min-w-[3ch] text-center font-mono text-2xl font-bold tabular-nums text-stone-900 dark:text-stone-100">
                  {referralCountForGoal}
                </span>
                <button
                  type="button"
                  aria-label="ጨምር"
                  onClick={() => updateRegistered(1)}
                  className="flex size-10 items-center justify-center rounded-full bg-[#D9A441] text-stone-950 hover:bg-[#c79333]"
                >
                  <Plus className="size-4" />
                </button>
              </div>
            </div>

            <form onSubmit={(e) => void handleAddReferral(e)} className="grid gap-2.5 sm:grid-cols-12">
              <input
                type="text"
                required
                maxLength={LIMITS.FULL_NAME_MAX}
                value={invitedName}
                onChange={(e) => setInvitedName(e.target.value)}
                placeholder="የተጋበዘ ተማሪ ሙሉ ስም"
                className="rounded-xl border border-stone-200 bg-stone-50/70 px-3 py-2.5 text-sm outline-none focus:border-[#1D6B53] sm:col-span-5 dark:border-emerald-950 dark:bg-[#0D1512] dark:text-stone-100"
              />
              <input
                type="text"
                maxLength={LIMITS.CONTACT_MAX}
                value={invitedContact}
                onChange={(e) => setInvitedContact(e.target.value)}
                placeholder="ስልክ ወይም ማስታወሻ (አማራጭ)"
                className="rounded-xl border border-stone-200 bg-stone-50/70 px-3 py-2.5 text-sm outline-none focus:border-[#1D6B53] sm:col-span-5 dark:border-emerald-950 dark:bg-[#0D1512] dark:text-stone-100"
              />
              <button
                type="submit"
                disabled={refBusy || !invitedName.trim()}
                className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#1D6B53] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#165441] disabled:opacity-50 sm:col-span-2 whitespace-nowrap"
              >
                <UserPlus className="size-4 shrink-0" />
                <span>መዝግብ</span>
              </button>
            </form>

            {refError && (
              <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                {refError}
              </p>
            )}

            {monthReferrals.length > 0 && (
              <ul className="divide-y divide-stone-100 border-t border-stone-100 pt-2 dark:divide-emerald-950/60 dark:border-emerald-950/60">
                {monthReferrals.map((refItem) => (
                  <li key={refItem.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-stone-900 dark:text-stone-100">
                        {refItem.invitedName}
                      </p>
                      <p className="truncate text-xs text-stone-500 dark:text-stone-400">
                        {refItem.invitedContact ? `${refItem.invitedContact} · ` : ''}
                        {refItem.status === 'verified' ? 'በአድሚን የተረጋገጠ' : 'የተላከ'}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label="ሰርዝ"
                      onClick={() => void handleDeleteReferral(refItem.id)}
                      className="flex size-9 shrink-0 items-center justify-center rounded-lg text-stone-400 hover:bg-stone-100 hover:text-red-600 dark:hover:bg-emerald-950/50"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Daily Reflection Note */}
          <div className="space-y-2.5 rounded-xl border border-stone-200 bg-white p-5 dark:border-emerald-950 dark:bg-[#13201B]">
            <div className="flex items-center justify-between">
              <label htmlFor="daily-note" className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                የዕለቱ ማስታወሻ (ቁርአን ሱራ/አያት ወይም ዱዓ)
              </label>
              <span className="font-mono text-xs text-stone-400 tabular-nums">
                {noteDraft.length}/{LIMITS.NOTE_MAX}
              </span>
            </div>
            <textarea
              id="daily-note"
              rows={2}
              maxLength={LIMITS.NOTE_MAX}
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              placeholder="ዛሬ የቀራሁት ሱራ ወይም ልዩ የኢባዳ ማስታወሻ…"
              className="w-full rounded-xl border border-stone-200 bg-stone-50/70 p-3 text-sm text-stone-900 outline-none focus:border-[#1D6B53] dark:border-emerald-950 dark:bg-[#0D1512] dark:text-stone-100"
            />
            <div className="flex items-center justify-between gap-3">
              <p role="status" className="text-xs text-stone-500 dark:text-stone-400">
                {saveStatus || 'ማንኛውም ለውጥ በቀጥታ ለአድሚን ይላካል።'}
              </p>
              <button
                type="button"
                onClick={() => void persistDay(tasksState, registeredCount, noteDraft)}
                className="rounded-xl border border-[#1D6B53] px-4 py-2 text-xs font-semibold text-[#1D6B53] hover:bg-[#1D6B53]/5 dark:border-emerald-500 dark:text-emerald-400"
              >
                ማስታወሻ አስቀምጥ
              </button>
            </div>
          </div>
        </section>

        {/* Right 5 Columns: Summary Stats & Audio Guidance */}
        <aside className="space-y-4 lg:col-span-5">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-emerald-950 dark:bg-[#13201B]">
              <p className="text-xs text-stone-500 dark:text-stone-400">ተከታታይ ቀናት (Streak)</p>
              <p className="mt-1 font-mono text-2xl font-bold text-[#1D6B53] tabular-nums dark:text-emerald-400">
                {streaks.current} ቀን
              </p>
              <p className="mt-0.5 font-mono text-xs text-stone-400 tabular-nums">
                ምርጥ ሪከርድ: {streaks.best} ቀን
              </p>
            </div>

            <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-emerald-950 dark:bg-[#13201B]">
              <p className="text-xs text-stone-500 dark:text-stone-400">የወሩ ግብዣዎች</p>
              <p className="mt-1 font-mono text-2xl font-bold text-stone-900 tabular-nums dark:text-stone-100">
                {referralCountForGoal} / {goalTarget}
              </p>
              <p className="mt-0.5 text-xs text-stone-400">
                {referralCountForGoal >= goalTarget ? 'ግቡ ተሳክቷል' : 'በሂደት ላይ'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenHistory}
            className="flex min-h-[44px] w-full items-center justify-between rounded-xl border border-stone-200 bg-white px-4 py-3 text-sm font-semibold text-stone-800 transition-colors hover:border-[#1D6B53] dark:border-emerald-950 dark:bg-[#13201B] dark:text-stone-200"
          >
            <span>የ30 ቀን ታሪክ እና እድገት ይመልከቱ</span>
            <span className="font-mono text-xs text-[#1D6B53] dark:text-emerald-400">ክፈት →</span>
          </button>

          <div
            aria-label="የቻሌንጅ ማስታወሻ"
            className="space-y-3 rounded-xl border border-stone-200 bg-white p-5 text-sm leading-7 dark:border-emerald-950 dark:bg-[#13201B]"
          >
            <p className="font-semibold text-[#1D6B53] dark:text-emerald-400">
              ያስታውሱ፦ ተግባራቱን ሲፈጽሙ ብቻ ይሙሉ።
            </p>
            <p className="text-stone-600 dark:text-stone-300">
              ያልፈጸሙትን ተግባር እንደተጠናቀቀ አይምረጡ። እያንዳንዱ መዝገብ ከአላህ ፊት በታማኝነት የሚቀርብ ነው።
            </p>
            <p className="text-xs text-stone-600 dark:text-stone-400">
              ለአድሚን መልዕክት ወይም ጥያቄ፦{' '}
              <a
                href={`mailto:${ADMIN_EMAIL}`}
                className="inline-flex items-center gap-1 font-medium text-[#1D6B53] underline underline-offset-4 dark:text-emerald-400"
              >
                <Mail className="size-3.5" />
                <span>{ADMIN_EMAIL}</span>
              </a>
            </p>

            <div className="space-y-2 border-t border-stone-100 pt-3 dark:border-emerald-950/60">
              <div className="flex items-center gap-2 font-medium text-stone-900 dark:text-stone-100">
                <Volume2 className="size-4 text-[#1D6B53] dark:text-emerald-400" />
                <span>ሁሉንም ተግባራት በድምፅ ያዳምጡ</span>
              </div>
              <audio
                src="/media/challenge-guidance.mp3"
                controls
                preload="none"
                aria-label="የሁሉም ተግባራት ድምፅ መመሪያ"
                className="w-full"
              />
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
