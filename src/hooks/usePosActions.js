import { showToast, confirmDialog, promptDialog } from '../utils/uiFeedback';
import { collection, doc, runTransaction } from 'firebase/firestore';
import { db } from '../config/firebase';
import { normalizeContact, getLocalDateStr } from '../utils/shared';
import { resolveQuickCheckoutPrice } from '../utils/bookingSlots';
import { sendWebhook } from '../utils/webhook';
import { logAuditEvent } from '../utils/audit';
import { isTestClientPhone, isTestClientRecord } from '../utils/testClients';


const buildLineReceiptMessage = ({
  name,
  date,
  time,
  advisorName,
  service,
  paymentSummary,
  remaining
}) =>
  [
    '智理運動恢復 Smart Recovery｜服務與堂數核銷明細',
    '────────────────────',
    `貴賓姓名：${name}`,
    `服務時段：${`${date || ''} ${time || ''}`.trim()}`,
    ...(advisorName && advisorName !== '未知' ? [`負責顧問：${advisorName}`] : []),
    `服務項目：${service}`,
    `本次紀錄：${paymentSummary}`,
    `方案餘額：剩餘 ${remaining} 堂`,
    '────────────────────',
    '線上護照與明細查詢：https://smart-recovery-studio.vercel.app'
  ].join('\n');

/**
 * usePosActions — App.jsx 拆出的操作邏輯（純事件處理器，無 React state）。
 * 所有 state 與 setter 由 App 透過 ctx 傳入，行為與拆分前完全相同。
 */
export function usePosActions(ctx) {
  const {
    appointments,
    calcAdvisor,
    calcDiscount,
    calcFinalAmount,
    cart,
    cartTotal,
    currentUser,
    customItem,
    customerByNormPhone,
    customers,
    getAdvisorCalendarId,
    isDesignated,
    isProcessingPkg,
    isSubmittingPos,
    isUpdatingStatus,
    paymentMethod,
    posApptId,
    posCustomer,
    priceList,
    setCalcAdvisor,
    setCalcDiscount,
    setCart,
    setCustomItem,
    setIsDesignated,
    setIsProcessingPkg,
    setIsSubmittingPos,
    setIsUpdatingStatus,
    setPaymentMethod,
    setPosApptId,
    setPosCustomer,
    setReceiptCopied,
    setReceiptCopyBanner,
    setShowPOS,
    teamMembers,
    todayAppointments,
  } = ctx;

    const handleAddCartItem = (name, price, qty, isBase = false, commission = 0, sessions = 0) => {
      setCart((prev) => {
        let newCart = [...prev];
        if (isBase) newCart = newCart.filter((item) => !item.isBase);
        const existingIdx = newCart.findIndex(
          (item) =>
            item.name === name &&
            item.price === Number(price) &&
            (item.sessions || 0) === Number(sessions)
        );
        if (existingIdx >= 0 && !isBase) {
          newCart[existingIdx] = {
            ...newCart[existingIdx],
            qty: newCart[existingIdx].qty + Number(qty)
          };
        } else {
          newCart.push({
            id: Date.now() + Math.random(),
            name,
            price: Number(price),
            qty: Number(qty),
            isBase,
            commission: Number(commission),
            sessions: Number(sessions) || 0
          });
        }
        return newCart;
      });
    };

    const handleAddCustomItem = () => {
      if (!customItem.name || !customItem.price || customItem.qty < 1) {
        return showToast('請填寫完整的自訂商品名稱、單價與數量！');
      }
      handleAddCartItem(
        customItem.name,
        customItem.price,
        customItem.qty,
        false,
        0,
        Number(customItem.sessions) || 0
      );
      setCustomItem({ name: '', price: '', qty: 1, sessions: '' });
    };

    const handleClosePos = () => {
      setShowPOS(false);
      setPosApptId('');
      setPaymentMethod('現金');
    };

    const handleSelectTodayAppt = (apptId) => {
      setPosApptId(apptId);
      if (!apptId) return;
      const appt = todayAppointments.find((a) => a.id === apptId);
      if (!appt) return;
      setPosCustomer({
        name: appt.name || '',
        phone: normalizeContact(appt.phone || '')
      });
      if (appt.advisorId && appt.advisorId !== 'any') {
        setCalcAdvisor(appt.advisorId);
      }
      setIsDesignated(
        !appt.wasAutoAssigned &&
          appt.advisorName !== '不指定顧問' &&
          appt.advisorName !== '未指定' &&
          appt.advisorName !== '顧問團隊'
      );
      if (cart.length === 0 && !appt.packageDeducted) {
        const resolved = resolveQuickCheckoutPrice(appt, priceList);
        setCart([
          {
            id: 'base',
            name: `${resolved.label} (${appt.name})`,
            price: resolved.price,
            qty: 1,
            isBase: true,
            sessions: 0
          }
        ]);
      }
    };

    const handleConfirmPayment = async () => {
      if (isSubmittingPos) return;
      if (cart.length === 0 || cartTotal <= 0) return showToast('請先加入商品或服務項目！');
      if (!calcAdvisor) return showToast('⚠️ 請先選擇「本次收款人」是誰，才能結帳喔！');

      const totalAddedSessions = cart.reduce(
        (sum, item) => sum + (Number(item.sessions) || 0) * (Number(item.qty) || 1),
        0
      );
      const hasNonDepositItem = cart.some((item) => (Number(item.sessions) || 0) === 0);
      const cleanPhone = normalizeContact(posCustomer.phone);
      const matchedCust = cleanPhone ? customerByNormPhone[cleanPhone] : null;
      const trimmedInputName = (posCustomer.name || '').trim();
      const resolvedName = trimmedInputName || (matchedCust?.name || '').trim();

      if (!cleanPhone || !resolvedName) {
        return showToast('⚠️ 請先選擇今日預約個案，或填寫完整的「客戶手機號碼」與「客戶姓名」後才能結帳喔！');
      }

      const advisorName = teamMembers.find((m) => m.id === calcAdvisor)?.name || '未知';
      const finalCustName = resolvedName;
      const todayStr = getLocalDateStr();
      const nowDate = new Date();
      const nowIso = nowDate.toISOString();
      const nowTimeStr = nowDate.toLocaleTimeString('zh-TW', {
        timeZone: 'Asia/Taipei',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      });

      const nonDepositItems = cart.filter((item) => (Number(item.sessions) || 0) === 0);
      const summaryServiceName =
        (nonDepositItems.length > 0 ? nonDepositItems : cart)
          .map((i) => i.name)
          .join('、') || '現場結帳服務';
      const summaryItemsStr =
        cart
          .map((i) => (Number(i.qty) > 1 ? `${i.name} x${i.qty}` : i.name))
          .join('、') || 'POS 結帳';

      const linkedAppt =
        (posApptId ? appointments.find((a) => a.id === posApptId && a.status !== '已取消') : null) ||
        (cleanPhone
          ? appointments.find(
              (a) =>
                a.date === todayStr &&
                normalizeContact(a.phone) === cleanPhone &&
                a.status !== '已完成' &&
                a.status !== '已取消'
            ) ||
            appointments.find(
              (a) =>
                a.date === todayStr &&
                normalizeContact(a.phone) === cleanPhone &&
                a.status !== '已取消'
            )
          : null);

      const shouldCreateWalkInAppt =
        !linkedAppt && Boolean(cleanPhone) && (hasNonDepositItem || totalAddedSessions === 0);

      const isTestPosClient =
        isTestClientPhone(cleanPhone) || isTestClientRecord(matchedCust) || isTestClientRecord(linkedAppt);

      setIsSubmittingPos(true);
      try {
        let updatedRemaining = null;

        await runTransaction(db, async (transaction) => {
          const revRef = doc(collection(db, 'revenueRecords'));
          const walkInApptRef = shouldCreateWalkInAppt ? doc(collection(db, 'appointments')) : null;
          const resolvedApptId = linkedAppt?.id || walkInApptRef?.id || '';

          const newRecord = {
            date: nowIso,
            dateStr: todayStr,
            timestamp: nowIso,
            originalPrice: cartTotal,
            discount: Number(calcDiscount),
            finalAmount: calcFinalAmount,
            amount: calcFinalAmount,
            advisorId: calcAdvisor,
            advisorName,
            customerName: finalCustName,
            customerPhone: cleanPhone || '',
            paymentMethod,
            appointmentId: resolvedApptId,
            addedSessions: totalAddedSessions,
            isDeposit: totalAddedSessions > 0,
            items: cart,
            isDesignated,
            isPackageDeduction: false,
            ...(isTestPosClient ? { isTestClient: true } : {})
          };

          if (cleanPhone) {
            const targetDocId = matchedCust?.id || cleanPhone;
            const custRef = doc(db, 'customers', targetDocId);
            const custSnap = await transaction.get(custRef);
            const custData = custSnap.exists() ? custSnap.data() : {};

            const currentTotal = Number(custData.totalSessions) || 0;
            const currentRemaining = Number(custData.remainingSessions) || 0;
            const curRemaining = currentRemaining + totalAddedSessions;
            updatedRemaining = curRemaining;

            const nextLogs = [...(Array.isArray(custData.packageLogs) ? custData.packageLogs : [])];

            if (totalAddedSessions > 0) {
              nextLogs.push({
                type: 'deposit_add',
                date: todayStr,
                time: nowTimeStr,
                targetName: finalCustName,
                holderName: finalCustName,
                holderPhone: cleanPhone,
                serviceType: `POS 儲值 +${totalAddedSessions} 堂`,
                advisorName,
                remainingAfter: curRemaining
              });
            }

            if (hasNonDepositItem || totalAddedSessions === 0) {
              nextLogs.push({
                type: 'service_checkout',
                date: todayStr,
                time: nowTimeStr,
                targetName: finalCustName,
                holderName: finalCustName,
                holderPhone: cleanPhone,
                serviceType: summaryItemsStr,
                amount: calcFinalAmount,
                paymentMethod,
                advisorName,
                remainingAfter: curRemaining
              });
            }

            const custUpdate = {
              name: finalCustName,
              phone: cleanPhone,
              packageLogs: nextLogs.slice(-30),
              ...(isTestPosClient ? { isTestClient: true } : {})
            };
            if (totalAddedSessions > 0) {
              custUpdate.totalSessions = currentTotal + totalAddedSessions;
              custUpdate.remainingSessions = curRemaining;
            }

            transaction.set(custRef, custUpdate, { merge: true });
          }

          transaction.set(revRef, newRecord);

          if (linkedAppt) {
            transaction.set(
              doc(db, 'appointments', linkedAppt.id),
              {
                status: '已完成',
                ...(linkedAppt.isRecordWritten ? {} : { isRecordWritten: false })
              },
              { merge: true }
            );
          } else if (walkInApptRef) {
            transaction.set(walkInApptRef, {
              name: finalCustName,
              phone: cleanPhone,
              advisorId: calcAdvisor,
              advisorName,
              date: todayStr,
              timeSlots: [],
              exactDisplayTime: nowTimeStr,
              serviceType: summaryServiceName,
              customerType: matchedCust ? '舊客保養' : '首次評估',
              status: '已完成',
              isRecordWritten: false,
              createdAt: nowIso,
              ...(isTestPosClient ? { isTestClient: true } : {})
            });
          }
        });

        const receiptRemaining =
          updatedRemaining !== null
            ? updatedRemaining
            : Number(matchedCust?.remainingSessions) || 0;
        const receiptPaymentSummary =
          totalAddedSessions > 0
            ? `${paymentMethod} $${calcFinalAmount.toLocaleString()}（儲值 +${totalAddedSessions} 堂）`
            : `${paymentMethod} $${calcFinalAmount.toLocaleString()}`;
        const receiptDate = linkedAppt?.date || todayStr;
        const receiptTime = linkedAppt?.exactDisplayTime || linkedAppt?.gasTime || nowTimeStr;
        setReceiptCopied(false);
        setReceiptCopyBanner({
          text: buildLineReceiptMessage({
            name: finalCustName,
            date: receiptDate,
            time: receiptTime,
            advisorName,
            service: summaryItemsStr,
            paymentSummary: receiptPaymentSummary,
            remaining: receiptRemaining
          }),
          summary: `${finalCustName}｜${receiptPaymentSummary}（套票剩餘 ${receiptRemaining} 堂）`
        });

        setCart([]);
        setCalcDiscount('10');
        setIsDesignated(false);
        setPosCustomer({ phone: '', name: '' });
        setPosApptId('');
        setPaymentMethod('現金');

        showToast(
          totalAddedSessions > 0
            ? `✅ 收款與儲值成功！\n經手人：${advisorName}\n付款方式：${paymentMethod}\n入帳金額：$${calcFinalAmount} 元\n已為【${finalCustName}】增加 ${totalAddedSessions} 堂（目前剩餘 ${updatedRemaining} 堂）`
            : `✅ 收款成功！已自動存入雲端\n經手人：${advisorName}\n付款方式：${paymentMethod}\n入帳金額：$${calcFinalAmount} 元`
        );
        setShowPOS(false);
      } catch (err) {
        showToast('結帳失敗，請檢查網路：' + err.message);
      } finally {
        setIsSubmittingPos(false);
      }
    };

    const handleQuickCheckout = (appt) => {
      const validAdvisor = teamMembers.find((m) => m.id === appt.advisorId);
      setCalcAdvisor(validAdvisor ? validAdvisor.id : '');
      setIsDesignated(
        !appt.wasAutoAssigned &&
          appt.advisorName !== '不指定顧問' &&
          appt.advisorName !== '未指定' &&
          appt.advisorName !== '顧問團隊'
      );

      const resolved = resolveQuickCheckoutPrice(appt, priceList);

      setPosApptId(appt.id || '');
      setPaymentMethod('現金');
      setPosCustomer({
        phone: normalizeContact(appt.phone || ''),
        name: appt.name || ''
      });
      setCart([
        {
          id: 'base',
          name: `${resolved.label} (${appt.name})`,
          price: resolved.price,
          qty: 1,
          isBase: true,
          sessions: 0
        }
      ]);
      setCalcDiscount('10');
      setShowPOS(true);
    };

    const handleOpenPosForCustomer = ({ name = '', phone = '' } = {}) => {
      setPosApptId('');
      setPaymentMethod('現金');
      setPosCustomer({
        name: name || '',
        phone: normalizeContact(phone || '')
      });
      setCart([]);
      setCalcDiscount('10');
      setIsDesignated(false);
      if (!calcAdvisor && currentUser?.id) {
        setCalcAdvisor(currentUser.id);
      }
      setShowPOS(true);
    };

    // Atomic package deduction (self)
    const handleDeductPackage = async (appt, cust) => {
      if (isProcessingPkg) return;
      if (appt.packageDeducted) return showToast('此預約已經扣抵過套票了！');
      if (
        !await confirmDialog(
          `確定要扣抵 ${cust.name} 的套票 1 堂嗎？\n(扣抵後剩餘 ${(cust.remainingSessions || 0) - 1} 堂)`
        )
      ) {
        return;
      }

      setIsProcessingPkg(true);
      try {
        let finalRemaining = Math.max(0, (Number(cust.remainingSessions) || 0) - 1);
        let receiptTimeStr = appt.exactDisplayTime || appt.gasTime || appt.time || '';

        await runTransaction(db, async (transaction) => {
          const custRef = doc(db, 'customers', cust.id);
          const apptRef = doc(db, 'appointments', appt.id);
          const revRef = doc(collection(db, 'revenueRecords'));

          const [custSnap, apptSnap] = await Promise.all([
            transaction.get(custRef),
            transaction.get(apptRef)
          ]);

          if (!custSnap.exists()) throw new Error('找不到該客戶檔案');
          const freshCust = custSnap.data();
          const freshAppt = apptSnap.exists() ? apptSnap.data() : {};

          if (freshAppt.packageDeducted) throw new Error('此預約已扣抵過套票，請勿重複操作');
          const currentRemaining = Number(freshCust.remainingSessions) || 0;
          if (currentRemaining <= 0) throw new Error('客戶套票餘額不足');

          const nextSessions = currentRemaining - 1;
          finalRemaining = nextSessions;
          const nowTimeStr = new Date().toLocaleTimeString('zh-TW', {
            timeZone: 'Asia/Taipei',
            hour: '2-digit',
            minute: '2-digit',
            hour12: false
          });
          const apptTimeStr = appt.exactDisplayTime || appt.gasTime || appt.time || nowTimeStr;
          receiptTimeStr = apptTimeStr;
          const nextLogs = [
            ...(Array.isArray(freshCust.packageLogs) ? freshCust.packageLogs : []),
            {
              type: 'self_deduct',
              date: appt.date || getLocalDateStr(),
              time: apptTimeStr,
              targetName: appt.name,
              holderName: freshCust.name || cust.name,
              holderPhone: freshCust.phone || cust.id,
              serviceType: appt.serviceType || '',
              advisorName: appt.advisorName || currentUser?.name || '',
              remainingAfter: nextSessions
            }
          ].slice(-30);

          transaction.update(custRef, {
            remainingSessions: nextSessions,
            packageLogs: nextLogs
          });

          transaction.set(
            apptRef,
            {
              status: '已完成',
              packageDeducted: true,
              deductedFromPhone: normalizeContact(freshCust.phone || cust.id),
              deductedFromDocId: cust.id,
              deductedFromName: freshCust.name || cust.name,
              packageRevenueId: revRef.id
            },
            { merge: true }
          );

          const nowIso = new Date().toISOString();
          const isTestSelfPkg = isTestClientRecord(appt) || isTestClientRecord(cust);
          transaction.set(revRef, {
            date: nowIso,
            dateStr: getLocalDateStr(),
            finalAmount: 0,
            amount: 0,
            advisorId: appt.advisorId,
            customerName: appt.name || freshCust.name || '',
            customerPhone: normalizeContact(appt.phone || ''),
            appointmentId: appt.id,
            apptId: appt.id,
            items: [{ name: `[套票核銷] ${appt.serviceType}`, price: 0, qty: 1, isBase: true }],
            isDesignated: false,
            isPackageDeduction: true,
            ...(isTestSelfPkg ? { isTestClient: true } : {})
          });
        });

        const receiptName = appt.name || cust.name || '貴賓';
        const receiptDate = appt.date || getLocalDateStr();
        const receiptService = appt.serviceType || '運動恢復服務';
        setReceiptCopied(false);
        setReceiptCopyBanner({
          text: buildLineReceiptMessage({
            name: receiptName,
            date: receiptDate,
            time: receiptTimeStr,
            advisorName: appt.advisorName || currentUser?.name || '',
            service: receiptService,
            paymentSummary: '套票核銷 1 堂',
            remaining: finalRemaining
          }),
          summary: `${receiptName}｜套票核銷 1 堂（套票剩餘 ${finalRemaining} 堂）`
        });

        showToast('✅ 套票核銷成功！預約已自動結案。');
      } catch (e) {
        showToast('核銷失敗：' + e.message);
      } finally {
        setIsProcessingPkg(false);
      }
    };

    // Atomic package deduction (family)
    const handleDeductFamilyPackage = async (appt) => {
      if (isProcessingPkg) return;
      if (appt.packageDeducted) return showToast('此預約已經扣抵過套票了！');

      const normApptPhone = normalizeContact(appt.phone || '');
      const targetCust = normApptPhone ? customerByNormPhone[normApptPhone] : null;
      const prelinkedHolderPhone = normalizeContact(targetCust?.sharedPackageHolderPhone || '');

      const familyPhone = await promptDialog(
        prelinkedHolderPhone
          ? `已自動帶入授權共用主卡人（${targetCust?.sharedPackageHolderName || prelinkedHolderPhone}）手機號碼，按確定即可核銷（或改輸入其他家人號碼）：`
          : '請輸入「持有套票的家人」手機號碼 (10碼)：',
        prelinkedHolderPhone
      );
      if (!familyPhone || familyPhone.trim() === '') return;

      const searchPhone = normalizeContact(familyPhone);
      const mainCust = customerByNormPhone[searchPhone];

      if (!mainCust) {
        return showToast(`❌ 找不到手機號碼為 ${searchPhone} 的客檔，請確認號碼是否正確！`);
      }
      if ((mainCust.remainingSessions || 0) <= 0) {
        return showToast(`❌ 【${mainCust.name}】的套票已經沒有餘額了喔！`);
      }
      if (
        !await confirmDialog(
          `確定要扣抵【${mainCust.name}】的套票 1 堂，來支付本次服務嗎？\n(扣抵後剩餘 ${mainCust.remainingSessions - 1} 堂)`
        )
      ) {
        return;
      }

      setIsProcessingPkg(true);
      try {
        let finalRemaining = Math.max(0, (Number(mainCust.remainingSessions) || 0) - 1);
        let holderDisplayName = mainCust.name || '';
        let receiptTimeStr = appt.exactDisplayTime || appt.gasTime || appt.time || '';

        await runTransaction(db, async (transaction) => {
          const mainRef = doc(db, 'customers', mainCust.id);
          const apptRef = doc(db, 'appointments', appt.id);
          const revRef = doc(collection(db, 'revenueRecords'));
          const targetRef =
            targetCust && targetCust.id !== mainCust.id ? doc(db, 'customers', targetCust.id) : null;

          const reads = [transaction.get(mainRef), transaction.get(apptRef)];
          if (targetRef) reads.push(transaction.get(targetRef));
          const [mainSnap, apptSnap, targetSnap] = await Promise.all(reads);

          if (!mainSnap.exists()) throw new Error('找不到持票人客檔');
          const freshMain = mainSnap.data();
          const freshAppt = apptSnap.exists() ? apptSnap.data() : {};

          if (freshAppt.packageDeducted) throw new Error('此預約已扣抵過套票，請勿重複操作');
          const currentRemaining = Number(freshMain.remainingSessions) || 0;
          if (currentRemaining <= 0) throw new Error('持票人套票餘額不足');

          const nextSessions = currentRemaining - 1;
          finalRemaining = nextSessions;
          holderDisplayName = freshMain.name || mainCust.name || '';
          const nowTimeStr = new Date().toLocaleTimeString('zh-TW', {
            timeZone: 'Asia/Taipei',
            hour: '2-digit',
            minute: '2-digit',
            hour12: false
          });
          const apptTimeStr = appt.exactDisplayTime || appt.gasTime || appt.time || nowTimeStr;
          receiptTimeStr = apptTimeStr;
          const deductEntry = {
            type: 'family_deduct',
            date: appt.date || getLocalDateStr(),
            time: apptTimeStr,
            targetName: appt.name,
            holderName: holderDisplayName,
            holderPhone: normalizeContact(freshMain.phone || mainCust.id),
            serviceType: appt.serviceType || '',
            advisorName: appt.advisorName || currentUser?.name || '',
            remainingAfter: nextSessions
          };

          const nextHolderLogs = [
            ...(Array.isArray(freshMain.packageLogs) ? freshMain.packageLogs : []),
            deductEntry
          ].slice(-30);

          transaction.update(mainRef, {
            remainingSessions: nextSessions,
            packageLogs: nextHolderLogs
          });

          if (targetRef && targetSnap?.exists()) {
            const freshTarget = targetSnap.data();
            const nextTargetLogs = [
              ...(Array.isArray(freshTarget.packageLogs) ? freshTarget.packageLogs : []),
              deductEntry
            ].slice(-30);
            transaction.update(targetRef, { packageLogs: nextTargetLogs });
          }

          const updatedNeeds = appt.needs
            ? `${appt.needs}\n[系統註記：由親友 ${holderDisplayName} 扣抵套票]`
            : `[系統註記：由親友 ${holderDisplayName} 扣抵套票]`;

          transaction.set(
            apptRef,
            {
              status: '已完成',
              packageDeducted: true,
              deductedFromPhone: normalizeContact(freshMain.phone || mainCust.id),
              deductedFromDocId: mainCust.id,
              deductedFromName: holderDisplayName,
              packageRevenueId: revRef.id,
              needs: updatedNeeds
            },
            { merge: true }
          );

          const nowIso = new Date().toISOString();
          const isTestFamilyPkg = isTestClientRecord(appt) || isTestClientRecord(mainCust);
          transaction.set(revRef, {
            date: nowIso,
            dateStr: getLocalDateStr(),
            finalAmount: 0,
            amount: 0,
            advisorId: appt.advisorId,
            customerName: appt.name || '',
            customerPhone: normApptPhone,
            appointmentId: appt.id,
            apptId: appt.id,
            items: [
              {
                name: `[親友套票核銷] ${appt.serviceType} (由 ${holderDisplayName} 扣抵)`,
                price: 0,
                qty: 1,
                isBase: true
              }
            ],
            isDesignated: false,
            isPackageDeduction: true,
            ...(isTestFamilyPkg ? { isTestClient: true } : {})
          });
        });

        const receiptName = appt.name || holderDisplayName || '貴賓';
        const receiptDate = appt.date || getLocalDateStr();
        const receiptService = appt.serviceType || '運動恢復服務';
        const receiptPaymentSummary = `親友套票核銷 1 堂（由 ${holderDisplayName} 扣抵）`;
        setReceiptCopied(false);
        setReceiptCopyBanner({
          text: buildLineReceiptMessage({
            name: receiptName,
            date: receiptDate,
            time: receiptTimeStr,
            advisorName: appt.advisorName || currentUser?.name || '',
            service: receiptService,
            paymentSummary: receiptPaymentSummary,
            remaining: finalRemaining
          }),
          summary: `${receiptName}｜親友套票核銷 1 堂（${holderDisplayName} 剩餘 ${finalRemaining} 堂）`
        });

        showToast('✅ 親友套票核銷成功！預約已自動結案。');
      } catch (e) {
        showToast('核銷失敗：' + e.message);
      } finally {
        setIsProcessingPkg(false);
      }
    };

    // Atomic status update + optional 1-session refund + cleanup linked $0 package revenue
    const handleUpdateApptStatus = async (appt, newStatus) => {
      if (isUpdatingStatus) return;
      let shouldRefund = false;
      let holderDocId = null;

      if (newStatus === '已取消' && appt.packageDeducted && (appt.deductedFromDocId || appt.deductedFromPhone)) {
        if (
          await confirmDialog(
            `這筆預約已扣抵套票 1 堂（扣自 ${appt.deductedFromName || appt.deductedFromPhone}），取消時是否要回沖 1 堂？`
          )
        ) {
          const normHolder = normalizeContact(appt.deductedFromPhone || '');
          const holder =
            (appt.deductedFromDocId && customers.find((c) => c.id === appt.deductedFromDocId)) ||
            customerByNormPhone[normHolder];
          if (holder) {
            shouldRefund = true;
            holderDocId = holder.id;
          }
        }
      }

      setIsUpdatingStatus(true);
      try {
        let refundedInTx = false;
        let refundedHolderLabel = appt.deductedFromName || appt.deductedFromPhone || holderDocId || '';

        await runTransaction(db, async (transaction) => {
          const apptRef = doc(db, 'appointments', appt.id);
          const apptSnap = await transaction.get(apptRef);
          const freshAppt = apptSnap.exists() ? apptSnap.data() : appt;

          if (shouldRefund && holderDocId && freshAppt.packageDeducted) {
            const holderRef = doc(db, 'customers', holderDocId);
            const holderSnap = await transaction.get(holderRef);
            if (holderSnap.exists()) {
              const freshHolder = holderSnap.data();
              refundedHolderLabel = freshHolder.name || refundedHolderLabel;
              const nextRemaining = (Number(freshHolder.remainingSessions) || 0) + 1;
              const nowTimeStr = new Date().toLocaleTimeString('zh-TW', {
                timeZone: 'Asia/Taipei',
                hour: '2-digit',
                minute: '2-digit',
                hour12: false
              });
              const nextLogs = [
                ...(Array.isArray(freshHolder.packageLogs) ? freshHolder.packageLogs : []),
                {
                  type: 'refund_deduct',
                  date: getLocalDateStr(),
                  time: nowTimeStr,
                  targetName: appt.name,
                  holderName: freshHolder.name || '',
                  holderPhone: normalizeContact(freshHolder.phone || holderDocId),
                  serviceType: '預約取消回沖',
                  advisorName: currentUser?.name || '',
                  remainingAfter: nextRemaining
                }
              ].slice(-30);

              transaction.update(holderRef, {
                remainingSessions: nextRemaining,
                packageLogs: nextLogs
              });
              refundedInTx = true;
            }

            // Clean up linked $0 package deduction revenue record if tracked
            if (freshAppt.packageRevenueId) {
              transaction.delete(doc(db, 'revenueRecords', freshAppt.packageRevenueId));
            }
          }

          transaction.set(
            apptRef,
            {
              status: newStatus,
              ...(newStatus === '已取消' ? { isRecordWritten: true } : {}),
              ...(shouldRefund ? { packageDeducted: false, packageRevenueId: null } : {})
            },
            { merge: true }
          );
        });

        if (refundedInTx) {
          logAuditEvent(db, {
            actorId: currentUser?.id,
            actorName: currentUser?.name,
            action: 'refund_package_session',
            target: appt.id,
            detail: `取消預約並回沖 1 堂套票：客戶 ${appt.name || '-'}、持票人 ${refundedHolderLabel}、預約日期 ${appt.date || '-'}`
          });
        }

        if (newStatus === '已取消' && !isTestClientRecord(appt)) {
          sendWebhook({
            action: 'cancel',
            appointmentId: appt.id,
            advisorId: appt.advisorId || '',
            advisorName: appt.advisorName || '',
            calendarId: getAdvisorCalendarId(appt.advisorId),
            name: appt.name,
            date: appt.date,
            time: appt.gasTime || appt.exactDisplayTime,
            service: `[${appt.customerType || '預約'}] ${appt.serviceType} (指定：${appt.advisorName})`
          });
        }
      } catch (error) {
        showToast('狀態更新失敗：' + error.message);
      } finally {
        setIsUpdatingStatus(false);
      }
    };

    // Rebook modal handlers

  return { handleAddCartItem, handleAddCustomItem, handleClosePos, handleSelectTodayAppt, handleConfirmPayment, handleQuickCheckout, handleOpenPosForCustomer, handleDeductPackage, handleDeductFamilyPackage, handleUpdateApptStatus };
}
