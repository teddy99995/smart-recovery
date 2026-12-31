import { showToast, confirmDialog } from '../utils/uiFeedback';
import { collection, addDoc, deleteDoc, doc, getDoc, setDoc, updateDoc, deleteField } from 'firebase/firestore';
import { signInAnonymously, signOut } from 'firebase/auth';
import { db, auth } from '../config/firebase';
import { SESSION_STORAGE_KEY, normalizeContact, getLocalDateStr } from '../utils/shared';
import { syncPublicTeamDoc } from '../utils/sso';
import { buildPayrollSnapshotPayload } from '../utils/payroll';
import { sendWebhook } from '../utils/webhook';
import { logAuditEvent } from '../utils/audit';
import {
  getOrCreateDeviceId,
  detectDeviceLabel,
  writeStaffSession,
  unregisterStaffDevice
} from '../utils/deviceRegistry';
import {
  ensureTestClientsSeeded,
  seedTestClientsData,
  purgeTestClientsData
} from '../utils/testClients';

/**
 * useAdminActions — App.jsx 拆出的操作邏輯（純事件處理器，無 React state）。
 * 所有 state 與 setter 由 App 透過 ctx 傳入，行為與拆分前完全相同。
 */
export function useAdminActions(ctx) {
  const {
    currentUser,
    customerByNormPhone,
    displayTeam,
    editPlanForm,
    editingRevenue,
    establishStaffSession,
    isBossOrAdmin,
    isManagingTestClients,
    isRotatingStoreKey,
    loginForm,
    newPlan,
    newProduct,
    payrollSnapshots,
    priceList,
    revenueRecords,
    setAdditionalDates,
    setAdminTab,
    setClientFeedbacks,
    setCurrentUser,
    setEditPlanForm,
    setEditingAppt,
    setEditingPlanId,
    setEditingRevenue,
    setIsManagingTestClients,
    setIsRotatingStoreKey,
    setIsSavingStudioConfig,
    setLoginForm,
    setNewPlan,
    setNewProduct,
    setRangeEndDate,
    setRangeStartDate,
    setRealtimeEvents,
    setReceiptCopied,
    setReceiptCopyBanner,
    setShowDailyClosingModal,
    setShowHistoryModal,
    setShowLoginModal,
    setShowPOS,
    setShowPwdModal,
    setShowQrModal,
    setShowRebookModal,
    setStudioConfig,
    setStudioConfigDraft,
    setStudioConfigSaved,
    setUserNewPwd,
    studioConfigDraft,
    teamMembers,
  } = ctx;

    const handleLogin = async (e) => {
      e.preventDefault();
      const targetAccount = String(loginForm.account || displayTeam[0]?.id || '').trim();
      const inputPwd = String(loginForm.password ?? '').trim();
      if (!targetAccount || !inputPwd) {
        return showToast('請輸入帳號與密碼。');
      }
      try {
        if (!auth.currentUser) {
          await signInAnonymously(auth);
        }
        const snap = await getDoc(doc(db, 'users', targetAccount));
        if (!snap.exists()) {
          return showToast('找不到此帳號，請確認後重試。');
        }
        const userData = snap.data() || {};
        if (String(userData.pwd ?? '').trim() !== inputPwd) {
          return showToast('密碼錯誤！請重新輸入。');
        }
        const safeUser = {
          id: snap.id,
          name: userData.name || snap.id,
          role: userData.role || 'advisor',
          sortOrder: userData.sortOrder !== undefined ? userData.sortOrder : 999,
          avatarUrl: userData.avatarUrl || '',
          bio: userData.bio || '',
          specialties: Array.isArray(userData.specialties) ? userData.specialties : []
        };
        await establishStaffSession(safeUser);
        setShowLoginModal(false);
        setLoginForm({ account: displayTeam[0]?.id || '', password: '' });
      } catch (err) {
        showToast('登入驗證失敗：' + err.message, 'error');
      }
    };

    const handleLogout = async (options) => {
      const opts =
        options && typeof options === 'object' && typeof options.preventDefault !== 'function'
          ? options
          : {};
      const forced = Boolean(opts.forced);
      const reason = typeof opts.reason === 'string' ? opts.reason : '';
      const activeUserId = currentUser?.id;

      if (!forced && activeUserId) {
        await unregisterStaffDevice(db, activeUserId).catch(() => {});
      }
      try {
        localStorage.removeItem(SESSION_STORAGE_KEY);
      } catch {
        // ignore
      }
      try {
        if (auth.currentUser) {
          await signOut(auth);
        }
        await signInAnonymously(auth);
      } catch (err) {
        console.error('Firebase Auth 登出失敗：', err);
      }
      setCurrentUser(null);
      setClientFeedbacks?.([]);
      setAdminTab('appointments');
      setAdditionalDates([]);
      setRangeStartDate('');
      setRangeEndDate('');
      setShowHistoryModal(null);
      setShowPOS(false);
      setShowRebookModal(false);
      setShowPwdModal?.(false);
      setShowQrModal?.(false);
      setShowDailyClosingModal?.(false);
      setUserNewPwd?.('');
      setEditingAppt(null);
      setEditingRevenue(null);
      setRealtimeEvents([]);
      setReceiptCopyBanner(null);
      setStudioConfig((prev) => ({
        ...prev,
        telegramBotToken: '',
        telegramChatId: '',
        discordWebhookUrl: '',
        internalLinePushEnabled: true
      }));
      setStudioConfigDraft((prev) => ({
        ...prev,
        telegramBotToken: '',
        telegramChatId: '',
        discordWebhookUrl: '',
        internalLinePushEnabled: true
      }));
      setReceiptCopied(false);
      if (forced && reason) {
        showToast(reason, 'warning');
      }
    };

    const handleUpdatePassword = async (targetId, newPassword) => {
      if (!newPassword.trim()) return showToast('密碼不能為空！');
      try {
        const isRevokingOther = isBossOrAdmin && targetId !== currentUser?.id;
        const patch = {
          pwd: newPassword.trim(),
          ...(isRevokingOther ? { sessionRevokedBefore: Date.now(), boundDevices: [] } : {})
        };
        await setDoc(doc(db, 'users', targetId), patch, { merge: true });
        logAuditEvent(db, {
          actorId: currentUser?.id,
          actorName: currentUser?.name,
          action: isRevokingOther ? 'reset_password_revoke_devices' : 'update_password',
          target: targetId,
          detail: isRevokingOther
            ? `重設帳號密碼並解除已登入裝置 (${targetId})`
            : `更新帳號密碼 (${targetId})`
        });
        showToast(
          isRevokingOther ? '✅ 密碼更新成功，並已強制登出該帳號其他裝置！' : '✅ 密碼更新成功！'
        );
        if (currentUser?.id === targetId) {
          setCurrentUser((prev) => ({ ...prev, pwd: newPassword.trim() }));
          setShowPwdModal(false);
          setUserNewPwd('');
        }
      } catch (err) {
        showToast('密碼更新失敗：' + err.message);
      }
    };

    const handleUpdateCommission = async (targetId, newRate) => {
      const rate = Number(newRate);
      if (isNaN(rate) || rate < 0 || rate > 100) return showToast('請輸入 0 ~ 100 之間的有效數字！');
      try {
        await setDoc(doc(db, 'users', targetId), { commissionRate: rate }, { merge: true });
        logAuditEvent(db, {
          actorId: currentUser?.id,
          actorName: currentUser?.name,
          action: 'update_commission',
          target: targetId,
          detail: `調整顧問 ${targetId} 基礎抽成率為 ${rate}%`
        });
        showToast('✅ 抽成率更新成功！報表已自動重新計算薪資。');
      } catch (err) {
        showToast('更新失敗：' + err.message);
      }
    };

    const getAdvisorCalendarId = (advisorId) =>
      teamMembers.find((m) => m.id === advisorId)?.calendarId || '';

    const handleUpdateAdvisorProfile = async (targetId, { avatarUrl = '', bio = '', specialties = [] }) => {
      if (!isBossOrAdmin && currentUser?.id !== targetId) {
        return showToast('權限不足：僅管理員或顧問本人可修改形象卡！', 'error');
      }
      const cleanAvatar = String(avatarUrl || '').trim();
      const cleanBio = String(bio || '').trim().slice(0, 60);
      const cleanSpecs = Array.isArray(specialties)
        ? specialties.map((s) => String(s || '').trim()).filter(Boolean).slice(0, 3)
        : [];
      try {
        await setDoc(
          doc(db, 'users', targetId),
          { avatarUrl: cleanAvatar, bio: cleanBio, specialties: cleanSpecs },
          { merge: true }
        );
        const nextMembers = teamMembers.map((m) =>
          m.id === targetId
            ? { ...m, avatarUrl: cleanAvatar, bio: cleanBio, specialties: cleanSpecs }
            : m
        );
        await syncPublicTeamDoc(db, nextMembers);
        showToast('✅ 已更新顧問形象卡！公開預約頁將同步呈現。', 'success');
      } catch (err) {
        showToast('更新形象卡失敗：' + err.message, 'error');
      }
    };

    const handleUpdateCalendarId = async (targetId, newCalendarId) => {
      if (!isBossOrAdmin) return;
      const cleanedCalendarId = String(newCalendarId || '').trim();
      try {
        await setDoc(doc(db, 'users', targetId), { calendarId: cleanedCalendarId }, { merge: true });
        logAuditEvent(db, {
          actorId: currentUser?.id,
          actorName: currentUser?.name,
          action: 'update_calendar_id',
          target: targetId,
          detail: cleanedCalendarId
            ? `更新顧問 ${targetId} Google 日曆 ID 為 ${cleanedCalendarId}`
            : `清除顧問 ${targetId} Google 日曆 ID（改用工作室預設日曆）`
        });
        showToast(
          cleanedCalendarId
            ? '✅ Google 日曆 ID 更新成功！後續預約將自動同步至該日曆。'
            : '✅ 已清除專屬日曆設定，後續預約將同步至工作室預設日曆。'
        );
      } catch (err) {
        showToast('更新失敗：' + err.message);
      }
    };

    const handleTogglePaid = async (advisorId, advisorName, month, currentStats) => {
      const docId = `${advisorId}_${month}`;
      const existingSnap = payrollSnapshots[docId];
      const isLocked = Boolean(existingSnap && (existingSnap.isLocked !== false));

      if (isLocked) {
        const warnMsg = currentStats.isPaid
          ? '⚠️ 注意：財務大腦已標記此月份為「已發薪」！\n確定仍要解除薪資快照鎖定嗎？'
          : '確定要取消「已鎖定快照」狀態嗎？\n這將解除歷史快照鎖定，該月薪資將隨最新規則重新計算。';
        if (await confirmDialog(warnMsg)) {
          await deleteDoc(doc(db, 'payroll_snapshots', docId));
        }
      } else {
        if (
          await confirmDialog(
            '💰 鎖定快照後，系統將保存此月份的薪資結算數據（與財務大腦同步）。\n未來即使更改抽成率，此月份數字也不會變動。確定結算嗎？'
          )
        ) {
          const payload = buildPayrollSnapshotPayload(advisorId, advisorName, month, currentStats, {
            isLocked: true
          });
          await setDoc(doc(db, 'payroll_snapshots', docId), payload, { merge: true });
        }
      }
    };

    const handleUpdateRevenue = async (e) => {
      e.preventDefault();
      if (!editingRevenue) return;
      try {
        const dt = new Date(editingRevenue.date);
        const localDateStr = getLocalDateStr(dt);
        const isoDate = dt.toISOString();
        const finalAmt = Number(editingRevenue.finalAmount);
        const matchedAdv = teamMembers.find((m) => m.id === editingRevenue.advisorId);

        await setDoc(
          doc(db, 'revenueRecords', editingRevenue.id),
          {
            finalAmount: finalAmt,
            amount: finalAmt,
            advisorId: editingRevenue.advisorId,
            ...(matchedAdv?.name ? { advisorName: matchedAdv.name } : {}),
            date: isoDate,
            timestamp: isoDate,
            dateStr: localDateStr
          },
          { merge: true }
        );
        logAuditEvent(db, {
          actorId: currentUser?.id,
          actorName: currentUser?.name,
          action: 'update_revenue',
          target: editingRevenue.id,
          detail: `修改營收紀錄：客戶 ${editingRevenue.customerName || '未填'}、金額 $${finalAmt}、歸屬 ${matchedAdv?.name || editingRevenue.advisorId}、日期 ${localDateStr}`
        });
        setEditingRevenue(null);
        showToast('✅ 營收紀錄修改成功！');
      } catch (err) {
        showToast('修改失敗：' + err.message);
      }
    };

    const handleDeleteRevenue = async (id) => {
      if (await confirmDialog('⚠️ 確定要刪除這筆營收紀錄嗎？\n(刪除後將從本月報表中永久移除，無法復原)')) {
        try {
          const targetRec = revenueRecords.find((r) => r.id === id);
          await deleteDoc(doc(db, 'revenueRecords', id));
          logAuditEvent(db, {
            actorId: currentUser?.id,
            actorName: currentUser?.name,
            action: 'delete_revenue',
            target: id,
            detail: targetRec
              ? `刪除營收紀錄：客戶 ${targetRec.customerName || '未填'}、金額 $${Number(targetRec.finalAmount ?? targetRec.amount) || 0}、歸屬 ${targetRec.advisorId || '-'}`
              : `刪除營收紀錄 (${id})`
          });
          showToast('🗑️ 已成功刪除！');
        } catch (err) {
          showToast('刪除失敗：' + err.message);
        }
      }
    };

    const exportToGoogleSheets = async () => {
      if (revenueRecords.length === 0) return showToast('目前沒有任何營收紀錄可匯出！');
      try {
        showToast('正在傳送資料至 Google Sheets...');
        await sendWebhook({ action: 'export', data: revenueRecords });
        showToast('✅ 匯出請求已送出，請至你的 Google Sheets 查看！');
      } catch {
        showToast('匯出失敗，請檢查網路連線。');
      }
    };

    // Studio Flagship Notification, LINE OA & Links Config
    const handleSaveStudioConfig = async (e) => {
      e.preventDefault();
      if (!isBossOrAdmin) {
        return showToast('權限不足：僅執行長與管理員可修改系統設定！', 'error');
      }
      const rawId = (studioConfigDraft.lineOaBasicId || '').trim() || '@391rliyb';
      const formattedId = rawId.startsWith('@') ? rawId : `@${rawId}`;
      const cleanInviteUrl =
        (studioConfigDraft.lineOaInviteUrl || '').trim() || 'https://line.me/R/ti/p/@391rliyb';
      const cleanMapsUrl = (studioConfigDraft.studioMapsUrl || '').trim();
      const cleanReviewUrl = (studioConfigDraft.googleReviewUrl || '').trim();
      const cleanTgToken = (studioConfigDraft.telegramBotToken || '').trim();
      const cleanTgChat = (studioConfigDraft.telegramChatId || '').trim();
      const cleanDiscord = (studioConfigDraft.discordWebhookUrl || '').trim();
      const nextInternalLine = studioConfigDraft.internalLinePushEnabled !== false;
      const nextMinHours = Math.max(
        1,
        Math.min(168, Math.round(Number(studioConfigDraft.selfRescheduleMinHours) || 24))
      );
      const nextAllowSelfReschedule = studioConfigDraft.allowClientSelfReschedule !== false;
      const nextShowAiHelper = studioConfigDraft.showAiHelper !== false;
      const nextShowLineConcierge = studioConfigDraft.showLineConciergeCard !== false;
      const nextShowWaitlist = studioConfigDraft.showWaitlistOption !== false;
      const nextNoticeBanner = (studioConfigDraft.bookingNoticeBanner || '').trim().slice(0, 160);
      const nextAllowAdvisorAllStore = Boolean(studioConfigDraft.allowAdvisorAllStoreCheckin);
      const nextRequirePassportNameVerify = studioConfigDraft.requirePassportNameVerify !== false;
      const nextStaffIdleLogoutMinutes =
        studioConfigDraft.staffIdleLogoutMinutes !== undefined
          ? Math.max(0, Math.min(480, Math.round(Number(studioConfigDraft.staffIdleLogoutMinutes) || 0)))
          : 120;
      const nextMaskClientPhoneForStaff = Boolean(studioConfigDraft.maskClientPhoneForStaff);
      const nextPublicBookingMaxDays =
        studioConfigDraft.publicBookingMaxDays !== undefined
          ? Math.max(7, Math.min(365, Math.round(Number(studioConfigDraft.publicBookingMaxDays) || 30)))
          : 30;
      const nextEnableBodyMapCompareExport = Boolean(studioConfigDraft.enableBodyMapCompareExport);
      const nextEnablePassportStatementExport = Boolean(
        studioConfigDraft.enablePassportStatementExport
      );
      const nextEnableTestClients = Boolean(studioConfigDraft.enableTestClients);
      const defaultAdvisor =
        currentUser && currentUser.role !== 'staff'
          ? { id: currentUser.id, name: currentUser.name || currentUser.id }
          : (() => {
              const firstBookable = (teamMembers || []).find((m) => m.role !== 'staff');
              return firstBookable
                ? { id: firstBookable.id, name: firstBookable.name || firstBookable.id }
                : { id: 'ted', name: 'Ted' };
            })();

      setIsSavingStudioConfig(true);
      try {
        await setDoc(
          doc(db, 'settings', 'studioConfig'),
          {
            lineOaBasicId: formattedId,
            lineOaInviteUrl: cleanInviteUrl,
            studioMapsUrl: cleanMapsUrl,
            googleReviewUrl: cleanReviewUrl,
            selfRescheduleMinHours: nextMinHours,
            allowClientSelfReschedule: nextAllowSelfReschedule,
            showAiHelper: nextShowAiHelper,
            showLineConciergeCard: nextShowLineConcierge,
            showWaitlistOption: nextShowWaitlist,
            bookingNoticeBanner: nextNoticeBanner,
            allowAdvisorAllStoreCheckin: nextAllowAdvisorAllStore,
            requirePassportNameVerify: nextRequirePassportNameVerify,
            staffIdleLogoutMinutes: nextStaffIdleLogoutMinutes,
            maskClientPhoneForStaff: nextMaskClientPhoneForStaff,
            publicBookingMaxDays: nextPublicBookingMaxDays,
            enableBodyMapCompareExport: nextEnableBodyMapCompareExport,
            enablePassportStatementExport: nextEnablePassportStatementExport,
            enableTestClients: nextEnableTestClients,
            telegramBotToken: deleteField(),
            telegramChatId: deleteField(),
            discordWebhookUrl: deleteField(),
            internalLinePushEnabled: deleteField()
          },
          { merge: true }
        );
        await setDoc(
          doc(db, 'settings', 'notificationConfig'),
          {
            telegramBotToken: cleanTgToken,
            telegramChatId: cleanTgChat,
            discordWebhookUrl: cleanDiscord,
            internalLinePushEnabled: nextInternalLine
          },
          { merge: true }
        );
        if (nextEnableTestClients) {
          await ensureTestClientsSeeded(db, {
            advisorId: defaultAdvisor.id,
            advisorName: defaultAdvisor.name
          });
        }
        setStudioConfigDraft((prev) => ({
          ...prev,
          lineOaBasicId: formattedId,
          lineOaInviteUrl: cleanInviteUrl,
          studioMapsUrl: cleanMapsUrl,
          googleReviewUrl: cleanReviewUrl,
          selfRescheduleMinHours: nextMinHours,
          allowClientSelfReschedule: nextAllowSelfReschedule,
          showAiHelper: nextShowAiHelper,
          showLineConciergeCard: nextShowLineConcierge,
          showWaitlistOption: nextShowWaitlist,
          bookingNoticeBanner: nextNoticeBanner,
          allowAdvisorAllStoreCheckin: nextAllowAdvisorAllStore,
          requirePassportNameVerify: nextRequirePassportNameVerify,
          staffIdleLogoutMinutes: nextStaffIdleLogoutMinutes,
          maskClientPhoneForStaff: nextMaskClientPhoneForStaff,
          publicBookingMaxDays: nextPublicBookingMaxDays,
          enableBodyMapCompareExport: nextEnableBodyMapCompareExport,
          enablePassportStatementExport: nextEnablePassportStatementExport,
          enableTestClients: nextEnableTestClients,
          telegramBotToken: cleanTgToken,
          telegramChatId: cleanTgChat,
          discordWebhookUrl: cleanDiscord,
          internalLinePushEnabled: nextInternalLine
        }));
        setStudioConfigSaved(true);
        setTimeout(() => setStudioConfigSaved(false), 3500);
      } catch (err) {
        showToast('儲存設定失敗：' + err.message, 'error');
      } finally {
        setIsSavingStudioConfig(false);
      }
    };

    const handleMarkCareDone = async (appt, updates) => {
      if (!appt?.id) return;
      try {
        await updateDoc(doc(db, 'appointments', appt.id), updates);
      } catch (err) {
        showToast('更新關懷狀態失敗：' + err.message);
      }
    };

    const handleResolveWaitlist = async (item) => {
      if (!item?.id) return;
      try {
        await updateDoc(doc(db, 'waitlist', item.id), {
          status: 'resolved',
          resolvedAt: new Date().toISOString()
        });
      } catch (err) {
        showToast('更新候補狀態失敗：' + err.message);
      }
    };

    const handleDeleteWaitlist = async (item) => {
      if (!item?.id) return;
      if (!await confirmDialog(`確定要刪除 ${item.name || ''} 的候補登記嗎？`)) return;
      try {
        await deleteDoc(doc(db, 'waitlist', item.id));
      } catch (err) {
        showToast('刪除候補失敗：' + err.message);
      }
    };

    const handleRotateStoreKey = async () => {
      if (isRotatingStoreKey || !isBossOrAdmin) return;
      if (
        !await confirmDialog(
          '確定要更換店內報到金鑰嗎？\n更換後「舊立牌 QR Code」將立即失效，需改掃描新立牌。'
        )
      ) {
        return;
      }
      setIsRotatingStoreKey(true);
      try {
        const newKey =
          'SR-' +
          Math.random().toString(36).slice(2, 8).toUpperCase() +
          '-' +
          Date.now().toString(36).slice(-4).toUpperCase();
        await setDoc(
          doc(db, 'settings', 'studioConfig'),
          { inStoreCheckinKey: newKey },
          { merge: true }
        );
        try {
          if (localStorage.getItem('sr_kiosk_store_key')) {
            localStorage.setItem('sr_kiosk_store_key', newKey);
          }
        } catch {
          // ignore storage errors
        }
        showToast(`✅ 已更換店內報到金鑰為 ${newKey}，舊立牌 QR 已失效！`);
      } catch (err) {
        showToast('更換金鑰失敗：' + err.message);
      } finally {
        setIsRotatingStoreKey(false);
      }
    };

    const handleUnbindCustomerLine = async (rawPhone, customerName) => {
      if (!isBossOrAdmin) {
        showToast('此操作僅限管理員／最高管理員／執行長使用！');
        return;
      }
      const normPhone = normalizeContact(rawPhone || '');
      if (!normPhone) return;
      if (
        !await confirmDialog(
          `確定要解除「${customerName || normPhone}」的官方 LINE 綁定嗎？\n解除後將停止每日 13:30 LINE 自動提醒，客戶日後可重新傳送「綁定 ${normPhone}」再次綁定。`
        )
      ) {
        return;
      }
      try {
        const targetDocId = customerByNormPhone?.[normPhone]?.id || normPhone;
        await updateDoc(doc(db, 'customers', targetDocId), {
          lineUserId: deleteField(),
          lineBoundAt: deleteField()
        });
        logAuditEvent(db, {
          actorId: currentUser?.id,
          actorName: currentUser?.name,
          action: 'unbind_line_oa',
          target: `${customerName || normPhone} (${targetDocId})`,
          detail: `解除客戶 ${customerName || normPhone} (${normPhone}) 官方 LINE 綁定`
        });
        showToast(`🔓 已解除 ${customerName || normPhone} 的官方 LINE 綁定！`);
      } catch (err) {
        showToast('解除 LINE 綁定失敗：' + err.message);
      }
    };

    const handleRevokeKioskDevice = async (deviceId, label) => {
      if (!isBossOrAdmin || !deviceId) {
        showToast('此操作僅限執行長／管理員使用！', 'error');
        return;
      }
      if (
        !await confirmDialog(
          `確定要遠端解除報到平板「${label || deviceId}」的綁定嗎？\n解除後該平板將立即回到鎖定畫面，需由管理員重新授權才可報到。`
        )
      ) {
        return;
      }
      try {
        const configRef = doc(db, 'settings', 'studioConfig');
        const snap = await getDoc(configRef);
        const existing = snap.exists() ? snap.data() || {} : {};
        const boundList = Array.isArray(existing.boundKioskDevices) ? existing.boundKioskDevices : [];
        const nextBound = boundList.filter((d) => d && d.deviceId && d.deviceId !== deviceId);
        const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
        const rawRevoked =
          existing.revokedKioskDevices && typeof existing.revokedKioskDevices === 'object'
            ? existing.revokedKioskDevices
            : {};
        const prunedRevoked = Object.entries(rawRevoked)
          .filter(([, ts]) => Number(ts) > cutoff)
          .sort((a, b) => Number(b[1]) - Number(a[1]))
          .slice(0, 29)
          .reduce((acc, [k, v]) => {
            acc[k] = Number(v);
            return acc;
          }, {});
        prunedRevoked[deviceId] = Date.now();
        await setDoc(
          configRef,
          { boundKioskDevices: nextBound, revokedKioskDevices: prunedRevoked },
          { merge: true }
        );
        logAuditEvent(db, {
          actorId: currentUser?.id,
          actorName: currentUser?.name,
          action: 'revoke_kiosk_device',
          target: label || deviceId,
          detail: `遠端解除店內報到平板綁定：${label || deviceId} (${deviceId})`
        });
        showToast(`🔓 已遠端解除報到平板「${label || deviceId}」綁定！`, 'success');
      } catch (err) {
        showToast('解除報到平板失敗：' + err.message, 'error');
      }
    };

    const handleRevokeAllKioskDevices = async () => {
      if (!isBossOrAdmin) {
        showToast('此操作僅限執行長／管理員使用！', 'error');
        return;
      }
      if (
        !await confirmDialog(
          '確定要「一鍵解除全部店內報到平板」的綁定嗎？\n解除後所有已綁定（包含舊版尚未登記）的常駐平板都會立即退回鎖定畫面；店內紙本報到立牌 QR 不受影響。'
        )
      ) {
        return;
      }
      try {
        await setDoc(
          doc(db, 'settings', 'studioConfig'),
          { boundKioskDevices: [], kioskRevokedBefore: Date.now() },
          { merge: true }
        );
        logAuditEvent(db, {
          actorId: currentUser?.id,
          actorName: currentUser?.name,
          action: 'revoke_all_kiosk_devices',
          target: 'all_kiosk_devices',
          detail: '一鍵遠端解除全部店內報到平板綁定'
        });
        showToast('🔓 已解除全部店內報到平板綁定！', 'success');
      } catch (err) {
        showToast('解除全部報到平板失敗：' + err.message, 'error');
      }
    };

    const handleRevokeStaffDevice = async (userId, userName, deviceId, deviceLabel) => {
      if (!isBossOrAdmin || !userId || !deviceId) {
        showToast('此操作僅限執行長／管理員使用！', 'error');
        return;
      }
      const isSelfCurrentDevice = userId === currentUser?.id && deviceId === getOrCreateDeviceId();
      if (
        !await confirmDialog(
          isSelfCurrentDevice
            ? `您正要解除「目前正在使用的這台裝置」(${deviceLabel || deviceId})！\n確認後本機將立即登出，確定嗎？`
            : `確定要解除「${userName || userId}」在「${deviceLabel || deviceId}」的登入權限嗎？\n三套系統（預約／紀錄／財務）將同步強制登出該裝置。`
        )
      ) {
        return;
      }
      try {
        const userRef = doc(db, 'users', userId);
        const snap = await getDoc(userRef);
        const existing = snap.exists() ? snap.data() || {} : {};
        const boundList = Array.isArray(existing.boundDevices) ? existing.boundDevices : [];
        const nextBound = boundList.filter((d) => d && d.deviceId && d.deviceId !== deviceId);
        const rawRevoked =
          existing.revokedDeviceIds && typeof existing.revokedDeviceIds === 'object'
            ? existing.revokedDeviceIds
            : {};
        const nextRevoked = { ...rawRevoked, [deviceId]: Date.now() };
        await setDoc(
          userRef,
          { boundDevices: nextBound, revokedDeviceIds: nextRevoked },
          { merge: true }
        );
        logAuditEvent(db, {
          actorId: currentUser?.id,
          actorName: currentUser?.name,
          action: 'revoke_staff_device',
          target: `${userName || userId} (${userId})`,
          detail: `解除員工裝置登入：${deviceLabel || deviceId} (${deviceId})`
        });
        showToast(`🔓 已解除 ${userName || userId} 的「${deviceLabel || deviceId}」裝置！`, 'success');
      } catch (err) {
        showToast('解除裝置失敗：' + err.message, 'error');
      }
    };

    const handleForceLogoutMember = async (userId, userName) => {
      if (!isBossOrAdmin || !userId) {
        showToast('此操作僅限執行長／管理員使用！', 'error');
        return;
      }
      const isSelf = userId === currentUser?.id;
      if (
        !await confirmDialog(
          isSelf
            ? `確定要強制登出您自己（${userName || userId}）的所有裝置嗎？\n包含目前這台裝置在內，三套系統都將立即登出。`
            : `確定要強制登出「${userName || userId}」的所有已登入裝置嗎？\n預約／紀錄／財務三套系統將同步立即生效。`
        )
      ) {
        return;
      }
      try {
        await setDoc(
          doc(db, 'users', userId),
          { sessionRevokedBefore: Date.now(), boundDevices: [] },
          { merge: true }
        );
        logAuditEvent(db, {
          actorId: currentUser?.id,
          actorName: currentUser?.name,
          action: 'force_logout_member',
          target: `${userName || userId} (${userId})`,
          detail: `強制登出成員所有裝置：${userName || userId}`
        });
        showToast(`🔓 已強制登出 ${userName || userId} 的所有裝置！`, 'success');
      } catch (err) {
        showToast('強制登出失敗：' + err.message, 'error');
      }
    };

    const handleForceLogoutAllOtherDevices = async () => {
      if (!isBossOrAdmin || !currentUser?.id) {
        showToast('此操作僅限執行長／管理員使用！', 'error');
        return;
      }
      if (
        !await confirmDialog(
          '⚠️ 確定要「強制登出所有其他裝置」嗎？\n所有團隊成員及其他電腦／手機的三套系統將立即登出，僅保留您目前正在使用的這台裝置。'
        )
      ) {
        return;
      }
      try {
        const now = Date.now();
        const myDeviceId = getOrCreateDeviceId();
        const safeLoginAt = now + 50;
        // 先更新本機 session 的 loginAt，確保後續即時監聽不會誤踢自己
        writeStaffSession(currentUser, { deviceId: myDeviceId, loginAt: safeLoginAt });
        await Promise.all(
          teamMembers.map((m) => {
            if (!m?.id) return Promise.resolve();
            if (m.id === currentUser.id) {
              return setDoc(
                doc(db, 'users', m.id),
                {
                  sessionRevokedBefore: now,
                  boundDevices: [
                    {
                      deviceId: myDeviceId,
                      label: detectDeviceLabel(),
                      app: '預約系統',
                      lastLoginAt: new Date(safeLoginAt).toISOString()
                    }
                  ]
                },
                { merge: true }
              );
            }
            return setDoc(
              doc(db, 'users', m.id),
              { sessionRevokedBefore: now, boundDevices: [] },
              { merge: true }
            );
          })
        );
        logAuditEvent(db, {
          actorId: currentUser?.id,
          actorName: currentUser?.name,
          action: 'force_logout_all_other_devices',
          target: 'all_staff_devices',
          detail: `強制登出全體其他裝置（保留本機 ${detectDeviceLabel()}）`
        });
        showToast('🔓 已強制登出所有其他裝置，僅保留本機登入狀態！', 'success');
      } catch (err) {
        showToast('強制登出失敗：' + err.message, 'error');
      }
    };

    // Products & Deposit Plans
    const handleAddProduct = async (e) => {
      e.preventDefault();
      if (!newProduct.name || !newProduct.price) return;
      const updatedList = { ...priceList };
      updatedList[newProduct.type] = [
        ...(updatedList[newProduct.type] || []),
        {
          name: newProduct.name,
          price: Number(newProduct.price),
          commission: Number(newProduct.commission) || 0
        }
      ];
      try {
        await setDoc(doc(db, 'settings', 'priceList'), updatedList);
        setNewProduct({ type: newProduct.type, name: '', price: '', commission: '' });
        showToast('✅ 商品新增成功！');
      } catch (err) {
        showToast('新增失敗: ' + err.message);
      }
    };

    const handleDeleteProduct = async (type, index) => {
      if (!await confirmDialog('確定要刪除這個項目嗎？')) return;
      const updatedList = { ...priceList };
      updatedList[type] = (updatedList[type] || []).filter((_, i) => i !== index);
      try {
        await setDoc(doc(db, 'settings', 'priceList'), updatedList);
      } catch {
        showToast('刪除失敗');
      }
    };

    const handleAddPlan = async (e) => {
      e.preventDefault();
      if (!newPlan.label || !newPlan.sessions || !newPlan.defaultPrice) {
        return showToast('請完整填寫方案名稱、堂數與價格！');
      }
      try {
        await addDoc(collection(db, 'deposit_plans'), {
          label: newPlan.label,
          sessions: Number(newPlan.sessions),
          defaultPrice: Number(newPlan.defaultPrice)
        });
        setNewPlan({ label: '', sessions: '', defaultPrice: '' });
        showToast('✅ 儲值方案新增成功！前台將會自動同步。');
      } catch (err) {
        showToast('新增失敗: ' + err.message);
      }
    };

    const handleDeletePlan = async (id, label) => {
      if (!await confirmDialog(`確定要刪除「${label}」嗎？\n這將會從前台收銀選項中移除。`)) return;
      try {
        await deleteDoc(doc(db, 'deposit_plans', id));
      } catch {
        showToast('刪除失敗');
      }
    };

    const handleStartEditPlan = (plan) => {
      setEditingPlanId(plan.id);
      setEditPlanForm({
        label: plan.label || '',
        sessions: String(plan.sessions ?? ''),
        defaultPrice: String(plan.defaultPrice ?? '')
      });
    };

    const handleSaveEditPlan = async (id) => {
      if (!editPlanForm.label || !editPlanForm.sessions || !editPlanForm.defaultPrice) {
        return showToast('資料不能為空！');
      }
      try {
        await updateDoc(doc(db, 'deposit_plans', id), {
          label: editPlanForm.label,
          sessions: Number(editPlanForm.sessions),
          defaultPrice: Number(editPlanForm.defaultPrice)
        });
        setEditingPlanId(null);
        showToast('✅ 方案修改成功！');
      } catch (err) {
        showToast('修改失敗: ' + err.message);
      }
    };

    const handleUpdateFeedbackStatus = async (feedbackId, { followUpStatus, followUpNote }) => {
      if (!isBossOrAdmin || !feedbackId) return;
      try {
        const nextStatus = followUpStatus === 'resolved' ? 'resolved' : 'pending';
        await setDoc(
          doc(db, 'client_feedbacks', feedbackId),
          {
            followUpStatus: nextStatus,
            followUpNote: String(followUpNote || '').trim(),
            resolvedAt: nextStatus === 'resolved' ? new Date().toISOString() : '',
            resolvedBy: nextStatus === 'resolved' ? (currentUser?.name || currentUser?.id || '') : ''
          },
          { merge: true }
        );
        logAuditEvent(db, {
          actorId: currentUser?.id,
          actorName: currentUser?.name,
          action: 'update_feedback_status',
          target: feedbackId,
          detail:
            nextStatus === 'resolved'
              ? `標記客戶回饋 ${feedbackId} 為已關懷結案`
              : `重新開啟客戶回饋 ${feedbackId} 追蹤狀態`
        });
        showToast(
          nextStatus === 'resolved' ? '✅ 已標記為「已關懷結案」' : '已重新開啟追蹤狀態',
          'success'
        );
      } catch (err) {
        showToast('更新回饋狀態失敗：' + err.message, 'error');
      }
    };

    const resolveDefaultTestAdvisor = () => {
      if (currentUser && currentUser.role !== 'staff') {
        return { id: currentUser.id, name: currentUser.name || currentUser.id };
      }
      const firstBookable = (teamMembers || []).find((m) => m.role !== 'staff');
      return firstBookable
        ? { id: firstBookable.id, name: firstBookable.name || firstBookable.id }
        : { id: 'ted', name: 'Ted' };
    };

    const handleToggleTestClients = async (nextEnabled) => {
      if (!isBossOrAdmin || isManagingTestClients) return;
      const enabled = Boolean(nextEnabled);
      setIsManagingTestClients(true);
      try {
        await setDoc(
          doc(db, 'settings', 'studioConfig'),
          { enableTestClients: enabled },
          { merge: true }
        );
        setStudioConfigDraft((prev) => ({ ...prev, enableTestClients: enabled }));
        if (enabled) {
          await ensureTestClientsSeeded(db, resolveDefaultTestAdvisor());
        }
        logAuditEvent(db, {
          actorId: currentUser?.id,
          actorName: currentUser?.name,
          action: 'toggle_test_clients',
          target: 'studioConfig.enableTestClients',
          detail: enabled ? '開啟測試個案演練模式並確認示範資料存在' : '關閉測試個案演練模式（三系統隱藏測試個案）'
        });
        showToast(
          enabled
            ? '已開啟測試個案模式並載入 2 位示範測試個案！'
            : '已關閉測試個案模式，全系統已隱藏測試個案。',
          'success'
        );
      } catch (err) {
        showToast('切換測試個案模式失敗：' + err.message, 'error');
      } finally {
        setIsManagingTestClients(false);
      }
    };

    const handleResetTestClients = async () => {
      if (!isBossOrAdmin || isManagingTestClients) return;
      const ok = await confirmDialog(
        '確定要重置 2 位測試個案資料嗎？\n將恢復為初始套票餘額（8/10 堂）、今日與明日預約，並清除先前練習產生的測試收銀與測試紀錄。'
      );
      if (!ok) return;
      setIsManagingTestClients(true);
      try {
        await seedTestClientsData(db, resolveDefaultTestAdvisor());
        await setDoc(
          doc(db, 'settings', 'studioConfig'),
          { enableTestClients: true },
          { merge: true }
        );
        setStudioConfigDraft((prev) => ({ ...prev, enableTestClients: true }));
        logAuditEvent(db, {
          actorId: currentUser?.id,
          actorName: currentUser?.name,
          action: 'reset_test_clients',
          target: 'test_clients',
          detail: '重置 2 位測試個案（0900000001 / 0900000002）初始資料與今日明日預約'
        });
        showToast('已重置 2 位測試個案資料並刷新今日／明日預約！', 'success');
      } catch (err) {
        showToast('重置測試個案失敗：' + err.message, 'error');
      } finally {
        setIsManagingTestClients(false);
      }
    };

    const handlePurgeTestClients = async () => {
      if (!isBossOrAdmin || isManagingTestClients) return;
      const ok = await confirmDialog(
        '確定要徹底刪除資料庫中所有測試個案與相關演練紀錄嗎？\n（正式顧客資料完全不受影響，日後可隨時重新開啟建立）'
      );
      if (!ok) return;
      setIsManagingTestClients(true);
      try {
        await setDoc(
          doc(db, 'settings', 'studioConfig'),
          { enableTestClients: false },
          { merge: true }
        );
        setStudioConfigDraft((prev) => ({ ...prev, enableTestClients: false }));
        const removed = await purgeTestClientsData(db);
        logAuditEvent(db, {
          actorId: currentUser?.id,
          actorName: currentUser?.name,
          action: 'purge_test_clients',
          target: 'test_clients',
          detail: `徹底清除資料庫所有測試個案與演練紀錄（共清理 ${removed} 筆文件）`
        });
        showToast('已徹底清除全部測試資料並關閉測試個案模式！', 'success');
      } catch (err) {
        showToast('清除測試資料失敗：' + err.message, 'error');
      } finally {
        setIsManagingTestClients(false);
      }
    };

    // POS handlers

  return { handleLogin, handleLogout, handleUpdatePassword, handleUpdateCommission, getAdvisorCalendarId, handleUpdateCalendarId, handleUpdateAdvisorProfile, handleUpdateFeedbackStatus, handleTogglePaid, handleUpdateRevenue, handleDeleteRevenue, exportToGoogleSheets, handleSaveStudioConfig, handleToggleTestClients, handleResetTestClients, handlePurgeTestClients, handleMarkCareDone, handleResolveWaitlist, handleDeleteWaitlist, handleRotateStoreKey, handleUnbindCustomerLine, handleRevokeKioskDevice, handleRevokeAllKioskDevices, handleRevokeStaffDevice, handleForceLogoutMember, handleForceLogoutAllOtherDevices, handleAddProduct, handleDeleteProduct, handleAddPlan, handleDeletePlan, handleStartEditPlan, handleSaveEditPlan };
}
