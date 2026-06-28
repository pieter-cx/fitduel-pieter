import React, { useState, useEffect, useMemo } from "react";
import { supabase } from "./supabaseClient";
import {
  Footprints,
  Flame,
  Dumbbell,
  Crown,
  Plus,
  Check,
  Trophy,
  Activity,
  Zap,
  Apple,
  ChevronDown,
  ChevronUp,
  Trash2,
  LogOut,
  Lock,
  Target,
} from "lucide-react";

// ---- Design tokens (per-speler kleuren = de signature van deze app) ----
const C = {
  bg: "#0E1116",
  card: "#171B22",
  cardHi: "#1D222B",
  line: "#262C37",
  text: "#F4F6F8",
  muted: "#8B93A1",
  pieter: "#28C7A9", // koel
  nada: "#FF5C7A", // warm
  gold: "#F5C147",
};

// ---- Scoring config ----
const STEP_TIERS = [
  { steps: 10000, pts: 35 },
  { steps: 8000, pts: 20 },
  { steps: 5000, pts: 10 },
];
// Punten = intensiteit (MET) x minuten / 10. Zo telt hardlopen per minuut
// zwaarder dan wandelen, en schaalt alles mee met de duur.
const ACTIVITIES = [
  { key: "hardlopen", label: "Hardlopen", min: 30, met: 9.8, icon: Activity },
  { key: "padel", label: "Padel", min: 60, met: 7, icon: Zap },
  { key: "fietsen", label: "Fietsen", min: 45, met: 7, icon: Activity },
  { key: "fitness", label: "Fitness", min: 60, met: 5, icon: Dumbbell },
  { key: "wandelen", label: "Wandelen", min: 30, met: 3.5, icon: Footprints },
  { key: "anders", label: "Anders", min: 30, met: 4, icon: Plus },
];
const pointsFor = (met, min) => Math.round((met * min) / 10);
const intensityDots = (met) => (met >= 9 ? 5 : met >= 7 ? 4 : met >= 5 ? 3 : 2);
const CALORIE_PTS = 15;
const STREAK_PER_DAY = 5;
const DAILY_TARGET = 50; // streefpunten per dag
const DAILY_GOAL_BONUS = 10; // dagdoel-bonus

const PLAYERS = {
  pieter: { name: "Pieter", color: C.pieter },
  nada: { name: "Nada", color: C.nada },
};

// Alle dagen ophalen en omzetten naar de app-structuur
async function loadFromSupabase() {
  const { data, error } = await supabase.from("entries").select("*");
  if (error) throw error;
  const next = emptyState();
  for (const row of data || []) {
    if (!next[row.player]) continue;
    next[row.player].days[row.date] = {
      steps: row.steps || 0,
      calorie: !!row.calorie,
      activities: row.activities || [],
    };
  }
  return next;
}

// Eén dag opslaan (upsert op player + date)
async function saveDay(player, date, day) {
  const { error } = await supabase.from("entries").upsert({
    player,
    date,
    steps: day.steps || 0,
    calorie: !!day.calorie,
    activities: day.activities || [],
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
}

// ---- Helpers ----
const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
};
const dateKey = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;

const stepPoints = (steps) => {
  for (const t of STEP_TIERS) if (steps >= t.steps) return t.pts;
  return 0;
};
// Dagdoel-bonus: alleen bij 10.000 stappen EN (calorie-doel of een sportactiviteit)
const dayGoalMet = (day) => {
  if (!day) return false;
  const nutritionOrSport =
    day.calorie || ((day.activities || []).length > 0);
  return (day.steps || 0) >= 10000 && nutritionOrSport;
};
const dayPoints = (day) => {
  if (!day) return 0;
  const sp = stepPoints(day.steps || 0);
  const ap = (day.activities || []).reduce((s, a) => s + a.pts, 0);
  const cp = day.calorie ? CALORIE_PTS : 0;
  const goal = dayGoalMet(day) ? DAILY_GOAL_BONUS : 0;
  return sp + ap + cp + goal;
};
const dayHasActivity = (day) => dayPoints(day) > 0;

const emptyState = () => ({
  pieter: { days: {} },
  nada: { days: {} },
});

function computeStreak(playerData) {
  let streak = 0;
  const d = new Date();
  for (let i = 0; i < 400; i++) {
    const key = dateKey(d);
    const day = playerData.days[key];
    if (dayHasActivity(day)) {
      streak++;
      d.setDate(d.getDate() - 1);
    } else {
      // sta toe dat vandaag nog leeg is zonder de reeks te breken
      if (i === 0) {
        d.setDate(d.getDate() - 1);
        continue;
      }
      break;
    }
  }
  return streak;
}

function seasonTotal(playerData) {
  const base = Object.values(playerData.days).reduce(
    (s, day) => s + dayPoints(day),
    0
  );
  const streakBonus = computeStreak(playerData) * STREAK_PER_DAY;
  return { base, streakBonus, total: base + streakBonus };
}

function badgesFor(playerData, isLeader) {
  const streak = computeStreak(playerData);
  const { total } = seasonTotal(playerData);
  const out = [];
  if (streak >= 3) out.push({ icon: "🔥", label: `${streak}-dagen streak` });
  if (streak >= 7) out.push({ icon: "⚡", label: "Week op rij" });
  if (total >= 250) out.push({ icon: "💪", label: "250+ punten" });
  if (total >= 1000) out.push({ icon: "🚀", label: "1000+ punten" });
  if (isLeader && total > 0) out.push({ icon: "👑", label: "Aan de leiding" });
  return out;
}

// ---- App ----
export default function FitDuel() {
  const [state, setState] = useState(null);
  const [auth, setAuth] = useState(null); // ingelogde speler
  const [loginUser, setLoginUser] = useState("");
  const [loginPass, setLoginPass] = useState("");
  const [loginErr, setLoginErr] = useState("");
  const [active, setActive] = useState("pieter");
  const [stepInput, setStepInput] = useState("");
  const [selAct, setSelAct] = useState("fitness");
  const [durInput, setDurInput] = useState("");
  const [showScoring, setShowScoring] = useState(false);

  const tk = todayKey();

  // Laad data uit Supabase
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const data = await loadFromSupabase();
        if (mounted) setState(data);
      } catch (e) {
        console.error("Laden mislukt:", e);
        if (mounted) setState(emptyState());
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const activeDay = useMemo(() => {
    if (!state) return null;
    return state[active].days[tk] || { steps: 0, activities: [], calorie: false };
  }, [state, active, tk]);

  if (!state) {
    return (
      <div
        style={{ background: C.bg, color: C.muted }}
        className="min-h-screen flex items-center justify-center text-sm"
      >
        Laden...
      </div>
    );
  }

  // ---- Login ----
  const tryLogin = () => {
    const u = loginUser.trim().toLowerCase();
    if ((u === "pieter" || u === "nada") && loginPass === "2027") {
      setActive(u);
      setAuth(u);
      setLoginErr("");
      setLoginPass("");
      setLoginUser("");
    } else {
      setLoginErr("Onjuiste gebruikersnaam of code");
    }
  };

  if (!auth) {
    return (
      <div
        style={{ background: C.bg, color: C.text }}
        className="min-h-screen flex items-center justify-center px-4"
      >
        <div className="w-full max-w-xs">
          <div className="flex items-center gap-2 mb-1">
            <Trophy size={22} style={{ color: C.gold }} />
            <span className="text-2xl font-extrabold tracking-tight">FitDuel</span>
          </div>
          <div style={{ color: C.muted }} className="text-xs mb-6">
            Log in met je voornaam
          </div>
          <div
            style={{ background: C.card, borderColor: C.line }}
            className="rounded-2xl border p-4 space-y-3"
          >
            <input
              value={loginUser}
              onChange={(e) => setLoginUser(e.target.value)}
              placeholder="Voornaam"
              autoCapitalize="off"
              style={{ background: C.cardHi, borderColor: C.line, color: C.text }}
              className="w-full rounded-lg border px-3 py-2.5 text-sm outline-none"
            />
            <div className="relative">
              <Lock
                size={15}
                style={{ color: C.muted }}
                className="absolute left-3 top-1/2 -translate-y-1/2"
              />
              <input
                type="password"
                inputMode="numeric"
                value={loginPass}
                onChange={(e) => setLoginPass(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && tryLogin()}
                placeholder="Code"
                style={{ background: C.cardHi, borderColor: C.line, color: C.text }}
                className="w-full rounded-lg border pl-9 pr-3 py-2.5 text-sm outline-none"
              />
            </div>
            {loginErr && (
              <div style={{ color: C.nada }} className="text-xs">
                {loginErr}
              </div>
            )}
            <button
              onClick={tryLogin}
              style={{ background: C.pieter, color: "#0E1116" }}
              className="w-full rounded-lg py-2.5 text-sm font-semibold"
            >
              Inloggen
            </button>
          </div>
        </div>
      </div>
    );
  }

  // mutators
  const mutateDay = (fn) => {
    const cur =
      state[active].days[tk] || { steps: 0, activities: [], calorie: false };
    const updated = fn(cur);
    const next = structuredClone(state);
    next[active].days[tk] = updated;
    setState(next);
    saveDay(active, tk, updated).catch((e) =>
      console.error("Opslaan mislukt:", e)
    );
  };

  const saveSteps = () => {
    const n = parseInt(stepInput, 10);
    if (isNaN(n) || n < 0) return;
    mutateDay((d) => ({ ...d, steps: n }));
    setStepInput("");
  };
  const addActivity = () => {
    const meta = ACTIVITIES.find((a) => a.key === selAct);
    const dur = parseInt(durInput, 10) || meta.min;
    mutateDay((d) => ({
      ...d,
      activities: [
        ...d.activities,
        {
          id: Date.now(),
          key: meta.key,
          label: meta.label,
          min: dur,
          pts: pointsFor(meta.met, dur),
        },
      ],
    }));
    setDurInput("");
  };
  const removeActivity = (id) =>
    mutateDay((d) => ({ ...d, activities: d.activities.filter((a) => a.id !== id) }));
  const toggleCalorie = () => mutateDay((d) => ({ ...d, calorie: !d.calorie }));

  // afgeleiden
  const sumP = seasonTotal(state.pieter);
  const sumN = seasonTotal(state.nada);
  const leader =
    sumP.total === sumN.total ? null : sumP.total > sumN.total ? "pieter" : "nada";
  const gap = Math.abs(sumP.total - sumN.total);

  const aColor = PLAYERS[active].color;
  const todayPts = dayPoints(activeDay);
  const sp = stepPoints(activeDay.steps || 0);
  const selMeta = ACTIVITIES.find((a) => a.key === selAct);
  const previewMin = parseInt(durInput, 10) || selMeta.min;
  const previewPts = pointsFor(selMeta.met, previewMin);
  const targetPct = Math.min(100, (todayPts / DAILY_TARGET) * 100);
  const cond10k = (activeDay.steps || 0) >= 10000;
  const condNutSport =
    activeDay.calorie || (activeDay.activities || []).length > 0;
  const goalMet = dayGoalMet(activeDay);
  const nextTier = [...STEP_TIERS].reverse().find((t) => (activeDay.steps || 0) < t.steps);
  const stepPct = Math.min(100, ((activeDay.steps || 0) / 10000) * 100);

  return (
    <div style={{ background: C.bg, color: C.text }} className="min-h-screen">
      <div className="max-w-md mx-auto px-4 pb-16 pt-6">
        {/* Header */}
        <div className="flex items-center justify-between mb-5">
          <div>
            <div className="text-xl font-extrabold tracking-tight">FitDuel</div>
            <div style={{ color: C.muted }} className="text-xs tracking-wide">
              Pieter vs Nada
            </div>
          </div>
          <Trophy size={22} style={{ color: C.gold }} />
        </div>

        {/* Scoreboard hero */}
        <div className="grid grid-cols-2 gap-3 mb-6">
          {["pieter", "nada"].map((p) => {
            const s = p === "pieter" ? sumP : sumN;
            const isLead = leader === p;
            const col = PLAYERS[p].color;
            return (
              <div
                key={p}
                style={{
                  background: C.card,
                  borderColor: isLead ? col : C.line,
                  boxShadow: isLead ? `0 0 0 1px ${col}, 0 8px 30px -12px ${col}` : "none",
                }}
                className="rounded-2xl border p-4 relative overflow-hidden"
              >
                {isLead && (
                  <Crown
                    size={16}
                    style={{ color: col }}
                    className="absolute top-3 right-3"
                  />
                )}
                <div className="flex items-center gap-2 mb-2">
                  <span
                    style={{ background: col }}
                    className="w-2.5 h-2.5 rounded-full"
                  />
                  <span className="text-sm font-semibold">{PLAYERS[p].name}</span>
                </div>
                <div className="text-3xl font-extrabold tabular-nums leading-none">
                  {s.total}
                </div>
                <div style={{ color: C.muted }} className="text-[11px] mt-1">
                  punten dit seizoen
                </div>
              </div>
            );
          })}
        </div>
        {leader && (
          <div className="text-center -mt-3 mb-6">
            <span
              style={{ color: PLAYERS[leader].color }}
              className="text-xs font-semibold"
            >
              {PLAYERS[leader].name} leidt met +{gap}
            </span>
          </div>
        )}

        {/* Ingelogd als */}
        <div
          style={{ background: C.card, borderColor: C.line }}
          className="flex items-center gap-2 p-3 rounded-xl border mb-5"
        >
          <span
            style={{ background: PLAYERS[active].color }}
            className="w-2.5 h-2.5 rounded-full"
          />
          <span className="text-sm font-semibold">
            Ingelogd als {PLAYERS[active].name}
          </span>
          <button
            onClick={() => setAuth(null)}
            style={{ color: C.muted }}
            className="ml-auto flex items-center gap-1 text-xs"
          >
            <LogOut size={14} /> Uitloggen
          </button>
        </div>

        {/* Vandaag-paneel */}
        <div className="flex items-center justify-between mb-3">
          <div className="text-sm font-semibold" style={{ color: C.muted }}>
            Vandaag
          </div>
          <div
            style={{ color: aColor }}
            className="text-sm font-bold tabular-nums"
          >
            +{todayPts} pt
          </div>
        </div>

        {/* Dagdoel */}
        <div
          style={{
            background: C.card,
            borderColor: goalMet ? C.gold : C.line,
            boxShadow: goalMet ? `0 0 0 1px ${C.gold}` : "none",
          }}
          className="rounded-2xl border p-4 mb-3"
        >
          <div className="flex items-center gap-2 mb-2">
            <Target size={18} style={{ color: goalMet ? C.gold : aColor }} />
            <span className="text-sm font-semibold">Dagdoel</span>
            <span
              style={{ color: goalMet ? C.gold : C.muted }}
              className="text-xs ml-auto tabular-nums font-semibold"
            >
              {todayPts} / {DAILY_TARGET} pt
            </span>
          </div>
          <div
            style={{ background: C.cardHi }}
            className="h-2 rounded-full overflow-hidden mb-3"
          >
            <div
              style={{
                width: `${targetPct}%`,
                background: goalMet ? C.gold : aColor,
              }}
              className="h-full rounded-full transition-all duration-500"
            />
          </div>
          <div className="flex items-center gap-2">
            <span style={{ color: C.muted }} className="text-[11px]">
              Bonus +{DAILY_GOAL_BONUS} bij:
            </span>
            <span
              style={{
                background: cond10k ? aColor : C.cardHi,
                color: cond10k ? "#0E1116" : C.muted,
              }}
              className="text-[10px] rounded-full px-2 py-0.5 font-medium"
            >
              {cond10k ? "✓ " : ""}10.000 stappen
            </span>
            <span
              style={{
                background: condNutSport ? aColor : C.cardHi,
                color: condNutSport ? "#0E1116" : C.muted,
              }}
              className="text-[10px] rounded-full px-2 py-0.5 font-medium"
            >
              {condNutSport ? "✓ " : ""}calorie of sport
            </span>
          </div>
        </div>

        {/* Stappen challenge */}
        <div
          style={{ background: C.card, borderColor: C.line }}
          className="rounded-2xl border p-4 mb-3"
        >
          <div className="flex items-center gap-2 mb-3">
            <Footprints size={18} style={{ color: aColor }} />
            <span className="text-sm font-semibold">Stap-challenge</span>
            <span style={{ color: C.muted }} className="text-xs ml-auto tabular-nums">
              {(activeDay.steps || 0).toLocaleString("nl-NL")} / 10.000
            </span>
          </div>
          {/* progress */}
          <div
            style={{ background: C.cardHi }}
            className="h-2 rounded-full overflow-hidden mb-3 relative"
          >
            <div
              style={{ width: `${stepPct}%`, background: aColor }}
              className="h-full rounded-full transition-all duration-500"
            />
          </div>
          <div className="flex gap-2 mb-3">
            {STEP_TIERS.slice()
              .reverse()
              .map((t) => {
                const hit = (activeDay.steps || 0) >= t.steps;
                return (
                  <div
                    key={t.steps}
                    style={{
                      background: hit ? aColor : C.cardHi,
                      color: hit ? "#0E1116" : C.muted,
                    }}
                    className="flex-1 rounded-lg py-1.5 text-center"
                  >
                    <div className="text-[11px] font-semibold">
                      {t.steps / 1000}k
                    </div>
                    <div className="text-[10px] tabular-nums">+{t.pts}</div>
                  </div>
                );
              })}
          </div>
          <div className="flex gap-2">
            <input
              type="number"
              inputMode="numeric"
              value={stepInput}
              onChange={(e) => setStepInput(e.target.value)}
              placeholder="Aantal stappen"
              style={{ background: C.cardHi, borderColor: C.line, color: C.text }}
              className="flex-1 rounded-lg border px-3 py-2 text-sm outline-none"
            />
            <button
              onClick={saveSteps}
              style={{ background: aColor, color: "#0E1116" }}
              className="px-4 rounded-lg text-sm font-semibold"
            >
              Zet
            </button>
          </div>
          <div style={{ color: C.muted }} className="text-[11px] mt-2">
            {sp > 0 ? `Behaald: +${sp} pt` : "Nog geen tier gehaald"}
            {nextTier &&
              ` · nog ${(nextTier.steps - (activeDay.steps || 0)).toLocaleString(
                "nl-NL"
              )} voor +${nextTier.pts}`}
          </div>
        </div>

        {/* Activiteit toevoegen */}
        <div
          style={{ background: C.card, borderColor: C.line }}
          className="rounded-2xl border p-4 mb-3"
        >
          <div className="flex items-center gap-2 mb-3">
            <Dumbbell size={18} style={{ color: aColor }} />
            <span className="text-sm font-semibold">Sportactiviteit</span>
          </div>
          <div className="grid grid-cols-3 gap-2 mb-3">
            {ACTIVITIES.map((a) => {
              const sel = selAct === a.key;
              const Icon = a.icon;
              return (
                <button
                  key={a.key}
                  onClick={() => setSelAct(a.key)}
                  style={{
                    background: sel ? aColor : C.cardHi,
                    color: sel ? "#0E1116" : C.text,
                    borderColor: sel ? aColor : C.line,
                  }}
                  className="rounded-lg border py-2 flex flex-col items-center gap-1"
                >
                  <Icon size={16} />
                  <span className="text-[11px] font-medium">{a.label}</span>
                  <span className="flex gap-0.5 mt-0.5">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <span
                        key={n}
                        className="w-1 h-1 rounded-full"
                        style={{
                          background:
                            n <= intensityDots(a.met)
                              ? sel
                                ? "#0E1116"
                                : aColor
                              : sel
                              ? "rgba(14,17,22,0.25)"
                              : C.line,
                        }}
                      />
                    ))}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="flex gap-2">
            <input
              type="number"
              inputMode="numeric"
              value={durInput}
              onChange={(e) => setDurInput(e.target.value)}
              placeholder={`min (${
                ACTIVITIES.find((a) => a.key === selAct).min
              })`}
              style={{ background: C.cardHi, borderColor: C.line, color: C.text }}
              className="w-28 rounded-lg border px-3 py-2 text-sm outline-none"
            />
            <button
              onClick={addActivity}
              style={{ background: aColor, color: "#0E1116" }}
              className="flex-1 rounded-lg text-sm font-semibold flex items-center justify-center gap-1"
            >
              <Plus size={16} /> Voeg toe · +{previewPts}
            </button>
          </div>

          {activeDay.activities.length > 0 && (
            <div className="mt-3 space-y-2">
              {activeDay.activities.map((a) => (
                <div
                  key={a.id}
                  style={{ background: C.cardHi }}
                  className="flex items-center gap-2 rounded-lg px-3 py-2"
                >
                  <span className="text-sm">{a.label}</span>
                  <span style={{ color: C.muted }} className="text-xs">
                    {a.min} min
                  </span>
                  <span
                    style={{ color: aColor }}
                    className="text-xs font-semibold ml-auto tabular-nums"
                  >
                    +{a.pts}
                  </span>
                  <button onClick={() => removeActivity(a.id)}>
                    <Trash2 size={14} style={{ color: C.muted }} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Calorie-doel */}
        <button
          onClick={toggleCalorie}
          style={{
            background: activeDay.calorie ? aColor : C.card,
            borderColor: activeDay.calorie ? aColor : C.line,
            color: activeDay.calorie ? "#0E1116" : C.text,
          }}
          className="w-full rounded-2xl border p-4 mb-3 flex items-center gap-3"
        >
          <Apple size={18} />
          <span className="text-sm font-semibold">Calorie-doel gehaald</span>
          <span className="text-xs ml-auto font-semibold tabular-nums">
            +{CALORIE_PTS}
          </span>
          <span
            style={{
              borderColor: activeDay.calorie ? "#0E1116" : C.line,
              background: activeDay.calorie ? "#0E1116" : "transparent",
            }}
            className="w-5 h-5 rounded-md border flex items-center justify-center"
          >
            {activeDay.calorie && <Check size={14} style={{ color: aColor }} />}
          </span>
        </button>

        {/* Streak + badges van actieve speler */}
        <div
          style={{ background: C.card, borderColor: C.line }}
          className="rounded-2xl border p-4"
        >
          <div className="flex items-center gap-2 mb-3">
            <Flame size={18} style={{ color: C.gold }} />
            <span className="text-sm font-semibold">
              {computeStreak(state[active])} dagen op rij
            </span>
            <span style={{ color: C.muted }} className="text-xs ml-auto">
              +{computeStreak(state[active]) * STREAK_PER_DAY} bonus
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {badgesFor(state[active], leader === active).map((b, i) => (
              <span
                key={i}
                style={{ background: C.cardHi, borderColor: C.line }}
                className="text-xs rounded-full border px-3 py-1 flex items-center gap-1"
              >
                <span>{b.icon}</span>
                {b.label}
              </span>
            ))}
            {badgesFor(state[active], leader === active).length === 0 && (
              <span style={{ color: C.muted }} className="text-xs">
                Nog geen badges. Sport om ze te ontgrendelen.
              </span>
            )}
          </div>
        </div>

        {/* Scoring referentie (inklapbaar) */}
        <button
          onClick={() => setShowScoring((s) => !s)}
          style={{ color: C.muted }}
          className="w-full flex items-center justify-center gap-1 text-xs mt-5"
        >
          Hoe werkt de puntentelling
          {showScoring ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>
        {showScoring && (
          <div
            style={{ background: C.card, borderColor: C.line, color: C.muted }}
            className="rounded-2xl border p-4 mt-2 text-xs space-y-1.5"
          >
            <div>Stappen: 5k = 10 · 8k = 20 · 10k = 35 (hoogste telt)</div>
            <div>Activiteiten: intensiteit × minuten ÷ 10</div>
            <div>30 min hardlopen ≈ 29 · 30 min wandelen ≈ 11 · 60 min padel = 42</div>
            <div>De stipjes per sport tonen de intensiteit</div>
            <div>Calorie-doel +15 per dag</div>
            <div>Dagdoel +10: bij 10.000 stappen én calorie of sport</div>
            <div>Streefdoel: 50 punten per dag</div>
            <div>Streakbonus: +5 per dag in je huidige reeks</div>
          </div>
        )}
      </div>
    </div>
  );
}
