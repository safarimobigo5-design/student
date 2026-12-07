import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Download, KeyRound, RefreshCw, Search } from 'lucide-react';
import {
  changeAdminPassword,
  clearAdminToken,
  fetchAdminReports,
  updateReferralStatusByAdmin,
} from '../services/deenService';
import {
  countCompletedCoreTasks,
  DAILY_TASKS,
  DailyLog,
  getTodayKey,
  Referral,
} from '../types';

interface AdminDashboardViewProps {
  adminEmail: string;
  onSignOut: () => void;
}

type AdminTab = 'daily' | 'monthly' | 'referrals';

function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    return `"${str.replace(/"/g, '""')}"`;
  };
  const csv = [
    headers.map(escapeCell).join(','),
    ...rows.map((r) => r.map(escapeCell).join(',')),
  ].join('\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function AdminDashboardView({ adminEmail, onSignOut }: AdminDashboardViewProps) {
  const [tab, setTab] = useState<AdminTab>('daily');
  const [selectedDay, setSelectedDay] = useState<string>(getTodayKey());
  const [searchTerm, setSearchTerm] = useState('');
  const [dailyLogs, setDailyLogs] = useState<DailyLog[]>([]);
  const [recentLogs, setRecentLogs] = useState<DailyLog[]>([]);
  const [referrals, setReferrals] = useState<Referral[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [showPwPanel, setShowPwPanel] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [pwStatus, setPwStatus] = useState<string | null>(null);
  const [pwBusy, setPwBusy] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await fetchAdminReports(selectedDay);
      setDailyLogs(data.dailyLogs);
      setRecentLogs(data.recentLogs);
      setReferrals(data.referrals);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('Unauthorized') || msg.includes('401')) {
        clearAdminToken();
        onSignOut();
        return;
      }
      setErrorMsg('መረጃውን መጫን አልተቻለም። የአድሚን ፍቃድዎን ያረጋግጡ።');
    } finally {
      setLoading(false);
    }
  }, [selectedDay, onSignOut]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const queryLower = searchTerm.trim().toLowerCase();

  const filteredDaily = useMemo(() => {
    if (!queryLower) return dailyLogs;
    return dailyLogs.filter((l) => l.studentName.toLowerCase().includes(queryLower));
  }, [dailyLogs, queryLower]);

  const dailyKpis = useMemo(() => {
    const totalStudents = dailyLogs.length;
    const perfect = dailyLogs.filter((l) => countCompletedCoreTasks(l) === 5).length;
    const totalScore = dailyLogs.reduce(
      (sum, l) => sum + countCompletedCoreTasks(l) + (l.registered >= 3 ? 1 : 0),
      0,
    );
    const avgPct = totalStudents > 0 ? Math.round((totalScore / (totalStudents * 6)) * 100) : 0;
    const verifiedRefs = referrals.filter((r) => r.status === 'verified').length;
    return { totalStudents, perfect, avgPct, verifiedRefs };
  }, [dailyLogs, referrals]);

  const monthlySummaries = useMemo(() => {
    const map = new Map<
      string,
      {
        uid: string;
        name: string;
        daysLogged: number;
        perfectDays: number;
        totalTasks: number;
        maxRegistered: number;
      }
    >();
    const monthPrefix = selectedDay.slice(0, 7);
    for (const log of recentLogs) {
      if (!log.day.startsWith(monthPrefix)) continue;
      const cur = map.get(log.uid) || {
        uid: log.uid,
        name: log.studentName,
        daysLogged: 0,
        perfectDays: 0,
        totalTasks: 0,
        maxRegistered: 0,
      };
      const done = countCompletedCoreTasks(log);
      cur.daysLogged += 1;
      if (done === 5) cur.perfectDays += 1;
      cur.totalTasks += done;
      cur.maxRegistered = Math.max(cur.maxRegistered, log.registered || 0);
      map.set(log.uid, cur);
    }
    let list = Array.from(map.values());
    if (queryLower) {
      list = list.filter((s) => s.name.toLowerCase().includes(queryLower));
    }
    list.sort((a, b) => b.totalTasks - a.totalTasks || b.daysLogged - a.daysLogged);
    return list;
  }, [recentLogs, selectedDay, queryLower]);

  const filteredReferrals = useMemo(() => {
    if (!queryLower) return referrals;
    return referrals.filter(
      (r) =>
        r.invitedName.toLowerCase().includes(queryLower) ||
        r.invitedContact.toLowerCase().includes(queryLower) ||
        r.referrerName.toLowerCase().includes(queryLower),
    );
  }, [referrals, queryLower]);

  function handleExportCsv() {
    if (tab === 'daily') {
      downloadCsv(
        `alfewz-daily-${selectedDay}.csv`,
        ['ተማሪ', ...DAILY_TASKS.map((t) => t.label), 'ያስመዘገቡ', 'ድምር (/6)', 'ማስታወሻ'],
        filteredDaily.map((l) => {
          const score = countCompletedCoreTasks(l) + (l.registered >= 3 ? 1 : 0);
          return [
            l.studentName,
            ...DAILY_TASKS.map((t) => (l[t.key] ? 'አዎ' : 'አይ')),
            l.registered,
            score,
            l.note || '',
          ];
        }),
      );
    } else if (tab === 'monthly') {
      const monthPrefix = selectedDay.slice(0, 7);
      downloadCsv(
        `alfewz-monthly-${monthPrefix}.csv`,
        ['ተማሪ', 'የተሞሉ ቀናት', '5/5 ቀናት', 'ጠቅላላ ተግባራት', 'ያስመዘገቡ'],
        monthlySummaries.map((s) => [
          s.name,
          s.daysLogged,
          s.perfectDays,
          s.totalTasks,
          s.maxRegistered,
        ]),
      );
    } else {
      downloadCsv(
        'alfewz-referrals.csv',
        ['የጋበዘ ተማሪ', 'የተጋበዘ ተማሪ', 'ስልክ/ማስታወሻ', 'ወር', 'ሁኔታ'],
        filteredReferrals.map((r) => [
          r.referrerName,
          r.invitedName,
          r.invitedContact,
          r.monthKey,
          r.status === 'verified' ? 'የተረጋገጠ' : 'የተላከ',
        ]),
      );
    }
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setPwBusy(true);
    setPwStatus(null);
    try {
      await changeAdminPassword(newPassword);
      setNewPassword('');
      setPwStatus('የይለፍ ቃሉ ተቀይሯል ✓');
    } catch (err) {
      setPwStatus(err instanceof Error ? err.message : 'መቀየር አልተቻለም');
    } finally {
      setPwBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 pb-24 lg:px-8 lg:pb-12">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-stone-200 pb-4 dark:border-emerald-950">
        <div>
          <p className="text-xs font-medium text-stone-500 dark:text-stone-400">
            አድሚን · {adminEmail}
          </p>
          <h1 className="mt-1 text-2xl font-bold text-stone-900 dark:text-stone-100">
            የተማሪዎች ዕለታዊ እና ወርሃዊ ሪፖርት
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            aria-label="ቀን"
            value={selectedDay}
            onChange={(e) => setSelectedDay(e.target.value)}
            className="min-h-[42px] rounded-xl border border-stone-200 bg-white px-3 py-2 font-mono text-sm tabular-nums dark:border-emerald-950 dark:bg-[#13201B] dark:text-stone-100"
          />
          <button
            type="button"
            onClick={() => void loadData()}
            className="flex min-h-[42px] items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50 dark:border-emerald-950 dark:bg-[#13201B] dark:text-stone-200"
          >
            <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} />
            <span>አድስ</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#1D6B53] px-4 py-2 text-sm font-semibold text-white hover:bg-[#165441]"
          >
            <Download className="size-4" />
            <span>CSV አውርድ</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowPwPanel((v) => !v);
              setPwStatus(null);
            }}
            className="flex min-h-[42px] items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50 dark:border-emerald-950 dark:bg-[#13201B] dark:text-stone-200"
          >
            <KeyRound className="size-4" />
            <span>የይለፍ ቃል</span>
          </button>
          <button
            type="button"
            onClick={() => {
              clearAdminToken();
              onSignOut();
            }}
            className="min-h-[42px] rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50 dark:border-emerald-950 dark:bg-[#13201B] dark:text-stone-200"
          >
            ውጣ
          </button>
        </div>
      </div>

      {showPwPanel && (
        <form
          onSubmit={(e) => void handleChangePassword(e)}
          className="flex flex-wrap items-end gap-3 rounded-xl border border-stone-200 bg-white p-4 dark:border-emerald-950 dark:bg-[#13201B]"
        >
          <div className="min-w-[220px] flex-1">
            <label htmlFor="new-admin-pw" className="block text-xs font-medium text-stone-600 dark:text-stone-300">
              አዲስ የአድሚን የይለፍ ቃል (ቢያንስ 8 ፊደላት)
            </label>
            <input
              id="new-admin-pw"
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="mt-1 w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm outline-none focus:border-[#1D6B53] dark:border-emerald-950 dark:bg-[#0D1512] dark:text-stone-100"
            />
          </div>
          <button
            type="submit"
            disabled={pwBusy || newPassword.length < 8}
            className="min-h-[40px] rounded-xl bg-[#1D6B53] px-4 py-2 text-xs font-semibold text-white hover:bg-[#165441] disabled:opacity-50"
          >
            {pwBusy ? 'በመቀየር ላይ…' : 'የይለፍ ቃል ቀይር'}
          </button>
          {pwStatus && <p className="text-xs text-stone-600 dark:text-stone-300">{pwStatus}</p>}
        </form>
      )}

      {/* KPI Strip */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-emerald-950 dark:bg-[#13201B]">
          <p className="text-xs text-stone-500 dark:text-stone-400">ዛሬ የሞሉ ተማሪዎች</p>
          <p className="mt-1 font-mono text-2xl font-bold text-stone-900 tabular-nums dark:text-stone-100">
            {dailyKpis.totalStudents}
          </p>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-emerald-950 dark:bg-[#13201B]">
          <p className="text-xs text-stone-500 dark:text-stone-400">5/5 ያጠናቀቁ</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#1D6B53] tabular-nums dark:text-emerald-400">
            {dailyKpis.perfect}
          </p>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-emerald-950 dark:bg-[#13201B]">
          <p className="text-xs text-stone-500 dark:text-stone-400">አማካይ አፈጻጸም</p>
          <p className="mt-1 font-mono text-2xl font-bold text-stone-900 tabular-nums dark:text-stone-100">
            {dailyKpis.avgPct}%
          </p>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-emerald-950 dark:bg-[#13201B]">
          <p className="text-xs text-stone-500 dark:text-stone-400">ጠቅላላ ግብዣዎች (የተረጋገጡ)</p>
          <p className="mt-1 font-mono text-2xl font-bold text-stone-900 tabular-nums dark:text-stone-100">
            {referrals.length} ({dailyKpis.verifiedRefs})
          </p>
        </div>
      </section>

      {/* Filter & Segmented Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-xl bg-stone-100 p-1 dark:bg-[#13201B]">
          <button
            type="button"
            onClick={() => setTab('daily')}
            className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap sm:text-sm ${
              tab === 'daily'
                ? 'bg-white text-stone-900 shadow-sm dark:bg-[#1D6B53] dark:text-white'
                : 'text-stone-600 hover:text-stone-900 dark:text-stone-400'
            }`}
          >
            ዕለታዊ ሪፖርት
          </button>
          <button
            type="button"
            onClick={() => setTab('monthly')}
            className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap sm:text-sm ${
              tab === 'monthly'
                ? 'bg-white text-stone-900 shadow-sm dark:bg-[#1D6B53] dark:text-white'
                : 'text-stone-600 hover:text-stone-900 dark:text-stone-400'
            }`}
          >
            ወርሃዊ ማጠቃለያ
          </button>
          <button
            type="button"
            onClick={() => setTab('referrals')}
            className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap sm:text-sm ${
              tab === 'referrals'
                ? 'bg-white text-stone-900 shadow-sm dark:bg-[#1D6B53] dark:text-white'
                : 'text-stone-600 hover:text-stone-900 dark:text-stone-400'
            }`}
          >
            የተጋበዙ ተማሪዎች ({referrals.length})
          </button>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-stone-400" />
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="በተማሪ ስም ፈልግ…"
            className="w-full rounded-xl border border-stone-200 bg-white py-2 pr-3 pl-9 text-sm outline-none focus:border-[#1D6B53] dark:border-emerald-950 dark:bg-[#13201B] dark:text-stone-100"
          />
        </div>
      </div>

      {errorMsg && (
        <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700 dark:bg-red-950/50 dark:text-red-200">
          {errorMsg}
        </p>
      )}

      {/* Tables */}
      <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white dark:border-emerald-950 dark:bg-[#13201B]">
        {loading ? (
          <div className="space-y-3 p-5">
            <div className="h-9 animate-pulse rounded-lg bg-stone-100 dark:bg-[#0D1512]" />
            <div className="h-9 animate-pulse rounded-lg bg-stone-100 dark:bg-[#0D1512]" />
            <div className="h-9 animate-pulse rounded-lg bg-stone-100 dark:bg-[#0D1512]" />
          </div>
        ) : tab === 'daily' ? (
          filteredDaily.length === 0 ? (
            <div className="p-8 text-center text-sm text-stone-500 dark:text-stone-400">
              ለ {selectedDay} የተመዘገበ የተማሪ ሪፖርት የለም።
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead className="border-b border-stone-200 bg-stone-50 text-xs text-stone-600 dark:border-emerald-950 dark:bg-[#0D1512] dark:text-stone-400">
                <tr>
                  <th className="p-3 text-left font-semibold">ተማሪ</th>
                  {DAILY_TASKS.map((t, i) => (
                    <th key={t.key} className="p-3 text-center font-semibold" title={t.label}>
                      {i + 1}. {t.label.slice(0, 12)}…
                    </th>
                  ))}
                  <th className="p-3 text-center font-semibold">6. ያስመዘገቡ</th>
                  <th className="p-3 text-right font-semibold">ድምር</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-emerald-950/60">
                {filteredDaily.map((row) => {
                  const total = countCompletedCoreTasks(row) + (row.registered >= 3 ? 1 : 0);
                  return (
                    <tr key={row.id} className="hover:bg-stone-50/70 dark:hover:bg-emerald-950/25">
                      <td className="p-3">
                        <p className="font-medium text-stone-900 dark:text-stone-100">{row.studentName}</p>
                        {row.note && (
                          <p className="mt-1 max-w-xs truncate text-xs text-[#1D6B53] dark:text-emerald-400">
                            «{row.note}»
                          </p>
                        )}
                      </td>
                      {DAILY_TASKS.map((t) => (
                        <td key={t.key} className="p-3 text-center">
                          {row[t.key] ? (
                            <span className="inline-flex size-6 items-center justify-center rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                              <Check className="size-3.5" />
                            </span>
                          ) : (
                            <span className="text-stone-300 dark:text-stone-700">—</span>
                          )}
                        </td>
                      ))}
                      <td className="p-3 text-center font-mono tabular-nums">{row.registered}</td>
                      <td className="p-3 text-right font-mono font-bold tabular-nums">{total}/6</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )
        ) : tab === 'monthly' ? (
          monthlySummaries.length === 0 ? (
            <div className="p-8 text-center text-sm text-stone-500 dark:text-stone-400">
              ለ {selectedDay.slice(0, 7)} ወርሃዊ መረጃ የለም።
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead className="border-b border-stone-200 bg-stone-50 text-xs text-stone-600 dark:border-emerald-950 dark:bg-[#0D1512] dark:text-stone-400">
                <tr>
                  <th className="p-3 text-left font-semibold">ተማሪ</th>
                  <th className="p-3 text-right font-semibold">የተሞሉ ቀናት</th>
                  <th className="p-3 text-right font-semibold">5/5 ቀናት</th>
                  <th className="p-3 text-right font-semibold">ጠቅላላ ተግባራት</th>
                  <th className="p-3 text-right font-semibold">ያስመዘገቡ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-emerald-950/60">
                {monthlySummaries.map((s) => (
                  <tr key={s.uid} className="hover:bg-stone-50/70 dark:hover:bg-emerald-950/25">
                    <td className="p-3 font-medium text-stone-900 dark:text-stone-100">{s.name}</td>
                    <td className="p-3 text-right font-mono tabular-nums">{s.daysLogged}</td>
                    <td className="p-3 text-right font-mono tabular-nums text-[#1D6B53] dark:text-emerald-400">
                      {s.perfectDays}
                    </td>
                    <td className="p-3 text-right font-mono font-bold tabular-nums">{s.totalTasks}</td>
                    <td className="p-3 text-right font-mono tabular-nums">{s.maxRegistered}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )
        ) : filteredReferrals.length === 0 ? (
          <div className="p-8 text-center text-sm text-stone-500 dark:text-stone-400">
            እስካሁን የተመዘገበ የተማሪ ግብዣ የለም።
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="border-b border-stone-200 bg-stone-50 text-xs text-stone-600 dark:border-emerald-950 dark:bg-[#0D1512] dark:text-stone-400">
              <tr>
                <th className="p-3 text-left font-semibold">የተጋበዘ ተማሪ</th>
                <th className="p-3 text-left font-semibold">የጋበዘ ተማሪ</th>
                <th className="p-3 text-left font-semibold">ወር</th>
                <th className="p-3 text-right font-semibold">ማረጋገጫ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 dark:divide-emerald-950/60">
              {filteredReferrals.map((r) => (
                <tr key={r.id} className="hover:bg-stone-50/70 dark:hover:bg-emerald-950/25">
                  <td className="p-3">
                    <p className="font-medium text-stone-900 dark:text-stone-100">{r.invitedName}</p>
                    {r.invitedContact && (
                      <p className="text-xs text-stone-500 dark:text-stone-400">{r.invitedContact}</p>
                    )}
                  </td>
                  <td className="p-3 font-medium text-stone-800 dark:text-stone-200">
                    {r.referrerName}
                  </td>
                  <td className="p-3 font-mono text-xs tabular-nums">{r.monthKey}</td>
                  <td className="p-3 text-right">
                    <button
                      type="button"
                      onClick={async () => {
                        const next = r.status === 'verified' ? 'submitted' : 'verified';
                        await updateReferralStatusByAdmin(r.id, next);
                        setReferrals((prev) =>
                          prev.map((item) => (item.id === r.id ? { ...item, status: next } : item)),
                        );
                      }}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                        r.status === 'verified'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                          : 'border border-stone-200 text-stone-700 hover:border-[#1D6B53] dark:border-emerald-950 dark:text-stone-300'
                      }`}
                    >
                      {r.status === 'verified' ? 'ተረጋግጧል ✓' : 'አረጋግጥ'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </main>
  );
}
