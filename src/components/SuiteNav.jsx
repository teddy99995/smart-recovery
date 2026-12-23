import { Activity, Calendar, DollarSign } from 'lucide-react';
import { SUITE_URLS, normalizeContact } from '../utils/shared';

export default function SuiteNav({
  currentUser,
  currentApp = 'recovery',
  targetPhone = '',
  selectedMonth = '',
  variant = 'floating'
}) {
  if (!currentUser) return null;

  const isBossOrAdmin = currentUser.role === 'admin' || currentUser.id === 'ted';
  const normPhone = normalizeContact(targetPhone || '');

  const medicalUrl = `${SUITE_URLS.medical}/?autoLogin=${encodeURIComponent(currentUser.id)}${
    normPhone ? `&phone=${encodeURIComponent(normPhone)}` : ''
  }`;

  const ledgerUrl = `${SUITE_URLS.ledger}/?autoLogin=${encodeURIComponent(currentUser.id)}${
    selectedMonth ? `&month=${encodeURIComponent(selectedMonth)}` : ''
  }`;

  const recoveryUrl = `${SUITE_URLS.recovery}/?autoLogin=${encodeURIComponent(currentUser.id)}`;

  if (variant === 'sidebar') {
    return (
      <div className="space-y-2 pt-4 mt-4 border-t border-white/10">
        <div className="text-[11px] font-bold tracking-[0.14em] text-white/40 px-2 uppercase">
          三系統快速切換
        </div>
        {currentApp !== 'recovery' && (
          <a
            href={recoveryUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full text-left px-4 py-2.5 rounded-xl text-[13px] font-bold flex items-center gap-3 transition-all duration-200 bg-white/[0.06] text-white/90 hover:bg-white/[0.12] border border-white/10 shadow-sm"
          >
            <Calendar size={17} className="shrink-0" /> 預約戰情室
          </a>
        )}
        <a
          href={medicalUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full text-left px-4 py-2.5 rounded-xl text-[13px] font-bold flex items-center gap-3 transition-all duration-200 bg-white/[0.06] text-[#e3b5a1] hover:bg-white/[0.12] border border-[#e3b5a1]/25 shadow-sm"
        >
          <Activity size={17} className="shrink-0" /> 開啟專屬評估戰情室
        </a>
        {isBossOrAdmin && (
          <a
            href={ledgerUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full text-left px-4 py-2.5 rounded-xl text-[13px] font-bold flex items-center gap-3 transition-all duration-200 bg-[#e3b5a1]/15 text-[#e3b5a1] hover:bg-[#e3b5a1]/25 border border-[#e3b5a1]/30 shadow-sm"
          >
            <DollarSign size={17} className="shrink-0" /> 財務大腦 (Boss Ledger)
          </a>
        )}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
      {currentApp !== 'recovery' && (
        <a
          href={recoveryUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="bg-[#151b2b]/90 backdrop-blur-md text-white/90 hover:bg-[#202942] border border-white/15 font-bold py-2 sm:py-2.5 px-3.5 sm:px-4 rounded-full shadow-[0_4px_16px_-4px_rgba(0,0,0,0.35)] flex items-center gap-1.5 sm:gap-2 transition-all duration-200 active:scale-[0.98] text-xs sm:text-sm whitespace-nowrap"
        >
          <Calendar size={15} className="sm:w-[17px] sm:h-[17px] shrink-0" />
          預約戰情室
        </a>
      )}

      <a
        href={medicalUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="bg-[#151b2b]/90 backdrop-blur-md text-[#e3b5a1] hover:bg-[#202942] border border-[#e3b5a1]/30 font-bold py-2 sm:py-2.5 px-3 sm:px-4 rounded-full shadow-[0_4px_16px_-4px_rgba(0,0,0,0.35)] flex items-center gap-1.5 sm:gap-2 transition-all duration-200 active:scale-[0.98] text-xs sm:text-sm whitespace-nowrap"
      >
        <Activity size={15} className="sm:w-[17px] sm:h-[17px] shrink-0" />
        <span className="sm:hidden">調理紀錄</span>
        <span className="hidden sm:inline">調理紀錄系統</span>
      </a>

      {isBossOrAdmin && (
        <a
          href={ledgerUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="bg-[#e3b5a1] hover:bg-[#d9a690] text-[#192039] border border-[#e3b5a1]/40 font-extrabold py-2 sm:py-2.5 px-3 sm:px-4 rounded-full shadow-[0_4px_16px_-4px_rgba(0,0,0,0.35)] flex items-center gap-1.5 sm:gap-2 transition-all duration-200 active:scale-[0.98] text-xs sm:text-sm whitespace-nowrap"
        >
          <DollarSign size={15} className="sm:w-[17px] sm:h-[17px] shrink-0" />
          財務大腦
        </a>
      )}
    </div>
  );
}
