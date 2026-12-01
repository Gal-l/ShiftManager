import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronLeft, ChevronRight, Calendar as CalendarIcon, Wand2, Loader2, Trash2, Edit2, Send, CheckCheck,
  CalendarPlus, CalendarCheck, History, Users, Crown, LucideIcon,
} from 'lucide-react';
import {
  DAYS, EMPLOYEES, Preference, Shift, PreferenceStatus, EmployeeSettings, EmployeeSettingsMap, generateSchedule,
} from '../lib/scheduler';
import {
  loadPreferences, saveUserPreferences, loadSchedule, saveSchedule, isScheduleReleased, setScheduleReleased,
  loadEmployeeSettings, saveEmployeeSetting,
} from '../lib/supabase';
import {
  getThisWeekId, getNextWeekId, getPreviousWeekId, getNextWeekFromId, getPassedDaysInWeek, formatWeekRange, getTodayDayName,
} from '../lib/dateUtils';
import { subscribeToPushNotifications } from '../lib/push';
import ScheduleCalendar from '../components/ScheduleCalendar';
import PreferencesPanel, { DayPref } from '../components/PreferencesPanel';
import OverallView from '../components/OverallView';
import AdminPanel from '../components/AdminPanel';

type ViewMode = 'next-week' | 'this-week' | 'history' | 'overall' | 'admin';

const emptyPrefs = (): Record<string, DayPref> =>
  Object.fromEntries(DAYS.map(d => [d, { status: 'neutral' as PreferenceStatus, noEarly: false }]));

export default function Dashboard() {
  const [currentUser, setCurrentUser] = useState<string | null>(null);
  const [userType, setUserType] = useState<string>('User');
  const [viewMode, setViewMode] = useState<ViewMode>('next-week');
  const [mobileSubTab, setMobileSubTab] = useState<'schedule' | 'preferences'>('schedule');
  const [weekId, setWeekId] = useState<string>(getNextWeekId());
  const [isManualEditMode, setIsManualEditMode] = useState(false);
  const [noAloneMode, setNoAloneMode] = useState<boolean>(false);
  const [isReleased, setIsReleased] = useState(false);
  const [employeeSettings, setEmployeeSettings] = useState<EmployeeSettingsMap>({});
  const [settingsError, setSettingsError] = useState<string | null>(null);

  const [lockedDays, setLockedDays] = useState<string[]>([]);
  const [preferences, setPreferences] = useState<Preference[]>([]);
  const [userPrefs, setUserPrefs] = useState<Record<string, DayPref>>(emptyPrefs());
  const [schedule, setSchedule] = useState<Shift[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [toast, setToast] = useState<{ id: number; message: string } | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const [modalState, setModalState] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    type: 'alert' | 'confirm';
    confirmLabel?: string;
    onConfirm?: () => void;
  }>({ isOpen: false, title: '', message: '', type: 'alert' });

  const navigate = useNavigate();
  const isAdmin = userType === 'Admin';
  const thisWeekId = getThisWeekId();
  const nextWeekId = getNextWeekId();

  useEffect(() => {
    const user = localStorage.getItem('pickoshifts_current_user');
    const type = localStorage.getItem('pickoshifts_user_type') || 'User';
    if (!user) {
      navigate('/');
    } else {
      setCurrentUser(user);
      setUserType(type);
      subscribeToPushNotifications(user);
    }

    const savedNoAlone = localStorage.getItem('pickoshifts_no_alone_mode');
    if (savedNoAlone) {
      setNoAloneMode(savedNoAlone === 'true');
    }
  }, [navigate]);

  useEffect(() => {
    if (isAdmin) {
      document.title = '👑 PickoShift';
      document.body.classList.add('admin-mode');
    } else {
      document.title = 'PickoShift';
      document.body.classList.remove('admin-mode');
    }
    return () => {
      document.title = 'PickoShift';
      document.body.classList.remove('admin-mode');
    };
  }, [isAdmin]);

  // Per-person limits are only needed by the admin (Admin tab + Make Shift)
  useEffect(() => {
    if (!currentUser || !isAdmin) return;
    loadEmployeeSettings()
      .then(s => { setEmployeeSettings(s); setSettingsError(null); })
      .catch(err => {
        console.error('Error loading employee settings:', err);
        setSettingsError("Couldn't load team settings from the database, so defaults are used (2 days each). Has the employee_settings table been created?");
      });
  }, [currentUser, isAdmin]);

  useEffect(() => {
    if (!currentUser || viewMode === 'admin') return;

    let targetWeekId = weekId;
    if (viewMode === 'this-week') targetWeekId = thisWeekId;
    else if (viewMode === 'next-week') targetWeekId = nextWeekId;
    // history / overall keep the current weekId, which the arrows change

    setWeekId(targetWeekId);
    fetchData(targetWeekId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode, currentUser]);

  const fetchData = async (targetWeek: string) => {
    setLoading(true);
    try {
      const [prefs, sched, released] = await Promise.all([
        loadPreferences(targetWeek),
        loadSchedule(targetWeek),
        isScheduleReleased(targetWeek),
      ]);
      setPreferences(prefs);
      setSchedule(sched);
      setIsReleased(released);

      const myPrefs = prefs.filter(p => p.employee === currentUser);
      const initialPrefs = emptyPrefs();
      myPrefs.forEach(p => {
        if (initialPrefs[p.day]) initialPrefs[p.day] = { status: p.status, noEarly: !!p.no_early };
      });
      setUserPrefs(initialPrefs);

      setLockedDays(targetWeek === getThisWeekId() ? getPassedDaysInWeek() : []);
    } catch (error) {
      console.error("Error fetching data:", error);
      setModalState({ isOpen: true, title: 'Error', message: 'Failed to load data.', type: 'alert' });
    }
    setLoading(false);
  };

  const goToWeek = (target: string) => {
    setWeekId(target);
    fetchData(target);
  };

  const showToast = (message: string) => {
    window.clearTimeout(toastTimer.current);
    setToast({ id: Date.now(), message });
    toastTimer.current = window.setTimeout(() => setToast(null), 3000);
  };

  const closeModal = () => setModalState(prev => ({ ...prev, isOpen: false }));

  // ---------- Preferences ----------

  const handlePrefChange = (day: string, status: PreferenceStatus) => {
    const current = userPrefs[day];
    const newStatus = current.status === status ? 'neutral' : status;
    setUserPrefs(prev => ({
      ...prev,
      [day]: { status: newStatus, noEarly: newStatus === 'can not' ? false : prev[day].noEarly },
    }));

    if (newStatus === 'prefer') {
      showToast("I love you optimistic way! 💖");
    } else if (newStatus === 'can not') {
      showToast("I hope you have a good excuse! 🤨");
    } else if (newStatus === 'prefer not') {
      showToast("I have my own dreams as well 💭");
    }
  };

  const handleToggleNoEarly = (day: string) => {
    const enabling = !userPrefs[day].noEarly;
    setUserPrefs(prev => ({ ...prev, [day]: { ...prev[day], noEarly: enabling } }));
    if (enabling) showToast("Sleep in, we'll find another early bird 🐦");
  };

  const saveMyPreferences = async () => {
    if (!currentUser) return;
    setSavingPrefs(true);
    try {
      const myNewPrefs: Preference[] = DAYS.map(d => ({
        employee: currentUser,
        day: d,
        status: userPrefs[d].status,
        no_early: userPrefs[d].noEarly,
      }));

      await saveUserPreferences(myNewPrefs, weekId, currentUser);

      const updatedPreferences = [...preferences.filter(p => p.employee !== currentUser), ...myNewPrefs];
      setPreferences(updatedPreferences);
      showToast('Preferences saved ✅');

      const missingEmployees = EMPLOYEES.filter(emp => !updatedPreferences.some(p => p.employee === emp));
      if (missingEmployees.length === 0) {
        fetch('/api/notify-all-set', { method: 'POST' }).catch(console.error);
      }
    } catch (error) {
      console.error("Error saving prefs:", error);
      setModalState({ isOpen: true, title: 'Error', message: 'Failed to save preferences.', type: 'alert' });
    }
    setSavingPrefs(false);
  };

  const handleClearMyPreferences = () => {
    setModalState({
      isOpen: true,
      title: 'Clear Preferences',
      message: 'Are you sure you want to clear your preferences for this week?',
      type: 'confirm',
      onConfirm: async () => {
        closeModal();
        setSavingPrefs(true);
        try {
          await saveUserPreferences([], weekId, currentUser!);
          setPreferences(prev => prev.filter(p => p.employee !== currentUser));
          setUserPrefs(emptyPrefs());
        } catch (error) {
          console.error("Error clearing prefs:", error);
          setModalState({ isOpen: true, title: 'Error', message: 'Failed to clear preferences.', type: 'alert' });
        }
        setSavingPrefs(false);
      }
    });
  };

  // ---------- Schedule (admin) ----------

  const persistSchedule = async (newSchedule: Shift[]) => {
    setSchedule(newSchedule);
    try {
      await saveSchedule(newSchedule, weekId);
    } catch (error) {
      console.error('Error saving schedule:', error);
      showToast('Failed to save schedule: ' + (error as Error).message);
    }
  };

  const handleMakeShift = () => {
    const missingEmployees = EMPLOYEES.filter(emp => !preferences.some(p => p.employee === emp));

    const doGenerate = async () => {
      closeModal();
      setGenerating(true);
      try {
        // Small artificial delay for visual effect
        await new Promise(r => setTimeout(r, 600));

        const lockedShifts = schedule.filter(s => lockedDays.includes(s.day));
        const newSchedule = generateSchedule(preferences, lockedShifts, employeeSettings, noAloneMode, lockedDays);

        await saveSchedule(newSchedule, weekId);
        setSchedule(newSchedule);
      } catch (error) {
        console.error("Error generating shift:", error);
        setModalState({ isOpen: true, title: 'Error', message: 'An error occurred while generating shifts.', type: 'alert' });
      }
      setGenerating(false);
    };

    if (missingEmployees.length > 0) {
      setModalState({
        isOpen: true,
        title: 'Missing Preferences',
        message: `Not all team members have set their preferences for this week.\nMissing: ${missingEmployees.join(', ')}\n\nAre you sure you want to generate the schedule?`,
        type: 'confirm',
        confirmLabel: 'Generate',
        onConfirm: doGenerate
      });
    } else {
      doGenerate();
    }
  };

  const handleClearSchedule = () => {
    setModalState({
      isOpen: true,
      title: 'Clear Schedule',
      message: 'Are you sure you want to clear the schedule for this week? (Locked days will be preserved)',
      type: 'confirm',
      confirmLabel: 'Clear',
      onConfirm: async () => {
        closeModal();
        setGenerating(true);
        try {
          const lockedShifts = schedule.filter(s => lockedDays.includes(s.day));
          await saveSchedule(lockedShifts, weekId);
          setSchedule(lockedShifts);
        } catch (error) {
          console.error("Error clearing shift:", error);
          setModalState({ isOpen: true, title: 'Error', message: 'Failed to clear schedule.', type: 'alert' });
        }
        setGenerating(false);
      }
    });
  };

  const handleMoveShift = (employee: string, fromDay: string, toDay: string) => {
    if (schedule.some(s => s.employee === employee && s.day === toDay)) {
      showToast(`${employee} is already scheduled on ${toDay}`);
      return;
    }
    const newSchedule = schedule.filter(s => !(s.employee === employee && s.day === fromDay));
    newSchedule.push({ employee, day: toDay, early: false });
    persistSchedule(newSchedule);
  };

  const handleRemoveShift = (employee: string, day: string) => {
    persistSchedule(schedule.filter(s => !(s.employee === employee && s.day === day)));
  };

  const handleAddShift = (employee: string, day: string) => {
    persistSchedule([...schedule, { employee, day, early: false }]);
  };

  const handleToggleEarly = (employee: string, day: string) => {
    persistSchedule(schedule.map(s =>
      s.day !== day ? s : { ...s, early: s.employee === employee ? !s.early : false }
    ));
  };

  const handleToggleLock = (day: string) => {
    setLockedDays(prev => (prev.includes(day) ? prev.filter(d => d !== day) : [...prev, day]));
  };

  const handleReleaseSchedule = () => {
    setModalState({
      isOpen: true,
      title: 'Release Schedule',
      message: `Release the schedule for ${formatWeekRange(weekId)}?\nEveryone will get a push notification.`,
      type: 'confirm',
      confirmLabel: 'Release',
      onConfirm: async () => {
        closeModal();
        setGenerating(true);
        try {
          await setScheduleReleased(weekId, true);
          setIsReleased(true);
          fetch('/api/notify-release', { method: 'POST' }).catch(console.error);
          showToast('Schedule released and team notified! 🎉');
        } catch (e) {
          console.error(e);
          showToast('Failed to release schedule: ' + (e as Error).message);
        }
        setGenerating(false);
      }
    });
  };

  // ---------- Admin settings ----------

  const handleChangeSetting = async (setting: EmployeeSettings) => {
    const previous = employeeSettings;
    setEmployeeSettings(prev => ({ ...prev, [setting.employee]: setting }));
    try {
      await saveEmployeeSetting(setting);
      showToast(`${setting.employee}: max ${setting.max_days} days/week${setting.avoid_consecutive ? ', avoid consecutive' : ''}`);
    } catch (error) {
      console.error('Error saving setting:', error);
      setEmployeeSettings(previous);
      setModalState({ isOpen: true, title: 'Error', message: 'Failed to save setting: ' + (error as Error).message, type: 'alert' });
    }
  };

  const toggleNoAloneMode = () => {
    const newVal = !noAloneMode;
    setNoAloneMode(newVal);
    localStorage.setItem('pickoshifts_no_alone_mode', String(newVal));
  };

  const handleTestPush = () => {
    fetch('/api/notify-test', { method: 'POST' })
      .then(async (res) => {
        if (res.ok) {
          showToast('Push notification triggered!');
        } else {
          const err = await res.text();
          showToast('Failed to trigger: ' + err);
        }
      })
      .catch((e) => showToast('Failed to trigger notification: ' + e.message));
  };

  const handleEnableAlerts = () => {
    subscribeToPushNotifications(currentUser!);
    showToast('Notification permission requested');
  };

  // ---------- Derived ----------

  const mySavedPrefs = preferences.filter(p => p.employee === currentUser);
  const hasUnsavedChanges = DAYS.some(day => {
    const saved = mySavedPrefs.find(p => p.day === day);
    const savedStatus = saved?.status || 'neutral';
    const savedNoEarly = !!saved?.no_early;
    return userPrefs[day].status !== savedStatus || userPrefs[day].noEarly !== savedNoEarly;
  });

  if (!currentUser) return null;

  const isCurrentView = viewMode === 'this-week' || viewMode === 'next-week';
  const showsWeekNav = viewMode === 'history' || viewMode === 'overall';
  const showAdminActions = isAdmin && (isCurrentView || viewMode === 'overall');
  const isThisWeek = weekId === thisWeekId;

  const tabs: { id: ViewMode; label: string; icon: LucideIcon }[] = [
    { id: 'next-week', label: 'Next Week', icon: CalendarPlus },
    { id: 'this-week', label: 'This Week', icon: CalendarCheck },
    { id: 'history', label: 'History', icon: History },
    { id: 'overall', label: 'Overall', icon: Users },
    ...(isAdmin ? [{ id: 'admin' as ViewMode, label: 'Admin', icon: Crown }] : []),
  ];

  const weekTag = weekId === thisWeekId ? ' · this week' : weekId === nextWeekId ? ' · next week' : '';
  const subtitle =
    viewMode === 'admin' ? 'Team limits & scheduling rules' :
    viewMode === 'this-week' ? `This week · ${formatWeekRange(weekId)}` :
    viewMode === 'next-week' ? `Next week · ${formatWeekRange(weekId)}` :
    `Week of ${formatWeekRange(weekId)}${weekTag}`;

  return (
    <div>
      <div className="dashboard-header">
        <div>
          <h2 className="page-title">
            Hello, {currentUser}!
            {isAdmin && <span className="page-title-badge">Admin</span>}
          </h2>
          <p className="page-subtitle">{subtitle}</p>
        </div>

        <nav className="tab-bar glass-panel" role="tablist">
          {tabs.map(t => (
            <button
              key={t.id}
              role="tab"
              aria-selected={viewMode === t.id}
              className={`tab-btn ${viewMode === t.id ? 'active' : ''} ${t.id === 'admin' ? 'admin-tab' : ''}`}
              onClick={() => setViewMode(t.id)}
            >
              <t.icon size={16} />
              <span>{t.label}</span>
            </button>
          ))}
        </nav>
      </div>

      {showsWeekNav && (
        <div className="history-toolbar">
          <button
            className="glass-button compact"
            onClick={() => goToWeek(getPreviousWeekId(weekId))}
            aria-label="Previous week"
          >
            <ChevronLeft size={16} /> <span className="hide-on-small">Previous</span>
          </button>
          <span className="history-label">{formatWeekRange(weekId)}{weekTag}</span>
          <button
            className="glass-button compact"
            onClick={() => goToWeek(getNextWeekFromId(weekId))}
            disabled={weekId >= nextWeekId}
            aria-label="Next week"
          >
            <span className="hide-on-small">Next</span> <ChevronRight size={16} />
          </button>
          {!isThisWeek && (
            <button className="glass-button compact history-back" onClick={() => goToWeek(thisWeekId)}>
              Back to This Week
            </button>
          )}
        </div>
      )}

      {viewMode === 'admin' ? (
        <AdminPanel
          settings={employeeSettings}
          settingsError={settingsError}
          onChangeSetting={handleChangeSetting}
          noAloneMode={noAloneMode}
          onToggleNoAlone={toggleNoAloneMode}
          showEnableAlerts={'Notification' in window && Notification.permission !== 'granted'}
          onEnableAlerts={handleEnableAlerts}
          onTestPush={handleTestPush}
        />
      ) : loading ? (
        <div className="loading-state">
          <Loader2 className="lucide-spin" size={48} color="var(--accent-primary)" />
        </div>
      ) : (
        <>
          {isCurrentView && (
            <div className="mobile-subtabs">
              <button
                className={`mobile-subtab-btn ${mobileSubTab === 'schedule' ? 'active' : ''}`}
                onClick={() => setMobileSubTab('schedule')}
              >
                Schedule
              </button>
              <button
                className={`mobile-subtab-btn ${mobileSubTab === 'preferences' ? 'active' : ''}`}
                onClick={() => setMobileSubTab('preferences')}
              >
                Preferences
                {hasUnsavedChanges && <span className="dot" aria-label="unsaved changes" />}
              </button>
            </div>
          )}

          <div className={`dashboard-grid ${isCurrentView ? '' : 'single'}`}>
            <div className={`glass-panel panel-padding ${isCurrentView && mobileSubTab !== 'schedule' ? 'hidden-on-mobile' : ''}`}>
              <h3 className="panel-title">
                <CalendarIcon size={24} color="var(--accent-primary)" />
                Schedule
                {isAdmin && isReleased && <span className="released-tag"><CheckCheck size={14} /> Released</span>}
                {isAdmin && isManualEditMode && showAdminActions && (
                  <span className="editing-tag">Editing · tap a name to move, ☀ to set early</span>
                )}
              </h3>

              <ScheduleCalendar
                schedule={schedule}
                preferences={preferences}
                weekId={weekId}
                isAdmin={isAdmin}
                isCurrentView={isCurrentView}
                editMode={showAdminActions && isManualEditMode}
                hiddenMessage={
                  weekId === nextWeekId && !isAdmin && !isReleased
                    ? 'The schedule for next week has not been released yet.'
                    : null
                }
                lockedDays={lockedDays}
                passedDays={isThisWeek ? getPassedDaysInWeek() : []}
                todayName={isThisWeek ? getTodayDayName() : null}
                onToggleLock={handleToggleLock}
                onMoveShift={handleMoveShift}
                onRemoveShift={handleRemoveShift}
                onAddShift={handleAddShift}
                onToggleEarly={handleToggleEarly}
              />

              {showAdminActions && (
                <div className="action-bar">
                  <div className="action-group">
                    <button
                      className={`glass-button ${isManualEditMode ? 'toggled' : ''}`}
                      onClick={() => setIsManualEditMode(!isManualEditMode)}
                    >
                      <Edit2 size={18} />
                      {isManualEditMode ? 'Done Editing' : 'Manual Edit'}
                    </button>
                    <button className="glass-button danger-outline" onClick={handleClearSchedule} disabled={generating}>
                      <Trash2 size={18} />
                      Clear
                    </button>
                  </div>
                  <div className="action-group">
                    <button className="primary-button" onClick={handleMakeShift} disabled={generating}>
                      {generating ? <Loader2 className="lucide-spin" size={18} /> : <Wand2 size={18} />}
                      {generating ? 'Generating...' : 'Make Shift'}
                    </button>
                    <button
                      className="primary-button success"
                      onClick={handleReleaseSchedule}
                      disabled={generating || isReleased || schedule.length === 0}
                      title="Release schedule to the team"
                    >
                      <Send size={18} />
                      {isReleased ? 'Released' : 'Release'}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {viewMode === 'overall' && (
              <div className="glass-panel panel-padding">
                <OverallView preferences={preferences} />
              </div>
            )}

            {isCurrentView && (
              <div className={`glass-panel panel-padding ${mobileSubTab !== 'preferences' ? 'hidden-on-mobile' : ''}`}>
                <PreferencesPanel
                  weekId={weekId}
                  userPrefs={userPrefs}
                  hasUnsavedChanges={hasUnsavedChanges}
                  saving={savingPrefs}
                  onStatusChange={handlePrefChange}
                  onToggleNoEarly={handleToggleNoEarly}
                  onSave={saveMyPreferences}
                  onClear={handleClearMyPreferences}
                />
              </div>
            )}
          </div>
        </>
      )}

      {toast && (
        <div key={toast.id} className="toast-notification">
          {toast.message}
        </div>
      )}

      {modalState.isOpen && (
        <div className="modal-overlay" onClick={closeModal}>
          <div className="modal-container glass-panel" onClick={e => e.stopPropagation()} role="dialog" aria-modal="true">
            <h3 className="modal-title">{modalState.title}</h3>
            <p className="modal-message">{modalState.message}</p>
            <div className="modal-actions">
              {modalState.type === 'confirm' && (
                <button className="glass-button" onClick={closeModal}>
                  Cancel
                </button>
              )}
              <button
                className="primary-button"
                onClick={() => {
                  if (modalState.type === 'confirm' && modalState.onConfirm) {
                    modalState.onConfirm();
                  } else {
                    closeModal();
                  }
                }}
              >
                {modalState.type === 'confirm' ? (modalState.confirmLabel ?? 'Confirm') : 'OK'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
