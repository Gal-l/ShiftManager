import { createClient } from '@supabase/supabase-js';
import { Preference, Shift, EmployeeSettings, EmployeeSettingsMap, EMPLOYEES, DEFAULT_MAX_DAYS } from './scheduler';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

export const supabase = supabaseUrl && supabaseAnonKey 
  ? createClient(supabaseUrl, supabaseAnonKey) 
  : null;

// Helper for local storage if Supabase is not configured yet
const isLocal = !supabase;

export async function saveUserPreferences(userPreferences: Preference[], week: string, employee: string) {
  if (isLocal) {
    const key = `pickoshifts_prefs_${week}`;
    const data = localStorage.getItem(key);
    const existing = data ? JSON.parse(data) : [];
    const otherPrefs = existing.filter((p: Preference) => p.employee !== employee);
    const updated = [...otherPrefs, ...userPreferences];
    localStorage.setItem(key, JSON.stringify(updated));
    return;
  }
  
  // Real Supabase implementation
  // 1. Delete existing preferences for THIS user for this week
  await supabase!.from('preferences').delete().eq('week', week).eq('employee', employee);
  
  // 2. Insert new preferences
  if (userPreferences.length > 0) {
    const { error } = await supabase!.from('preferences').insert(
      userPreferences.map(p => ({ employee: p.employee, day: p.day, status: p.status, no_early: !!p.no_early, week }))
    );
    if (error) throw new Error(error.message);
  }
}

export async function loadPreferences(week: string): Promise<Preference[]> {
  if (isLocal) {
    const key = `pickoshifts_prefs_${week}`;
    const data = localStorage.getItem(key);
    return data ? JSON.parse(data) : [];
  }

  const { data, error } = await supabase!.from('preferences').select('*').eq('week', week);
  if (error) throw new Error(error.message);
  return (data as Preference[]).map(p => ({ ...p, no_early: !!p.no_early }));
}

export async function saveSchedule(shifts: Shift[], week: string) {
  if (isLocal) {
    const key = `pickoshifts_schedule_${week}`;
    localStorage.setItem(key, JSON.stringify(shifts));
    return;
  }

  // Real Supabase implementation
  await supabase!.from('shifts').delete().eq('week', week);
  
  const { error } = await supabase!.from('shifts').insert(
    shifts.map(s => ({ employee: s.employee, day: s.day, early: !!s.early, week }))
  );
  if (error) throw new Error(error.message);
}

export async function loadSchedule(week: string): Promise<Shift[]> {
  if (isLocal) {
    const key = `pickoshifts_schedule_${week}`;
    const data = localStorage.getItem(key);
    return data ? JSON.parse(data) : [];
  }

  const { data, error } = await supabase!.from('shifts').select('*').eq('week', week);
  if (error) throw new Error(error.message);
  return (data as Shift[]).map(s => ({ employee: s.employee, day: s.day, early: !!s.early }));
}

export async function setScheduleReleased(week: string, isReleased: boolean) {
  if (isLocal) {
    const key = `pickoshifts_released_${week}`;
    localStorage.setItem(key, JSON.stringify(isReleased));
    return;
  }

  const employee = '_SYSTEM_';
  const day = 'RELEASED';
  
  await supabase!.from('preferences').delete().eq('week', week).eq('employee', employee).eq('day', day);
  
  if (isReleased) {
    const { error } = await supabase!.from('preferences').insert([{
      employee,
      day,
      status: 'prefer',
      week
    }]);
    if (error) throw new Error(error.message);
  }
}

export async function isScheduleReleased(week: string): Promise<boolean> {
  if (isLocal) {
    const key = `pickoshifts_released_${week}`;
    const data = localStorage.getItem(key);
    return data ? JSON.parse(data) : false;
  }

  const { data, error } = await supabase!
    .from('preferences')
    .select('*')
    .eq('week', week)
    .eq('employee', '_SYSTEM_')
    .eq('day', 'RELEASED');
    
  if (error) throw new Error(error.message);
  return data && data.length > 0;
}

const SETTINGS_KEY = 'pickoshifts_employee_settings';
const LEGACY_CONSECUTIVE_KEY = 'pickoshifts_prevent_consecutive';

/**
 * Per-person admin settings (max days per week, avoid consecutive days).
 * Always returns an entry for every current employee, filling in defaults.
 */
export async function loadEmployeeSettings(): Promise<EmployeeSettingsMap> {
  let rows: EmployeeSettings[] = [];
  if (isLocal) {
    const data = localStorage.getItem(SETTINGS_KEY);
    rows = data ? JSON.parse(data) : [];
  } else {
    const { data, error } = await supabase!.from('employee_settings').select('*');
    if (error) throw new Error(error.message);
    rows = data as EmployeeSettings[];
  }

  // Older versions kept "avoid consecutive" only in the admin's browser; use it as a seed
  let legacyConsecutive: Record<string, boolean> = {};
  try {
    legacyConsecutive = JSON.parse(localStorage.getItem(LEGACY_CONSECUTIVE_KEY) || '{}');
  } catch (e) { /* ignore */ }

  const map: EmployeeSettingsMap = {};
  EMPLOYEES.forEach(emp => {
    const row = rows.find(r => r.employee === emp);
    map[emp] = row
      ? { employee: emp, max_days: row.max_days ?? DEFAULT_MAX_DAYS, avoid_consecutive: !!row.avoid_consecutive }
      : { employee: emp, max_days: DEFAULT_MAX_DAYS, avoid_consecutive: !!legacyConsecutive[emp] };
  });
  return map;
}

export async function saveEmployeeSetting(setting: EmployeeSettings) {
  if (isLocal) {
    const data = localStorage.getItem(SETTINGS_KEY);
    const existing: EmployeeSettings[] = data ? JSON.parse(data) : [];
    const updated = [...existing.filter(r => r.employee !== setting.employee), setting];
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(updated));
    return;
  }

  const { error } = await supabase!.from('employee_settings').upsert(setting, { onConflict: 'employee' });
  if (error) throw new Error(error.message);
}
