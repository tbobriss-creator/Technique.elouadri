import React from 'react';
import { CircuitComponentKind } from '../types/models';

interface CircuitComponentIconProps {
  kind: CircuitComponentKind;
  className?: string;
}

export const CircuitComponentIcon: React.FC<CircuitComponentIconProps> = ({
  kind,
  className = 'w-8 h-8',
}) => {
  switch (kind) {
    case 'compressor':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <circle cx="18" cy="18" r="11" stroke="currentColor" strokeWidth="2.2" />
          <path d="M13 13l5 10 5-10" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M3 18h4M29 18h4" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'hbps_hps':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <rect x="6" y="7" width="11" height="10" rx="2" stroke="currentColor" strokeWidth="2" />
          <rect x="19" y="7" width="11" height="10" rx="2" stroke="currentColor" strokeWidth="2" />
          <path d="M11.5 17v9M24.5 17v9M8 26h20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <circle cx="11.5" cy="12" r="1.6" fill="currentColor" />
          <circle cx="24.5" cy="12" r="1.6" fill="currentColor" />
        </svg>
      );
    case 'oil_separator':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <rect x="10" y="6" width="16" height="22" rx="6" stroke="currentColor" strokeWidth="2.2" />
          <path d="M5 13h5M26 13h5M18 3v3M18 28v5M14 33h8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <path d="M14 21c1.5-2 6.5-2 8 0" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'oil_cooler':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <rect x="7" y="7" width="22" height="22" rx="2.5" stroke="currentColor" strokeWidth="2.2" />
          <path d="M7 7l22 22M29 7L7 29" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <path d="M3 18h4M29 18h4" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'condenser':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <rect x="5" y="9" width="12" height="18" rx="2" stroke="currentColor" strokeWidth="2" />
          <rect x="19" y="9" width="12" height="18" rx="2" stroke="currentColor" strokeWidth="2" />
          <path d="M5 9l12 18M17 9L5 27M19 9l12 18M31 9L19 27" stroke="currentColor" strokeWidth="1.6" />
          <path d="M11 5v4M25 5v4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'liquid_receiver':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <rect x="11" y="7" width="14" height="22" rx="5" stroke="currentColor" strokeWidth="2.2" />
          <path d="M18 4v3M13 29l-2 4M23 29l2 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <path d="M14 21h8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeDasharray="2 2" />
        </svg>
      );
    case 'filter_drier':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <rect x="11" y="7" width="14" height="22" rx="3" stroke="currentColor" strokeWidth="2.2" />
          <path d="M18 3v4M18 29v4M14 14h8M14 22h8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <circle cx="18" cy="18" r="1.5" fill="currentColor" />
        </svg>
      );
    case 'sight_glass':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <circle cx="18" cy="18" r="7" stroke="currentColor" strokeWidth="2.2" />
          <circle cx="18" cy="18" r="3" stroke="currentColor" strokeWidth="1.8" />
          <path d="M4 18h7M25 18h7" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'economizer':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <rect x="8" y="8" width="20" height="20" rx="2.5" stroke="currentColor" strokeWidth="2.2" />
          <path d="M8 14h20M8 22h20" stroke="currentColor" strokeWidth="1.8" />
          <path d="M13 10l4 4-4 4M23 18l-4 4 4 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'eev':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <rect x="13" y="5" width="10" height="7" rx="2" stroke="currentColor" strokeWidth="2" />
          <path d="M18 12v5M10 17l8 5-8 5V17Zm16 0-8 5 8 5V17Z" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M5 22h5M26 22h5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'evaporator':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <rect x="8" y="6" width="20" height="24" rx="3" stroke="currentColor" strokeWidth="2.2" />
          <path
            d="M13 10c2 2-2 4 0 6s-2 4 0 6 2 4 0 4M23 10c2 2-2 4 0 6s-2 4 0 6 2 4 0 4"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'suction_filter':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <path d="M11 8h14l-3 20h-8L11 8Z" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M4 14h7M25 14h7M15 15h6M15.5 20h5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'buffer_tank':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <rect x="10" y="7" width="16" height="22" rx="6" stroke="currentColor" strokeWidth="2.2" />
          <path d="M14 7v13c0 2.2 8 2.2 8 0V7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <path d="M6 12h4M26 12h4" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'pressure_sensor':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <circle cx="18" cy="15" r="8" stroke="currentColor" strokeWidth="2.2" />
          <path d="M18 15l4-4M18 23v8" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="18" cy="15" r="1.5" fill="currentColor" />
        </svg>
      );
    case 'manual_valve':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <path d="M11 8h14M18 8v9" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M8 17l10 5-10 5V17Zm20 0-10 5 10 5V17Z" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M4 22h4M28 22h4" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <rect x="8" y="8" width="20" height="20" rx="5" stroke="currentColor" strokeWidth="2.2" />
          <circle cx="18" cy="18" r="4" stroke="currentColor" strokeWidth="2.2" />
        </svg>
      );
  }
};
