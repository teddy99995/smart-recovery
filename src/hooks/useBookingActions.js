import { showToast, confirmDialog } from '../utils/uiFeedback';
import { collection, addDoc, deleteDoc, doc, setDoc, query, getDocs, getDoc, where } from 'firebase/firestore';
import { db } from '../config/firebase';
import {
  normalizeContact,
  canonicalContactId,
  isMobilePhone,
  isLandlinePhone,
  isMemberCodeId,
  formatTimeSlots,
  getLocalDateStr,
  sortTimeSlots
} from '../utils/shared';
import {
  BOOKING_PLANS,
  addDaysToDateStr,
  areSlotsContiguous,
  buildIntakeUrl,
  formatBookingTimeRange,
  getAppointmentDurationMinutes,
  getRequiredSlotsForBooking
} from '../utils/bookingSlots';
import { sendWebhook } from '../utils/webhook';
import { isTestClientPhone, isTestClientRecord } from '../utils/testClients';

/**
 * useBookingActions — App.jsx 拆出的操作邏輯（純事件處理器，無 React state）。
 * 所有 state 與 setter 由 App 透過 ctx 傳入，行為與拆分前完全相同。
 */
export function useBookingActions(ctx) {
  const {
    activeAdvisors,
    calTargetAdvisor,
    clientSearchPhone,
    editFormData,
    editingAppt,
    formData,
    getAdvisorCalendarId,
    isRebooking,
    isSavingEditAppt,
    isSubmitting,
    memoByNormPhone,
    memoInput,
    rebookCustomer,
    rebookFormData,
    rememberDevice,
    schedules,
    setClientAppts,
    setClientSearchPhone,
    setClientVerifyName,
    setConflictError,
    setEditFormData,
    setEditingAppt,
    setFormData,
    setHasSavedDeviceInfo,
    setHasSearched,
    setIsRebooking,
    setIsSavingEditAppt,
    setIsSearchingAppt,
    setIsSubmitting,
    setMemoInput,
    setRebookCustomer,
    setRebookFormData,
    setRebookSuccessInfo,
    setShowHistoryModal,
    setShowRebookModal,
    setStatusInput,
    setSuccessData,
    showHistoryModal,
    statusInput,
    studioConfig,
    teamMembers,
  } = ctx;

    const handleEmptySlotClick = (dateStr, timeSlot) => {
      setRebookSuccessInfo?.(null);
      setRebookCustomer({
        name: '現場客',
        phone: '',
        noPhone: false,
        guardianName: '',
        guardianPhone: '',
        birthday: ''
      });
      let targetAdv = calTargetAdvisor;
      if (targetAdv === 'all') {
        targetAdv =
          teamMembers.filter((m) => m.role !== 'staff' && activeAdvisors.includes(m.id))[0]?.id ||
          '';
      }
      setRebookFormData({
        date: dateStr,
        timeSlots: timeSlot ? [timeSlot] : [],
        service: BOOKING_PLANS.RETURN_30.serviceType,
        consultant: targetAdv || '',
        planKey: BOOKING_PLANS.RETURN_30.key,
        isFirstTime: 'no',
        durationMinutes: 30,
        needs: ''
      });
      setShowRebookModal(true);
    };

    const handleOpenNewBooking = () => {
      setRebookSuccessInfo?.(null);
      setRebookCustomer({
        name: '',
        phone: '',
        noPhone: false,
        guardianName: '',
        guardianPhone: '',
        birthday: ''
      });
      const defaultAdv =
        teamMembers.find((m) => m.role !== 'staff' && activeAdvisors.includes(m.id))?.id ||
        teamMembers.find((m) => m.role !== 'staff')?.id ||
        '';
      setRebookFormData({
        date: getLocalDateStr(),
        timeSlots: [],
        service: BOOKING_PLANS.FIRST_40.serviceType,
        consultant: defaultAdv,
        planKey: BOOKING_PLANS.FIRST_40.key,
        isFirstTime: 'yes',
        durationMinutes: 40,
        needs: ''
      });
      setShowRebookModal(true);
    };

    const handleOpenRebookModal = (order) => {
      setRebookSuccessInfo?.(null);
      const orderPhone = canonicalContactId(order.phone || '');
      setRebookCustomer({
        name: order.name,
        phone: orderPhone || order.phone || '',
        noPhone: Boolean(order.noPhone || isMemberCodeId(orderPhone)),
        guardianName: order.guardianName || '',
        guardianPhone: order.guardianPhone || '',
        birthday: order.birthday || ''
      });
      const prevDur = getAppointmentDurationMinutes(order);
      const plan =
        prevDur === 30
          ? BOOKING_PLANS.RETURN_30
          : prevDur === 90
            ? BOOKING_PLANS.RETURN_90
            : BOOKING_PLANS.RETURN_60;
      setRebookFormData({
        date: '',
        timeSlots: [],
        service: plan.serviceType,
        consultant: order.advisorId || '',
        planKey: plan.key,
        isFirstTime: 'no',
        durationMinutes: plan.durationMinutes,
        needs: ''
      });
      setShowRebookModal(true);
    };

    const handleSubmitRebook = async () => {
      if (isRebooking) return;
      const cleanRebookName = (rebookCustomer.name || '').trim();
      const chosenSlots = sortTimeSlots(rebookFormData.timeSlots);
      if (!cleanRebookName || !rebookFormData.date || chosenSlots.length === 0 || !rebookFormData.service || !rebookFormData.consultant) {
        showToast('請填寫完整客人姓名、預約資料並至少選擇一個時段！');
        return;
      }

      setIsRebooking(true);
      const cleanRebookPhone = canonicalContactId(rebookCustomer.phone);
      const isNoPhoneClient = Boolean(rebookCustomer.noPhone || isMemberCodeId(cleanRebookPhone));
      const contactType = isMobilePhone(cleanRebookPhone)
        ? 'mobile'
        : isLandlinePhone(cleanRebookPhone)
          ? 'landline'
          : isMemberCodeId(cleanRebookPhone)
            ? 'member_code'
            : 'other';
      const cleanGuardianName = (rebookCustomer.guardianName || '').trim();
      const cleanGuardianPhone = canonicalContactId(rebookCustomer.guardianPhone || '');
      const cleanBirthday = (rebookCustomer.birthday || '').trim();
      const finalAdvisorName = teamMembers.find((m) => m.id === rebookFormData.consultant)?.name || '未指定';
      const isFirstTime = rebookFormData.isFirstTime === 'yes' ? 'yes' : 'no';
      const customerTypeStr = isFirstTime === 'yes' ? '首次評估' : '舊客保養';
      const resolvedDuration =
        Number(rebookFormData.durationMinutes) ||
        (isFirstTime === 'yes' ? 40 : chosenSlots.length * 30);
      const customNeeds = (rebookFormData.needs || '').trim();
      const finalNeeds =
        customNeeds || (isFirstTime === 'yes' ? '內部代約首次來店' : '現場預約下次');

      try {
        const isRebookTest = isTestClientPhone(cleanRebookPhone);
        // Server-side double-booking check
        const q = query(
          collection(db, 'appointments'),
          where('advisorId', '==', rebookFormData.consultant),
          where('date', '==', rebookFormData.date)
        );
        const snap = await getDocs(q);
        const serverBooked = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          if (!isRebookTest && isTestClientRecord({ id: docSnap.id, ...d })) return;
          if (d.status !== '已取消') {
            serverBooked.push(...(d.timeSlots || []));
          }
        });

        if (chosenSlots.some((slot) => serverBooked.includes(slot))) {
          showToast('⚠️ 所選時段已被預約，請重新選擇其他時段！');
          setRebookFormData((prev) => ({ ...prev, timeSlots: [] }));
          return;
        }

        const contiguous = areSlotsContiguous(chosenSlots);
        const exactDisplayTime = contiguous
          ? formatBookingTimeRange(chosenSlots, resolvedDuration)
          : formatTimeSlots(chosenSlots);
        const gasTime = exactDisplayTime;
        const intakeUrl =
          isFirstTime === 'yes'
            ? buildIntakeUrl({ name: cleanRebookName, phone: cleanRebookPhone, needs: customNeeds })
            : '';

        const rebookDocRef = await addDoc(collection(db, 'appointments'), {
          name: cleanRebookName,
          phone: cleanRebookPhone,
          contactType,
          noPhone: isNoPhoneClient,
          ...(cleanGuardianName ? { guardianName: cleanGuardianName } : {}),
          ...(cleanGuardianPhone ? { guardianPhone: cleanGuardianPhone } : {}),
          ...(cleanBirthday ? { birthday: cleanBirthday } : {}),
          isFirstTime,
          durationMinutes: resolvedDuration,
          advisorId: rebookFormData.consultant,
          advisorName: finalAdvisorName,
          customerType: customerTypeStr,
          isNewClient: isFirstTime === 'yes',
          serviceType: rebookFormData.service,
          date: rebookFormData.date,
          timeSlots: chosenSlots,
          exactDisplayTime,
          gasTime,
          needs: finalNeeds,
          status: 'confirmed',
          createdAt: new Date().toISOString(),
          ...(isRebookTest ? { isTestClient: true } : {})
        });

        // 長輩無手機會員號／市話或有家屬聯絡／生日資訊時，自動同步建立／更新客檔（絕不覆寫套票餘額）
        if (
          cleanRebookPhone &&
          (isNoPhoneClient ||
            contactType === 'member_code' ||
            contactType === 'landline' ||
            cleanGuardianName ||
            cleanGuardianPhone ||
            cleanBirthday)
        ) {
          const customerPatch = {
            name: cleanRebookName,
            phone: cleanRebookPhone,
            contactType,
            noPhone: isNoPhoneClient,
            ...(cleanGuardianName ? { guardianName: cleanGuardianName } : {}),
            ...(cleanGuardianPhone ? { guardianPhone: cleanGuardianPhone } : {}),
            ...(cleanBirthday ? { birthday: cleanBirthday } : {}),
            primaryAdvisorId: rebookFormData.consultant,
            primaryAdvisorName: finalAdvisorName,
            updatedAt: new Date().toISOString(),
            ...(isRebookTest ? { isTestClient: true } : {})
          };
          await setDoc(doc(db, 'customers', cleanRebookPhone), customerPatch, { merge: true });
        }

        if (!isRebookTest) {
          sendWebhook({
            action: 'new',
            appointmentId: rebookDocRef.id,
            advisorId: rebookFormData.consultant,
            advisorName: finalAdvisorName,
            calendarId: getAdvisorCalendarId(rebookFormData.consultant),
            name: cleanRebookName,
            date: rebookFormData.date,
            time: gasTime,
            service: `[${customerTypeStr}] ${rebookFormData.service} (指定：${finalAdvisorName})`,
            phone: cleanRebookPhone || rebookCustomer.phone,
            needs: customNeeds || (isFirstTime === 'yes' ? '內部代約首次來店' : '現場直接預約下次'),
            ...(intakeUrl ? { intakeUrl } : {})
          });
        }

        if (setRebookSuccessInfo) {
          setRebookSuccessInfo({
            id: rebookDocRef.id,
            name: cleanRebookName,
            phone: cleanRebookPhone || rebookCustomer.phone,
            date: rebookFormData.date,
            exactDisplayTime,
            durationMinutes: resolvedDuration,
            advisorName: finalAdvisorName,
            service: rebookFormData.service,
            isFirstTime,
            isNewClient: isFirstTime === 'yes',
            intakeUrl,
            needs: customNeeds
          });
          showToast('✅ 代客預約成功！可一鍵複製 LINE 確認訊息傳給客戶。', 'success');
        } else {
          showToast('✅ 現場預約大成功！資料已同步至戰情室與 LINE。');
          setShowRebookModal(false);
        }
      } catch (error) {
        showToast('預約失敗，請稍後再試：' + error.message);
      } finally {
        setIsRebooking(false);
      }
    };

    // History & Memo modal
    const handleOpenHistoryModal = (phone) => {
      const norm = normalizeContact(phone);
      const targetKey = norm || phone;
      const memoData = memoByNormPhone[norm] || {};
      setMemoInput(memoData.text || '');
      setStatusInput(memoData.status || 'active');
      setShowHistoryModal(targetKey);
    };

    const handleSaveMemo = async () => {
      if (!showHistoryModal) return;
      const norm = normalizeContact(showHistoryModal) || showHistoryModal;
      const targetDocId = memoByNormPhone[norm]?._docId || norm;
      try {
        await setDoc(
          doc(db, 'customerMemos', targetDocId),
          {
            text: memoInput,
            status: statusInput
          },
          { merge: true }
        );
        if (targetDocId !== norm) {
          await setDoc(
            doc(db, 'customerMemos', norm),
            {
              text: memoInput,
              status: statusInput
            },
            { merge: true }
          );
        }
        showToast('✅ 客戶備忘錄與調理階段已成功儲存！ 下次預約時將會跳出提醒。');
      } catch (e) {
        showToast('儲存失敗：' + e.message);
      }
    };

    const handleRemoveBlacklist = async (phone, currentMemo) => {
      if (await confirmDialog(`確定要將 ${phone} 移出黑名單嗎？\n(移除後他們即可正常預約)`)) {
        const newMemo = currentMemo.replace(/【黑名單】/g, '').trim();
        try {
          await setDoc(doc(db, 'customerMemos', phone), { text: newMemo }, { merge: true });
          showToast('✅ 已成功解除黑名單狀態！');
        } catch (e) {
          showToast('解除失敗：' + e.message);
        }
      }
    };

    // Public Booking Submit (with direct Firestore blacklist check + 'any' advisor auto-assignment)
    const handleSubmit = async (e) => {
      e.preventDefault();
      if (isSubmitting) return;

      if (
        !formData.name ||
        !formData.phone ||
        formData.timeSlots.length === 0 ||
        !formData.serviceType ||
        !formData.advisorId ||
        !formData.isFirstTime ||
        !formData.date
      ) {
        setConflictError('請完整填寫所有必填欄位，並選擇至少一個時段');
        return;
      }

      const maxPublicDays = Math.max(
        7,
        Math.min(365, Math.round(Number(studioConfig?.publicBookingMaxDays) || 30))
      );
      const maxPublicDateStr = addDaysToDateStr(getLocalDateStr(), maxPublicDays);
      if (maxPublicDateStr && formData.date > maxPublicDateStr) {
        setConflictError(
          `目前線上開放未來 ${maxPublicDays} 天內（至 ${maxPublicDateStr}）預約，更遠期需求歡迎透過官方 LINE 聯繫專人安排！`
        );
        return;
      }

      const cleanPhone = normalizeContact(formData.phone);
      const phoneRegex = /^09\d{8}$/;
      const lineIdRegex = /^[a-zA-Z0-9.\-_]{4,20}$/;
      if (!phoneRegex.test(cleanPhone) && !lineIdRegex.test(cleanPhone)) {
        setConflictError('⚠️ 聯絡資訊格式錯誤：請輸入 10 碼台灣手機號碼 (09開頭) 或有效的 LINE ID！');
        return;
      }

      const sortedSlots = sortTimeSlots(formData.timeSlots);
      const requiredSlots = getRequiredSlotsForBooking(
        formData.isFirstTime,
        formData.durationMinutes
      );
      if (sortedSlots.length < requiredSlots) {
        const dur = Number(formData.durationMinutes);
        setConflictError(
          dur >= 70
            ? `此方案共 ${dur} 分鐘（含加時 30 分鐘），請選擇 3 個連續時段！`
            : formData.isFirstTime === 'yes'
              ? '首次來店包含評估＋調理（40 分鐘），請選擇 2 個連續時段！'
              : '60 分鐘調理請選擇 2 個連續時段！'
        );
        return;
      }
      if (requiredSlots >= 2) {
        let isContinuous = true;
        for (let i = 0; i < sortedSlots.length - 1; i++) {
          if (sortedSlots[i].split('-')[1] !== sortedSlots[i + 1].split('-')[0]) {
            isContinuous = false;
            break;
          }
        }
        if (!isContinuous) {
          setConflictError('⚠️ 所選時段必須是「連續不斷開」的喔！請重新點選相連的時段。');
          return;
        }
      }

      setIsSubmitting(true);
      setConflictError('');

      try {
        // 1. Direct Firestore blacklist check (works even when logged out)
        let clientMemoText = memoByNormPhone[cleanPhone]?.text || '';
        if (!clientMemoText) {
          const memoSnap = await getDoc(doc(db, 'customerMemos', cleanPhone));
          if (memoSnap.exists()) {
            clientMemoText = memoSnap.data()?.text || '';
          } else if (formData.phone.trim() !== cleanPhone) {
            const rawSnap = await getDoc(doc(db, 'customerMemos', formData.phone.trim()));
            if (rawSnap.exists()) clientMemoText = rawSnap.data()?.text || '';
          }
        }
        if (clientMemoText.includes('【黑名單】')) {
          setConflictError('系統目前無法受理您的線上預約，請透過官方 LINE 聯繫專人為您服務。');
          setIsSubmitting(false);
          return;
        }

        // 2. Resolve advisor & server-side conflict verification
        let finalAdvisorId = formData.advisorId;
        let finalAdvisorName = '顧問團隊';
        let wasAutoAssigned = false;

        const isSubmitTest = isTestClientPhone(cleanPhone);

        if (formData.advisorId === 'any') {
          // Fetch all appointments for that date to check real availability across active advisors
          const dateQuery = query(collection(db, 'appointments'), where('date', '==', formData.date));
          const dateSnap = await getDocs(dateQuery);
          const bookedByAdvisor = {};
          dateSnap.forEach((docSnap) => {
            const d = docSnap.data();
            if (!isSubmitTest && isTestClientRecord({ id: docSnap.id, ...d })) return;
            if (d.status !== '已取消' && d.advisorId) {
              if (!bookedByAdvisor[d.advisorId]) bookedByAdvisor[d.advisorId] = new Set();
              (d.timeSlots || []).forEach((s) => bookedByAdvisor[d.advisorId].add(s));
            }
          });

          let assignedAdvisorId = null;
          const validActiveIds = activeAdvisors.filter((advId) =>
            teamMembers.some((t) => t.id === advId)
          );
          for (const advId of validActiveIds) {
            const sched = schedules.find((s) => s.advisorId === advId && s.date === formData.date);
            if (!sched?.slots) continue;
            const hasAllScheduled = sortedSlots.every((slot) => sched.slots.includes(slot));
            if (!hasAllScheduled) continue;
            const bookedSet = bookedByAdvisor[advId] || new Set();
            const hasConflict = sortedSlots.some((slot) => bookedSet.has(slot));
            if (!hasConflict) {
              assignedAdvisorId = advId;
              break;
            }
          }

          if (!assignedAdvisorId) {
            setConflictError('⚠️ 所選時段目前沒有單一顧問同時有空檔（可能剛被預約），請重新選擇時段或指定顧問！');
            setFormData((prev) => ({ ...prev, timeSlots: [] }));
            setIsSubmitting(false);
            return;
          }

          finalAdvisorId = assignedAdvisorId;
          const advisorObj = teamMembers.find((t) => t.id === assignedAdvisorId);
          finalAdvisorName = advisorObj ? advisorObj.name : assignedAdvisorId;
          wasAutoAssigned = true;
        } else {
          const advisorObj = teamMembers.find((t) => t.id === formData.advisorId);
          finalAdvisorName = advisorObj ? advisorObj.name : '顧問團隊';

          const q = query(
            collection(db, 'appointments'),
            where('advisorId', '==', finalAdvisorId),
            where('date', '==', formData.date)
          );
          const querySnapshot = await getDocs(q);
          const serverAppointments = [];
          querySnapshot.forEach((docSnap) => {
            const data = docSnap.data();
            if (!isSubmitTest && isTestClientRecord({ id: docSnap.id, ...data })) return;
            if (data.status !== '已取消') {
              serverAppointments.push(...(data.timeSlots || []));
            }
          });

          const isDoubleBooked = sortedSlots.some((slot) => serverAppointments.includes(slot));
          if (isDoubleBooked) {
            setConflictError('⚠️ 哎呀！這個時段剛剛被別人預約走了，請重新選擇其他時段！');
            setFormData((prev) => ({ ...prev, timeSlots: [] }));
            setIsSubmitting(false);
            return;
          }
        }

        // 3. Save appointment
        const customerTypeStr = formData.isFirstTime === 'yes' ? '首次評估' : '舊客保養';
        const resolvedDuration =
          Number(formData.durationMinutes) ||
          (formData.isFirstTime === 'yes' ? 40 : sortedSlots.length * 30);
        const exactDisplayTime = formatBookingTimeRange(sortedSlots, resolvedDuration);
        const gasTime = exactDisplayTime;
        const isFirstTimeBooking = formData.isFirstTime === 'yes' || customerTypeStr === '首次評估';
        const intakeUrl = isFirstTimeBooking
          ? buildIntakeUrl({
              name: formData.name,
              phone: cleanPhone,
              bodyParts: formData.bodyParts,
              painLevel: formData.painLevel,
              needs: formData.needs
            })
          : '';

        const apptDocRef = await addDoc(collection(db, 'appointments'), {
          ...formData,
          phone: cleanPhone,
          durationMinutes: resolvedDuration,
          advisorId: finalAdvisorId,
          advisorName: finalAdvisorName,
          wasAutoAssigned,
          customerType: customerTypeStr,
          timeSlots: sortedSlots,
          exactDisplayTime,
          gasTime,
          status: 'confirmed',
          createdAt: new Date().toISOString(),
          ...(isSubmitTest ? { isTestClient: true } : {})
        });

        const webhookNeeds =
          [
            formData.painLevel ? `緊繃度 ${formData.painLevel}/10` : '',
            Array.isArray(formData.bodyParts) && formData.bodyParts.length > 0
              ? `部位：${formData.bodyParts.join('、')}`
              : '',
            (formData.needs || '').trim()
          ]
            .filter(Boolean)
            .join('｜') || '無';

        if (!isSubmitTest) {
          sendWebhook({
            action: 'new',
            appointmentId: apptDocRef.id,
            advisorId: finalAdvisorId,
            advisorName: finalAdvisorName,
            calendarId: getAdvisorCalendarId(finalAdvisorId),
            name: formData.name,
            date: formData.date,
            time: gasTime,
            service: `[${customerTypeStr}] ${formData.serviceType} (${wasAutoAssigned ? '系統指派' : '指定'}：${finalAdvisorName})`,
            phone: cleanPhone || '未提供',
            needs: webhookNeeds,
            ...(intakeUrl ? { intakeUrl } : {})
          });
        }

        try {
          if (rememberDevice !== false) {
            localStorage.setItem('smartRecoveryCustomer', JSON.stringify({ name: formData.name, phone: cleanPhone }));
            setHasSavedDeviceInfo?.(true);
          } else {
            localStorage.removeItem('smartRecoveryCustomer');
            setHasSavedDeviceInfo?.(false);
          }
        } catch {
          // ignore
        }

        setSuccessData({
          name: formData.name,
          phone: cleanPhone,
          isFirstTime: formData.isFirstTime,
          customerType: customerTypeStr,
          date: formData.date,
          time: exactDisplayTime,
          service: formData.serviceType,
          advisor: finalAdvisorName,
          wasAutoAssigned,
          bodyParts: formData.bodyParts,
          painLevel: formData.painLevel,
          needs: formData.needs,
          intakeUrl
        });
        setFormData((prev) => ({
          ...prev,
          advisorId: '',
          isFirstTime: '',
          durationMinutes: 0,
          date: '',
          timeSlots: [],
          serviceType: '',
          needs: '',
          bodyParts: [],
          painLevel: 5
        }));
      } catch (error) {
        console.error('預約送出失敗：', error);
        setConflictError('系統連線錯誤，請稍後再試。');
      } finally {
        setIsSubmitting(false);
      }
    };

    // Public Appointment Search (queries Firestore directly so it works even when logged out)
    const handleSearchAppt = async (e) => {
      e.preventDefault();
      const rawInput = clientSearchPhone.trim();
      const normPhone = canonicalContactId(rawInput);
      if (!normPhone) return;

      if (isTestClientPhone(normPhone) && !studioConfig?.enableTestClients) {
        setClientAppts([]);
        setHasSearched(true);
        return;
      }

      setIsSearchingAppt(true);
      try {
        const resultsMap = new Map();
        const q1 = query(collection(db, 'appointments'), where('phone', '==', normPhone));
        const snap1 = await getDocs(q1);
        snap1.forEach((docSnap) => {
          const d = docSnap.data();
          resultsMap.set(docSnap.id, {
            id: docSnap.id,
            ...d,
            timeSlots: d.timeSlots || (d.timeSlot ? [d.timeSlot] : [])
          });
        });

        if (rawInput !== normPhone) {
          const q2 = query(collection(db, 'appointments'), where('phone', '==', rawInput));
          const snap2 = await getDocs(q2);
          snap2.forEach((docSnap) => {
            const d = docSnap.data();
            resultsMap.set(docSnap.id, {
              id: docSnap.id,
              ...d,
              timeSlots: d.timeSlots || (d.timeSlot ? [d.timeSlot] : [])
            });
          });
        }

        const found = Array.from(resultsMap.values()).sort(
          (a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime()
        );
        setClientAppts(found);
        setHasSearched(true);
      } catch (err) {
        console.error('查詢預約失敗：', err);
        showToast('查詢失敗，請稍後再試。');
      } finally {
        setIsSearchingAppt(false);
      }
    };

    const handleInputChange = (e) => {
      const { name, value } = e.target;
      setFormData((prev) => {
        const newData = { ...prev, [name]: value };
        if (name === 'date' || name === 'isFirstTime') {
          newData.timeSlots = [];
          newData.advisorId = '';
        } else if (name === 'advisorId') {
          newData.timeSlots = [];
        }
        return newData;
      });
      setConflictError('');
      setSuccessData(null);
    };

    const toggleBodyPart = (part) =>
      setFormData((prev) => ({
        ...prev,
        bodyParts: prev.bodyParts.includes(part)
          ? prev.bodyParts.filter((p) => p !== part)
          : [...prev.bodyParts, part]
      }));

    const handleDelete = async (appt) => {
      if (!appt?.id) return;
      const confirmMsg =
        appt.status === '已取消'
          ? `⚠️ 確定要徹底刪除 ${appt.name} 的這筆廢單嗎？(刪除後無法恢復)`
          : `確定要永久刪除 ${appt.name} (${appt.date} ${appt.exactDisplayTime || ''}) 的預約嗎？`;
      if (await confirmDialog(confirmMsg)) {
        try {
          await deleteDoc(doc(db, 'appointments', appt.id));
          if (!isTestClientRecord(appt)) {
            sendWebhook({
              action: 'delete',
              appointmentId: appt.id,
              advisorId: appt.advisorId || '',
              advisorName: appt.advisorName || '',
              calendarId: getAdvisorCalendarId(appt.advisorId),
              name: appt.name,
              date: appt.date,
              time: appt.gasTime || appt.exactDisplayTime || ''
            });
          }
        } catch (error) {
          showToast('刪除失敗：' + error.message);
        }
      }
    };

    // Edit Appointment (reschedule)
    const handleOpenEditModal = (appt) => {
      setEditingAppt(appt);
      setEditFormData({
        date: appt.date,
        timeSlots: appt.timeSlots || [],
        advisorId: appt.advisorId
      });
    };

    const handleToggleEditSlot = (slot) => {
      setEditFormData((prev) => ({
        ...prev,
        timeSlots: prev.timeSlots.includes(slot)
          ? prev.timeSlots.filter((s) => s !== slot)
          : [...prev.timeSlots, slot]
      }));
    };

    const handleSaveEditAppt = async () => {
      if (isSavingEditAppt || !editingAppt?.id) return;
      if (!editFormData.date || !editFormData.advisorId) {
        return showToast('請先選擇新日期與負責顧問！');
      }
      if (editFormData.timeSlots.length === 0) return showToast('請至少選擇一個時段！');

      const sortedSlots = sortTimeSlots(editFormData.timeSlots);
      const origDur = getAppointmentDurationMinutes(editingAppt);
      const isFirst =
        editingAppt.isFirstTime === 'yes' || editingAppt.customerType === '首次評估';
      const expectedSlots = getRequiredSlotsForBooking(isFirst ? 'yes' : 'no', origDur);
      const nextDuration =
        sortedSlots.length === expectedSlots
          ? origDur
          : isFirst && sortedSlots.length === 2
            ? 40
            : isFirst && sortedSlots.length === 3
              ? 70
              : sortedSlots.length * 30;
      const contiguous = areSlotsContiguous(sortedSlots);
      const exactDisplayTime = contiguous
        ? formatBookingTimeRange(sortedSlots, nextDuration)
        : formatTimeSlots(sortedSlots);
      const gasTime = contiguous
        ? exactDisplayTime
        : `${sortedSlots[0].split('-')[0]}-${sortedSlots[sortedSlots.length - 1].split('-')[1]}`;
      const finalAdvisorName = teamMembers.find((m) => m.id === editFormData.advisorId)?.name || '未知';
      const oldDateStr = `${editingAppt.date} ${editingAppt.exactDisplayTime}`;
      const newDateStr = `${editFormData.date} ${exactDisplayTime}`;

      let updatedNeeds = editingAppt.needs || '';
      if (oldDateStr !== newDateStr || editingAppt.advisorId !== editFormData.advisorId) {
        updatedNeeds += `\n⚠️ [系統紀錄: 由 ${oldDateStr} 改期至 ${newDateStr}]`;
      }

      setIsSavingEditAppt(true);
      try {
        const isEditingTest = isTestClientRecord(editingAppt);
        // Server-side double-booking verification (excluding the appointment being edited)
        const conflictQuery = query(
          collection(db, 'appointments'),
          where('advisorId', '==', editFormData.advisorId),
          where('date', '==', editFormData.date)
        );
        const conflictSnap = await getDocs(conflictQuery);
        const serverBooked = [];
        conflictSnap.forEach((docSnap) => {
          if (docSnap.id === editingAppt.id) return;
          const d = docSnap.data();
          if (!isEditingTest && isTestClientRecord({ id: docSnap.id, ...d })) return;
          if (d.status !== '已取消') {
            serverBooked.push(...(d.timeSlots || []));
          }
        });
        if (sortedSlots.some((slot) => serverBooked.includes(slot))) {
          showToast('⚠️ 所選新時段剛剛已被其他預約佔用，請重新選擇時段！');
          setEditFormData((prev) => ({ ...prev, timeSlots: [] }));
          return;
        }

        await setDoc(
          doc(db, 'appointments', editingAppt.id),
          {
            date: editFormData.date,
            timeSlots: sortedSlots,
            durationMinutes: nextDuration,
            exactDisplayTime,
            gasTime,
            advisorId: editFormData.advisorId,
            advisorName: finalAdvisorName,
            needs: updatedNeeds.trim()
          },
          { merge: true }
        );
        if (!isEditingTest) {
          sendWebhook({
            action: 'reschedule',
            appointmentId: editingAppt.id,
            name: editingAppt.name,
            phone: editingAppt.phone || '',
            oldDate: editingAppt.date,
            oldTime: editingAppt.gasTime || editingAppt.exactDisplayTime || '',
            oldAdvisorId: editingAppt.advisorId || '',
            oldCalendarId: getAdvisorCalendarId(editingAppt.advisorId),
            date: editFormData.date,
            time: gasTime,
            advisorId: editFormData.advisorId,
            advisorName: finalAdvisorName,
            calendarId: getAdvisorCalendarId(editFormData.advisorId),
            service: `[${editingAppt.customerType || '預約'}] ${editingAppt.serviceType || '一般服務'} (指定：${finalAdvisorName})`,
            needs: updatedNeeds.trim()
          });
        }
        showToast(`✅ 改期成功！\n已更新為：${newDateStr}`);
        setEditingAppt(null);
      } catch (error) {
        showToast('改期失敗：' + error.message);
      } finally {
        setIsSavingEditAppt(false);
      }
    };


    const handleClearDeviceMemory = () => {
      try {
        localStorage.removeItem('smartRecoveryCustomer');
      } catch {
        // ignore storage errors
      }
      setFormData((prev) => ({ ...prev, name: '', phone: '' }));
      setClientSearchPhone?.('');
      setClientVerifyName?.('');
      setClientAppts?.([]);
      setHasSearched?.(false);
      setHasSavedDeviceInfo?.(false);
      showToast('✅ 已清除此裝置記住的姓名與電話！', 'success');
    };

  return { handleEmptySlotClick, handleOpenNewBooking, handleOpenRebookModal, handleSubmitRebook, handleOpenHistoryModal, handleSaveMemo, handleRemoveBlacklist, handleSubmit, handleSearchAppt, handleInputChange, toggleBodyPart, handleDelete, handleOpenEditModal, handleToggleEditSlot, handleSaveEditAppt, handleClearDeviceMemory };
}
