import { Minus, Plus, ShieldCheck, Bell, SlidersHorizontal } from 'lucide-react';
import { EMPLOYEES, EmployeeSettings, EmployeeSettingsMap, getSettings, TARGET_DAYS } from '../lib/scheduler';

const MIN_DAYS = 1;
const MAX_DAYS = 5;

interface AdminPanelProps {
  settings: EmployeeSettingsMap;
  settingsError: string | null;
  onChangeSetting: (setting: EmployeeSettings) => void;
  noAloneMode: boolean;
  onToggleNoAlone: () => void;
  showEnableAlerts: boolean;
  onEnableAlerts: () => void;
  onTestPush: () => void;
}

export default function AdminPanel({
  settings, settingsError, onChangeSetting, noAloneMode, onToggleNoAlone,
  showEnableAlerts, onEnableAlerts, onTestPush,
}: AdminPanelProps) {
  return (
    <div className="admin-panel">
      <section className="glass-panel panel-padding">
        <h3 className="panel-title">
          <ShieldCheck size={24} color="var(--accent-primary)" />
          Team Limits
        </h3>
        <p className="panel-hint">
          Everyone aims for {TARGET_DAYS} days a week. A higher limit lets the scheduler give that person an
          extra day <strong>only when a day would otherwise be short-staffed</strong>.
        </p>

        {settingsError && <div className="inline-error">{settingsError}</div>}

        <div className="table-scroll">
          <table className="overall-table admin-table">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Max days / week</th>
                <th>Avoid consecutive days</th>
              </tr>
            </thead>
            <tbody>
              {EMPLOYEES.map(emp => {
                const s = getSettings(settings, emp);
                return (
                  <tr key={emp}>
                    <td className="employee-cell">{emp}</td>
                    <td>
                      <div className="stepper">
                        <button
                          className="icon-btn"
                          onClick={() => onChangeSetting({ ...s, max_days: s.max_days - 1 })}
                          disabled={s.max_days <= MIN_DAYS}
                          aria-label={`Decrease max days for ${emp}`}
                        >
                          <Minus size={14} />
                        </button>
                        <span className={`stepper-value ${s.max_days > TARGET_DAYS ? 'raised' : ''}`}>{s.max_days}</span>
                        <button
                          className="icon-btn"
                          onClick={() => onChangeSetting({ ...s, max_days: s.max_days + 1 })}
                          disabled={s.max_days >= MAX_DAYS}
                          aria-label={`Increase max days for ${emp}`}
                        >
                          <Plus size={14} />
                        </button>
                      </div>
                    </td>
                    <td>
                      <label className="switch" title="Gently avoid scheduling this person on back-to-back days">
                        <input
                          type="checkbox"
                          checked={s.avoid_consecutive}
                          onChange={() => onChangeSetting({ ...s, avoid_consecutive: !s.avoid_consecutive })}
                        />
                        <span className="switch-track" />
                      </label>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="glass-panel panel-padding">
        <h3 className="panel-title">
          <SlidersHorizontal size={24} color="var(--accent-primary)" />
          Algorithm
        </h3>
        <label className="checkbox-row">
          <input type="checkbox" checked={noAloneMode} onChange={onToggleNoAlone} />
          <span>
            <strong>No Alone Mode:</strong> if a day can only get 1 person, leave it empty (0 people) instead.
          </span>
        </label>
      </section>

      <section className="glass-panel panel-padding">
        <h3 className="panel-title">
          <Bell size={24} color="var(--accent-primary)" />
          Notifications
        </h3>
        <div className="button-row">
          {showEnableAlerts && (
            <button className="glass-button warning-outline" onClick={onEnableAlerts}>
              🔔 Enable Alerts
            </button>
          )}
          <button className="glass-button" onClick={onTestPush} title="Send a test push notification">
            🔔 Test Push
          </button>
        </div>
      </section>
    </div>
  );
}
