import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  FileText,
  Filter,
  Plus,
  RotateCcw,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { getT } from '../i18n/translations';
import {
  CircuitComponentKind,
  CircuitComponentNode,
  CircuitComponentRef,
  CircuitZone,
  EquipmentType,
  Intervention,
  Language,
  PriorityLevel,
  RoomCircuit,
  RoomEquipmentStatus,
  RoomRecord,
  TaskItem,
} from '../types/models';
import {
  COMPONENT_CATALOG,
  buildGroupeVisCircuit,
  createDefaultCoolingRooms,
  getAllRoomsCircuitFaultCount,
  getRoomFaultCount,
  makeComponentNode,
} from '../utils/roomsStorage';
import { CircuitComponentIcon } from './CircuitComponentIcon';

export interface ComponentDispatchPayload {
  equipmentName: string;
  equipmentCode: string;
  equipmentType: EquipmentType;
  location: string;
  problem: string;
  priority: PriorityLevel;
  circuitRef: CircuitComponentRef;
}

interface CoolingSystemDiagramProps {
  lang: Language;
  rooms: RoomRecord[];
  tasks?: TaskItem[];
  interventions?: Intervention[];
  onSaveAllRooms: (next: RoomRecord[], changedRoomId?: string) => void;
  onAddRoom: () => void;
  onOpenRoomSheet: (room: RoomRecord) => void;
  onDeleteRoom: (roomId: string) => void;
  onCreateTaskFromComponent?: (payload: ComponentDispatchPayload) => void;
  onCreateInterventionFromComponent?: (payload: ComponentDispatchPayload) => void;
}

interface SelectedNodeRef {
  roomId: string;
  circuitId: string;
  nodeId: string;
}

function mapKindToEquipmentType(kind: CircuitComponentKind): EquipmentType {
  switch (kind) {
    case 'compressor':
      return 'compresseur';
    case 'evaporator':
      return 'evaporateur';
    case 'condenser':
      return 'condenseur';
    case 'hbps_hps':
    case 'pressure_sensor':
      return 'armoire_electrique';
    case 'eev':
    case 'economizer':
      return 'detendeur';
    case 'oil_separator':
    case 'oil_cooler':
    case 'liquid_receiver':
    case 'buffer_tank':
      return 'centrale';
    default:
      return 'autre';
  }
}

interface AddTargetRef {
  roomId: string;
  circuitId: string;
}

function getEffectiveZone(node: CircuitComponentNode): CircuitZone {
  if (node.zone) return node.zone;
  if (node.kind === 'oil_cooler' || node.kind === 'manual_valve') return 'oil_loop';
  if (
    node.kind === 'liquid_receiver' ||
    node.kind === 'filter_drier' ||
    node.kind === 'sight_glass' ||
    node.kind === 'economizer' ||
    node.kind === 'eev'
  ) {
    return 'bottom_liquid_econ';
  }
  return 'top_suction_hp';
}

function getCompactMobileLabel(node: CircuitComponentNode, lang: Language): string {
  switch (node.kind) {
    case 'evaporator':
      return lang === 'fr' ? 'Évap.' : 'مبخر';
    case 'suction_filter':
      return lang === 'fr' ? 'F.Asp' : 'ف.سحب';
    case 'buffer_tank':
      return 'Tampon';
    case 'compressor':
      return lang === 'fr' ? 'Comp.' : 'ضاغط';
    case 'hbps_hps':
      return 'HBPS';
    case 'oil_separator':
      return lang === 'fr' ? 'Sép.H' : 'ف.زيت';
    case 'condenser':
      return lang === 'fr' ? 'Cond.' : 'مكثف';
    case 'oil_cooler':
      return 'FCO';
    case 'manual_valve':
      return lang === 'fr' ? 'Vanne' : 'صمام';
    case 'liquid_receiver':
      return lang === 'fr' ? 'Rés.L' : 'خزان';
    case 'filter_drier':
      return lang === 'fr' ? 'Désh.' : 'مجفف';
    case 'sight_glass':
      return 'Voyant';
    case 'economizer':
      return lang === 'fr' ? 'Écon.' : 'اقتصادي';
    case 'eev':
      return lang === 'fr'
        ? node.nameFr.replace('Détendeur', 'Dét.')
        : node.nameAr.replace('صمام التمدد', 'تمدد');
    case 'pressure_sensor':
      return lang === 'fr' ? 'P.Cap' : 'حساس';
    default:
      return (lang === 'fr' ? node.nameFr : node.nameAr).slice(0, 8);
  }
}

export const CoolingSystemDiagram: React.FC<CoolingSystemDiagramProps> = ({
  lang,
  rooms,
  tasks = [],
  interventions = [],
  onSaveAllRooms,
  onAddRoom,
  onOpenRoomSheet,
  onDeleteRoom,
  onCreateTaskFromComponent,
  onCreateInterventionFromComponent,
}) => {
  const t = getT(lang);
  const [selectedRoomId, setSelectedRoomId] = useState<string>(() => rooms[0]?.id || '');
  const [selectedGroupIdx, setSelectedGroupIdx] = useState<number>(0);
  const [onlyFaults, setOnlyFaults] = useState(false);
  const [legendOpen, setLegendOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDeleteCircuitId, setConfirmDeleteCircuitId] = useState<string | null>(null);
  const [editingCircuitId, setEditingCircuitId] = useState<string | null>(null);

  const [selectedNodeRef, setSelectedNodeRef] = useState<SelectedNodeRef | null>(null);
  const [addTarget, setAddTarget] = useState<AddTargetRef | null>(null);
  const [addZone, setAddZone] = useState<CircuitZone>('top_suction_hp');
  const [customCompName, setCustomCompName] = useState('');

  const activeRoom = useMemo(() => {
    if (onlyFaults) {
      const faultyRoom = rooms.find((r) => getRoomFaultCount(r) > 0 || r.status !== 'operational');
      return rooms.find((r) => r.id === selectedRoomId && getRoomFaultCount(r) > 0) || faultyRoom || null;
    }
    return rooms.find((r) => r.id === selectedRoomId) || rooms[0] || null;
  }, [rooms, selectedRoomId, onlyFaults]);

  const activeCircuits = activeRoom?.circuits || [];
  const safeGroupIdx =
    selectedGroupIdx >= 0 && selectedGroupIdx < activeCircuits.length ? selectedGroupIdx : 0;
  const activeCircuit: RoomCircuit | null = activeCircuits[safeGroupIdx] || null;

  const totalFaults = useMemo(() => getAllRoomsCircuitFaultCount(rooms), [rooms]);
  const totalCircuits = useMemo(
    () => rooms.reduce((sum, r) => sum + (r.circuits?.length || 0), 0),
    [rooms]
  );

  const selectedContext = useMemo(() => {
    if (!selectedNodeRef) return null;
    const room = rooms.find((r) => r.id === selectedNodeRef.roomId);
    const circuit = room?.circuits?.find((c) => c.id === selectedNodeRef.circuitId);
    const idx = circuit?.components.findIndex((n) => n.id === selectedNodeRef.nodeId) ?? -1;
    if (!room || !circuit || idx === -1) return null;
    return {
      room,
      circuit,
      node: circuit.components[idx],
      index: idx,
      total: circuit.components.length,
    };
  }, [rooms, selectedNodeRef]);

  const recomputeRoomStatus = (room: RoomRecord): RoomRecord['status'] => {
    const allItems = [
      ...room.equipment.map((e) => e.status),
      ...(room.circuits || []).flatMap((c) => c.components.map((n) => n.status)),
    ];
    if (allItems.some((s) => s === 'broken')) return 'broken';
    if (allItems.some((s) => s === 'needs_repair')) return 'needs_repair';
    return 'operational';
  };

  const updateRoomCircuits = (
    roomId: string,
    updater: (circuits: RoomCircuit[]) => RoomCircuit[]
  ) => {
    const now = new Date().toISOString();
    const next = rooms.map((room) => {
      if (room.id !== roomId) return room;
      const updatedCircuits = updater(room.circuits || []);
      const draftRoom: RoomRecord = {
        ...room,
        circuits: updatedCircuits,
        updatedAtIso: now,
      };
      return {
        ...draftRoom,
        status: recomputeRoomStatus(draftRoom),
      };
    });
    onSaveAllRooms(next, roomId);
  };

  const handleAddCircuitToRoom = (roomId: string) => {
    const room = rooms.find((r) => r.id === roomId);
    if (!room) return;
    const roomNum = parseInt(room.number, 10) || 1;
    const nextGroupInRoom = (room.circuits?.length || 0) + 1;
    const nextGlobal = totalCircuits + 1;
    const newCir = buildGroupeVisCircuit(roomNum, nextGroupInRoom, nextGlobal);
    updateRoomCircuits(roomId, (list) => [...list, newCir]);
    setSelectedGroupIdx(nextGroupInRoom - 1);
  };

  const handleDeleteCircuit = (roomId: string, circuitId: string) => {
    updateRoomCircuits(roomId, (list) => list.filter((c) => c.id !== circuitId));
    setConfirmDeleteCircuitId(null);
    setSelectedGroupIdx(0);
    if (selectedNodeRef?.circuitId === circuitId) setSelectedNodeRef(null);
  };

  const handleUpdateCircuitTitle = (roomId: string, circuitId: string, title: string) => {
    updateRoomCircuits(roomId, (list) =>
      list.map((c) =>
        c.id === circuitId
          ? {
              ...c,
              titleAr: lang === 'ar' ? title : c.titleAr,
              titleFr: lang === 'fr' ? title : c.titleFr,
            }
          : c
      )
    );
  };

  const updateSelectedNode = (patch: Partial<CircuitComponentNode>) => {
    if (!selectedNodeRef) return;
    updateRoomCircuits(selectedNodeRef.roomId, (list) =>
      list.map((c) =>
        c.id === selectedNodeRef.circuitId
          ? {
              ...c,
              components: c.components.map((n) =>
                n.id === selectedNodeRef.nodeId ? { ...n, ...patch } : n
              ),
            }
          : c
      )
    );
  };

  const moveSelectedNodeInZone = (delta: -1 | 1) => {
    if (!selectedContext || !selectedNodeRef) return;
    const targetZone = getEffectiveZone(selectedContext.node);
    updateRoomCircuits(selectedNodeRef.roomId, (list) =>
      list.map((c) => {
        if (c.id !== selectedNodeRef.circuitId) return c;
        const zoneIndices = c.components
          .map((item, idx) => ({ item, idx }))
          .filter(({ item }) => getEffectiveZone(item) === targetZone)
          .map(({ idx }) => idx);

        const posInZone = zoneIndices.indexOf(selectedContext.index);
        const swapPos = posInZone + delta;
        if (posInZone === -1 || swapPos < 0 || swapPos >= zoneIndices.length) return c;

        const copy = [...c.components];
        const a = zoneIndices[posInZone];
        const b = zoneIndices[swapPos];
        [copy[a], copy[b]] = [copy[b], copy[a]];
        return { ...c, components: copy };
      })
    );
  };

  const deleteSelectedNode = () => {
    if (!selectedNodeRef) return;
    updateRoomCircuits(selectedNodeRef.roomId, (list) =>
      list.map((c) =>
        c.id === selectedNodeRef.circuitId
          ? {
              ...c,
              components: c.components.filter((n) => n.id !== selectedNodeRef.nodeId),
            }
          : c
      )
    );
    setSelectedNodeRef(null);
  };

  const handleAddComponent = (kind: CircuitComponentKind) => {
    if (!addTarget) return;
    const customTrim = customCompName.trim();
    const newNode = makeComponentNode(
      kind,
      'added',
      customTrim ? { ar: customTrim, fr: customTrim } : undefined,
      addZone
    );
    updateRoomCircuits(addTarget.roomId, (list) =>
      list.map((c) =>
        c.id === addTarget.circuitId
          ? { ...c, components: [...c.components, newNode] }
          : c
      )
    );
    setAddTarget(null);
    setCustomCompName('');
  };

  const handleResetTemplate = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      setTimeout(() => setConfirmReset(false), 3500);
      return;
    }
    const defaults = createDefaultCoolingRooms();
    onSaveAllRooms(defaults);
    setSelectedRoomId(defaults[0]?.id || '');
    setSelectedGroupIdx(0);
    setConfirmReset(false);
    setSelectedNodeRef(null);
  };

  const getNodeStyle = (status: RoomEquipmentStatus, dimmed: boolean) => {
    if (status === 'broken') {
      return 'bg-red-50 dark:bg-red-950/85 border-red-600 dark:border-red-500 text-red-950 dark:text-red-100 ring-1 ring-red-400';
    }
    if (status === 'needs_repair') {
      return 'bg-amber-50 dark:bg-amber-950/75 border-amber-500 dark:border-amber-400 text-amber-950 dark:text-amber-100 ring-1 ring-amber-400';
    }
    if (dimmed) {
      return 'bg-white/60 dark:bg-[#071121]/60 border-blue-200/70 dark:border-blue-900 text-slate-400 opacity-45';
    }
    return 'bg-white dark:bg-[#071121] border-slate-900 dark:border-blue-400 text-slate-950 dark:text-white hover:border-blue-700 dark:hover:border-blue-300';
  };

  const hasOpenLinkForNode = (roomId: string, circuitId: string, nodeId: string): boolean => {
    const openTask = tasks.some(
      (tk) =>
        tk.status !== 'completed' &&
        tk.circuitRef?.roomId === roomId &&
        tk.circuitRef?.circuitId === circuitId &&
        tk.circuitRef?.nodeId === nodeId
    );
    if (openTask) return true;
    return interventions.some(
      (iv) =>
        iv.status !== 'completed' &&
        iv.circuitRef?.roomId === roomId &&
        iv.circuitRef?.circuitId === circuitId &&
        iv.circuitRef?.nodeId === nodeId
    );
  };

  const buildDispatchPayload = (): ComponentDispatchPayload | null => {
    if (!selectedContext || !selectedNodeRef) return null;
    const { room, circuit, node } = selectedContext;
    const compName = lang === 'fr' ? node.nameFr : node.nameAr;
    const roomNum = parseInt(room.number, 10) || 1;
    const groupIdx = Math.max(1, (room.circuits || []).findIndex((c) => c.id === circuit.id) + 1);
    const eqCode = `CH${roomNum}-GV${groupIdx}`;
    const location = `Chambre ${roomNum} — Groupe à Vis ${groupIdx}`;
    const priority: PriorityLevel =
      node.kind === 'compressor' || node.kind === 'hbps_hps'
        ? 'critical_compressor'
        : node.status === 'broken'
        ? 'high_service'
        : 'normal';
    const problem = node.faultNote?.trim()
      ? `${compName}: ${node.faultNote.trim()}`
      : lang === 'fr'
      ? `Contrôle / panne sur ${compName} (${circuit.titleFr})`
      : `فحص / عطب في ${compName} (${circuit.titleAr})`;

    return {
      equipmentName: `${compName} (${eqCode})`,
      equipmentCode: eqCode,
      equipmentType: mapKindToEquipmentType(node.kind),
      location,
      problem,
      priority,
      circuitRef: {
        roomId: selectedNodeRef.roomId,
        circuitId: selectedNodeRef.circuitId,
        nodeId: selectedNodeRef.nodeId,
      },
    };
  };

  const renderCompactNode = (
    roomId: string,
    circuitId: string,
    node: CircuitComponentNode,
    isOilLoop = false
  ) => {
    const isFaulty = node.status !== 'working';
    const isLinked = hasOpenLinkForNode(roomId, circuitId, node.id);
    const dimmed = onlyFaults && !isFaulty;

    return (
      <button
        key={node.id}
        type="button"
        onClick={() => setSelectedNodeRef({ roomId, circuitId, nodeId: node.id })}
        title={`${node.nameAr} / ${node.nameFr}`}
        className={`relative flex-1 min-w-0 ${
          isOilLoop ? 'h-[44px] sm:h-[52px]' : 'h-[50px] sm:h-[62px]'
        } rounded-lg border px-0.5 sm:px-1.5 py-1 flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer ${getNodeStyle(
          node.status,
          dimmed
        )}`}
      >
        {isFaulty && (
          <span
            className={`absolute -top-1.5 -right-1 w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full text-[8px] sm:text-[9px] font-extrabold flex items-center justify-center shadow ${
              node.status === 'broken' ? 'bg-red-600 text-white' : 'bg-amber-600 text-white'
            }`}
          >
            !
          </span>
        )}
        {isLinked && (
          <span
            className="absolute -top-1 -left-1 w-2.5 h-2.5 rounded-full bg-blue-600 ring-2 ring-white dark:ring-[#0e1b33]"
            title={t.diagramLinkedOpenBadge}
          />
        )}
        <CircuitComponentIcon
          kind={node.kind}
          className={isOilLoop ? 'w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0' : 'w-4 h-4 sm:w-5 sm:h-5 shrink-0'}
        />
        <span className="sm:hidden text-[8px] leading-none font-extrabold text-center truncate w-full">
          {getCompactMobileLabel(node, lang)}
        </span>
        <span className="hidden sm:block text-[9.5px] leading-tight font-extrabold text-center truncate w-full">
          {lang === 'fr' ? node.nameFr : node.nameAr}
        </span>
      </button>
    );
  };

  const zoneLabels: Record<CircuitZone, string> = {
    top_suction_hp: t.diagramMainLineTitle,
    oil_loop: t.diagramOilLoopTitle,
    bottom_liquid_econ: t.diagramLiquidEconTitle,
  };

  const topNodes = activeCircuit
    ? activeCircuit.components.filter((n) => getEffectiveZone(n) === 'top_suction_hp')
    : [];
  const oilNodes = activeCircuit
    ? activeCircuit.components.filter((n) => getEffectiveZone(n) === 'oil_loop')
    : [];
  const bottomNodes = activeCircuit
    ? activeCircuit.components.filter((n) => getEffectiveZone(n) === 'bottom_liquid_econ')
    : [];
  const activeCircuitFaults = activeCircuit
    ? activeCircuit.components.filter((n) => n.status !== 'working').length
    : 0;

  return (
    <div className="space-y-2">
      {/* Compact Single-Screen Control Strip */}
      <div className="rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#0e1b33] p-2 sm:p-2.5 space-y-2">
        {/* Row 1: 5 Chambres Tabs (Fit in 1 row, zero scroll) + Quick Actions */}
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="grid grid-cols-5 gap-1 flex-1 min-w-[230px]">
            {rooms.slice(0, 5).map((rm) => {
              const rmFaults = getRoomFaultCount(rm);
              const active = activeRoom?.id === rm.id;
              return (
                <button
                  key={rm.id}
                  type="button"
                  onClick={() => {
                    setOnlyFaults(false);
                    setSelectedRoomId(rm.id);
                    setSelectedGroupIdx(0);
                  }}
                  className={`h-8 px-1 rounded-lg border text-[11px] sm:text-xs font-extrabold flex items-center justify-center gap-1 transition-colors ${
                    active
                      ? 'bg-blue-700 dark:bg-blue-600 text-white border-blue-700'
                      : rmFaults > 0
                      ? 'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-200 border-red-300 dark:border-red-700'
                      : 'bg-blue-50/50 dark:bg-[#071121] text-slate-900 dark:text-blue-100 border-blue-200 dark:border-blue-800'
                  }`}
                >
                  <span className="truncate">
                    {lang === 'fr' ? `Ch.${rm.number}` : `غ.${rm.number}`}
                  </span>
                  {rmFaults > 0 && (
                    <span className="w-3.5 h-3.5 rounded-full bg-red-600 text-white text-[9px] flex items-center justify-center shrink-0">
                      {rmFaults}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setOnlyFaults((v) => !v)}
              title={t.diagramOnlyFaults}
              className={`h-8 px-2 rounded-lg border text-[11px] font-extrabold inline-flex items-center gap-1 ${
                onlyFaults
                  ? 'bg-red-600 border-red-600 text-white'
                  : totalFaults > 0
                  ? 'bg-red-50 dark:bg-red-950/50 border-red-300 dark:border-red-700 text-red-700 dark:text-red-300'
                  : 'bg-white dark:bg-[#071121] border-blue-200 dark:border-blue-800 text-slate-900 dark:text-blue-200'
              }`}
            >
              <Filter className="w-3.5 h-3.5" />
              <span className="font-mono-tabular">{totalFaults}</span>
            </button>

            <button
              type="button"
              onClick={() => setLegendOpen(true)}
              title={t.diagramLegendTitle}
              className="h-8 px-2 rounded-lg border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-blue-700 dark:text-blue-300 text-[11px] font-extrabold inline-flex items-center gap-1"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{lang === 'fr' ? 'Légende' : 'الرموز'}</span>
            </button>

            <button
              type="button"
              onClick={onAddRoom}
              title={t.roomAdd}
              className="h-8 px-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-[11px] font-extrabold inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={handleResetTemplate}
              title={t.diagramResetTemplate}
              className={`h-8 px-2 rounded-lg border text-[11px] font-extrabold inline-flex items-center ${
                confirmReset
                  ? 'bg-amber-600 border-amber-600 text-white'
                  : 'border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-700 dark:text-blue-200'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Row 2: Groupe 1 / Groupe 2 Switcher + Room Actions */}
        {activeRoom && (
          <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1.5 border-t border-blue-100 dark:border-blue-900">
            <div className="flex items-center gap-1 flex-wrap">
              {activeCircuits.map((cir, idx) => {
                const cFaults = cir.components.filter((n) => n.status !== 'working').length;
                const active = safeGroupIdx === idx;
                return (
                  <button
                    key={cir.id}
                    type="button"
                    onClick={() => setSelectedGroupIdx(idx)}
                    className={`h-8 px-2.5 rounded-lg border text-[11px] sm:text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors ${
                      active
                        ? 'bg-blue-900 dark:bg-blue-600 text-white border-blue-900 dark:border-blue-500'
                        : cFaults > 0
                        ? 'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-200 border-red-300 dark:border-red-700'
                        : 'bg-blue-50/50 dark:bg-[#071121] text-slate-900 dark:text-blue-100 border-blue-200 dark:border-blue-800'
                    }`}
                  >
                    <span>
                      {lang === 'fr' ? `Groupe ${idx + 1}` : `المجموعة ${idx + 1}`}
                    </span>
                    <span className="text-[9px] opacity-80 font-mono-tabular hidden sm:inline">
                      (C{cir.circuitNumber})
                    </span>
                    {cFaults > 0 && (
                      <span className="px-1 rounded-full bg-red-600 text-white text-[9px] font-mono-tabular">
                        {cFaults}!
                      </span>
                    )}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => handleAddCircuitToRoom(activeRoom.id)}
                title={t.diagramAddCircuit}
                className="h-8 px-2 rounded-lg border border-dashed border-blue-400 dark:border-blue-600 text-blue-700 dark:text-blue-300 text-[11px] font-extrabold inline-flex items-center gap-0.5 hover:bg-blue-50 dark:hover:bg-blue-950"
              >
                <Plus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{lang === 'fr' ? 'Groupe' : 'مجموعة'}</span>
              </button>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {activeCircuit && (
                <button
                  type="button"
                  onClick={() => {
                    setAddZone('top_suction_hp');
                    setAddTarget({ roomId: activeRoom.id, circuitId: activeCircuit.id });
                  }}
                  className="h-8 px-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-[11px] font-extrabold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t.diagramAddComponent}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onOpenRoomSheet(activeRoom)}
                className="h-8 px-2.5 rounded-lg border border-blue-200 dark:border-blue-700 bg-white dark:bg-[#071121] text-slate-950 dark:text-white text-[11px] font-extrabold inline-flex items-center gap-1"
              >
                <FileText className="w-3.5 h-3.5 text-blue-700 dark:text-blue-300" />
                <span className="hidden sm:inline">{t.roomEdit}</span>
              </button>

              {rooms.length > 1 && (
                <button
                  type="button"
                  onClick={() => onDeleteRoom(activeRoom.id)}
                  title={t.delete}
                  className="h-8 px-2 rounded-lg border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 flex items-center justify-center"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Extra rooms switcher if user added > 5 rooms */}
      {rooms.length > 5 && (
        <div className="flex flex-wrap gap-1">
          {rooms.slice(5).map((rm) => (
            <button
              key={rm.id}
              type="button"
              onClick={() => {
                setSelectedRoomId(rm.id);
                setSelectedGroupIdx(0);
              }}
              className={`h-7 px-2.5 rounded-lg border text-[11px] font-extrabold ${
                activeRoom?.id === rm.id
                  ? 'bg-blue-700 text-white border-blue-700'
                  : 'bg-white dark:bg-[#0e1b33] text-slate-900 dark:text-white border-blue-200 dark:border-blue-800'
              }`}
            >
              {rm.name}
            </button>
          ))}
        </div>
      )}

      {/* MAIN SINGLE-SCREEN SCHÉMA FLUIDIQUE (Fits 100% width & height — ZERO Scroll!) */}
      {!activeRoom || !activeCircuit ? (
        <div className="rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#0e1b33] p-6 text-center space-y-2">
          <p className="text-sm font-extrabold text-slate-800 dark:text-blue-100">
            {onlyFaults ? t.roomNoBrokenItems : t.roomEmptyState}
          </p>
        </div>
      ) : (
        <section
          className={`rounded-xl border overflow-hidden ${
            activeCircuitFaults > 0
              ? 'border-red-400 dark:border-red-600 bg-white dark:bg-[#0e1b33]'
              : 'border-blue-200 dark:border-blue-800 bg-white dark:bg-[#0e1b33]'
          }`}
        >
          {/* Compact Groupe Title Strip */}
          <div className="px-3 py-1.5 bg-blue-900 dark:bg-[#0a162b] text-white flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0 flex-1">
              {editingCircuitId === activeCircuit.id ? (
                <input
                  type="text"
                  autoFocus
                  value={lang === 'fr' ? activeCircuit.titleFr : activeCircuit.titleAr}
                  onChange={(e) =>
                    handleUpdateCircuitTitle(activeRoom.id, activeCircuit.id, e.target.value)
                  }
                  onBlur={() => setEditingCircuitId(null)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') setEditingCircuitId(null);
                  }}
                  className="h-6 px-2 rounded bg-white text-slate-950 text-xs font-extrabold w-full max-w-xs"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setEditingCircuitId(activeCircuit.id)}
                  className="inline-flex items-center gap-1 text-start min-w-0 group"
                >
                  <span className="text-xs sm:text-sm font-extrabold truncate">
                    {activeRoom.name} ·{' '}
                    {lang === 'fr' ? activeCircuit.titleFr : activeCircuit.titleAr}
                  </span>
                  <Edit3 className="w-3 h-3 text-blue-200 shrink-0" />
                </button>
              )}
              <span className="px-1.5 py-0.5 rounded bg-blue-700 text-[9px] font-mono-tabular font-extrabold shrink-0">
                {activeCircuit.unitModel || 'RIN 1x1250S EL'}
              </span>
            </div>

            {activeCircuits.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  if (confirmDeleteCircuitId === activeCircuit.id) {
                    handleDeleteCircuit(activeRoom.id, activeCircuit.id);
                  } else {
                    setConfirmDeleteCircuitId(activeCircuit.id);
                    setTimeout(() => setConfirmDeleteCircuitId(null), 3000);
                  }
                }}
                className={`h-6 px-2 rounded text-[10px] font-extrabold inline-flex items-center gap-1 shrink-0 ${
                  confirmDeleteCircuitId === activeCircuit.id
                    ? 'bg-red-600 text-white'
                    : 'bg-blue-800 hover:bg-red-600 text-blue-100 hover:text-white'
                }`}
              >
                <Trash2 className="w-3 h-3" />
                {confirmDeleteCircuitId === activeCircuit.id && <span>{t.confirmDelete}</span>}
              </button>
            )}
          </div>

          {/* 100% Width Closed-Loop Fluidic Diagram (NO horizontal scroll, fits on 1 page) */}
          <div dir="ltr" className="p-1.5 sm:p-3 bg-blue-50/35 dark:bg-[#081326] space-y-1.5">
            {/* BAND 1: TOP ASPIRATION & HIGH PRESSURE (Left -> Right) */}
            <div className="p-1.5 rounded-lg bg-white dark:bg-[#0e1b33] border border-blue-200 dark:border-blue-800 space-y-1">
              <div className="flex items-center justify-between text-[9px] sm:text-[10px] font-extrabold text-blue-800 dark:text-blue-300 px-0.5">
                <span className="truncate">
                  {lang === 'fr'
                    ? '1 · Aspiration & Refoulement (HP)'
                    : '1 · السحب والضغط العالي'}
                </span>
                <span className="text-[8.5px] text-slate-500 dark:text-blue-200 shrink-0">
                  {t.diagramCycleNote}
                </span>
              </div>
              <div className="flex items-center w-full gap-0.5 sm:gap-1">
                {topNodes.map((node, idx) => (
                  <React.Fragment key={node.id}>
                    {renderCompactNode(activeRoom.id, activeCircuit.id, node)}
                    {idx < topNodes.length - 1 && (
                      <ArrowRight className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 text-slate-900 dark:text-blue-400 shrink-0 -mx-0.5 sm:mx-0" />
                    )}
                  </React.Fragment>
                ))}
              </div>
            </div>

            {/* BAND 2: VERTICAL FEED ARROWS + OIL COOLING LOOP + ECONOMIZER VAPOR INJECTION */}
            <div className="flex items-center justify-between gap-1 sm:gap-2 px-1">
              {/* Left Up Arrow (Détendeurs -> Évaporateur) */}
              <div className="flex flex-col items-center text-blue-700 dark:text-blue-300 shrink-0 w-9 sm:w-16">
                <ArrowUp className="w-4 h-4" />
                <span className="text-[7.5px] sm:text-[9px] font-extrabold text-center leading-none">
                  {lang === 'fr' ? 'Évap.' : 'للمبخر'}
                </span>
              </div>

              {/* Oil Cooling Loop (Séparateur -> Refroidisseur d'huile FCO -> Vanne -> Compresseur à vis) */}
              <div className="flex-1 min-w-0 flex items-center gap-1 sm:gap-2 p-1 sm:p-1.5 rounded-lg border border-dashed border-amber-400 dark:border-amber-600 bg-amber-50/50 dark:bg-amber-950/25">
                <ArrowDown className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
                <span className="hidden md:inline text-[9.5px] font-extrabold text-amber-900 dark:text-amber-300 shrink-0">
                  {lang === 'fr' ? 'Huile:' : 'الزيت:'}
                </span>
                <div className="flex items-center gap-1 flex-1 min-w-0">
                  {oilNodes.map((node, idx) => (
                    <React.Fragment key={node.id}>
                      {renderCompactNode(activeRoom.id, activeCircuit.id, node, true)}
                      {idx < oilNodes.length - 1 && (
                        <ArrowRight className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-amber-800 dark:text-amber-400 shrink-0" />
                      )}
                    </React.Fragment>
                  ))}
                </div>
                <ArrowUp className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />

                <span className="px-1.5 py-1 rounded bg-white dark:bg-[#071121] border border-blue-200 dark:border-blue-800 text-[8px] sm:text-[9px] font-extrabold text-blue-800 dark:text-blue-300 inline-flex items-center gap-0.5 shrink-0">
                  <ArrowUp className="w-2.5 h-2.5" />
                  <span>{lang === 'fr' ? 'Écon.' : 'اقتصادي'}</span>
                </span>
              </div>

              {/* Right Down Arrow (Condenseur -> Réservoir liquide) */}
              <div className="flex flex-col items-center text-blue-700 dark:text-blue-300 shrink-0 w-9 sm:w-16">
                <span className="text-[7.5px] sm:text-[9px] font-extrabold text-center leading-none">
                  {lang === 'fr' ? 'Rés.' : 'للخزان'}
                </span>
                <ArrowDown className="w-4 h-4" />
              </div>
            </div>

            {/* BAND 3: BOTTOM LIQUID LINE, ECONOMIZER & EXPANSION (Right -> Left back to Évaporateur) */}
            <div className="p-1.5 rounded-lg bg-white dark:bg-[#0e1b33] border border-blue-200 dark:border-blue-800 space-y-1">
              <div className="flex items-center justify-between text-[9px] sm:text-[10px] font-extrabold text-blue-800 dark:text-blue-300 px-0.5">
                <span className="truncate">
                  {lang === 'fr'
                    ? '3 · Ligne Liquide, Économiseur & Détente (← Retour Évaporateur)'
                    : '3 · خط السائل والمبادل الاقتصادي والتمدد (← عودة للمبخر)'}
                </span>
              </div>
              <div className="flex flex-row-reverse items-center w-full gap-0.5 sm:gap-1">
                {bottomNodes.map((node, idx) => (
                  <React.Fragment key={node.id}>
                    {renderCompactNode(activeRoom.id, activeCircuit.id, node)}
                    {idx < bottomNodes.length - 1 && (
                      <ArrowLeft className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 text-slate-900 dark:text-blue-400 shrink-0 -mx-0.5 sm:mx-0" />
                    )}
                  </React.Fragment>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Compact Legend Modal (Zero scroll clutter on main screen) */}
      {legendOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4">
          <div className="bg-white dark:bg-[#0e1b33] w-full sm:max-w-2xl rounded-t-3xl sm:rounded-2xl border border-blue-200 dark:border-blue-800 overflow-hidden shadow-2xl">
            <div className="px-5 py-3 bg-blue-700 dark:bg-blue-900 text-white flex items-center justify-between">
              <h3 className="text-sm sm:text-base font-extrabold">{t.diagramLegendTitle}</h3>
              <button
                type="button"
                onClick={() => setLegendOpen(false)}
                className="min-h-[38px] min-w-[38px] rounded-xl bg-blue-800/70 hover:bg-blue-800 flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 grid grid-cols-3 sm:grid-cols-5 gap-2 max-h-[75vh] overflow-y-auto">
              {COMPONENT_CATALOG.map((item) => (
                <div
                  key={item.kind}
                  className="rounded-xl border border-blue-100 dark:border-blue-900 bg-blue-50/40 dark:bg-[#071121] p-2 flex flex-col items-center text-center gap-1"
                >
                  <CircuitComponentIcon
                    kind={item.kind}
                    className="w-6 h-6 text-slate-900 dark:text-blue-300"
                  />
                  <span className="text-[10.5px] font-extrabold text-slate-900 dark:text-white leading-tight">
                    {lang === 'fr' ? item.nameFr : item.nameAr}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Component Fault & Edit Modal */}
      {selectedContext && selectedNodeRef && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4">
          <div className="bg-white dark:bg-[#0e1b33] w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl border border-blue-200 dark:border-blue-800 overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 bg-blue-700 dark:bg-blue-900 text-white flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <CircuitComponentIcon
                  kind={selectedContext.node.kind}
                  className="w-7 h-7 text-white shrink-0"
                />
                <div className="min-w-0">
                  <h3 className="text-base font-extrabold truncate">
                    {lang === 'fr'
                      ? selectedContext.node.nameFr
                      : selectedContext.node.nameAr}
                  </h3>
                  <p className="text-xs font-bold text-blue-100 truncate">
                    {selectedContext.room.name} ·{' '}
                    {lang === 'fr'
                      ? selectedContext.circuit.titleFr
                      : selectedContext.circuit.titleAr}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedNodeRef(null)}
                className="min-h-[40px] min-w-[40px] rounded-xl bg-blue-800/70 hover:bg-blue-800 flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-4 max-h-[75vh] overflow-y-auto">
              {/* 1-Tap Status Selector */}
              <div className="space-y-1.5">
                <label className="block text-xs font-extrabold text-slate-700 dark:text-blue-200">
                  {t.diagramFaultModalTitle}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['working', 'needs_repair', 'broken'] as RoomEquipmentStatus[]).map(
                    (st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => updateSelectedNode({ status: st })}
                        className={`min-h-[48px] px-2 rounded-xl border text-xs font-extrabold flex flex-col items-center justify-center gap-1 transition-colors ${
                          selectedContext.node.status === st
                            ? st === 'broken'
                              ? 'bg-red-600 border-red-600 text-white'
                              : st === 'needs_repair'
                              ? 'bg-amber-600 border-amber-600 text-white'
                              : 'bg-blue-700 border-blue-700 text-white'
                            : 'bg-white dark:bg-[#071121] border-blue-200 dark:border-blue-800 text-slate-900 dark:text-white hover:bg-blue-50 dark:hover:bg-blue-950'
                        }`}
                      >
                        {st === 'broken' ? (
                          <AlertTriangle className="w-4 h-4" />
                        ) : st === 'needs_repair' ? (
                          <Wrench className="w-4 h-4" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4" />
                        )}
                        <span>{t.roomEqStatuses[st]}</span>
                      </button>
                    )
                  )}
                </div>
              </div>

              {/* Fault Note */}
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700 dark:text-blue-200">
                  {t.roomEqNote}
                </label>
                <input
                  type="text"
                  value={selectedContext.node.faultNote || ''}
                  onChange={(e) => updateSelectedNode({ faultNote: e.target.value })}
                  placeholder={t.diagramFaultNotePlaceholder}
                  className="w-full min-h-[44px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white px-3 text-sm font-bold"
                />
              </div>

              {/* 1-Tap Dispatch to Worker Task or Intervention */}
              {(onCreateTaskFromComponent || onCreateInterventionFromComponent) && (
                <div className="space-y-2 pt-2 border-t border-blue-100 dark:border-blue-900">
                  {hasOpenLinkForNode(
                    selectedNodeRef.roomId,
                    selectedNodeRef.circuitId,
                    selectedNodeRef.nodeId
                  ) && (
                    <div className="px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-xs font-extrabold text-blue-700 dark:text-blue-300">
                      • {t.diagramLinkedOpenBadge}
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {onCreateTaskFromComponent && (
                      <button
                        type="button"
                        onClick={() => {
                          const payload = buildDispatchPayload();
                          if (!payload) return;
                          setSelectedNodeRef(null);
                          onCreateTaskFromComponent(payload);
                        }}
                        className="min-h-[44px] px-3 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 text-white text-xs font-extrabold flex items-center justify-center gap-1.5"
                      >
                        <Wrench className="w-4 h-4" />
                        <span>{t.diagramAssignTaskBtn}</span>
                      </button>
                    )}
                    {onCreateInterventionFromComponent && (
                      <button
                        type="button"
                        onClick={() => {
                          const payload = buildDispatchPayload();
                          if (!payload) return;
                          setSelectedNodeRef(null);
                          onCreateInterventionFromComponent(payload);
                        }}
                        className="min-h-[44px] px-3 rounded-xl border border-blue-300 dark:border-blue-700 bg-blue-50 dark:bg-[#071121] hover:bg-blue-100 dark:hover:bg-blue-950 text-blue-800 dark:text-blue-200 text-xs font-extrabold flex items-center justify-center gap-1.5"
                      >
                        <Plus className="w-4 h-4" />
                        <span>{t.diagramOpenInterventionBtn}</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Symbol + Name + Zone */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-blue-100 dark:border-blue-900">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-blue-200 mb-1">
                    {t.fieldEquipmentType}
                  </label>
                  <select
                    value={selectedContext.node.kind}
                    onChange={(e) => {
                      const nextKind = e.target.value as CircuitComponentKind;
                      const match = COMPONENT_CATALOG.find((c) => c.kind === nextKind);
                      updateSelectedNode({
                        kind: nextKind,
                        nameAr: match?.nameAr || selectedContext.node.nameAr,
                        nameFr: match?.nameFr || selectedContext.node.nameFr,
                      });
                    }}
                    className="w-full min-h-[42px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white px-2.5 text-xs font-bold"
                  >
                    {COMPONENT_CATALOG.map((cat) => (
                      <option key={cat.kind} value={cat.kind}>
                        {lang === 'fr' ? cat.nameFr : cat.nameAr}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-blue-200 mb-1">
                    {t.diagramCustomNamePlaceholder}
                  </label>
                  <input
                    type="text"
                    value={
                      lang === 'fr'
                        ? selectedContext.node.nameFr
                        : selectedContext.node.nameAr
                    }
                    onChange={(e) =>
                      updateSelectedNode(
                        lang === 'fr'
                          ? { nameFr: e.target.value }
                          : { nameAr: e.target.value }
                      )
                    }
                    className="w-full min-h-[42px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white px-3 text-xs font-bold"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 dark:text-blue-200 mb-1">
                    {t.diagramZoneLabel}
                  </label>
                  <select
                    value={getEffectiveZone(selectedContext.node)}
                    onChange={(e) =>
                      updateSelectedNode({ zone: e.target.value as CircuitZone })
                    }
                    className="w-full min-h-[42px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white px-2.5 text-xs font-bold"
                  >
                    {(Object.keys(zoneLabels) as CircuitZone[]).map((zk) => (
                      <option key={zk} value={zk}>
                        {zoneLabels[zk]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Reorder & Remove */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-blue-100 dark:border-blue-900">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => moveSelectedNodeInZone(-1)}
                    className="min-h-[40px] px-3 rounded-xl border border-blue-200 dark:border-blue-800 text-xs font-bold text-slate-900 dark:text-white inline-flex items-center gap-1"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>{t.diagramMovePrev}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => moveSelectedNodeInZone(1)}
                    className="min-h-[40px] px-3 rounded-xl border border-blue-200 dark:border-blue-800 text-xs font-bold text-slate-900 dark:text-white inline-flex items-center gap-1"
                  >
                    <span>{t.diagramMoveNext}</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={deleteSelectedNode}
                  className="min-h-[40px] px-3 rounded-xl border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/60 text-xs font-extrabold inline-flex items-center gap-1"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{t.delete}</span>
                </button>
              </div>
            </div>

            <div className="px-5 py-3 bg-blue-50/50 dark:bg-[#071121] border-t border-blue-100 dark:border-blue-900 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedNodeRef(null)}
                className="min-h-[44px] px-6 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 text-white text-sm font-extrabold"
              >
                {t.close}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Component Symbol Picker Modal */}
      {addTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4">
          <div className="bg-white dark:bg-[#0e1b33] w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl border border-blue-200 dark:border-blue-800 overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 bg-blue-700 dark:bg-blue-900 text-white flex items-center justify-between">
              <h3 className="text-base font-extrabold">{t.diagramAddComponent}</h3>
              <button
                type="button"
                onClick={() => {
                  setAddTarget(null);
                  setCustomCompName('');
                }}
                className="min-h-[40px] min-w-[40px] rounded-xl bg-blue-800/70 hover:bg-blue-800 flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-3 max-h-[75vh] overflow-y-auto">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-blue-200 mb-1">
                  {t.diagramZoneLabel}
                </label>
                <select
                  value={addZone}
                  onChange={(e) => setAddZone(e.target.value as CircuitZone)}
                  className="w-full min-h-[42px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white px-2.5 text-xs font-bold"
                >
                  {(Object.keys(zoneLabels) as CircuitZone[]).map((zk) => (
                    <option key={zk} value={zk}>
                      {zoneLabels[zk]}
                    </option>
                  ))}
                </select>
              </div>

              <input
                type="text"
                value={customCompName}
                onChange={(e) => setCustomCompName(e.target.value)}
                placeholder={t.diagramCustomNamePlaceholder}
                className="w-full min-h-[44px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] text-slate-950 dark:text-white px-3 text-sm font-bold"
              />

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {COMPONENT_CATALOG.map((cat) => (
                  <button
                    key={cat.kind}
                    type="button"
                    onClick={() => handleAddComponent(cat.kind)}
                    className="p-3 rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#071121] hover:bg-blue-50 dark:hover:bg-blue-950 hover:border-blue-500 flex flex-col items-center gap-1.5 text-center transition-colors"
                  >
                    <CircuitComponentIcon
                      kind={cat.kind}
                      className="w-8 h-8 text-blue-700 dark:text-blue-300"
                    />
                    <span className="text-xs font-extrabold text-slate-950 dark:text-white leading-tight">
                      {lang === 'fr' ? cat.nameFr : cat.nameAr}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
