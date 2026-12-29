import { syncPublicTeamDoc } from '../utils/sso';
import { showToast, confirmDialog } from '../utils/uiFeedback';
import { deleteDoc, doc, setDoc, writeBatch } from 'firebase/firestore';
import { db } from '../config/firebase';
import { ALL_TIME_SLOTS, getLocalDateStr, copyToClipboard } from '../utils/shared';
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
    setIsReorderingTeam,
    setIsSavingSchedule,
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
        const isFrontDeskStaff = newAdvisor.role === 'staff';
        const advisorData = {
          ...newAdvisor,
          commissionRate: isFrontDeskStaff ? 0 : Number(newAdvisor.commissionRate) || 50,
          calendarId: isFrontDeskStaff ? '' : (newAdvisor.calendarId || '').trim(),
          sortOrder: teamMembers.length
        };
        await setDoc(doc(db, 'users', newAdvisor.id), advisorData);
        syncPublicTeamDoc(db, [...teamMembers, advisorData]).catch(() => {});

        if (!isFrontDeskStaff) {
          const updatedActive = Array.from(new Set([...activeAdvisors, newAdvisor.id]));
          await setDoc(doc(db, 'settings', 'teamConfig'), { activeIds: updatedActive }, { merge: true });
        }
        setNewAdvisor({ id: '', name: '', pwd: '', role: 'advisor', commissionRate: 50, calendarId: '' });
        showToast(isFrontDeskStaff ? '✅ 新增櫃檯職員成功（僅後台報到／改期，不出現在公開預約顧問名單）！' : '✅ 新增團隊成員成功！');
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

    const addDaysYmd = (ymd, deltaDays) => {
      const [y, m, d] = String(ymd || '').split('-').map(Number);
      if (!y || !m || !d) return '';
      const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
      return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
    };

    const toggleExtraDate = (dateStr) => {
      if (!dateStr) return;
      setAdditionalDates((prev) =>
        prev.includes(dateStr) ? prev.filter((d) => d !== dateStr) : [...prev, dateStr].sort()
      );
    };

    const handleBatchAddRange = () => {
      if (!rangeStartDate || !rangeEndDate) return showToast('請填寫開始與結束日期！');
      if (rangeEndDate < rangeStartDate) return showToast('結束日期不能早於開始日期！');
      const todayStr = getLocalDateStr();
      const maxDateStr = addDaysYmd(todayStr, 365);
      if (rangeStartDate < todayStr || rangeEndDate > maxDateStr) {
        return showToast(`日期區間需介於今日起一年內（${todayStr} ～ ${maxDateStr}）！`, 'warning');
      }
      const addedList = [];
      let cursor = rangeStartDate;
      let guard = 0;
      while (cursor && cursor <= rangeEndDate && guard <= 370) {
        if (!additionalDates.includes(cursor)) addedList.push(cursor);
        cursor = addDaysYmd(cursor, 1);
        guard += 1;
      }
      if (addedList.length > 0) {
        setAdditionalDates((prev) => Array.from(new Set([...prev, ...addedList])).sort());
        showToast(`✅ 已成功匯入 ${addedList.length} 天！`);
        setRangeStartDate('');
        setRangeEndDate('');
      } else {
        showToast('此區間內的日期都已在選取清單中。', 'warning');
      }
    };

    const handleSaveSchedule = async (overrideDates) => {
      if (!scheduleAdvisorId) return showToast('請先選擇顧問！');
      const explicitDates = Array.isArray(overrideDates) ? overrideDates : null;
      const targetDates = explicitDates !== null
        ? Array.from(new Set(explicitDates.filter(Boolean))).sort()
        : Array.from(new Set([scheduleDate, ...additionalDates].filter(Boolean))).sort();

      if (targetDates.length === 0) {
        return showToast(
          explicitDates !== null ? '請先在月曆上點選要排班的日期！' : '請先選擇顧問與日期！',
          'warning'
        );
      }

      const sortedSlots = [...selectedSlots].sort();
      if (sortedSlots.length === 0) {
        const existingCount = targetDates.filter((date) =>
          schedules.some(
            (s) =>
              s.advisorId === scheduleAdvisorId &&
              s.date === date &&
              Array.isArray(s.slots) &&
              s.slots.length > 0
          )
        ).length;
        if (existingCount === 0) {
          return showToast(
            '請先點選要排的班型（如全天、早+午），或選擇已有班表的日期來設為休假！',
            'warning'
          );
        }
        const ok = await confirmDialog(
          `確定要清除所選 ${targetDates.length} 天（其中 ${existingCount} 天目前已有班表）的排班，設為休假嗎？\n（若有客人已預約，客人的預約紀錄仍會保留）`
        );
        if (!ok) return;
      }

      setIsSavingSchedule(true);
      try {
        const CHUNK_SIZE = 400;
        const nowIso = new Date().toISOString();
        for (let i = 0; i < targetDates.length; i += CHUNK_SIZE) {
          const chunk = targetDates.slice(i, i + CHUNK_SIZE);
          const batch = writeBatch(db);
          chunk.forEach((date) => {
            const docRef = doc(db, 'schedules', `${scheduleAdvisorId}_${date}`);
            if (sortedSlots.length === 0) {
              batch.delete(docRef);
            } else {
              batch.set(docRef, {
                advisorId: scheduleAdvisorId,
                date,
                slots: sortedSlots,
                updatedAt: nowIso
              });
            }
          });
          await batch.commit();
        }
        if (sortedSlots.length === 0) {
          showToast(`✅ 已將 ${targetDates.length} 天設為休假（清除班表）！`);
        } else {
          showToast(`✅ 排班設定已成功套用至 ${targetDates.length} 個日期！`);
        }
        setAdditionalDates((prev) => prev.filter((d) => !targetDates.includes(d)));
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

  return { handleMoveAdvisorOrder, handleAddAdvisor, handleDeleteAdvisor, handleToggleAdminVisibility, handleSectionSelect, toggleAdminSlot, toggleExtraDate, handleBatchAddRange, handleSaveSchedule, handleCopyLastWeekSingleDay, handleCopyLastWeekFullWeek, handleDeleteFullDay, handleToggleAdvisor, generatePostSessionAdvice, copyAdvice };
}
