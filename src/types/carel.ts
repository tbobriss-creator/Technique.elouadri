/**
 * CAREL Boss Mini — Phase 2 Read-Only Integration Contract
 *
 * Intentionally NOT connected yet. Workers never access CAREL telemetry or configuration.
 * This contract prepares the data structures for a future read-only adapter
 * (measurements, alarms, trends, unit states) once Phase 1 field tracking is complete.
 */

export type CarelIntegrationStage = 'not_connected_phase_2';

export interface CarelReadOnlyMeasurement {
  pointId: string;
  label: string;
  value: number;
  unit: string;
  recordedAtIso: string;
}

export interface CarelReadOnlyAlarm {
  alarmCode: string;
  unitName: string;
  severity: 'warning' | 'critical';
  message: string;
  activeSinceIso: string;
}

export interface CarelReadOnlyTrendPoint {
  timestampIso: string;
  pointId: string;
  value: number;
}

export interface CarelReadOnlyUnitStatus {
  unitId: string;
  unitName: string;
  online: boolean;
  operatingMode: string;
  setpoint?: number;
  setpointUnit?: string;
}

export interface CarelReadOnlyAdapter {
  readonly stage: CarelIntegrationStage;
  readonly isConnected: false;
  readonly readOnly: true;
  fetchUnitStatuses?: () => Promise<CarelReadOnlyUnitStatus[]>;
  fetchMeasurements?: (unitId: string) => Promise<CarelReadOnlyMeasurement[]>;
  fetchActiveAlarms?: () => Promise<CarelReadOnlyAlarm[]>;
  fetchTrends?: (unitId: string, fromIso: string, toIso: string) => Promise<CarelReadOnlyTrendPoint[]>;
}
