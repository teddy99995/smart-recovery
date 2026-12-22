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
      <div className="space-y-2 pt-3 mt-3 border-t border-white/10">
        <div className="text-[11px] font-bold tracking-wider text-white/40 px-2 uppercase">
          三系統快速切換
        </div>
        {currentApp !== 'recovery' && (
          <a
            href={recoveryUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full text-left px-4 py-3 rounded-xl text-[14px] font-bold flex items-center gap-3 transition-colors bg-white/5 text-white hover:bg-white/10 border border-white/10"
          >
            <Calendar size={18} /> 預約戰情室
          </a>
        )}
        <a
          href={medicalUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full text-left px-4 py-3 rounded-xl text-[14px] font-bold flex items-center gap-3 transition-colors bg-[#151b2b] text-[#e2bba9] hover:bg-[#202942] border border-[#e2bba9]/30 shadow-sm"
        >
          <Activity size={18} /> 開啟專屬評估戰情室
        </a>
        {isBossOrAdmin && (
          <a
            href={ledgerUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full text-left px-4 py-3 rounded-xl text-[14px] font-bold flex items-center gap-3 transition-colors bg-[#e3b5a1]/15 text-[#e3b5a1] hover:bg-[#e3b5a1]/25 border border-[#e3b5a1]/30"
          >
            <DollarSign size={18} /> 財務大腦 (Boss Ledger)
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
          className="bg-[#12182c] text-white hover:bg-[#202942] border border-white/20 font-bold py-2 sm:py-2.5 px-3 sm:px-4 rounded-full shadow-md flex items-center gap-1.5 sm:gap-2 transition-all active:scale-95 text-xs sm:text-sm whitespace-nowrap"
        >
          <Calendar size={16} className="sm:w-[18px] sm:h-[18px] shrink-0" />
          預約戰情室
        </a>
      )}

      <a
        href={medicalUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="bg-[#151b2b] text-[#e2bba9] hover:bg-[#202942] border border-[#e2bba9]/30 font-bold py-2 sm:py-2.5 px-3 sm:px-4 rounded-full shadow-md flex items-center gap-1.5 sm:gap-2 transition-all active:scale-95 text-xs sm:text-sm whitespace-nowrap"
      >
        <Activity size={16} className="sm:w-[18px] sm:h-[18px] shrink-0" />
        開啟專屬評估戰情室
      </a>

      {isBossOrAdmin && (
        <a
          href={ledgerUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="bg-amber-400 hover:bg-amber-300 text-[#192039] font-black py-2 sm:py-2.5 px-3 sm:px-4 rounded-full shadow-md flex items-center gap-1.5 sm:gap-2 transition-all active:scale-95 text-xs sm:text-sm whitespace-nowrap"
        >
          <DollarSign size={16} className="sm:w-[18px] sm:h-[18px] shrink-0" />
          財務大腦
        </a>
      )}
    </div>
  );
}
