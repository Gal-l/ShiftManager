import { Check, Ban, Minus, Loader2, Save, Settings2 } from 'lucide-react';
import NoEarlyIcon from './NoEarlyIcon';
import { DAYS, PreferenceStatus } from '../lib/scheduler';
import { getDateForDay } from '../lib/dateUtils';

export interface DayPref {
  status: PreferenceStatus;
  noEarly: boolean;
}

interface PreferencesPanelProps {
  weekId: string;
  userPrefs: Record<string, DayPref>;
  hasUnsavedChanges: boolean;
  saving: boolean;
  onStatusChange: (day: string, status: PreferenceStatus) => void;
  onToggleNoEarly: (day: string) => void;
  onSave: () => void;
  onClear: () => void;
}

const STATUS_BUTTONS: { status: PreferenceStatus; label: string; className: string; icon: JSX.Element; title: string }[] = [
  { status: 'prefer', label: 'Prefer', className: 'prefer', icon: <Check size={16} />, title: 'Prioritize me for a shift on this day' },
  { status: 'prefer not', label: 'Prefer not', className: 'not-prefer', icon: <Minus size={16} />, title: 'Try to avoid, but assign me if necessary' },
  { status: 'can not', label: "Can't", className: 'can-not', icon: <Ban size={16} />, title: 'Strictly do not assign me on this day' },
];

export default function PreferencesPanel({
  weekId, userPrefs, hasUnsavedChanges, saving, onStatusChange, onToggleNoEarly, onSave, onClear,
}: PreferencesPanelProps) {
  return (
    <>
      <h3 className="panel-title">
        <Settings2 size={24} color="var(--accent-primary)" />
        Your Preferences
        {hasUnsavedChanges && <span className="unsaved-badge">Unsaved</span>}
      </h3>

      <p className="panel-hint">
        Tap to choose, tap again to clear. Days you leave empty are fine either way.
        <br />
        <NoEarlyIcon size={13} className="inline-icon" /> <strong>No early</strong> = I can come, but don't make me the early one.
      </p>

      <div className="prefs-list">
        {DAYS.map(day => {
          const pref = userPrefs[day] ?? { status: 'neutral', noEarly: false };
          const cantCome = pref.status === 'can not';
          return (
            <div key={day} className="pref-item">
              <div className="pref-item-header">
                <div className="pref-day">
                  <span className="pref-day-name">{day}</span>
                  <span className="pref-day-date">{getDateForDay(weekId, day)}</span>
                </div>
                <button
                  className={`no-early-toggle ${pref.noEarly && !cantCome ? 'active' : ''}`}
                  onClick={() => onToggleNoEarly(day)}
                  disabled={cantCome}
                  aria-pressed={pref.noEarly && !cantCome}
                  title="I can come, but not early"
                >
                  <NoEarlyIcon size={14} />
                  No early
                </button>
              </div>
              <div className="pref-segmented" role="group" aria-label={`${day} preference`}>
                {STATUS_BUTTONS.map(b => (
                  <button
                    key={b.status}
                    className={`pref-seg-btn ${b.className} ${pref.status === b.status ? 'active' : ''}`}
                    onClick={() => onStatusChange(day, b.status)}
                    aria-pressed={pref.status === b.status}
                    title={b.title}
                  >
                    {b.icon}
                    <span>{b.label}</span>
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <div className={`prefs-actions ${hasUnsavedChanges ? 'sticky' : ''}`}>
        <button className="glass-button danger-outline" onClick={onClear} disabled={saving}>
          Clear
        </button>
        <button className="primary-button" onClick={onSave} disabled={saving || !hasUnsavedChanges}>
          {saving ? <Loader2 className="lucide-spin" size={18} /> : <Save size={18} />}
          {hasUnsavedChanges ? 'Save Preferences' : 'Saved'}
        </button>
      </div>
    </>
  );
}
