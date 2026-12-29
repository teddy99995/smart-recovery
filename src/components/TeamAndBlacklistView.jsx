import { useState } from 'react';
import { promptDialog } from '../utils/uiFeedback';
import { ADVISOR_SPECIALTY_PRESETS } from '../utils/shared';
import {
  ShieldAlert,
  UserPlus,
  Users,
  ArrowUp,
  ArrowDown,
  Edit2,
  Trash2,
  PlusCircle,
  Plus,
  Sparkles,
  LogOut,
  X,
} from 'lucide-react';

export default function TeamAndBlacklistView({
  mode,
  isBossOrAdmin,
  currentUser = null,
  handleForceLogoutMember,
  blacklistedList,
  handleOpenHistoryModal,
  handleRemoveBlacklist,
  isAdminHidden,
  handleToggleAdminVisibility,
  teamMembers,
  isReorderingTeam,
  handleMoveAdvisorOrder,
  handleUpdatePassword,
  handleUpdateCommission,
  handleUpdateCalendarId,
  handleUpdateAdvisorProfile,
  handleDeleteAdvisor,
  newAdvisor,
  setNewAdvisor,
  handleAddAdvisor,
}) {
  const [editingProfile, setEditingProfile] = useState(null);
  const [profileDraft, setProfileDraft] = useState({ avatarUrl: '', bio: '', specialties: [], customSpec: '' });
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  const openProfileEditor = (member) => {
    setEditingProfile(member);
    setProfileDraft({
      avatarUrl: member.avatarUrl || '',
      bio: member.bio || '',
      specialties: Array.isArray(member.specialties) ? member.specialties.slice(0, 3) : [],
      customSpec: ''
    });
  };

  const toggleSpecialty = (label) => {
    setProfileDraft((prev) => {
      if (prev.specialties.includes(label)) {
        return { ...prev, specialties: prev.specialties.filter((s) => s !== label) };
      }
      if (prev.specialties.length >= 3) return prev;
      return { ...prev, specialties: [...prev.specialties, label] };
    });
  };

  const handleAddCustomSpec = () => {
    const clean = profileDraft.customSpec.trim().slice(0, 12);
    if (!clean) return;
    setProfileDraft((prev) => {
      if (prev.specialties.includes(clean) || prev.specialties.length >= 3) return { ...prev, customSpec: '' };
      return { ...prev, specialties: [...prev.specialties, clean], customSpec: '' };
    });
  };

  const handleSubmitProfile = async (e) => {
    e.preventDefault();
    if (!editingProfile || !handleUpdateAdvisorProfile || isSavingProfile) return;
    setIsSavingProfile(true);
    try {
      await handleUpdateAdvisorProfile(editingProfile.id, {
        avatarUrl: profileDraft.avatarUrl,
        bio: profileDraft.bio,
        specialties: profileDraft.specialties
      });
      setEditingProfile(null);
    } finally {
      setIsSavingProfile(false);
    }
  };

  if (mode === 'blacklist') {
    return (
      <div className="space-y-6 animate-fade-up p-6">
        <div className="flex justify-between items-center border-b border-stone-200/80 pb-4">
          <h3 className="text-xl font-bold flex items-center gap-2 text-[#192039] tracking-tight">
            <ShieldAlert className="text-rose-500" /> 系統黑名單管理
          </h3>
        </div>
        <div className="bg-white p-6 rounded-2xl border border-stone-200/80 shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)]">
          <p className="text-sm text-slate-500 mb-4">
            被列入黑名單的客戶，將無法透過前台系統進行線上預約。您可以在此集中管理這些名單。
          </p>

          {blacklistedList.length === 0 ? (
            <div className="text-center py-10 text-slate-400 bg-[#f6f5f0] rounded-xl border border-dashed border-stone-300/80">
              目前系統中沒有任何黑名單客戶。
            </div>
          ) : (
            <div className="space-y-3">
              {blacklistedList.map((client, idx) => (
                <div
                  key={idx}
                  className="flex flex-col sm:flex-row sm:items-center justify-between p-4 bg-rose-50/50 rounded-xl border border-rose-200/70 gap-4"
                >
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-bold text-[#192039]">{client.name}</span>
                      <span className="text-xs bg-rose-100 text-rose-600 px-2 py-0.5 rounded font-bold tabular-nums">
                        {client.phone}
                      </span>
                    </div>
                    <p className="text-sm text-slate-600 mt-2 bg-white p-2.5 rounded-lg border border-rose-100 inline-block w-full sm:w-auto">
                      <strong>備註原因：</strong>
                      {client.memo}
                    </p>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenHistoryModal(client.phone)}
                      className="text-xs bg-white border border-stone-200/80 text-slate-600 hover:bg-[#f6f5f0] px-3 py-2 rounded-lg font-bold transition-all shadow-sm"
                    >
                      查看歷史紀錄
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveBlacklist(client.phone, client.memo)}
                      className="text-xs bg-rose-500 text-white hover:bg-rose-600 px-3 py-2 rounded-lg font-bold transition-all shadow-sm"
                    >
                      解除黑名單
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-up p-4 sm:p-6">
      <div className="flex flex-wrap justify-between items-center gap-3 border-b border-stone-200/80 pb-4">
        <h3 className="text-xl font-bold flex items-center gap-2 text-[#192039] tracking-tight">
          <UserPlus className="text-[#9aa486]" /> 顧問與團隊管理
        </h3>
        <button
          type="button"
          onClick={handleToggleAdminVisibility}
          className="text-xs bg-white hover:bg-[#f6f5f0] text-slate-700 font-bold py-2 px-4 rounded-xl flex items-center gap-2 transition-colors border border-stone-200/80 shadow-sm whitespace-nowrap"
        >
          {isAdminHidden ? '👁️ 顯示 admin 帳號' : '🛡️ 隱藏 admin 帳號'}
        </button>
      </div>

      {/* 目前團隊帳號名單：全寬寬敞排版，不擠壓、不直排斷字 */}
      <div className="bg-white p-5 sm:p-6 rounded-2xl border border-stone-200/80 shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)]">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4 border-b border-stone-200/80 pb-3">
          <h4 className="font-bold text-[#192039] flex items-center gap-2">
            <Users size={18} className="text-[#9aa486]" /> 目前團隊帳號名單
            <span className="text-xs font-bold text-slate-400 tabular-nums">({teamMembers.length} 位)</span>
          </h4>
          <span className="text-xs font-bold text-slate-400">
            順序調整將即時同步至預約、調理紀錄、財務三系統登入選單
          </span>
        </div>

        <div className="overflow-x-auto -mx-2 px-2">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-stone-200/80 text-slate-500 bg-[#f6f5f0] text-xs">
                <th className="py-3 px-3 font-bold rounded-tl-xl text-center whitespace-nowrap w-24">排序</th>
                <th className="py-3 px-4 font-bold whitespace-nowrap">成員 / 帳號</th>
                <th className="py-3 px-3 font-bold whitespace-nowrap">密碼</th>
                <th className="py-3 px-3 font-bold whitespace-nowrap">個人抽成</th>
                <th className="py-3 px-3 font-bold whitespace-nowrap">Google 日曆</th>
                <th className="py-3 px-3 font-bold text-center rounded-tr-xl whitespace-nowrap w-16">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {teamMembers.map((m, idx) => (
                <tr key={m.id} className="hover:bg-[#faf8f4] transition-colors">
                  <td className="py-3.5 px-3 whitespace-nowrap">
                    <div className="flex items-center justify-center gap-1">
                      <span className="text-xs font-black text-slate-400 w-5 text-center tabular-nums">
                        {idx + 1}
                      </span>
                      {isBossOrAdmin && (
                        <>
                          <button
                            type="button"
                            disabled={idx === 0 || isReorderingTeam}
                            onClick={() => handleMoveAdvisorOrder(idx, -1)}
                            className="p-1 rounded-md border border-stone-200/80 bg-white text-slate-500 hover:bg-stone-100 hover:text-slate-800 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                            title="往上移"
                          >
                            <ArrowUp size={13} />
                          </button>
                          <button
                            type="button"
                            disabled={idx === teamMembers.length - 1 || isReorderingTeam}
                            onClick={() => handleMoveAdvisorOrder(idx, 1)}
                            className="p-1 rounded-md border border-stone-200/80 bg-white text-slate-500 hover:bg-stone-100 hover:text-slate-800 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                            title="往下移"
                          >
                            <ArrowDown size={13} />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-[#192039] text-[14px]">{m.name}</span>
                      {m.role === 'admin' ? (
                        <span className="inline-block whitespace-nowrap bg-[#e3b5a1]/30 text-[#192039] px-2 py-0.5 rounded-md text-[11px] font-bold">
                          管理員
                        </span>
                      ) : m.role === 'staff' ? (
                        <span className="inline-block whitespace-nowrap bg-[#eef2e8] border border-[#9aa486]/45 text-[#4a5738] px-2 py-0.5 rounded-md text-[11px] font-bold">
                          櫃檯職員
                        </span>
                      ) : (
                        <span className="inline-block whitespace-nowrap bg-[#f6f5f0] border border-stone-200/80 text-slate-600 px-2 py-0.5 rounded-md text-[11px] font-bold">
                          顧問
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-400 font-medium mt-0.5">帳號：{m.id}</div>
                  </td>
                  <td className="py-3.5 px-3 text-slate-600 whitespace-nowrap">
                    <div className="flex items-center gap-2">
                      {m.id === 'admin' ? (
                        <span className="inline-flex items-center gap-1 whitespace-nowrap text-[11px] bg-rose-50 border border-rose-200/80 text-rose-600 px-2.5 py-1 rounded-lg font-bold">
                          🔒 系統鎖定
                        </span>
                      ) : (
                        <>
                          <span className="text-slate-400 tracking-widest text-xs">••••••••</span>
                          {isBossOrAdmin && (
                            <button
                              type="button"
                              onClick={async () => {
                                const newPwd = await promptDialog({
                                  title: '重設成員密碼',
                                  message: `請輸入 ${m.name} 的新密碼：`,
                                  placeholder: '輸入新密碼',
                                  inputType: 'password'
                                });
                                if (newPwd !== null && newPwd.trim() !== '') {
                                  handleUpdatePassword(m.id, newPwd);
                                }
                              }}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-[#192039] hover:bg-stone-100 transition-colors"
                              title="重設密碼"
                            >
                              <Edit2 size={14} />
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </td>
                  <td className="py-3.5 px-3 text-slate-600 whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      <span className="font-black text-amber-700 tabular-nums">
                        {m.commissionRate !== undefined ? m.commissionRate : 50}%
                      </span>
                      {isBossOrAdmin && m.id !== 'admin' && (
                        <button
                          type="button"
                          onClick={async () => {
                            const newRate = await promptDialog({
                              title: '調整抽成比例',
                              message: `請設定 ${m.name} 的專屬抽成比例\n(輸入數字，例如 55 代表 55%)：`,
                              defaultValue: String(m.commissionRate !== undefined ? m.commissionRate : 50),
                              inputType: 'number'
                            });
                            if (newRate !== null && newRate.trim() !== '') {
                              handleUpdateCommission(m.id, newRate);
                            }
                          }}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-amber-700 hover:bg-amber-50 transition-colors"
                          title="修改抽成比例"
                        >
                          <Edit2 size={14} />
                        </button>
                      )}
                    </div>
                  </td>
                  <td className="py-3.5 px-3 text-slate-600 whitespace-nowrap">
                    <div className="flex items-center gap-1.5 max-w-[240px]">
                      <span
                        className={`text-xs truncate ${m.calendarId ? 'font-bold text-[#192039]' : 'text-slate-400'}`}
                        title={m.calendarId || '工作室預設'}
                      >
                        {m.calendarId || '工作室預設'}
                      </span>
                      {isBossOrAdmin && (
                        <button
                          type="button"
                          onClick={async () => {
                            const nextCalendarId = await promptDialog({
                              title: '設定 Google 日曆 ID',
                              message: `請輸入 ${m.name} 的 Google 日曆 ID / Email\n（留空並按確定可恢復為工作室預設日曆）：`,
                              defaultValue: m.calendarId || '',
                              placeholder: '例如 advisor@gmail.com'
                            });
                            if (nextCalendarId !== null) {
                              handleUpdateCalendarId(m.id, nextCalendarId);
                            }
                          }}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-[#192039] hover:bg-stone-100 transition-colors shrink-0"
                          title="修改 Google 日曆"
                        >
                          <Edit2 size={14} />
                        </button>
                      )}
                    </div>
                  </td>
                  <td className="py-3.5 px-3 text-center whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      {m.role !== 'staff' && (
                        <button
                          type="button"
                          onClick={() => openProfileEditor(m)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#192039] hover:bg-[#242e4f] text-[#e3b5a1] text-[11px] font-bold inline-flex items-center gap-1 transition-colors shadow-sm"
                          title="編輯公開預約頁形象簡介卡"
                        >
                          <Sparkles size={12} /> 形象卡
                        </button>
                      )}
                      {isBossOrAdmin && handleForceLogoutMember && (
                        <button
                          type="button"
                          onClick={() => handleForceLogoutMember(m.id, m.name)}
                          className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200/90 text-[11px] font-bold inline-flex items-center gap-1 transition-colors shadow-sm"
                          title={
                            m.id === currentUser?.id
                              ? '解除此帳號（含本機）所有已登入裝置'
                              : `強制登出 ${m.name} 的所有已登入裝置`
                          }
                        >
                          <LogOut size={12} />
                          <span>
                            解除裝置
                            {Array.isArray(m.boundDevices) && m.boundDevices.length > 0
                              ? ` (${m.boundDevices.length})`
                              : ''}
                          </span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteAdvisor(m.id, m.name)}
                      disabled={m.id === 'ted' || m.id === 'admin'}
                      className={`p-1.5 rounded-lg border transition-colors shadow-sm ${
                        m.id === 'ted' || m.id === 'admin'
                          ? 'bg-stone-100 text-stone-300 border-stone-200 cursor-not-allowed'
                          : 'bg-white text-rose-500 border-rose-200 hover:bg-rose-50'
                      }`}
                      title="刪除帳號"
                    >
                      <Trash2 size={15} />
                    </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 新增團隊成員：全寬多欄表單，整齊俐落 */}
      <div className="bg-white p-5 sm:p-6 rounded-2xl border border-stone-200/80 shadow-[0_2px_12px_-4px_rgba(25,32,57,0.08)]">
        <h4 className="font-bold text-[#192039] mb-4 border-b border-stone-200/80 pb-3 flex items-center gap-2">
          <PlusCircle size={18} className="text-[#9aa486]" /> 新增團隊成員
        </h4>
        <form onSubmit={handleAddAdvisor} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 items-end">
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1.5">登入帳號</label>
            <input
              type="text"
              required
              value={newAdvisor.id}
              onChange={(e) => setNewAdvisor({ ...newAdvisor, id: e.target.value.toLowerCase() })}
              className="w-full p-2.5 bg-[#f6f5f0] border border-stone-200/80 rounded-xl text-sm outline-none focus:bg-white focus:ring-2 focus:ring-[#e3b5a1] transition-all"
              placeholder="例如: kevin"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1.5">顯示名稱</label>
            <input
              type="text"
              required
              value={newAdvisor.name}
              onChange={(e) => setNewAdvisor({ ...newAdvisor, name: e.target.value })}
              className="w-full p-2.5 bg-[#f6f5f0] border border-stone-200/80 rounded-xl text-sm outline-none focus:bg-white focus:ring-2 focus:ring-[#e3b5a1] transition-all"
              placeholder="例如: Kevin (恢復顧問)"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1.5">登入密碼</label>
            <input
              type="text"
              required
              value={newAdvisor.pwd}
              onChange={(e) => setNewAdvisor({ ...newAdvisor, pwd: e.target.value })}
              className="w-full p-2.5 bg-[#f6f5f0] border border-stone-200/80 rounded-xl text-sm outline-none focus:bg-white focus:ring-2 focus:ring-[#e3b5a1] transition-all"
              placeholder="設定初始密碼"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1.5">基礎抽成 (%)</label>
            <input
              type="number"
              required
              value={newAdvisor.commissionRate}
              onChange={(e) => setNewAdvisor({ ...newAdvisor, commissionRate: e.target.value })}
              className="w-full p-2.5 bg-[#f6f5f0] border border-stone-200/80 rounded-xl text-sm outline-none focus:bg-white focus:ring-2 focus:ring-[#e3b5a1] transition-all tabular-nums"
              placeholder="例如: 50"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1.5">系統權限</label>
            <select
              value={newAdvisor.role}
              onChange={(e) => {
                const nextRole = e.target.value;
                setNewAdvisor({
                  ...newAdvisor,
                  role: nextRole,
                  commissionRate:
                    nextRole === 'staff'
                      ? 0
                      : Number(newAdvisor.commissionRate) === 0
                        ? 50
                        : newAdvisor.commissionRate
                });
              }}
              className="w-full p-2.5 bg-[#f6f5f0] border border-stone-200/80 rounded-xl text-sm outline-none focus:bg-white focus:ring-2 focus:ring-[#e3b5a1] transition-all"
            >
              <option value="advisor">一般顧問</option>
              <option value="staff">櫃檯職員（全店報到／改期）</option>
              <option value="admin">管理員</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1.5">
              Google 日曆 Email（選填，留空用工作室預設）
            </label>
            <input
              type="text"
              value={newAdvisor.calendarId}
              onChange={(e) => setNewAdvisor({ ...newAdvisor, calendarId: e.target.value })}
              className="w-full p-2.5 bg-[#f6f5f0] border border-stone-200/80 rounded-xl text-sm outline-none focus:bg-white focus:ring-2 focus:ring-[#e3b5a1] transition-all"
              placeholder="例如: advisor@gmail.com"
            />
          </div>
          <div className="sm:col-span-2 lg:col-span-3 flex justify-end pt-1">
            <button
              type="submit"
              className="w-full sm:w-auto px-8 bg-gradient-to-b from-[#192039] to-[#12182b] hover:from-[#232d48] hover:to-[#192039] text-[#e3b5a1] font-bold py-3 rounded-xl shadow-md flex justify-center items-center gap-2 transition-all duration-200"
            >
              <Plus size={16} /> 確認新增成員
            </button>
          </div>
        </form>
      </div>

      {/* 顧問公開形象卡編輯彈窗 */}
      {editingProfile && (
        <div
          className="fixed inset-0 z-[140] bg-[#0b101d]/72 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setEditingProfile(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-lg bg-[#faf8f5] rounded-3xl border border-stone-200 shadow-2xl overflow-hidden animate-fade-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#192039] px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Sparkles size={18} className="text-[#e3b5a1]" />
                <h4 className="text-base font-black text-white">
                  編輯「{editingProfile.name}」公開形象卡
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setEditingProfile(null)}
                className="p-1.5 rounded-lg text-white/55 hover:text-white hover:bg-white/10"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSubmitProfile} className="p-5 sm:p-6 space-y-4">
              <div className="flex items-center gap-4 bg-white p-3.5 rounded-2xl border border-stone-200/80">
                {profileDraft.avatarUrl ? (
                  <img
                    src={profileDraft.avatarUrl}
                    alt={editingProfile.name}
                    className="w-14 h-14 rounded-full object-cover border-2 border-[#e3b5a1]/70 bg-[#192039] shrink-0"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                ) : (
                  <div className="w-14 h-14 rounded-full bg-[#192039] text-[#e3b5a1] font-black text-xl flex items-center justify-center shrink-0">
                    {(editingProfile.name || '?').slice(0, 1)}
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <div className="font-black text-sm text-[#192039]">{editingProfile.name}</div>
                  <p className="text-xs text-slate-500 mt-0.5 truncate">
                    {profileDraft.bio || '專注動作評估與身體恢復調整'}
                  </p>
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {profileDraft.specialties.map((sp) => (
                      <span
                        key={sp}
                        className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#f3ece4] text-[#7c5340]"
                      >
                        {sp}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  頭像圖片網址（選填，留空使用品牌首字徽章）
                </label>
                <input
                  type="url"
                  value={profileDraft.avatarUrl}
                  onChange={(e) => setProfileDraft((prev) => ({ ...prev, avatarUrl: e.target.value }))}
                  placeholder="https://..."
                  className="w-full p-2.5 bg-white border border-stone-200 rounded-xl text-sm outline-none focus:border-[#192039]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  一句品牌理念（最多 60 字）
                </label>
                <input
                  type="text"
                  maxLength={60}
                  value={profileDraft.bio}
                  onChange={(e) => setProfileDraft((prev) => ({ ...prev, bio: e.target.value }))}
                  placeholder="例如：陪你在訓練與生活之間，找回身體最輕盈的節奏"
                  className="w-full p-2.5 bg-white border border-stone-200 rounded-xl text-sm outline-none focus:border-[#192039]"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-600">
                  專長領域標籤（最多選 3 項：{profileDraft.specialties.length}/3）
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {ADVISOR_SPECIALTY_PRESETS.map((preset) => {
                    const active = profileDraft.specialties.includes(preset);
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => toggleSpecialty(preset)}
                        className={`px-2.5 py-1 rounded-full text-xs font-bold border transition-colors ${
                          active
                            ? 'bg-[#192039] text-[#e3b5a1] border-[#192039]'
                            : 'bg-white text-slate-600 border-stone-200 hover:border-[#e3b5a1]'
                        }`}
                      >
                        {active ? '✓ ' : '+ '}{preset}
                      </button>
                    );
                  })}
                </div>
                <div className="flex gap-2 pt-1">
                  <input
                    type="text"
                    maxLength={12}
                    value={profileDraft.customSpec}
                    onChange={(e) => setProfileDraft((prev) => ({ ...prev, customSpec: e.target.value }))}
                    placeholder="或輸入自訂專長（最多 12 字）"
                    className="flex-1 p-2 bg-white border border-stone-200 rounded-xl text-xs outline-none focus:border-[#192039]"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomSpec}
                    className="px-3 py-2 rounded-xl bg-stone-200 hover:bg-stone-300 text-slate-700 text-xs font-bold"
                  >
                    加入
                  </button>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingProfile(null)}
                  className="px-4 py-2.5 rounded-xl bg-stone-200/80 hover:bg-stone-300/80 text-slate-700 text-sm font-bold"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={isSavingProfile}
                  className="px-5 py-2.5 rounded-xl bg-[#192039] hover:bg-[#232d48] text-[#e3b5a1] text-sm font-black disabled:opacity-60"
                >
                  {isSavingProfile ? '儲存中...' : '儲存形象卡'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
