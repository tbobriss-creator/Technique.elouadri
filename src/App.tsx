import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { collection, doc, getDoc, onSnapshot, query, where } from 'firebase/firestore';
import {
  BarChart3,
  Bot,
  CheckSquare,
  Cpu,
  DoorOpen,
  Globe,
  Home,
  LogOut,
  Moon,
  Snowflake,
  Sun,
  Users,
  WifiOff,
  Wrench,
} from 'lucide-react';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testFirestoreConnection,
} from './firebase';
import { getT } from './i18n/translations';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { useTheme } from './hooks/useTheme';
import {
  AuditLogEntry,
  Equipment,
  Intervention,
  InterventionStatus,
  Language,
  ManagerSettings,
  OfflineQueuedIntervention,
  RoomRecord,
  TaskItem,
  TeamAccount,
  TeamRosterMember,
  UserRole,
} from './types/models';
import {
  bindWorkerUid,
  claimManagerWorkspace,
  createIntervention,
  deleteTeamMember,
  removeEquipment,
  removeIntervention,
  removeTask,
  saveEquipment,
  saveManagerSettings,
  saveTask,
  saveTeamMember,
  transferManagerAccount,
  updateIntervention,
  updateTaskStatus,
} from './utils/firestoreService';
import {
  getQueuedInterventions,
  removeQueuedIntervention,
  saveQueuedIntervention,
} from './utils/offlineQueue';
import { loadRoomsFromStorage } from './utils/roomsStorage';
import { AuthGate } from './components/AuthGate';
import { EquipmentManager } from './components/EquipmentManager';
import { InterventionDetailModal } from './components/InterventionDetailModal';
import { InterventionFormModal } from './components/InterventionFormModal';
import { InterventionsListView } from './components/InterventionsListView';
import { ManagerAIAssistant } from './components/ManagerAIAssistant';
import { ManagerDashboard, ManagerSection } from './components/ManagerDashboard';
import { PWAInstallButton, PWAInstallModal } from './components/PWAInstallButton';
import { ReportsView } from './components/ReportsView';
import { RoomsManager } from './components/RoomsManager';
import { TasksManager } from './components/TasksManager';
import { TeamManager } from './components/TeamManager';
import { WorkerHome } from './components/WorkerHome';

export default function App() {
  const [lang, setLang] = useState<Language>(() => {
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('froidops_lang') : null;
    return saved === 'fr' ? 'fr' : 'ar';
  });
  const t = getT(lang);
  const isOnline = useOnlineStatus();
  const { theme, toggleTheme } = useTheme();
  const [installModalOpen, setInstallModalOpen] = useState(false);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    localStorage.setItem('froidops_lang', lang);
  }, [lang]);

  useEffect(() => {
    testFirestoreConnection();
  }, []);

  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [accessChecked, setAccessChecked] = useState(false);
  const [needsManagerClaim, setNeedsManagerClaim] = useState(false);
  const [claimingManager, setClaimingManager] = useState(false);
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [role, setRole] = useState<UserRole>('worker');
  const [managerEmail, setManagerEmail] = useState('');
  const [currentMemberId, setCurrentMemberId] = useState('');
  const [currentUserName, setCurrentUserName] = useState('');

  const [allowedEmails, setAllowedEmails] = useState<string[]>([]);
  const [aiEnabled, setAiEnabled] = useState(false);
  const [managerSettings, setManagerSettings] = useState<ManagerSettings>({
    managerEmail: '',
    aiEnabled: false,
    aiTermsAcknowledged: false,
    carelPlannedHost: '',
    carelIntegrationStage: 'not_connected_phase_2',
  });

  const [teamAccounts, setTeamAccounts] = useState<TeamAccount[]>([]);
  const [rosterList, setRosterList] = useState<TeamRosterMember[]>([]);
  const [equipmentList, setEquipmentList] = useState<Equipment[]>([]);
  const [tasksList, setTasksList] = useState<TaskItem[]>([]);
  const [interventionsList, setInterventionsList] = useState<Intervention[]>([]);
  const [roomsList, setRoomsList] = useState<RoomRecord[]>(() => loadRoomsFromStorage());

  const [offlineQueue, setOfflineQueue] = useState<OfflineQueuedIntervention[]>([]);
  const [syncingQueue, setSyncingQueue] = useState(false);

  const [managerSection, setManagerSection] = useState<ManagerSection>('home');
  const [interventionFilter, setInterventionFilter] = useState<'all' | 'open' | InterventionStatus>('all');

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingIntervention, setEditingIntervention] = useState<Intervention | null>(null);
  const [taskForIntervention, setTaskForIntervention] = useState<TaskItem | null>(null);
  const [selectedIntervention, setSelectedIntervention] = useState<Intervention | null>(null);

  // Auth listener & dynamic manager resolution
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      setAuthReady(true);
      setNeedsManagerClaim(false);
      setAuthError(null);
      setIsAuthorized(false);
      setRole('worker');
      setManagerEmail('');
      setCurrentMemberId('');
      setCurrentUserName('');
      setTeamAccounts([]);
      setRosterList([]);
      setEquipmentList([]);
      setTasksList([]);
      setInterventionsList([]);

      if (!user) {
        setAccessChecked(true);
        return;
      }

      const userEmail = (user.email || '').trim().toLowerCase();
      if (!userEmail || !user.emailVerified) {
        setAccessChecked(true);
        return;
      }

      setAccessChecked(false);
      try {
        const accessSnap = await getDoc(doc(db, 'team_config', 'access'));
        const accessData = accessSnap.exists()
          ? (accessSnap.data() as { managerEmail?: string; allowedEmails?: string[] })
          : null;

        if (!accessData || !accessData.managerEmail) {
          setNeedsManagerClaim(true);
          setIsAuthorized(false);
          setAccessChecked(true);
          return;
        }

        const activeManagerEmail = accessData.managerEmail.trim().toLowerCase();
        setManagerEmail(activeManagerEmail);

        if (userEmail === activeManagerEmail) {
          await claimManagerWorkspace(user.uid, user.displayName || 'الرئيس', userEmail);
          setRole('manager');
          setCurrentMemberId('manager_primary');
          setCurrentUserName(user.displayName || 'الرئيس');
          setIsAuthorized(true);
          setAccessChecked(true);
          return;
        }
      } catch (err) {
        console.warn('Initial manager access check fell back to worker lookup:', err);
      }
    });
    return () => unsub();
  }, []);

  // Worker authorization lookup
  useEffect(() => {
    if (!authReady || !authUser || needsManagerClaim) return;
    const userEmail = (authUser.email || '').trim().toLowerCase();
    if (!userEmail || !authUser.emailVerified) return;
    if (managerEmail && userEmail === managerEmail) return;

    const q = query(collection(db, 'team_accounts'), where('email', '==', userEmail));
    const unsub = onSnapshot(
      q,
      (snap) => {
        if (snap.empty) {
          setIsAuthorized(false);
          setAccessChecked(true);
          return;
        }
        const docSnap = snap.docs[0];
        const acc = { id: docSnap.id, ...(docSnap.data() as Omit<TeamAccount, 'id'>) };
        if (!acc.active) {
          setIsAuthorized(false);
          setAccessChecked(true);
          return;
        }
        setRole(acc.role);
        setManagerEmail(acc.managerEmail || managerEmail);
        setCurrentMemberId(acc.id);
        setCurrentUserName(acc.name || authUser.displayName || userEmail);
        setIsAuthorized(true);
        setAccessChecked(true);
        if (!acc.uid) {
          bindWorkerUid(acc.id, authUser.uid).catch(console.error);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'team_accounts');
      }
    );
    return () => unsub();
  }, [authReady, authUser, needsManagerClaim, managerEmail]);

  // Operational data listeners (only when authorized)
  useEffect(() => {
    if (!authUser || !isAuthorized) return;
    const userEmail = (authUser.email || '').trim().toLowerCase();

    const unsubConfig = onSnapshot(
      doc(db, 'team_config', 'access'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as {
            managerEmail?: string;
            allowedEmails?: string[];
            aiEnabled?: boolean;
          };
          if (data.managerEmail) setManagerEmail(data.managerEmail.toLowerCase());
          if (Array.isArray(data.allowedEmails)) setAllowedEmails(data.allowedEmails);
          setAiEnabled(Boolean(data.aiEnabled));
        }
      },
      (error) => handleFirestoreError(error, OperationType.GET, 'team_config/access')
    );

    const rosterRef = query(
      collection(db, 'team_roster'),
      where('allowedEmails', 'array-contains', userEmail)
    );
    const unsubRoster = onSnapshot(
      rosterRef,
      (snap) => {
        setRosterList(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TeamRosterMember, 'id'>) }))
        );
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'team_roster')
    );

    const eqRef = query(
      collection(db, 'equipment'),
      where('allowedEmails', 'array-contains', userEmail)
    );
    const unsubEq = onSnapshot(
      eqRef,
      (snap) => {
        setEquipmentList(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Equipment, 'id'>) }))
        );
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'equipment')
    );

    const tasksRef = query(
      collection(db, 'tasks'),
      where('allowedEmails', 'array-contains', userEmail)
    );
    const unsubTasks = onSnapshot(
      tasksRef,
      (snap) => {
        setTasksList(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TaskItem, 'id'>) })));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'tasks')
    );

    const intRef = query(
      collection(db, 'interventions'),
      where('allowedEmails', 'array-contains', userEmail)
    );
    const unsubInt = onSnapshot(
      intRef,
      (snap) => {
        setInterventionsList(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Intervention, 'id'>) }))
        );
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'interventions')
    );

    let unsubAccounts: () => void = () => {};
    let unsubSettings: () => void = () => {};
    if (role === 'manager') {
      unsubAccounts = onSnapshot(
        query(collection(db, 'team_accounts'), where('managerEmail', '==', userEmail)),
        (snap) => {
          setTeamAccounts(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TeamAccount, 'id'>) }))
          );
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'team_accounts')
      );
      unsubSettings = onSnapshot(
        doc(db, 'manager_settings', 'default'),
        (snap) => {
          if (snap.exists()) {
            setManagerSettings(snap.data() as ManagerSettings);
          }
        },
        (error) => handleFirestoreError(error, OperationType.GET, 'manager_settings/default')
      );
    }

    return () => {
      unsubConfig();
      unsubRoster();
      unsubEq();
      unsubTasks();
      unsubInt();
      unsubAccounts();
      unsubSettings();
    };
  }, [authUser, isAuthorized, role]);

  // Offline Queue load & sync
  const refreshQueue = useCallback(async () => {
    const items = await getQueuedInterventions();
    setOfflineQueue(items);
  }, []);

  useEffect(() => {
    refreshQueue();
  }, [refreshQueue]);

  const flushOfflineQueue = useCallback(async () => {
    if (!isOnline || !isAuthorized || syncingQueue) return;
    const queued = await getQueuedInterventions();
    if (queued.length === 0) return;

    setSyncingQueue(true);
    try {
      for (const item of queued) {
        try {
          if (item.mode === 'update' && item.targetId) {
            await updateIntervention(item.targetId, item.payload);
          } else {
            await createIntervention({ ...item.payload, allowedEmails });
          }
          await removeQueuedIntervention(item.localId);
        } catch (err) {
          await saveQueuedIntervention({
            ...item,
            syncState: 'sync_error',
            lastError: err instanceof Error ? err.message : 'Sync failed',
          });
        }
      }
      await refreshQueue();
    } finally {
      setSyncingQueue(false);
    }
  }, [isOnline, isAuthorized, syncingQueue, allowedEmails, refreshQueue]);

  useEffect(() => {
    if (isOnline && isAuthorized && offlineQueue.length > 0) {
      flushOfflineQueue();
    }
  }, [isOnline, isAuthorized, offlineQueue.length, flushOfflineQueue]);

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed');
    }
  };

  const handleSwitchAccount = async () => {
    setAuthError(null);
    try {
      await signOut(auth);
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Account switch failed');
    }
  };

  const handleClaimManager = async () => {
    if (!authUser || !authUser.email) return;
    setClaimingManager(true);
    setAuthError(null);
    try {
      const userEmail = authUser.email.trim().toLowerCase();
      await claimManagerWorkspace(authUser.uid, authUser.displayName || 'الرئيس', userEmail);
      setManagerEmail(userEmail);
      setRole('manager');
      setCurrentMemberId('manager_primary');
      setCurrentUserName(authUser.displayName || 'الرئيس');
      setNeedsManagerClaim(false);
      setIsAuthorized(true);
      setAccessChecked(true);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Claim failed');
    } finally {
      setClaimingManager(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleTransferManager = async (newEmail: string, newName?: string) => {
    await transferManagerAccount(managerEmail, newEmail, newName);
    await signOut(auth);
    await signInWithPopup(auth, googleProvider);
  };

  const handleSaveInterventionOnline = async (
    payload: Omit<Intervention, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => {
    if (existingId) {
      if (role === 'worker') {
        const {
          taskId: _taskId,
          occurredAt: _occurredAt,
          managerComment: _managerComment,
          closedByName: _closedByName,
          createdByUid: _createdByUid,
          createdByName: _createdByName,
          allowedEmails: _allowedEmails,
          ...workerEditableFields
        } = payload;
        await updateIntervention(existingId, workerEditableFields);
      } else {
        await updateIntervention(existingId, payload);
      }
    } else {
      await createIntervention(payload);
      if (payload.taskId) {
        await updateTaskStatus(
          payload.taskId,
          payload.status === 'completed' ? 'completed' : 'in_progress'
        );
      }
    }
  };

  const handleSaveInterventionOffline = async (
    payload: Omit<Intervention, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => {
    await saveQueuedIntervention({
      localId: `offline_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      mode: existingId ? 'update' : 'create',
      targetId: existingId,
      payload,
      queuedAtIso: new Date().toISOString(),
      syncState: 'pending_sync',
    });
    await refreshQueue();
  };

  const handleManagerReviewAction = async (
    id: string,
    updates: Partial<Intervention>,
    auditEntry: AuditLogEntry
  ) => {
    const target = interventionsList.find((i) => i.id === id);
    if (!target) return;
    await updateIntervention(id, {
      ...updates,
      auditLog: [...target.auditLog, auditEntry].slice(-50),
    });
  };

  if (!authReady || (authUser && !accessChecked)) {
    return (
      <AuthGate
        mode="loading"
        lang={lang}
        theme={theme}
        onToggleTheme={toggleTheme}
        onToggleLang={() => setLang((l) => (l === 'ar' ? 'fr' : 'ar'))}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
      />
    );
  }

  if (!authUser) {
    return (
      <AuthGate
        mode="login"
        lang={lang}
        theme={theme}
        onToggleTheme={toggleTheme}
        onToggleLang={() => setLang((l) => (l === 'ar' ? 'fr' : 'ar'))}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        authError={authError}
      />
    );
  }

  if (needsManagerClaim) {
    return (
      <AuthGate
        mode="claim_manager"
        lang={lang}
        theme={theme}
        onToggleTheme={toggleTheme}
        onToggleLang={() => setLang((l) => (l === 'ar' ? 'fr' : 'ar'))}
        onSignIn={handleSignIn}
        onSwitchAccount={handleSwitchAccount}
        onClaimManager={handleClaimManager}
        onSignOut={handleSignOut}
        userEmail={authUser.email}
        authError={authError}
        busy={claimingManager}
      />
    );
  }

  if (!isAuthorized) {
    return (
      <AuthGate
        mode="unauthorized"
        lang={lang}
        theme={theme}
        onToggleTheme={toggleTheme}
        onToggleLang={() => setLang((l) => (l === 'ar' ? 'fr' : 'ar'))}
        onSignIn={handleSignIn}
        onSwitchAccount={handleSwitchAccount}
        onSignOut={handleSignOut}
        userEmail={authUser.email}
      />
    );
  }

  const managerNavItems: Array<{
    id: ManagerSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'home', label: t.navHome, icon: Home },
    { id: 'rooms', label: t.navRooms, icon: DoorOpen },
    { id: 'equipment', label: t.navEquipment, icon: Cpu },
    { id: 'interventions', label: t.navInterventions, icon: Wrench },
    { id: 'tasks', label: t.navTasks, icon: CheckSquare },
    { id: 'team', label: t.navTeam, icon: Users },
    { id: 'reports', label: t.navReports, icon: BarChart3 },
    { id: 'ai', label: t.navAI, icon: Bot },
  ];

  const liveSelectedIntervention = selectedIntervention
    ? interventionsList.find((i) => i.id === selectedIntervention.id) || selectedIntervention
    : null;

  return (
    <div className="min-h-screen bg-white dark:bg-[#071121] text-slate-950 dark:text-white flex flex-col transition-colors">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 h-14 bg-white/95 dark:bg-[#0e1b33]/95 backdrop-blur-md border-b border-blue-200 dark:border-blue-900 px-3 sm:px-6 flex items-center justify-between gap-2 no-print">
        <div className="flex items-center gap-2 shrink-0">
          <div className="w-8 h-8 rounded-lg bg-blue-700 dark:bg-blue-600 text-white flex items-center justify-center shrink-0">
            <Snowflake className="w-4 h-4" />
          </div>
          <span className="text-base font-extrabold tracking-tight text-slate-950 dark:text-white whitespace-nowrap">
            {t.appName}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <PWAInstallButton
            lang={lang}
            compact
            onTrigger={() => setInstallModalOpen(true)}
          />

          <button
            type="button"
            onClick={toggleTheme}
            title={theme === 'dark' ? t.dayModeFull : t.nightModeFull}
            className="min-h-[36px] px-2.5 inline-flex items-center gap-1 rounded-lg border border-blue-200 dark:border-blue-700 bg-white dark:bg-[#071121] text-xs font-extrabold text-slate-950 dark:text-white hover:bg-blue-50 dark:hover:bg-blue-950 whitespace-nowrap"
          >
            {theme === 'dark' ? (
              <Sun className="w-3.5 h-3.5 text-blue-300 shrink-0" />
            ) : (
              <Moon className="w-3.5 h-3.5 text-blue-700 shrink-0" />
            )}
            <span className="hidden sm:inline">{theme === 'dark' ? t.dayMode : t.nightMode}</span>
          </button>

          <button
            type="button"
            onClick={() => setLang((l) => (l === 'ar' ? 'fr' : 'ar'))}
            className="min-h-[36px] px-2.5 inline-flex items-center gap-1 rounded-lg border border-blue-200 dark:border-blue-700 bg-white dark:bg-[#071121] text-xs font-extrabold text-slate-950 dark:text-white hover:bg-blue-50 dark:hover:bg-blue-950 whitespace-nowrap"
          >
            <Globe className="w-3.5 h-3.5 text-blue-700 dark:text-blue-300" />
            <span>{t.langSwitch}</span>
          </button>

          <button
            type="button"
            onClick={handleSignOut}
            title={t.signOut}
            className="min-h-[36px] px-2.5 inline-flex items-center gap-1 rounded-lg border border-blue-200 dark:border-blue-700 bg-white dark:bg-[#071121] text-xs font-extrabold text-slate-950 dark:text-white hover:bg-blue-50 dark:hover:bg-blue-950 whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5 text-blue-700 dark:text-blue-300" />
            <span className="hidden md:inline">{t.signOut}</span>
          </button>
        </div>
      </header>

      {/* Offline Banner */}
      {!isOnline && (
        <div className="bg-amber-600 text-white px-4 py-2 text-xs font-bold flex items-center justify-center gap-2 no-print">
          <WifiOff className="w-4 h-4 shrink-0" />
          <span>{t.offlineBanner}</span>
        </div>
      )}

      <div className="flex-1 flex max-w-7xl w-full mx-auto">
        {/* Desktop Manager Sidebar */}
        {role === 'manager' && (
          <aside className="hidden lg:flex w-60 shrink-0 flex-col border-e border-blue-200 dark:border-blue-900 bg-white dark:bg-[#0e1b33] p-4 space-y-1.5 no-print">
            <div className="px-3 py-2.5 mb-2 text-xs border-b border-blue-100 dark:border-blue-900">
              <p className="text-sm font-extrabold text-slate-950 dark:text-white truncate">
                {currentUserName}
              </p>
              <p className="font-bold text-blue-700 dark:text-blue-300 truncate">{t.roleManager}</p>
            </div>
            {managerNavItems.map((item) => {
              const Icon = item.icon;
              const active = managerSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id === 'interventions') setInterventionFilter('all');
                    setManagerSection(item.id);
                  }}
                  className={`min-h-[46px] px-3.5 rounded-xl flex items-center gap-3 text-sm font-extrabold transition-colors ${
                    active
                      ? 'bg-blue-700 dark:bg-blue-600 text-white'
                      : 'text-slate-900 dark:text-blue-100 hover:bg-blue-50 dark:hover:bg-blue-950'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </aside>
        )}

        {/* Main Viewport */}
        <main className={`flex-1 min-w-0 p-3 sm:p-6 ${role === 'manager' ? 'pb-24 lg:pb-8' : 'pb-8'}`}>
          {role === 'worker' ? (
            <WorkerHome
              lang={lang}
              currentMemberId={currentMemberId}
              currentUserName={currentUserName}
              isOnline={isOnline}
              offlineQueue={offlineQueue}
              syncingQueue={syncingQueue}
              onSyncQueue={flushOfflineQueue}
              tasks={tasksList}
              interventions={interventionsList}
              onNewIntervention={() => {
                setEditingIntervention(null);
                setTaskForIntervention(null);
                setFormModalOpen(true);
              }}
              onLogFromTask={(task) => {
                setEditingIntervention(null);
                setTaskForIntervention(task);
                setFormModalOpen(true);
              }}
              onSelectIntervention={(item) => setSelectedIntervention(item)}
            />
          ) : (
            <>
              {managerSection === 'home' && (
                <ManagerDashboard
                  lang={lang}
                  rooms={roomsList}
                  interventions={interventionsList}
                  tasks={tasksList}
                  rosterList={rosterList}
                  onNavigate={(section, filterStatus) => {
                    if (filterStatus) setInterventionFilter(filterStatus);
                    setManagerSection(section);
                  }}
                  onNewIntervention={() => {
                    setEditingIntervention(null);
                    setTaskForIntervention(null);
                    setFormModalOpen(true);
                  }}
                  onSelectIntervention={(item) => setSelectedIntervention(item)}
                />
              )}

              {managerSection === 'rooms' && (
                <RoomsManager lang={lang} onRoomsCountChange={setRoomsList} />
              )}

              {managerSection === 'interventions' && (
                <InterventionsListView
                  lang={lang}
                  interventions={interventionsList}
                  initialFilter={interventionFilter}
                  onNewIntervention={() => {
                    setEditingIntervention(null);
                    setTaskForIntervention(null);
                    setFormModalOpen(true);
                  }}
                  onSelectIntervention={(item) => setSelectedIntervention(item)}
                />
              )}

              {managerSection === 'tasks' && (
                <TasksManager
                  lang={lang}
                  currentUid={authUser.uid}
                  currentUserName={currentUserName}
                  allowedEmails={allowedEmails}
                  tasks={tasksList}
                  equipmentList={equipmentList}
                  rosterList={rosterList}
                  onSaveTask={saveTask}
                  onUpdateStatus={updateTaskStatus}
                  onDeleteTask={removeTask}
                />
              )}

              {managerSection === 'equipment' && (
                <EquipmentManager
                  lang={lang}
                  equipmentList={equipmentList}
                  allowedEmails={allowedEmails}
                  onSave={saveEquipment}
                  onDelete={removeEquipment}
                />
              )}

              {managerSection === 'team' && (
                <TeamManager
                  lang={lang}
                  currentManagerEmail={managerEmail}
                  accounts={teamAccounts}
                  onSaveMember={(member, existingId) => saveTeamMember(member, managerEmail, existingId)}
                  onDeleteMember={(id) => deleteTeamMember(id, managerEmail)}
                  onTransferManager={handleTransferManager}
                />
              )}

              {managerSection === 'reports' && (
                <ReportsView
                  lang={lang}
                  equipmentList={equipmentList}
                  tasks={tasksList}
                  interventions={interventionsList}
                  rosterList={rosterList}
                  allowedEmails={allowedEmails}
                  managerUid={authUser.uid}
                />
              )}

              {managerSection === 'ai' && (
                <ManagerAIAssistant
                  lang={lang}
                  managerEmail={managerEmail}
                  settings={managerSettings}
                  interventions={interventionsList}
                  tasks={tasksList}
                  equipmentList={equipmentList}
                  onSaveSettings={saveManagerSettings}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar (Manager only — 5 core thumb destinations) */}
      {role === 'manager' && (
        <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 dark:bg-[#0e1b33]/95 backdrop-blur-md border-t border-blue-200 dark:border-blue-900 grid grid-cols-5 items-center no-print">
          {[
            { id: 'home' as ManagerSection, label: t.navHome, icon: Home },
            { id: 'rooms' as ManagerSection, label: t.navRooms, icon: DoorOpen },
            { id: 'equipment' as ManagerSection, label: t.navEquipment, icon: Cpu },
            { id: 'interventions' as ManagerSection, label: t.navInterventions, icon: Wrench },
            { id: 'tasks' as ManagerSection, label: t.navTasks, icon: CheckSquare },
          ].map((item) => {
            const Icon = item.icon;
            const active = managerSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'interventions') setInterventionFilter('all');
                  setManagerSection(item.id);
                }}
                className={`h-full flex flex-col items-center justify-center gap-0.5 px-1 transition-colors ${
                  active
                    ? 'text-blue-700 dark:text-blue-300 font-extrabold bg-blue-50/70 dark:bg-blue-950/60'
                    : 'text-slate-700 dark:text-blue-200 font-bold'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] truncate max-w-full">{item.label}</span>
              </button>
            );
          })}
        </nav>
      )}

      {/* PWA Install Modal */}
      <PWAInstallModal
        lang={lang}
        isOpen={installModalOpen}
        onClose={() => setInstallModalOpen(false)}
      />

      {/* Modals */}
      {formModalOpen && (
        <InterventionFormModal
          lang={lang}
          role={role}
          currentUid={authUser.uid}
          currentUserName={currentUserName}
          currentMemberId={currentMemberId}
          allowedEmails={allowedEmails}
          aiEnabled={aiEnabled}
          isOnline={isOnline}
          equipmentList={equipmentList}
          rosterList={rosterList}
          initialIntervention={editingIntervention}
          fromTask={taskForIntervention}
          onClose={() => {
            setFormModalOpen(false);
            setEditingIntervention(null);
            setTaskForIntervention(null);
          }}
          onSaveOnline={handleSaveInterventionOnline}
          onSaveOffline={handleSaveInterventionOffline}
        />
      )}

      {liveSelectedIntervention && (
        <InterventionDetailModal
          lang={lang}
          role={role}
          currentUid={authUser.uid}
          currentUserName={currentUserName}
          intervention={liveSelectedIntervention}
          onClose={() => setSelectedIntervention(null)}
          onEdit={() => {
            setEditingIntervention(liveSelectedIntervention);
            setSelectedIntervention(null);
            setFormModalOpen(true);
          }}
          onManagerAction={handleManagerReviewAction}
          onDelete={role === 'manager' ? removeIntervention : undefined}
        />
      )}
    </div>
  );
}
