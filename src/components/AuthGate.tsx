import React from 'react';
import {
  Globe,
  LogIn,
  LogOut,
  Moon,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { AppTheme } from '../hooks/useTheme';
import { Language } from '../types/models';
import { getT } from '../i18n/translations';
import { AppBackground } from './AppBackground';
import { PWAInstallButton } from './PWAInstallButton';

interface AuthGateProps {
  mode: 'login' | 'unauthorized' | 'loading' | 'claim_manager';
  lang: Language;
  theme: AppTheme;
  onToggleTheme: () => void;
  onToggleLang: () => void;
  onSignIn: () => void;
  onSwitchAccount?: () => void;
  onClaimManager?: () => void;
  onSignOut: () => void;
  userEmail?: string | null;
  authError?: string | null;
  busy?: boolean;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  mode,
  lang,
  theme,
  onToggleTheme,
  onToggleLang,
  onSignIn,
  onSwitchAccount,
  onClaimManager,
  onSignOut,
  userEmail,
  authError,
  busy,
}) => {
  const t = getT(lang);

  return (
    <div className="min-h-screen relative text-slate-950 dark:text-white flex flex-col justify-between p-4 sm:p-6 transition-colors">
      <AppBackground />
      <div className="relative z-10 max-w-md w-full mx-auto flex items-center justify-between gap-2 pt-2">
        <div className="flex items-center gap-2 px-2.5 py-1 rounded-xl bg-white/90 dark:bg-[#0e1b33]/90 border border-blue-200 dark:border-blue-800 text-slate-950 dark:text-white font-extrabold text-lg">
          <img
            src="/assets/aistudio/Compresseur_industriel_glac__en_3D_24434ba7.png"
            alt="FroidOps"
            className="w-9 h-9 rounded-lg object-contain bg-white border border-blue-200 dark:border-blue-700 p-0.5 shrink-0"
          />
          <span>{t.appName}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <PWAInstallButton lang={lang} compact />
          <button
            type="button"
            onClick={onToggleTheme}
            title={theme === 'dark' ? t.dayModeFull : t.nightModeFull}
            className="min-h-[40px] px-2.5 inline-flex items-center gap-1 rounded-xl border border-blue-200 dark:border-blue-700 bg-white/92 dark:bg-[#0e1b33]/92 text-xs font-extrabold text-slate-950 dark:text-white hover:bg-blue-50 dark:hover:bg-blue-950"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-blue-300" />
            ) : (
              <Moon className="w-4 h-4 text-blue-700" />
            )}
          </button>
          <button
            type="button"
            onClick={onToggleLang}
            className="min-h-[40px] px-3 inline-flex items-center gap-1.5 rounded-xl border border-blue-200 dark:border-blue-700 bg-white/92 dark:bg-[#0e1b33]/92 text-xs font-extrabold text-slate-950 dark:text-white hover:bg-blue-50 dark:hover:bg-blue-950 transition-colors"
          >
            <Globe className="w-4 h-4 text-blue-700 dark:text-blue-300" />
            <span>{t.langSwitch}</span>
          </button>
        </div>
      </div>

      <div className="relative z-10 max-w-md w-full mx-auto my-auto py-8">
        <div className="bg-white/92 dark:bg-[#0e1b33]/92 border border-blue-200 dark:border-blue-800 rounded-2xl p-6 sm:p-8 space-y-6 shadow-lg">
          {mode === 'loading' && (
            <div className="text-center py-8 space-y-3">
              <img
                src="/assets/aistudio/Compresseur_industriel_glac__en_3D_24434ba7.png"
                alt="FroidOps"
                className="w-16 h-16 mx-auto rounded-2xl object-contain bg-white border border-blue-200 dark:border-blue-700 p-1 animate-pulse"
              />
              <p className="text-sm font-bold text-slate-800 dark:text-blue-100">
                {lang === 'fr'
                  ? 'Chargement de l’espace de travail...'
                  : 'جاري التحقق من الحساب ومزامنة البيانات...'}
              </p>
            </div>
          )}

          {mode === 'login' && (
            <>
              <div className="flex items-center gap-3.5">
                <img
                  src="/assets/aistudio/Compresseur_industriel_glac__en_3D_24434ba7.png"
                  alt="FroidOps"
                  className="w-16 h-16 rounded-2xl object-contain bg-white border border-blue-200 dark:border-blue-700 p-1 shrink-0 shadow-xs"
                />
                <h1 className="text-xl sm:text-2xl font-extrabold text-slate-950 dark:text-white text-balance">
                  {t.appSubtitle}
                </h1>
              </div>
              <div className="space-y-2">
                <p className="text-sm font-semibold text-slate-700 dark:text-blue-200 leading-relaxed">
                  {lang === 'fr'
                    ? 'Connectez-vous avec votre compte Google professionnel ou personnel pour accéder aux fiches d’intervention, tâches et équipements.'
                    : 'سجّل الدخول بحساب Google الذي تريد استعماله للوصول إلى التدخلات الميدانية، المهام، وسجل المعدات.'}
                </p>
              </div>

              {authError && (
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs font-bold text-red-700 dark:text-red-300">
                  {authError}
                </div>
              )}

              <button
                type="button"
                onClick={onSignIn}
                className="w-full min-h-[54px] inline-flex items-center justify-center gap-3 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-base font-extrabold active:scale-[0.99] transition-all"
              >
                <LogIn className="w-5 h-5" />
                <span>{t.signInGoogle}</span>
              </button>
            </>
          )}

          {mode === 'claim_manager' && (
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-xl bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 flex items-center justify-center">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <h2 className="text-xl font-extrabold text-slate-950 dark:text-white">
                {t.claimManagerTitle}
              </h2>
              <p className="text-sm font-medium text-slate-700 dark:text-blue-200 leading-relaxed">
                {t.claimManagerBody}
              </p>
              {userEmail && (
                <div className="p-3 rounded-xl bg-blue-50 dark:bg-[#071121] border border-blue-200 dark:border-blue-800 text-xs text-slate-900 dark:text-white">
                  <span className="font-bold text-blue-700 dark:text-blue-300">{t.yourEmail}: </span>
                  <span className="font-mono-tabular font-bold">{userEmail}</span>
                </div>
              )}
              {authError && (
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs font-bold text-red-700 dark:text-red-300">
                  {authError}
                </div>
              )}
              <div className="space-y-2.5">
                {onClaimManager && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={onClaimManager}
                    className="w-full min-h-[52px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 text-white text-sm font-extrabold disabled:opacity-60"
                  >
                    <ShieldCheck className="w-5 h-5" />
                    <span>{busy ? t.saving : t.claimManagerBtn}</span>
                  </button>
                )}
                {onSwitchAccount && (
                  <button
                    type="button"
                    onClick={onSwitchAccount}
                    className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-blue-300 dark:border-blue-700 bg-white dark:bg-[#071121] text-slate-950 dark:text-white text-sm font-extrabold hover:bg-blue-50 dark:hover:bg-blue-950"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>{t.switchGoogleAccount}</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {mode === 'unauthorized' && (
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 flex items-center justify-center">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <h2 className="text-xl font-extrabold text-slate-950 dark:text-white">
                {t.accessPendingTitle}
              </h2>
              <p className="text-sm font-medium text-slate-700 dark:text-blue-200 leading-relaxed">
                {t.accessPendingBody}
              </p>
              {userEmail && (
                <div className="p-3 rounded-xl bg-blue-50 dark:bg-[#071121] border border-blue-200 dark:border-blue-800 text-xs text-slate-900 dark:text-white">
                  <span className="font-bold text-blue-700 dark:text-blue-300">{t.yourEmail}: </span>
                  <span className="font-mono-tabular font-bold">{userEmail}</span>
                </div>
              )}
              <div className="space-y-2.5">
                {onSwitchAccount && (
                  <button
                    type="button"
                    onClick={onSwitchAccount}
                    className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 text-white text-sm font-extrabold"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>{t.switchGoogleAccount}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onSignOut}
                  className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-blue-300 dark:border-blue-700 bg-white dark:bg-[#071121] text-slate-950 dark:text-white text-sm font-extrabold hover:bg-blue-50 dark:hover:bg-blue-950"
                >
                  <LogOut className="w-4 h-4" />
                  <span>{t.signOut}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <footer className="relative z-10 max-w-md w-full mx-auto text-center text-xs font-bold text-slate-950 dark:text-blue-100 bg-white/85 dark:bg-[#0e1b33]/85 px-3 py-1.5 rounded-xl border border-blue-200 dark:border-blue-800">
        {t.appName} · {t.appSubtitle}
      </footer>
    </div>
  );
};
