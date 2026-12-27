import { lazy, Suspense } from 'react';
import { BarChart, CheckCircle, DollarSign, FileText, Star, Users } from 'lucide-react';
import { db } from '../config/firebase';
import { openWithSso } from '../utils/sso';
import { SESSION_PRICE, SUITE_URLS } from '../utils/shared';

const FeedbackInsightsPanel = lazy(() => import('./FeedbackInsightsPanel'));

export default function AnalyticsView({
  currentUser,
  isBossOrAdmin,
  selectedMonth,
  setSelectedMonth,
  availableMonths,
  teamMembers,
  selectedAnalyticsAdvisors,
  setSelectedAnalyticsAdvisors,
  analyticsData,
  handleTogglePaid,
  monthlyRevenuesByCustomer,
  expandedRevCustomer,
  setExpandedRevCustomer,
  setEditingRevenue,
  handleDeleteRevenue,
  loadAllHistory,
  onToggleLoadAllHistory,
  clientFeedbacks = [],
  onUpdateFeedbackStatus
}) {
  const handleOpenLedgerPayroll = () => openWithSso(db, { targetBaseUrl: SUITE_URLS.ledger, user: currentUser, params: { tab: 'management', month: selectedMonth } });
  const fbCount = clientFeedbacks.length;
  const fbAvg = fbCount > 0
    ? (clientFeedbacks.reduce((acc, f) => acc + (Number(f.rating) || 0), 0) / fbCount).toFixed(1)
    : '—';
  const unresolvedFbCount = clientFeedbacks.filter(
    (f) => Number(f.rating) <= 3 && f.followUpStatus !== 'resolved'
  ).length;

  return (
    <div className="space-y-6 animate-in fade-in p-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-stone-200/80 pb-4">
        <h3 className="text-xl font-bold flex items-center gap-2 text-[#192039] tracking-tight">
          <BarChart className="text-[#9aa486]" /> 營業營收儀表板
        </h3>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => {
              document.getElementById('feedback-insights')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            className={`px-3.5 py-2 rounded-full text-xs font-bold border transition-all inline-flex items-center gap-1.5 tabular-nums ${
              unresolvedFbCount > 0
                ? 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                : 'bg-[#faf6f1] text-[#7c5340] border-[#e3b5a1]/60 hover:bg-[#e3b5a1]/25'
            }`}
          >
            <Star size={13} className="fill-current" /> 客戶口碑（平均 {fbAvg}★{unresolvedFbCount > 0 ? `｜待追蹤 ${unresolvedFbCount}` : ''}）
          </button>
          {typeof onToggleLoadAllHistory === 'function' && (
            <button
              type="button"
              onClick={onToggleLoadAllHistory}
              className={`px-3.5 py-2 rounded-full text-xs font-bold border transition-all ${
                loadAllHistory
                  ? 'bg-[#9aa486]/15 text-[#3f4a32] border-[#9aa486]/45 hover:bg-[#9aa486]/25'
                  : 'bg-[#f6f5f0] text-[#192039] border-stone-200/80 hover:border-[#e3b5a1]'
              }`}
            >
              {loadAllHistory ? '已載入全部歷史資料・切回近 6 個月' : '目前顯示近 6 個月資料・載入全部歷史'}
            </button>
          )}
          <button
            type="button"
            onClick={handleOpenLedgerPayroll}
            className="bg-[#192039] hover:bg-[#151b2b] text-[#e3b5a1] border border-[#e3b5a1]/25 font-black px-4 py-2 rounded-xl text-sm flex items-center gap-2 shadow-sm transition-all"
          >
            <DollarSign size={16} /> 前往財務大腦發薪
          </button>
        </div>
      </div>

      {/* 控制列 */}
      <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center bg-white p-4 rounded-2xl shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)] border border-stone-200/80">
        <select
          value={selectedMonth}
          onChange={(e) => setSelectedMonth(e.target.value)}
          className="p-2.5 bg-[#faf9f6] border border-stone-200/80 rounded-xl font-bold text-sm text-[#192039] outline-none focus:ring-2 focus:ring-[#e3b5a1]/60 tabular-nums"
        >
          {availableMonths.map((m) => (
            <option key={m} value={m}>{m} 月份</option>
          ))}
        </select>
        <div className="flex gap-2 flex-wrap">
          {teamMembers.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() =>
                setSelectedAnalyticsAdvisors((prev) =>
                  prev.includes(m.id) ? prev.filter((x) => x !== m.id) : [...prev, m.id]
                )
              }
              className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all border ${
                selectedAnalyticsAdvisors.includes(m.id)
                  ? 'bg-[#192039] text-[#e3b5a1] border-[#192039] shadow-sm'
                  : 'bg-[#faf9f6] text-slate-600 border-stone-200/80 hover:border-[#e3b5a1] hover:text-[#192039]'
              }`}
            >
              {m.name}
            </button>
          ))}
        </div>
      </div>

      {analyticsData && (
        <>
          {/* KPI 區塊 */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-gradient-to-br from-[#151b2b] via-[#192039] to-[#232d4e] p-5 rounded-2xl shadow-[0_6px_20px_-6px_rgba(21,27,43,0.35)] border border-[#192039] text-center">
              <p className="text-[#e3b5a1] text-xs font-bold mb-1">總預估產值 (NT$)</p>
              <h2 className="text-3xl font-extrabold text-white tabular-nums">
                ${(analyticsData.kpi.totalHours * SESSION_PRICE).toLocaleString()}
              </h2>
            </div>
            <div className="bg-white p-5 rounded-2xl shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)] border border-stone-200/80 text-center">
              <p className="text-slate-500 text-xs font-bold mb-1">總接單數</p>
              <h2 className="text-3xl font-extrabold text-[#192039] tabular-nums">{analyticsData.kpi.total}</h2>
            </div>
            <div className="bg-[#9aa486]/12 p-5 rounded-2xl shadow-[0_2px_12px_-4px_rgba(25,32,57,0.06)] border border-[#9aa486]/35 text-center">
              <p className="text-[#556045] text-xs font-bold mb-1">服務總時數 (hr)</p>
              <h2 className="text-3xl font-extrabold text-[#192039] tabular-nums">{analyticsData.kpi.totalHours}</h2>
            </div>
            <div className="bg-[#e3b5a1]/15 p-5 rounded-2xl shadow-[0_2px_12px_-4px_rgba(25,32,57,0.06)] border border-[#e3b5a1]/45 text-center">
              <p className="text-[#8e5b46] text-xs font-bold mb-1">新舊客佔比</p>
              <h2 className="text-lg font-extrabold text-[#192039] mt-2 tabular-nums">
                新 {analyticsData.kpi.new} : 舊 {analyticsData.kpi.return}
              </h2>
            </div>
          </div>

          {/* 顧問績效表 */}
          <div className="bg-white p-6 rounded-2xl shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)] border border-stone-200/80 mt-6 overflow-x-auto">
            <div className="flex justify-between items-center mb-4 flex-wrap gap-2">
              <h4 className="font-bold flex items-center gap-2 text-lg text-[#192039]">
                <Users className="text-[#9aa486]" /> 顧問績效與工時統計表
              </h4>
            </div>
            <table className="w-full text-left text-sm min-w-[820px]">
              <thead>
                <tr className="border-b border-stone-200/80 text-[#192039] bg-[#f6f5f0] text-xs">
                  <th className="p-3 font-bold rounded-tl-xl">顧問名稱</th>
                  <th className="p-3 font-bold text-center">總工時 / 新客</th>
                  <th className="p-3 font-bold text-right">創造總營收</th>
                  <th className="p-3 font-bold text-center text-[#9b664f]">達成抽成率</th>
                  <th className="p-3 font-bold text-right text-[#9b664f]">勞務抽成</th>
                  <th className="p-3 font-bold text-right text-[#556045]">轉單獎金</th>
                  <th className="p-3 font-bold text-right text-[#192039] rounded-tr-xl">✅ 應發總薪資</th>
                </tr>
              </thead>
              <tbody>
                {teamMembers.map((m) => {
                  const stats = analyticsData.advisorStats[m.id];
                  if (
                    !stats ||
                    (stats.count === 0 &&
                      (stats.regularRevenue || 0) === 0 &&
                      (stats.designatedRevenue || 0) === 0 &&
                      (stats.addonCommission || 0) === 0)
                  ) {
                    return null;
                  }
                  return (
                    <tr key={m.id} className="border-b border-stone-200/60 hover:bg-[#faf9f6] transition-colors">
                      <td className="p-3 font-bold text-[#192039] text-[15px]">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span>{m.name}</span>
                          {stats.isPaid && (
                            <span className="text-[11px] bg-[#9aa486]/20 text-[#3f4a32] border border-[#9aa486]/45 px-2 py-0.5 rounded-full font-black">
                              💸 財務已發薪
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="p-3 text-center font-medium text-slate-600 tabular-nums">
                        {stats.hours} hr <br />
                        <span className="text-[11px] bg-[#f6f5f0] text-[#192039] border border-stone-200/80 px-2 py-0.5 rounded-full font-bold inline-block mt-0.5">
                          新客 {stats.newClientCount ?? stats.newCount ?? 0}
                        </span>
                      </td>
                      <td className="p-3 text-right font-bold text-slate-600 tabular-nums">
                        ${(stats.revenue || 0).toLocaleString()}
                      </td>

                      <td className="p-3 text-center tabular-nums">
                        <div className="flex flex-col items-center gap-1.5">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                              stats.count >= 40
                                ? 'bg-[#e3b5a1]/25 text-[#8e5b46] border-[#e3b5a1]/50 shadow-sm'
                                : 'bg-[#f6f5f0] text-slate-600 border-stone-200/80'
                            }`}
                            title="一般客抽成 (若滿40堂已包含+5%)"
                          >
                            一般 {Math.round(stats.regularRate * 100)}%
                          </span>
                          {(stats.designatedRevenue || 0) > 0 && (
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#192039] text-[#e3b5a1] border border-[#192039] shadow-sm">
                              指定 {Math.round(stats.designatedRate * 100)}%
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="p-3 text-right font-bold text-[#9b664f] tabular-nums">
                        ${(stats.laborPay || 0).toLocaleString()}
                      </td>

                      <td className="p-3 text-right font-bold text-[#556045] tabular-nums">
                        {stats.bonus > 0 ? `+$${stats.bonus.toLocaleString()}` : '-'}
                      </td>

                      <td className="p-3 text-right font-black text-[#192039] text-[16px] bg-[#9aa486]/10 tabular-nums">
                        <div className="flex items-center justify-end gap-2 flex-wrap">
                          <span>${(stats.totalSalary || 0).toLocaleString()}</span>
                          <button
                            type="button"
                            onClick={() => handleTogglePaid(m.id, m.name, selectedMonth, stats)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors shadow-sm flex items-center gap-1 ${
                              stats.isLocked
                                ? 'bg-[#9aa486] text-white hover:bg-[#849070]'
                                : 'bg-[#192039] text-[#e3b5a1] hover:bg-[#151b2b]'
                            }`}
                          >
                            {stats.isLocked ? (
                              <>
                                <CheckCircle size={14} /> 已鎖定快照
                              </>
                            ) : (
                              '結算並鎖定'
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* 交易明細與客群檢視 (摺疊面板) */}
          <div className="bg-white p-6 rounded-2xl shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)] border border-stone-200/80 mt-6">
            <h4 className="font-bold flex items-center gap-2 mb-4 text-lg text-[#192039]">
              <FileText className="text-[#9aa486]" /> 交易明細與客群檢視 (摺疊面板)
            </h4>
            <p className="text-sm text-slate-500 mb-4">
              以客人名字為索引。點擊即可展開查看該客人的詳細購買品項，並可修改金額、歸屬顧問或刪除廢單。
            </p>

            <div className="space-y-3">
              {monthlyRevenuesByCustomer.length === 0 ? (
                <div className="text-center py-8 text-slate-400 border border-dashed rounded-xl border-stone-200/80 bg-[#faf9f6]">
                  本月尚無任何交易明細
                </div>
              ) : (
                monthlyRevenuesByCustomer.map(([cName, group]) => (
                  <div
                    key={cName}
                    className="border border-stone-200/80 rounded-xl overflow-hidden shadow-[0_2px_10px_-4px_rgba(25,32,57,0.06)] hover:border-[#e3b5a1] transition-colors"
                  >
                    <div
                      onClick={() => setExpandedRevCustomer(expandedRevCustomer === cName ? null : cName)}
                      className={`flex justify-between items-center p-4 cursor-pointer hover:bg-[#faf9f6] transition-colors ${
                        expandedRevCustomer === cName ? 'bg-[#faf9f6] border-b border-stone-200/80' : ''
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="font-bold text-[#192039] text-[15px]">{cName}</span>
                        <span className="text-xs bg-[#f6f5f0] text-slate-600 border border-stone-200/80 px-2.5 py-0.5 rounded-full font-bold tabular-nums">
                          共 {group.records.length} 筆
                        </span>
                      </div>
                      <div className="flex items-center gap-4">
                        <span className="font-extrabold text-[#192039] tabular-nums">
                          ${group.total.toLocaleString()}
                        </span>
                        <span className="text-slate-400 text-xs font-bold">
                          {expandedRevCustomer === cName ? '▲ 收起' : '▼ 展開'}
                        </span>
                      </div>
                    </div>

                    {expandedRevCustomer === cName && (
                      <div className="p-4 bg-[#f6f5f0] space-y-3">
                        {group.records.map((rec) => {
                          const advisor = teamMembers.find((m) => m.id === rec.advisorId);
                          const dateObj = new Date(rec.date || rec.timestamp || rec.dateStr);
                          const dateStr = isNaN(dateObj.getTime())
                            ? (rec.dateStr || rec.date || '')
                            : `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, '0')}-${String(dateObj.getDate()).padStart(2, '0')} ${String(dateObj.getHours()).padStart(2, '0')}:${String(dateObj.getMinutes()).padStart(2, '0')}`;
                          const recFinal = Number(rec.finalAmount ?? rec.amount ?? 0);

                          return (
                            <div
                              key={rec.id}
                              className="bg-white border border-stone-200/80 p-4 rounded-xl flex flex-col sm:flex-row justify-between gap-4 shadow-[0_2px_10px_-4px_rgba(25,32,57,0.06)]"
                            >
                              <div className="flex-1">
                                <div className="flex items-center gap-2 mb-2 flex-wrap">
                                  <span className="text-sm font-bold text-[#192039] tabular-nums">{dateStr}</span>
                                  <span className="text-xs bg-[#192039] text-[#e3b5a1] px-2.5 py-0.5 rounded-full font-bold">
                                    收款: {advisor ? advisor.name : rec.advisorId}
                                  </span>
                                </div>
                                <ul className="text-[13px] text-slate-600 space-y-1 mb-3">
                                  {rec.items?.map((item, idx) => (
                                    <li key={idx} className="flex items-center gap-2 tabular-nums">
                                      <span className="w-1.5 h-1.5 rounded-full bg-[#e3b5a1]"></span>
                                      {item.name} x {item.qty}{' '}
                                      <span className="text-slate-400">(${(item.price || 0) * (item.qty || 1)})</span>
                                    </li>
                                  ))}
                                </ul>
                                <div className="text-[11px] text-slate-500 font-bold bg-[#faf9f6] px-2.5 py-1 rounded-lg inline-block border border-stone-200/80 tabular-nums">
                                  原價總額 ${rec.originalPrice ?? recFinal} | 結帳折扣 {rec.discount ?? 10} 折
                                </div>
                              </div>

                              <div className="flex flex-row sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-3 border-t sm:border-t-0 sm:border-l border-stone-200/80 pt-3 sm:pt-0 sm:pl-4 min-w-[120px]">
                                <span className="font-extrabold text-xl text-[#192039] tabular-nums">
                                  ${recFinal.toLocaleString()}
                                </span>
                                <div className="flex gap-2 w-full sm:w-auto">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setEditingRevenue({
                                        id: rec.id,
                                        customerName: rec.customerName || cName,
                                        finalAmount: recFinal,
                                        advisorId: rec.advisorId,
                                        date: rec.date || rec.timestamp || new Date().toISOString()
                                      })
                                    }
                                    className="flex-1 sm:flex-none text-[12px] bg-[#f6f5f0] hover:bg-[#192039] text-[#192039] hover:text-[#e3b5a1] border border-stone-200/80 hover:border-[#192039] px-3 py-1.5 rounded-lg font-bold transition-colors"
                                  >
                                    修改
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteRevenue(rec.id)}
                                    className="flex-1 sm:flex-none text-[12px] bg-rose-50 hover:bg-rose-500 text-rose-500 hover:text-white border border-rose-200 hover:border-rose-500 px-3 py-1.5 rounded-lg font-bold transition-colors"
                                  >
                                    刪除
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      )}

      <Suspense
        fallback={
          <div className="bg-white rounded-2xl border border-stone-200/80 p-8 text-center text-sm font-bold text-slate-400">
            載入客戶口碑儀表板中...
          </div>
        }
      >
        <FeedbackInsightsPanel
          clientFeedbacks={clientFeedbacks}
          teamMembers={teamMembers}
          selectedMonth={selectedMonth}
          isBossOrAdmin={isBossOrAdmin}
          onUpdateFeedbackStatus={onUpdateFeedbackStatus}
        />
      </Suspense>
    </div>
  );
}
