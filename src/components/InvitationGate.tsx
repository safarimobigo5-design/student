import { useEffect, useRef, useState } from 'react';
import { ArrowRight, BookOpen, Pause, Play, Volume2 } from 'lucide-react';

interface InvitationGateProps {
  onContinue: () => void;
  isSignedIn: boolean;
}

export function InvitationGate({ onContinue, isSignedIn }: InvitationGateProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [status, setStatus] = useState<'ready' | 'playing' | 'paused' | 'blocked' | 'error'>('ready');
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [logoError, setLogoError] = useState(false);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (Number.isFinite(audio.duration)) {
      setDuration(audio.duration);
    }
    let mounted = true;
    audio.play().catch(() => {
      if (mounted) setStatus('blocked');
    });
    return () => {
      mounted = false;
      audio.pause();
    };
  }, []);

  async function togglePlay() {
    const audio = audioRef.current;
    if (!audio) return;
    if (!audio.paused) {
      audio.pause();
      return;
    }
    try {
      await audio.play();
    } catch {
      setStatus('error');
    }
  }

  const statusText =
    status === 'playing'
      ? 'መልዕክቱን ያዳምጡ፤ ሲጠናቀቅ ወደ ቻሌንጁ ይገባሉ።'
      : status === 'blocked'
        ? 'ድምፁን ለማስጀመር «መልዕክቱን አዳምጥ» የሚለውን ይንኩ።'
        : status === 'error'
          ? 'ድምፁ አልተጫወተም። እንደገና ይሞክሩ ወይም ወደ ቻሌንጁ ይቀጥሉ።'
          : status === 'paused'
            ? 'ድምፁ ቆሟል፤ ሲፈልጉ መልሰው ያስጀምሩት።'
            : 'የቁርአን ግብዣ መልዕክቱን በድምፅ ያዳምጡ።';

  return (
    <main className="mx-auto grid min-h-[calc(100vh-4.5rem)] max-w-5xl items-center gap-8 px-4 py-10 lg:grid-cols-12 lg:px-8">
      <section className="space-y-5 lg:col-span-6">
        <div className="flex items-center gap-4">
          {!logoError ? (
            <img
              src="/media/al-fewz-logo.png"
              alt="አልፈውዝ የቁርአን ማዕከል ሎጎ"
              width={72}
              height={72}
              referrerPolicy="no-referrer"
              onError={() => setLogoError(true)}
              className="size-18 rounded-xl border border-stone-200 bg-white object-contain p-1.5 dark:border-emerald-950 dark:bg-[#13201B]"
            />
          ) : (
            <div className="flex size-18 items-center justify-center rounded-xl border border-stone-200 bg-white text-[#1D6B53] dark:border-emerald-950 dark:bg-[#13201B] dark:text-emerald-400">
              <BookOpen className="size-7" />
            </div>
          )}
          <div>
            <p className="text-sm font-medium text-[#1D6B53] dark:text-emerald-400">
              አልፈውዝ የቁርአን ማዕከል · ወደ ቁርአን የፍቅር ግብዣ
            </p>
            <h1 className="mt-0.5 text-3xl font-bold tracking-tight text-stone-900 text-balance sm:text-4xl dark:text-stone-100">
              የማን ይተካኝ
            </h1>
          </div>
        </div>

        <p className="text-base leading-relaxed text-stone-600 dark:text-stone-300">
          አሰላሙ ዓለይኩም! ሰላም ነህ/ነሽ? ዕለታዊ የኢባዳ ቻሌንጅዎን በቋሚነት ለመከታተል እና
          ቁርአንን ለማስፋፋት ያለ ኢሜይል ስምዎን ብቻ አስገብተው ይጀምሩ።
        </p>

        <details className="rounded-xl border border-stone-200 bg-white p-4 dark:border-emerald-950 dark:bg-[#13201B]">
          <summary className="cursor-pointer text-sm font-semibold text-[#1D6B53] dark:text-emerald-400">
            መልዕክቱን በጽሑፍ አንብብ
          </summary>
          <div className="mt-3 space-y-3 border-t border-stone-100 pt-3 text-sm leading-7 text-stone-700 dark:border-emerald-950/60 dark:text-stone-300">
            <p>አሰላሙ ዓለይኩም! ሰላም ነህ/ነሽ?</p>
            <p>
              ነቢዩ (ሰ.ዐ.ወ) «ከእናንተ በላጩ ቁርአንን የተማረና ያስተማረ ነው» እንዳሉት፣ ዛሬ በልቤ ውስጥ ለዚህ
              ታላቅ ብርሃን ትዝ ያልከኝ/ያልሽኝ አንተ/አንቺ ነህ/ነሽ።
            </p>
            <p>
              እኔ በምማርበት የቁርአን ማዕከል ውስጥ «የማን ይተካኝ» የሚል ፕሮጀክት ጀምረናል። የምንወዳቸውን 3
              ሰዎች ወደ ቁርአን የመጋበዝ ዕድል ተሰጥቶናል፤ የመጀመሪያ ምርጫዬ አንተ/አንቺ ነህ/ነሽ! በሳምንት ጥቂት
              ሰዓታትን ሰጥተን አብረን የአላህን ቃል ብንማር ምን ትላለህ/ምን ትያለሽ?
            </p>
          </div>
        </details>
      </section>

      <section
        aria-label="የግብዣ ድምፅ"
        className="space-y-5 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm lg:col-span-6 dark:border-emerald-950 dark:bg-[#13201B]"
      >
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 text-sm font-semibold text-stone-800 dark:text-stone-200">
            <Volume2 className="size-5 text-[#1D6B53] dark:text-emerald-400" />
            <span>የግብዣ ድምፅ መልዕክት</span>
          </div>
          <span className="font-mono text-xs text-stone-500 tabular-nums dark:text-stone-400">
            {Math.floor(currentTime)}s / {Math.floor(duration || 0)}s
          </span>
        </div>

        <button
          type="button"
          onClick={() => void togglePlay()}
          className="flex min-h-[48px] w-full items-center justify-center gap-3 rounded-xl bg-[#1D6B53] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#165441] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D6B53]"
        >
          {status === 'playing' ? (
            <Pause aria-hidden="true" className="size-5" />
          ) : (
            <Play aria-hidden="true" className="size-5" />
          )}
          <span>{status === 'playing' ? 'ድምፁን አቁም' : 'መልዕክቱን አዳምጥ'}</span>
        </button>

        <audio
          ref={audioRef}
          src="/media/quran-invitation-revised.mp3"
          preload="auto"
          controls
          aria-label="የቁርአን ግብዣ መልዕክት"
          className="w-full"
          onPlay={() => setStatus('playing')}
          onPause={() => setStatus('paused')}
          onTimeUpdate={(e) => {
            setCurrentTime(e.currentTarget.currentTime);
            if (Number.isFinite(e.currentTarget.duration)) {
              setDuration(e.currentTarget.duration);
            }
          }}
          onLoadedMetadata={(e) => {
            if (Number.isFinite(e.currentTarget.duration)) {
              setDuration(e.currentTarget.duration);
            }
          }}
          onDurationChange={(e) => {
            if (Number.isFinite(e.currentTarget.duration)) {
              setDuration(e.currentTarget.duration);
            }
          }}
          onError={() => setStatus('error')}
          onEnded={() => onContinue()}
        />

        <progress
          aria-label="የድምፅ ሂደት"
          max={duration || 1}
          value={currentTime}
          className="h-2 w-full overflow-hidden rounded-full accent-[#1D6B53]"
        />

        <p role="status" className="text-sm leading-relaxed text-stone-600 dark:text-stone-400">
          {statusText}
        </p>

        <div className="border-t border-stone-100 pt-4 dark:border-emerald-950/60">
          <button
            type="button"
            onClick={onContinue}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[#1D6B53] px-5 py-3 text-sm font-semibold text-[#1D6B53] transition-colors hover:bg-[#1D6B53]/5 dark:border-emerald-500 dark:text-emerald-400 dark:hover:bg-emerald-500/10"
          >
            <span>{isSignedIn ? 'ወደ ዕለታዊ ቻሌንጅ ተመለስ' : 'ወደ ቻሌንጁ ቀጥል'}</span>
            <ArrowRight className="size-4" />
          </button>
        </div>
      </section>
    </main>
  );
}
