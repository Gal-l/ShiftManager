export const EMPLOYEES = ["Gal", "Amiel", "Kobi", "Omer", "Yotam"];
export const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"];

/** Everyone aims for this many days per week. */
export const TARGET_DAYS = 2;
/** Default weekly limit for a person (admin can raise/lower it per person). */
export const DEFAULT_MAX_DAYS = 2;
/** Hard cap of people per day. */
export const MAX_PER_DAY = 3;

export type PreferenceStatus = "prefer" | "prefer not" | "can not" | "neutral";

export interface Preference {
  employee: string;
  day: string;
  status: PreferenceStatus;
  /** "I can come, but not as the early one." */
  no_early?: boolean;
}

export interface Shift {
  employee: string;
  day: string;
  /** This person opens (comes early) on this day. */
  early?: boolean;
}

export interface EmployeeSettings {
  employee: string;
  max_days: number;
  avoid_consecutive: boolean;
}

export type EmployeeSettingsMap = Record<string, EmployeeSettings>;

export function getSettings(settings: EmployeeSettingsMap, emp: string): EmployeeSettings {
  return settings[emp] ?? { employee: emp, max_days: DEFAULT_MAX_DAYS, avoid_consecutive: false };
}

const DAY_WEIGHTS: Record<string, number> = {
  "Sunday": 0.01,
  "Monday": 0.02,
  "Tuesday": 0.03,
  "Wednesday": 0.04,
  "Thursday": 0.05
};

// Scoring weights
const PREFER_SCORE = 50;
const PREFER_NOT_SCORE = -500;
const MISSING_TARGET_DAY_PENALTY = -1000;
const EXTRA_DAY_PENALTY = -300;
const CONSECUTIVE_PENALTY = -0.1;
const NO_EARLY_CAPABLE_PENALTY = -800;

function dayCountScore(count: number, noAloneMode: boolean): number {
  if (count === 0) return -100000;
  // In No Alone Mode a lone person gets removed afterwards, so that day ends up empty AND the
  // person loses a shift. Score it worse than an empty day so the search places them elsewhere.
  if (count === 1) return noAloneMode ? -100000 + MISSING_TARGET_DAY_PENALTY : -10000;
  if (count === 2) return 1000;
  if (count === 3) return 500;
  if (count === 4) return -5000;
  return -20000;
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function combinations<T>(arr: T[], k: number): T[][] {
  const result: T[][] = [];
  const combo: T[] = [];
  function rec(start: number) {
    if (combo.length === k) {
      result.push([...combo]);
      return;
    }
    for (let i = start; i < arr.length; i++) {
      combo.push(arr[i]);
      rec(i + 1);
      combo.pop();
    }
  }
  rec(0);
  return result;
}

type PrefLookup = Record<string, Record<string, Preference>>;

function buildPrefLookup(preferences: Preference[]): PrefLookup {
  const map: PrefLookup = {};
  preferences.forEach(p => {
    if (!map[p.employee]) map[p.employee] = {};
    map[p.employee][p.day] = p;
  });
  return map;
}

function statusOf(lookup: PrefLookup, emp: string, day: string): PreferenceStatus {
  return lookup[emp]?.[day]?.status ?? "neutral";
}

function isNoEarly(lookup: PrefLookup, emp: string, day: string): boolean {
  return !!lookup[emp]?.[day]?.no_early;
}

interface Option {
  /** Indices into openDays */
  dayIdx: number[];
  /** For each chosen day, whether this person can be the early one */
  earlyCapable: boolean[];
  score: number;
}

/**
 * Builds the schedule.
 * - Each person aims for TARGET_DAYS (or their max if lower). People whose max is higher only get
 *   extra days when it lifts an under-staffed day.
 * - Locked days are kept exactly as they are (no one is added or removed).
 * - Afterwards, one early person is chosen per day (see assignEarly).
 */
export function generateSchedule(
  preferences: Preference[],
  lockedShifts: Shift[] = [],
  settings: EmployeeSettingsMap = {},
  noAloneMode: boolean = false,
  lockedDays?: string[]
): Shift[] {
  const lookup = buildPrefLookup(preferences);
  const closedDays = new Set(lockedDays ?? lockedShifts.map(s => s.day));
  const openDays = DAYS.filter(d => !closedDays.has(d));

  // Locked shifts count toward each person's weekly total
  const lockedCount: Record<string, number> = {};
  const lockedDayIdx: Record<string, number[]> = {};
  EMPLOYEES.forEach(e => { lockedCount[e] = 0; lockedDayIdx[e] = []; });
  lockedShifts.forEach(s => {
    if (lockedCount[s.employee] !== undefined) {
      lockedCount[s.employee]++;
      lockedDayIdx[s.employee].push(DAYS.indexOf(s.day));
    }
  });

  // Precompute every candidate day-set per employee
  const primaryOptions: Record<string, Option[]> = {};
  const fallbackOptions: Record<string, Option[]> = {};

  EMPLOYEES.forEach(emp => {
    const s = getSettings(settings, emp);
    const maxDays = Math.max(0, s.max_days);
    const target = Math.min(TARGET_DAYS, maxDays);
    const locked = lockedCount[emp];
    const remainingTarget = Math.max(0, target - locked);
    const remainingMax = Math.max(0, maxDays - locked);

    const allowed: number[] = [];
    openDays.forEach((d, i) => {
      if (statusOf(lookup, emp, d) !== "can not") allowed.push(i);
    });

    const minSize = Math.min(remainingTarget, allowed.length);
    const maxSize = Math.min(remainingMax, allowed.length);

    const makeOption = (dayIdx: number[]): Option => {
      let score = 0;
      dayIdx.forEach(i => {
        const st = statusOf(lookup, emp, openDays[i]);
        if (st === "prefer") score += PREFER_SCORE;
        else if (st === "prefer not") score += PREFER_NOT_SCORE;
        score += DAY_WEIGHTS[openDays[i]];
      });
      score += Math.max(0, remainingTarget - dayIdx.length) * MISSING_TARGET_DAY_PENALTY;
      score += Math.max(0, dayIdx.length - remainingTarget) * EXTRA_DAY_PENALTY;

      if (s.avoid_consecutive) {
        const chosen = dayIdx.map(i => DAYS.indexOf(openDays[i]));
        const all = [...chosen, ...lockedDayIdx[emp]];
        chosen.forEach(a => {
          all.forEach(b => {
            // count each adjacent pair once; pairs between two chosen days appear twice
            if (b === a + 1 || (b === a - 1 && !chosen.includes(b))) score += CONSECUTIVE_PENALTY;
          });
        });
      }

      return {
        dayIdx,
        earlyCapable: dayIdx.map(i => !isNoEarly(lookup, emp, openDays[i])),
        score
      };
    };

    primaryOptions[emp] = [];
    for (let size = minSize; size <= maxSize; size++) {
      combinations(allowed, size).forEach(c => primaryOptions[emp].push(makeOption(c)));
    }
    fallbackOptions[emp] = [];
    for (let size = 0; size < minSize; size++) {
      combinations(allowed, size).forEach(c => fallbackOptions[emp].push(makeOption(c)));
    }
  });

  const dayCounts = new Array(openDays.length).fill(0);
  const earlyCapableCounts = new Array(openDays.length).fill(0);
  const chosen: Record<string, Option | null> = {};

  let bestScore = -Infinity;
  let best: Record<string, Option | null> = {};

  // Randomize employee order so exact ties are broken fairly between runs
  const order = shuffle(EMPLOYEES);

  function solve(empIndex: number, currentScore: number) {
    if (empIndex === order.length) {
      let score = currentScore;
      for (let i = 0; i < openDays.length; i++) {
        score += dayCountScore(dayCounts[i], noAloneMode);
        if (dayCounts[i] > 0 && earlyCapableCounts[i] === 0) score += NO_EARLY_CAPABLE_PENALTY;
      }
      if (score > bestScore) {
        bestScore = score;
        best = { ...chosen };
      }
      return;
    }

    const emp = order[empIndex];
    const tryOptions = (options: Option[]): boolean => {
      let any = false;
      for (const opt of options) {
        if (opt.dayIdx.some(i => dayCounts[i] >= MAX_PER_DAY)) continue;
        any = true;
        opt.dayIdx.forEach((i, k) => {
          dayCounts[i]++;
          if (opt.earlyCapable[k]) earlyCapableCounts[i]++;
        });
        chosen[emp] = opt;
        solve(empIndex + 1, currentScore + opt.score);
        opt.dayIdx.forEach((i, k) => {
          dayCounts[i]--;
          if (opt.earlyCapable[k]) earlyCapableCounts[i]--;
        });
      }
      return any;
    };

    if (!tryOptions(primaryOptions[emp])) {
      tryOptions(fallbackOptions[emp]);
    }
    chosen[emp] = null;
  }

  solve(0, 0);

  let newShifts: Shift[] = [];
  EMPLOYEES.forEach(emp => {
    best[emp]?.dayIdx.forEach(i => newShifts.push({ employee: emp, day: openDays[i] }));
  });

  if (noAloneMode) {
    const counts: Record<string, number> = {};
    newShifts.forEach(s => { counts[s.day] = (counts[s.day] || 0) + 1; });
    newShifts = newShifts.filter(s => counts[s.day] !== 1);
  }

  // Locked shifts (including people no longer on the roster) are passed through untouched
  const finalSchedule = [...lockedShifts.map(s => ({ ...s })), ...newShifts];
  return assignEarly(finalSchedule, preferences, [...closedDays]);
}

/**
 * Picks exactly one early person per day (among people who didn't mark "no early"),
 * spreading early days as evenly as possible across the team.
 * Days in `fixedDays` keep whatever early flag they already have.
 */
export function assignEarly(schedule: Shift[], preferences: Preference[], fixedDays: string[] = []): Shift[] {
  const lookup = buildPrefLookup(preferences);
  const result = schedule.map(s => ({ ...s, early: fixedDays.includes(s.day) ? !!s.early : false }));

  const earlyCounts: Record<string, number> = {};
  result.forEach(s => {
    if (earlyCounts[s.employee] === undefined) earlyCounts[s.employee] = 0;
    if (s.early) earlyCounts[s.employee]++;
  });

  // Candidates per free day: indices into result, shuffled for random tie-breaking
  const candidatesPerDay: number[][] = DAYS
    .filter(d => !fixedDays.includes(d))
    .map(d => shuffle(
      result
        .map((s, idx) => ({ s, idx }))
        .filter(({ s }) => s.day === d && !isNoEarly(lookup, s.employee, d))
        .map(({ idx }) => idx)
    ))
    .filter(c => c.length > 0);

  let bestCost = Infinity;
  let bestPick: number[] = [];
  const pick: number[] = [];

  function cost(): number {
    return Object.values(earlyCounts).reduce((sum, c) => sum + c * c, 0);
  }

  function rec(dayIndex: number) {
    if (dayIndex === candidatesPerDay.length) {
      const c = cost();
      if (c < bestCost) {
        bestCost = c;
        bestPick = [...pick];
      }
      return;
    }
    for (const idx of candidatesPerDay[dayIndex]) {
      const emp = result[idx].employee;
      earlyCounts[emp]++;
      pick.push(idx);
      rec(dayIndex + 1);
      pick.pop();
      earlyCounts[emp]--;
    }
  }

  rec(0);
  bestPick.forEach(idx => { result[idx].early = true; });
  return result;
}
