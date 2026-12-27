import { syncPublicTeamDoc } from '../utils/sso';
import { showToast, confirmDialog } from '../utils/uiFeedback';
import { deleteDoc, doc, setDoc, writeBatch } from 'firebase/firestore';
import { db } from '../config/firebase';
import { SERVICE_TYPES, ALL_TIME_SLOTS, getLocalDateStr, copyToClipboard } from '../utils/shared';
import { callGeminiAPI } from '../utils/gemini';
import { logAuditEvent } from '../utils/audit';

/**
 * useTeamScheduleActions — App.jsx 拆出的操作邏輯（純事件處理器，無 React state）。
 * 所有 state 與 setter 由 App 透過 ctx 傳入，行為與拆分前完全相同。
 */
export function useTeamScheduleActions(ctx) {
  const {
    activeAdvisors,
    additionalDates,
    adviceMap,
    aiInput,
    aiRec,
    currentUser,
    isAdminHidden,
    isBossOrAdmin,
    isReorderingTeam,
    newAdvisor,
    rangeEndDate,
    rangeStartDate,
    scheduleAdvisorId,
    scheduleDate,
    schedules = [],
    selectedSlots,
    setActiveAdvisors,
    setAdditionalDates,
    setAdviceMap,
    setAiRec,
    setFormData,
    setIsReorderingTeam,
    setIsSavingSchedule,
    setLoadingAi,
    setNewAdvisor,
    setRangeEndDate,
    setRangeStartDate,
    setSelectedSlots,
    teamMembers,
  } = ctx;

    const handleMoveAdvisorOrder = async (index, direction) => {
      if (!isBossOrAdmin || isReorderingTeam) return;
      const targetIndex = index + direction;
      if (targetIndex < 0 || targetIndex >= teamMembers.length) return;

      const reordered = [...teamMembers];
      const [moved] = reordered.splice(index, 1);
      reordered.splice(targetIndex, 0, moved);

      setIsReorderingTeam(true);
      try {
        const batch = writeBatch(db);
        reordered.forEach((member, idx) => {
          batch.set(doc(db, 'users', member.id), { sortOrder: idx }, { merge: true });
        });
        await batch.commit();
        syncPublicTeamDoc(db, reordered).catch(() => {});
        logAuditEvent(db, {
          actorId: currentUser?.id,
          actorName: currentUser?.name,
          action: 'reorder_advisors',
          target: moved.id,
          detail: `調整顧問排序：${moved.name || moved.id}（位置 ${index + 1} → ${targetIndex + 1}）`
        });
      } catch (err) {
        showToast('調整順序失敗：' + err.message);
      } finally {
        setIsReorderingTeam(false);
      }
    };

    const handleAddAdvisor = async (e) => {
      e.preventDefault();
      if (teamMembers.find((m) => m.id === newAdvisor.id)) {
        return showToast('帳號ID已存在，請使用另一個英文帳號！');
      }
      try {
        const advisorData = {
          ...newAdvisor,
          commissionRate: Number(newAdvisor.commissionRate) || 50,
          calendarId: (newAdvisor.calendarId || '').trim(),
          sortOrder: teamMembers.length
        };
        await setDoc(doc(db, 'users', newAdvisor.id), advisorData);
        syncPublicTeamDoc(db, [...teamMembers, advisorData]).catch(() => {});

        const updatedActive = Array.from(new Set([...activeAdvisors, newAdvisor.id]));
        await setDoc(doc(db, 'settings', 'teamConfig'), { activeIds: updatedActive }, { merge: true });
        setNewAdvisor({ id: '', name: '', pwd: '', role: 'advisor', commissionRate: 50, calendarId: '' });
        showToast('✅ 新增團隊成員成功！');
      } catch (err) {
        showToast('新增失敗：' + err.message);
      }
    };

    const handleDeleteAdvisor = async (id, name) => {
      if (id === 'ted' || id === 'admin') return showToast('⚠️ 無法刪除最高管理員！');
      if (
        !await confirmDialog(
          `確定要徹底刪除團隊成員「${name}」嗎？\n(過去由他服務的訂單依然會保留姓名，不會影響營收數據)`
        )
      ) {
        return;
      }
      try {
        await deleteDoc(doc(db, 'users', id));
        syncPublicTeamDoc(db, teamMembers.filter((m) => m.id !== id)).catch(() => {});
        if (activeAdvisors.includes(id)) {
          const nextActive = activeAdvisors.filter((aid) => aid !== id);
          setActiveAdvisors(nextActive);
          await setDoc(doc(db, 'settings', 'teamConfig'), { activeIds: nextActive }, { merge: true });
        }
        logAuditEvent(db, {
          actorId: currentUser?.id,
          actorName: currentUser?.name,
          action: 'delete_advisor',
          target: id,
          detail: `刪除團隊成員：${name} (${id})`
        });
        showToast('🗑️ 團隊成員已刪除！');
      } catch (err) {
        showToast('刪除失敗：' + err.message);
      }
    };

    const handleToggleAdminVisibility = async () => {
      try {
        await setDoc(doc(db, 'settings', 'teamConfig'), { isAdminHidden: !isAdminHidden }, { merge: true });
        showToast(isAdminHidden ? '✅ 最高管理員已顯示於選單。' : '🛡️ 最高管理員已隱藏！請在登入時使用「手動輸入」來登入。');
      } catch (err) {
        showToast('設定失敗：' + err.message);
      }
    };

    // Schedule handlers
    const handleSectionSelect = (startH, endH) => {
      const sectionSlots = ALL_TIME_SLOTS.filter((s) => {
        const h = parseInt(s.split(':')[0], 10);
        return h >= startH && h < endH;
      });
      setSelectedSlots((prev) => {
        const allSelected = sectionSlots.every((s) => prev.includes(s));
        return allSelected
          ? prev.filter((s) => !sectionSlots.includes(s))
          : Array.from(new Set([...prev, ...sectionSlots]));
      });
    };

    const toggleAdminSlot = (slot) =>
      setSelectedSlots((prev) => (prev.includes(slot) ? prev.filter((s) => s !== slot) : [...prev, slot]));

    const toggleExtraDate = (dateStr) => {
      if (dateStr === scheduleDate) {
        showToast('此日期已是上方選擇的主排班日期！');
        return;
      }
      setAdditionalDates((prev) =>
        prev.includes(dateStr) ? prev.filter((d) => d !== dateStr) : [...prev, dateStr]
      );
    };

    const handleBatchAddRange = () => {
      if (!rangeStartDate || !rangeEndDate) return showToast('請填寫開始與結束日期！');
      if (new Date(rangeEndDate) < new Date(rangeStartDate)) return showToast('結束日期不能早於開始日期！');
      const [sy, sm, sd] = rangeStartDate.split('-').map(Number);
      const [ey, em, ed] = rangeEndDate.split('-').map(Number);
      const currentDate = new Date(sy, sm - 1, sd);
      const endDate = new Date(ey, em - 1, ed);
      const addedList = [];
      while (currentDate <= endDate) {
        const dateStr = getLocalDateStr(currentDate);
        if (dateStr !== scheduleDate && !additionalDates.includes(dateStr)) addedList.push(dateStr);
        currentDate.setDate(currentDate.getDate() + 1);
      }
      if (addedList.length > 0) {
        setAdditionalDates((prev) => [...prev, ...addedList].sort());
        showToast(`✅ 已成功匯入 ${addedList.length} 天！`);
        setRangeStartDate('');
        setRangeEndDate('');
      }
    };

    const handleSaveSchedule = async () => {
      if (!scheduleDate || !scheduleAdvisorId) return showToast('請先選擇顧問與日期！');
      setIsSavingSchedule(true);
      try {
        const batch = writeBatch(db);
        [scheduleDate, ...additionalDates].forEach((date) => {
          const docRef = doc(db, 'schedules', `${scheduleAdvisorId}_${date}`);
          if (selectedSlots.length === 0) batch.delete(docRef);
          else
            batch.set(docRef, {
              advisorId: scheduleAdvisorId,
              date,
              slots: [...selectedSlots].sort(),
              updatedAt: new Date().toISOString()
            });
        });
        await batch.commit();
        showToast(`✅ 排班設定已成功套用至 ${1 + additionalDates.length} 個日期！`);
        setAdditionalDates([]);
      } catch (err) {
        showToast('儲存失敗：' + err.message);
      } finally {
        setIsSavingSchedule(false);
      }
    };

    const shiftDateDays = (dateStr, deltaDays) => {
      const [y, m, d] = String(dateStr || '').split('-').map(Number);
      if (!y || !m || !d) return '';
      const dt = new Date(y, m - 1, d);
      dt.setDate(dt.getDate() + deltaDays);
      return getLocalDateStr(dt);
    };

    const handleCopyLastWeekSingleDay = () => {
      if (!scheduleDate || !scheduleAdvisorId) return showToast('請先選擇顧問與日期！');
      const prevDateStr = shiftDateDays(scheduleDate, -7);
      const existing = schedules.find(
        (s) => s.advisorId === scheduleAdvisorId && s.date === prevDateStr
      );
      if (existing && Array.isArray(existing.slots) && existing.slots.length > 0) {
        setSelectedSlots([...existing.slots].sort());
        showToast(
          `✅ 已帶入上週同日（${prevDateStr}）的 ${existing.slots.length} 個時段，可微調後按儲存！`,
          'success'
        );
      } else {
        showToast(`上週同日（${prevDateStr}）查無排班紀錄。`, 'warning');
      }
    };

    const handleCopyLastWeekFullWeek = async () => {
      if (!scheduleDate || !scheduleAdvisorId) return showToast('請先選擇顧問與日期！');
      const advisorName =
        teamMembers.find((m) => m.id === scheduleAdvisorId)?.name || scheduleAdvisorId;
      const sourceEntries = [];
      for (let i = 0; i < 7; i++) {
        const targetDate = shiftDateDays(scheduleDate, i);
        const sourceDate = shiftDateDays(targetDate, -7);
        const matched = schedules.find(
          (s) => s.advisorId === scheduleAdvisorId && s.date === sourceDate
        );
        if (matched && Array.isArray(matched.slots) && matched.slots.length > 0) {
          sourceEntries.push({ targetDate, sourceDate, slots: [...matched.slots].sort() });
        }
      }
      if (sourceEntries.length === 0) {
        showToast('上週（7 天）查無任何排班紀錄可複製。', 'warning');
        return;
      }
      const ok = await confirmDialog(
        `確定要將「${advisorName}」上週的 ${sourceEntries.length} 天班表，一鍵複製到 ${scheduleDate} 起的未來 7 天嗎？\n(目標週內沒有上週班表的日子不會更動；已有排班的日子將以新時段覆蓋)`
      );
      if (!ok) return;

      setIsSavingSchedule(true);
      try {
        const batch = writeBatch(db);
        const nowIso = new Date().toISOString();
        sourceEntries.forEach(({ targetDate, slots }) => {
          batch.set(doc(db, 'schedules', `${scheduleAdvisorId}_${targetDate}`), {
            advisorId: scheduleAdvisorId,
            date: targetDate,
            slots,
            updatedAt: nowIso
          });
        });
        await batch.commit();
        const mainDay = sourceEntries.find((e) => e.targetDate === scheduleDate);
        if (mainDay) setSelectedSlots(mainDay.slots);
        showToast(`✅ 已成功複製上週 ${sourceEntries.length} 天班表！`, 'success');
      } catch (err) {
        showToast('複製班表失敗：' + err.message, 'error');
      } finally {
        setIsSavingSchedule(false);
      }
    };

    const handleDeleteFullDay = async (schedId, sDate) => {
      if (await confirmDialog(`確定要刪除 ${sDate} 的所有排班嗎？\n(若有客人已預約該日，客人的預約紀錄仍會保留)`)) {
        try {
          await deleteDoc(doc(db, 'schedules', schedId));
          if (sDate === scheduleDate) setSelectedSlots([]);
        } catch (err) {
          showToast('刪除失敗：' + err.message);
        }
      }
    };

    const handleToggleAdvisor = async (advisorId) => {
      if (!isBossOrAdmin) return showToast('權限不足：只有管理員能夠更改顧問前台顯示狀態！');
      const newActiveIds = activeAdvisors.includes(advisorId)
        ? activeAdvisors.filter((id) => id !== advisorId)
        : [...activeAdvisors, advisorId];
      setActiveAdvisors(newActiveIds);
      try {
        await setDoc(doc(db, 'settings', 'teamConfig'), { activeIds: newActiveIds }, { merge: true });
      } catch {
        showToast('狀態更新失敗，請檢查網路連線。');
      }
    };

    // AI handlers
    const handleAIGetRecommendation = async () => {
      if (!aiInput.trim()) return;
      setLoadingAi(true);
      const prompt = `客人描述身體狀況：「${aiInput}」。請從以下 Smart Recovery 的服務中，推薦一個最適合的項目，並給予一句溫暖簡短的建議原因。服務選項：${SERVICE_TYPES.join('、')}。回應格式：【推薦項目】：(填入服務名稱)\n【建議原因】：(填入簡短原因)`;
      try {
        const res = await callGeminiAPI(prompt);
        setAiRec(res.trim());
      } catch {
        setAiRec('抱歉，目前 AI 顧問有點忙碌，請稍後再試。');
      } finally {
        setLoadingAi(false);
      }
    };

    const applyAiService = () => {
      const matchedService = SERVICE_TYPES.find((s) => aiRec && aiRec.includes(s));
      if (matchedService) {
        setFormData((prev) => ({ ...prev, serviceType: matchedService }));
        showToast(`✅ 已為您自動套用服務：${matchedService}`);
      } else {
        showToast('請手動在下方表單選擇對應的服務喔！');
      }
    };

    const generatePostSessionAdvice = async (apptId, customerName, service, note) => {
      setAdviceMap((prev) => ({ ...prev, [apptId]: '✨ 正在為客人量身打造課後保養建議...' }));
      const prompt = `您是專業運動恢復顧問。您剛為客人「${customerName}」完成了「${service}」服務。客人備註：「${note || '無'}」。請生成一段溫暖的 LINE 課後關心訊息。包含：1.溫馨問候 2.針對服務的3個居家伸展建議(條列式) 3.結語。`;
      try {
        const advice = await callGeminiAPI(prompt);
        setAdviceMap((prev) => ({ ...prev, [apptId]: advice }));
      } catch (e) {
        setAdviceMap((prev) => ({ ...prev, [apptId]: `❌ 產生失敗：${e.message}` }));
      }
    };

    const copyAdvice = async (apptId) => {
      const text = adviceMap[apptId];
      if (!text) return;
      const ok = await copyToClipboard(text);
      if (ok) showToast('✅ 已複製！可直接貼上至 LINE 傳給客人');
    };

  return { handleMoveAdvisorOrder, handleAddAdvisor, handleDeleteAdvisor, handleToggleAdminVisibility, handleSectionSelect, toggleAdminSlot, toggleExtraDate, handleBatchAddRange, handleSaveSchedule, handleCopyLastWeekSingleDay, handleCopyLastWeekFullWeek, handleDeleteFullDay, handleToggleAdvisor, handleAIGetRecommendation, applyAiService, generatePostSessionAdvice, copyAdvice };
}
