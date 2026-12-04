import React, { useState } from 'react';
import { CheckCircle2, Download, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Language } from '../types/models';
import { getT } from '../i18n/translations';

interface PWAInstallModalProps {
  lang: Language;
  isOpen: boolean;
  onClose: () => void;
}

export const PWAInstallModal: React.FC<PWAInstallModalProps> = ({ lang, isOpen, onClose }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const t = getT(lang);

  if (!isOpen) return null;

  const isAndroid =
    typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent || '');

  const handleInstallNow = async () => {
    const accepted = await install();
    if (accepted) {
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs sm:p-4">
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#0e1b33] border border-blue-200 dark:border-blue-800 p-6 space-y-4 shadow-xl">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <img
              src="/assets/aistudio/Compresseur_industriel_glac__en_3D_24434ba7.png"
              alt="FroidOps"
              className="w-11 h-11 rounded-xl object-contain bg-white border border-blue-200 dark:border-blue-700 p-0.5 shrink-0"
            />
            <h3 className="text-lg font-extrabold text-slate-950 dark:text-white">
              {t.installModalTitle}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 dark:text-blue-200 hover:bg-blue-50 dark:hover:bg-blue-900/50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {isInstalled ? (
          <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 flex items-center gap-3">
            <CheckCircle2 className="w-6 h-6 text-blue-700 dark:text-blue-300 shrink-0" />
            <p className="text-sm font-bold text-slate-950 dark:text-white">
              {t.installAlreadyInstalled}
            </p>
          </div>
        ) : isInstallable ? (
          <div className="space-y-4">
            <p className="text-sm font-semibold text-slate-800 dark:text-blue-100 leading-relaxed">
              {t.installReadyHint}
            </p>
            <button
              type="button"
              onClick={handleInstallNow}
              className="w-full min-h-[52px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-base font-extrabold transition-colors"
            >
              <Download className="w-5 h-5" />
              <span>{t.installApp}</span>
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 space-y-2.5 text-sm font-semibold text-slate-900 dark:text-white leading-relaxed">
              {isIOS ? (
                <p>{t.installManualIOS}</p>
              ) : isAndroid ? (
                <p>{t.installManualAndroid}</p>
              ) : (
                <>
                  <p>{t.installManualDesktop}</p>
                  <p className="text-xs font-medium text-slate-700 dark:text-blue-200 border-t border-blue-200 dark:border-blue-800 pt-2">
                    {t.installManualAndroid}
                  </p>
                  <p className="text-xs font-medium text-slate-700 dark:text-blue-200">
                    {t.installManualIOS}
                  </p>
                </>
              )}
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[48px] rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-blue-950/40 text-slate-950 dark:text-white text-sm font-bold hover:bg-blue-50 dark:hover:bg-blue-900/40"
        >
          {t.close}
        </button>
      </div>
    </div>
  );
};

interface PWAInstallButtonProps {
  lang: Language;
  compact?: boolean;
  onTrigger?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  lang,
  compact = false,
  onTrigger,
}) => {
  const { isInstallable, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const t = getT(lang);

  const handleClick = async () => {
    if (isInstallable) {
      const ok = await install();
      if (ok) return;
    }
    if (onTrigger) {
      onTrigger();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="min-h-[36px] px-2.5 inline-flex items-center gap-1 rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-extrabold transition-colors whitespace-nowrap shrink-0"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span className={compact ? 'hidden sm:inline' : ''}>{t.installApp}</span>
        {compact && <span className="sm:hidden">{t.installAppShort}</span>}
      </button>

      {!onTrigger && (
        <PWAInstallModal lang={lang} isOpen={showGuide} onClose={() => setShowGuide(false)} />
      )}
    </>
  );
};
