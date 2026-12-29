import { showToast, confirmDialog } from '../utils/uiFeedback';
import { collection, addDoc, deleteDoc, doc, getDoc, setDoc, updateDoc, deleteField } from 'firebase/firestore';
import { signInAnonymously, signOut } from 'firebase/auth';
import { db, auth } from '../config/firebase';
import { SESSION_STORAGE_KEY, normalizeContact, getLocalDateStr } from '../utils/shared';
import { syncPublicTeamDoc } from '../utils/sso';
import { buildPayrollSnapshotPayload } from '../utils/payroll';
import { sendWebhook } from '../utils/webhook';
import { logAuditEvent } from '../utils/audit';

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

    const handleLogout = async () => {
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
    };

    const handleUpdatePassword = async (targetId, newPassword) => {
      if (!newPassword.trim()) return showToast('密碼不能為空！');
      try {
        await setDoc(doc(db, 'users', targetId), { pwd: newPassword.trim() }, { merge: true });
        logAuditEvent(db, {
          actorId: currentUser?.id,
          actorName: currentUser?.name,
          action: 'update_password',
          target: targetId,
          detail: `更新帳號密碼 (${targetId})`
        });
        showToast('✅ 密碼更新成功！');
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
      const rawId = (studioConfigDraft.lineOaBasicId || '').trim();
      const formattedId = rawId ? (rawId.startsWith('@') ? rawId : `@${rawId}`) : '';
      const cleanInviteUrl = (studioConfigDraft.lineOaInviteUrl || '').trim() || 'https://lin.ee/SaYoB3y';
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

    // POS handlers

  return { handleLogin, handleLogout, handleUpdatePassword, handleUpdateCommission, getAdvisorCalendarId, handleUpdateCalendarId, handleUpdateAdvisorProfile, handleUpdateFeedbackStatus, handleTogglePaid, handleUpdateRevenue, handleDeleteRevenue, exportToGoogleSheets, handleSaveStudioConfig, handleMarkCareDone, handleResolveWaitlist, handleDeleteWaitlist, handleRotateStoreKey, handleUnbindCustomerLine, handleAddProduct, handleDeleteProduct, handleAddPlan, handleDeletePlan, handleStartEditPlan, handleSaveEditPlan };
}
