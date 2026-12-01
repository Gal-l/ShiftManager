import { AlarmClockOff, Users } from 'lucide-react';
import { DAYS, EMPLOYEES, Preference } from '../lib/scheduler';

interface OverallViewProps {
  preferences: Preference[];
}

export default function OverallView({ preferences }: OverallViewProps) {
  const submitted = EMPLOYEES.filter(emp => preferences.some(p => p.employee === emp));
  const waiting = EMPLOYEES.filter(emp => !submitted.includes(emp));

  return (
    <>
      <h3 className="panel-title">
        <Users size={24} color="var(--accent-primary)" />
        Overall Employee Preferences
      </h3>

      <div className="submission-status">
        <span className={`staff-pill ${waiting.length === 0 ? 'ok' : 'warn'}`}>
          Submitted {submitted.length}/{EMPLOYEES.length}
        </span>
        {waiting.length > 0 ? (
          <span className="submission-waiting">Waiting for: {waiting.join(', ')}</span>
        ) : (
          <span className="submission-waiting">Everyone has submitted 🎉</span>
        )}
      </div>

      <div className="table-scroll">
        <table className="overall-table">
          <thead>
            <tr>
              <th>Employee</th>
              {DAYS.map(day => <th key={day}>{day}</th>)}
            </tr>
          </thead>
          <tbody>
            {EMPLOYEES.map(emp => (
              <tr key={emp} className={waiting.includes(emp) ? 'not-submitted' : ''}>
                <td className="employee-cell">{emp}</td>
                {DAYS.map(day => {
                  const pref = preferences.find(p => p.employee === emp && p.day === day);
                  const status = pref?.status || 'neutral';
                  return (
                    <td key={day}>
                      <div className="status-cell">
                        {status === 'prefer' && <span className="status-badge prefer">Prefer</span>}
                        {status === 'prefer not' && <span className="status-badge not-prefer">Prefer Not</span>}
                        {status === 'can not' && <span className="status-badge can-not">Can Not</span>}
                        {status === 'neutral' && <span className="status-badge neutral">-</span>}
                        {pref?.no_early && status !== 'can not' && (
                          <span className="status-badge no-early" title="Can come, but not early">
                            <AlarmClockOff size={12} /> No early
                          </span>
                        )}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
