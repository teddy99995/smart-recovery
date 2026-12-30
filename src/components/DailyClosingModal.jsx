import { showToast } from '../utils/uiFeedback';
import { useState, useMemo } from 'react';
import {
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  X,
  Check,
  FileWarning,
  DollarSign,
  ChevronDown
} from 'lucide-react';
import { doc, setDoc } from 'firebase/firestore';
import { db } from '../config/firebase';
import {
  normalizeContact,
  getLocalDateStr,
  extractRecordDateStr,
  copyToClipboard
} from '../utils/shared';
import { sendWebhook } from '../utils/webhook';
import { logAuditEvent } from '../utils/audit';

const getNextDateStr = (dateStr) => {
  const parts = String(dateStr || '').split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return '';
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
};

const formatTaipeiNowStamp = () => {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Taipei',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).formatToParts(new Date());
    const pick = (type) => parts.find((p) => p.type === type)?.value || '00';
    let h = Number(pick('hour'));
    if (h === 24) h = 0;
    return `${pick('year')}-${pick('month')}-${pick('day')} ${String(h).padStart(2, '0')}:${pick('minute')}`;
  } catch {
    return getLocalDateStr();
  }
};

export default function DailyClosingModal({
  appointments = [],
  revenueRecords = [],
  schedules = [],
  currentUser,
  onClose
}) {
  const [targetDate, setTargetDate] = useState(() => getLocalDateStr());
  const [closingNote, setClosingNote] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [savedDone, setSavedDone] = useState(false);
  const [isDetailOpen, setIsDetailOpen] = useState(false);

  const report = useMemo(() => {
    const dayAppts = (appointments || [])
      .filter((a) => a.date === targetDate && a.status !== '已取消')
      .sort((a, b) =>
        String(a.exactDisplayTime || '').localeCompare(String(b.exactDisplayTime || ''))
      );

    const dayRevs = (revenueRecords || []).filter(
      (r) => extractRecordDateStr(r) === targetDate
    );

    let cashTotal = 0;
    let transferTotal = 0;
    let otherPayTotal = 0;
    let totalRevenue = 0;
    const unlinkedPaidPhones = new Set();
    const paidApptIds = new Set();

    dayRevs.forEach((r) => {
      const amt = Number(r.finalAmount ?? r.amount ?? 0);
      totalRevenue += amt;
      const pm = String(r.paymentMethod || '');
      if (pm.includes('現金')) cashTotal += amt;
      else if (pm.includes('轉帳') || pm.includes('匯款')) transferTotal += amt;
      else otherPayTotal += amt;

      const linkedId = r.appointmentId || r.apptId || '';
      if (linkedId && !r.isPackageDeduction) {
        paidApptIds.add(linkedId);
      } else if (!linkedId && !r.isPackageDeduction) {
        const normP = normalizeContact(r.customerPhone || '');
        if (normP) unlinkedPaidPhones.add(normP);
      }
    });

    const cashPct = totalRevenue > 0 ? Math.round((cashTotal / totalRevenue) * 100) : 0;
    const transferPct = totalRevenue > 0 ? Math.round((transferTotal / totalRevenue) * 100) : 0;
    const otherPct = totalRevenue > 0 ? Math.max(0, 100 - cashPct - transferPct) : 0;

    let pkgDeductedCount = 0;
    const missingBilling = [];
    const missingRecord = [];

    const checkedRows = dayAppts.map((appt) => {
      const normP = normalizeContact(appt.phone || '');
      const hasPkg = Boolean(appt.packageDeducted);
      if (hasPkg) pkgDeductedCount++;
      const hasPos = paidApptIds.has(appt.id) || Boolean(!hasPkg && normP && unlinkedPaidPhones.has(normP));
      const billingOk = hasPkg || hasPos;
      const recordOk = Boolean(appt.isRecordWritten);

      if (!billingOk) missingBilling.push(appt);
      if (!recordOk) missingRecord.push(appt);

      return {
        ...appt,
        hasPkg,
        hasPos,
        billingOk,
        recordOk
      };
    });

    const tomorrowDate = getNextDateStr(targetDate);
    const tomorrowAppts = tomorrowDate
      ? (appointments || []).filter((a) => a.date === tomorrowDate && a.status !== '已取消')
      : [];
    const tomorrowSchedules = tomorrowDate
      ? (schedules || []).filter(
          (s) => s.date === tomorrowDate && Array.isArray(s.slots) && s.slots.length > 0
        )
      : [];
    const tomorrowAdvisorCount = new Set(tomorrowSchedules.map((s) => s.advisorId)).size;
    const tomorrowBookedSlots = tomorrowAppts.reduce(
      (sum, a) => sum + (Array.isArray(a.timeSlots) ? a.timeSlots.length : 0),
      0
    );
    const tomorrowTotalSlots = tomorrowSchedules.reduce((sum, s) => sum + s.slots.length, 0);
    const tomorrowUtilizationPct =
      tomorrowTotalSlots > 0
        ? Math.min(100, Math.round((tomorrowBookedSlots / tomorrowTotalSlots) * 100))
        : 0;

    return {
      dayAppts: checkedRows,
      dayRevs,
      totalRevenue,
      cashTotal,
      transferTotal,
      otherPayTotal,
      cashPct,
      transferPct,
      otherPct,
      pkgDeductedCount,
      missingBilling,
      missingRecord,
      tomorrowDate,
      tomorrowApptsCount: tomorrowAppts.length,
      tomorrowAdvisorCount,
      tomorrowTotalSlots,
      tomorrowUtilizationPct,
      isAllClean: missingBilling.length === 0 && missingRecord.length === 0
    };
  }, [appointments, revenueRecords, schedules, targetDate]);

  const buildSummaryText = () => {
    const taipeiNow = formatTaipeiNowStamp();
    const lines = [
      `【智理運動恢復｜執行長日結營運戰報】${targetDate}`,
      `台北關帳時間：${taipeiNow}｜關帳人員：${currentUser?.name || '管理員'}`,
      '────────────────────',
      `當日實收總額：NT$ ${report.totalRevenue.toLocaleString()}`,
      `  ・現金：NT$ ${report.cashTotal.toLocaleString()} (${report.cashPct}%)`,
      `  ・轉帳：NT$ ${report.transferTotal.toLocaleString()} (${report.transferPct}%)`,
      ...(report.otherPayTotal > 0
        ? [`  ・其他：NT$ ${report.otherPayTotal.toLocaleString()} (${report.otherPct}%)`]
        : []),
      `當日有效預約：${report.dayAppts.length} 筆｜套票核銷：${report.pkgDeductedCount} 堂`,
      '────────────────────',
      report.missingBilling.length === 0
        ? '收銀與扣堂防漏：全數核對無漏單'
        : `待確認收銀／扣堂 (${report.missingBilling.length} 筆)：` +
          report.missingBilling.map((a) => `${a.name}(${a.exactDisplayTime || ''})`).join('、'),
      report.missingRecord.length === 0
        ? '服務紀錄完整度：全數已撰寫'
        : `待補寫服務紀錄 (${report.missingRecord.length} 筆)：` +
          report.missingRecord.map((a) => `${a.name}(${a.advisorName || ''})`).join('、'),
      '────────────────────',
      `明日營運預告（${report.tomorrowDate || '明日'}）：有效預約 ${report.tomorrowApptsCount} 筆｜當班顧問 ${report.tomorrowAdvisorCount} 位｜排班滿載率 ${report.tomorrowTotalSlots > 0 ? `${report.tomorrowUtilizationPct}%` : '尚未排班'}`
    ];
    if (closingNote.trim()) {
      lines.push('', `交接備註：${closingNote.trim()}`);
    }
    return lines.join('\n');
  };

  const handleConfirmClosing = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const summaryText = buildSummaryText();
      const nowIso = new Date().toISOString();

      await setDoc(
        doc(db, 'daily_closings', targetDate),
        {
          date: targetDate,
          closedBy: currentUser?.name || currentUser?.id || 'admin',
          closedAt: nowIso,
          appointmentCount: report.dayAppts.length,
          pkgDeductedCount: report.pkgDeductedCount,
          totalRevenue: report.totalRevenue,
          cashTotal: report.cashTotal,
          transferTotal: report.transferTotal,
          otherPayTotal: report.otherPayTotal,
          missingBillingCount: report.missingBilling.length,
          missingRecordCount: report.missingRecord.length,
          note: closingNote.trim(),
          summaryText
        },
        { merge: true }
      );

      await logAuditEvent(db, {
        actor: currentUser,
        action: 'daily_closing',
        targetType: 'daily_closing',
        targetId: targetDate,
        summary: `完成 ${targetDate} 日結關帳｜實收 $${report.totalRevenue.toLocaleString()}｜預約 ${report.dayAppts.length} 筆｜未結警示 ${report.missingBilling.length} 筆`
      });

      sendWebhook({
        action: 'daily_closing',
        date: targetDate,
        totalRevenue: report.totalRevenue,
        summaryText
      });

      await copyToClipboard(summaryText);
      setSavedDone(true);
      setTimeout(() => setSavedDone(false), 3500);
    } catch (err) {
      showToast('日結封存失敗：' + err.message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-[#070d18]/75 backdrop-blur-sm flex items-end sm:items-center justify-center z-[230] p-0 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-[#faf9f6] border-t sm:border border-[#e3b5a1]/35 rounded-t-[28px] sm:rounded-3xl w-full sm:max-w-2xl shadow-[0_-20px_50px_rgba(0,0,0,0.6)] sm:shadow-2xl overflow-hidden sm:my-auto max-h-[92dvh] flex flex-col animate-sheet-up sm:animate-fade-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="brand-card-surface text-white px-5 sm:px-6 pt-3 pb-4 border-b border-[#e3b5a1]/20 shrink-0">
          <div className="w-10 h-1 rounded-full bg-white/25 mx-auto mb-3 sm:hidden" />
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#e3b5a1]/15 border border-[#e3b5a1]/30 text-[#e3b5a1] flex items-center justify-center shrink-0">
                <ShieldCheck size={20} />
              </div>
              <div>
                <h3 className="text-base sm:text-lg font-black tracking-tight">打烊一鍵日結與防漏核對</h3>
                <p className="text-[11px] text-[#e3b5a1]/85 font-semibold">
                  自動交叉比對預約、POS 收銀、套票扣堂與服務紀錄
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white/80 transition-colors"
              aria-label="關閉"
            >
              <X size={18} />
            </button>
          </div>
          <div className="brand-hairline w-full mt-3 opacity-80" />
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-stone-200/80">
            <label className="text-xs font-black text-[#192039]">選擇核對日期：</label>
            <input
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className="px-3.5 py-2 rounded-xl bg-[#f6f5f0] border border-stone-200/90 text-sm font-bold text-[#192039] outline-none focus:ring-2 focus:ring-[#e3b5a1] tabular-nums"
            />
          </div>

          {/* 營收與扣堂總覽 */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white p-3.5 rounded-2xl border border-stone-200/80">
              <span className="text-[11px] font-bold text-slate-400 block">當日實收總額</span>
              <span className="text-lg font-black text-[#192039] tabular-nums">
                ${report.totalRevenue.toLocaleString()}
              </span>
            </div>
            <div className="bg-white p-3.5 rounded-2xl border border-stone-200/80">
              <span className="text-[11px] font-bold text-slate-400 block">現金點收</span>
              <span className="text-lg font-black text-emerald-700 tabular-nums">
                ${report.cashTotal.toLocaleString()}
              </span>
            </div>
            <div className="bg-white p-3.5 rounded-2xl border border-stone-200/80">
              <span className="text-[11px] font-bold text-slate-400 block">轉帳 / 其他</span>
              <span className="text-lg font-black text-slate-700 tabular-nums">
                ${(report.transferTotal + report.otherPayTotal).toLocaleString()}
              </span>
            </div>
            <div className="bg-white p-3.5 rounded-2xl border border-stone-200/80">
              <span className="text-[11px] font-bold text-slate-400 block">套票核銷堂數</span>
              <span className="text-lg font-black text-[#6c7858] tabular-nums">
                {report.pkgDeductedCount} 堂
              </span>
            </div>
          </div>

          {/* 明日營運預告 */}
          <div className="bg-gradient-to-r from-[#0b1628] to-[#192039] text-white rounded-2xl px-4 py-3 border border-[#e3b5a1]/25 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-[#e3b5a1] tracking-wide">
              明日營運預告（{report.tomorrowDate || '明日'}）
            </span>
            <div className="flex flex-wrap items-center gap-3 tabular-nums font-bold">
              <span>預約 {report.tomorrowApptsCount} 筆</span>
              <span className="text-white/40">|</span>
              <span>當班顧問 {report.tomorrowAdvisorCount} 位</span>
              <span className="text-white/40">|</span>
              <span className="text-[#dce7c9]">
                滿載率 {report.tomorrowTotalSlots > 0 ? `${report.tomorrowUtilizationPct}%` : '尚未排班'}
              </span>
            </div>
          </div>

          {/* 防漏警示橫幅 */}
          {report.isAllClean ? (
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex items-center gap-3 text-emerald-800">
              <CheckCircle2 size={22} className="text-emerald-600 shrink-0" />
              <div className="text-xs sm:text-sm font-bold">
                太棒了！{targetDate} 共 {report.dayAppts.length} 筆預約皆已完成收銀／扣堂與服務紀錄，零漏單！
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              {report.missingBilling.length > 0 && (
                <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex items-start gap-3 text-rose-800">
                  <AlertTriangle size={20} className="text-rose-600 shrink-0 mt-0.5" />
                  <div className="text-xs sm:text-sm">
                    <p className="font-black">
                      🔴 發現 {report.missingBilling.length} 筆預約尚未有 POS 收銀或套票扣堂紀錄：
                    </p>
                    <p className="mt-1 font-bold">
                      {report.missingBilling
                        .map((a) => `${a.exactDisplayTime || ''} ${a.name}（${a.advisorName || ''}）`)
                        .join('、')}
                    </p>
                  </div>
                </div>
              )}
              {report.missingRecord.length > 0 && (
                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start gap-3 text-amber-900">
                  <FileWarning size={20} className="text-amber-600 shrink-0 mt-0.5" />
                  <div className="text-xs sm:text-sm">
                    <p className="font-black">
                      🟡 有 {report.missingRecord.length} 筆預約尚待顧問補寫服務紀錄：
                    </p>
                    <p className="mt-1 font-bold">
                      {report.missingRecord
                        .map((a) => `${a.exactDisplayTime || ''} ${a.name}（${a.advisorName || ''}）`)
                        .join('、')}
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 逐筆明細（預設收合） */}
          <div className="bg-white rounded-2xl border border-stone-200/80 overflow-hidden">
            <button
              type="button"
              onClick={() => setIsDetailOpen((prev) => !prev)}
              aria-expanded={isDetailOpen}
              className="w-full px-4 py-3 bg-[#f6f5f0] hover:bg-[#efece4] transition-colors flex items-center justify-between gap-2 text-left"
            >
              <span className="text-xs font-black text-[#192039] tabular-nums">
                當日預約逐筆核對明細 ({report.dayAppts.length} 筆)
              </span>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-500 shrink-0">
                <span>{isDetailOpen ? '收合' : '展開明細'}</span>
                <ChevronDown
                  size={15}
                  className={`transition-transform duration-200 ${isDetailOpen ? 'rotate-180 text-[#0b1628]' : ''}`}
                />
              </span>
            </button>
            {isDetailOpen && (
              <div className="border-t border-stone-200/80">
                {report.dayAppts.length === 0 ? (
                  <p className="p-6 text-center text-xs font-bold text-slate-400">
                    此日期無有效預約紀錄
                  </p>
                ) : (
                  <div className="divide-y divide-stone-100 max-h-56 overflow-y-auto">
                    {report.dayAppts.map((a) => (
                      <div
                        key={a.id}
                        className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-black text-[#192039] tabular-nums">
                            {a.exactDisplayTime || '--:--'}
                          </span>
                          <span className="font-bold text-[#192039]">{a.name}</span>
                          <span className="text-slate-400 font-semibold">· {a.advisorName}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded-full font-bold ${
                              a.billingOk
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-rose-100 text-rose-700 font-black'
                            }`}
                          >
                            {a.hasPkg ? '🎫 已扣堂' : a.hasPos ? '💰 已收銀' : '🔴 未結帳'}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full font-bold ${
                              a.recordOk
                                ? 'bg-stone-100 text-slate-600'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {a.recordOk ? '📋 已寫紀錄' : '🟡 待寫紀錄'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 交接備註 */}
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">
              今日打烊交接備註（選填，將同步封存至財務稽核紀錄）：
            </label>
            <input
              type="text"
              value={closingNote}
              onChange={(e) => setClosingNote(e.target.value)}
              placeholder="例如：零用金點收無誤、毛巾已送洗..."
              className="w-full px-3.5 py-2.5 bg-white border border-stone-200/90 rounded-xl text-sm outline-none focus:ring-2 focus:ring-[#e3b5a1]"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:pb-4 bg-white border-t border-stone-200/80 flex flex-col sm:flex-row gap-2.5 shrink-0">
          <button
            type="button"
            disabled={isSaving}
            onClick={handleConfirmClosing}
            className={`flex-1 py-3.5 px-4 rounded-xl font-black text-sm flex items-center justify-center gap-2 shadow-sm transition-all ${
              savedDone
                ? 'bg-emerald-600 text-white'
                : 'bg-[#0b1628] hover:bg-[#192039] text-[#e3b5a1] border border-[#e3b5a1]/30'
            }`}
          >
            {savedDone ? <Check size={17} /> : <DollarSign size={17} />}
            <span>
              {savedDone
                ? '已完成日結封存並複製日報！'
                : isSaving
                  ? '封存中...'
                  : '確認日結封存・複製日報並通報執行長'}
            </span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="sm:w-28 py-3.5 px-4 rounded-xl bg-[#f6f5f0] hover:bg-stone-200/75 text-slate-600 font-bold text-sm transition-colors"
          >
            關閉
          </button>
        </div>
      </div>
    </div>
  );
}
