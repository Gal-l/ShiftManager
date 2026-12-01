import { useState } from 'react';
import { Calendar as CalendarIcon, Lock, Unlock, Sunrise, TriangleAlert, Plus, Users, ArrowRightLeft } from 'lucide-react';
import { DAYS, EMPLOYEES, Preference, Shift } from '../lib/scheduler';
import { getDateForDay } from '../lib/dateUtils';

const TARGET_PER_DAY = 2;

interface ScheduleCalendarProps {
  schedule: Shift[];
  preferences: Preference[];
  weekId: string;
  isAdmin: boolean;
  /** Dates + lock controls are shown for This/Next week */
  isCurrentView: boolean;
  /** Admin is in Manual Edit mode */
  editMode: boolean;
  /** When set, the schedule is hidden and this message is shown instead */
  hiddenMessage: string | null;
  lockedDays: string[];
  passedDays: string[];
  todayName: string | null;
  onToggleLock: (day: string) => void;
  onMoveShift: (employee: string, fromDay: string, toDay: string) => void;
  onRemoveShift: (employee: string, day: string) => void;
  onAddShift: (employee: string, day: string) => void;
  onToggleEarly: (employee: string, day: string) => void;
}

export default function ScheduleCalendar({
  schedule, preferences, weekId, isAdmin, isCurrentView, editMode, hiddenMessage,
  lockedDays, passedDays, todayName,
  onToggleLock, onMoveShift, onRemoveShift, onAddShift, onToggleEarly,
}: ScheduleCalendarProps) {
  const [draggedShift, setDraggedShift] = useState<{ employee: string; originalDay: string } | null>(null);
  const [addEmployeeDay, setAddEmployeeDay] = useState<string | null>(null);
  // Tap-to-move (drag-and-drop doesn't work on phones)
  const [moveFrom, setMoveFrom] = useState<{ employee: string; day: string } | null>(null);
  const [dragOverDay, setDragOverDay] = useState<string | null>(null);

  if (hiddenMessage) {
    return (
      <div className="empty-state">
        <CalendarIcon size={48} />
        <p>{hiddenMessage}</p>
      </div>
    );
  }

  const prefFor = (employee: string, day: string) =>
    preferences.find(p => p.employee === employee && p.day === day);

  const handleDrop = (e: React.DragEvent, targetDay: string) => {
    e.preventDefault();
    setDragOverDay(null);
    if (!draggedShift) return;
    const { employee, originalDay } = draggedShift;
    setDraggedShift(null);
    if (originalDay !== targetDay) onMoveShift(employee, originalDay, targetDay);
  };

  return (
    <div className="calendar">
      {DAYS.map(day => {
        const dayShifts = schedule
          .filter(s => s.day === day)
          .sort((a, b) => Number(!!b.early) - Number(!!a.early));
        const count = dayShifts.length;
        const isLocked = lockedDays.includes(day);
        const isPassed = passedDays.includes(day) && isLocked;
        const isToday = todayName === day;
        const hasEarly = dayShifts.some(s => s.early);
        const staffClass = count >= TARGET_PER_DAY ? 'ok' : count === 1 ? 'warn' : 'bad';
        const showShortOutline = isAdmin && isCurrentView && !isPassed && staffClass !== 'ok';

        const classes = [
          'day-card',
          isPassed && 'passed-day',
          isToday && 'today',
          showShortOutline && `short-${staffClass}`,
          (addEmployeeDay === day || moveFrom?.day === day) && 'raised',
          dragOverDay === day && 'drag-over',
        ].filter(Boolean).join(' ');

        return (
          <div
            key={day}
            className={classes}
            onDragOver={(e) => { if (editMode) { e.preventDefault(); setDragOverDay(day); } }}
            onDragLeave={() => setDragOverDay(prev => (prev === day ? null : prev))}
            onDrop={(e) => handleDrop(e, day)}
          >
            <div className="day-name">
              <div className="day-title">
                <span>
                  {day}
                  {isToday && <span className="today-tag">Today</span>}
                </span>
                {isCurrentView && <span className="day-date">{getDateForDay(weekId, day)}</span>}
              </div>
              <div className="day-header-right">
                <span className={`staff-pill ${staffClass}`} title={`${count} scheduled (target ${TARGET_PER_DAY})`}>
                  <Users size={12} /> {count}
                </span>
                {isCurrentView && (isAdmin ? (
                  <button
                    className={`icon-btn ${isLocked ? 'active' : ''}`}
                    onClick={() => onToggleLock(day)}
                    title={isLocked ? 'Unlock this day' : 'Lock this day (keep it when re-generating)'}
                  >
                    {isLocked ? <Lock size={14} /> : <Unlock size={14} />}
                  </button>
                ) : isLocked ? (
                  <span className="icon-btn active" title="Locked"><Lock size={14} /></span>
                ) : null)}
              </div>
            </div>

            <div className="day-shifts">
              {count > 0 ? dayShifts.map(s => {
                const pref = prefFor(s.employee, s.day);
                const status = pref?.status;
                const statusClass =
                  status === 'prefer' ? 'preferred' :
                  status === 'prefer not' ? 'prefer-not-assigned' :
                  status === 'can not' ? 'can-not-assigned' : '';
                return (
                  <div
                    key={s.employee}
                    className={`shift-chip ${statusClass} ${s.early ? 'early' : ''} ${editMode ? 'editable' : ''}`}
                    draggable={editMode}
                    onDragStart={() => setDraggedShift({ employee: s.employee, originalDay: s.day })}
                    onDragEnd={() => { setDraggedShift(null); setDragOverDay(null); }}
                  >
                    {editMode ? (
                      <button
                        className="chip-name chip-move-btn"
                        onClick={() => { setAddEmployeeDay(null); setMoveFrom({ employee: s.employee, day: s.day }); }}
                        title={`Move ${s.employee} to another day`}
                      >
                        {s.employee} {status === 'prefer' && <span className="chip-sparkle">✨</span>}
                      </button>
                    ) : (
                      <span className="chip-name">
                        {s.employee} {status === 'prefer' && <span className="chip-sparkle">✨</span>}
                      </span>
                    )}
                    <span className="chip-actions">
                      {editMode ? (
                        <>
                          <button
                            className={`chip-early-btn ${s.early ? 'active' : ''} ${pref?.no_early ? 'discouraged' : ''}`}
                            onClick={() => onToggleEarly(s.employee, s.day)}
                            title={
                              s.early ? 'Early on this day (click to unset)'
                                : pref?.no_early ? `${s.employee} asked not to come early on this day`
                                : 'Make this person the early one'
                            }
                          >
                            <Sunrise size={14} />
                          </button>
                          <button className="chip-remove" onClick={() => onRemoveShift(s.employee, s.day)} title="Remove">
                            &times;
                          </button>
                        </>
                      ) : s.early ? (
                        <span className="early-badge" title="Comes early"><Sunrise size={13} /> Early</span>
                      ) : null}
                    </span>
                  </div>
                );
              }) : (
                <span className="no-shifts">No shifts</span>
              )}
            </div>

            {isAdmin && count > 0 && !hasEarly && (
              <div className="day-warning"><TriangleAlert size={12} /> No early person</div>
            )}

            {editMode && (
              <div className="add-shift">
                {moveFrom?.day === day ? (
                  <div className="add-shift-popover">
                    <div className="add-shift-popover-header">
                      <span><ArrowRightLeft size={12} className="inline-icon" /> Move {moveFrom.employee} to</span>
                      <button className="icon-btn" onClick={() => setMoveFrom(null)} title="Close">&times;</button>
                    </div>
                    <div className="add-shift-popover-list">
                      {DAYS.filter(d => d !== day).map(d => {
                        const taken = schedule.some(x => x.employee === moveFrom.employee && x.day === d);
                        return (
                          <button
                            key={d}
                            className="glass-button compact"
                            disabled={taken}
                            title={taken ? `${moveFrom.employee} is already on ${d}` : undefined}
                            onClick={() => { onMoveShift(moveFrom.employee, day, d); setMoveFrom(null); }}
                          >
                            {d}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : addEmployeeDay === day ? (
                  <div className="add-shift-popover">
                    <div className="add-shift-popover-header">
                      <span>Add to {day}</span>
                      <button className="icon-btn" onClick={() => setAddEmployeeDay(null)} title="Close">&times;</button>
                    </div>
                    <div className="add-shift-popover-list">
                      {EMPLOYEES.filter(emp => !dayShifts.some(s => s.employee === emp)).length === 0 ? (
                        <span className="no-shifts">Everyone is scheduled</span>
                      ) : (
                        EMPLOYEES.filter(emp => !dayShifts.some(s => s.employee === emp)).map(emp => (
                          <button
                            key={emp}
                            className="glass-button compact"
                            onClick={() => { onAddShift(emp, day); setAddEmployeeDay(null); }}
                          >
                            {emp}
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                ) : (
                  <button className="glass-button add-shift-btn" onClick={() => { setMoveFrom(null); setAddEmployeeDay(day); }}>
                    <Plus size={14} /> Add
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
