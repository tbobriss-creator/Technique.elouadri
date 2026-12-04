import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  Equipment,
  Intervention,
  ManagerSettings,
  TaskItem,
  TeamAccount,
  TeamRosterMember,
} from '../types/models';

export function generateDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

export async function claimManagerWorkspace(uid: string, displayName: string, email: string): Promise<void> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail) return;

  try {
    const accessRef = doc(db, 'team_config', 'access');
    const accessSnap = await getDoc(accessRef);
    const existingData = accessSnap.exists()
      ? (accessSnap.data() as { allowedEmails?: string[]; aiEnabled?: boolean; managerEmail?: string })
      : null;

    if (!existingData || !existingData.managerEmail) {
      const prevEmails = existingData?.allowedEmails || [];
      const mergedEmails = Array.from(new Set([normalizedEmail, ...prevEmails])).slice(0, 15);
      await setDoc(accessRef, {
        managerEmail: normalizedEmail,
        allowedEmails: mergedEmails,
        aiEnabled: Boolean(existingData?.aiEnabled),
        updatedBy: normalizedEmail,
        updatedAt: serverTimestamp(),
      });
    } else if (
      existingData.managerEmail.trim().toLowerCase() === normalizedEmail &&
      (!Array.isArray(existingData.allowedEmails) || !existingData.allowedEmails.includes(normalizedEmail))
    ) {
      const prevEmails = Array.isArray(existingData.allowedEmails) ? existingData.allowedEmails : [];
      await setDoc(accessRef, {
        managerEmail: normalizedEmail,
        allowedEmails: Array.from(new Set([normalizedEmail, ...prevEmails])).slice(0, 15),
        aiEnabled: Boolean(existingData.aiEnabled),
        updatedBy: normalizedEmail,
        updatedAt: serverTimestamp(),
      });
    }

    const MANAGER_LABEL = 'مسؤول الفريق';
    const managerAccountRef = doc(db, 'team_accounts', 'manager_primary');
    const managerAccountSnap = await getDoc(managerAccountRef);
    if (!managerAccountSnap.exists()) {
      await setDoc(managerAccountRef, {
        name: MANAGER_LABEL,
        email: normalizedEmail,
        managerEmail: normalizedEmail,
        phone: '',
        specialty: 'إدارة التبريد الصناعي',
        role: 'manager',
        active: true,
        uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existingAcc = managerAccountSnap.data() as TeamAccount;
      if (
        existingAcc.email !== normalizedEmail ||
        existingAcc.managerEmail !== normalizedEmail ||
        existingAcc.name !== MANAGER_LABEL
      ) {
        await updateDoc(managerAccountRef, {
          name: MANAGER_LABEL,
          email: normalizedEmail,
          managerEmail: normalizedEmail,
          uid,
          updatedAt: serverTimestamp(),
        });
      }
    }

    const managerRosterRef = doc(db, 'team_roster', 'manager_primary');
    const managerRosterSnap = await getDoc(managerRosterRef);
    const currentAccessSnap = await getDoc(accessRef);
    const currentAllowed = currentAccessSnap.exists()
      ? (currentAccessSnap.data().allowedEmails as string[])
      : [normalizedEmail];

    if (!managerRosterSnap.exists()) {
      await setDoc(managerRosterRef, {
        name: MANAGER_LABEL,
        role: 'manager',
        specialty: 'إدارة التبريد الصناعي',
        active: true,
        allowedEmails: currentAllowed.includes(normalizedEmail)
          ? currentAllowed
          : [normalizedEmail, ...currentAllowed],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existingRoster = managerRosterSnap.data() as TeamRosterMember;
      if (existingRoster.name !== MANAGER_LABEL) {
        await updateDoc(managerRosterRef, {
          name: MANAGER_LABEL,
          updatedAt: serverTimestamp(),
        });
      }
    }

    const settingsRef = doc(db, 'manager_settings', 'default');
    const settingsSnap = await getDoc(settingsRef);
    if (!settingsSnap.exists()) {
      await setDoc(settingsRef, {
        managerEmail: normalizedEmail,
        aiEnabled: false,
        aiTermsAcknowledged: false,
        carelPlannedHost: '',
        carelIntegrationStage: 'not_connected_phase_2',
        updatedAt: serverTimestamp(),
      });
    } else {
      const sData = settingsSnap.data() as Partial<ManagerSettings>;
      if (sData.managerEmail !== normalizedEmail) {
        await updateDoc(settingsRef, {
          managerEmail: normalizedEmail,
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'team_config/access');
  }
}

export async function bindWorkerUid(accountId: string, uid: string): Promise<void> {
  const path = `team_accounts/${accountId}`;
  try {
    await updateDoc(doc(db, 'team_accounts', accountId), {
      uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncTeamAllowlist(managerEmail: string): Promise<string[]> {
  const normalizedManager = managerEmail.trim().toLowerCase();
  try {
    const accountsSnap = await getDocs(
      query(collection(db, 'team_accounts'), where('managerEmail', '==', normalizedManager))
    );
    const emailsSet = new Set<string>([normalizedManager]);
    accountsSnap.forEach((snap) => {
      const data = snap.data() as TeamAccount;
      if (data.active && data.email) {
        emailsSet.add(data.email.trim().toLowerCase());
      }
    });
    const allowedEmails = Array.from(emailsSet).slice(0, 15);

    const accessSnap = await getDoc(doc(db, 'team_config', 'access'));
    const aiEnabled = accessSnap.exists() ? Boolean(accessSnap.data().aiEnabled) : false;

    const batch = writeBatch(db);
    batch.set(doc(db, 'team_config', 'access'), {
      managerEmail: normalizedManager,
      allowedEmails,
      aiEnabled,
      updatedBy: normalizedManager,
      updatedAt: serverTimestamp(),
    });

    const collectionsToSync = ['team_roster', 'equipment', 'tasks', 'interventions'];
    for (const colName of collectionsToSync) {
      const snap = await getDocs(
        query(collection(db, colName), where('allowedEmails', 'array-contains', normalizedManager))
      );
      snap.forEach((docSnap) => {
        batch.update(doc(db, colName, docSnap.id), {
          allowedEmails,
          updatedAt: serverTimestamp(),
        });
      });
    }

    await batch.commit();
    return allowedEmails;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'team_config/access');
  }
}

export async function transferManagerAccount(
  currentManagerEmail: string,
  newManagerEmail: string,
  newManagerName?: string
): Promise<void> {
  const oldMgr = currentManagerEmail.trim().toLowerCase();
  const newMgr = newManagerEmail.trim().toLowerCase();
  if (!newMgr || oldMgr === newMgr) return;

  try {
    const accountsSnap = await getDocs(
      query(collection(db, 'team_accounts'), where('managerEmail', '==', oldMgr))
    );
    const emailsSet = new Set<string>([newMgr]);
    accountsSnap.forEach((snap) => {
      const data = snap.data() as TeamAccount;
      if (data.id !== 'manager_primary' && snap.id !== 'manager_primary' && data.active && data.email) {
        emailsSet.add(data.email.trim().toLowerCase());
      }
    });
    const allowedEmails = Array.from(emailsSet).slice(0, 15);

    const accessSnap = await getDoc(doc(db, 'team_config', 'access'));
    const aiEnabled = accessSnap.exists() ? Boolean(accessSnap.data().aiEnabled) : false;

    const batch = writeBatch(db);

    accountsSnap.forEach((snap) => {
      if (snap.id === 'manager_primary') {
        batch.update(doc(db, 'team_accounts', snap.id), {
          email: newMgr,
          managerEmail: newMgr,
          name: newManagerName?.trim() || 'مسؤول الفريق',
          uid: '',
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.update(doc(db, 'team_accounts', snap.id), {
          managerEmail: newMgr,
          updatedAt: serverTimestamp(),
        });
      }
    });

    const settingsRef = doc(db, 'manager_settings', 'default');
    const settingsSnap = await getDoc(settingsRef);
    if (settingsSnap.exists()) {
      batch.update(settingsRef, {
        managerEmail: newMgr,
        updatedAt: serverTimestamp(),
      });
    }

    const collectionsToSync = ['team_roster', 'equipment', 'tasks', 'interventions'];
    for (const colName of collectionsToSync) {
      const snap = await getDocs(
        query(collection(db, colName), where('allowedEmails', 'array-contains', oldMgr))
      );
      snap.forEach((docSnap) => {
        batch.update(doc(db, colName, docSnap.id), {
          allowedEmails,
          updatedAt: serverTimestamp(),
        });
      });
    }

    // Update team_config/access last in the batch so all preceding writes still pass old manager check
    batch.set(doc(db, 'team_config', 'access'), {
      managerEmail: newMgr,
      allowedEmails,
      aiEnabled,
      updatedBy: oldMgr,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'team_config/access');
  }
}

export async function saveTeamMember(
  member: Omit<TeamAccount, 'id' | 'createdAt' | 'updatedAt' | 'managerEmail'>,
  managerEmail: string,
  existingId?: string
): Promise<string> {
  const id = existingId || generateDocId('member');
  const normalizedEmail = member.email.trim().toLowerCase();
  const normalizedManager = managerEmail.trim().toLowerCase();
  try {
    const accessSnap = await getDoc(doc(db, 'team_config', 'access'));
    const currentAllowed = accessSnap.exists()
      ? (accessSnap.data().allowedEmails as string[])
      : [normalizedManager];
    const nextAllowed = Array.from(
      new Set(
        member.active
          ? [...currentAllowed, normalizedEmail]
          : currentAllowed.filter((e) => e !== normalizedEmail || e === normalizedManager)
      )
    ).slice(0, 15);

    if (existingId) {
      await updateDoc(doc(db, 'team_accounts', id), {
        name: member.name.trim(),
        email: normalizedEmail,
        managerEmail: normalizedManager,
        phone: member.phone.trim(),
        specialty: member.specialty.trim(),
        role: member.role,
        active: member.active,
        uid: member.uid,
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'team_roster', id), {
        name: member.name.trim(),
        role: member.role,
        specialty: member.specialty.trim(),
        active: member.active,
        allowedEmails: nextAllowed,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'team_accounts', id), {
        name: member.name.trim(),
        email: normalizedEmail,
        managerEmail: normalizedManager,
        phone: member.phone.trim(),
        specialty: member.specialty.trim(),
        role: member.role,
        active: member.active,
        uid: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(db, 'team_roster', id), {
        name: member.name.trim(),
        role: member.role,
        specialty: member.specialty.trim(),
        active: member.active,
        allowedEmails: nextAllowed,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await syncTeamAllowlist(normalizedManager);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `team_accounts/${id}`);
  }
}

export async function deleteTeamMember(id: string, managerEmail: string): Promise<void> {
  if (id === 'manager_primary') return;
  try {
    await deleteDoc(doc(db, 'team_accounts', id));
    await deleteDoc(doc(db, 'team_roster', id));
    await syncTeamAllowlist(managerEmail);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `team_accounts/${id}`);
  }
}

export async function saveEquipment(
  data: Omit<Equipment, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const id = existingId || generateDocId('eq');
  try {
    if (existingId) {
      await updateDoc(doc(db, 'equipment', id), {
        ...data,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'equipment', id), {
        ...data,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `equipment/${id}`);
  }
}

export async function removeEquipment(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'equipment', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `equipment/${id}`);
  }
}

export async function saveTask(
  data: Omit<TaskItem, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const id = existingId || generateDocId('task');
  try {
    if (existingId) {
      await updateDoc(doc(db, 'tasks', id), {
        ...data,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'tasks', id), {
        ...data,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `tasks/${id}`);
  }
}

export async function updateTaskStatus(taskId: string, status: TaskItem['status']): Promise<void> {
  try {
    await updateDoc(doc(db, 'tasks', taskId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `tasks/${taskId}`);
  }
}

export async function removeTask(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'tasks', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `tasks/${id}`);
  }
}

export async function createIntervention(
  data: Omit<Intervention, 'id' | 'createdAt' | 'updatedAt'>,
  customId?: string
): Promise<string> {
  const id = customId || generateDocId('int');
  try {
    await setDoc(doc(db, 'interventions', id), {
      ...data,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `interventions/${id}`);
  }
}

export async function updateIntervention(
  id: string,
  data: Partial<Omit<Intervention, 'id' | 'createdAt' | 'createdByUid' | 'updatedAt'>>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'interventions', id), {
      ...data,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `interventions/${id}`);
  }
}

export async function removeIntervention(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'interventions', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `interventions/${id}`);
  }
}

export async function saveManagerSettings(settings: Omit<ManagerSettings, 'updatedAt'>): Promise<void> {
  const normalizedManager = settings.managerEmail.trim().toLowerCase();
  try {
    await setDoc(doc(db, 'manager_settings', 'default'), {
      ...settings,
      managerEmail: normalizedManager,
      updatedAt: serverTimestamp(),
    });
    const accessSnap = await getDoc(doc(db, 'team_config', 'access'));
    const allowedEmails = accessSnap.exists()
      ? (accessSnap.data().allowedEmails as string[])
      : [normalizedManager];
    await setDoc(doc(db, 'team_config', 'access'), {
      managerEmail: normalizedManager,
      allowedEmails,
      aiEnabled: settings.aiEnabled,
      updatedBy: normalizedManager,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'manager_settings/default');
  }
}

export interface WorkspaceBackupPayload {
  version: number;
  exportedAtIso: string;
  equipment: Array<Omit<Equipment, 'createdAt' | 'updatedAt'>>;
  tasks: Array<Omit<TaskItem, 'createdAt' | 'updatedAt'>>;
  interventions: Array<Omit<Intervention, 'createdAt' | 'updatedAt'>>;
  roster: Array<Omit<TeamRosterMember, 'createdAt' | 'updatedAt'>>;
}

export function buildBackupPayload(
  equipment: Equipment[],
  tasks: TaskItem[],
  interventions: Intervention[],
  roster: TeamRosterMember[]
): WorkspaceBackupPayload {
  return {
    version: 1,
    exportedAtIso: new Date().toISOString(),
    equipment: equipment.map(({ createdAt: _c, updatedAt: _u, ...rest }) => rest),
    tasks: tasks.map(({ createdAt: _c, updatedAt: _u, ...rest }) => rest),
    interventions: interventions.map(({ createdAt: _c, updatedAt: _u, ...rest }) => rest),
    roster: roster.map(({ createdAt: _c, updatedAt: _u, ...rest }) => rest),
  };
}

export async function restoreBackupPayload(
  backup: WorkspaceBackupPayload,
  allowedEmails: string[],
  managerUid: string
): Promise<{ restoredCount: number }> {
  if (!backup || backup.version !== 1 || !Array.isArray(backup.equipment) || !Array.isArray(backup.interventions)) {
    throw new Error('Invalid backup format');
  }

  try {
    let count = 0;
    const ops: Array<() => void> = [];
    const batch = writeBatch(db);

    for (const eq of backup.equipment.slice(0, 100)) {
      if (!eq.id || !eq.name) continue;
      ops.push(() => {
        batch.set(doc(db, 'equipment', eq.id), {
          name: eq.name.slice(0, 120),
          code: (eq.code || 'EQ').slice(0, 60),
          location: (eq.location || '-').slice(0, 120),
          type: eq.type || 'autre',
          notes: (eq.notes || '').slice(0, 500),
          allowedEmails,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      count++;
    }

    for (const task of (backup.tasks || []).slice(0, 150)) {
      if (!task.id || !task.title) continue;
      ops.push(() => {
        batch.set(doc(db, 'tasks', task.id), {
          ...task,
          createdByUid: managerUid,
          allowedEmails,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      count++;
    }

    for (const item of backup.interventions.slice(0, 200)) {
      if (!item.id || !item.problem) continue;
      ops.push(() => {
        batch.set(doc(db, 'interventions', item.id), {
          ...item,
          createdByUid: managerUid,
          allowedEmails,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      count++;
    }

    ops.forEach((fn) => fn());
    await batch.commit();
    return { restoredCount: count };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'backup_restore');
  }
}
