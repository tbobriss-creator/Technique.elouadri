import React from 'react';
import { Globe, LogIn, LogOut, RefreshCw, ShieldAlert, ShieldCheck, Snowflake } from 'lucide-react';
import { Language } from '../types/models';
import { getT } from '../i18n/translations';
import { PWAInstallButton } from './PWAInstallButton';

interface AuthGateProps {
  mode: 'login' | 'unauthorized' | 'loading' | 'claim_manager';
  lang: Language;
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
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between p-4 sm:p-6">
      <div className="max-w-md w-full mx-auto flex items-center justify-between pt-2">
        <div className="flex items-center gap-2 text-slate-900 font-bold text-lg">
          <Snowflake className="w-6 h-6 text-sky-700" />
          <span>{t.appName}</span>
        </div>
        <div className="flex items-center gap-2">
          <PWAInstallButton lang={lang} />
          <button
            type="button"
            onClick={onToggleLang}
            className="min-h-[44px] px-3 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <Globe className="w-4 h-4" />
            <span>{t.langSwitch}</span>
          </button>
        </div>
      </div>

      <div className="max-w-md w-full mx-auto my-auto py-8">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
          {mode === 'loading' && (
            <div className="text-center py-8 space-y-3">
              <Snowflake className="w-10 h-10 text-sky-700 mx-auto animate-spin" />
              <p className="text-sm font-medium text-slate-600">
                {lang === 'fr' ? 'Chargement de l’espace de travail...' : 'جاري التحقق من الحساب ومزامنة البيانات...'}
              </p>
            </div>
          )}

          {mode === 'login' && (
            <>
              <div className="space-y-2">
                <h1 className="text-2xl font-bold text-slate-900 text-balance">{t.appSubtitle}</h1>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {lang === 'fr'
                    ? 'Connectez-vous avec votre compte Google professionnel ou personnel pour accéder aux fiches d’intervention, tâches et équipements.'
                    : 'سجّل الدخول بحساب Google الذي تريد استعماله للوصول إلى التدخلات الميدانية، المهام، وسجل المعدات.'}
                </p>
              </div>

              {authError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                  {authError}
                </div>
              )}

              <button
                type="button"
                onClick={onSignIn}
                className="w-full min-h-[52px] inline-flex items-center justify-center gap-3 rounded-xl bg-slate-900 text-white text-base font-semibold hover:bg-slate-800 active:scale-[0.99] transition-all"
              >
                <LogIn className="w-5 h-5" />
                <span>{t.signInGoogle}</span>
              </button>
            </>
          )}

          {mode === 'claim_manager' && (
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <h2 className="text-xl font-bold text-slate-900">{t.claimManagerTitle}</h2>
              <p className="text-sm text-slate-600 leading-relaxed">{t.claimManagerBody}</p>
              {userEmail && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700">
                  <span className="text-slate-500">{t.yourEmail}: </span>
                  <span className="font-mono-tabular font-semibold">{userEmail}</span>
                </div>
              )}
              {authError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                  {authError}
                </div>
              )}
              <div className="space-y-2.5">
                {onClaimManager && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={onClaimManager}
                    className="w-full min-h-[52px] inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 text-white text-sm font-bold hover:bg-slate-800 disabled:opacity-60"
                  >
                    <ShieldCheck className="w-5 h-5" />
                    <span>{busy ? t.saving : t.claimManagerBtn}</span>
                  </button>
                )}
                {onSwitchAccount && (
                  <button
                    type="button"
                    onClick={onSwitchAccount}
                    className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white text-slate-800 text-sm font-semibold hover:bg-slate-50"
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
              <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <h2 className="text-xl font-bold text-slate-900">{t.accessPendingTitle}</h2>
              <p className="text-sm text-slate-600 leading-relaxed">{t.accessPendingBody}</p>
              {userEmail && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700">
                  <span className="text-slate-500">{t.yourEmail}: </span>
                  <span className="font-mono-tabular font-semibold">{userEmail}</span>
                </div>
              )}
              <div className="space-y-2.5">
                {onSwitchAccount && (
                  <button
                    type="button"
                    onClick={onSwitchAccount}
                    className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>{t.switchGoogleAccount}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onSignOut}
                  className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white text-slate-800 text-sm font-semibold hover:bg-slate-50"
                >
                  <LogOut className="w-4 h-4" />
                  <span>{t.signOut}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <footer className="max-w-md w-full mx-auto text-center text-xs text-slate-500 pb-2">
        {t.appName} · {t.appSubtitle}
      </footer>
    </div>
  );
};
