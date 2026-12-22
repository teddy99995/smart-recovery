import { BarChart, CheckCircle, DollarSign, FileText, Users } from 'lucide-react';
import { SESSION_PRICE, SUITE_URLS } from '../utils/shared';

export default function AnalyticsView({
  currentUser,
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
  onToggleLoadAllHistory
}) {
  const ledgerPayrollUrl = `${SUITE_URLS.ledger}/?autoLogin=${encodeURIComponent(currentUser?.id || '')}&tab=management&month=${encodeURIComponent(selectedMonth)}`;

  return (
    <div className="space-y-6 animate-in fade-in p-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b pb-4">
        <h3 className="text-xl font-bold flex items-center gap-2">
          <BarChart className="text-indigo-600" /> 營業營收儀表板
        </h3>
        <div className="flex items-center gap-2 flex-wrap">
          {typeof onToggleLoadAllHistory === 'function' && (
            <button
              type="button"
              onClick={onToggleLoadAllHistory}
              className={`px-3.5 py-2 rounded-full text-xs font-bold border transition-all ${
                loadAllHistory
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                  : 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'
              }`}
            >
              {loadAllHistory ? '已載入全部歷史資料・切回近 6 個月' : '目前顯示近 6 個月資料・載入全部歷史'}
            </button>
          )}
          <a
            href={ledgerPayrollUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="bg-amber-400 hover:bg-amber-300 text-[#192039] font-black px-4 py-2 rounded-xl text-sm flex items-center gap-2 shadow-sm transition-all"
          >
            <DollarSign size={16} /> 前往財務大腦發薪
          </a>
        </div>
      </div>

      {/* 控制列 */}
      <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center bg-white p-4 rounded-2xl shadow-sm border">
        <select
          value={selectedMonth}
          onChange={(e) => setSelectedMonth(e.target.value)}
          className="p-2 border rounded-lg font-bold"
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
              className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all border border-transparent ${
                selectedAnalyticsAdvisors.includes(m.id)
                  ? 'bg-[#192039] text-[#e3b5a1] border-[#192039] shadow-sm'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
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
            <div className="bg-gradient-to-br from-[#192039] to-[#232d4e] p-5 rounded-2xl shadow-sm border border-[#192039] text-center">
              <p className="text-[#e3b5a1] text-xs font-bold mb-1">總預估產值 (NT$)</p>
              <h2 className="text-3xl font-extrabold text-white">
                ${(analyticsData.kpi.totalHours * SESSION_PRICE).toLocaleString()}
              </h2>
            </div>
            <div className="bg-white p-5 rounded-2xl shadow-sm border text-center">
              <p className="text-slate-500 text-xs font-bold mb-1">總接單數</p>
              <h2 className="text-3xl font-extrabold text-[#192039]">{analyticsData.kpi.total}</h2>
            </div>
            <div className="bg-blue-50 p-5 rounded-2xl shadow-sm border border-blue-200 text-center">
              <p className="text-blue-600 text-xs font-bold mb-1">服務總時數 (hr)</p>
              <h2 className="text-3xl font-extrabold text-[#192039]">{analyticsData.kpi.totalHours}</h2>
            </div>
            <div className="bg-amber-50 p-5 rounded-2xl border border-amber-100 text-center">
              <p className="text-amber-600 text-xs font-bold mb-1">新舊客佔比</p>
              <h2 className="text-lg font-extrabold text-amber-700 mt-2">
                新 {analyticsData.kpi.new} : 舊 {analyticsData.kpi.return}
              </h2>
            </div>
          </div>

          {/* 顧問績效表 */}
          <div className="bg-white p-6 rounded-2xl shadow-sm border mt-6 overflow-x-auto">
            <div className="flex justify-between items-center mb-4 flex-wrap gap-2">
              <h4 className="font-bold flex items-center gap-2 text-lg">
                <Users className="text-blue-500" /> 顧問績效與工時統計表
              </h4>
            </div>
            <table className="w-full text-left text-sm min-w-[820px]">
              <thead>
                <tr className="border-b text-slate-500 bg-slate-50">
                  <th className="p-3 font-bold rounded-tl-lg">顧問名稱</th>
                  <th className="p-3 font-bold text-center">總工時 / 新客</th>
                  <th className="p-3 font-bold text-right">創造總營收</th>
                  <th className="p-3 font-bold text-center text-amber-600">達成抽成率</th>
                  <th className="p-3 font-bold text-right text-amber-600">勞務抽成</th>
                  <th className="p-3 font-bold text-right text-indigo-500">轉單獎金</th>
                  <th className="p-3 font-bold text-right text-emerald-600 rounded-tr-lg">✅ 應發總薪資</th>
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
                    <tr key={m.id} className="border-b border-slate-100 hover:bg-slate-50 transition-colors">
                      <td className="p-3 font-bold text-slate-800 text-[15px]">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span>{m.name}</span>
                          {stats.isPaid && (
                            <span className="text-[11px] bg-emerald-100 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full font-black">
                              💸 財務已發薪
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="p-3 text-center font-medium text-slate-600">
                        {stats.hours} hr <br />
                        <span className="text-[11px] bg-blue-50 text-blue-600 px-2 py-0.5 rounded">
                          新客 {stats.newClientCount ?? stats.newCount ?? 0}
                        </span>
                      </td>
                      <td className="p-3 text-right font-bold text-slate-500">
                        ${(stats.revenue || 0).toLocaleString()}
                      </td>

                      <td className="p-3 text-center">
                        <div className="flex flex-col items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded text-xs font-bold ${
                              stats.count >= 40
                                ? 'bg-amber-100 text-amber-700 border border-amber-200 shadow-sm'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                            title="一般客抽成 (若滿40堂已包含+5%)"
                          >
                            一般 {Math.round(stats.regularRate * 100)}%
                          </span>
                          {(stats.designatedRevenue || 0) > 0 && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-600 border border-indigo-100 shadow-sm">
                              指定 {Math.round(stats.designatedRate * 100)}%
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="p-3 text-right font-bold text-amber-600">
                        ${(stats.laborPay || 0).toLocaleString()}
                      </td>

                      <td className="p-3 text-right font-bold text-indigo-500">
                        {stats.bonus > 0 ? `+$${stats.bonus.toLocaleString()}` : '-'}
                      </td>

                      <td className="p-3 text-right font-black text-emerald-600 text-[16px] bg-emerald-50/30">
                        <div className="flex items-center justify-end gap-2 flex-wrap">
                          <span>${(stats.totalSalary || 0).toLocaleString()}</span>
                          <button
                            type="button"
                            onClick={() => handleTogglePaid(m.id, m.name, selectedMonth, stats)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors shadow-sm flex items-center gap-1 ${
                              stats.isLocked
                                ? 'bg-emerald-500 text-white hover:bg-emerald-600'
                                : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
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
          <div className="bg-white p-6 rounded-2xl shadow-sm border mt-6">
            <h4 className="font-bold flex items-center gap-2 mb-4 text-lg">
              <FileText className="text-emerald-500" /> 交易明細與客群檢視 (摺疊面板)
            </h4>
            <p className="text-sm text-slate-500 mb-4">
              以客人名字為索引。點擊即可展開查看該客人的詳細購買品項，並可修改金額、歸屬顧問或刪除廢單。
            </p>

            <div className="space-y-3">
              {monthlyRevenuesByCustomer.length === 0 ? (
                <div className="text-center py-8 text-slate-400 border border-dashed rounded-xl border-slate-200">
                  本月尚無任何交易明細
                </div>
              ) : (
                monthlyRevenuesByCustomer.map(([cName, group]) => (
                  <div
                    key={cName}
                    className="border border-slate-200 rounded-xl overflow-hidden shadow-sm hover:border-[#9aa486] transition-colors"
                  >
                    <div
                      onClick={() => setExpandedRevCustomer(expandedRevCustomer === cName ? null : cName)}
                      className={`flex justify-between items-center p-4 cursor-pointer hover:bg-slate-50 transition-colors ${
                        expandedRevCustomer === cName ? 'bg-slate-50 border-b border-slate-200' : ''
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="font-bold text-slate-800 text-[15px]">{cName}</span>
                        <span className="text-xs bg-slate-100 text-slate-600 px-2 py-1 rounded-md font-medium">
                          共 {group.records.length} 筆
                        </span>
                      </div>
                      <div className="flex items-center gap-4">
                        <span className="font-bold text-emerald-600">${group.total.toLocaleString()}</span>
                        <span className="text-slate-400 text-xs font-bold">
                          {expandedRevCustomer === cName ? '▲ 收起' : '▼ 展開'}
                        </span>
                      </div>
                    </div>

                    {expandedRevCustomer === cName && (
                      <div className="p-4 bg-slate-50/80 space-y-3">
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
                              className="bg-white border border-slate-200 p-4 rounded-lg flex flex-col sm:flex-row justify-between gap-4 shadow-sm"
                            >
                              <div className="flex-1">
                                <div className="flex items-center gap-2 mb-2 flex-wrap">
                                  <span className="text-sm font-bold text-slate-700">{dateStr}</span>
                                  <span className="text-xs bg-indigo-50 text-indigo-600 px-2 py-0.5 rounded border border-indigo-100 font-bold">
                                    收款: {advisor ? advisor.name : rec.advisorId}
                                  </span>
                                </div>
                                <ul className="text-[13px] text-slate-600 space-y-1 mb-3">
                                  {rec.items?.map((item, idx) => (
                                    <li key={idx} className="flex items-center gap-2">
                                      <span className="w-1.5 h-1.5 rounded-full bg-[#e3b5a1]"></span>
                                      {item.name} x {item.qty}{' '}
                                      <span className="text-slate-400">(${(item.price || 0) * (item.qty || 1)})</span>
                                    </li>
                                  ))}
                                </ul>
                                <div className="text-[11px] text-slate-400 font-bold bg-slate-50 p-1.5 rounded inline-block border border-slate-100">
                                  原價總額 ${rec.originalPrice ?? recFinal} | 結帳折扣 {rec.discount ?? 10} 折
                                </div>
                              </div>

                              <div className="flex flex-row sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-3 border-t sm:border-t-0 sm:border-l border-slate-100 pt-3 sm:pt-0 sm:pl-4 min-w-[120px]">
                                <span className="font-extrabold text-xl text-[#192039]">
                                  ${recFinal.toLocaleString()}
                                </span>
                                <div className="flex gap-2 w-full sm:w-auto">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setEditingRevenue({
                                        id: rec.id,
                                        finalAmount: recFinal,
                                        advisorId: rec.advisorId,
                                        date: rec.date || rec.timestamp || new Date().toISOString()
                                      })
                                    }
                                    className="flex-1 sm:flex-none text-[12px] bg-slate-100 hover:bg-indigo-50 text-slate-600 hover:text-indigo-600 border border-slate-200 hover:border-indigo-200 px-3 py-1.5 rounded-lg font-bold transition-colors"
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
    </div>
  );
}
