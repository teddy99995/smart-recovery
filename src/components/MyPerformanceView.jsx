import { useMemo } from 'react';
import {
  Award,
  CheckCircle,
  Clock,
  DollarSign,
  FileText,
  Lock,
  Sparkles,
  TrendingUp,
  UserCheck
} from 'lucide-react';
import { calculateTeamPayroll } from '../utils/payroll';
import { extractRecordDateStr } from '../utils/shared';

const SESSION_BOOST_TARGET = 40;
const NEW_CLIENT_MILESTONES = [
  { count: 5, bonus: 500 },
  { count: 10, bonus: 1000 },
  { count: 20, bonus: 2000 }
];

export default function MyPerformanceView({
  currentUser,
  selectedMonth,
  setSelectedMonth,
  availableMonths = [],
  appointments = [],
  revenueRecords = [],
  teamMembers = [],
  payrollSnapshots = {},
  loadAllHistory = false,
  onToggleLoadAllHistory
}) {
  const advisorId = currentUser?.id || '';

  const myMember = useMemo(
    () => teamMembers.find((m) => m.id === advisorId) || currentUser || null,
    [teamMembers, advisorId, currentUser]
  );

  // Strictly filtered to currentUser.id only
  const myStats = useMemo(() => {
    if (!advisorId) return null;
    const result = calculateTeamPayroll({
      appointments,
      revenueRecords,
      teamMembers,
      payrollSnapshots,
      month: selectedMonth,
      selectedAdvisorIds: [advisorId]
    });

    const computed = result?.advisorStats?.[advisorId];
    if (computed) return computed;

    const isBoss = myMember?.role === 'admin';
    const customRate = myMember?.commissionRate !== undefined ? Number(myMember.commissionRate) : 50;
    const baseRegularRate = isBoss ? 1.0 : Math.min(customRate / 100, 0.6);
    const baseDesignatedRate = isBoss ? 1.0 : 0.6;
    const snap = payrollSnapshots[`${advisorId}_${selectedMonth}`];

    return {
      count: 0,
      hours: 0,
      newClientCount: 0,
      newCount: 0,
      revenue: 0,
      regularRevenue: 0,
      designatedRevenue: 0,
      addonRevenue: 0,
      addonCommission: 0,
      regularRate: snap?.regularRate !== undefined ? Number(snap.regularRate) : baseRegularRate,
      designatedRate: snap?.designatedRate !== undefined ? Number(snap.designatedRate) : baseDesignatedRate,
      laborPay: snap?.laborPay !== undefined ? Number(snap.laborPay) : 0,
      bonus: snap?.bonus !== undefined ? Number(snap.bonus) : 0,
      totalSalary: snap?.totalSalary !== undefined ? Number(snap.totalSalary) : 0,
      isLocked: snap ? snap.isLocked !== false : false,
      isPaid: Boolean(snap?.isPaid || snap?.paidAt),
      paidAt: snap?.paidAt || null,
      ledgerTxId: snap?.ledgerTxId || null
    };
  }, [advisorId, appointments, revenueRecords, teamMembers, payrollSnapshots, selectedMonth, myMember]);

  // Strictly currentUser's own revenue records for selectedMonth
  const myMonthlyRecords = useMemo(() => {
    if (!advisorId || !selectedMonth) return [];
    return revenueRecords
      .filter((r) => r && r.advisorId === advisorId && extractRecordDateStr(r).startsWith(selectedMonth))
      .sort((a, b) => {
        const da = extractRecordDateStr(a) || a.date || '';
        const db = extractRecordDateStr(b) || b.date || '';
        if (db !== da) return db.localeCompare(da);
        return String(b.timestamp || b.date || '').localeCompare(String(a.timestamp || a.date || ''));
      });
  }, [revenueRecords, advisorId, selectedMonth]);

  if (!currentUser || !myStats) return null;

  const sessionCount = myStats.count || 0;
  const sessionsRemaining = Math.max(0, SESSION_BOOST_TARGET - sessionCount);
  const sessionProgressPct = Math.min(100, Math.round((sessionCount / SESSION_BOOST_TARGET) * 100));
  const isBoostUnlocked = sessionCount >= SESSION_BOOST_TARGET;

  const newClientCount = myStats.newClientCount ?? myStats.newCount ?? 0;
  const newClientProgressPct = Math.min(100, Math.round((newClientCount / 20) * 100));
  const nextMilestone = NEW_CLIENT_MILESTONES.find((m) => newClientCount < m.count) || null;

  const snapshotStatus = myStats.isPaid
    ? {
        label: '財務已發薪',
        subtext: myStats.paidAt
          ? `發薪時間：${String(myStats.paidAt).slice(0, 10)}`
          : '財務系統已標記發薪完成',
        badgeClass: 'bg-[#9aa486]/20 text-[#3f4a32] border-[#9aa486]/50',
        cardClass: 'bg-[#9aa486]/10 border-[#9aa486]/40',
        icon: CheckCircle
      }
    : myStats.isLocked
      ? {
          label: '已鎖定核對',
          subtext: '本月薪資快照已鎖定，等待財務撥款',
          badgeClass: 'bg-[#192039] text-[#e3b5a1] border-[#192039]',
          cardClass: 'bg-[#f6f5f0] border-[#192039]/20',
          icon: Lock
        }
      : {
          label: '本月計算中',
          subtext: '即時試算中，月底結算鎖定後為準',
          badgeClass: 'bg-[#e3b5a1]/25 text-[#8e5b46] border-[#e3b5a1]/60',
          cardClass: 'bg-[#faf9f6] border-[#e3b5a1]/50',
          icon: Clock
        };

  const StatusIcon = snapshotStatus.icon;

  return (
    <div className="space-y-6 animate-in fade-in p-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-stone-200/80 pb-4">
        <div>
          <h3 className="text-xl font-bold flex items-center gap-2 text-[#192039] tracking-tight">
            <Award className="text-[#9aa486]" /> 我的業績分潤
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            僅顯示 <span className="font-bold text-[#192039]">{currentUser.name}</span> 個人服務堂數、抽成級距與訂單明細
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <span
            className={`px-3 py-1.5 rounded-full text-xs font-black border inline-flex items-center gap-1.5 ${snapshotStatus.badgeClass}`}
          >
            <StatusIcon size={14} /> {snapshotStatus.label}
          </span>
          {typeof onToggleLoadAllHistory === 'function' && (
            <button
              type="button"
              onClick={onToggleLoadAllHistory}
              className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-all ${
                loadAllHistory
                  ? 'bg-[#9aa486]/15 text-[#3f4a32] border-[#9aa486]/45 hover:bg-[#9aa486]/25'
                  : 'bg-[#f6f5f0] text-[#192039] border-stone-200/80 hover:border-[#e3b5a1]'
              }`}
            >
              {loadAllHistory ? '已載入全部歷史・切回近 6 個月' : '近 6 個月・載入全部歷史'}
            </button>
          )}
        </div>
      </div>

      {/* Month selector */}
      <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between bg-white p-4 rounded-2xl shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)] border border-stone-200/80">
        <div className="flex items-center gap-3">
          <span className="text-xs font-bold text-slate-500">查詢月份</span>
          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="p-2 border border-stone-200/80 rounded-xl font-bold text-sm text-[#192039] bg-[#faf9f6] outline-none focus:ring-2 focus:ring-[#e3b5a1]/60 tabular-nums"
          >
            {availableMonths.map((m) => (
              <option key={m} value={m}>
                {m} 月份
              </option>
            ))}
          </select>
        </div>
        <div className="text-xs text-slate-500 tabular-nums">
          個人創造營收：<span className="font-extrabold text-[#192039]">${(myStats.revenue || 0).toLocaleString()}</span>
          <span className="mx-2 text-stone-300">|</span>
          累積工時：<span className="font-extrabold text-[#192039]">{myStats.hours || 0} hr</span>
        </div>
      </div>

      {/* Primary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* 1. 本月服務堂數 */}
        <div className="bg-white p-5 rounded-2xl shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)] border border-stone-200/80">
          <div className="flex items-center justify-between mb-1">
            <p className="text-slate-500 text-xs font-bold">本月服務堂數</p>
            <TrendingUp size={16} className="text-[#9aa486]" />
          </div>
          <h2 className="text-3xl font-extrabold text-[#192039] tabular-nums">
            {sessionCount} <span className="text-sm font-bold text-slate-400">堂</span>
          </h2>
          <p className="text-[11px] text-slate-500 mt-1.5 tabular-nums">
            總服務時數 {myStats.hours || 0} hr
          </p>
        </div>

        {/* 2. 預估實領分潤（勞務＋獎金） */}
        <div className="bg-gradient-to-br from-[#151b2b] via-[#192039] to-[#232d4e] p-5 rounded-2xl shadow-[0_6px_20px_-6px_rgba(21,27,43,0.35)] border border-[#192039] text-white">
          <div className="flex items-center justify-between mb-1">
            <p className="text-[#e3b5a1] text-xs font-bold">預估實領分潤（勞務＋獎金）</p>
            <DollarSign size={16} className="text-[#e3b5a1]" />
          </div>
          <h2 className="text-3xl font-extrabold text-white tabular-nums">
            ${(myStats.totalSalary || 0).toLocaleString()}
          </h2>
          <p className="text-[11px] text-white/70 mt-1.5 tabular-nums">
            勞務 ${(myStats.laborPay || 0).toLocaleString()} ＋ 獎金 ${(myStats.bonus || 0).toLocaleString()}
          </p>
        </div>

        {/* 3. 加購抽成 */}
        <div className="bg-white p-5 rounded-2xl shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)] border border-stone-200/80">
          <div className="flex items-center justify-between mb-1">
            <p className="text-slate-500 text-xs font-bold">加購抽成</p>
            <Sparkles size={16} className="text-[#b87b62]" />
          </div>
          <h2 className="text-3xl font-extrabold text-[#9b664f] tabular-nums">
            ${(myStats.addonCommission || 0).toLocaleString()}
          </h2>
          <p className="text-[11px] text-slate-500 mt-1.5 tabular-nums">
            加購商品業績 ${(myStats.addonRevenue || 0).toLocaleString()}（已計入勞務）
          </p>
        </div>

        {/* 4. 薪資結算狀態 */}
        <div className={`p-5 rounded-2xl shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)] border ${snapshotStatus.cardClass}`}>
          <div className="flex items-center justify-between mb-1">
            <p className="text-slate-600 text-xs font-bold">本月結算狀態</p>
            <StatusIcon size={16} className="text-[#192039]" />
          </div>
          <h2 className="text-xl font-black text-[#192039] mt-1">{snapshotStatus.label}</h2>
          <p className="text-[11px] text-slate-600 mt-2 tabular-nums">{snapshotStatus.subtext}</p>
        </div>
      </div>

      {/* Progress Cards: Commission Tier & New Client Bonus */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 目前抽成級距 + 40堂進度條 */}
        <div className="bg-white p-5 rounded-2xl shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)] border border-stone-200/80 space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h4 className="font-bold text-sm text-[#192039] flex items-center gap-2">
              <Award size={17} className="text-[#b87b62]" /> 目前抽成級距
            </h4>
            <div className="flex items-center gap-2 tabular-nums">
              <span
                className={`px-2.5 py-1 rounded-lg text-xs font-black border ${
                  isBoostUnlocked
                    ? 'bg-[#9aa486]/20 text-[#3f4a32] border-[#9aa486]/45'
                    : 'bg-[#f6f5f0] text-[#192039] border-stone-200/80'
                }`}
              >
                一般客 {Math.round((myStats.regularRate || 0) * 100)}%
              </span>
              <span className="px-2.5 py-1 rounded-lg text-xs font-black bg-[#192039] text-[#e3b5a1] border border-[#192039]">
                指定客 {Math.round((myStats.designatedRate || 0) * 100)}%
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs font-bold tabular-nums">
              <span className="text-slate-600">
                40 堂抽成加成 (+5%) 進度
              </span>
              <span className={isBoostUnlocked ? 'text-[#556045]' : 'text-[#9b664f]'}>
                {sessionCount} / {SESSION_BOOST_TARGET} 堂 ({sessionProgressPct}%)
              </span>
            </div>
            <div className="w-full h-3 bg-[#f6f5f0] rounded-full overflow-hidden border border-stone-200/60">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  isBoostUnlocked ? 'bg-[#9aa486]' : 'bg-gradient-to-r from-[#e3b5a1] to-[#d69e87]'
                }`}
                style={{ width: `${sessionProgressPct}%` }}
              />
            </div>
            <p className="text-xs text-slate-500 tabular-nums">
              {isBoostUnlocked
                ? '🎉 已達成 40 堂門檻！一般客抽成 +5% 加成已生效（上限 60%）。'
                : `再完成 ${sessionsRemaining} 堂服務，一般客抽成即可自動提升 +5%！`}
            </p>
          </div>
        </div>

        {/* 新客獎金進度 (5 / 10 / 20) */}
        <div className="bg-white p-5 rounded-2xl shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)] border border-stone-200/80 space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h4 className="font-bold text-sm text-[#192039] flex items-center gap-2">
              <UserCheck size={17} className="text-[#192039]" /> 新客獎金進度
            </h4>
            <span className="px-2.5 py-1 rounded-lg text-xs font-black bg-[#192039] text-[#e3b5a1] border border-[#192039] tabular-nums">
              目前新客 {newClientCount} 位・獎金 +${(myStats.bonus || 0).toLocaleString()}
            </span>
          </div>

          <div className="space-y-2">
            <div className="w-full h-3 bg-[#f6f5f0] rounded-full overflow-hidden border border-stone-200/60">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#192039] to-[#9aa486] transition-all duration-500"
                style={{ width: `${newClientProgressPct}%` }}
              />
            </div>

            <div className="grid grid-cols-3 gap-2 tabular-nums">
              {NEW_CLIENT_MILESTONES.map((ms) => {
                const reached = newClientCount >= ms.count;
                return (
                  <div
                    key={ms.count}
                    className={`p-2 rounded-xl border text-center text-xs font-bold transition-colors ${
                      reached
                        ? 'bg-[#192039] border-[#192039] text-[#e3b5a1] shadow-sm'
                        : 'bg-[#faf9f6] border-stone-200/80 text-slate-400'
                    }`}
                  >
                    <div>{reached ? '✅ ' : ''}{ms.count} 位新客</div>
                    <div className="text-[11px] font-black mt-0.5">+${ms.bonus.toLocaleString()}</div>
                  </div>
                );
              })}
            </div>

            <p className="text-xs text-slate-500 tabular-nums">
              {nextMilestone
                ? `距離下一階（${nextMilestone.count} 位新客・獎金 $${nextMilestone.bonus.toLocaleString()}）還差 ${nextMilestone.count - newClientCount} 位新客。`
                : '🎉 已達成最高 20 位新客門檻，獲得滿額 $2,000 獎金！'}
            </p>
          </div>
        </div>
      </div>

      {/* Personal Revenue Records Verification Table */}
      <div className="bg-white p-6 rounded-2xl shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)] border border-stone-200/80 overflow-x-auto">
        <div className="flex items-center justify-between flex-wrap gap-2 mb-4">
          <h4 className="font-bold text-base text-[#192039] flex items-center gap-2 tabular-nums">
            <FileText size={18} className="text-[#9aa486]" /> 本月個人入帳明細核對（共 {myMonthlyRecords.length} 筆）
          </h4>
          <span className="text-xs text-slate-400">
            僅列出歸屬您的收款與核銷紀錄，供核對業績使用
          </span>
        </div>

        {myMonthlyRecords.length === 0 ? (
          <div className="text-center py-10 text-slate-400 border border-dashed rounded-xl border-stone-200/80 bg-[#faf9f6] text-sm tabular-nums">
            {selectedMonth} 月份尚無歸屬您的入帳明細
          </div>
        ) : (
          <table className="w-full text-left text-sm min-w-[680px]">
            <thead>
              <tr className="border-b border-stone-200/80 text-[#192039] bg-[#f6f5f0] text-xs">
                <th className="p-3 font-bold rounded-tl-xl">日期</th>
                <th className="p-3 font-bold">客戶</th>
                <th className="p-3 font-bold">消費項目</th>
                <th className="p-3 font-bold text-center">屬性</th>
                <th className="p-3 font-bold text-center">付款方式</th>
                <th className="p-3 font-bold text-right">實收金額</th>
                <th className="p-3 font-bold text-right rounded-tr-xl">加購抽成</th>
              </tr>
            </thead>
            <tbody>
              {myMonthlyRecords.map((rec) => {
                const dateStr = extractRecordDateStr(rec) || '-';
                const amount = Number(rec.finalAmount ?? rec.amount) || 0;
                const itemsText = Array.isArray(rec.items) && rec.items.length > 0
                  ? rec.items
                      .map((item) => (Number(item.qty) > 1 ? `${item.name} x${item.qty}` : item.name))
                      .join('、')
                  : rec.serviceType || '現場結帳';

                const addonComm = Array.isArray(rec.items)
                  ? rec.items.reduce((sum, item) => {
                      if (!item.isBase && Number(item.commission) > 0) {
                        return sum + Number(item.commission) * (Number(item.qty) || 1);
                      }
                      return sum;
                    }, 0)
                  : 0;

                return (
                  <tr key={rec.id} className="border-b border-stone-200/60 hover:bg-[#faf9f6] transition-colors">
                    <td className="p-3 font-mono text-xs text-slate-600 whitespace-nowrap tabular-nums">{dateStr}</td>
                    <td className="p-3 font-bold text-[#192039] whitespace-nowrap">
                      {rec.customerName || '現場客'}
                    </td>
                    <td className="p-3 text-slate-600 text-xs max-w-[260px]">{itemsText}</td>
                    <td className="p-3 text-center whitespace-nowrap">
                      {rec.isPackageDeduction ? (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#f6f5f0] text-slate-600 border border-stone-200/80">
                          套票核銷
                        </span>
                      ) : rec.isDeposit ? (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#9aa486]/20 text-[#3f4a32] border border-[#9aa486]/45">
                          儲值套票
                        </span>
                      ) : rec.isDesignated ? (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#192039] text-[#e3b5a1] border border-[#192039]">
                          指定客
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#e3b5a1]/25 text-[#8e5b46] border border-[#e3b5a1]/50">
                          一般客
                        </span>
                      )}
                    </td>
                    <td className="p-3 text-center text-xs text-slate-500 whitespace-nowrap">
                      {rec.isPackageDeduction ? '套票扣抵' : rec.paymentMethod || '-'}
                    </td>
                    <td className="p-3 text-right font-bold text-[#192039] whitespace-nowrap tabular-nums">
                      ${amount.toLocaleString()}
                    </td>
                    <td className="p-3 text-right font-bold text-[#9b664f] whitespace-nowrap tabular-nums">
                      {addonComm > 0 ? `+$${addonComm.toLocaleString()}` : '-'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
