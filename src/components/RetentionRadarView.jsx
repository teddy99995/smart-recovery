import { useMemo, useState } from 'react';
import {
  Radar, Ticket, Clock, Copy, Check, DollarSign, Activity,
  CalendarPlus, Search, Flame, Leaf, Sparkles, Cake, Phone
} from 'lucide-react';
import {
  SUITE_URLS,
  normalizeContact,
  canonicalContactId,
  formatClientContactDisplay,
  getContactTypeMeta,
  buildPrimaryAdvisorByPhone,
  getLocalDateStr,
  copyToClipboard
} from '../utils/shared';
import { db } from '../config/firebase';
import { openWithSso } from '../utils/sso';

const parseLocalDate = (dateStr) => {
  if (!dateStr || typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(dateStr)) return null;
  const [y, m, d] = dateStr.substring(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
};

const calcDaysBetween = (earlierStr, laterStr) => {
  const d1 = parseLocalDate(earlierStr);
  const d2 = parseLocalDate(laterStr);
  if (!d1 || !d2) return 0;
  return Math.floor((d2.getTime() - d1.getTime()) / (1000 * 60 * 60 * 24));
};

export default function RetentionRadarView({
  currentUser,
  isBossOrAdmin,
  teamMembers,
  appointments,
  customers,
  customerMemos,
  onOpenPos,
  onOpenRebook
}) {
  const [advisorFilter, setAdvisorFilter] = useState('all');
  const [sectionFilter, setSectionFilter] = useState('all');
  const [searchKeyword, setSearchKeyword] = useState('');
  const [copiedKey, setCopiedKey] = useState('');

  const todayStr = getLocalDateStr();
  const bookableAdvisors = useMemo(
    () => (teamMembers || []).filter((m) => m.role !== 'staff'),
    [teamMembers]
  );

  const handleCopyMessage = async (key, text) => {
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedKey(key);
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? '' : prev));
      }, 2200);
    }
  };

  const {
    lowBalanceList,
    urgentLowBalanceCount,
    overdueList,
    activeOverdueCount,
    maintenanceOverdueCount,
    birthdayList
  } = useMemo(() => {
    const targetAdvisorId = isBossOrAdmin
      ? advisorFilter === 'all' || advisorFilter === 'unassigned'
        ? null
        : advisorFilter
      : currentUser?.id || null;

    const currentMonthNum = Number(todayStr.slice(5, 7));
    const currentDayNum = Number(todayStr.slice(8, 10));

    const primaryAdvisorByPhone = buildPrimaryAdvisorByPhone(
      customers,
      appointments,
      teamMembers
    );

    // Normalize customerMemos by canonical contact ID
    const memoByPhone = {};
    Object.entries(customerMemos || {}).forEach(([key, data]) => {
      const norm = canonicalContactId(key);
      if (norm) memoByPhone[norm] = data;
    });

    // Normalize customers by canonical contact ID
    const customerByPhone = {};
    (customers || []).forEach((c) => {
      const k1 = canonicalContactId(c.phone || '');
      const k2 = canonicalContactId(c.id || '');
      if (k1) customerByPhone[k1] = c;
      if (k2 && !customerByPhone[k2]) customerByPhone[k2] = c;
    });

    // Group appointments by canonical contact ID
    const apptsByPhone = {};
    (appointments || []).forEach((appt) => {
      const norm = canonicalContactId(appt.phone || '');
      if (!norm) return;
      if (!apptsByPhone[norm]) apptsByPhone[norm] = [];
      apptsByPhone[norm].push(appt);
    });

    // Helper: check whether customer belongs to selected primary advisor scope
    const matchesAdvisorScope = (normPhone, custObj) => {
      if (isBossOrAdmin && advisorFilter === 'unassigned') {
        return !primaryAdvisorByPhone[normPhone]?.id;
      }
      if (!targetAdvisorId) return true;
      const primaryId = primaryAdvisorByPhone[normPhone]?.id || '';
      if (primaryId) return primaryId === targetAdvisorId;
      const list = apptsByPhone[normPhone] || [];
      if (list.some((a) => a.advisorId === targetAdvisorId)) return true;
      if (custObj?.advisorId === targetAdvisorId) return true;
      return false;
    };

    const getLastVisitInfo = (normPhone, custObj) => {
      const list = apptsByPhone[normPhone] || [];
      const pastValid = list
        .filter((a) => a.date && a.status !== '已取消' && (a.status === '已完成' || a.date < todayStr))
        .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      if (pastValid.length > 0) {
        return {
          lastVisitDate: pastValid[0].date,
          lastService: pastValid[0].serviceType || '',
          lastAdvisorId: pastValid[0].advisorId || '',
          lastAdvisorName: pastValid[0].advisorName || ''
        };
      }
      // Fallback to packageLogs if available
      const logs = Array.isArray(custObj?.packageLogs) ? custObj.packageLogs : [];
      const datedLogs = logs.filter((l) => l?.date).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      if (datedLogs.length > 0) {
        return {
          lastVisitDate: datedLogs[0].date,
          lastService: datedLogs[0].serviceType || '',
          lastAdvisorId: '',
          lastAdvisorName: datedLogs[0].advisorName || ''
        };
      }
      return { lastVisitDate: '', lastService: '', lastAdvisorId: '', lastAdvisorName: '' };
    };

    // 1. 續約黃金名單 (Low Package Balance: totalSessions > 0 && remainingSessions <= 2)
    const lowBalance = [];
    const seenLowPhones = new Set();
    (customers || []).forEach((c) => {
      const total = Number(c.totalSessions) || 0;
      const remaining = Number(c.remainingSessions ?? 0);
      if (total <= 0 || remaining > 2) return;

      const normPhone = canonicalContactId(c.phone || c.id || '');
      if (!normPhone || seenLowPhones.has(normPhone)) return;
      if (!matchesAdvisorScope(normPhone, c)) return;

      const memo = memoByPhone[normPhone];
      if (memo?.text && memo.text.includes('【黑名單】')) return;

      seenLowPhones.add(normPhone);
      const visitInfo = getLastVisitInfo(normPhone, c);
      const primaryAdv = primaryAdvisorByPhone[normPhone];
      lowBalance.push({
        phone: normPhone,
        name: c.name || (apptsByPhone[normPhone]?.[0]?.name) || '未命名客戶',
        totalSessions: total,
        remainingSessions: remaining,
        lastVisitDate: visitInfo.lastVisitDate,
        lastAdvisorName: visitInfo.lastAdvisorName,
        primaryAdvisorId: primaryAdv?.id || '',
        primaryAdvisorName: primaryAdv?.name || '',
        guardianName: String(c.guardianName || '').trim(),
        guardianPhone: normalizeContact(c.guardianPhone || '')
      });
    });

    lowBalance.sort((a, b) => {
      if (a.remainingSessions !== b.remainingSessions) return a.remainingSessions - b.remainingSessions;
      return (b.lastVisitDate || '').localeCompare(a.lastVisitDate || '');
    });
    const urgentLow = lowBalance.filter((x) => x.remainingSessions <= 1).length;

    // 2. 流失預警名單 (Overdue Follow-up)
    const overdue = [];
    let activeCount = 0;
    let maintCount = 0;

    Object.entries(apptsByPhone).forEach(([normPhone, list]) => {
      const custObj = customerByPhone[normPhone];
      if (!matchesAdvisorScope(normPhone, custObj)) return;

      const memo = memoByPhone[normPhone];
      if (memo?.text && memo.text.includes('【黑名單】')) return;

      // Exclude anyone who has an upcoming appointment (date >= today && status !== '已取消')
      const hasUpcoming = list.some(
        (a) => a.date && a.date >= todayStr && a.status !== '已取消'
      );
      if (hasUpcoming) return;

      // Latest completed or confirmed past visit
      const pastVisits = list
        .filter(
          (a) =>
            a.date &&
            a.date < todayStr &&
            a.status !== '已取消' &&
            (a.status === '已完成' || a.status === 'confirmed' || a.status === '已報到' || !a.status)
        )
        .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

      if (pastVisits.length === 0) return;

      const latest = pastVisits[0];
      const daysSince = calcDaysBetween(latest.date, todayStr);
      const phase = memo?.status === 'maintenance' ? 'maintenance' : 'active';
      const threshold = phase === 'active' ? 14 : 45;

      if (daysSince < threshold) return;

      if (phase === 'active') activeCount += 1;
      else maintCount += 1;

      const primaryAdv = primaryAdvisorByPhone[normPhone];
      overdue.push({
        phone: normPhone,
        name: custObj?.name || latest.name || '未命名客戶',
        phase,
        daysSince,
        lastVisitDate: latest.date,
        lastService: latest.serviceType || '',
        lastAdvisorId: latest.advisorId || '',
        lastAdvisorName: latest.advisorName || '',
        primaryAdvisorId: primaryAdv?.id || '',
        primaryAdvisorName: primaryAdv?.name || '',
        guardianName: String(custObj?.guardianName || latest.guardianName || '').trim(),
        guardianPhone: normalizeContact(custObj?.guardianPhone || latest.guardianPhone || ''),
        remainingSessions: Number(custObj?.remainingSessions) || 0
      });
    });

    overdue.sort((a, b) => {
      if (a.phase !== b.phase) return a.phase === 'active' ? -1 : 1;
      return b.daysSince - a.daysSince;
    });

    // 3. 本月壽星貴賓名單
    const birthdays = [];
    const seenBirthdayPhones = new Set();
    (customers || []).forEach((c) => {
      const rawBday = String(c.birthday || '').trim();
      const match = rawBday.match(/^\d{4}[-/](\d{1,2})[-/](\d{1,2})/);
      if (!match) return;
      const bMonth = Number(match[1]);
      const bDay = Number(match[2]);
      if (bMonth !== currentMonthNum) return;

      const normPhone = canonicalContactId(c.phone || c.id || '');
      if (!normPhone || seenBirthdayPhones.has(normPhone)) return;
      if (!matchesAdvisorScope(normPhone, c)) return;

      const memo = memoByPhone[normPhone];
      if (memo?.text && memo.text.includes('【黑名單】')) return;

      seenBirthdayPhones.add(normPhone);
      const visitInfo = getLastVisitInfo(normPhone, c);
      const primaryAdv = primaryAdvisorByPhone[normPhone];
      birthdays.push({
        phone: normPhone,
        name: c.name || (apptsByPhone[normPhone]?.[0]?.name) || '未命名客戶',
        birthDay: bDay,
        birthMonthDay: `${String(bMonth).padStart(2, '0')}/${String(bDay).padStart(2, '0')}`,
        daysUntil: bDay - currentDayNum,
        lastVisitDate: visitInfo.lastVisitDate,
        lastService: visitInfo.lastService,
        lastAdvisorId: visitInfo.lastAdvisorId,
        lastAdvisorName: visitInfo.lastAdvisorName,
        primaryAdvisorId: primaryAdv?.id || '',
        primaryAdvisorName: primaryAdv?.name || '',
        guardianName: String(c.guardianName || '').trim(),
        guardianPhone: normalizeContact(c.guardianPhone || '')
      });
    });

    birthdays.sort((a, b) => {
      const aUp = a.daysUntil >= 0;
      const bUp = b.daysUntil >= 0;
      if (aUp !== bUp) return aUp ? -1 : 1;
      return aUp ? a.daysUntil - b.daysUntil : b.daysUntil - a.daysUntil;
    });

    return {
      lowBalanceList: lowBalance,
      urgentLowBalanceCount: urgentLow,
      overdueList: overdue,
      activeOverdueCount: activeCount,
      maintenanceOverdueCount: maintCount,
      birthdayList: birthdays
    };
  }, [appointments, customers, customerMemos, teamMembers, isBossOrAdmin, advisorFilter, currentUser, todayStr]);

  const matchesKeyword = (item, kw) => {
    if (!kw) return true;
    const canonKw = canonicalContactId(kw).toLowerCase();
    return (
      item.name.toLowerCase().includes(kw) ||
      item.phone.toLowerCase().includes(canonKw) ||
      formatClientContactDisplay(item.phone).toLowerCase().includes(kw) ||
      (item.primaryAdvisorName || '').toLowerCase().includes(kw) ||
      (item.guardianName || '').toLowerCase().includes(kw) ||
      (item.guardianPhone || '').toLowerCase().includes(kw.replace(/\D/g, '') || '__none__')
    );
  };

  const keyword = searchKeyword.trim().toLowerCase();
  const filteredLowBalance = useMemo(
    () => (keyword ? lowBalanceList.filter((item) => matchesKeyword(item, keyword)) : lowBalanceList),
    [lowBalanceList, keyword]
  );

  const filteredOverdue = useMemo(
    () => (keyword ? overdueList.filter((item) => matchesKeyword(item, keyword)) : overdueList),
    [overdueList, keyword]
  );

  const filteredBirthdays = useMemo(
    () => (keyword ? birthdayList.filter((item) => matchesKeyword(item, keyword)) : birthdayList),
    [birthdayList, keyword]
  );

  const openMedicalForPhone = (phone) =>
    openWithSso(db, {
      targetBaseUrl: SUITE_URLS.medical,
      user: currentUser,
      params: { phone: canonicalContactId(phone) }
    });

  const buildRenewalMessage = (item) =>
    `您好 ${item.name}！我是智理運動恢復的顧問～關心一下您最近身體恢復的狀況如何？🌿 提醒您目前的專屬套票剩下 ${item.remainingSessions} 堂囉，近期如果有想安排保養或了解續約優惠方案，隨時都可以跟我說，我再幫您優先保留時段！`;

  const buildFollowupMessage = (item) =>
    item.phase === 'active'
      ? `您好 ${item.name}！距離上次（${item.lastVisitDate}）來智理調理已經過了 ${item.daysSince} 天囉～目前還在黃金調整期，關心一下您最近身體緊繃或不適的狀況有改善嗎？這週有幾個不錯的空檔，需要幫您先預約回來追蹤調整嗎？🌿`
      : `您好 ${item.name}！好久不見～距離上次來智理保養（${item.lastVisitDate}）已經 ${item.daysSince} 天囉！最近運動或工作還順利嗎？定期回來放鬆一下能讓身體維持在最佳狀態，近期有空的話歡迎隨時跟我約時間喔！✨`;

  const buildBirthdayMessage = (item) =>
    `Hi ${item.name}，祝您生日快樂！🎂✨ 智理運動恢復全體顧問祝福您新的一歲身體輕盈自在、運動表現更上層樓！本月是您的專屬壽星月，歡迎隨時跟我們預約一趟身心大保養，讓我們為您留一段最放鬆的專屬時光🌿`;

  return (
    <div className="space-y-6 animate-in fade-in p-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-stone-200/80 pb-4 gap-4">
        <div>
          <h3 className="text-xl font-black flex items-center gap-2 text-[#192039] tracking-tight">
            <Radar className="text-[#9aa486]" /> CRM 留存與續約雷達
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            自動偵測低堂數待續約客戶與逾期未回訪名單，依主顧問歸屬快速關懷、儲值與代客預約
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {isBossOrAdmin && (
            <>
              <button
                type="button"
                onClick={() =>
                  setAdvisorFilter((prev) => (prev === currentUser?.id ? 'all' : currentUser?.id || 'all'))
                }
                className={`px-3 py-2 text-xs font-black rounded-xl border transition-all ${
                  advisorFilter === currentUser?.id
                    ? 'bg-[#192039] text-[#e3b5a1] border-[#192039] shadow-sm'
                    : 'bg-white text-[#7c5340] border-[#e3b5a1] hover:bg-[#faf1ec]'
                }`}
              >
                ⭐ 我的個案
              </button>
              <select
                value={advisorFilter}
                onChange={(e) => setAdvisorFilter(e.target.value)}
                className="px-3 py-2 text-xs font-bold bg-white border border-stone-200/80 rounded-xl shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)] outline-none focus:ring-2 focus:ring-[#e3b5a1]/60 text-[#192039]"
              >
                <option value="all">👥 全部主顧問</option>
                {bookableAdvisors.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
                <option value="unassigned">❔ 尚未指派主顧問</option>
              </select>
            </>
          )}
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchKeyword}
              onChange={(e) => setSearchKeyword(e.target.value)}
              placeholder="搜尋姓名、號碼、SR-0001 或主顧問..."
              className="pl-8 pr-3 py-2 text-xs font-bold bg-white border border-stone-200/80 rounded-xl shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)] text-[#192039] outline-none focus:ring-2 focus:ring-[#e3b5a1]/60 focus:border-[#192039] w-52 sm:w-64"
            />
          </div>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => setSectionFilter(sectionFilter === 'renewal' ? 'all' : 'renewal')}
          className={`text-left p-5 rounded-2xl border transition-all shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)] ${
            sectionFilter === 'renewal'
              ? 'bg-[#f6ede8] border-[#e3b5a1] ring-2 ring-[#e3b5a1]/40'
              : 'bg-white border-stone-200/80 hover:border-[#e3b5a1]'
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-[#8e5b46] bg-[#e3b5a1]/25 border border-[#e3b5a1]/45 px-2.5 py-1 rounded-full flex items-center gap-1">
              <Ticket size={13} /> 低堂數待續約
            </span>
            <Sparkles size={18} className="text-[#e3b5a1]" />
          </div>
          <div className="text-3xl font-black text-[#192039] tabular-nums">
            {lowBalanceList.length} <span className="text-sm font-bold text-slate-400">位</span>
          </div>
          <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
            套票剩餘 ≤ 2 堂{urgentLowBalanceCount > 0 ? `（含 ${urgentLowBalanceCount} 位剩 ≤ 1 堂）` : ''}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setSectionFilter(sectionFilter === 'overdue' ? 'all' : 'overdue')}
          className={`text-left p-5 rounded-2xl border transition-all shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)] ${
            sectionFilter === 'overdue'
              ? 'bg-rose-50/80 border-rose-300 ring-2 ring-rose-200/60'
              : 'bg-white border-stone-200/80 hover:border-rose-300'
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 px-2.5 py-1 rounded-full flex items-center gap-1 tabular-nums">
              <Flame size={13} /> 密集調理期逾期 (≥14天)
            </span>
            <Clock size={18} className="text-rose-400" />
          </div>
          <div className="text-3xl font-black text-rose-600 tabular-nums">
            {activeOverdueCount} <span className="text-sm font-bold text-slate-400">位</span>
          </div>
          <p className="text-[11px] text-slate-500 mt-1 tabular-nums">密集調理期超過 14 天未回訪且無未來預約</p>
        </button>

        <button
          type="button"
          onClick={() => setSectionFilter(sectionFilter === 'overdue' ? 'all' : 'overdue')}
          className={`text-left p-5 rounded-2xl border transition-all shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)] ${
            sectionFilter === 'overdue'
              ? 'bg-[#9aa486]/15 border-[#9aa486] ring-2 ring-[#9aa486]/35'
              : 'bg-white border-stone-200/80 hover:border-[#9aa486]'
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-[#3f4a32] bg-[#9aa486]/20 border border-[#9aa486]/40 px-2.5 py-1 rounded-full flex items-center gap-1 tabular-nums">
              <Leaf size={13} /> 保養期逾期 (≥45天)
            </span>
            <Clock size={18} className="text-[#9aa486]" />
          </div>
          <div className="text-3xl font-black text-[#3f4a32] tabular-nums">
            {maintenanceOverdueCount} <span className="text-sm font-bold text-slate-400">位</span>
          </div>
          <p className="text-[11px] text-slate-500 mt-1 tabular-nums">保養期超過 45 天未回訪且無未來預約</p>
        </button>

        <button
          type="button"
          onClick={() => setSectionFilter(sectionFilter === 'birthday' ? 'all' : 'birthday')}
          className={`text-left p-5 rounded-2xl border transition-all shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)] ${
            sectionFilter === 'birthday'
              ? 'bg-[#faf1ec] border-[#d49678] ring-2 ring-[#e3b5a1]/50'
              : 'bg-white border-stone-200/80 hover:border-[#e3b5a1]'
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-[#7c5340] bg-[#faf1ec] border border-[#e3b5a1]/70 px-2.5 py-1 rounded-full flex items-center gap-1 tabular-nums">
              <Cake size={13} /> 本月壽星貴賓
            </span>
            <Cake size={18} className="text-[#d49678]" />
          </div>
          <div className="text-3xl font-black text-[#192039] tabular-nums">
            {birthdayList.length} <span className="text-sm font-bold text-slate-400">位</span>
          </div>
          <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
            {Number(todayStr.slice(5, 7))} 月專屬生日禮遇關懷名單
          </p>
        </button>
      </div>

      {/* Section Filter Pills */}
      <div className="flex gap-2 flex-wrap">
        {[
          { id: 'all', label: `全部名單 (${filteredLowBalance.length + filteredOverdue.length + filteredBirthdays.length})` },
          { id: 'renewal', label: `🎫 續約黃金名單 (${filteredLowBalance.length})` },
          { id: 'overdue', label: `⏰ 流失預警名單 (${filteredOverdue.length})` },
          { id: 'birthday', label: `🎂 本月壽星 (${filteredBirthdays.length})` }
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSectionFilter(tab.id)}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all tabular-nums ${
              sectionFilter === tab.id
                ? 'bg-[#192039] text-[#e3b5a1] shadow-sm'
                : 'bg-white text-slate-600 border border-stone-200/80 hover:bg-[#f6f5f0] hover:text-[#192039]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* List A: 續約黃金名單 (Low Package Balance) */}
      {(sectionFilter === 'all' || sectionFilter === 'renewal') && (
        <div className="bg-white rounded-2xl border border-stone-200/80 shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)] overflow-hidden">
          <div className="px-5 py-4 bg-gradient-to-r from-[#f6f5f0] via-[#faf9f6] to-white border-b border-stone-200/80 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Ticket className="text-[#b87b62]" size={20} />
              <h4 className="font-black text-[#192039] text-base">
                續約黃金名單（低堂數套票）
              </h4>
              <span className="text-xs font-bold bg-[#192039] text-[#e3b5a1] px-2.5 py-0.5 rounded-full tabular-nums">
                {filteredLowBalance.length} 位
              </span>
            </div>
            <span className="text-[11px] text-slate-400 font-bold hidden sm:inline">
              依剩餘堂數由低到高排序
            </span>
          </div>

          {filteredLowBalance.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-sm font-bold bg-[#faf9f6]/60">
              目前沒有剩餘 ≤ 2 堂的套票客戶 🎉
            </div>
          ) : (
            <div className="divide-y divide-stone-200/70">
              {filteredLowBalance.map((item) => {
                const copyId = `renew-${item.phone}`;
                const isCopied = copiedKey === copyId;
                const typeMeta = getContactTypeMeta(item.phone);
                return (
                  <div
                    key={item.phone}
                    className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[#faf9f6] transition-colors"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-black text-base text-[#192039]">{item.name}</span>
                        <span className="text-xs text-slate-500 font-mono bg-[#f6f5f0] border border-stone-200/80 px-2 py-0.5 rounded-md tabular-nums">
                          {formatClientContactDisplay(item.phone)}
                        </span>
                        {typeMeta.badge && (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-[#f2ede3] text-[#192039] border border-stone-300">
                            {typeMeta.badge}
                          </span>
                        )}
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-[#f2ede3] text-[#7c5340] border border-stone-300">
                          主顧問：{item.primaryAdvisorName || '未指派'}
                        </span>
                        <span
                          className={`text-xs font-black px-2.5 py-0.5 rounded-full border tabular-nums ${
                            item.remainingSessions <= 0
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : item.remainingSessions === 1
                                ? 'bg-amber-50 text-amber-800 border-amber-300'
                                : 'bg-[#e3b5a1]/25 text-[#8e5b46] border-[#e3b5a1]/50'
                          }`}
                        >
                          {item.remainingSessions <= 0
                            ? `⚠️ 堂數已用罄 (共 ${item.totalSessions} 堂)`
                            : item.remainingSessions === 1
                              ? `🔥 最後 1 堂 / 共 ${item.totalSessions} 堂`
                              : `剩 ${item.remainingSessions} 堂 / 共 ${item.totalSessions} 堂`}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 flex items-center gap-3 flex-wrap tabular-nums">
                        <span>最近到店：{item.lastVisitDate || '尚無紀錄'}</span>
                        {item.lastAdvisorName && <span>上次顧問：{item.lastAdvisorName}</span>}
                        {item.guardianPhone && (
                          <a
                            href={`tel:${item.guardianPhone}`}
                            className="inline-flex items-center gap-1 font-bold text-[#7c5340] hover:underline"
                          >
                            <Phone size={11} />
                            家屬{item.guardianName ? `（${item.guardianName}）` : ''}{' '}
                            {formatClientContactDisplay(item.guardianPhone)}
                          </a>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => handleCopyMessage(copyId, buildRenewalMessage(item))}
                        className={`text-xs px-3 py-2 rounded-xl font-bold flex items-center gap-1.5 border transition-all ${
                          isCopied
                            ? 'bg-[#9aa486] text-white border-[#9aa486]'
                            : 'bg-[#f6f5f0] text-[#192039] border-stone-200/80 hover:border-[#e3b5a1] hover:bg-[#e3b5a1]/20'
                        }`}
                      >
                        {isCopied ? <Check size={14} /> : <Copy size={14} />}
                        {isCopied ? '已複製關懷訊息！' : '一鍵複製續約關懷'}
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenPos({ name: item.name, phone: item.phone })}
                        className="text-xs bg-[#9aa486] hover:bg-[#849070] text-white px-3 py-2 rounded-xl font-bold flex items-center gap-1.5 shadow-sm transition-all"
                      >
                        <DollarSign size={14} /> 快速儲值 (POS)
                      </button>

                      <button
                        type="button"
                        onClick={() => openMedicalForPhone(item.phone)}
                        className="text-xs bg-[#192039] hover:bg-[#151b2b] text-[#e3b5a1] px-3 py-2 rounded-xl font-bold flex items-center gap-1.5 shadow-sm transition-all"
                      >
                        <Activity size={14} /> 查看服務紀錄
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* List B: 流失預警名單 (Overdue Follow-up) */}
      {(sectionFilter === 'all' || sectionFilter === 'overdue') && (
        <div className="bg-white rounded-2xl border border-stone-200/80 shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)] overflow-hidden">
          <div className="px-5 py-4 bg-gradient-to-r from-[#f6f5f0] via-[#faf9f6] to-white border-b border-stone-200/80 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="text-rose-500" size={20} />
              <h4 className="font-black text-[#192039] text-base">
                流失預警名單（逾期未回訪）
              </h4>
              <span className="text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200 px-2.5 py-0.5 rounded-full tabular-nums">
                {filteredOverdue.length} 位
              </span>
            </div>
            <span className="text-[11px] text-slate-400 font-bold hidden sm:inline tabular-nums">
              無未來預約・密集調理期 ≥14天 / 保養期 ≥45天
            </span>
          </div>

          {filteredOverdue.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-sm font-bold bg-[#faf9f6]/60">
              太棒了！目前沒有逾期未回訪的客戶 🎉
            </div>
          ) : (
            <div className="divide-y divide-stone-200/70">
              {filteredOverdue.map((item) => {
                const copyId = `overdue-${item.phone}`;
                const isCopied = copiedKey === copyId;
                const typeMeta = getContactTypeMeta(item.phone);
                return (
                  <div
                    key={item.phone}
                    className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[#faf9f6] transition-colors"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-black text-base text-[#192039]">{item.name}</span>
                        <span className="text-xs text-slate-500 font-mono bg-[#f6f5f0] border border-stone-200/80 px-2 py-0.5 rounded-md tabular-nums">
                          {formatClientContactDisplay(item.phone)}
                        </span>
                        {typeMeta.badge && (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-[#f2ede3] text-[#192039] border border-stone-300">
                            {typeMeta.badge}
                          </span>
                        )}
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-[#f2ede3] text-[#7c5340] border border-stone-300">
                          主顧問：{item.primaryAdvisorName || '未指派'}
                        </span>
                        {item.phase === 'active' ? (
                          <span className="text-xs font-black bg-rose-50 text-rose-700 border border-rose-200 px-2.5 py-0.5 rounded-full">
                            🔥 密集調理期
                          </span>
                        ) : (
                          <span className="text-xs font-black bg-[#9aa486]/20 text-[#3f4a32] border border-[#9aa486]/45 px-2.5 py-0.5 rounded-full">
                            🌿 保養期
                          </span>
                        )}
                        <span className="text-xs font-black bg-[#192039] text-[#e3b5a1] px-2.5 py-0.5 rounded-full tabular-nums">
                          已 {item.daysSince} 天未回訪
                        </span>
                        {item.remainingSessions > 0 && (
                          <span className="text-[11px] font-bold bg-[#e3b5a1]/25 text-[#8e5b46] border border-[#e3b5a1]/50 px-2 py-0.5 rounded-full tabular-nums">
                            套票剩 {item.remainingSessions} 堂
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 flex items-center gap-3 flex-wrap tabular-nums">
                        <span>上次到店：{item.lastVisitDate}</span>
                        {item.lastService && <span>項目：{item.lastService}</span>}
                        {item.lastAdvisorName && <span>上次顧問：{item.lastAdvisorName}</span>}
                        {item.guardianPhone && (
                          <a
                            href={`tel:${item.guardianPhone}`}
                            className="inline-flex items-center gap-1 font-bold text-[#7c5340] hover:underline"
                          >
                            <Phone size={11} />
                            家屬{item.guardianName ? `（${item.guardianName}）` : ''}{' '}
                            {formatClientContactDisplay(item.guardianPhone)}
                          </a>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => handleCopyMessage(copyId, buildFollowupMessage(item))}
                        className={`text-xs px-3 py-2 rounded-xl font-bold flex items-center gap-1.5 border transition-all ${
                          isCopied
                            ? 'bg-[#9aa486] text-white border-[#9aa486]'
                            : 'bg-[#f6f5f0] text-[#192039] border-stone-200/80 hover:border-[#192039] hover:bg-[#192039] hover:text-[#e3b5a1]'
                        }`}
                      >
                        {isCopied ? <Check size={14} /> : <Copy size={14} />}
                        {isCopied ? '已複製回訪訊息！' : '一鍵複製回訪關懷'}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          onOpenRebook({
                            name: item.name,
                            phone: item.phone,
                            serviceType: item.lastService,
                            advisorId: item.primaryAdvisorId || item.lastAdvisorId || currentUser?.id || ''
                          })
                        }
                        className="text-xs bg-[#9aa486] hover:bg-[#849070] text-white px-3 py-2 rounded-xl font-bold flex items-center gap-1.5 shadow-sm transition-all"
                      >
                        <CalendarPlus size={14} /> 幫客預約
                      </button>

                      <button
                        type="button"
                        onClick={() => openMedicalForPhone(item.phone)}
                        className="text-xs bg-[#192039] hover:bg-[#151b2b] text-[#e3b5a1] px-3 py-2 rounded-xl font-bold flex items-center gap-1.5 shadow-sm transition-all"
                      >
                        <Activity size={14} /> 查看服務紀錄
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* List C: 本月壽星貴賓名單 */}
      {(sectionFilter === 'all' || sectionFilter === 'birthday') && (
        <div className="bg-white rounded-2xl border border-stone-200/80 shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)] overflow-hidden">
          <div className="px-5 py-4 bg-gradient-to-r from-[#faf1ec] via-[#faf8f5] to-white border-b border-stone-200/80 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Cake className="text-[#c58e75]" size={20} />
              <h4 className="font-black text-[#192039] text-base">
                {Number(todayStr.slice(5, 7))} 月壽星貴賓名單
              </h4>
              <span className="text-xs font-bold bg-[#192039] text-[#e3b5a1] px-2.5 py-0.5 rounded-full tabular-nums">
                {filteredBirthdays.length} 位
              </span>
            </div>
            <span className="text-[11px] text-slate-400 font-bold hidden sm:inline">
              自動依服務紀錄客戶生日資料偵測
            </span>
          </div>

          {filteredBirthdays.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-sm font-bold bg-[#faf9f6]/60">
              本月尚無壽星貴賓（客戶資料填寫生日後將自動顯示於此）
            </div>
          ) : (
            <div className="divide-y divide-stone-200/70">
              {filteredBirthdays.map((item) => {
                const copyId = `bday-${item.phone}`;
                const isCopied = copiedKey === copyId;
                const typeMeta = getContactTypeMeta(item.phone);
                return (
                  <div
                    key={item.phone}
                    className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[#faf9f6] transition-colors"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-black text-base text-[#192039]">{item.name}</span>
                        <span className="text-xs text-slate-500 font-mono bg-[#f6f5f0] border border-stone-200/80 px-2 py-0.5 rounded-md tabular-nums">
                          {formatClientContactDisplay(item.phone)}
                        </span>
                        {typeMeta.badge && (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-[#f2ede3] text-[#192039] border border-stone-300">
                            {typeMeta.badge}
                          </span>
                        )}
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-[#f2ede3] text-[#7c5340] border border-stone-300">
                          主顧問：{item.primaryAdvisorName || '未指派'}
                        </span>
                        <span className="text-xs font-black bg-[#faf1ec] text-[#7c5340] border border-[#e3b5a1] px-2.5 py-0.5 rounded-full tabular-nums">
                          🎂 {item.birthMonthDay}
                        </span>
                        {item.daysUntil === 0 ? (
                          <span className="text-xs font-black bg-[#192039] text-[#e3b5a1] px-2.5 py-0.5 rounded-full">
                            ✨ 今天生日！
                          </span>
                        ) : item.daysUntil > 0 ? (
                          <span className="text-[11px] font-bold bg-[#9aa486]/20 text-[#3f4a32] border border-[#9aa486]/45 px-2 py-0.5 rounded-full tabular-nums">
                            還有 {item.daysUntil} 天
                          </span>
                        ) : (
                          <span className="text-[11px] font-bold bg-stone-100 text-slate-500 px-2 py-0.5 rounded-full tabular-nums">
                            本月已過（可補寄祝福）
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 flex items-center gap-3 flex-wrap tabular-nums">
                        <span>最近到店：{item.lastVisitDate || '尚無紀錄'}</span>
                        {item.lastAdvisorName && <span>上次顧問：{item.lastAdvisorName}</span>}
                        {item.guardianPhone && (
                          <a
                            href={`tel:${item.guardianPhone}`}
                            className="inline-flex items-center gap-1 font-bold text-[#7c5340] hover:underline"
                          >
                            <Phone size={11} />
                            家屬{item.guardianName ? `（${item.guardianName}）` : ''}{' '}
                            {formatClientContactDisplay(item.guardianPhone)}
                          </a>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => handleCopyMessage(copyId, buildBirthdayMessage(item))}
                        className={`text-xs px-3 py-2 rounded-xl font-bold flex items-center gap-1.5 border transition-all ${
                          isCopied
                            ? 'bg-[#9aa486] text-white border-[#9aa486]'
                            : 'bg-[#faf1ec] text-[#7c5340] border-[#e3b5a1] hover:bg-[#e3b5a1]/30'
                        }`}
                      >
                        {isCopied ? <Check size={14} /> : <Copy size={14} />}
                        {isCopied ? '已複製生日祝福！' : '一鍵複製壽星祝福'}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          onOpenRebook({
                            name: item.name,
                            phone: item.phone,
                            serviceType: item.lastService,
                            advisorId: item.primaryAdvisorId || item.lastAdvisorId || currentUser?.id || ''
                          })
                        }
                        className="text-xs bg-[#9aa486] hover:bg-[#849070] text-white px-3 py-2 rounded-xl font-bold flex items-center gap-1.5 shadow-sm transition-all"
                      >
                        <CalendarPlus size={14} /> 幫客預約
                      </button>

                      <button
                        type="button"
                        onClick={() => openMedicalForPhone(item.phone)}
                        className="text-xs bg-[#192039] hover:bg-[#151b2b] text-[#e3b5a1] px-3 py-2 rounded-xl font-bold flex items-center gap-1.5 shadow-sm transition-all"
                      >
                        <Activity size={14} /> 查看服務紀錄
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
