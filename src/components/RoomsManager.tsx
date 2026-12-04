import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  DoorOpen,
  Edit3,
  Eraser,
  FileText,
  Image as ImageIcon,
  Network,
  PenTool,
  Plus,
  Save,
  Search,
  Trash2,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import { getT } from '../i18n/translations';
import {
  Intervention,
  Language,
  RoomEquipmentItem,
  RoomEquipmentStatus,
  RoomRecord,
  RoomStatus,
  TaskItem,
} from '../types/models';
import { compressImageToDataUrl } from '../utils/media';
import {
  buildGroupeVisCircuit,
  getRoomFaultCount,
  saveRoomsToStorage,
} from '../utils/roomsStorage';
import { uploadRoomSchema } from '../utils/storageMedia';
import { ComponentDispatchPayload, CoolingSystemDiagram } from './CoolingSystemDiagram';

interface RoomsManagerProps {
  lang: Language;
  rooms: RoomRecord[];
  tasks?: TaskItem[];
  interventions?: Intervention[];
  onRoomsChange: (next: RoomRecord[], changedRoom?: RoomRecord, deletedRoomId?: string) => void;
  onCreateTaskFromComponent?: (payload: ComponentDispatchPayload) => void;
  onCreateInterventionFromComponent?: (payload: ComponentDispatchPayload) => void;
}

const PEN_COLORS = [
  { label: 'Blue', value: '#1d4ed8' },
  { label: 'Red', value: '#dc2626' },
  { label: 'Black', value: '#0f172a' },
];

export const RoomsManager: React.FC<RoomsManagerProps> = ({
  lang,
  rooms,
  tasks = [],
  interventions = [],
  onRoomsChange,
  onCreateTaskFromComponent,
  onCreateInterventionFromComponent,
}) => {
  const t = getT(lang);
  const [viewMode, setViewMode] = useState<'diagram' | 'sheets'>('diagram');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | RoomStatus>('all');
  const [storageNotice, setStorageNotice] = useState<string | null>(null);

  // Active room sheet modal (Word-like editable document + schema viewer)
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [localRoomDraft, setLocalRoomDraft] = useState<RoomRecord | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const [isDrawingMode, setIsDrawingMode] = useState(false);
  const [penColor, setPenColor] = useState('#1d4ed8');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  const activeRoom = useMemo(() => {
    if (!activeRoomId) return null;
    if (localRoomDraft && localRoomDraft.id === activeRoomId) return localRoomDraft;
    return rooms.find((r) => r.id === activeRoomId) || null;
  }, [activeRoomId, localRoomDraft, rooms]);

  useEffect(() => {
    if (!activeRoomId) {
      setLocalRoomDraft(null);
      return;
    }
    const found = rooms.find((r) => r.id === activeRoomId) || null;
    if (found && !saveTimerRef.current) {
      setLocalRoomDraft(found);
    }
  }, [activeRoomId, rooms]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  const persistRooms = (next: RoomRecord[], changedRoomId?: string, deletedRoomId?: string) => {
    const res = saveRoomsToStorage(next);
    if (!res.ok) {
      setStorageNotice(res.error || 'Storage full');
    } else {
      setStorageNotice(null);
    }
    const changedRoom = changedRoomId ? next.find((r) => r.id === changedRoomId) : undefined;
    onRoomsChange(next, changedRoom, deletedRoomId);
  };

  const filteredRooms = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rooms.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.number.toLowerCase().includes(q) ||
        r.floor.toLowerCase().includes(q) ||
        r.notes.toLowerCase().includes(q) ||
        r.equipment.some((eq) => eq.name.toLowerCase().includes(q))
      );
    });
  }, [rooms, search, statusFilter]);

  const handleAddRoom = () => {
    const idx = rooms.length + 1;
    const num = String(idx).padStart(2, '0');
    const c1 = (idx - 1) * 2 + 1;
    const c2 = c1 + 1;
    const newRoom: RoomRecord = {
      id: `room_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name:
        lang === 'fr'
          ? `Chambre ${idx}`
          : `غرفة التبريد ${idx} (Chambre ${idx})`,
      number: num,
      floor: `Chambre ${idx} — 2 Groupes à Vis`,
      status: 'operational',
      equipment: [],
      circuits: [buildGroupeVisCircuit(idx, 1, c1), buildGroupeVisCircuit(idx, 2, c2)],
      schemaImage: '',
      notes: '',
      updatedAtIso: new Date().toISOString(),
    };
    const next = [...rooms, newRoom];
    persistRooms(next, newRoom.id);
    if (viewMode === 'sheets') {
      setActiveRoomId(newRoom.id);
      setLocalRoomDraft(newRoom);
      setIsDrawingMode(false);
    }
  };

  const handleSaveRoom = (updated: RoomRecord, debounceCloud = false) => {
    const stamped = { ...updated, updatedAtIso: new Date().toISOString() };
    setLocalRoomDraft(stamped);
    const next = rooms.map((r) => (r.id === stamped.id ? stamped : r));
    if (debounceCloud) {
      saveRoomsToStorage(next);
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(() => {
        saveTimerRef.current = null;
        persistRooms(next, stamped.id);
      }, 450);
    } else {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      persistRooms(next, stamped.id);
    }
  };

  const handleDeleteRoom = (id: string) => {
    const next = rooms.filter((r) => r.id !== id);
    persistRooms(next, undefined, id);
    if (activeRoomId === id) {
      setActiveRoomId(null);
      setLocalRoomDraft(null);
    }
  };

  const addEquipmentRow = () => {
    if (!activeRoom) return;
    const nextEq: RoomEquipmentItem = {
      id: `req_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      name: '',
      quantity: '1',
      status: 'working',
      notes: '',
    };
    handleSaveRoom({ ...activeRoom, equipment: [...activeRoom.equipment, nextEq] });
  };

  const updateEquipmentRow = (eqId: string, patch: Partial<RoomEquipmentItem>, debounceCloud = false) => {
    if (!activeRoom) return;
    const nextEquipment = activeRoom.equipment.map((eq) =>
      eq.id === eqId ? { ...eq, ...patch } : eq
    );
    let nextStatus = activeRoom.status;
    if (patch.status === 'broken') {
      nextStatus = 'broken';
    } else if (patch.status === 'needs_repair' && nextStatus === 'operational') {
      nextStatus = 'needs_repair';
    }
    handleSaveRoom({ ...activeRoom, status: nextStatus, equipment: nextEquipment }, debounceCloud);
  };

  const removeEquipmentRow = (eqId: string) => {
    if (!activeRoom) return;
    handleSaveRoom({
      ...activeRoom,
      equipment: activeRoom.equipment.filter((eq) => eq.id !== eqId),
    });
  };

  const handleSchemaUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeRoom) return;
    try {
      const dataUrl = await compressImageToDataUrl(file);
      const storedUrl = await uploadRoomSchema(dataUrl, activeRoom.id);
      handleSaveRoom({ ...activeRoom, schemaImage: storedUrl });
      setIsDrawingMode(false);
    } catch {
      setStorageNotice(lang === 'fr' ? 'Erreur image' : 'تعذر تحميل الصورة');
    } finally {
      e.target.value = '';
    }
  };

  // Canvas drawing initialization
  useEffect(() => {
    if (!isDrawingMode || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Light grid guide for room layout
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    for (let x = 20; x < canvas.width; x += 20) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }
    for (let y = 20; y < canvas.height; y += 20) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }

    if (activeRoom?.schemaImage) {
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      };
      img.src = activeRoom.schemaImage;
    }
  }, [isDrawingMode, activeRoom?.id]);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canvasRef.current) return;
    canvasRef.current.setPointerCapture(e.pointerId);
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;
    const pt = getCanvasPoint(e);
    drawingRef.current = true;
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.strokeStyle = penColor;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;
    const pt = getCanvasPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const onPointerUp = () => {
    drawingRef.current = false;
  };

  const clearCanvas = () => {
    if (!canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    for (let x = 20; x < canvas.width; x += 20) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }
    for (let y = 20; y < canvas.height; y += 20) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }
  };

  const saveCanvasToRoom = async () => {
    if (!canvasRef.current || !activeRoom) return;
    const dataUrl = canvasRef.current.toDataURL('image/jpeg', 0.8);
    const storedUrl = await uploadRoomSchema(dataUrl, activeRoom.id);
    handleSaveRoom({ ...activeRoom, schemaImage: storedUrl });
    setIsDrawingMode(false);
  };

  const renderRoomStatusText = (status: RoomStatus) => {
    if (status === 'broken') {
      return (
        <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-red-700 dark:text-red-400">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{t.roomStatuses.broken}</span>
        </span>
      );
    }
    if (status === 'needs_repair') {
      return (
        <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-amber-700 dark:text-amber-300">
          <Wrench className="w-4 h-4 shrink-0" />
          <span>{t.roomStatuses.needs_repair}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-blue-700 dark:text-blue-300">
        <CheckCircle2 className="w-4 h-4 shrink-0" />
        <span>{t.roomStatuses.operational}</span>
      </span>
    );
  };

  const brokenEquipmentInActive = useMemo(
    () =>
      activeRoom
        ? activeRoom.equipment.filter((e) => e.status === 'broken' || e.status === 'needs_repair')
        : [],
    [activeRoom]
  );

  const brokenCircuitItemsInActive = useMemo(() => {
    if (!activeRoom) return [];
    return (activeRoom.circuits || []).flatMap((cir) =>
      cir.components
        .filter((c) => c.status !== 'working')
        .map((c) => ({
          id: `${cir.id}_${c.id}`,
          circuitTitle: lang === 'fr' ? cir.titleFr : cir.titleAr,
          name: lang === 'fr' ? c.nameFr : c.nameAr,
          status: c.status,
          faultNote: c.faultNote || '',
        }))
    );
  }, [activeRoom, lang]);

  return (
    <div className="space-y-2.5">
      {/* Compact Header + Sub-Tabs Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <DoorOpen className="w-5 h-5 text-blue-700 dark:text-blue-400 shrink-0" />
          <h1 className="text-base sm:text-xl font-extrabold text-slate-950 dark:text-white truncate">
            {t.roomsTitle}
          </h1>
        </div>

        <div className="flex items-center gap-1.5 w-full sm:w-auto">
          <div className="grid grid-cols-2 gap-1 flex-1 sm:flex-none bg-blue-50 dark:bg-[#0e1b33] p-0.5 rounded-xl border border-blue-200 dark:border-blue-800">
            <button
              type="button"
              onClick={() => setViewMode('diagram')}
              className={`h-9 px-3 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors ${
                viewMode === 'diagram'
                  ? 'bg-blue-700 dark:bg-blue-600 text-white'
                  : 'text-slate-950 dark:text-blue-100 hover:bg-white dark:hover:bg-blue-950'
              }`}
            >
              <Network className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{t.diagramTabTitle}</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('sheets')}
              className={`h-9 px-3 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors ${
                viewMode === 'sheets'
                  ? 'bg-blue-700 dark:bg-blue-600 text-white'
                  : 'text-slate-950 dark:text-blue-100 hover:bg-white dark:hover:bg-blue-950'
              }`}
            >
              <FileText className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{t.sheetsTabTitle}</span>
            </button>
          </div>

          {viewMode === 'sheets' && (
            <button
              type="button"
              onClick={handleAddRoom}
              className="h-9 px-3 inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 text-white text-xs font-extrabold shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">{t.roomAdd}</span>
            </button>
          )}
        </div>
      </div>

      {storageNotice && (
        <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs font-bold text-red-700 dark:text-red-300">
          {storageNotice}
        </div>
      )}

      {viewMode === 'diagram' ? (
        <CoolingSystemDiagram
          lang={lang}
          rooms={rooms}
          tasks={tasks}
          interventions={interventions}
          onSaveAllRooms={(next, changedRoomId) => persistRooms(next, changedRoomId)}
          onAddRoom={handleAddRoom}
          onOpenRoomSheet={(room) => {
            setActiveRoomId(room.id);
            setLocalRoomDraft(room);
            setIsDrawingMode(false);
          }}
          onDeleteRoom={handleDeleteRoom}
          onCreateTaskFromComponent={onCreateTaskFromComponent}
          onCreateInterventionFromComponent={onCreateInterventionFromComponent}
        />
      ) : (
        <>
          {/* Search + Filter */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="sm:col-span-2 relative">
              <Search className="w-4 h-4 text-blue-700 dark:text-blue-300 absolute top-3.5 start-3.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.roomSearchPlaceholder}
                className="w-full min-h-[46px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#0e1b33] text-slate-950 dark:text-white ps-10 pe-4 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | RoomStatus)}
              className="min-h-[46px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#0e1b33] text-slate-950 dark:text-white px-3 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="all">{t.filterAll}</option>
              <option value="broken">{t.roomStatuses.broken}</option>
              <option value="needs_repair">{t.roomStatuses.needs_repair}</option>
              <option value="operational">{t.roomStatuses.operational}</option>
            </select>
          </div>

      {/* Rooms Grid */}
      {filteredRooms.length === 0 ? (
        <div className="p-8 rounded-2xl bg-white dark:bg-[#0e1b33] border border-blue-200 dark:border-blue-800 text-center space-y-3">
          <p className="text-base font-bold text-slate-800 dark:text-blue-100">{t.roomEmptyState}</p>
          <button
            type="button"
            onClick={handleAddRoom}
            className="min-h-[48px] px-6 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 text-white text-sm font-extrabold"
          >
            {t.roomAdd}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {filteredRooms.map((room) => {
            const brokenItems = room.equipment.filter(
              (eq) => eq.status === 'broken' || eq.status === 'needs_repair'
            );
            const faultTotal = getRoomFaultCount(room);
            const hasFault = room.status !== 'operational' || faultTotal > 0;

            return (
              <div
                key={room.id}
                className={`rounded-2xl border p-4 space-y-3 transition-colors bg-white dark:bg-[#0e1b33] ${
                  hasFault
                    ? 'border-red-300 dark:border-red-700'
                    : 'border-blue-200 dark:border-blue-800'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setActiveRoomId(room.id);
                    setLocalRoomDraft(room);
                    setIsDrawingMode(false);
                  }}
                  className="w-full text-start space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-lg font-extrabold text-slate-950 dark:text-white truncate">
                        {room.name}
                      </h3>
                      <p className="text-sm font-bold text-blue-700 dark:text-blue-300 font-mono-tabular">
                        #{room.number} · {room.floor}
                      </p>
                    </div>
                    {renderRoomStatusText(room.status)}
                  </div>

                  {faultTotal > 0 && (
                    <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs font-bold text-red-800 dark:text-red-300">
                      {faultTotal} {t.diagramActiveFaults}
                      {brokenItems.length > 0 ? ` · ${brokenItems.map((b) => b.name || '-').join(' · ')}` : ''}
                    </div>
                  )}

                  {room.notes && (
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-200 line-clamp-2">
                      {room.notes}
                    </p>
                  )}

                  <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-blue-200 pt-1">
                    <span className="font-mono-tabular">
                      {(room.circuits || []).length} Circuits · {room.equipment.length} {t.navEquipment}
                    </span>
                    <span className="text-blue-700 dark:text-blue-300">
                      {room.schemaImage ? (lang === 'fr' ? 'Schéma ✓' : 'مخطط ✓') : ''}
                    </span>
                  </div>
                </button>

                <div className="flex items-center gap-2 pt-2 border-t border-blue-100 dark:border-blue-900">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveRoomId(room.id);
                      setLocalRoomDraft(room);
                      setIsDrawingMode(false);
                    }}
                    className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-extrabold"
                  >
                    <Edit3 className="w-4 h-4" />
                    <span>{t.roomEdit}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteRoom(room.id)}
                    aria-label={t.delete}
                    className="min-h-[42px] px-3 inline-flex items-center justify-center rounded-xl border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
        </>
      )}

      {/* Word-Like Room Document / Sheet Modal */}
      {activeRoom && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4">
          <div className="bg-white dark:bg-[#0e1b33] w-full sm:max-w-4xl max-h-[94vh] rounded-t-3xl sm:rounded-2xl border border-blue-200 dark:border-blue-800 flex flex-col overflow-hidden shadow-2xl">
            {/* Document Top Bar */}
            <div className="px-5 py-3.5 bg-blue-700 dark:bg-blue-900 text-white flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h2 className="text-lg font-extrabold truncate">{activeRoom.name}</h2>
                <p className="text-xs font-bold text-blue-100">
                  #{activeRoom.number} · {activeRoom.floor} · {t.roomSavedLocal}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveRoomId(null);
                  setLocalRoomDraft(null);
                }}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-blue-800/70 hover:bg-blue-800 text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-4 sm:p-6 space-y-5">
              {/* Fault Alert Highlight when Room, Circuit, or Equipment has Problem */}
              {(activeRoom.status !== 'operational' ||
                brokenEquipmentInActive.length > 0 ||
                brokenCircuitItemsInActive.length > 0) && (
                <div className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/50 border border-red-300 dark:border-red-800 space-y-2">
                  <div className="flex items-center gap-2 text-red-800 dark:text-red-300 font-extrabold text-base">
                    <AlertTriangle className="w-5 h-5 shrink-0" />
                    <span>{t.roomBrokenSummaryTitle}</span>
                  </div>
                  {brokenEquipmentInActive.length === 0 && brokenCircuitItemsInActive.length === 0 ? (
                    <p className="text-sm font-bold text-red-700 dark:text-red-300">
                      {t.roomStatuses[activeRoom.status]}
                    </p>
                  ) : (
                    <ul className="space-y-1.5">
                      {brokenCircuitItemsInActive.map((item) => (
                        <li
                          key={item.id}
                          className="text-sm font-bold text-red-900 dark:text-red-200 flex flex-wrap items-center justify-between gap-2 bg-white/80 dark:bg-slate-900/60 px-3 py-2 rounded-xl"
                        >
                          <span>
                            {item.circuitTitle}: {item.name} — {t.roomEqStatuses[item.status]}
                          </span>
                          {item.faultNote && (
                            <span className="text-xs font-semibold text-red-700 dark:text-red-300">
                              {item.faultNote}
                            </span>
                          )}
                        </li>
                      ))}
                      {brokenEquipmentInActive.map((item) => (
                        <li
                          key={item.id}
                          className="text-sm font-bold text-red-900 dark:text-red-200 flex flex-wrap items-center justify-between gap-2 bg-white/80 dark:bg-slate-900/60 px-3 py-2 rounded-xl"
                        >
                          <span>
                            {item.name || '-'} ({item.quantity}) — {t.roomEqStatuses[item.status]}
                          </span>
                          {item.notes && (
                            <span className="text-xs font-semibold text-red-700 dark:text-red-300">
                              {item.notes}
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {/* Room Header Info (Editable) */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 dark:text-blue-200 mb-1">
                    {t.roomNameLabel}
                  </label>
                  <input
                    type="text"
                    value={activeRoom.name}
                    onChange={(e) => handleSaveRoom({ ...activeRoom, name: e.target.value }, true)}
                    className="w-full min-h-[44px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white px-3 text-base font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-blue-200 mb-1">
                    {t.roomNumberLabel}
                  </label>
                  <input
                    type="text"
                    value={activeRoom.number}
                    onChange={(e) => handleSaveRoom({ ...activeRoom, number: e.target.value }, true)}
                    className="w-full min-h-[44px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white px-3 text-sm font-bold font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-blue-200 mb-1">
                    {t.roomFloorLabel}
                  </label>
                  <input
                    type="text"
                    value={activeRoom.floor}
                    onChange={(e) => handleSaveRoom({ ...activeRoom, floor: e.target.value }, true)}
                    className="w-full min-h-[44px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white px-3 text-sm font-bold"
                  />
                </div>
              </div>

              {/* Room Status Selector */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700 dark:text-blue-200">
                  {t.roomStatusLabel}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['operational', 'needs_repair', 'broken'] as RoomStatus[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => handleSaveRoom({ ...activeRoom, status: st })}
                      className={`min-h-[44px] rounded-xl border text-xs sm:text-sm font-extrabold transition-colors ${
                        activeRoom.status === st
                          ? st === 'broken'
                            ? 'bg-red-600 text-white border-red-600'
                            : st === 'needs_repair'
                            ? 'bg-amber-600 text-white border-amber-600'
                            : 'bg-blue-700 text-white border-blue-700'
                          : 'bg-white dark:bg-[#071121] text-slate-900 dark:text-white border-blue-200 dark:border-blue-800 hover:bg-blue-50 dark:hover:bg-blue-950'
                      }`}
                    >
                      {t.roomStatuses[st]}
                    </button>
                  ))}
                </div>
              </div>

              {/* Editable Equipment Sheet */}
              <div className="space-y-2.5 pt-2 border-t border-blue-100 dark:border-blue-900">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-extrabold text-slate-950 dark:text-white">
                    {t.roomEquipmentTitle}
                  </h3>
                  <button
                    type="button"
                    onClick={addEquipmentRow}
                    className="min-h-[40px] px-3.5 inline-flex items-center gap-1.5 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 text-white text-xs font-extrabold"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{t.roomEqAdd}</span>
                  </button>
                </div>

                {activeRoom.equipment.length === 0 ? (
                  <p className="text-sm font-medium text-slate-600 dark:text-blue-200 p-4 rounded-xl bg-blue-50/50 dark:bg-[#071121] border border-blue-100 dark:border-blue-900">
                    {t.roomNoBrokenItems}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {activeRoom.equipment.map((eq) => (
                      <div
                        key={eq.id}
                        className={`p-3 rounded-xl border grid grid-cols-1 sm:grid-cols-12 gap-2 items-center ${
                          eq.status === 'broken'
                            ? 'bg-red-50/70 dark:bg-red-950/30 border-red-300 dark:border-red-800'
                            : 'bg-blue-50/40 dark:bg-[#071121] border-blue-200 dark:border-blue-800'
                        }`}
                      >
                        <input
                          type="text"
                          placeholder={t.roomEqName}
                          value={eq.name}
                          onChange={(e) => updateEquipmentRow(eq.id, { name: e.target.value }, true)}
                          className="sm:col-span-4 min-h-[42px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#0e1b33] text-slate-950 dark:text-white px-3 text-sm font-bold"
                        />
                        <input
                          type="text"
                          placeholder={t.roomEqQty}
                          value={eq.quantity}
                          onChange={(e) => updateEquipmentRow(eq.id, { quantity: e.target.value }, true)}
                          className="sm:col-span-2 min-h-[42px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#0e1b33] text-slate-950 dark:text-white px-3 text-sm font-bold font-mono-tabular"
                        />
                        <select
                          value={eq.status}
                          onChange={(e) =>
                            updateEquipmentRow(eq.id, {
                              status: e.target.value as RoomEquipmentStatus,
                            })
                          }
                          className="sm:col-span-3 min-h-[42px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#0e1b33] text-slate-950 dark:text-white px-2.5 text-sm font-bold"
                        >
                          <option value="working">{t.roomEqStatuses.working}</option>
                          <option value="needs_repair">{t.roomEqStatuses.needs_repair}</option>
                          <option value="broken">{t.roomEqStatuses.broken}</option>
                        </select>
                        <input
                          type="text"
                          placeholder={t.roomEqNote}
                          value={eq.notes || ''}
                          onChange={(e) => updateEquipmentRow(eq.id, { notes: e.target.value }, true)}
                          className="sm:col-span-2 min-h-[42px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#0e1b33] text-slate-950 dark:text-white px-2.5 text-xs font-semibold"
                        />
                        <button
                          type="button"
                          onClick={() => removeEquipmentRow(eq.id)}
                          className="sm:col-span-1 min-h-[42px] flex items-center justify-center rounded-xl text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-950/60"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Schema / Plan (Image Upload OR Sketchpad) */}
              <div className="space-y-3 pt-2 border-t border-blue-100 dark:border-blue-900">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-extrabold text-slate-950 dark:text-white flex items-center gap-2">
                    <ImageIcon className="w-5 h-5 text-blue-700 dark:text-blue-400" />
                    <span>{t.roomSchemaTitle}</span>
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    <label className="min-h-[42px] px-3.5 inline-flex items-center gap-1.5 rounded-xl border border-blue-300 dark:border-blue-700 bg-white dark:bg-[#071121] text-slate-950 dark:text-white text-xs font-extrabold hover:bg-blue-50 cursor-pointer">
                      <Upload className="w-4 h-4 text-blue-700 dark:text-blue-300" />
                      <span>{t.roomSchemaUpload}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleSchemaUpload}
                        className="hidden"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => setIsDrawingMode((v) => !v)}
                      className="min-h-[42px] px-3.5 inline-flex items-center gap-1.5 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 text-white text-xs font-extrabold"
                    >
                      <PenTool className="w-4 h-4" />
                      <span>{t.roomSchemaDraw}</span>
                    </button>
                  </div>
                </div>

                {isDrawingMode ? (
                  <div className="p-3 rounded-2xl border border-blue-300 dark:border-blue-700 bg-blue-50/40 dark:bg-[#071121] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {PEN_COLORS.map((c) => (
                          <button
                            key={c.value}
                            type="button"
                            onClick={() => setPenColor(c.value)}
                            className={`w-9 h-9 rounded-full border-2 ${
                              penColor === c.value ? 'border-blue-600 scale-110' : 'border-white'
                            }`}
                            style={{ backgroundColor: c.value }}
                            aria-label={c.label}
                          />
                        ))}
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={clearCanvas}
                          className="min-h-[40px] px-3 inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-white text-slate-900 text-xs font-bold"
                        >
                          <Eraser className="w-4 h-4" />
                          <span>{t.roomSchemaClear}</span>
                        </button>
                        <button
                          type="button"
                          onClick={saveCanvasToRoom}
                          className="min-h-[40px] px-4 inline-flex items-center gap-1.5 rounded-xl bg-blue-700 text-white text-xs font-extrabold"
                        >
                          <Save className="w-4 h-4" />
                          <span>{t.roomSchemaSaveDrawing}</span>
                        </button>
                      </div>
                    </div>
                    <canvas
                      ref={canvasRef}
                      width={680}
                      height={320}
                      onPointerDown={onPointerDown}
                      onPointerMove={onPointerMove}
                      onPointerUp={onPointerUp}
                      onPointerCancel={onPointerUp}
                      className="w-full h-56 sm:h-64 rounded-xl border border-blue-200 bg-white touch-none cursor-crosshair"
                    />
                  </div>
                ) : activeRoom.schemaImage ? (
                  <div className="relative rounded-2xl border border-blue-200 dark:border-blue-800 overflow-hidden bg-white">
                    <img
                      src={activeRoom.schemaImage}
                      alt={activeRoom.name}
                      className="w-full max-h-72 object-contain mx-auto"
                    />
                    <button
                      type="button"
                      onClick={() => handleSaveRoom({ ...activeRoom, schemaImage: '' })}
                      className="absolute top-2 end-2 min-h-[38px] px-3 rounded-xl bg-red-600 text-white text-xs font-bold"
                    >
                      {t.delete}
                    </button>
                  </div>
                ) : null}
              </div>

              {/* Word-like Notes & Fault Sheet */}
              <div className="space-y-2 pt-2 border-t border-blue-100 dark:border-blue-900">
                <h3 className="text-base font-extrabold text-slate-950 dark:text-white flex items-center gap-2">
                  <FileText className="w-5 h-5 text-blue-700 dark:text-blue-400" />
                  <span>{t.roomNotesTitle}</span>
                </h3>
                <textarea
                  rows={5}
                  value={activeRoom.notes}
                  onChange={(e) => handleSaveRoom({ ...activeRoom, notes: e.target.value }, true)}
                  placeholder={t.roomNotesPlaceholder}
                  className="w-full rounded-2xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white p-4 text-sm sm:text-base font-medium leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-blue-100 dark:border-blue-900 bg-blue-50/50 dark:bg-[#071121] flex items-center justify-end shrink-0">
              <button
                type="button"
                onClick={() => {
                  setActiveRoomId(null);
                  setLocalRoomDraft(null);
                }}
                className="min-h-[46px] px-6 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 text-white text-sm font-extrabold"
              >
                {t.close}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
