import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  Flame,
  Gamepad2,
  Hammer,
  RefreshCw,
  Rocket,
  Sparkles,
  Trophy,
  Zap,
} from "lucide-react";
import DashboardLayout from "../../components/private/Students/DashboardLayout";
import Antigravity from "../../components/public/AntigravityBackground";

const DEV_EXCUSES = [
  "Teaching Pythagoras how to breakdance on the leaderboard...",
  "Calibrating extra-bouncy confetti cannons for high scorers...",
  "Bribing the quiz hamsters with digital chin-chin...",
  "Untangling 412 lines of suspiciously spicy cheat codes...",
  "Teaching the timer clock to count without blinking...",
  "Inflating pixel balloons for the grand arcade opening...",
];

const UPCOMING_GAMES = [
  {
    id: "equation-rush",
    title: "Equation Rush",
    tag: "MATH • SPEED",
    tilt: "-rotate-1",
    accent: "bg-amber-300 text-[#09314F]",
    cardBg: "bg-amber-50 dark:bg-amber-950/30",
    blurb: "60 seconds of turbo calculations before the chalk explodes.",
    emoji: "🧮",
  },
  {
    id: "word-wizardry",
    title: "Word Wizardry",
    tag: "ENGLISH • CHAOS",
    tilt: "rotate-1",
    accent: "bg-emerald-300 text-[#09314F]",
    cardBg: "bg-emerald-50 dark:bg-emerald-950/30",
    blurb: "Unscramble wild JAMB vocabulary before your coffee cools.",
    emoji: "🪄",
  },
  {
    id: "past-q-boss",
    title: "Past-Q Boss Fight",
    tag: "QUIZ • BOSS",
    tilt: "-rotate-1",
    accent: "bg-rose-300 text-[#09314F]",
    cardBg: "bg-rose-50 dark:bg-rose-950/30",
    blurb: "Tag-team weekly mini-bosses powered by sneaky past questions.",
    emoji: "👾",
  },
  {
    id: "flip-flop-memory",
    title: "Flip-Flop Memory",
    tag: "MEMORY • SOLO",
    tilt: "rotate-1",
    accent: "bg-sky-300 text-[#09314F]",
    cardBg: "bg-sky-50 dark:bg-sky-950/30",
    blurb: "Match formulas, element symbols & dates at lightspeed.",
    emoji: "🃏",
  },
];

const BOOP_BEST_KEY = "tc_games_boop_best_v1";
const BOOP_HYPES_KEY = "tc_games_hype_votes_v1";

const DEFAULT_HYPES = {
  "equation-rush": 42,
  "word-wizardry": 31,
  "past-q-boss": 58,
  "flip-flop-memory": 27,
};

// Detects mobile at runtime — avoids heavy particle count on weak GPUs
function useIsMobile() {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth < 1024 : false
  );
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return undefined;
    }
    const mq = window.matchMedia("(max-width: 1023px)");
    const handler = (e) => setIsMobile(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);
  return isMobile;
}

function getBoopTitle(score) {
  if (score >= 16) return "Supreme Arcade Goblin";
  if (score >= 10) return "Turbo Thumb Wizard";
  if (score >= 5) return "Certified Button Masher";
  return "Warming Up Those Thumbs";
}

export default function StudentGames() {
  const isMobile = useIsMobile();
  const arenaRef = useRef(null);

  const [particlesEnabled, setParticlesEnabled] = useState(true);
  const [eyeOffset, setEyeOffset] = useState({ x: 0, y: 0 });
  const [dizzyEyes, setDizzyEyes] = useState(false);
  const [excuseIdx, setExcuseIdx] = useState(0);

  // Mini-game: Brain-Boop 15s Arcade Toy
  const [gameActive, setGameActive] = useState(false);
  const [timeLeft, setTimeLeft] = useState(15);
  const [boopScore, setBoopScore] = useState(0);
  const [bestScore, setBestScore] = useState(() => {
    try {
      return Number(localStorage.getItem(BOOP_BEST_KEY) || 0);
    } catch {
      return 0;
    }
  });
  const [activeSlot, setActiveSlot] = useState(4);
  const [slotKind, setSlotKind] = useState("brain"); // 'brain' (+1) | 'star' (+2) | 'snooze' (-1)

  // Game Hype voting (persisted locally)
  const [hypedMap, setHypedMap] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(BOOP_HYPES_KEY) || "{}");
      return saved && typeof saved === "object" ? saved : {};
    } catch {
      return {};
    }
  });

  const particleConfig = isMobile
    ? { count: 120, magnetRadius: 12, particleSize: 1.2, ringRadius: 6 }
    : { count: 300, magnetRadius: 6, particleSize: 1, ringRadius: 5 };

  const handlePointerMove = useCallback((e) => {
    if (!arenaRef.current) return;
    const rect = arenaRef.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    const angle = Math.atan2(dy, dx);
    const distance = Math.min(7, Math.hypot(dx, dy) / 28);
    setEyeOffset({
      x: Math.cos(angle) * distance,
      y: Math.sin(angle) * distance,
    });
  }, []);

  const cycleExcuse = useCallback(() => {
    setExcuseIdx((prev) => (prev + 1) % DEV_EXCUSES.length);
  }, []);

  const pokeEyes = useCallback(() => {
    setDizzyEyes(true);
    cycleExcuse();
    setTimeout(() => setDizzyEyes(false), 650);
  }, [cycleExcuse]);

  const spawnTarget = useCallback((prevSlot) => {
    let next = Math.floor(Math.random() * 9);
    if (next === prevSlot) {
      next = (next + 3) % 9;
    }
    const roll = Math.random();
    const kind = roll > 0.82 ? "star" : roll < 0.2 ? "snooze" : "brain";
    setActiveSlot(next);
    setSlotKind(kind);
  }, []);

  const startMiniGame = useCallback(() => {
    setBoopScore(0);
    setTimeLeft(15);
    setGameActive(true);
    spawnTarget(-1);
  }, [spawnTarget]);

  // Countdown timer for Brain-Boop
  useEffect(() => {
    if (!gameActive) return undefined;
    if (timeLeft <= 0) {
      setGameActive(false);
      return undefined;
    }
    const id = setTimeout(() => {
      setTimeLeft((t) => t - 1);
    }, 1000);
    return () => clearTimeout(id);
  }, [gameActive, timeLeft]);

  // Target hops automatically every 850ms during active play
  useEffect(() => {
    if (!gameActive) return undefined;
    const id = setInterval(() => {
      setActiveSlot((prev) => {
        let next = Math.floor(Math.random() * 9);
        if (next === prev) next = (next + 2) % 9;
        const roll = Math.random();
        setSlotKind(roll > 0.82 ? "star" : roll < 0.2 ? "snooze" : "brain");
        return next;
      });
    }, 850);
    return () => clearInterval(id);
  }, [gameActive]);

  // Save best score whenever exceeded
  useEffect(() => {
    if (boopScore > bestScore) {
      setBestScore(boopScore);
      try {
        localStorage.setItem(BOOP_BEST_KEY, String(boopScore));
      } catch {
        // Ignore private browsing quota errors
      }
    }
  }, [boopScore, bestScore]);

  const handleTileTap = (index) => {
    if (!gameActive || index !== activeSlot) return;
    const delta = slotKind === "star" ? 2 : slotKind === "snooze" ? -1 : 1;
    setBoopScore((s) => Math.max(0, s + delta));
    spawnTarget(index);
  };

  const toggleHype = (gameId) => {
    setHypedMap((prev) => {
      const updated = { ...prev, [gameId]: !prev[gameId] };
      try {
        localStorage.setItem(BOOP_HYPES_KEY, JSON.stringify(updated));
      } catch {
        // Ignore storage errors
      }
      return updated;
    });
  };

  return (
    <DashboardLayout pagetitle="Games & Fun" hideMobileTitle={false} hideRightPanel={true}>
      <div
        ref={arenaRef}
        onMouseMove={handlePointerMove}
        className="relative w-full rounded-3xl overflow-hidden bg-[#FFFDF5] dark:bg-[#0B1120] border-[3px] border-[#09314F] dark:border-slate-700 shadow-[8px_8px_0px_#09314F] dark:shadow-[8px_8px_0px_#020617]"
        style={{
          minHeight: isMobile ? "72vh" : "85vh",
          backgroundImage:
            "radial-gradient(rgba(9, 49, 79, 0.12) 1.5px, transparent 1.5px)",
          backgroundSize: "22px 22px",
        }}
      >
        {/* ── Optional Antigravity Particle Layer ── */}
        {particlesEnabled && (
          <div className="absolute inset-0 w-full h-full z-0 opacity-70 dark:opacity-80 pointer-events-none">
            <Antigravity
              count={particleConfig.count}
              magnetRadius={particleConfig.magnetRadius}
              ringRadius={particleConfig.ringRadius}
              waveSpeed={0.4}
              waveAmplitude={1}
              particleSize={particleConfig.particleSize}
              lerpSpeed={0.05}
              color="#ebb92fff"
              autoAnimate
              particleVariance={1}
              rotationSpeed={0}
              depthFactor={1}
              pulseSpeed={3}
              particleShape="capsule"
              fieldStrength={15}
            />
          </div>
        )}

        {/* ── Quirky Foreground Lab ── */}
        <div className="relative z-10 p-5 sm:p-8 lg:p-10 space-y-8">
          {/* Top Sticker Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="-rotate-2 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#FFDE59] text-[#09314F] border-2 border-[#09314F] shadow-[3px_3px_0px_#09314F] text-[11px] font-black uppercase tracking-wider">
                <Hammer className="w-3.5 h-3.5" />
                Arcade Lab • Under Construction
              </span>
              <span className="rotate-1 hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E83831] text-white border-2 border-[#09314F] shadow-[3px_3px_0px_#09314F] text-[10px] font-black uppercase tracking-widest">
                <Zap className="w-3 h-3" />
                Zero Homework Zone
              </span>
            </div>

            <button
              type="button"
              onClick={() => setParticlesEnabled((p) => !p)}
              className="px-3.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 text-[#09314F] dark:text-amber-300 border-2 border-[#09314F] dark:border-slate-600 shadow-[3px_3px_0px_#09314F] dark:shadow-[3px_3px_0px_#020617] hover:-translate-y-0.5 active:translate-y-0 transition-transform text-xs font-black flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#E83831] dark:text-amber-300" />
              Floaty Particles: {particlesEnabled ? "ON" : "OFF"}
            </button>
          </div>

          {/* Main Grid: Googly Hero Card + Handheld Mini-Game */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Left: Quirky Hero + Googly Eyes Mascot */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              className="lg:col-span-7 relative bg-white/95 dark:bg-slate-900/95 rounded-3xl border-[3px] border-[#09314F] dark:border-slate-600 shadow-[7px_7px_0px_#09314F] dark:shadow-[7px_7px_0px_#020617] p-6 sm:p-8 flex flex-col justify-between gap-6"
            >
              {/* Masking Tape Decorations */}
              <div
                aria-hidden="true"
                className="hidden sm:block absolute -top-3 left-10 w-20 h-6 bg-[#BB9E7F]/75 -rotate-6 rounded-sm border border-[#09314F]/25"
              />
              <div
                aria-hidden="true"
                className="hidden sm:block absolute -top-3 right-12 w-16 h-6 bg-[#FFDE59]/85 rotate-6 rounded-sm border border-[#09314F]/25"
              />

              <div className="space-y-4">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-[#09314F] text-[#FFDE59] text-[10px] font-black uppercase tracking-[0.22em]">
                  <Gamepad2 className="w-3.5 h-3.5" />
                  Games &amp; Fun HQ
                </div>

                {/* C [👀] MING SOON Title */}
                <h1 className="text-4xl sm:text-5xl xl:text-6xl font-black uppercase tracking-tighter text-[#09314F] dark:text-white leading-[1.05] select-none">
                  <span className="block">COMING</span>
                  <span className="inline-flex items-center gap-1 mt-1">
                    <span>S</span>
                    <button
                      type="button"
                      onClick={pokeEyes}
                      title="Poke the googly eyes!"
                      aria-label="Poke the googly eyes"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-2xl bg-[#FFDE59] border-[3px] border-[#09314F] shadow-[4px_4px_0px_#09314F] hover:scale-105 active:scale-95 transition-transform cursor-pointer mx-1"
                    >
                      {[0, 1].map((eye) => (
                        <span
                          key={eye}
                          className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-white border-[3px] border-[#09314F] flex items-center justify-center relative overflow-hidden"
                        >
                          <span
                            className={`w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-[#09314F] block transition-transform duration-100 ${
                              dizzyEyes ? "animate-ping bg-[#E83831]" : ""
                            }`}
                            style={{
                              transform: dizzyEyes
                                ? "scale(0.85)"
                                : `translate(${eyeOffset.x}px, ${eyeOffset.y}px)`,
                            }}
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-white block ml-1 mt-1" />
                          </span>
                        </span>
                      ))}
                    </button>
                    <span>N!</span>
                  </span>
                </h1>

                <p className="text-sm sm:text-base font-bold text-gray-700 dark:text-gray-200 max-w-xl leading-relaxed">
                  Our dev squad is building ridiculously fun study mini-games so revising feels less like homework and more like beating a high score.
                </p>
              </div>

              {/* Quirky Speech Bubble / Dev Excuse Generator */}
              <div className="bg-[#F4F0FF] dark:bg-slate-800 rounded-2xl border-2 border-[#09314F] dark:border-slate-600 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <span className="text-[10px] font-black uppercase tracking-widest text-[#E83831] dark:text-rose-400 block">
                    Live Lab Status Log #{excuseIdx + 1}
                  </span>
                  <p
                    data-testid="dev-excuse-text"
                    className="text-sm font-extrabold text-[#09314F] dark:text-white"
                  >
                    &ldquo;{DEV_EXCUSES[excuseIdx]}&rdquo;
                  </p>
                </div>
                <button
                  type="button"
                  onClick={cycleExcuse}
                  className="shrink-0 px-3.5 py-2 rounded-xl bg-[#09314F] hover:bg-[#14476e] text-white border-2 border-[#09314F] shadow-[3px_3px_0px_#BB9E7F] text-xs font-black flex items-center gap-1.5 transition-transform active:translate-y-0.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Next Excuse
                </button>
              </div>
            </motion.div>

            {/* Right: Playable "Brain-Boop" Fidget Arcade Handheld */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.08 }}
              className="lg:col-span-5 bg-[#7CE8A5] dark:bg-emerald-950/90 rounded-3xl border-[3px] border-[#09314F] dark:border-emerald-500/70 shadow-[7px_7px_0px_#09314F] dark:shadow-[7px_7px_0px_#020617] p-5 sm:p-6 flex flex-col justify-between gap-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#09314F] text-[#7CE8A5] text-[10px] font-black uppercase tracking-widest inline-block mb-1">
                    Wait-Busting Toy
                  </span>
                  <h2 className="text-xl font-black text-[#09314F] dark:text-white leading-tight">
                    Brain-Boop 3000
                  </h2>
                  <p className="text-xs font-bold text-[#09314F]/80 dark:text-emerald-200/80">
                    Tap 🧠 (+1) or ⭐ (+2). Dodge 😴 (-1)!
                  </p>
                </div>

                <div className="text-right bg-white/90 dark:bg-slate-900 px-3 py-1.5 rounded-2xl border-2 border-[#09314F]">
                  <span className="text-[10px] font-black uppercase text-gray-500 dark:text-gray-400 block">
                    Best
                  </span>
                  <span className="text-sm font-black text-[#09314F] dark:text-amber-300 flex items-center justify-end gap-1">
                    <Trophy className="w-3.5 h-3.5 text-amber-500" />
                    {bestScore}
                  </span>
                </div>
              </div>

              {/* Screen Bezel */}
              <div className="bg-[#09314F] rounded-2xl p-3 border-2 border-[#09314F] shadow-inner space-y-3">
                <div className="flex items-center justify-between text-xs font-black text-white px-1">
                  <span>
                    Score: <span className="text-[#FFDE59]">{boopScore}</span>
                  </span>
                  <span
                    className={
                      timeLeft <= 4 && gameActive ? "text-rose-400 animate-pulse" : "text-emerald-300"
                    }
                  >
                    {gameActive ? `${timeLeft}s left` : getBoopTitle(boopScore)}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((idx) => {
                    const isTarget = gameActive && activeSlot === idx;
                    const icon =
                      slotKind === "star" ? "⭐" : slotKind === "snooze" ? "😴" : "🧠";
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleTileTap(idx)}
                        disabled={!gameActive}
                        aria-label={`Arcade slot ${idx + 1}`}
                        className={`h-14 sm:h-16 rounded-xl border-2 text-2xl font-black flex items-center justify-center transition-all ${
                          isTarget
                            ? slotKind === "snooze"
                              ? "bg-rose-300 border-white scale-105 shadow-md cursor-pointer"
                              : "bg-[#FFDE59] border-white scale-105 shadow-md cursor-pointer"
                            : "bg-slate-800/80 border-slate-700 text-slate-600"
                        }`}
                      >
                        {isTarget ? icon : "·"}
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                onClick={startMiniGame}
                className="w-full py-2.5 rounded-2xl bg-[#E83831] hover:bg-[#d32c25] text-white border-2 border-[#09314F] shadow-[4px_4px_0px_#09314F] active:translate-y-0.5 text-sm font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all"
              >
                <Rocket className="w-4 h-4" />
                {gameActive ? "Restart 15s Sprint" : "Play 15s Warm-Up"}
              </button>
            </motion.div>
          </div>

          {/* Bottom: Upcoming Lineup Cards with Hype Voting */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base sm:text-lg font-black uppercase tracking-tight text-[#09314F] dark:text-white flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-lg bg-[#09314F] text-white text-xs">
                  SNEAK PEEK
                </span>
                Vote Which Game Drops First
              </h2>
              <span className="text-xs font-bold text-gray-600 dark:text-gray-400">
                Tap the flame to hype your favourite!
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              {UPCOMING_GAMES.map((game) => {
                const isHyped = Boolean(hypedMap[game.id]);
                const votes = DEFAULT_HYPES[game.id] + (isHyped ? 1 : 0);

                return (
                  <div
                    key={game.id}
                    className={`${game.cardBg} ${game.tilt} hover:rotate-0 transition-transform rounded-2xl border-[2.5px] border-[#09314F] dark:border-slate-600 shadow-[5px_5px_0px_#09314F] dark:shadow-[5px_5px_0px_#020617] p-4 flex flex-col justify-between gap-3`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-md border border-[#09314F] text-[10px] font-black uppercase tracking-wider ${game.accent}`}
                        >
                          {game.tag}
                        </span>
                        <span className="text-2xl" aria-hidden="true">
                          {game.emoji}
                        </span>
                      </div>

                      <h3 className="text-base font-black text-[#09314F] dark:text-white">
                        {game.title}
                      </h3>
                      <p className="text-xs font-semibold text-gray-700 dark:text-gray-300 leading-relaxed">
                        {game.blurb}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleHype(game.id)}
                      className={`w-full py-2 px-3 rounded-xl border-2 border-[#09314F] text-xs font-black flex items-center justify-center gap-1.5 transition-all ${
                        isHyped
                          ? "bg-[#E83831] text-white shadow-[2px_2px_0px_#09314F]"
                          : "bg-white dark:bg-slate-900 text-[#09314F] dark:text-white hover:bg-[#FFDE59] dark:hover:bg-slate-800"
                      }`}
                    >
                      <Flame className={`w-3.5 h-3.5 ${isHyped ? "fill-white" : "text-[#E83831]"}`} />
                      {isHyped ? "Hyped!" : "Hype This"} • {votes}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </DashboardLayout>
  );
}
