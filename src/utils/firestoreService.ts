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
  PreventivePlan,
  RoomRecord,
  SparePart,
  SparePartInventoryItem,
  TaskItem,
  TeamAccount,
  TeamRosterMember,
} from '../types/models';

const MAX_ALLOWED_EMAILS = 30;

export function generateDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

function normalizeRoomPayload(room: RoomRecord, allowedEmails: string[]) {
  return {
    name: (room.name || 'Chambre').trim().slice(0, 120),
    number: (room.number || '01').trim().slice(0, 40),
    floor: (room.floor || '').trim().slice(0, 120),
    status: room.status || 'operational',
    equipment: Array.isArray(room.equipment) ? room.equipment.slice(0, 50) : [],
    circuits: Array.isArray(room.circuits) ? room.circuits.slice(0, 10) : [],
    schemaImage: (room.schemaImage || '').slice(0, 218000),
    notes: (room.notes || '').slice(0, 5000),
    updatedAtIso: (room.updatedAtIso || new Date().toISOString()).slice(0, 40),
    allowedEmails: allowedEmails.slice(0, MAX_ALLOWED_EMAILS),
  };
}

export async function claimManagerWorkspace(uid: string, _displayName: string, email: string): Promise<void> {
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
      const mergedEmails = Array.from(new Set([normalizedEmail, ...prevEmails])).slice(0, MAX_ALLOWED_EMAILS);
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
        allowedEmails: Array.from(new Set([normalizedEmail, ...prevEmails])).slice(0, MAX_ALLOWED_EMAILS),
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
          : [normalizedEmail, ...currentAllowed].slice(0, MAX_ALLOWED_EMAILS),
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
    const allowedEmails = Array.from(emailsSet).slice(0, MAX_ALLOWED_EMAILS);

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

    const collectionsToSync = [
      'team_roster',
      'equipment',
      'tasks',
      'interventions',
      'rooms',
      'preventive_plans',
      'spare_parts',
    ];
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
    const allowedEmails = Array.from(emailsSet).slice(0, MAX_ALLOWED_EMAILS);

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

    const collectionsToSync = [
      'team_roster',
      'equipment',
      'tasks',
      'interventions',
      'rooms',
      'preventive_plans',
      'spare_parts',
    ];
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
    ).slice(0, MAX_ALLOWED_EMAILS);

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

export async function seedDefaultEquipmentBatch(
  existingEquipment: Equipment[],
  allowedEmails: string[]
): Promise<{ addedCount: number }> {
  const existingCodes = new Set(existingEquipment.map((e) => e.code.trim().toUpperCase()));
  const batch = writeBatch(db);
  let addedCount = 0;

  for (let ch = 1; ch <= 5; ch++) {
    for (let gr = 1; gr <= 2; gr++) {
      const code = `CH${ch}-GV${gr}`;
      if (existingCodes.has(code)) continue;
      const docId = `eq_ch${ch}_gv${gr}`;
      batch.set(doc(db, 'equipment', docId), {
        name: `Groupe à Vis RIN 1x1250S EL — Ch${ch}.${gr}`,
        code,
        location: `Chambre ${ch} — Groupe à Vis ${gr}`,
        type: 'compresseur',
        notes: `Circuit ${(ch - 1) * 2 + gr} · Compresseur à vis + FCO 1250 N AL + Économiseur`,
        allowedEmails: allowedEmails.slice(0, MAX_ALLOWED_EMAILS),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      addedCount++;
    }
  }

  if (addedCount > 0) {
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'equipment/seed');
    }
  }
  return { addedCount };
}

export async function removeEquipment(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'equipment', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `equipment/${id}`);
  }
}

export async function saveRoomRecord(
  room: RoomRecord,
  allowedEmails: string[]
): Promise<void> {
  const id = room.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const ref = doc(db, 'rooms', id);
  const payload = normalizeRoomPayload(room, allowedEmails);
  try {
    if (room.createdAt) {
      await updateDoc(ref, {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    } else {
      const snap = await getDoc(ref);
      if (snap.exists()) {
        await updateDoc(ref, {
          ...payload,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `rooms/${id}`);
  }
}

export async function syncRoomsBatch(
  rooms: RoomRecord[],
  allowedEmails: string[]
): Promise<void> {
  if (!rooms.length) return;
  try {
    const batch = writeBatch(db);
    for (const room of rooms.slice(0, 30)) {
      const id = room.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
      const ref = doc(db, 'rooms', id);
      const payload = normalizeRoomPayload(room, allowedEmails);
      if (room.createdAt) {
        batch.update(ref, {
          ...payload,
          updatedAt: serverTimestamp(),
        });
      } else {
        const snap = await getDoc(ref);
        if (snap.exists()) {
          batch.update(ref, {
            ...payload,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(ref, {
            ...payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'rooms/batch');
  }
}

export async function removeRoomRecord(roomId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'rooms', roomId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `rooms/${roomId}`);
  }
}

export async function saveTask(
  data: Omit<TaskItem, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const id = existingId || generateDocId('task');
  const { circuitRef, ...rest } = data;
  const cleanPayload = {
    ...rest,
    ...(circuitRef ? { circuitRef } : {}),
  };
  try {
    if (existingId) {
      await updateDoc(doc(db, 'tasks', id), {
        ...cleanPayload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'tasks', id), {
        ...cleanPayload,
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
  const { circuitRef, ...rest } = data;
  const cleanPayload = {
    ...rest,
    ...(circuitRef ? { circuitRef } : {}),
  };
  try {
    await setDoc(doc(db, 'interventions', id), {
      ...cleanPayload,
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
  const cleanedEntries = Object.entries(data).filter(([, value]) => value !== undefined);
  const cleanData = Object.fromEntries(cleanedEntries);
  try {
    await updateDoc(doc(db, 'interventions', id), {
      ...cleanData,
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

// Preventive maintenance & compressor running hours
export async function savePreventivePlan(
  data: Omit<PreventivePlan, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const id = existingId || generateDocId('pm');
  try {
    if (existingId) {
      await updateDoc(doc(db, 'preventive_plans', id), {
        ...data,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'preventive_plans', id), {
        ...data,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `preventive_plans/${id}`);
  }
}

export async function updatePreventivePlanProgress(
  id: string,
  updates: Pick<PreventivePlan, 'currentHours' | 'lastDoneDate' | 'nextDueDate' | 'nextDueHours'>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'preventive_plans', id), {
      currentHours: updates.currentHours,
      lastDoneDate: updates.lastDoneDate,
      nextDueDate: updates.nextDueDate,
      nextDueHours: updates.nextDueHours,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `preventive_plans/${id}`);
  }
}

export async function removePreventivePlan(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'preventive_plans', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `preventive_plans/${id}`);
  }
}

export async function seedDefaultPreventivePlans(
  existingPlans: PreventivePlan[],
  allowedEmails: string[]
): Promise<{ addedCount: number }> {
  const existingCodes = new Set(existingPlans.map((p) => p.equipmentCode.trim().toUpperCase()));
  const batch = writeBatch(db);
  let addedCount = 0;
  const today = new Date().toISOString().slice(0, 10);
  const nextMonth = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  for (let ch = 1; ch <= 5; ch++) {
    for (let gr = 1; gr <= 2; gr++) {
      const code = `CH${ch}-GV${gr}`;
      if (existingCodes.has(code)) continue;
      const docId = `pm_ch${ch}_gv${gr}`;
      batch.set(doc(db, 'preventive_plans', docId), {
        title: `فحص زيت ومجفف وضاغط ${code}`,
        equipmentCode: code,
        location: `Chambre ${ch} — Groupe à Vis ${gr}`,
        frequency: 'monthly',
        intervalDays: 30,
        intervalHours: 500,
        currentHours: 0,
        nextDueHours: 500,
        lastDoneDate: today,
        nextDueDate: nextMonth,
        checklist: 'مراقبة مستوى الزيت، حرارة مبرد الزيت FCO، ضغط السحب والطرد، نظافة المكثف، شد التوصيلات الكهربائية',
        active: true,
        allowedEmails: allowedEmails.slice(0, MAX_ALLOWED_EMAILS),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      addedCount++;
    }
  }

  if (addedCount > 0) {
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'preventive_plans/seed');
    }
  }
  return { addedCount };
}

// Spare parts & refrigerant stock inventory
export async function saveSparePartItem(
  data: Omit<SparePartInventoryItem, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const id = existingId || generateDocId('part');
  try {
    if (existingId) {
      await updateDoc(doc(db, 'spare_parts', id), {
        ...data,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'spare_parts', id), {
        ...data,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `spare_parts/${id}`);
  }
}

export async function adjustSparePartQuantity(id: string, nextQuantity: number): Promise<void> {
  const safeQty = Math.max(0, Math.round(nextQuantity * 100) / 100);
  try {
    await updateDoc(doc(db, 'spare_parts', id), {
      quantity: safeQty,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `spare_parts/${id}`);
  }
}

export async function decrementInventoryFromParts(
  usedParts: SparePart[],
  inventory: SparePartInventoryItem[]
): Promise<void> {
  if (!usedParts.length || !inventory.length) return;
  const batch = writeBatch(db);
  let updates = 0;

  for (const used of usedParts) {
    const usedName = used.name.trim().toLowerCase();
    if (!usedName) continue;
    const usedQty = parseFloat(used.quantity.replace(',', '.'));
    if (Number.isNaN(usedQty) || usedQty <= 0) continue;

    const match = inventory.find(
      (item) =>
        item.name.trim().toLowerCase() === usedName ||
        (item.code && item.code.trim().toLowerCase() === usedName) ||
        item.name.trim().toLowerCase().includes(usedName)
    );
    if (match) {
      const nextQty = Math.max(0, Math.round((match.quantity - usedQty) * 100) / 100);
      batch.update(doc(db, 'spare_parts', match.id), {
        quantity: nextQty,
        updatedAt: serverTimestamp(),
      });
      updates++;
    }
  }

  if (updates > 0) {
    try {
      await batch.commit();
    } catch (err) {
      console.warn('Could not auto-decrement spare parts inventory:', err);
    }
  }
}

export async function removeSparePartItem(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'spare_parts', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `spare_parts/${id}`);
  }
}

export async function seedDefaultSpareParts(
  existingParts: SparePartInventoryItem[],
  allowedEmails: string[]
): Promise<{ addedCount: number }> {
  const existingCodes = new Set(existingParts.map((p) => p.code.trim().toUpperCase()));
  const starters = [
    { id: 'part_oil_poe68', name: 'زيت ضاغط لولبي POE 68 / 170', code: 'OIL-POE', category: 'زيوت', quantity: 40, minThreshold: 15, unit: 'L', location: 'المخزن الرئيسي', notes: 'خاص بـ Groupe à Vis RIN 1x1250S EL' },
    { id: 'part_r404a', name: 'غاز التبريد R404A / R449A', code: 'GAZ-404', category: 'غاز التبريد', quantity: 50, minThreshold: 20, unit: 'kg', location: 'المخزن الرئيسي', notes: 'أسطوانات شحن' },
    { id: 'part_drier_48', name: 'فلتر مجفف 48-DC (Filtre déshydrateur)', code: 'FLT-48DC', category: 'فلاتر', quantity: 6, minThreshold: 2, unit: 'pcs', location: 'رف A1', notes: 'خط السائل' },
    { id: 'part_suction_flt', name: 'خرطوشة فلتر السحب (Filtre aspiration)', code: 'FLT-ASP', category: 'فلاتر', quantity: 4, minThreshold: 2, unit: 'pcs', location: 'رف A2', notes: 'خط السحب' },
    { id: 'part_hbps', name: 'مفتاح أمان الضغط HBPS / HPS', code: 'SEC-HBPS', category: 'أمان وكهرباء', quantity: 3, minThreshold: 1, unit: 'pcs', location: 'رف B1', notes: 'أمان الضغط العالي للضاغط' },
    { id: 'part_eev_coil', name: 'ملف صمام التمدد الإلكتروني EEV Coil', code: 'EEV-COIL', category: 'صمامات', quantity: 4, minThreshold: 2, unit: 'pcs', location: 'رف B2', notes: '24V AC/DC' },
  ];

  const batch = writeBatch(db);
  let addedCount = 0;
  for (const s of starters) {
    if (existingCodes.has(s.code)) continue;
    batch.set(doc(db, 'spare_parts', s.id), {
      name: s.name,
      code: s.code,
      category: s.category,
      quantity: s.quantity,
      minThreshold: s.minThreshold,
      unit: s.unit,
      location: s.location,
      notes: s.notes,
      allowedEmails: allowedEmails.slice(0, MAX_ALLOWED_EMAILS),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    addedCount++;
  }

  if (addedCount > 0) {
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'spare_parts/seed');
    }
  }
  return { addedCount };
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
      allowedEmails: allowedEmails.slice(0, MAX_ALLOWED_EMAILS),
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
  rooms?: Array<Omit<RoomRecord, 'createdAt' | 'updatedAt'>>;
  preventivePlans?: Array<Omit<PreventivePlan, 'createdAt' | 'updatedAt'>>;
  spareParts?: Array<Omit<SparePartInventoryItem, 'createdAt' | 'updatedAt'>>;
}

export function buildBackupPayload(
  equipment: Equipment[],
  tasks: TaskItem[],
  interventions: Intervention[],
  roster: TeamRosterMember[],
  rooms: RoomRecord[] = [],
  preventivePlans: PreventivePlan[] = [],
  spareParts: SparePartInventoryItem[] = []
): WorkspaceBackupPayload {
  return {
    version: 2,
    exportedAtIso: new Date().toISOString(),
    equipment: equipment.map(({ createdAt: _c, updatedAt: _u, ...rest }) => rest),
    tasks: tasks.map(({ createdAt: _c, updatedAt: _u, ...rest }) => rest),
    interventions: interventions.map(({ createdAt: _c, updatedAt: _u, ...rest }) => rest),
    roster: roster.map(({ createdAt: _c, updatedAt: _u, ...rest }) => rest),
    rooms: rooms.map(({ createdAt: _c, updatedAt: _u, ...rest }) => rest),
    preventivePlans: preventivePlans.map(({ createdAt: _c, updatedAt: _u, ...rest }) => rest),
    spareParts: spareParts.map(({ createdAt: _c, updatedAt: _u, ...rest }) => rest),
  };
}

export async function restoreBackupPayload(
  backup: WorkspaceBackupPayload,
  allowedEmails: string[],
  managerUid: string
): Promise<{ restoredCount: number }> {
  if (
    !backup ||
    (backup.version !== 1 && backup.version !== 2) ||
    !Array.isArray(backup.equipment) ||
    !Array.isArray(backup.interventions)
  ) {
    throw new Error('Invalid backup format');
  }

  const safeEmails = allowedEmails.slice(0, MAX_ALLOWED_EMAILS);

  try {
    let count = 0;
    const ops: Array<() => Promise<void>> = [];

    for (const eq of backup.equipment.slice(0, 80)) {
      if (!eq.id || !eq.name) continue;
      ops.push(async () => {
        const ref = doc(db, 'equipment', eq.id);
        const snap = await getDoc(ref);
        const payload = {
          name: eq.name.slice(0, 120),
          code: (eq.code || 'EQ').slice(0, 60),
          location: (eq.location || '-').slice(0, 120),
          type: eq.type || 'autre',
          notes: (eq.notes || '').slice(0, 500),
          allowedEmails: safeEmails,
        };
        if (snap.exists()) {
          await updateDoc(ref, { ...payload, updatedAt: serverTimestamp() });
        } else {
          await setDoc(ref, { ...payload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
        }
      });
      count++;
    }

    for (const task of (backup.tasks || []).slice(0, 100)) {
      if (!task.id || !task.title) continue;
      ops.push(async () => {
        const ref = doc(db, 'tasks', task.id);
        const snap = await getDoc(ref);
        const { id: _id, circuitRef, ...rest } = task;
        const payload = {
          ...rest,
          ...(circuitRef ? { circuitRef } : {}),
          createdByUid: managerUid,
          allowedEmails: safeEmails,
        };
        if (snap.exists()) {
          await updateDoc(ref, { ...payload, updatedAt: serverTimestamp() });
        } else {
          await setDoc(ref, { ...payload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
        }
      });
      count++;
    }

    for (const item of backup.interventions.slice(0, 150)) {
      if (!item.id || !item.problem) continue;
      ops.push(async () => {
        const ref = doc(db, 'interventions', item.id);
        const snap = await getDoc(ref);
        const { id: _id, circuitRef, ...rest } = item;
        const payload = {
          ...rest,
          ...(circuitRef ? { circuitRef } : {}),
          createdByUid: managerUid,
          allowedEmails: safeEmails,
        };
        if (snap.exists()) {
          await updateDoc(ref, { ...payload, updatedAt: serverTimestamp() });
        } else {
          await setDoc(ref, { ...payload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
        }
      });
      count++;
    }

    for (const room of (backup.rooms || []).slice(0, 20)) {
      if (!room.id || !room.name) continue;
      ops.push(async () => {
        await saveRoomRecord(room as RoomRecord, safeEmails);
      });
      count++;
    }

    for (const plan of (backup.preventivePlans || []).slice(0, 50)) {
      if (!plan.id || !plan.title) continue;
      ops.push(async () => {
        const ref = doc(db, 'preventive_plans', plan.id);
        const snap = await getDoc(ref);
        const { id: _id, ...rest } = plan;
        const payload = { ...rest, allowedEmails: safeEmails };
        if (snap.exists()) {
          await updateDoc(ref, { ...payload, updatedAt: serverTimestamp() });
        } else {
          await setDoc(ref, { ...payload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
        }
      });
      count++;
    }

    for (const part of (backup.spareParts || []).slice(0, 80)) {
      if (!part.id || !part.name) continue;
      ops.push(async () => {
        const ref = doc(db, 'spare_parts', part.id);
        const snap = await getDoc(ref);
        const { id: _id, ...rest } = part;
        const payload = { ...rest, allowedEmails: safeEmails };
        if (snap.exists()) {
          await updateDoc(ref, { ...payload, updatedAt: serverTimestamp() });
        } else {
          await setDoc(ref, { ...payload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
        }
      });
      count++;
    }

    await Promise.all(ops.map((fn) => fn()));
    return { restoredCount: count };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'backup_restore');
  }
}
