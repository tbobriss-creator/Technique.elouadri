import {
  CircuitBranch,
  CircuitComponentKind,
  CircuitComponentNode,
  CircuitZone,
  CoolingCircuitSystem,
  RoomCircuit,
  RoomEquipmentItem,
  RoomRecord,
} from '../types/models';

const ROOMS_STORAGE_KEY = 'froidops_rooms_vis_v3';
const CIRCUITS_STORAGE_KEY = 'froidops_circuit_systems_v2';

export interface ComponentCatalogItem {
  kind: CircuitComponentKind;
  nameAr: string;
  nameFr: string;
  defaultZone: CircuitZone;
}

export const COMPONENT_CATALOG: ComponentCatalogItem[] = [
  { kind: 'evaporator', nameAr: 'المبخر', nameFr: 'Évaporateur', defaultZone: 'top_suction_hp' },
  {
    kind: 'suction_filter',
    nameAr: 'فلتر السحب',
    nameFr: "Filtre d'aspiration",
    defaultZone: 'top_suction_hp',
  },
  {
    kind: 'buffer_tank',
    nameAr: 'قارورة الامتصاص',
    nameFr: 'Bouteille Tampon',
    defaultZone: 'top_suction_hp',
  },
  {
    kind: 'compressor',
    nameAr: 'ضاغط لولبي',
    nameFr: 'Compresseur à vis',
    defaultZone: 'top_suction_hp',
  },
  {
    kind: 'hbps_hps',
    nameAr: 'أمان الضغط HBPS/HPS',
    nameFr: 'Sécurité HBPS / HPS',
    defaultZone: 'top_suction_hp',
  },
  {
    kind: 'oil_separator',
    nameAr: 'فاصل الزيت',
    nameFr: "Séparateur d'huile",
    defaultZone: 'top_suction_hp',
  },
  { kind: 'condenser', nameAr: 'مكثف', nameFr: 'Condenseur', defaultZone: 'top_suction_hp' },
  {
    kind: 'oil_cooler',
    nameAr: 'مبرد الزيت FCO',
    nameFr: "Refroidisseur d'huile",
    defaultZone: 'oil_loop',
  },
  { kind: 'manual_valve', nameAr: 'صمام / Vanne', nameFr: 'Vanne', defaultZone: 'oil_loop' },
  {
    kind: 'liquid_receiver',
    nameAr: 'خزان السائل',
    nameFr: 'Réservoir liquide',
    defaultZone: 'bottom_liquid_econ',
  },
  {
    kind: 'filter_drier',
    nameAr: 'فلتر مجفف',
    nameFr: 'Filtre déshydrateur',
    defaultZone: 'bottom_liquid_econ',
  },
  {
    kind: 'sight_glass',
    nameAr: 'عين المراقبة Voyant',
    nameFr: 'Voyant',
    defaultZone: 'bottom_liquid_econ',
  },
  {
    kind: 'economizer',
    nameAr: 'المبادل الاقتصادي',
    nameFr: 'Économiseur',
    defaultZone: 'bottom_liquid_econ',
  },
  {
    kind: 'eev',
    nameAr: 'صمام التمدد',
    nameFr: 'Détendeur',
    defaultZone: 'bottom_liquid_econ',
  },
  {
    kind: 'pressure_sensor',
    nameAr: 'حساس ضغط',
    nameFr: 'Capteur pression',
    defaultZone: 'top_suction_hp',
  },
];

export function makeComponentNode(
  kind: CircuitComponentKind,
  idSuffix: string,
  customLabel?: { ar: string; fr: string },
  zone?: CircuitZone
): CircuitComponentNode {
  const catalogMatch = COMPONENT_CATALOG.find((c) => c.kind === kind);
  return {
    id: `cmp_${Date.now()}_${idSuffix}_${Math.random().toString(36).slice(2, 6)}`,
    kind,
    zone: zone || catalogMatch?.defaultZone || 'top_suction_hp',
    nameAr: customLabel?.ar || catalogMatch?.nameAr || 'مكون',
    nameFr: customLabel?.fr || catalogMatch?.nameFr || 'Composant',
    status: 'working',
    faultNote: '',
  };
}

/**
 * Builds one complete "GROUPE À VIS — RIN 1x1250S EL" fluidic circuit matching image_f0a1e5c7.png
 */
export function buildGroupeVisCircuit(
  roomNum: number,
  groupIndexInRoom: number,
  globalCircuitNumber: number
): RoomCircuit {
  const tag = `r${roomNum}_g${groupIndexInRoom}`;
  return {
    id: `cir_${tag}_${Math.random().toString(36).slice(2, 5)}`,
    circuitNumber: globalCircuitNumber,
    unitModel: 'RIN 1x1250S EL',
    titleAr: `المجموعة ${groupIndexInRoom} — ضاغط لولبي (Circuit ${globalCircuitNumber})`,
    titleFr: `Groupe à Vis ${groupIndexInRoom} (Circuit ${globalCircuitNumber})`,
    components: [
      // Band 1: Évaporateur -> Filtre d'aspiration -> Bouteille Tampon -> Compresseur à vis (+ HBPS/HPS) -> Séparateur d'huile -> Condenseur
      makeComponentNode('evaporator', `${tag}_evap`, undefined, 'top_suction_hp'),
      makeComponentNode('suction_filter', `${tag}_sf`, undefined, 'top_suction_hp'),
      makeComponentNode('buffer_tank', `${tag}_tampon`, undefined, 'top_suction_hp'),
      makeComponentNode('compressor', `${tag}_comp`, undefined, 'top_suction_hp'),
      makeComponentNode('hbps_hps', `${tag}_hbps`, undefined, 'top_suction_hp'),
      makeComponentNode('oil_separator', `${tag}_oilsep`, undefined, 'top_suction_hp'),
      makeComponentNode('condenser', `${tag}_cond`, undefined, 'top_suction_hp'),

      // Band 2: Oil Cooling Loop (Séparateur d'huile -> Refroidisseur d'huile FCO 1250 N AL -> Vanne -> Compresseur à vis)
      makeComponentNode(
        'oil_cooler',
        `${tag}_fco`,
        { ar: 'مبرد الزيت FCO', fr: "Refroidisseur d'huile (FCO)" },
        'oil_loop'
      ),
      makeComponentNode(
        'manual_valve',
        `${tag}_oilv`,
        { ar: 'صمام خط الزيت', fr: 'Vanne huile' },
        'oil_loop'
      ),

      // Band 3: Liquid Line, Economizer & Dual Expansion (Réservoir liquide -> Filtre déshydrateur -> Voyant -> Économiseur -> Détendeurs -> Évaporateur)
      makeComponentNode('liquid_receiver', `${tag}_rec`, undefined, 'bottom_liquid_econ'),
      makeComponentNode('filter_drier', `${tag}_drier`, undefined, 'bottom_liquid_econ'),
      makeComponentNode('sight_glass', `${tag}_voy`, undefined, 'bottom_liquid_econ'),
      makeComponentNode('economizer', `${tag}_econ`, undefined, 'bottom_liquid_econ'),
      makeComponentNode(
        'eev',
        `${tag}_det1`,
        { ar: 'صمام التمدد 1', fr: 'Détendeur 1' },
        'bottom_liquid_econ'
      ),
      makeComponentNode(
        'eev',
        `${tag}_det2`,
        { ar: 'صمام التمدد 2', fr: 'Détendeur 2' },
        'bottom_liquid_econ'
      ),
    ],
  };
}

function buildDefaultRoomEquipment(roomNum: number): RoomEquipmentItem[] {
  return [
    {
      id: `req_r${roomNum}_g1`,
      name: `Groupe à Vis 1 — RIN 1x1250S EL (Chambre ${roomNum})`,
      quantity: '1',
      status: 'working',
      notes: '',
    },
    {
      id: `req_r${roomNum}_g2`,
      name: `Groupe à Vis 2 — RIN 1x1250S EL (Chambre ${roomNum})`,
      quantity: '1',
      status: 'working',
      notes: '',
    },
    {
      id: `req_r${roomNum}_evap`,
      name: `Évaporateur Double Circuit (Chambre ${roomNum})`,
      quantity: '2',
      status: 'working',
      notes: '',
    },
  ];
}

export function createDefaultCoolingRooms(): RoomRecord[] {
  const now = new Date().toISOString();
  return [1, 2, 3, 4, 5].map((num) => {
    const c1 = (num - 1) * 2 + 1;
    const c2 = c1 + 1;
    return {
      id: `room_chambre_${num}`,
      name: `غرفة التبريد ${num} (Chambre ${num})`,
      number: String(num).padStart(2, '0'),
      floor: `Chambre ${num} — 2 Groupes à Vis`,
      status: 'operational',
      equipment: buildDefaultRoomEquipment(num),
      circuits: [
        buildGroupeVisCircuit(num, 1, c1),
        buildGroupeVisCircuit(num, 2, c2),
      ],
      schemaImage: '',
      notes: '',
      updatedAtIso: now,
    };
  });
}

export function getRoomFaultCount(room: RoomRecord): number {
  const eqFaults = room.equipment.filter((e) => e.status !== 'working').length;
  const circuitFaults = (room.circuits || []).reduce(
    (sum, cir) => sum + cir.components.filter((c) => c.status !== 'working').length,
    0
  );
  return eqFaults + circuitFaults;
}

export function getAllRoomsCircuitFaultCount(rooms: RoomRecord[]): number {
  return rooms.reduce((total, room) => total + getRoomFaultCount(room), 0);
}

export function loadRoomsFromStorage(): RoomRecord[] {
  if (typeof localStorage === 'undefined') return createDefaultCoolingRooms();
  try {
    const raw = localStorage.getItem(ROOMS_STORAGE_KEY);
    if (!raw) {
      const defaults = createDefaultCoolingRooms();
      localStorage.setItem(ROOMS_STORAGE_KEY, JSON.stringify(defaults));
      return defaults;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return createDefaultCoolingRooms();
    return parsed.filter(
      (item): item is RoomRecord =>
        Boolean(item && typeof item.id === 'string' && typeof item.name === 'string')
    );
  } catch {
    return createDefaultCoolingRooms();
  }
}

export function saveRoomsToStorage(rooms: RoomRecord[]): { ok: boolean; error?: string } {
  if (typeof localStorage === 'undefined') return { ok: true };
  try {
    localStorage.setItem(ROOMS_STORAGE_KEY, JSON.stringify(rooms));
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Storage quota exceeded. Try reducing schema image size.',
    };
  }
}

// Legacy compatibility exports (kept so any imports continue compiling cleanly)
export function createBranch(branchNumber: number, customSuffix?: string): CircuitBranch {
  const tag = customSuffix || String(branchNumber);
  return {
    id: `br_${Date.now()}_${branchNumber}`,
    nameAr: `غرفة ${tag}`,
    nameFr: `Chambre ${tag}`,
    components: [makeComponentNode('eev', `br_${branchNumber}_eev`)],
  };
}

export function createDefaultCircuitSystems(): CoolingCircuitSystem[] {
  return [];
}

export function loadCircuitSystemsFromStorage(): CoolingCircuitSystem[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(CIRCUITS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCircuitSystemsToStorage(
  systems: CoolingCircuitSystem[]
): { ok: boolean; error?: string } {
  if (typeof localStorage === 'undefined') return { ok: true };
  try {
    localStorage.setItem(CIRCUITS_STORAGE_KEY, JSON.stringify(systems));
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Storage error' };
  }
}

export function getCircuitSystemsFaultCount(systems: CoolingCircuitSystem[]): number {
  return systems.reduce((total, sys) => {
    const mainFaults = sys.mainLine.filter((n) => n.status !== 'working').length;
    const branchFaults = sys.branches.reduce(
      (bSum, br) => bSum + br.components.filter((n) => n.status !== 'working').length,
      0
    );
    return total + mainFaults + branchFaults;
  }, 0);
}
