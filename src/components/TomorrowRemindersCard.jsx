import { useState, useMemo } from 'react';
import {
  BellRing, CheckCircle2, Copy, Check, ChevronDown, ChevronUp, MessageCircle, Calendar, Phone
} from 'lucide-react';
import {
  normalizeContact,
  canonicalContactId,
  formatClientContactDisplay,
  getContactTypeMeta,
  getLocalDateStr,
  getDayLabel,
  copyToClipboard,
  buildTomorrowReminderText,
  generateStaffGoogleCalendarLink,
  compareSlots
} from '../utils/shared';

export default function TomorrowRemindersCard({
  appointments = [],
  customerByNormPhone = {},
  isBossOrAdmin,
  adminViewAdvisor,
  currentUser,
  onToggleReminded,
  onUnbindLine
}) {
  const [copiedId, setCopiedId] = useState('');
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);

  const tomorrowStr = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return getLocalDateStr(d);
  }, []);

  const tomorrowDayLabel = useMemo(() => {
    const info = getDayLabel(tomorrowStr);
    return info?.weekday ? `(週${info.weekday})` : '';
  }, [tomorrowStr]);

  const tomorrowList = useMemo(() => {
    return (appointments || [])
      .filter((a) => {
        if (a.date !== tomorrowStr) return false;
        if (a.status === '已取消' || a.status === '已完成') return false;
        if (!isBossOrAdmin && currentUser?.id && a.advisorId !== currentUser.id) return false;
        if (isBossOrAdmin && adminViewAdvisor && adminViewAdvisor !== 'all' && a.advisorId !== adminViewAdvisor) {
          return false;
        }
        return true;
      })
      .sort((a, b) =>
        compareSlots(
          a.exactDisplayTime || a.timeSlots?.[0] || '',
          b.exactDisplayTime || b.timeSlots?.[0] || ''
        )
      );
  }, [appointments, tomorrowStr, isBossOrAdmin, adminViewAdvisor, currentUser]);

  if (tomorrowList.length === 0) return null;

  const unremindedCount = tomorrowList.filter((a) => !a.isReminded).length;
  const allDone = unremindedCount === 0;

  const handleCopyAndMark = async (appt) => {
    const canonPhone = canonicalContactId(appt.phone || '');
    const customer = canonPhone
      ? customerByNormPhone[canonPhone] || customerByNormPhone[normalizeContact(appt.phone || '')]
      : null;
    const contactMeta = getContactTypeMeta(canonPhone);
    const isElderNoPhone = Boolean(
      appt.noPhone || customer?.noPhone || contactMeta.type === 'member_code'
    );
    const isLandline = contactMeta.type === 'landline';
    const guardianPhone = normalizeContact(appt.guardianPhone || customer?.guardianPhone || '');
    const useGuardianCopy = isElderNoPhone || (isLandline && Boolean(guardianPhone));
    const text = buildTomorrowReminderText(appt, customer, { forGuardian: useGuardianCopy });
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedId(appt.id);
      setTimeout(() => setCopiedId(''), 2500);
    }
    if (!appt.isReminded && onToggleReminded) {
      await onToggleReminded(appt, true);
    }
  };

  const handleCopyAllSummary = async () => {
    const lines = [
      `📅 明日預約提醒清單（${tomorrowStr} ${tomorrowDayLabel}）`,
      ...tomorrowList.map((a, idx) => {
        const timeText = a.exactDisplayTime || a.timeSlots?.[0] || '';
        const statusMark = a.isReminded ? '✅' : '⏳';
        return `${idx + 1}. ${statusMark} ${timeText}｜${a.name}（${a.serviceType || '一般'}）— ${a.advisorName || '未指派'}`;
      })
    ];
    const ok = await copyToClipboard(lines.join('\n'));
    if (ok) {
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2500);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-stone-200/80 shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)] overflow-hidden mb-5">
      <div
        onClick={() => setIsExpanded((prev) => !prev)}
        className={`px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 cursor-pointer select-none transition-colors ${
          allDone ? 'bg-[#f4f7f0]/90' : 'bg-[#192039] text-white'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
              allDone ? 'bg-[#9aa486]/20 text-[#4a5738]' : 'bg-[#e3b5a1]/20 text-[#e3b5a1]'
            }`}
          >
            {allDone ? <CheckCircle2 size={17} /> : <BellRing size={17} />}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className={`font-black text-sm ${allDone ? 'text-[#192039]' : 'text-white'}`}>
                明日預約提醒
              </span>
              <span
                className={`text-xs font-bold tabular-nums ${
                  allDone ? 'text-slate-500' : 'text-[#e3b5a1]'
                }`}
              >
                {tomorrowStr} {tomorrowDayLabel}
              </span>
              <span
                className={`text-[11px] font-black px-2 py-0.5 rounded-full tabular-nums ${
                  allDone
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-rose-500 text-white'
                }`}
              >
                {allDone
                  ? `✅ ${tomorrowList.length} 位皆已提醒`
                  : `待提醒 ${unremindedCount} / ${tomorrowList.length} 位`}
              </span>
            </div>
            <p className={`text-[11px] font-semibold mt-0.5 ${allDone ? 'text-[#5c674c]' : 'text-white/70'}`}>
              每日 13:30 自動透過 LINE OA 推播給已綁定客戶（無手機長輩自動提示改聯絡家屬）
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={handleCopyAllSummary}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition-all ${
              allDone
                ? 'bg-white border border-stone-200 text-slate-600 hover:bg-stone-50'
                : 'bg-white/10 hover:bg-white/15 text-[#e3b5a1] border border-white/10'
            }`}
          >
            {copiedSummary ? <Check size={13} /> : <Copy size={13} />}
            <span>{copiedSummary ? '已複製名單' : '複製名單'}</span>
          </button>
          <button
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            className={`p-1.5 rounded-lg transition-colors ${
              allDone ? 'text-slate-500 hover:bg-stone-200/60' : 'text-white/70 hover:bg-white/10'
            }`}
            aria-label="展開或收合明日提醒"
          >
            {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>
        </div>
      </div>

      {isExpanded && (
        <div className="p-3 sm:p-4 bg-[#faf9f6] divide-y divide-stone-200/70">
          {tomorrowList.map((appt) => {
            const canonPhone = canonicalContactId(appt.phone || '');
            const normPhone = normalizeContact(appt.phone || '');
            const customer = canonPhone
              ? customerByNormPhone[canonPhone] || customerByNormPhone[normPhone]
              : null;
            const contactMeta = getContactTypeMeta(canonPhone);
            const isElderNoPhone = Boolean(
              appt.noPhone || customer?.noPhone || contactMeta.type === 'member_code'
            );
            const isLandline = contactMeta.type === 'landline';
            const guardianName = String(appt.guardianName || customer?.guardianName || '').trim();
            const guardianPhone = normalizeContact(appt.guardianPhone || customer?.guardianPhone || '');
            const useGuardianCopy = isElderNoPhone || (isLandline && Boolean(guardianPhone));

            const isLineBound = Boolean(customer?.lineUserId);
            const isAutoReminded = appt.remindedBy === 'LINE OA 自動推播';
            const isFirstTime = appt.isFirstTime === 'yes' || appt.customerType === '首次評估';
            const needsIntake = isFirstTime && !appt.intakeCompleted && !customer?.signature;
            const isCopied = copiedId === appt.id;

            return (
              <div
                key={appt.id}
                className="py-2.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-black px-2 py-0.5 rounded-md bg-[#192039]/10 text-[#192039] tabular-nums">
                      {appt.exactDisplayTime || appt.timeSlots?.[0] || '未定時段'}
                    </span>
                    <span className="font-black text-sm text-[#192039]">{appt.name}</span>
                    {contactMeta.badge && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-[#f2ede3] text-[#192039] border border-stone-300">
                        {contactMeta.badge}
                      </span>
                    )}
                    {isLineBound ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#06C755]/15 text-[#059441] border border-[#06C755]/25">
                        <span>💚 已綁 LINE OA</span>
                        {isBossOrAdmin && onUnbindLine && (
                          <button
                            type="button"
                            onClick={() => onUnbindLine(canonPhone || normPhone, appt.name || canonPhone)}
                            className="ml-0.5 px-1.5 py-0.5 rounded-full bg-white/90 hover:bg-rose-50 text-rose-600 border border-rose-200/80 text-[10px] font-black transition-colors"
                            title="僅管理員／執行長可用：解除此客戶的官方 LINE 綁定"
                          >
                            解綁
                          </button>
                        )}
                      </span>
                    ) : isElderNoPhone || isLandline ? (
                      guardianPhone ? (
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#faf1ec] text-[#7c5340] border border-[#e3b5a1] tabular-nums">
                          👨‍👩‍👧 改聯絡家屬{guardianName ? `（${guardianName}）` : ''} {formatClientContactDisplay(guardianPhone)}
                        </span>
                      ) : isLandline ? (
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 tabular-nums">
                          📞 市話（{formatClientContactDisplay(canonPhone)}）需致電提醒
                        </span>
                      ) : (
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                          🪪 無手機・尚未填家屬電話
                        </span>
                      )
                    ) : (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-stone-200/70 text-slate-500">
                        未綁 LINE（需手動提醒）
                      </span>
                    )}
                    <span className="text-xs font-bold text-slate-500">
                      {appt.serviceType || '一般服務'}
                    </span>
                    {appt.advisorName && (
                      <span className="text-[11px] font-bold text-slate-400">
                        · {appt.advisorName}
                      </span>
                    )}
                    {appt.isReminded ? (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700">
                        {isAutoReminded ? '✅ 已自動推播' : '✅ 已提醒'}
                      </span>
                    ) : (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                        ⏳ 待提醒
                      </span>
                    )}
                    {appt.clientConfirmed && (
                      <span className="text-[11px] font-black px-2 py-0.5 rounded-full bg-[#06C755]/15 text-[#057a35] border border-[#06C755]/30">
                        💚 已確認出席
                      </span>
                    )}
                  </div>
                  {needsIntake && (
                    <p className="text-[11px] font-bold text-[#6c7858]">
                      ✨ 首次體驗且尚未填寫行前評估表，複製提醒時將自動附上預填連結
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                  {(isElderNoPhone || isLandline) && guardianPhone ? (
                    <a
                      href={`tel:${guardianPhone}`}
                      className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-[#9aa486] hover:bg-[#849070] text-white transition-colors flex items-center gap-1 shadow-sm"
                      title={`撥打給家屬${guardianName ? `（${guardianName}）` : ''}`}
                    >
                      <Phone size={12} /> 撥打家屬
                    </a>
                  ) : isLandline ? (
                    <a
                      href={`tel:${canonPhone}`}
                      className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-[#9aa486] hover:bg-[#849070] text-white transition-colors flex items-center gap-1 shadow-sm"
                      title="撥打市話提醒"
                    >
                      <Phone size={12} /> 撥打市話
                    </a>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => handleCopyAndMark(appt)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all active:scale-95 ${
                      isCopied
                        ? 'bg-emerald-600 text-white'
                        : appt.isReminded
                        ? 'bg-white border border-stone-200 text-slate-600 hover:bg-stone-50'
                        : 'bg-[#192039] hover:bg-[#242e52] text-[#e3b5a1] shadow-sm'
                    }`}
                  >
                    {isCopied ? <Check size={13} /> : <MessageCircle size={13} />}
                    <span>
                      {isCopied
                        ? '已複製並標記'
                        : useGuardianCopy
                          ? appt.isReminded
                            ? '再次複製家屬提醒'
                            : '複製家屬提醒'
                          : appt.isReminded
                            ? '再次複製提醒'
                            : '複製明日提醒'}
                    </span>
                  </button>
                  <a
                    href={generateStaffGoogleCalendarLink(appt)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border border-stone-200 bg-white text-[#192039] hover:bg-[#f6f5f0] hover:border-[#e3b5a1] transition-colors flex items-center gap-1"
                    title="加入 Google 日曆"
                  >
                    <Calendar size={12} /> 日曆
                  </a>
                  <button
                    type="button"
                    onClick={() => onToggleReminded?.(appt, !appt.isReminded)}
                    className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border border-stone-200 bg-white text-slate-500 hover:text-[#192039] hover:bg-stone-50 transition-colors"
                    title={appt.isReminded ? '改回未提醒' : '手動標記已提醒'}
                  >
                    {appt.isReminded ? '取消標記' : '標記已提醒'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
