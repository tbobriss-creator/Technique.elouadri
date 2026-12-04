import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Mic,
  Plus,
  Sparkles,
  Square,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { auth } from '../firebase';
import { getT } from '../i18n/translations';
import {
  AuditLogEntry,
  CircuitComponentRef,
  Equipment,
  EquipmentType,
  Intervention,
  InterventionStatus,
  Language,
  Measurement,
  ReturnedToService,
  ServiceImpact,
  SparePart,
  SparePartInventoryItem,
  TaskItem,
  TeamRosterMember,
  UserRole,
} from '../types/models';
import { blobToDataUrl, compressImageToDataUrl, splitDataUrl } from '../utils/media';
import { evaluateMeasurement } from '../utils/measurementThresholds';
import { computePriorityLevel } from '../utils/priority';
import { uploadInterventionAudio, uploadInterventionPhotos } from '../utils/storageMedia';
import { ComponentDispatchPayload } from './CoolingSystemDiagram';

interface InterventionFormModalProps {
  lang: Language;
  role: UserRole;
  currentUid: string;
  currentUserName: string;
  currentMemberId: string;
  allowedEmails: string[];
  aiEnabled: boolean;
  isOnline: boolean;
  equipmentList: Equipment[];
  rosterList: TeamRosterMember[];
  sparePartsInventory?: SparePartInventoryItem[];
  initialIntervention?: Intervention | null;
  fromTask?: TaskItem | null;
  prefillCircuit?: ComponentDispatchPayload | null;
  onClose: () => void;
  onSaveOnline: (
    payload: Omit<Intervention, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<void>;
  onSaveOffline: (
    payload: Omit<Intervention, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<void>;
}

const MEASUREMENT_UNITS = ['bar', '°C', 'A', 'V', 'Hz', '%', 'kW', 'PSI'];
const PART_UNITS_AR = ['قطعة', 'كغ', 'متر', 'لتر', 'علبة'];
const PART_UNITS_FR = ['pcs', 'kg', 'm', 'L', 'boîte'];

const QUICK_MEASUREMENT_PRESETS = [
  { labelAr: 'ضغط السحب (BP)', labelFr: 'Pression BP', unit: 'bar' },
  { labelAr: 'ضغط الطرد (HP)', labelFr: 'Pression HP', unit: 'bar' },
  { labelAr: 'ضغط الزيت (Compresseur à vis)', labelFr: 'Pression huile', unit: 'bar' },
  { labelAr: 'حرارة الزيت (FCO)', labelFr: 'Température huile', unit: '°C' },
  { labelAr: 'درجة حرارة الغرفة', labelFr: 'Température chambre', unit: '°C' },
  { labelAr: 'شدة التيار (الضاغط اللولبي)', labelFr: 'Intensité compresseur', unit: 'A' },
  { labelAr: 'التسخين المفرط / المبادل الاقتصادي', labelFr: 'Surchauffe / Économiseur', unit: '°C' },
];

const QUICK_CHAMBRE_LOCATIONS = [
  'Chambre 1 - Groupe 1',
  'Chambre 1 - Groupe 2',
  'Chambre 2 - Groupe 1',
  'Chambre 2 - Groupe 2',
  'Chambre 3 - Groupe 1',
  'Chambre 3 - Groupe 2',
  'Chambre 4 - Groupe 1',
  'Chambre 4 - Groupe 2',
  'Chambre 5 - Groupe 1',
  'Chambre 5 - Groupe 2',
];

export const InterventionFormModal: React.FC<InterventionFormModalProps> = ({
  lang,
  role,
  currentUid,
  currentUserName,
  currentMemberId,
  allowedEmails,
  aiEnabled,
  isOnline,
  equipmentList,
  rosterList,
  sparePartsInventory = [],
  initialIntervention,
  fromTask,
  prefillCircuit,
  onClose,
  onSaveOnline,
  onSaveOffline,
}) => {
  const t = getT(lang);
  const isEditing = Boolean(initialIntervention);

  const [manualEquipment, setManualEquipment] = useState<boolean>(
    Boolean((initialIntervention && !initialIntervention.equipmentId) || prefillCircuit)
  );
  const [equipmentId, setEquipmentId] = useState<string>(
    initialIntervention?.equipmentId || fromTask?.equipmentId || ''
  );
  const [equipmentName, setEquipmentName] = useState<string>(
    initialIntervention?.equipmentName || fromTask?.equipmentName || prefillCircuit?.equipmentName || ''
  );
  const [equipmentCode, setEquipmentCode] = useState<string>(
    initialIntervention?.equipmentCode || prefillCircuit?.equipmentCode || ''
  );
  const [equipmentType, setEquipmentType] = useState<EquipmentType>(
    (initialIntervention?.equipmentType ||
      fromTask?.equipmentType ||
      prefillCircuit?.equipmentType ||
      'compresseur') as EquipmentType
  );
  const [location, setLocation] = useState<string>(
    initialIntervention?.location || fromTask?.location || prefillCircuit?.location || ''
  );

  const defaultWorkerIds = initialIntervention?.workerIds?.length
    ? initialIntervention.workerIds
    : currentMemberId
    ? [currentMemberId]
    : rosterList[0]
    ? [rosterList[0].id]
    : [currentUid];

  const [selectedWorkerIds, setSelectedWorkerIds] = useState<string[]>(defaultWorkerIds);
  const [problem, setProblem] = useState<string>(
    initialIntervention?.problem ||
      (fromTask
        ? `${fromTask.title}${fromTask.description ? ` — ${fromTask.description}` : ''}`
        : prefillCircuit?.problem || '')
  );
  const [safetyRisk, setSafetyRisk] = useState<boolean>(
    initialIntervention?.safetyRisk ??
      (fromTask?.priority === 'high_safety' || prefillCircuit?.priority === 'high_safety')
  );
  const [serviceImpact, setServiceImpact] = useState<ServiceImpact>(
    initialIntervention?.serviceImpact || 'degraded'
  );
  const [measurements, setMeasurements] = useState<Measurement[]>(
    initialIntervention?.measurements || []
  );
  const [checksAndWork, setChecksAndWork] = useState<string>(
    initialIntervention?.checksAndWork || ''
  );
  const [spareParts, setSpareParts] = useState<SparePart[]>(
    initialIntervention?.spareParts || []
  );
  const [photos, setPhotos] = useState<string[]>(initialIntervention?.photos || []);
  const [audioRecording, setAudioRecording] = useState<string>(
    initialIntervention?.audioRecording || ''
  );
  const [aiMediaSummaryText, setAiMediaSummaryText] = useState<string>(
    initialIntervention?.aiMediaSummaryText || ''
  );
  const [result, setResult] = useState<string>(initialIntervention?.result || '');
  const [returnedToService, setReturnedToService] = useState<ReturnedToService>(
    initialIntervention?.returnedToService || 'unknown'
  );
  const [remainingOpen, setRemainingOpen] = useState<string>(
    initialIntervention?.remainingOpen || ''
  );
  const [status, setStatus] = useState<InterventionStatus>(
    initialIntervention?.status || 'new'
  );

  const toLocalDateTimeInput = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 16);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const [occurredAtLocal, setOccurredAtLocal] = useState<string>(
    toLocalDateTimeInput(initialIntervention?.occurredAt || new Date().toISOString())
  );

  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  const [summarizingAi, setSummarizingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  const handleEquipmentSelect = (eqId: string) => {
    setEquipmentId(eqId);
    const found = equipmentList.find((e) => e.id === eqId);
    if (found) {
      setEquipmentName(found.name);
      setEquipmentCode(found.code);
      setEquipmentType(found.type);
      setLocation(found.location);
    }
  };

  const toggleWorker = (id: string) => {
    setSelectedWorkerIds((prev) =>
      prev.includes(id) ? (prev.length > 1 ? prev.filter((x) => x !== id) : prev) : [...prev, id]
    );
  };

  const addMeasurementRow = (preset?: { labelAr: string; labelFr: string; unit: string }) => {
    setMeasurements((prev) => [
      ...prev,
      {
        label: preset ? (lang === 'fr' ? preset.labelFr : preset.labelAr) : '',
        value: '',
        unit: preset ? preset.unit : 'bar',
      },
    ]);
  };

  const addSparePartRow = () => {
    setSpareParts((prev) => [
      ...prev,
      { name: '', quantity: '1', unit: lang === 'fr' ? 'pcs' : 'قطعة' },
    ]);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setFormError(null);
    const remainingSlots = 3 - photos.length;
    const toProcess = files.slice(0, remainingSlots);
    try {
      const compressed = await Promise.all(toProcess.map((f) => compressImageToDataUrl(f)));
      setPhotos((prev) => [...prev, ...compressed].slice(0, 3));
    } catch {
      setFormError(lang === 'fr' ? 'Impossible de traiter l’image.' : 'تعذر معالجة الصورة.');
    }
    e.target.value = '';
  };

  const startVoiceRecording = async () => {
    setFormError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : 'audio/webm';
      const recorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 24000 });
      audioChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        if (timerRef.current) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        setRecording(false);
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        const dataUrl = await blobToDataUrl(blob);
        if (dataUrl.length > 215000) {
          setFormError(
            lang === 'fr'
              ? 'Enregistrement trop long (>210 Ko). Enregistrez une note plus courte (max ~45 s).'
              : 'التسجيل الصوتي طويل جداً. يرجى تسجيل مقطع أقصر (حتى 45 ثانية).'
          );
          return;
        }
        setAudioRecording(dataUrl);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setRecordSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => {
          if (s + 1 >= 45) {
            recorder.stop();
          }
          return s + 1;
        });
      }, 1000);
    } catch {
      setFormError(
        lang === 'fr'
          ? 'Accès au microphone refusé ou indisponible.'
          : 'تعذر الوصول إلى الميكروفون أو تم رفض الإذن.'
      );
    }
  };

  const stopVoiceRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const handleAudioUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError(null);
    const dataUrl = await blobToDataUrl(file);
    if (dataUrl.length > 215000) {
      setFormError(
        lang === 'fr'
          ? 'Fichier audio trop volumineux (max ~200 Ko).'
          : 'حجم الملف الصوتي كبير جداً (الحد الأقصى 200 كيلوبايت).'
      );
      return;
    }
    setAudioRecording(dataUrl);
    e.target.value = '';
  };

  const handleSummarizeMedia = async () => {
    if (!isOnline || !aiEnabled) return;
    setAiError(null);
    setSummarizingAi(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('Not signed in');
      const images = photos
        .map(splitDataUrl)
        .filter((x): x is { mimeType: string; data: string } => Boolean(x));
      const audio = audioRecording ? splitDataUrl(audioRecording) : null;

      const res = await fetch('/api/ai/summarize-media', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          images,
          audio,
          context: { equipmentName, equipmentType, location, problem },
          language: lang,
        }),
      });
      const json = (await res.json()) as { summary?: string; transcript?: string; error?: string };
      if (!res.ok) throw new Error(json.error || 'AI error');
      const combined = [
        json.transcript ? `${lang === 'fr' ? 'Transcription' : 'تفريغ الصوت'}: ${json.transcript}` : '',
        json.summary || '',
      ]
        .filter(Boolean)
        .join('\n\n');
      setAiMediaSummaryText(combined.slice(0, 2400));
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI summary failed');
    } finally {
      setSummarizingAi(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!equipmentName.trim() || !location.trim() || !problem.trim()) {
      setFormError(
        lang === 'fr'
          ? 'Veuillez renseigner l’équipement, le lieu et le problème ou la tâche.'
          : 'يرجى إدخال المعدة والمكان والمشكل أو المهمة.'
      );
      return;
    }

    setSaving(true);
    try {
      const workerNames = selectedWorkerIds.map((id) => {
        const found = rosterList.find((r) => r.id === id);
        return found ? found.name : currentUserName;
      });

      const cleanMeasurements = measurements
        .filter((m) => m.label.trim() && m.value.trim())
        .slice(0, 20)
        .map((m) => ({ label: m.label.trim(), value: m.value.trim(), unit: m.unit.trim() || '-' }));

      const cleanParts = spareParts
        .filter((p) => p.name.trim())
        .slice(0, 20)
        .map((p) => ({ name: p.name.trim(), quantity: p.quantity.trim() || '1', unit: p.unit.trim() || '-' }));

      const computedPriority = computePriorityLevel(equipmentType, problem, safetyRisk, serviceImpact);

      const occurredAtIso =
        role === 'manager'
          ? new Date(occurredAtLocal).toISOString()
          : initialIntervention?.occurredAt || new Date().toISOString();

      const nowIso = new Date().toISOString();
      const auditEntry: AuditLogEntry = {
        actorUid: currentUid,
        actorName: currentUserName,
        actorRole: role,
        action: isEditing
          ? lang === 'fr'
            ? 'Mise à jour fiche'
            : 'تعديل السجل'
          : lang === 'fr'
          ? 'Création fiche'
          : 'إنشاء سجل',
        timestampIso: nowIso,
        note: status,
      };

      const nextStatus: InterventionStatus =
        role === 'worker' && status === 'completed' ? 'needs_review' : status;

      let finalPhotos = photos;
      let finalAudio = audioRecording;
      if (isOnline) {
        finalPhotos = await uploadInterventionPhotos(photos, currentUid);
        finalAudio = await uploadInterventionAudio(audioRecording, currentUid);
      }

      const linkedCircuitRef: CircuitComponentRef | undefined =
        initialIntervention?.circuitRef || fromTask?.circuitRef || prefillCircuit?.circuitRef;

      const payload: Omit<Intervention, 'id' | 'createdAt' | 'updatedAt'> = {
        equipmentId: manualEquipment ? '' : equipmentId,
        equipmentName: equipmentName.trim().slice(0, 120),
        equipmentCode: equipmentCode.trim().slice(0, 60),
        equipmentType,
        location: location.trim().slice(0, 120),
        workerIds: selectedWorkerIds,
        workerNames,
        taskId: initialIntervention?.taskId || fromTask?.id || '',
        ...(linkedCircuitRef ? { circuitRef: linkedCircuitRef } : {}),
        problem: problem.trim().slice(0, 1500),
        priority: computedPriority,
        safetyRisk,
        serviceImpact,
        measurements: cleanMeasurements,
        checksAndWork: checksAndWork.trim().slice(0, 3000),
        spareParts: cleanParts,
        photos: finalPhotos,
        audioRecording: finalAudio,
        aiMediaSummaryText: aiMediaSummaryText.trim().slice(0, 2500),
        result: result.trim().slice(0, 1500),
        returnedToService,
        remainingOpen: remainingOpen.trim().slice(0, 1500),
        status: nextStatus,
        occurredAt: occurredAtIso,
        managerComment: initialIntervention?.managerComment || '',
        returnedToWorker: false,
        closedByName: nextStatus === 'completed' ? currentUserName : initialIntervention?.closedByName || '',
        auditLog: [...(initialIntervention?.auditLog || []), auditEntry].slice(-50),
        createdByUid: initialIntervention?.createdByUid || currentUid,
        createdByName: initialIntervention?.createdByName || currentUserName,
        allowedEmails,
      };

      if (isOnline) {
        await onSaveOnline(payload, initialIntervention?.id);
      } else {
        await onSaveOffline(payload, initialIntervention?.id);
      }
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    'w-full min-h-[44px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white px-3 text-sm font-bold';

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4">
      <div className="bg-white dark:bg-[#0e1b33] w-full sm:max-w-2xl max-h-[94vh] rounded-t-3xl sm:rounded-2xl border border-blue-200 dark:border-blue-800 flex flex-col overflow-hidden">
        <div className="px-5 py-4 bg-blue-700 dark:bg-blue-900 text-white flex items-center justify-between shrink-0">
          <h2 className="text-lg font-extrabold">
            {isEditing ? t.formEditIntervention : t.formNewIntervention}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-blue-800/70 hover:bg-blue-800 text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-5">
          {!isOnline && (
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300 font-bold">
              {t.offlineBanner}
            </div>
          )}

          {formError && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300 font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {/* Equipment & Location */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label className="text-sm font-extrabold text-slate-950 dark:text-white">
                {t.fieldEquipment}
              </label>
              <button
                type="button"
                onClick={() => setManualEquipment(!manualEquipment)}
                className="text-xs font-extrabold text-blue-700 dark:text-blue-300 hover:underline min-h-[36px] px-2"
              >
                {manualEquipment ? t.selectEquipmentManual : t.manualEquipmentEntry}
              </button>
            </div>

            {!manualEquipment && equipmentList.length > 0 ? (
              <select
                value={equipmentId}
                onChange={(e) => handleEquipmentSelect(e.target.value)}
                className="w-full min-h-[48px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] px-3 text-sm font-bold text-slate-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="">
                  {lang === 'fr' ? '-- Choisir un équipement --' : '-- اختر معدة --'}
                </option>
                {equipmentList.map((eq) => (
                  <option key={eq.id} value={eq.id}>
                    {eq.name} ({eq.code}) — {eq.location}
                  </option>
                ))}
              </select>
            ) : null}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-blue-200 mb-1">
                  {t.fieldEquipmentName} *
                </label>
                <input
                  type="text"
                  required
                  value={equipmentName}
                  onChange={(e) => setEquipmentName(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-blue-200 mb-1">
                  {t.fieldEquipmentCode}
                </label>
                <input
                  type="text"
                  value={equipmentCode}
                  onChange={(e) => setEquipmentCode(e.target.value)}
                  className={`${inputCls} font-mono-tabular`}
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-blue-200 mb-1">
                  {t.fieldEquipmentType} *
                </label>
                <select
                  value={equipmentType}
                  onChange={(e) => setEquipmentType(e.target.value as EquipmentType)}
                  className={inputCls}
                >
                  {(Object.keys(t.equipmentTypes) as EquipmentType[]).map((key) => (
                    <option key={key} value={key}>
                      {t.equipmentTypes[key]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-blue-200 mb-1">
                  {t.fieldLocation} *
                </label>
                <input
                  type="text"
                  required
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className={inputCls}
                />
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {QUICK_CHAMBRE_LOCATIONS.map((locPreset) => (
                    <button
                      key={locPreset}
                      type="button"
                      onClick={() => setLocation(locPreset)}
                      className="px-2 py-1 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50/60 dark:bg-[#071121] text-[10px] font-bold text-slate-900 dark:text-blue-100 hover:bg-blue-100 dark:hover:bg-blue-950"
                    >
                      {locPreset}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Workers */}
          <div className="space-y-2">
            <label className="block text-sm font-extrabold text-slate-950 dark:text-white">
              {t.fieldWorkers}
            </label>
            <div className="flex flex-wrap gap-2">
              {rosterList
                .filter((r) => r.active)
                .map((member) => {
                  const selected = selectedWorkerIds.includes(member.id);
                  return (
                    <button
                      key={member.id}
                      type="button"
                      onClick={() => toggleWorker(member.id)}
                      className={`min-h-[44px] px-4 rounded-xl border text-sm font-bold transition-colors ${
                        selected
                          ? 'bg-blue-700 dark:bg-blue-600 text-white border-blue-700 dark:border-blue-500'
                          : 'bg-white dark:bg-[#071121] text-slate-900 dark:text-blue-100 border-blue-200 dark:border-blue-800 hover:bg-blue-50 dark:hover:bg-blue-950'
                      }`}
                    >
                      {member.name}
                    </button>
                  );
                })}
            </div>
          </div>

          {/* Problem & Safety/Impact */}
          <div className="space-y-3">
            <div>
              <label className="block text-sm font-extrabold text-slate-950 dark:text-white mb-1">
                {t.fieldProblem} *
              </label>
              <textarea
                required
                rows={3}
                value={problem}
                onChange={(e) => setProblem(e.target.value)}
                className="w-full rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white p-3 text-sm font-medium"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="min-h-[48px] flex items-center gap-3 p-3 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50/50 dark:bg-[#071121] cursor-pointer">
                <input
                  type="checkbox"
                  checked={safetyRisk}
                  onChange={(e) => setSafetyRisk(e.target.checked)}
                  className="w-5 h-5 accent-red-600"
                />
                <span className="text-sm font-bold text-slate-950 dark:text-white">
                  {t.fieldSafetyRisk}
                </span>
              </label>

              <div>
                <select
                  value={serviceImpact}
                  onChange={(e) => setServiceImpact(e.target.value as ServiceImpact)}
                  className="w-full min-h-[48px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white px-3 text-sm font-bold"
                >
                  {(Object.keys(t.serviceImpacts) as ServiceImpact[]).map((key) => (
                    <option key={key} value={key}>
                      {t.serviceImpacts[key]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Measurements with Units */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-sm font-extrabold text-slate-950 dark:text-white">
                {t.fieldMeasurements}
              </label>
              <button
                type="button"
                onClick={() => addMeasurementRow()}
                className="min-h-[40px] px-3 inline-flex items-center gap-1.5 rounded-xl bg-blue-50 dark:bg-blue-950 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-200 text-xs font-extrabold hover:bg-blue-100"
              >
                <Plus className="w-4 h-4" />
                <span>{t.addMeasurement}</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {QUICK_MEASUREMENT_PRESETS.map((preset) => (
                <button
                  key={preset.labelFr}
                  type="button"
                  onClick={() => addMeasurementRow(preset)}
                  className="min-h-[36px] px-2.5 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50/50 dark:bg-[#071121] text-xs font-bold text-slate-900 dark:text-blue-100 hover:bg-blue-100 dark:hover:bg-blue-950"
                >
                  + {lang === 'fr' ? preset.labelFr : preset.labelAr}
                </button>
              ))}
            </div>

            {measurements.map((m, idx) => {
              const evalRes = m.value.trim()
                ? evaluateMeasurement(m.label, m.value, m.unit, lang)
                : { severity: 'normal' as const, hint: '' };
              return (
                <div key={idx} className="space-y-1">
                  <div className="grid grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      placeholder={t.measurementLabel}
                      value={m.label}
                      onChange={(e) =>
                        setMeasurements((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, label: e.target.value } : row))
                        )
                      }
                      className="col-span-5 min-h-[44px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white px-2.5 text-sm font-bold"
                    />
                    <input
                      type="text"
                      placeholder={t.measurementValue}
                      value={m.value}
                      onChange={(e) =>
                        setMeasurements((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, value: e.target.value } : row))
                        )
                      }
                      className={`col-span-3 min-h-[44px] rounded-xl border px-2.5 text-sm font-bold font-mono-tabular bg-white dark:bg-[#071121] text-slate-950 dark:text-white ${
                        evalRes.severity === 'critical'
                          ? 'border-red-500 ring-1 ring-red-400'
                          : evalRes.severity === 'warning'
                          ? 'border-amber-500 ring-1 ring-amber-400'
                          : 'border-blue-200 dark:border-blue-800'
                      }`}
                    />
                    <select
                      value={m.unit}
                      onChange={(e) =>
                        setMeasurements((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, unit: e.target.value } : row))
                        )
                      }
                      className="col-span-3 min-h-[44px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white px-2 text-sm font-bold font-mono-tabular"
                    >
                      {MEASUREMENT_UNITS.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => setMeasurements((prev) => prev.filter((_, i) => i !== idx))}
                      className="col-span-1 min-h-[44px] flex items-center justify-center text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/60 rounded-xl"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  {evalRes.hint && (
                    <p
                      className={`text-[11px] font-extrabold px-2 ${
                        evalRes.severity === 'critical'
                          ? 'text-red-600 dark:text-red-400'
                          : evalRes.severity === 'warning'
                          ? 'text-amber-700 dark:text-amber-300'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {evalRes.severity === 'critical'
                        ? `⚠ ${t.measurementAbnormalCritical}: ${evalRes.hint}`
                        : evalRes.severity === 'warning'
                        ? `⚠ ${t.measurementAbnormalWarning}: ${evalRes.hint}`
                        : `✓ ${evalRes.hint}`}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          {/* Checks & Work Done */}
          <div>
            <label className="block text-sm font-extrabold text-slate-950 dark:text-white mb-1">
              {t.fieldChecksAndWork}
            </label>
            <textarea
              rows={3}
              value={checksAndWork}
              onChange={(e) => setChecksAndWork(e.target.value)}
              className="w-full rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white p-3 text-sm font-medium"
            />
          </div>

          {/* Spare Parts Used */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-sm font-extrabold text-slate-950 dark:text-white">
                {t.fieldSpareParts}
              </label>
              <button
                type="button"
                onClick={addSparePartRow}
                className="min-h-[40px] px-3 inline-flex items-center gap-1.5 rounded-xl bg-blue-50 dark:bg-blue-950 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-200 text-xs font-extrabold hover:bg-blue-100"
              >
                <Plus className="w-4 h-4" />
                <span>{t.addSparePart}</span>
              </button>
            </div>
            {sparePartsInventory.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {sparePartsInventory.slice(0, 6).map((stockItem) => (
                  <button
                    key={stockItem.id}
                    type="button"
                    onClick={() =>
                      setSpareParts((prev) => [
                        ...prev,
                        { name: stockItem.name, quantity: '1', unit: stockItem.unit || 'pcs' },
                      ])
                    }
                    className="px-2 py-1 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50/60 dark:bg-[#071121] text-[10px] font-bold text-slate-900 dark:text-blue-100 hover:bg-blue-100 dark:hover:bg-blue-950"
                  >
                    + {stockItem.name} ({stockItem.quantity} {stockItem.unit})
                  </button>
                ))}
              </div>
            )}
            {spareParts.map((part, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <input
                  type="text"
                  placeholder={t.partName}
                  value={part.name}
                  onChange={(e) =>
                    setSpareParts((prev) =>
                      prev.map((row, i) => (i === idx ? { ...row, name: e.target.value } : row))
                    )
                  }
                  className="col-span-6 min-h-[44px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white px-2.5 text-sm font-bold"
                />
                <input
                  type="text"
                  placeholder={t.partQty}
                  value={part.quantity}
                  onChange={(e) =>
                    setSpareParts((prev) =>
                      prev.map((row, i) => (i === idx ? { ...row, quantity: e.target.value } : row))
                    )
                  }
                  className="col-span-2 min-h-[44px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white px-2 text-sm font-bold font-mono-tabular"
                />
                <select
                  value={part.unit}
                  onChange={(e) =>
                    setSpareParts((prev) =>
                      prev.map((row, i) => (i === idx ? { ...row, unit: e.target.value } : row))
                    )
                  }
                  className="col-span-3 min-h-[44px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white px-2 text-sm font-bold"
                >
                  {(lang === 'fr' ? PART_UNITS_FR : PART_UNITS_AR).map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setSpareParts((prev) => prev.filter((_, i) => i !== idx))}
                  className="col-span-1 min-h-[44px] flex items-center justify-center text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/60 rounded-xl"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          {/* Photos & Voice Recording */}
          <div className="space-y-3 border-t border-blue-100 dark:border-blue-900 pt-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-sm font-extrabold text-slate-950 dark:text-white">
                  {t.fieldPhotos}
                </label>
                {photos.length < 3 && (
                  <label className="min-h-[44px] px-3 inline-flex items-center gap-2 rounded-xl border border-blue-300 dark:border-blue-700 bg-white dark:bg-[#071121] text-xs font-extrabold text-slate-950 dark:text-white hover:bg-blue-50 dark:hover:bg-blue-950 cursor-pointer">
                    <Camera className="w-4 h-4 text-blue-700 dark:text-blue-300" />
                    <span>{t.addPhoto}</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      multiple
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                  </label>
                )}
              </div>
              {photos.length > 0 && (
                <div className="grid grid-cols-3 gap-2">
                  {photos.map((src, idx) => (
                    <div
                      key={idx}
                      className="relative aspect-square rounded-xl overflow-hidden border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-[#071121]"
                    >
                      <img src={src} alt={`photo-${idx + 1}`} className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                        className="absolute top-1.5 right-1.5 w-8 h-8 rounded-lg bg-slate-950/75 text-white flex items-center justify-center"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <label className="block text-sm font-extrabold text-slate-950 dark:text-white">
                {t.fieldAudio}
              </label>
              <div className="flex flex-wrap gap-2">
                {!recording ? (
                  <button
                    type="button"
                    onClick={startVoiceRecording}
                    className="min-h-[44px] px-4 inline-flex items-center gap-2 rounded-xl border border-blue-300 dark:border-blue-700 bg-white dark:bg-[#071121] text-xs font-extrabold text-slate-950 dark:text-white hover:bg-blue-50 dark:hover:bg-blue-950"
                  >
                    <Mic className="w-4 h-4 text-red-600 dark:text-red-400" />
                    <span>{t.startRecord}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopVoiceRecording}
                    className="min-h-[44px] px-4 inline-flex items-center gap-2 rounded-xl bg-red-600 text-white text-xs font-extrabold"
                  >
                    <Square className="w-4 h-4" />
                    <span>
                      {t.stopRecord} ({recordSeconds}s)
                    </span>
                  </button>
                )}

                <label className="min-h-[44px] px-3 inline-flex items-center gap-2 rounded-xl border border-blue-300 dark:border-blue-700 bg-white dark:bg-[#071121] text-xs font-extrabold text-slate-950 dark:text-white hover:bg-blue-50 dark:hover:bg-blue-950 cursor-pointer">
                  <Upload className="w-4 h-4 text-blue-700 dark:text-blue-300" />
                  <span>{t.uploadAudio}</span>
                  <input type="file" accept="audio/*" onChange={handleAudioUpload} className="hidden" />
                </label>

                {audioRecording && (
                  <button
                    type="button"
                    onClick={() => setAudioRecording('')}
                    className="min-h-[44px] px-3 rounded-xl text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/60"
                  >
                    {t.clearAudio}
                  </button>
                )}
              </div>

              {audioRecording && <audio controls src={audioRecording} className="w-full h-10 mt-2" />}
            </div>

            {aiEnabled && isOnline && (photos.length > 0 || audioRecording) && (
              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  disabled={summarizingAi}
                  onClick={handleSummarizeMedia}
                  className="min-h-[44px] px-4 inline-flex items-center gap-2 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 text-white text-xs font-extrabold disabled:opacity-60"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{summarizingAi ? t.saving : t.summarizeMediaAi}</span>
                </button>
                {aiError && <p className="text-xs font-bold text-red-600 dark:text-red-400">{aiError}</p>}
              </div>
            )}

            {aiMediaSummaryText && (
              <div className="p-3 rounded-xl bg-blue-50 dark:bg-[#071121] border border-blue-200 dark:border-blue-800 space-y-1">
                <p className="text-xs font-extrabold text-slate-950 dark:text-white">
                  {t.aiSummaryTitle}
                </p>
                <p className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
                  {t.aiSummaryNotice}
                </p>
                <p className="text-xs font-medium text-slate-800 dark:text-blue-100 whitespace-pre-wrap">
                  {aiMediaSummaryText}
                </p>
              </div>
            )}
          </div>

          {/* Outcome & Status */}
          <div className="space-y-3 border-t border-blue-100 dark:border-blue-900 pt-4">
            <div>
              <label className="block text-sm font-extrabold text-slate-950 dark:text-white mb-1">
                {t.fieldResult}
              </label>
              <textarea
                rows={2}
                value={result}
                onChange={(e) => setResult(e.target.value)}
                className="w-full rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white p-3 text-sm font-medium"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-blue-200 mb-1">
                  {t.fieldReturnedToService}
                </label>
                <select
                  value={returnedToService}
                  onChange={(e) => setReturnedToService(e.target.value as ReturnedToService)}
                  className={inputCls}
                >
                  {(Object.keys(t.returnedToServiceLabels) as ReturnedToService[]).map((key) => (
                    <option key={key} value={key}>
                      {t.returnedToServiceLabels[key]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-blue-200 mb-1">
                  {t.fieldStatus}
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as InterventionStatus)}
                  className={inputCls}
                >
                  <option value="new">{t.statuses.new}</option>
                  <option value="in_progress">{t.statuses.in_progress}</option>
                  <option value="needs_review">{t.statuses.needs_review}</option>
                  <option value="open">{t.statuses.open}</option>
                  {role === 'manager' && <option value="completed">{t.statuses.completed}</option>}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-blue-200 mb-1">
                {t.fieldRemainingOpen}
              </label>
              <textarea
                rows={2}
                value={remainingOpen}
                onChange={(e) => setRemainingOpen(e.target.value)}
                className="w-full rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white p-3 text-sm font-medium"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-blue-200 mb-1">
                {t.fieldOccurredAt}{' '}
                <span className="font-normal text-slate-500 dark:text-blue-300">
                  ({t.managerCanEditTime})
                </span>
              </label>
              <input
                type="datetime-local"
                value={occurredAtLocal}
                disabled={role !== 'manager'}
                onChange={(e) => setOccurredAtLocal(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50/40 dark:bg-[#071121] text-slate-950 dark:text-white px-3 text-sm font-bold font-mono-tabular disabled:opacity-75"
              />
            </div>
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[48px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white text-sm font-bold hover:bg-blue-50 dark:hover:bg-blue-950"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-[2] min-h-[48px] rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 text-white text-sm font-extrabold disabled:opacity-60"
            >
              {saving ? t.saving : t.saveIntervention}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
