import { useState } from 'react';
import {
  Settings,
  Sliders,
  ShieldCheck,
  MessageCircle,
  Check,
  ChevronDown,
  ChevronsUpDown,
  Megaphone,
  Users,
  ShieldAlert,
  Package,
  RefreshCw,
  Monitor,
  Smartphone,
  LogOut,
  Trash2,
  Lock,
  FlaskConical,
  RotateCcw,
  Copy,
  ExternalLink
} from 'lucide-react';
import { db } from '../config/firebase';
import { SUITE_URLS, copyToClipboard } from '../utils/shared';
import { openWithSso } from '../utils/sso';
import { showToast } from '../utils/uiFeedback';
import { TEST_CLIENT_PROFILES } from '../utils/testClients';

const formatDeviceTime = (ts) => {
  if (!ts) return '未知時間';
  const d = typeof ts === 'number' ? new Date(ts) : new Date(String(ts));
  if (Number.isNaN(d.getTime())) return '未知時間';
  return d.toLocaleString('zh-TW', {
    timeZone: 'Asia/Taipei',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });
};

function SettingsAccordion({
  isOpen,
  onToggle,
  icon,
  title,
  summary,
  accentClass = 'bg-[#faf9f6] border-stone-200/80',
  children
}) {
  return (
    <section
      className={`rounded-2xl border overflow-hidden transition-all duration-200 ${accentClass}`}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        className="w-full px-4 py-3.5 sm:px-5 sm:py-4 flex items-center justify-between gap-3 text-left hover:bg-black/[0.02] transition-colors"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-white border border-stone-200/80 flex items-center justify-center shrink-0 shadow-sm">
            {icon}
          </div>
          <div className="min-w-0">
            <h3 className="font-black text-[#192039] text-sm sm:text-base leading-snug truncate">
              {title}
            </h3>
            {summary && (
              <p className="text-[11px] sm:text-xs font-semibold text-slate-500 truncate mt-0.5">
                {summary}
              </p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="hidden sm:inline text-[11px] font-bold text-slate-400">
            {isOpen ? '收合' : '展開'}
          </span>
          <span
            className={`w-7 h-7 rounded-lg bg-white border border-stone-200/80 flex items-center justify-center text-slate-500 transition-transform duration-200 ${
              isOpen ? 'rotate-180 text-[#192039]' : ''
            }`}
          >
            <ChevronDown size={15} />
          </span>
        </div>
      </button>

      {isOpen && (
        <div className="px-4 pb-4 sm:px-5 sm:pb-5 pt-2 border-t border-stone-200/60">
          {children}
        </div>
      )}
    </section>
  );
}

function ToggleRow({ checked, onChange, title, description }) {
  return (
    <label className="flex items-start justify-between gap-3 p-3.5 rounded-xl bg-white border border-stone-200/80 hover:border-[#e3b5a1]/80 transition-colors cursor-pointer">
      <div className="min-w-0">
        <div className="text-xs sm:text-sm font-bold text-[#192039]">{title}</div>
        {description && (
          <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5 leading-relaxed">
            {description}
          </p>
        )}
      </div>
      <span className="relative inline-flex items-center shrink-0 mt-0.5">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="sr-only peer"
        />
        <span className="w-10 h-6 bg-stone-200 peer-checked:bg-[#192039] rounded-full transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:w-5 after:h-5 after:rounded-full after:bg-white after:shadow-sm after:transition-transform peer-checked:after:translate-x-4" />
      </span>
    </label>
  );
}

export default function SystemSettingsView({
  studioConfig,
  studioConfigDraft,
  setStudioConfigDraft,
  studioConfigSaved,
  isSavingStudioConfig,
  handleSaveStudioConfig,
  isRotatingStoreKey,
  handleRotateStoreKey,
  currentUser = null,
  currentDeviceId = '',
  teamMembers = [],
  handleRevokeKioskDevice,
  handleRevokeAllKioskDevices,
  handleRevokeStaffDevice,
  handleForceLogoutMember,
  handleForceLogoutAllOtherDevices,
  isManagingTestClients = false,
  handleToggleTestClients,
  handleResetTestClients,
  handlePurgeTestClients,
  onNavigateTab
}) {
  const [openSections, setOpenSections] = useState({
    privacyDevices: false,
    bookingRules: false,
    permissions: false,
    lineNotify: false,
    testMode: false,
    security: false
  });

  const toggleSection = (key) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const allExpanded = Object.values(openSections).every(Boolean);
  const toggleAllSections = () => {
    const next = !allExpanded;
    setOpenSections({
      privacyDevices: next,
      bookingRules: next,
      permissions: next,
      lineNotify: next,
      testMode: next,
      security: next
    });
  };

  const boundKioskDevices = Array.isArray(studioConfig?.boundKioskDevices)
    ? studioConfig.boundKioskDevices
    : [];
  const totalStaffDevices = teamMembers.reduce(
    (sum, m) => sum + (Array.isArray(m.boundDevices) ? m.boundDevices.length : 0),
    0
  );
  const idleMinutes =
    studioConfigDraft.staffIdleLogoutMinutes !== undefined
      ? Number(studioConfigDraft.staffIdleLogoutMinutes)
      : 120;

  const minHours = Number(studioConfigDraft.selfRescheduleMinHours) || 24;
  const maxBookingDays =
    studioConfigDraft.publicBookingMaxDays !== undefined
      ? Math.max(7, Math.min(365, Math.round(Number(studioConfigDraft.publicBookingMaxDays) || 30)))
      : 30;
  const hasFreeNotify = Boolean(
    (studioConfigDraft.telegramBotToken && studioConfigDraft.telegramChatId) ||
      studioConfigDraft.discordWebhookUrl
  );
  const lineSummary = [
    studioConfigDraft.lineOaBasicId || '尚未填 @ID',
    hasFreeNotify ? '免費通知已啟用' : '僅基本通知'
  ].join(' · ');

  return (
    <div className="bg-white rounded-[24px] p-4 sm:p-6 md:p-8 border border-stone-200/80 shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)] m-3 sm:m-6 animate-fade-up space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="bg-gradient-to-br from-[#192039] to-[#263156] p-2.5 rounded-xl shrink-0 shadow-sm border border-[#e3b5a1]/25">
            <Settings className="text-[#e3b5a1]" size={21} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg sm:text-xl font-black text-[#192039] truncate">
                系統設定中心
              </h2>
              <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-[#192039] text-[#e3b5a1] tracking-wider">
                僅執行長／管理員可用
              </span>
            </div>
            <p className="text-[11px] font-bold text-slate-400 mt-0.5">
              免修改程式碼・直接調整預約規則、權限分級、公告橫幅與通知通道，儲存即全站生效
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={toggleAllSections}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#f6f5f0] hover:bg-[#e3b5a1]/25 border border-stone-200/80 text-xs font-bold text-[#192039] transition-colors shrink-0"
        >
          <ChevronsUpDown size={14} className="text-[#8e5b46]" />
          {allExpanded ? '全部收合' : '全部展開'}
        </button>
      </div>

      <form onSubmit={handleSaveStudioConfig} className="space-y-4">
        {/* 0. 裝置綁定管理與個資防護（預設收合） */}
        <SettingsAccordion
          isOpen={openSections.privacyDevices}
          onToggle={() => toggleSection('privacyDevices')}
          icon={<Lock size={18} className="text-[#192039]" />}
          title="裝置綁定管理與個資防護"
          summary={`報到平板 ${boundKioskDevices.length} 台 · 員工登入裝置 ${totalStaffDevices} 台 · ${studioConfigDraft.requirePassportNameVerify !== false ? '護照姓名核對已啟用' : '護照免核對'}`}
          accentClass="bg-gradient-to-br from-[#faf8f4] via-white to-[#f6f5f0] border-[#e3b5a1]/60"
        >
          <div className="space-y-4 pt-2">
            {/* Sub-card 1: 個資防護設定 */}
            <div className="bg-white border border-stone-200/80 rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs sm:text-sm font-black text-[#192039] flex items-center gap-1.5">
                    <ShieldCheck size={15} className="text-[#9aa486]" />
                    顧客個資與後台安全防護設定
                  </h4>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    調整下方開關與閒置登出時間後，請點頁面底部「儲存系統設定」套用。
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <ToggleRow
                  checked={studioConfigDraft.requirePassportNameVerify !== false}
                  onChange={(val) =>
                    setStudioConfigDraft((prev) => ({
                      ...prev,
                      requirePassportNameVerify: val
                    }))
                  }
                  title="護照查詢需核對姓名／姓氏（推薦開啟）"
                  description="防止他人隨意輸入門號查看預約、套票堂數、課後建議或誤按取消改期。"
                />
                <ToggleRow
                  checked={Boolean(studioConfigDraft.maskClientPhoneForStaff)}
                  onChange={(val) =>
                    setStudioConfigDraft((prev) => ({
                      ...prev,
                      maskClientPhoneForStaff: val
                    }))
                  }
                  title="非管理員預設遮罩顧客完整手機中間碼"
                  description="顧問與櫃檯於預約清單預設顯示 0912-***-678，降低客資外洩風險（撥號與查詢不受影響）。"
                />
              </div>

              <div className="bg-[#faf9f6] border border-stone-200/80 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-black text-[#192039]">
                    後台閒置自動安全登出（三系統同步）
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    超過設定時間無操作將自動登出，避免共用電腦／平板遺留客資畫面。
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {[
                    { value: 0, label: '關閉' },
                    { value: 30, label: '30 分' },
                    { value: 60, label: '60 分' },
                    { value: 120, label: '120 分' },
                    { value: 240, label: '240 分' }
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() =>
                        setStudioConfigDraft((prev) => ({
                          ...prev,
                          staffIdleLogoutMinutes: opt.value
                        }))
                      }
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black border tabular-nums transition-all ${
                        idleMinutes === opt.value
                          ? 'bg-[#192039] text-[#e3b5a1] border-[#192039]'
                          : 'bg-white text-slate-600 border-stone-200 hover:border-[#e3b5a1]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Sub-card 2: 店內常駐報到平板（Kiosk）清單與遠端解除 */}
            <div className="bg-white border border-stone-200/80 rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div>
                  <h4 className="text-xs sm:text-sm font-black text-[#192039] flex items-center gap-2">
                    <Monitor size={15} className="text-[#8e5b46]" />
                    已綁定店內報到平板（Kiosk）
                    <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-[#f6f5f0] border border-stone-200 text-[#192039] tabular-nums">
                      已綁定 {boundKioskDevices.length} 台
                    </span>
                  </h4>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    遠端解除後，該平板將立即退回鎖定畫面；不影響店內紙本立牌 QR。
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {handleRotateStoreKey && (
                    <button
                      type="button"
                      disabled={isRotatingStoreKey}
                      onClick={handleRotateStoreKey}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200/90 text-xs font-bold transition-colors disabled:opacity-50"
                    >
                      <RefreshCw size={12} className={isRotatingStoreKey ? 'animate-spin' : ''} />
                      {isRotatingStoreKey ? '輪換中...' : `輪換報到金鑰 (${studioConfig?.inStoreCheckinKey || 'SR-INSTORE-2026'})`}
                    </button>
                  )}
                  {handleRevokeAllKioskDevices && (
                    <button
                      type="button"
                      onClick={handleRevokeAllKioskDevices}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200/90 text-xs font-bold transition-colors"
                    >
                      <Trash2 size={12} />
                      一鍵解除全部報到平板
                    </button>
                  )}
                </div>
              </div>

              {boundKioskDevices.length === 0 ? (
                <div className="rounded-xl bg-[#faf9f6] border border-dashed border-stone-300/80 p-3.5 text-xs text-slate-500 leading-relaxed">
                  目前清單尚無已登記的報到平板。若先前曾綁定舊版平板（尚未登記於此清單），仍可點擊右上方「<strong className="text-rose-700">一鍵解除全部報到平板</strong>」立即強制解除所有舊平板綁定。
                </div>
              ) : (
                <div className="divide-y divide-stone-100 border border-stone-200/80 rounded-xl overflow-hidden">
                  {boundKioskDevices.map((dev) => (
                    <div
                      key={dev.deviceId}
                      className="px-3.5 py-2.5 bg-[#faf9f6]/60 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-black text-[#192039] flex items-center gap-1.5">
                          <Monitor size={13} className="text-[#9aa486] shrink-0" />
                          <span>{dev.label || '店內報到裝置'}</span>
                          <span className="text-[10px] font-bold text-slate-400 tabular-nums">
                            #{String(dev.deviceId || '').slice(-6)}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                          授權人員：{dev.boundBy || '管理員'} · 綁定時間：{formatDeviceTime(dev.boundAt)}
                        </div>
                      </div>
                      {handleRevokeKioskDevice && (
                        <button
                          type="button"
                          onClick={() => handleRevokeKioskDevice(dev.deviceId, dev.label)}
                          className="shrink-0 px-3 py-1.5 rounded-lg bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 text-[11px] font-bold transition-colors"
                        >
                          解除綁定
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Sub-card 3: 團隊已登入裝置清單與遠端強制登出 */}
            <div className="bg-white border border-stone-200/80 rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div>
                  <h4 className="text-xs sm:text-sm font-black text-[#192039] flex items-center gap-2">
                    <Smartphone size={15} className="text-[#192039]" />
                    團隊已登入裝置（三系統同步控管）
                    <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-[#f6f5f0] border border-stone-200 text-[#192039] tabular-nums">
                      {totalStaffDevices} 台連線裝置
                    </span>
                  </h4>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    若手機／平板遺失或有人員離職，可立即解除單一裝置或強制登出該成員所有裝置（預約／紀錄／財務同步生效）。
                  </p>
                </div>
                {handleForceLogoutAllOtherDevices && (
                  <button
                    type="button"
                    onClick={handleForceLogoutAllOtherDevices}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#192039] hover:bg-[#242e4f] text-[#e3b5a1] text-xs font-black transition-colors shadow-sm"
                  >
                    <LogOut size={12} />
                    強制登出所有其他裝置（保留本機）
                  </button>
                )}
              </div>

              <div className="space-y-2.5">
                {teamMembers.map((member) => {
                  const devices = Array.isArray(member.boundDevices) ? member.boundDevices : [];
                  return (
                    <div
                      key={member.id}
                      className="rounded-xl border border-stone-200/80 bg-[#faf9f6] p-3 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-xs font-black text-[#192039]">{member.name}</span>
                          <span className="text-[10px] font-bold text-slate-400">({member.id})</span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white border border-stone-200 text-slate-600 tabular-nums">
                            {devices.length} 台裝置
                          </span>
                        </div>
                        {handleForceLogoutMember && (
                          <button
                            type="button"
                            onClick={() => handleForceLogoutMember(member.id, member.name)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200/90 text-[11px] font-bold transition-colors"
                          >
                            <LogOut size={11} />
                            全部登出
                          </button>
                        )}
                      </div>

                      {devices.length === 0 ? (
                        <p className="text-[11px] text-slate-400 px-1">目前尚無已登記裝置（可點「全部登出」撤銷任何舊版登入狀態）</p>
                      ) : (
                        <div className="space-y-1.5">
                          {devices.map((dev) => {
                            const isThisDevice =
                              member.id === currentUser?.id &&
                              currentDeviceId &&
                              dev.deviceId === currentDeviceId;
                            return (
                              <div
                                key={`${member.id}-${dev.deviceId}`}
                                className="flex flex-wrap items-center justify-between gap-2 bg-white border border-stone-200/70 rounded-lg px-3 py-2"
                              >
                                <div className="min-w-0 flex flex-wrap items-center gap-1.5">
                                  <span className="text-xs font-bold text-[#192039]">
                                    {dev.label || '未知裝置'}
                                  </span>
                                  {isThisDevice && (
                                    <span className="text-[10px] font-black px-1.5 py-0.5 rounded-full bg-[#eef2e8] text-[#4a5738] border border-[#9aa486]/45">
                                      本機
                                    </span>
                                  )}
                                  {dev.app && (
                                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-[#f6f5f0] text-slate-500 border border-stone-200/80">
                                      {dev.app}
                                    </span>
                                  )}
                                  <span className="text-[10px] text-slate-400 tabular-nums">
                                    最近登入：{formatDeviceTime(dev.lastLoginAt)}
                                  </span>
                                </div>
                                {handleRevokeStaffDevice && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleRevokeStaffDevice(
                                        member.id,
                                        member.name,
                                        dev.deviceId,
                                        dev.label
                                      )
                                    }
                                    className="shrink-0 px-2.5 py-1 rounded-md bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200/80 text-[11px] font-bold transition-colors"
                                  >
                                    解除裝置
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </SettingsAccordion>

        {/* 1. 預約規則、公告橫幅與前台功能開關 */}
        <SettingsAccordion
          isOpen={openSections.bookingRules}
          onToggle={() => toggleSection('bookingRules')}
          icon={<Sliders size={18} className="text-[#9aa486]" />}
          title="預約規則・公開公告・前台功能開關"
          summary={`前台開放 ${maxBookingDays >= 365 ? '全年 365 天' : `${maxBookingDays} 天內`}預約 · 自助改期門檻 ${minHours} 小時 · ${studioConfigDraft.bookingNoticeBanner?.trim() ? '公告橫幅已啟用' : '無公告橫幅'}`}
          accentClass="bg-[#faf9f6] border-stone-200/80"
        >
          <div className="space-y-4 pt-2">
            {/* 自訂公告橫幅 */}
            <div className="bg-white border border-stone-200/80 rounded-2xl p-4 space-y-2">
              <label className="flex items-center gap-1.5 text-xs sm:text-sm font-black text-[#192039]">
                <Megaphone size={15} className="text-[#c58e75]" />
                公開預約頁頂部公告橫幅（選填，留空則不顯示）
              </label>
              <input
                type="text"
                value={studioConfigDraft.bookingNoticeBanner || ''}
                onChange={(e) =>
                  setStudioConfigDraft((prev) => ({
                    ...prev,
                    bookingNoticeBanner: e.target.value
                  }))
                }
                placeholder="例如：🌿 連假期間正常營業，歡迎提前預約！或：本週六公休一日"
                className="w-full px-4 py-2.5 bg-[#f6f5f0] border border-stone-200/90 rounded-xl text-sm font-bold text-[#192039] placeholder:font-normal placeholder:text-slate-400 outline-none focus:bg-white focus:ring-2 focus:ring-[#e3b5a1]"
              />
            </div>

            {/* 前台開放預約視窗 */}
            <div className="bg-white border border-[#e3b5a1]/45 rounded-2xl p-4 flex flex-col gap-3">
              <div>
                <div className="text-xs sm:text-sm font-black text-[#192039]">
                  前台開放預約視窗（公開預約頁與顧客自助改期上限）
                </div>
                <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5 leading-relaxed">
                  限制顧客線上僅能預約未來幾天內的時段，營造預約制節奏感；內部「排班系統」與「代客預約」不受影響，仍可預排全年 365 天。
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {[14, 30, 45, 60, 90, 365].map((days) => (
                  <button
                    key={days}
                    type="button"
                    onClick={() =>
                      setStudioConfigDraft((prev) => ({
                        ...prev,
                        publicBookingMaxDays: days
                      }))
                    }
                    className={`px-3 py-1.5 rounded-xl text-xs font-black border tabular-nums transition-all ${
                      maxBookingDays === days
                        ? 'bg-[#0b1628] text-[#e3b5a1] border-[#0b1628] shadow-sm'
                        : 'bg-[#f6f5f0] text-slate-600 border-stone-200 hover:border-[#e3b5a1]'
                    }`}
                  >
                    {days >= 365 ? '365 天（全年）' : `${days} 天`}
                  </button>
                ))}
                <div className="inline-flex items-center gap-1.5">
                  <input
                    type="number"
                    min={7}
                    max={365}
                    value={studioConfigDraft.publicBookingMaxDays ?? 30}
                    onChange={(e) =>
                      setStudioConfigDraft((prev) => ({
                        ...prev,
                        publicBookingMaxDays: Math.max(7, Math.min(365, Number(e.target.value) || 30))
                      }))
                    }
                    className="w-16 px-2.5 py-1.5 rounded-xl bg-[#f6f5f0] border border-stone-200 text-xs font-black text-center text-[#192039] tabular-nums outline-none focus:bg-white focus:ring-2 focus:ring-[#e3b5a1]"
                    aria-label="自訂開放預約天數"
                  />
                  <span className="text-[11px] font-bold text-slate-500">天內</span>
                </div>
              </div>
            </div>

            {/* 自助改期提前時數 */}
            <div className="bg-white border border-stone-200/80 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-xs sm:text-sm font-black text-[#192039]">
                  顧客自助改期／取消須提前時數
                </div>
                <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
                  超過此時數內將鎖定自助異動，並引導顧客改洽官方 LINE 專人協助。
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {[12, 24, 48].map((hr) => (
                  <button
                    key={hr}
                    type="button"
                    onClick={() =>
                      setStudioConfigDraft((prev) => ({
                        ...prev,
                        selfRescheduleMinHours: hr
                      }))
                    }
                    className={`px-3 py-1.5 rounded-xl text-xs font-black border tabular-nums transition-all ${
                      minHours === hr
                        ? 'bg-[#192039] text-[#e3b5a1] border-[#192039]'
                        : 'bg-[#f6f5f0] text-slate-600 border-stone-200 hover:border-[#e3b5a1]'
                    }`}
                  >
                    {hr} 小時
                  </button>
                ))}
                <input
                  type="number"
                  min={1}
                  max={168}
                  value={studioConfigDraft.selfRescheduleMinHours ?? 24}
                  onChange={(e) =>
                    setStudioConfigDraft((prev) => ({
                      ...prev,
                      selfRescheduleMinHours: Math.max(1, Math.min(168, Number(e.target.value) || 24))
                    }))
                  }
                  className="w-16 px-2.5 py-1.5 rounded-xl bg-[#f6f5f0] border border-stone-200 text-xs font-black text-center text-[#192039] tabular-nums outline-none focus:bg-white focus:ring-2 focus:ring-[#e3b5a1]"
                  aria-label="自訂提前小時數"
                />
              </div>
            </div>

            {/* 前台功能開關 */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <ToggleRow
                checked={studioConfigDraft.allowClientSelfReschedule !== false}
                onChange={(val) =>
                  setStudioConfigDraft((prev) => ({ ...prev, allowClientSelfReschedule: val }))
                }
                title="開放顧客於護照自助改期／取消"
                description="關閉後，所有改期與取消都將引導至官方 LINE 處理。"
              />
              <ToggleRow
                checked={studioConfigDraft.showAiHelper !== false}
                onChange={(val) =>
                  setStudioConfigDraft((prev) => ({ ...prev, showAiHelper: val }))
                }
                title="公開預約頁顯示「AI 推薦顧問」"
                description="協助首次訪客依不適描述自動推薦方案與時長。"
              />
              <ToggleRow
                checked={studioConfigDraft.showLineConciergeCard !== false}
                onChange={(val) =>
                  setStudioConfigDraft((prev) => ({ ...prev, showLineConciergeCard: val }))
                }
                title="公開預約頁顯示「LINE 專人協調」卡片"
                description="找不到合適時段時一鍵帶字導向官方 LINE 留住潛在客戶。"
              />
              <ToggleRow
                checked={studioConfigDraft.showWaitlistOption !== false}
                onChange={(val) =>
                  setStudioConfigDraft((prev) => ({ ...prev, showWaitlistOption: val }))
                }
                title="公開預約頁滿額時開放「登記候補」"
                description="當日額滿時允許客戶登記候補，釋出時段可即時通知。"
              />
            </div>

            <div className="pt-2 space-y-2.5 border-t border-stone-200/80">
              <div className="text-[11px] sm:text-xs font-black text-[#192039] tracking-wide">
                專業評估圖卡與護照電子明細匯出（預設關閉，需要時可隨時開啟）
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <ToggleRow
                  checked={Boolean(studioConfigDraft.enableBodyMapCompareExport)}
                  onChange={(val) =>
                    setStudioConfigDraft((prev) => ({
                      ...prev,
                      enableBodyMapCompareExport: val
                    }))
                  }
                  title="開放服務紀錄庫「身體評估前後對比圖」匯出"
                  description="預設關閉。開啟後，顧問可於服務紀錄庫對比視窗匯出品牌評估圖卡（預設啟用姓名去識別化遮罩）。"
                />
                <ToggleRow
                  checked={Boolean(studioConfigDraft.enablePassportStatementExport)}
                  onChange={(val) =>
                    setStudioConfigDraft((prev) => ({
                      ...prev,
                      enablePassportStatementExport: val
                    }))
                  }
                  title="開放顧客護照「電子核銷明細單」下載"
                  description="預設關閉。開啟後，顧客可於專屬護照「堂數存摺」按需下載深黑金電子核銷明細單。"
                />
              </div>
            </div>
          </div>
        </SettingsAccordion>

        {/* 2. 職員與顧問權限分級 */}
        <SettingsAccordion
          isOpen={openSections.permissions}
          onToggle={() => toggleSection('permissions')}
          icon={<Users size={18} className="text-[#192039]" />}
          title="報到與改期權限分級設定"
          summary={
            studioConfigDraft.allowAdvisorAllStoreCheckin
              ? '目前：全體顧問皆可操作全店報到／改期'
              : '目前：一般顧問僅限自己個案 · 執行長／管理員／櫃檯可操作全店'
          }
          accentClass="bg-[#f6f5f0]/80 border-stone-200/80"
        >
          <div className="space-y-3 pt-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="bg-white rounded-xl border border-stone-200/80 p-3.5 space-y-1">
                <div className="font-black text-[#192039]">👑 執行長 / admin / 管理員 / 櫃檯職員</div>
                <p className="text-slate-500 leading-relaxed">
                  可查看並操作<strong className="text-[#192039]">全店所有個案</strong>的代客報到、修改預約時間、改派顧問與取消預約。
                </p>
              </div>
              <div className="bg-white rounded-xl border border-stone-200/80 p-3.5 space-y-1">
                <div className="font-black text-[#192039]">🧑‍💼 一般顧問（預設隔離）</div>
                <p className="text-slate-500 leading-relaxed">
                  預設僅可查看並操作<strong className="text-[#192039]">自己名下個案</strong>的報到與改期，保護其他顧問客資隱私。
                </p>
              </div>
            </div>

            <ToggleRow
              checked={Boolean(studioConfigDraft.allowAdvisorAllStoreCheckin)}
              onChange={(val) =>
                setStudioConfigDraft((prev) => ({
                  ...prev,
                  allowAdvisorAllStoreCheckin: val
                }))
              }
              title="臨時開放一般顧問協助「全店個案」報到／改期"
              description="預設關閉（一般顧問只看自己個案）。若店內人手吃緊需互助代客報到時，可隨時在此一鍵開啟。"
            />
          </div>
        </SettingsAccordion>

        {/* 3. 官方 LINE OA、地圖與免費通知通道 */}
        <SettingsAccordion
          isOpen={openSections.lineNotify}
          onToggle={() => toggleSection('lineNotify')}
          icon={<MessageCircle size={18} className="text-[#06C755]" />}
          title="官方 LINE OA・地圖導航・免費通知通道"
          summary={lineSummary}
          accentClass="bg-gradient-to-br from-[#f4faf6] via-[#faf9f6] to-[#f6f5f0] border-[#06C755]/25"
        >
          <div className="space-y-4 pt-2">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs sm:text-sm font-bold text-[#192039] mb-1.5">
                  LINE 官方帳號 ID（@開頭，強烈建議填寫）
                </label>
                <input
                  type="text"
                  placeholder="例如：@391rliyb"
                  value={studioConfigDraft.lineOaBasicId}
                  onChange={(e) =>
                    setStudioConfigDraft((prev) => ({ ...prev, lineOaBasicId: e.target.value }))
                  }
                  onBlur={(e) => {
                    const trimmed = e.target.value.trim();
                    if (trimmed && !trimmed.startsWith('@')) {
                      setStudioConfigDraft((prev) => ({ ...prev, lineOaBasicId: `@${trimmed}` }));
                    }
                  }}
                  className="w-full px-4 py-3 bg-white border border-stone-200/90 rounded-2xl text-sm font-bold text-[#192039] outline-none focus:ring-2 focus:ring-[#06C755]/40 transition-all"
                />
                <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                  填入 @ID 後，LINE 綁定與「LINE 專人協調」皆可直接帶字開啟官方對話框。
                </p>
              </div>

              <div>
                <label className="block text-xs sm:text-sm font-bold text-[#192039] mb-1.5">
                  LINE 加好友備用連結
                </label>
                <input
                  type="url"
                  placeholder="https://line.me/R/ti/p/@391rliyb"
                  value={studioConfigDraft.lineOaInviteUrl}
                  onChange={(e) =>
                    setStudioConfigDraft((prev) => ({ ...prev, lineOaInviteUrl: e.target.value }))
                  }
                  className="w-full px-4 py-3 bg-white border border-stone-200/90 rounded-2xl text-sm font-bold text-[#192039] outline-none focus:ring-2 focus:ring-[#06C755]/40 transition-all"
                />
              </div>

              <div>
                <label className="block text-xs sm:text-sm font-bold text-[#192039] mb-1.5">
                  🗺️ 工作室 Google 地圖導航連結
                </label>
                <input
                  type="url"
                  placeholder="例如：https://maps.app.goo.gl/..."
                  value={studioConfigDraft.studioMapsUrl || ''}
                  onChange={(e) =>
                    setStudioConfigDraft((prev) => ({ ...prev, studioMapsUrl: e.target.value }))
                  }
                  className="w-full px-4 py-3 bg-white border border-stone-200/90 rounded-2xl text-sm font-bold text-[#192039] outline-none focus:ring-2 focus:ring-[#e3b5a1] transition-all"
                />
              </div>

              <div>
                <label className="block text-xs sm:text-sm font-bold text-[#192039] mb-1.5">
                  ⭐ Google 地圖五星好評短連結（48hr 滿意度分流）
                </label>
                <input
                  type="url"
                  placeholder="例如：https://g.page/r/.../review"
                  value={studioConfigDraft.googleReviewUrl || ''}
                  onChange={(e) =>
                    setStudioConfigDraft((prev) => ({ ...prev, googleReviewUrl: e.target.value }))
                  }
                  className="w-full px-4 py-3 bg-white border border-stone-200/90 rounded-2xl text-sm font-bold text-[#192039] outline-none focus:ring-2 focus:ring-[#e3b5a1] transition-all"
                />
              </div>
            </div>

            <div className="bg-white/90 border border-stone-200/80 rounded-2xl p-4 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-black text-[#192039]">
                    🔔 內部通知分流（把每月免費 LINE 額度全留給客人）
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    串接免費無限則數的 Telegram 或 Discord 後，可關閉老闆個人 LINE 推播。
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-bold text-[#192039] bg-[#f6f5f0] px-3 py-1.5 rounded-xl border border-stone-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={studioConfigDraft.internalLinePushEnabled !== false}
                    onChange={(e) =>
                      setStudioConfigDraft((prev) => ({
                        ...prev,
                        internalLinePushEnabled: e.target.checked
                      }))
                    }
                    className="accent-[#192039]"
                  />
                  <span>新預約／取消同步推播至老闆個人 LINE</span>
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <input
                  type="text"
                  placeholder="Telegram Bot Token（選填）"
                  value={studioConfigDraft.telegramBotToken || ''}
                  onChange={(e) =>
                    setStudioConfigDraft((prev) => ({
                      ...prev,
                      telegramBotToken: e.target.value
                    }))
                  }
                  className="px-3.5 py-2.5 bg-[#f6f5f0] border border-stone-200/80 rounded-xl text-xs font-bold text-[#192039] outline-none focus:bg-white"
                />
                <input
                  type="text"
                  placeholder="Telegram Chat ID（選填）"
                  value={studioConfigDraft.telegramChatId || ''}
                  onChange={(e) =>
                    setStudioConfigDraft((prev) => ({
                      ...prev,
                      telegramChatId: e.target.value
                    }))
                  }
                  className="px-3.5 py-2.5 bg-[#f6f5f0] border border-stone-200/80 rounded-xl text-xs font-bold text-[#192039] outline-none focus:bg-white"
                />
                <input
                  type="url"
                  placeholder="Discord Webhook URL（選填）"
                  value={studioConfigDraft.discordWebhookUrl || ''}
                  onChange={(e) =>
                    setStudioConfigDraft((prev) => ({
                      ...prev,
                      discordWebhookUrl: e.target.value
                    }))
                  }
                  className="px-3.5 py-2.5 bg-[#f6f5f0] border border-stone-200/80 rounded-xl text-xs font-bold text-[#192039] outline-none focus:bg-white"
                />
              </div>
            </div>
          </div>
        </SettingsAccordion>

        {/* 4. 測試個案與演練模式（預設收合） */}
        <SettingsAccordion
          isOpen={openSections.testMode}
          onToggle={() => toggleSection('testMode')}
          icon={<FlaskConical size={18} className="text-amber-700" />}
          title="測試個案與演練模式（新進訓練／功能測試）"
          summary={
            studioConfig?.enableTestClients
              ? '目前：已開啟（2 位示範測試個案顯示中）'
              : '目前：已關閉（全系統隱藏測試個案）'
          }
          accentClass="bg-gradient-to-br from-[#fdf8f0] via-[#faf9f6] to-[#f6f5f0] border-amber-300/60"
        >
          <div className="space-y-4 pt-2">
            <ToggleRow
              checked={Boolean(studioConfig?.enableTestClients)}
              onChange={(val) => handleToggleTestClients?.(val)}
              title="開啟測試個案模式（三系統同步顯示測試個案）"
              description="開啟後立即自動建立／顯示 2 位完整示範測試個案（含套票、家人共用、前後身體圖與護照曲線）；關閉後三系統與顧客護照立即全數隱藏。"
            />

            <div className="rounded-xl bg-amber-50/90 border border-amber-200/90 px-3.5 py-2.5 text-[11px] sm:text-xs font-bold text-amber-950 leading-relaxed">
              安全隔離保護：測試個案（0900-000-001 / 0900-000-002）不會寫入 Google 日曆、不會發送 LINE／Telegram 推播、不會佔用正式預約名額，亦絕不計入正式營收、薪資分潤、日結關帳與財務大腦。
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {TEST_CLIENT_PROFILES.map((profile) => (
                <div
                  key={profile.phone}
                  className="bg-white border border-stone-200/90 rounded-2xl p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-black text-[#192039] truncate">
                        {profile.name}
                      </div>
                      <div className="text-[11px] font-bold text-[#8e5b46] mt-0.5">
                        {profile.roleLabel}
                      </div>
                    </div>
                    <span className="shrink-0 bg-amber-100 text-amber-900 border border-amber-300/80 text-[10px] font-black px-2 py-0.5 rounded-full tabular-nums">
                      {profile.displayPhone}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    {profile.summary}
                  </p>
                  <p className="text-[11px] font-bold text-slate-500">
                    護照姓名核對可輸入：<span className="text-[#192039]">{profile.verifyHint}</span>
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await copyToClipboard(profile.phone);
                        if (ok) {
                          showToast(`已複製測試門號：${profile.phone}`, 'success');
                        }
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#f6f5f0] hover:bg-stone-200/80 border border-stone-200 text-[11px] font-bold text-[#192039] transition-colors"
                    >
                      <Copy size={12} /> 複製門號
                    </button>
                    {Boolean(studioConfig?.enableTestClients) && (
                      <button
                        type="button"
                        onClick={() =>
                          openWithSso(db, {
                            targetBaseUrl: SUITE_URLS.medical,
                            user: currentUser,
                            params: { phone: profile.phone }
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0b1628] hover:bg-[#192039] text-[#e3b5a1] text-[11px] font-bold transition-colors"
                      >
                        <ExternalLink size={12} /> 服務紀錄庫檢視
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-stone-200/80">
              <button
                type="button"
                disabled={isManagingTestClients}
                onClick={() => handleResetTestClients?.()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-[#f6f5f0] border border-stone-300/90 text-xs font-black text-[#192039] transition-colors disabled:opacity-60"
              >
                <RotateCcw size={13} />
                <span>{isManagingTestClients ? '處理中...' : '重置測試個案資料（刷新今日／明日預約）'}</span>
              </button>
              <button
                type="button"
                disabled={isManagingTestClients}
                onClick={() => handlePurgeTestClients?.()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200/90 text-xs font-bold text-rose-700 transition-colors disabled:opacity-60"
              >
                <Trash2 size={13} />
                <span>徹底清除全部測試資料</span>
              </button>
            </div>
          </div>
        </SettingsAccordion>

        {/* 5. 管理快捷入口 */}
        <SettingsAccordion
          isOpen={openSections.security}
          onToggle={() => toggleSection('security')}
          icon={<ShieldCheck size={18} className="text-[#8e5b46]" />}
          title="其他管理快捷入口"
          summary="價目與套票設定 · 黑名單管理"
          accentClass="bg-[#faf9f6] border-stone-200/80"
        >
          <div className="space-y-3 pt-2">
            {onNavigateTab && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onNavigateTab('prices')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-[#f6f5f0] border border-stone-200/90 text-xs font-bold text-[#192039] transition-colors"
                >
                  <Package size={14} className="text-[#9aa486]" /> 前往「價目與套票設定」
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('blacklist')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200/80 text-xs font-bold text-rose-700 transition-colors"
                >
                  <ShieldAlert size={14} /> 前往「黑名單管理」
                </button>
              </div>
            )}
          </div>
        </SettingsAccordion>

        {/* Sticky Save Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-stone-200/80">
          <div className="text-xs font-bold text-slate-500">
            {studioConfigSaved ? (
              <span className="inline-flex items-center gap-1.5 text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-full animate-fade-up">
                <Check size={14} /> 設定已儲存並即時同步至全站！
              </span>
            ) : (
              '變更以上任一開關或文字後，請點擊右側按鈕儲存同步至雲端。'
            )}
          </div>
          <button
            type="submit"
            disabled={isSavingStudioConfig}
            className="w-full sm:w-auto shrink-0 bg-gradient-to-b from-[#192039] to-[#12182b] hover:from-[#232d48] hover:to-[#192039] text-[#e3b5a1] px-6 py-3 rounded-2xl text-sm font-black shadow-md transition-all disabled:opacity-60 inline-flex items-center justify-center gap-2"
          >
            {studioConfigSaved ? <Check size={16} /> : <Settings size={16} />}
            <span>{isSavingStudioConfig ? '儲存同步中...' : '儲存系統設定'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
