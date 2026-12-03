import { Timestamp } from 'firebase/firestore';

export type Language = 'ar' | 'fr';

export type UserRole = 'manager' | 'worker';

export type EquipmentType =
  | 'compresseur'
  | 'evaporateur'
  | 'condenseur'
  | 'chambre_froide'
  | 'centrale'
  | 'armoire_electrique'
  | 'detendeur'
  | 'autre';

export type InterventionStatus =
  | 'new'
  | 'in_progress'
  | 'needs_review'
  | 'completed'
  | 'open';

export type PriorityLevel =
  | 'critical_compressor'
  | 'high_safety'
  | 'high_service'
  | 'normal';

export type ServiceImpact = 'stopped' | 'degraded' | 'normal';

export type ReturnedToService = 'yes' | 'no' | 'partial' | 'unknown';

export interface Measurement {
  label: string;
  value: string;
  unit: string;
}

export interface SparePart {
  name: string;
  quantity: string;
  unit: string;
}

export interface AuditLogEntry {
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  timestampIso: string;
  note: string;
}

export interface TeamAccessConfig {
  managerEmail: string;
  allowedEmails: string[];
  aiEnabled: boolean;
  updatedBy: string;
  updatedAt?: Timestamp;
}

export interface TeamAccount {
  id: string;
  name: string;
  email: string;
  managerEmail: string;
  phone: string;
  specialty: string;
  role: UserRole;
  active: boolean;
  uid: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface TeamRosterMember {
  id: string;
  name: string;
  role: UserRole;
  specialty: string;
  active: boolean;
  allowedEmails: string[];
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Equipment {
  id: string;
  name: string;
  code: string;
  location: string;
  type: EquipmentType;
  notes: string;
  allowedEmails: string[];
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface TaskItem {
  id: string;
  title: string;
  description: string;
  equipmentId: string;
  equipmentName: string;
  equipmentType: string;
  location: string;
  assignedMemberId: string;
  assignedMemberName: string;
  priority: PriorityLevel;
  status: InterventionStatus;
  dueDate: string;
  createdByUid: string;
  createdByName: string;
  allowedEmails: string[];
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Intervention {
  id: string;
  equipmentId: string;
  equipmentName: string;
  equipmentCode: string;
  equipmentType: string;
  location: string;
  workerIds: string[];
  workerNames: string[];
  taskId: string;
  problem: string;
  priority: PriorityLevel;
  safetyRisk: boolean;
  serviceImpact: ServiceImpact;
  measurements: Measurement[];
  checksAndWork: string;
  spareParts: SparePart[];
  photos: string[];
  audioRecording: string;
  aiMediaSummaryText: string;
  result: string;
  returnedToService: ReturnedToService;
  remainingOpen: string;
  status: InterventionStatus;
  occurredAt: string;
  managerComment: string;
  returnedToWorker: boolean;
  closedByName: string;
  auditLog: AuditLogEntry[];
  createdByUid: string;
  createdByName: string;
  allowedEmails: string[];
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface OfflineQueuedIntervention {
  localId: string;
  mode: 'create' | 'update';
  targetId?: string;
  payload: Omit<Intervention, 'id' | 'createdAt' | 'updatedAt'>;
  queuedAtIso: string;
  syncState: 'pending_sync' | 'sync_error';
  lastError?: string;
}

export interface ManagerSettings {
  managerEmail: string;
  aiEnabled: boolean;
  aiTermsAcknowledged: boolean;
  carelPlannedHost: string;
  carelIntegrationStage: 'not_connected_phase_2';
  updatedAt?: Timestamp;
}

export interface AppAlert {
  id: string;
  kind: 'new_intervention' | 'overdue_3d' | 'missing_info';
  severity: 'critical' | 'warning' | 'info';
  interventionId: string;
  title: string;
  detail: string;
  occurredAt: string;
}

export type RoomStatus = 'operational' | 'needs_repair' | 'broken';
export type RoomEquipmentStatus = 'working' | 'needs_repair' | 'broken';

export interface RoomEquipmentItem {
  id: string;
  name: string;
  quantity: string;
  status: RoomEquipmentStatus;
  notes?: string;
}

export interface RoomRecord {
  id: string;
  name: string;
  number: string;
  floor: string;
  status: RoomStatus;
  equipment: RoomEquipmentItem[];
  schemaImage: string;
  notes: string;
  updatedAtIso: string;
}
