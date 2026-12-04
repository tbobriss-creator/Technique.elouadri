import React from 'react';

export const AppBackground: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden select-none no-print"
    >
      {/* Mobile background (Portrait) — crisp & sharp, zero blur */}
      <img
        src="/assets/aistudio/Salle_des_machines_bleue_futuriste_31f4dfab.png"
        alt=""
        className="w-full h-full object-cover object-center md:hidden"
      />
      {/* Desktop / PC background (Landscape) — crisp & sharp, zero blur */}
      <img
        src="/assets/aistudio/Salle_des_machines_industrielle_bleu_m_tallique_6b56e763.png"
        alt=""
        className="hidden md:block w-full h-full object-cover object-center"
      />
      {/* Subtle dark-mode contrast tint only; light mode stays 100% crisp & unblurred */}
      <div className="absolute inset-0 bg-transparent dark:bg-[#040b18]/35 transition-colors" />
    </div>
  );
};
