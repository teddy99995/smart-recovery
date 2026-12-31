import { useState } from 'react';
import { confirmDialog } from '../utils/uiFeedback';
import { db } from '../config/firebase';
import { openWithSso } from '../utils/sso';
import {
  Clipboard,
  AlertTriangle,
  DollarSign,
  Ticket,
  Users,
  Phone,
  Activity,
  Calendar,
  Edit2,
  Trash,
  Sparkles,
  Copy,
  CalendarPlus,
  ChevronDown,
} from 'lucide-react';
import {
  SUITE_URLS,
  normalizeContact,
  formatClientContactDisplay,
  getContactTypeMeta,
  isMemberCodeId,
  generateStaffGoogleCalendarLink,
  resolveConciergeTagLabels,
} from '../utils/shared';
import {
  getAppointmentDurationMinutes,
  isAppointmentExtraTime,
} from '../utils/bookingSlots';
import { maskClientPhone } from '../utils/deviceRegistry';
import { isTestClientRecord } from '../utils/testClients';
import TomorrowRemindersCard from './TomorrowRemindersCard';
import WaitlistRadarCard from './WaitlistRadarCard';
import FollowUpCareCard from './FollowUpCareCard';

export default function AppointmentsWarRoomView({
  isBossOrAdmin,
  canViewAllStore = isBossOrAdmin,
  maskPhone = false,
  currentUser,
  adminViewAdvisor,
  setAdminViewAdvisor,
  teamMembers,
  activeAdvisors,
  apptFilter,
  setApptFilter,
  appointments,
  waitlist,
  schedules,
  studioConfig,
  customerByNormPhone,
  memoByNormPhone,
  displayAppointments,
  monthlyFilteredOrders,
  selectedMonth,
  setSelectedMonth,
  availableMonths = [],
  isProcessingPkg,
  isUpdatingStatus,
  adviceMap,
  generatePostSessionAdvice,
  copyAdvice,
  handleToggleReminded,
  handleUnbindCustomerLine,
  handleResolveWaitlist,
  handleDeleteWaitlist,
  handleMarkCareDone,
  handleQuickCheckout,
  handleDeductPackage,
  handleDeductFamilyPackage,
  handleOpenHistoryModal,
  handleUpdateApptStatus,
  handleOpenEditModal,
  handleDelete,
  handleOpenRebookModal,
  unresolvedFeedbackCount = 0,
  onOpenFeedbackDashboard,
}) {
  const [isMonthlyOrdersOpen, setIsMonthlyOrdersOpen] = useState(false);

  return (
    <div className="space-y-4 p-4 sm:p-6 animate-fade-up">
      <div className="flex justify-between items-center mb-4 border-b border-stone-200/80 pb-4 gap-4 flex-wrap">
        <h3 className="text-lg font-bold flex items-center gap-2 text-[#192039] tracking-tight">
          <Clipboard className="text-[#9aa486]" /> 預約戰情室
        </h3>
        <div className="flex items-center gap-3 flex-wrap">
          {canViewAllStore && (
            <select
              value={adminViewAdvisor}
              onChange={(e) => setAdminViewAdvisor(e.target.value)}
              className="px-3.5 py-2 text-[13px] font-bold bg-white border border-stone-200/80 rounded-xl shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)] outline-none text-[#192039] focus:ring-2 focus:ring-[#e3b5a1]"
            >
              <option value="all">👥 全部顧問</option>
              {teamMembers
                .filter((m) => m.role !== 'staff')
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
            </select>
          )}
          <div className="flex bg-stone-200/75 p-1 rounded-xl border border-stone-200/80">
            <button
              type="button"
              onClick={() => setApptFilter('today')}
              className={`px-4 py-1.5 rounded-lg text-[13px] font-bold transition-all duration-200 ${
                apptFilter === 'today'
                  ? 'bg-white text-[#192039] shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              今日
            </button>
            <button
              type="button"
              onClick={() => setApptFilter('upcoming')}
              className={`px-4 py-1.5 rounded-lg text-[13px] font-bold transition-all duration-200 ${
                apptFilter === 'upcoming'
                  ? 'bg-white text-[#192039] shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              未來
            </button>
            <button
              type="button"
              onClick={() => setApptFilter('past')}
              className={`px-4 py-1.5 rounded-lg text-[13px] font-bold transition-all duration-200 ${
                apptFilter === 'past'
                  ? 'bg-white text-[#192039] shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              歷史 (已完成)
            </button>
          </div>
        </div>
      </div>

      {isBossOrAdmin && unresolvedFeedbackCount > 0 && (
        <div className="bg-[#faf1ec] border border-[#e3b5a1] rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-sm">
          <div className="flex items-center gap-2.5 text-sm font-black text-[#192039]">
            <AlertTriangle size={18} className="text-rose-600 shrink-0" />
            <span>
              有 <span className="text-rose-600 tabular-nums">{unresolvedFeedbackCount}</span> 則客戶私密回饋 (1–3★) 待追蹤關懷
            </span>
          </div>
          {onOpenFeedbackDashboard && (
            <button
              type="button"
              onClick={onOpenFeedbackDashboard}
              className="px-3.5 py-1.5 rounded-xl bg-[#192039] hover:bg-[#232d48] text-[#e3b5a1] text-xs font-black transition-colors shadow-sm"
            >
              前往處理
            </button>
          )}
        </div>
      )}

      <TomorrowRemindersCard
        appointments={appointments}
        customerByNormPhone={customerByNormPhone}
        isBossOrAdmin={isBossOrAdmin}
        adminViewAdvisor={adminViewAdvisor}
        currentUser={currentUser}
        onToggleReminded={handleToggleReminded}
        onUnbindLine={handleUnbindCustomerLine}
      />

      <WaitlistRadarCard
        waitlist={waitlist}
        appointments={appointments}
        schedules={schedules}
        activeAdvisors={activeAdvisors}
        isBossOrAdmin={isBossOrAdmin}
        currentUser={currentUser}
        onResolveWaitlist={handleResolveWaitlist}
        onDeleteWaitlist={handleDeleteWaitlist}
      />

      <FollowUpCareCard
        appointments={appointments}
        studioConfig={studioConfig}
        isBossOrAdmin={isBossOrAdmin}
        adminViewAdvisor={adminViewAdvisor}
        currentUser={currentUser}
        onMarkCareDone={handleMarkCareDone}
      />

      {displayAppointments.length === 0 && (
        <div className="bg-white p-10 rounded-2xl border border-dashed border-stone-300/80 text-center text-slate-400 font-bold">
          目前此篩選條件下沒有預約
        </div>
      )}

      {displayAppointments.map((appt) => {
        const normPhone = normalizeContact(appt.phone || '');
        const cust = normPhone ? customerByNormPhone[normPhone] : null;
        const sharedHolder =
          cust?.sharedPackageHolderPhone && (cust.remainingSessions || 0) <= 0
            ? customerByNormPhone[normalizeContact(cust.sharedPackageHolderPhone)]
            : null;
        const memoObj = normPhone ? memoByNormPhone[normPhone] : null;
        const conciergeItems = resolveConciergeTagLabels(cust?.conciergeTags);
        const conciergeNote = (cust?.conciergeNote || '').trim();
        const hasSignature = Boolean(cust?.signature);
        const isRecordDone = Boolean(appt.isRecordWritten);
        const isPkgDeducted = Boolean(appt.packageDeducted);
        const focusAreasText =
          appt.todayFocus ||
          (Array.isArray(appt.bodyParts) && appt.bodyParts.length > 0
            ? appt.bodyParts.join('、')
            : '');
        const statusBadge =
          appt.status === '已取消'
            ? { text: '✕ 已取消', cls: 'bg-rose-100 text-rose-700 border-rose-200' }
            : appt.status === '已完成'
              ? { text: '✅ 已完成', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200/80' }
              : appt.status === '已報到'
                ? { text: '📍 已到店報到', cls: 'bg-blue-50 text-blue-700 border-blue-200/90' }
                : { text: '已預約', cls: 'bg-stone-100 text-slate-600 border-stone-200/80' };
        const handleOpenMedicalRecord = () =>
          openWithSso(db, {
            targetBaseUrl: SUITE_URLS.medical,
            user: currentUser,
            params: {
              phone: normPhone,
              apptId: appt.id,
              write: isRecordDone ? '0' : '1'
            }
          });

        return (
          <div
            key={appt.id}
            className="border border-stone-300/90 p-4 sm:p-5 bg-white rounded-2xl shadow-[0_4px_18px_-6px_rgba(11,22,40,0.14)] hover:shadow-[0_10px_28px_-8px_rgba(11,22,40,0.18)] transition-all duration-200 flex flex-col gap-3 relative overflow-hidden"
          >
            <div
              className={`absolute left-0 top-0 bottom-0 w-1.5 ${
                appt.customerType === '首次評估' ? 'bg-[#e3b5a1]' : 'bg-[#9aa486]'
              }`}
            ></div>
            <div className="pl-2">
              <div className="flex items-center gap-2 mb-2 flex-wrap">
                <span className="font-bold text-lg text-[#192039] tracking-tight">{appt.name}</span>
                {isTestClientRecord(appt) && (
                  <span className="bg-amber-100 text-amber-900 border border-amber-300/80 text-[10px] font-black px-1.5 py-0.5 rounded">
                    測試
                  </span>
                )}
                <span
                  className={`text-[11px] px-2 py-0.5 rounded-md font-bold border ${
                    appt.customerType === '首次評估' || appt.isNewClient
                      ? 'bg-[#faf2ed] border-[#e3b5a1] text-[#8e5b46]'
                      : 'bg-[#f6f5f0] border-stone-200/80 text-slate-600'
                  }`}
                >
                  {appt.customerType === '首次評估' || appt.isNewClient
                    ? '✨ 新客・首次評估'
                    : appt.customerType}
                </span>

                {(() => {
                  const meta = getContactTypeMeta(appt.phone);
                  const badgeText = appt.noPhone && !meta.badge ? '🪪 無手機會員號' : meta.badge;
                  if (!badgeText) return null;
                  return (
                    <span className="text-[11px] bg-[#f2ede3] border border-stone-300 text-[#192039] px-2 py-0.5 rounded-md font-bold">
                      {badgeText}
                    </span>
                  );
                })()}

                <span className={`text-[11px] px-2 py-0.5 rounded-md font-bold border ${statusBadge.cls}`}>
                  {statusBadge.text}
                </span>

                {appt.clientConfirmed && (
                  <span className="text-[11px] bg-[#06C755]/15 text-[#057a35] px-2 py-0.5 rounded-md font-black border border-[#06C755]/30">
                    💚 客戶已確認出席
                  </span>
                )}

                {isPkgDeducted && (
                  <span className="text-[11px] bg-[#192039]/10 text-[#192039] px-2 py-0.5 rounded-md font-black border border-[#192039]/20">
                    🎫 已核銷套票{appt.deductedFromName && appt.deductedFromName !== appt.name ? ` (${appt.deductedFromName})` : ''}
                  </span>
                )}

                {memoObj?.status === 'maintenance' && (
                  <span className="text-[11px] bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-md font-bold border border-emerald-200/80">
                    🌿 保養期
                  </span>
                )}

                <span
                  className={`text-[11px] px-2 py-0.5 rounded-md font-bold border ${
                    hasSignature
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
                      : 'bg-[#f6f5f0] text-slate-500 border-stone-200/80'
                  }`}
                >
                  {hasSignature ? '✍️ 已填首次同意書簽名' : '⚠️ 未簽同意書'}
                </span>

                <span
                  className={`text-[11px] px-2 py-0.5 rounded-md font-bold border ${
                    isRecordDone
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
                      : 'bg-rose-50 text-rose-600 border-rose-200/80'
                  }`}
                >
                  {isRecordDone ? '📋 服務紀錄已完成' : '📝 待補服務紀錄'}
                </span>

                {cust && cust.remainingSessions > 0 ? (
                  <span className="text-[11px] bg-amber-50 text-amber-800 px-2.5 py-0.5 rounded-md font-black border border-amber-200/80 tabular-nums">
                    套票剩 {cust.remainingSessions} 堂
                  </span>
                ) : sharedHolder && (sharedHolder.remainingSessions || 0) > 0 ? (
                  <span className="text-[11px] bg-amber-50 text-amber-800 px-2.5 py-0.5 rounded-md font-black border border-amber-200/80 tabular-nums">
                    👨‍👩‍👧 共用主卡({sharedHolder.name})剩 {sharedHolder.remainingSessions} 堂
                  </span>
                ) : null}

                <span className="bg-[#0b1628] text-[#e3b5a1] px-2.5 py-0.5 rounded-md text-xs font-bold tracking-wider tabular-nums border border-[#e3b5a1]/25">
                  {appt.date} {appt.exactDisplayTime}
                </span>
                {(() => {
                  const durMins = getAppointmentDurationMinutes(appt);
                  const isExtra = isAppointmentExtraTime(appt);
                  return (
                    <>
                      <span className="text-[11px] bg-[#f6f5f0] border border-stone-200/90 text-[#192039] px-2 py-0.5 rounded-md font-black tabular-nums">
                        ⏱ {durMins}分
                      </span>
                      {isExtra && (
                        <span className="text-[11px] bg-[#fdf3e7] border border-[#e3b5a1] text-[#8e5b46] px-2 py-0.5 rounded-md font-black">
                          ✨ 加時 +30分
                        </span>
                      )}
                    </>
                  );
                })()}
              </div>

              <div className="text-[13px] font-bold text-slate-500 mb-2">
                {appt.serviceType} | 顧問: {appt.advisorName}
                {appt.wasAutoAssigned && (
                  <span className="ml-1.5 text-[11px] bg-[#f6f5f0] border border-stone-200/80 text-slate-600 px-1.5 py-0.5 rounded">
                    自動指派
                  </span>
                )}
              </div>

              {(appt.painLevel || focusAreasText) && (
                <div className="text-xs bg-[#f2ede3] text-[#192039] px-3 py-2 rounded-xl border border-[#d5c3b2] mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                  {appt.painLevel != null && (
                    <span className="font-bold tabular-nums">
                      緊繃程度：<strong className="text-[#8e5b46]">{appt.painLevel}/10</strong>
                    </span>
                  )}
                  {focusAreasText && (
                    <span className="font-bold">
                      重點部位：<span className="text-slate-700">{focusAreasText}</span>
                    </span>
                  )}
                </div>
              )}

              {(conciergeItems.length > 0 || conciergeNote) && (
                <div className="text-xs bg-[#f2ede3] border border-[#d5c3b2] text-[#151b2b] px-3 py-2 rounded-xl mb-2 flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 font-black text-[#8e5b46] shrink-0 mr-0.5">
                    <Sparkles size={12} className="text-[#c58e75]" />
                    私人禮賓款待：
                  </span>
                  {conciergeItems.map((item) => (
                    <span
                      key={item.id}
                      className="bg-[#0b1628] text-[#e3b5a1] px-2 py-0.5 rounded-full text-[10px] font-bold"
                    >
                      {item.shortLabel || item.label}
                    </span>
                  ))}
                  {conciergeNote && (
                    <span className="text-stone-600 font-semibold">{conciergeNote}</span>
                  )}
                </div>
              )}

              {memoObj?.text && (
                <div className="text-xs bg-amber-50 text-amber-800 p-3 rounded-xl border border-amber-300/90 mb-2 leading-relaxed flex items-start gap-1.5">
                  <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                  <span>
                    <strong className="font-bold">內部備忘錄：</strong>
                    {memoObj.text}
                  </span>
                </div>
              )}

              {apptFilter !== 'past' && appt.status !== '已取消' && (
                <div className="flex gap-2 mb-2 flex-wrap items-center">
                  <button
                    type="button"
                    onClick={() => handleQuickCheckout(appt)}
                    className="text-xs bg-emerald-50 border border-emerald-200/80 text-emerald-700 hover:bg-emerald-600 hover:text-white px-3 py-1.5 rounded-lg font-bold flex items-center gap-1 transition-all shadow-sm w-fit"
                  >
                    <DollarSign size={12} /> {isPkgDeducted ? '加購周邊 / 收銀' : '單次收銀結帳'}
                  </button>

                  {isPkgDeducted ? (
                    <span className="text-xs bg-stone-100 border border-stone-200/80 text-slate-600 px-3 py-1.5 rounded-lg font-bold">
                      🎫 本次已核銷套票 1 堂
                    </span>
                  ) : (
                    <div className="flex gap-2 flex-wrap items-center">
                      {cust && cust.remainingSessions > 0 && (
                        <button
                          type="button"
                          disabled={isProcessingPkg}
                          onClick={() => handleDeductPackage(appt, cust)}
                          className="text-xs bg-amber-50 border border-amber-300/80 text-amber-800 hover:bg-amber-500 hover:text-white disabled:opacity-50 px-3 py-1.5 rounded-lg font-black flex items-center gap-1 transition-all shadow-sm w-fit tabular-nums"
                        >
                          <Ticket size={12} /> 本人扣抵 (剩 {cust.remainingSessions} 堂)
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={isProcessingPkg}
                        onClick={() => handleDeductFamilyPackage(appt)}
                        className="text-xs bg-[#f6f5f0] border border-stone-200/80 text-[#192039] hover:bg-[#192039] hover:text-[#e3b5a1] disabled:opacity-50 px-3 py-1.5 rounded-lg font-bold flex items-center gap-1 transition-all shadow-sm w-fit"
                      >
                        <Users size={12} /> 親友代扣套票
                      </button>

                      {isAppointmentExtraTime(appt) && (
                        <span className="text-[11px] font-bold text-[#8e5b46] bg-[#fdf3e7] border border-[#e3b5a1]/60 px-2.5 py-1 rounded-lg">
                          含加時 30 分，核銷套票後別忘確認加時差額
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )}

              {appt.needs && (
                <div className="text-xs bg-[#f2ede3] p-2.5 rounded-xl border border-stone-300/90 text-slate-600 mb-2 leading-relaxed whitespace-pre-line">
                  預約備註：{appt.needs}
                </div>
              )}

              <div className="flex gap-2 border-t border-stone-100 pt-3 mt-3 flex-wrap items-center justify-between">
                <div className="flex gap-2 flex-wrap">
                  {isMemberCodeId(appt.phone) ? (
                    appt.guardianPhone ? (
                      <a
                        href={`tel:${appt.guardianPhone}`}
                        className="text-xs bg-emerald-50 border border-emerald-200/80 text-emerald-700 hover:bg-emerald-600 hover:text-white px-3 py-1.5 rounded-lg font-bold flex items-center gap-1 transition-all"
                      >
                        <Phone size={12} /> 撥家屬{appt.guardianName ? `（${appt.guardianName}）` : ''}
                      </a>
                    ) : (
                      <span className="text-xs bg-[#f2ede3] border border-stone-300 text-[#192039] px-3 py-1.5 rounded-lg font-bold tabular-nums">
                        會員號：{formatClientContactDisplay(appt.phone)}
                      </span>
                    )
                  ) : (
                    <a
                      href={`tel:${appt.phone}`}
                      className="text-xs bg-emerald-50 border border-emerald-200/80 text-emerald-700 hover:bg-emerald-600 hover:text-white px-3 py-1.5 rounded-lg font-bold flex items-center gap-1 transition-all"
                    >
                      <Phone size={12} /> 撥打
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => handleOpenHistoryModal(appt.phone)}
                    className="text-xs bg-[#f6f5f0] border border-stone-200/80 text-slate-700 hover:bg-stone-200/70 px-3 py-1.5 rounded-lg font-bold flex items-center gap-1 transition-all"
                  >
                    <Clipboard size={12} /> 查看歷史 & 備註
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenMedicalRecord}
                    className="text-xs bg-[#151b2b] text-[#e3b5a1] hover:bg-[#202942] border border-[#e3b5a1]/25 px-3 py-1.5 rounded-lg font-bold flex items-center gap-1 transition-all shadow-sm"
                  >
                    <Activity size={12} /> {isRecordDone ? '檢視紀錄／同意書' : '撰寫服務紀錄'}
                  </button>
                  <a
                    href={generateStaffGoogleCalendarLink(appt)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs bg-white text-[#192039] hover:bg-[#f6f5f0] border border-stone-200/80 hover:border-[#e3b5a1] px-3 py-1.5 rounded-lg font-bold flex items-center gap-1 transition-all"
                    title="將此預約加入 Google 日曆"
                  >
                    <Calendar size={12} className="text-[#9aa486]" /> Google 日曆
                  </a>

                  {apptFilter !== 'past' &&
                    appt.status !== '已報到' &&
                    appt.status !== '已完成' &&
                    appt.status !== '已取消' && (
                      <button
                        type="button"
                        disabled={isUpdatingStatus}
                        onClick={() => handleUpdateApptStatus(appt, '已報到')}
                        className="text-xs bg-blue-50 border border-blue-200/80 text-blue-700 hover:bg-blue-600 hover:text-white disabled:opacity-50 px-3 py-1.5 rounded-lg font-bold flex items-center gap-1 transition-all"
                      >
                        📍 報到
                      </button>
                    )}

                  {apptFilter !== 'past' &&
                    appt.status !== '已完成' &&
                    appt.status !== '已取消' && (
                      <button
                        type="button"
                        disabled={isUpdatingStatus}
                        onClick={() => handleUpdateApptStatus(appt, '已完成')}
                        className="text-xs bg-[#9aa486]/15 border border-[#9aa486]/45 text-[#4a5738] hover:bg-[#9aa486] hover:text-white disabled:opacity-50 px-3 py-1.5 rounded-lg font-bold flex items-center gap-1 transition-all"
                      >
                        ✓ 完成
                      </button>
                    )}

                  {apptFilter !== 'past' && appt.status !== '已取消' && (
                    <button
                      type="button"
                      onClick={() => handleOpenEditModal(appt)}
                      className="text-xs bg-amber-50 border border-amber-200/80 text-amber-700 hover:bg-amber-500 hover:text-white px-3 py-1.5 rounded-lg font-bold flex items-center gap-1 transition-all shadow-sm"
                    >
                      <Edit2 size={12} /> 改期
                    </button>
                  )}
                  {apptFilter !== 'past' && appt.status !== '已取消' && (
                    <button
                      type="button"
                      disabled={isUpdatingStatus}
                      onClick={async () => {
                        if (
                          await confirmDialog(
                            `確定要取消 ${appt.name} (${appt.date} ${appt.exactDisplayTime || ''}) 的預約嗎？`
                          )
                        ) {
                          handleUpdateApptStatus(appt, '已取消');
                        }
                      }}
                      className="text-xs bg-rose-50 border border-rose-200/80 text-rose-600 hover:bg-rose-500 hover:text-white disabled:opacity-50 px-3 py-1.5 rounded-lg font-bold flex items-center gap-1 transition-all"
                    >
                      <Trash size={12} /> 取消
                    </button>
                  )}
                </div>

                {apptFilter === 'past' && (
                  <button
                    type="button"
                    onClick={() =>
                      generatePostSessionAdvice(appt.id, appt.name, appt.serviceType, appt.needs)
                    }
                    className="text-xs bg-[#192039] text-[#e3b5a1] hover:bg-[#232d48] px-3 py-1.5 rounded-lg font-bold flex items-center gap-1 transition-all shadow-sm"
                  >
                    <Sparkles size={12} /> ✨ 產生課後溫馨建議
                  </button>
                )}
              </div>

              {adviceMap[appt.id] && (
                <div className="mt-3 p-4 bg-[#f6f5f0] border border-[#e3b5a1]/50 rounded-xl relative group animate-fade-up">
                  <p className="text-[13px] text-[#192039] font-medium whitespace-pre-line leading-relaxed pb-6">
                    {adviceMap[appt.id]}
                  </p>
                  <button
                    type="button"
                    onClick={() => copyAdvice(appt.id)}
                    className="absolute bottom-3 right-3 text-xs bg-white text-[#192039] border border-[#e3b5a1] px-3 py-1.5 rounded-lg font-bold hover:bg-[#e3b5a1]/20 flex items-center gap-1 shadow-sm transition-all"
                  >
                    <Copy size={12} /> 複製訊息
                  </button>
                </div>
              )}
            </div>
          </div>
        );
      })}

      {/* 本月預約訂單管理（預設收合） */}
      <div className="bg-white rounded-2xl border border-stone-200/75 shadow-[0_2px_12px_-4px_rgba(11,22,40,0.06)] mt-6 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-4 bg-[#faf9f6]">
          <button
            type="button"
            onClick={() => setIsMonthlyOrdersOpen((prev) => !prev)}
            aria-expanded={isMonthlyOrdersOpen}
            className="flex items-center gap-2.5 text-left min-w-0 flex-1 group"
          >
            <h3 className="text-base sm:text-lg font-black text-[#192039] tabular-nums truncate">
              📅 預約訂單管理 ({selectedMonth})
            </h3>
            <span className="px-2 py-0.5 rounded-full bg-[#0b1628] text-[#e3b5a1] text-[11px] font-black tabular-nums shrink-0">
              {monthlyFilteredOrders.length} 筆
            </span>
            <ChevronDown
              size={18}
              className={`text-slate-400 group-hover:text-[#0b1628] transition-transform duration-200 shrink-0 ${
                isMonthlyOrdersOpen ? 'rotate-180 text-[#0b1628]' : ''
              }`}
            />
          </button>
          {typeof setSelectedMonth === 'function' && availableMonths.length > 0 && (
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="px-3 py-1.5 bg-white border border-stone-200/80 rounded-xl font-bold text-xs sm:text-sm text-[#192039] outline-none focus:ring-2 focus:ring-[#e3b5a1]/60 tabular-nums shrink-0"
            >
              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  {m} 月份 ({m === selectedMonth ? `${monthlyFilteredOrders.length} 筆` : '切換'})
                </option>
              ))}
            </select>
          )}
        </div>
        {isMonthlyOrdersOpen && (
          <div className="p-4 sm:p-6 pt-3 border-t border-stone-200/75 space-y-3">
            {monthlyFilteredOrders.length === 0 ? (
              <p className="text-slate-500 text-center py-4">本月目前尚無預約記錄</p>
            ) : (
              monthlyFilteredOrders.map((appt) => (
                <div
                  key={appt.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between p-4 bg-[#f6f5f0] rounded-xl border border-stone-200/80 hover:border-[#9aa486]/70 transition-all duration-200 gap-3"
                >
                  <button
                    type="button"
                    onClick={() => handleOpenRebookModal(appt)}
                    className="text-xs bg-white border border-stone-200/80 text-[#192039] hover:bg-[#0b1628] hover:text-[#e3b5a1] px-3 py-1.5 rounded-lg font-bold flex items-center gap-1 transition-all shadow-sm w-fit"
                  >
                    <CalendarPlus size={12} /> 現場預約下次
                  </button>
                  <div className="flex-1 sm:ml-2">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <span className="font-bold text-[#192039] tabular-nums">{appt.date}</span>
                      <span className="text-sm bg-white border border-stone-200/80 text-slate-700 px-2 py-0.5 rounded-md font-medium tabular-nums">
                        {appt.exactDisplayTime ||
                          (Array.isArray(appt.timeSlots) ? appt.timeSlots.join(', ') : appt.timeSlots)}
                      </span>
                      <span
                        className={`text-xs px-2.5 py-0.5 rounded-full font-bold ${
                          appt.status === '已取消'
                            ? 'bg-rose-100 text-rose-600'
                            : appt.status === '已完成'
                              ? 'bg-emerald-100 text-emerald-700'
                              : appt.status === '已報到'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-blue-100 text-blue-700'
                        }`}
                      >
                        {appt.status === 'confirmed' ? '已預約' : appt.status || '已預約'}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-slate-700">
                      {appt.name} (<span className="tabular-nums">{maskPhone ? maskClientPhone(appt.phone) : appt.phone}</span>) -{' '}
                      <span className="text-[#7e8a69] font-bold">{appt.serviceType}</span>
                      <span className="ml-2 text-[11px] bg-white text-[#192039] px-2 py-0.5 rounded border border-stone-200/80 font-bold">
                        指定：{appt.advisorName}
                      </span>
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleUpdateApptStatus(appt, '已完成')}
                      disabled={isUpdatingStatus || appt.status === '已完成' || appt.status === '已取消'}
                      className="px-3 py-1.5 text-sm font-bold rounded-lg bg-[#9aa486] text-white hover:bg-[#868f74] disabled:opacity-50 transition-colors"
                    >
                      ✓ 完成
                    </button>
                    <button
                      type="button"
                      onClick={() => handleUpdateApptStatus(appt, '已取消')}
                      disabled={isUpdatingStatus || appt.status === '已取消'}
                      className="px-3 py-1.5 text-sm font-bold rounded-lg bg-rose-100 text-rose-600 hover:bg-rose-200 disabled:opacity-50 transition-colors"
                    >
                      ✕ 取消
                    </button>
                    {appt.status === '已取消' && (
                      <button
                        type="button"
                        onClick={() => handleDelete(appt)}
                        className="px-3 py-1.5 text-sm font-bold rounded-lg bg-stone-200 text-slate-600 hover:bg-stone-300 hover:text-rose-600 transition-colors shadow-sm"
                      >
                        🗑️ 刪除
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
