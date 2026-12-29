/**
 * 智理運動恢復 (Smart Recovery) — 旗艦版全自動雲端中樞 (Google Apps Script)
 *
 * 【八大旗艦整合・零月租・0 AI Token 設計】
 * 1. 智慧內部通知分流：支援 Telegram Bot / Discord Webhook 免費無限推播（可關閉老闆個人 LINE 推播，把每月 200 則免費額度 100% 留給客人）。
 * 2. 到店報到即時震動推播：客人在店內掃碼完成 3 秒報到時，立即推播客人今日緊繃指數與加強部位給負責顧問。
 * 3. LINE 黑金精品互動卡片 (Flex Message)：明日 13:30 自動提醒與預約查詢皆發送智理品牌黑金卡片（同為 1 則，回覆則為 0 額度）。
 * 4. 一鍵確認出席綠燈：客人點擊卡片「✅ 我會準時出席」（走 Postback 免費 Reply 0 額度），預約戰情室即時亮起「💚 客戶已確認出席」。
 * 5. LINE 聊天室 0 額度自助查詢：客人輸入「我的預約」、「我的堂數」、「課後建議」皆走免費 Reply API 自動回覆（支援親友共用套票餘額顯示）。
 * 6. Google 日曆雙重提醒與多顧問分流：支援新增、改期、取消自動同步員工個人日曆與工作室總日曆（含 24hr + 30m 提醒）。
 * 7. 打烊一鍵日結防漏通報：接收系統日結封存回報並免費推播至內部戰情通道與執行長信箱。
 */

// ==========================================
// ⚙️ 基本設定
// ==========================================
var MASTER_SHEET_ID = "1jwZI4QUyVBS7x877B1dMsZurw40NfX85hQ4t7ZTEJnY";
var DEFAULT_CALENDAR_NAME = "智理運動恢復";
var STUDIO_CALENDAR_EMAIL = "smartrecovery.studio@gmail.com";
var TIMEZONE_OFFSET = "+08:00";
var TIMEZONE_NAME = "Asia/Taipei";

// Firebase 專案設定（與智理三系統共用）
var FIREBASE_PROJECT_ID = "smart-recovery-9ec63";
var FIREBASE_WEB_API_KEY = "AIzaSyB86wjSD0jdCPeOY_7XJBCU9_tWzpbdGFk";
var MEDICAL_INTAKE_BASE_URL = "https://smart-recovery-chart.vercel.app/intake";
var RECOVERY_DASHBOARD_URL = "https://smart-recovery-studio.vercel.app";
var DEFAULT_MAPS_URL = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent("智理運動恢復 Smart Recovery");

// ⚠️ 請貼回您原本腳本中的 LINE 官方帳號 Messaging API 權杖與老闆 User ID
var LINE_CHANNEL_ACCESS_TOKEN = "請貼回您原本的_LINE_CHANNEL_ACCESS_TOKEN";
var LINE_USER_ID = "請貼回您原本的_LINE_USER_ID";

// 免費 Gmail 備援通知信箱
var BOSS_NOTIFY_EMAIL = "teddy99995@gmail.com";
var BOSS_DAILY_SUMMARY_USE_LINE = false;

// ==========================================
// 🚀 入口：同時接收「LINE OA Webhook」與「智理三系統 Webhook」
// ==========================================
function doPost(e) {
  try {
    var rawBody = e && e.postData && e.postData.contents ? e.postData.contents : "{}";
    var params = JSON.parse(rawBody);

    // 1️⃣ 來自 LINE Official Account Webhook（加好友 / 綁定 / 確認出席按鈕 / 自助查詢）
    if (params && Array.isArray(params.events)) {
      handleLineWebhookEvents_(params.events);
      return ContentService.createTextOutput("OK");
    }

    // 2️⃣ 來自智理系統（新預約 / 改期 / 取消 / 到店報到 / 日結封存 / 營收匯出）
    return handleAppWebhook_(params);
  } catch (error) {
    console.log("doPost Error: " + error.toString());
    return ContentService.createTextOutput("Error: " + error.toString());
  }
}

// ==========================================
// ⏰ 排程安裝：執行一次即可啟用每日 13:30 自動提醒
// ==========================================
function setupDailyReminderTrigger() {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === "sendTomorrowReminders") {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
  ScriptApp.newTrigger("sendTomorrowReminders")
    .timeBased()
    .everyDays(1)
    .atHour(13)
    .nearMinute(30)
    .inTimezone(TIMEZONE_NAME)
    .create();

  console.log("✅ 已成功建立每日 13:30 (Asia/Taipei) 旗艦黑金卡明日預約提醒排程！");
}

// ==========================================
// 🔔 每日 13:30 自動執行：推播黑金精品互動卡給已綁定客戶
// ==========================================
function sendTomorrowReminders() {
  var now = new Date();
  var tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  var tomorrowStr = Utilities.formatDate(tomorrow, TIMEZONE_NAME, "yyyy-MM-dd");
  var weekdayMap = ["日", "一", "二", "三", "四", "五", "六"];
  var tomorrowWeekday = weekdayMap[Number(Utilities.formatDate(tomorrow, TIMEZONE_NAME, "u")) % 7];

  var idToken = getFirebaseAnonToken_();
  if (!idToken) return;

  // 順手清理過期超過 1 小時的一次性 SSO Token，避免集合累積
  cleanupExpiredSsoTokens_(idToken);

  var studioCfg = getFirestoreStudioConfig_(idToken);
  var mapsUrl = studioCfg.studioMapsUrl || DEFAULT_MAPS_URL;

  var appts = queryFirestoreAppointmentsByDate_(idToken, tomorrowStr);
  var pending = [];
  for (var i = 0; i < appts.length; i++) {
    var a = appts[i];
    if (a.status === "已取消" || a.status === "已完成" || a.isReminded === true) continue;
    pending.push(a);
  }

  if (pending.length === 0) {
    console.log("明日 (" + tomorrowStr + ") 無待提醒預約，0 消耗結束。");
    return;
  }

  pending.sort(function (a, b) {
    return String(a.exactDisplayTime || a.gasTime || "").localeCompare(
      String(b.exactDisplayTime || b.gasTime || "")
    );
  });

  var quotaInfo = getLineRemainingQuota_();
  var remainingQuota = quotaInfo.remaining;
  var sentList = [];
  var manualList = [];
  var nowIso = new Date().toISOString();

  for (var j = 0; j < pending.length; j++) {
    var appt = pending[j];
    var normPhone = normalizePhone_(appt.phone);
    var customer = normPhone ? getFirestoreCustomer_(idToken, normPhone) : null;
    var lineUid = customer && customer.lineUserId ? String(customer.lineUserId).trim() : "";

    if (!lineUid) {
      manualList.push({ appt: appt, reason: "未綁定 LINE" });
      continue;
    }

    if (remainingQuota !== null && remainingQuota <= 0) {
      manualList.push({ appt: appt, reason: "本月免費 200 則額度已滿" });
      continue;
    }

    var isFirstTime = appt.isFirstTime === "yes" || appt.customerType === "首次評估";
    var needsIntake = isFirstTime && !appt.intakeCompleted && !(customer && customer.signature);
    var sessionBadge = resolveSessionSummaryText_(idToken, customer);

    var flexMsg = buildReservationFlexMessage_({
      kicker: "SMART RECOVERY · 明日預約提醒",
      heading: (appt.name || "貴賓") + " 您好，期待明日與您見面",
      appt: appt,
      dateLabel: tomorrowStr + " (週" + tomorrowWeekday + ")",
      normPhone: normPhone,
      needsIntake: needsIntake,
      sessionBadge: sessionBadge,
      mapsUrl: mapsUrl,
      allowConfirmBtn: true
    });

    var pushOk = pushLineMessages_(lineUid, [flexMsg]);
    if (!pushOk) {
      // Fallback to plain text if older LINE client fails Flex validation
      var plainFallback = buildClientReminderText_(appt, tomorrowStr, tomorrowWeekday, normPhone, needsIntake);
      pushOk = pushLineMessage_(lineUid, plainFallback);
    }

    if (pushOk) {
      if (remainingQuota !== null) remainingQuota--;
      patchFirestoreAppointmentReminded_(idToken, appt.id, nowIso, "LINE OA 自動推播");
      sentList.push(appt);
    } else {
      manualList.push({ appt: appt, reason: "推播失敗（可能已封鎖或額度不足）" });
    }
  }

  notifyBossDailySummary_(idToken, studioCfg, tomorrowStr, tomorrowWeekday, sentList, manualList, remainingQuota);
}

// ==========================================
// 💬 處理 LINE OA Webhook（全程 0 額度 Reply API！）
// ==========================================
function handleLineWebhookEvents_(events) {
  var idToken = "";
  var ensureToken = function () {
    if (!idToken) idToken = getFirebaseAnonToken_();
    return idToken;
  };

  for (var i = 0; i < events.length; i++) {
    var ev = events[i];
    var replyToken = ev.replyToken;
    var sourceUserId = ev.source && ev.source.userId ? String(ev.source.userId) : "";
    if (!replyToken || !sourceUserId) continue;

    // 1️⃣ 新加入好友（0 額度）
    if (ev.type === "follow") {
      replyLineMessage_(
        replyToken,
        "🌿 歡迎加入【智理運動恢復 Smart Recovery】官方帳號！\n\n" +
          "🔔 如需開啟「預約前一日 13:30 自動提醒」（選填），請直接回覆您的 10 碼手機號碼（例如：綁定 0912345678）即可完成。\n\n" +
          "💡 綁定後隨時輸入：\n•「我的預約」查看行程卡\n•「我的堂數」查看套票存摺\n•「課後建議」查看顧問居家保養建議"
      );
      continue;
    }

    // 2️⃣ 點擊黑金卡片「✅ 我會準時出席」按鈕（Postback，0 額度！）
    if (ev.type === "postback" && ev.postback && ev.postback.data) {
      var pbData = parseQueryString_(ev.postback.data);
      if (pbData.action === "confirm_attendance" && pbData.apptId) {
        var tk = ensureToken();
        if (tk) {
          var nowIso = new Date().toISOString();
          patchFirestoreAppointmentConfirmed_(tk, pbData.apptId, nowIso);
          var studioCfg = getFirestoreStudioConfig_(tk);
          sendInternalFreeChannelsOnly_(
            studioCfg,
            "💚【客戶已確認明日出席】\n預約單號：" + pbData.apptId + "\n" + (pbData.label || "客戶已點擊黑金卡確認準時出席！")
          );
        }
        replyLineMessage_(
          replyToken,
          "💚 感謝您的確認！我們已為您保留專屬空間與時段。\n📍 抵達工作室現場後，請掃描櫃檯立牌完成 3 秒報到，期待與您見面！🌿"
        );
      }
      continue;
    }

    // 3️⃣ 文字互動指令（全走 0 額度 Reply API）
    if (ev.type === "message" && ev.message && ev.message.type === "text") {
      var rawText = String(ev.message.text || "").trim();
      var compactText = rawText.replace(/[\s\-()]/g, "");

      // (A) 綁定手機號碼
      var phoneMatch = compactText.match(/09\d{8}/);
      var isExplicitBind = rawText.indexOf("綁定") !== -1 || rawText.indexOf("提醒") !== -1;
      var isPurePhoneOnly = /^09\d{8}$/.test(compactText);

      if (phoneMatch && (isExplicitBind || isPurePhoneOnly) && rawText.length <= 30) {
        var cleanPhone = phoneMatch[0];
        var token1 = ensureToken();
        if (token1) {
          var bindRes = bindCustomerLineUser_(token1, cleanPhone, sourceUserId);
          if (bindRes.ok) {
            replyLineMessage_(
              replyToken,
              "✅【智理運動恢復】官方 LINE 提醒已開啟！\n\n" +
                (bindRes.name && bindRes.name !== cleanPhone ? "👤 貴賓姓名：" + bindRes.name + "\n" : "") +
                "📱 綁定號碼：" + cleanPhone + "\n" +
                "🔔 每次預約前一日 13:30 將自動發送提醒卡片給您。\n\n" +
                "💡 您可以隨時在此輸入：\n•「我的預約」查看預約行程\n•「我的堂數」查詢剩餘套票\n•「課後建議」複習居家保養動作"
            );
          } else {
            replyLineMessage_(replyToken, "⚠️ 系統暫時忙碌中，請稍後再試一次，或直接留言由專人為您服務。");
          }
        }
        continue;
      }

      // (B) 查詢「我的預約」（回傳黑金精品 Flex 卡，0 額度！）
      if (rawText === "我的預約" || rawText === "查詢預約") {
        var token2 = ensureToken();
        if (token2) {
          var boundCust = findCustomerByLineUserId_(token2, sourceUserId);
          if (!boundCust) {
            replyLineMessage_(
              replyToken,
              "您尚未綁定手機號碼喔！請輸入「綁定 您的手機號碼」（例如：綁定 0912345678），或直接前往線上查詢：\n" + RECOVERY_DASHBOARD_URL
            );
          } else {
            var todayStr = Utilities.formatDate(new Date(), TIMEZONE_NAME, "yyyy-MM-dd");
            var upcoming = queryUpcomingAppointmentsByPhone_(token2, boundCust.phone, todayStr);
            if (upcoming.length === 0) {
              replyLineMessage_(
                replyToken,
                "👤 " + (boundCust.name || "貴賓") + " 您好，目前尚無接下來的預約行程。\n\n👉 立即線上預約或查看數位恢復護照：\n" + RECOVERY_DASHBOARD_URL
              );
            } else {
              var nextAppt = upcoming[0];
              var cfg2 = getFirestoreStudioConfig_(token2);
              var isFt = nextAppt.isFirstTime === "yes" || nextAppt.customerType === "首次評估";
              var needItk = isFt && !nextAppt.intakeCompleted && !boundCust.signature;
              var flex = buildReservationFlexMessage_({
                kicker: "SMART RECOVERY · 您的近期預約",
                heading: (boundCust.name || "貴賓") + " 的專屬預約行程",
                appt: nextAppt,
                dateLabel: nextAppt.date + (upcoming.length > 1 ? "（另有 " + (upcoming.length - 1) + " 筆後續預約）" : ""),
                normPhone: boundCust.phone,
                needsIntake: needItk,
                sessionBadge: resolveSessionSummaryText_(token2, boundCust),
                mapsUrl: cfg2.studioMapsUrl || DEFAULT_MAPS_URL,
                allowConfirmBtn: !nextAppt.clientConfirmed
              });
              var replied = replyLineMessages_(replyToken, [flex]);
              if (!replied) {
                replyLineMessage_(
                  replyToken,
                  "📅 您最近的預約：" + nextAppt.date + " " + (nextAppt.exactDisplayTime || "") + "｜" + (nextAppt.serviceType || "調理服務")
                );
              }
            }
          }
        }
        continue;
      }

      // (C) 查詢「我的堂數 / 套票存摺」（支援親友共用主卡顯示，0 額度！）
      if (rawText === "我的堂數" || rawText === "剩餘堂數" || rawText === "套票" || rawText === "查詢堂數") {
        var token3 = ensureToken();
        if (token3) {
          var cust3 = findCustomerByLineUserId_(token3, sourceUserId);
          if (!cust3) {
            replyLineMessage_(replyToken, "請先傳送「綁定 您的10碼手機號碼」（例如：綁定 0912345678），即可隨時查詢套票剩餘堂數！");
          } else {
            replyLineMessage_(replyToken, buildCustomerSessionReply_(token3, cust3));
          }
        }
        continue;
      }

      // (D) 查詢「課後建議 / 居家建議」（0 額度！）
      if (rawText === "課後建議" || rawText === "居家建議" || rawText === "保養建議" || rawText === "回家作業") {
        var token4 = ensureToken();
        if (token4) {
          var cust4 = findCustomerByLineUserId_(token4, sourceUserId);
          if (!cust4) {
            replyLineMessage_(replyToken, "請先傳送「綁定 您的10碼手機號碼」（例如：綁定 0912345678），即可隨時查看顧問給您的課後居家建議！");
          } else {
            replyLineMessage_(replyToken, buildCustomerHomeworkReply_(token4, cust4));
          }
        }
        continue;
      }

      // 一般對話不自動回覆，交由真人 1 對 1 親切接待（0 額度消耗）
    }
  }
}

// ==========================================
// 📋 智理三系統 Webhook（新預約 / 改期 / 取消 / 到店報到 / 日結封存 / 營收匯出）
// ==========================================
function handleAppWebhook_(params) {
  var action = String(params.action || "").trim();
  var message = "";

  // 💰 1. 財務營業營收匯出至 Google Sheets
  if (action === "export") {
    var spreadsheetExp = SpreadsheetApp.openById(MASTER_SHEET_ID);
    var revenueSheet = spreadsheetExp.getSheetByName("營業營收");
    if (!revenueSheet) revenueSheet = spreadsheetExp.insertSheet("營業營收");
    revenueSheet.clear();

    var headers = ["交易時間", "收款顧問 ID", "原價總額", "折扣", "實收金額", "購買品項明細"];
    var rows = [headers];
    var records = params.data;
    if (records && Array.isArray(records)) {
      for (var i = 0; i < records.length; i++) {
        var rec = records[i];
        var itemsText = "";
        if (rec.items && Array.isArray(rec.items)) {
          itemsText = rec.items
            .map(function (item) {
              return item.name + " (" + item.qty + "件)";
            })
            .join(", ");
        }
        var formattedDate = rec.date;
        try {
          formattedDate = new Date(rec.date);
        } catch (dateErr) {}

        rows.push([
          formattedDate,
          rec.advisorId,
          rec.originalPrice,
          rec.discount,
          rec.finalAmount,
          itemsText
        ]);
      }
    }

    if (rows.length > 1) {
      revenueSheet.getRange(2, 2, rows.length, headers.length).setValues(rows);
      revenueSheet
        .getRange(2, 2, 1, headers.length)
        .setFontWeight("bold")
        .setBackground("#e3b5a1")
        .setFontColor("#192039")
        .setHorizontalAlignment("center");
      for (var col = 2; col < 2 + headers.length; col++) {
        revenueSheet.autoResizeColumn(col);
      }
    }
    return ContentService.createTextOutput("Export Success");
  }

  var idToken = getFirebaseAnonToken_();
  var studioCfg = idToken ? getFirestoreStudioConfig_(idToken) : {};

  // 📍 2. 客人現場掃碼「到店報到」即時震動推播給負責顧問（預設走免費無上限通道，不扣 LINE 200 則！）
  if (action === "checkin") {
    var checkinMsg =
      "📍【貴賓已到店報到！】\n\n" +
      "👤 貴賓：" + (params.name || "貴賓") + " (" + (params.phone || "") + ")\n" +
      "⏰ 時段：" + (params.time || "現場報到") + "｜" + (params.service || "調理服務") + "\n" +
      "🧑‍🏫 負責顧問：" + (params.advisorName || "未指定") + "\n" +
      (params.painLevel ? "🔥 今日緊繃：" + params.painLevel + " / 10\n" : "") +
      (params.todayFocus ? "🎯 今日加強：" + params.todayFocus + "\n" : "") +
      (params.note ? "💬 客戶備註：" + params.note + "\n" : "");

    // 推播至免費無限通道（Telegram / Discord）
    var sentFree = sendInternalFreeChannelsOnly_(studioCfg, checkinMsg);

    // 同步寄送即時通知信給該負責顧問（若有設定個人 Email / 日曆信箱）
    var advisorEmail = String(params.advisorEmail || "").trim();
    if (!advisorEmail && idToken && params.advisorId && params.advisorId !== "any") {
      advisorEmail = getAdvisorEmailFromFirestore_(idToken, params.advisorId);
    }
    var targetMail = advisorEmail && advisorEmail.indexOf("@") !== -1 ? advisorEmail : BOSS_NOTIFY_EMAIL;
    if (targetMail) {
      try {
        MailApp.sendEmail(
          targetMail,
          "📍 [已到店報到] " + (params.name || "貴賓") + "（" + (params.time || "現在") + "・顧問 " + (params.advisorName || "") + "）",
          checkinMsg
        );
      } catch (e) {}
    }

    // 僅當後台特別勾選「到店報到也用 LINE 推播給老闆」且未接 Telegram/Discord 時才發 LINE
    if (!sentFree && studioCfg.checkinLinePushEnabled === true && hasValidLineConfig_()) {
      pushLineMessage_(LINE_USER_ID, checkinMsg);
    }

    return ContentService.createTextOutput("Checkin Alert Sent");
  }

  // 🛡️ 3. 打烊「一鍵日結防漏核對」封存通報（走免費通道 + 執行長信箱，0 LINE 額度！）
  if (action === "daily_closing") {
    var closingMsg = String(params.summaryText || "").trim() || "今日日結已完成封存。";
    sendInternalFreeChannelsOnly_(studioCfg, closingMsg);
    if (BOSS_NOTIFY_EMAIL) {
      try {
        MailApp.sendEmail(
          BOSS_NOTIFY_EMAIL,
          "🛡️ [智理日結封存] " + (params.date || "") + " 實收 $" + (params.totalRevenue || 0),
          closingMsg
        );
      } catch (e) {}
    }
    return ContentService.createTextOutput("Closing Sent");
  }

  // 💬 3.5 低星私密回饋即時預警（1–3 顆星不導流 Google 評論，私訊負責人免費通道，0 LINE 額度！）
  if (action === "private_feedback") {
    var fbMsg = [
      "⚠️ 【智理運動恢復｜低星私密回饋提醒】",
      "客戶：" + (params.name || "貴賓"),
      "日期：" + (params.date || "未提供"),
      "顧問：" + (params.advisor || "未提供"),
      "服務：" + (params.service || "運動恢復服務"),
      "評分：" + (params.rating || "-") + " / 5 顆星",
      params.tags ? "勾選：" + params.tags : "",
      params.comment ? "建議：" + params.comment : ""
    ].filter(function(x) { return Boolean(x); }).join("\n");
    sendInternalFreeChannelsOnly_(studioCfg, fbMsg);
    if (BOSS_NOTIFY_EMAIL) {
      try {
        MailApp.sendEmail(
          BOSS_NOTIFY_EMAIL,
          "⚠️ [智理私密回饋] " + (params.name || "貴賓") + " " + (params.rating || "-") + "★",
          fbMsg
        );
      } catch (e) {}
    }
    return ContentService.createTextOutput("Private Feedback Alert Sent");
  }

  // 📅 4. 預約新增 / 改期 / 取消 / 刪除
  var spreadsheet = SpreadsheetApp.openById(MASTER_SHEET_ID);
  var sheet = spreadsheet.getSheets()[0];
  var calCache = {};
  params.calendarId = resolveAdvisorCalendarId_(idToken, params.advisorId, params.calendarId, calCache);

  if (action === "reschedule") {
    var oldDate = params.oldDate || params.date;
    var oldTime = params.oldTime || "未提供";
    var resolvedOldCalId = resolveAdvisorCalendarId_(
      idToken,
      params.oldAdvisorId || params.advisorId,
      params.oldCalendarId,
      calCache
    );

    deleteCalendarEvent_({
      appointmentId: params.appointmentId,
      name: params.name,
      date: oldDate,
      calendarId: resolvedOldCalId || params.calendarId || ""
    });

    deleteSheetRow_(sheet, oldDate, params.name);
    appendSheetRow_(sheet, params);
    createCalendarEvent_(params);

    message =
      "🔄【智理運動恢復 - 預約改期通知】🔄\n\n" +
      "👤 姓名：" + params.name + "\n" +
      "⏮️ 原時段：" + oldDate + " " + oldTime + "\n" +
      "📅 新日期：" + params.date + "\n" +
      "⏰ 新時間：" + (params.time || "未提供") + "\n" +
      "📌 項目：" + (params.service || "未提供") + "\n" +
      (params.advisorName ? "🧑‍🏫 顧問：" + params.advisorName + "\n" : "") +
      "\n✅ Google 日曆與試算表已自動同步更新！";
  } else if (action === "cancel" || action === "delete") {
    if (action === "cancel") {
      var cancelTitle =
        params.cancelledBy === "client_self"
          ? "🔄【智理運動恢復 - 貴賓自助取消通知】🔄"
          : "⚠️【智理運動恢復 - 取消通知】⚠️";
      message =
        cancelTitle + "\n\n" +
        "👤 姓名：" + params.name + "\n" +
        "📅 日期：" + params.date + "\n" +
        "⏰ 時間：" + (params.time || "未提供") + "\n" +
        "📌 項目：" + (params.service || "未提供") + "\n\n" +
        "💡 日曆與試算表紀錄已自動刪除釋出！";

      var matchedWaitlist = idToken && params.date
        ? queryWaitingWaitlistByDate_(idToken, params.date)
        : [];
      if (matchedWaitlist.length > 0) {
        message += "\n\n🎯【該日候補名單自動匹配 (" + matchedWaitlist.length + " 位)】";
        for (var w = 0; w < matchedWaitlist.length; w++) {
          var wl = matchedWaitlist[w];
          message +=
            "\n" +
            (w + 1) + ". " + (wl.name || "貴賓") +
            " (" + (wl.phone || "未填電話") + ")" +
            "｜偏好：" + (wl.preferredPeriod || "不限") +
            (wl.advisorName ? "｜指定：" + wl.advisorName : "");
        }
      }
    }

    deleteCalendarEvent_({
      appointmentId: params.appointmentId,
      name: params.name,
      date: params.date,
      calendarId: params.calendarId || ""
    });

    deleteSheetRow_(sheet, params.date, params.name);
  } else if (action === "new") {
    var isFirstTime = isFirstTimeService_(params.service);

    message =
      "🎉【智理運動恢復 - 新預約】🎉\n\n" +
      "👤 姓名：" + params.name + (isFirstTime ? " (🆕首次體驗)" : " (🔄舊客)") + "\n" +
      "📅 日期：" + params.date + "\n" +
      "⏰ 時間：" + params.time + "\n" +
      "📌 項目：" + params.service + "\n" +
      "📞 電話：" + (params.phone || "未提供") + "\n" +
      "📝 需求：" + (params.needs || "無") +
      (params.intakeUrl ? "\n📋 首次行前評估表：" + params.intakeUrl : "");

    createCalendarEvent_(params);
    appendSheetRow_(sheet, params);
  }

  if (message !== "") {
    routeInternalNotification_(studioCfg, message);
  }

  return ContentService.createTextOutput("Success");
}

// ==========================================
// 📡 內部戰情通知分流器（Telegram / Discord 無限免費 + LINE 可開關）
// ==========================================
function sendInternalFreeChannelsOnly_(studioCfg, text) {
  var sentAny = false;
  var cfg = studioCfg || {};

  // 1. Telegram Bot 免費無限推播
  var tgToken = String(cfg.telegramBotToken || "").trim();
  var tgChatId = String(cfg.telegramChatId || "").trim();
  if (tgToken && tgChatId) {
    try {
      var tgRes = UrlFetchApp.fetch("https://api.telegram.org/bot" + tgToken + "/sendMessage", {
        method: "post",
        contentType: "application/json",
        payload: JSON.stringify({
          chat_id: tgChatId,
          text: text,
          disable_web_page_preview: true
        }),
        muteHttpExceptions: true
      });
      if (tgRes.getResponseCode() >= 200 && tgRes.getResponseCode() < 300) sentAny = true;
    } catch (tgErr) {
      console.log("Telegram 推播失敗：" + tgErr);
    }
  }

  // 2. Discord Webhook 免費無限推播
  var dcUrl = String(cfg.discordWebhookUrl || "").trim();
  if (dcUrl && dcUrl.indexOf("https://discord") === 0) {
    try {
      var dcRes = UrlFetchApp.fetch(dcUrl, {
        method: "post",
        contentType: "application/json",
        payload: JSON.stringify({ content: text }),
        muteHttpExceptions: true
      });
      if (dcRes.getResponseCode() >= 200 && dcRes.getResponseCode() < 300) sentAny = true;
    } catch (dcErr) {
      console.log("Discord 推播失敗：" + dcErr);
    }
  }

  return sentAny;
}

function routeInternalNotification_(studioCfg, text) {
  var cfg = studioCfg || {};
  var sentFree = sendInternalFreeChannelsOnly_(cfg, text);

  // 若後台未明確關閉 internalLinePushEnabled（預設為 true，確保您原本個人 LINE 通知無縫照常運作；
  // 等您填好 Telegram/Discord 後可在後台一鍵關閉，把 200 則免費 LINE 額度 100% 省給客人！）
  var allowLine = cfg.internalLinePushEnabled !== false;
  if (allowLine && hasValidLineConfig_()) {
    pushLineMessage_(LINE_USER_ID, text);
  } else if (!allowLine && !sentFree && BOSS_NOTIFY_EMAIL) {
    try {
      MailApp.sendEmail(BOSS_NOTIFY_EMAIL, "[智理預約戰情通知]", text);
    } catch (e) {}
  }
}

// ==========================================
// 🎨 智理黑金精品 LINE Flex Message 互動卡片產生器
// ==========================================
function buildReservationFlexMessage_(opts) {
  var appt = opts.appt || {};
  var timeText = appt.exactDisplayTime || appt.gasTime || "預約時段";
  var serviceText = appt.serviceType || "運動恢復調理";
  var advisorText = appt.advisorName && appt.advisorName !== "不指定顧問" ? appt.advisorName : "專屬顧問";
  var altText = "【智理運動恢復】" + opts.dateLabel + " " + timeText + " 預約提醒";

  var detailRows = [
    buildFlexRow_("預約日期", opts.dateLabel || appt.date || "-"),
    buildFlexRow_("預約時段", timeText),
    buildFlexRow_("調理項目", serviceText),
    buildFlexRow_("負責顧問", advisorText)
  ];

  if (opts.sessionBadge) {
    detailRows.push(buildFlexRow_("套票堂數", opts.sessionBadge));
  }

  if (appt.clientConfirmed) {
    detailRows.push(buildFlexRow_("出席狀態", "💚 已確認準時出席"));
  }

  var footerButtons = [];

  if (opts.allowConfirmBtn && appt.id && !appt.clientConfirmed) {
    var pbLabel = (appt.name || "貴賓") + " (" + (appt.date || "") + " " + timeText + ")";
    footerButtons.push({
      type: "button",
      style: "primary",
      color: "#192039",
      height: "sm",
      action: {
        type: "postback",
        label: "✅ 我會準時出席",
        data: "action=confirm_attendance&apptId=" + encodeURIComponent(appt.id) + "&label=" + encodeURIComponent(pbLabel),
        displayText: "✅ 我會準時出席"
      }
    });
  }

  if (opts.needsIntake) {
    var intakeLink =
      MEDICAL_INTAKE_BASE_URL +
      "?name=" + encodeURIComponent(appt.name || "") +
      "&phone=" + encodeURIComponent(opts.normPhone || "");
    footerButtons.push({
      type: "button",
      style: "secondary",
      color: "#f3e3d9",
      height: "sm",
      action: {
        type: "uri",
        label: "📝 預填首次行前評估表",
        uri: intakeLink
      }
    });
  }

  if (opts.mapsUrl) {
    footerButtons.push({
      type: "button",
      style: "link",
      height: "sm",
      color: "#6c7858",
      action: {
        type: "uri",
        label: "🗺️ 工作室地圖導航",
        uri: opts.mapsUrl
      }
    });
  }

  return {
    type: "flex",
    altText: altText,
    contents: {
      type: "bubble",
      size: "mega",
      header: {
        type: "box",
        layout: "vertical",
        backgroundColor: "#192039",
        paddingAll: "20px",
        contents: [
          {
            type: "text",
            text: opts.kicker || "SMART RECOVERY",
            color: "#e3b5a1",
            size: "xxs",
            weight: "bold"
          },
          {
            type: "text",
            text: opts.heading || "智理運動恢復・預約提醒",
            color: "#ffffff",
            size: "md",
            weight: "bold",
            margin: "sm",
            wrap: true
          }
        ]
      },
      body: {
        type: "box",
        layout: "vertical",
        backgroundColor: "#faf9f6",
        paddingAll: "20px",
        spacing: "md",
        contents: [
          {
            type: "box",
            layout: "vertical",
            spacing: "sm",
            contents: detailRows
          },
          {
            type: "separator",
            margin: "md",
            color: "#e6e2d8"
          },
          {
            type: "text",
            text: "📍 抵達工作室現場後，請掃描櫃檯立牌完成 3 秒報到。如需調整時間請直接於此對話留言。",
            size: "xs",
            color: "#64748b",
            wrap: true,
            margin: "md"
          }
        ]
      },
      footer:
        footerButtons.length > 0
          ? {
              type: "box",
              layout: "vertical",
              backgroundColor: "#faf9f6",
              spacing: "sm",
              paddingAll: "16px",
              contents: footerButtons
            }
          : undefined
    }
  };
}

function buildFlexRow_(label, val) {
  return {
    type: "box",
    layout: "baseline",
    spacing: "sm",
    contents: [
      {
        type: "text",
        text: String(label),
        color: "#94a3b8",
        size: "xs",
        flex: 3
      },
      {
        type: "text",
        text: String(val || "-"),
        color: "#192039",
        size: "sm",
        weight: "bold",
        flex: 7,
        wrap: true
      }
    ]
  };
}

// ==========================================
// 🎫 0 額度自助查詢組裝（套票存摺 & 課後居家建議）
// ==========================================
function resolveSessionSummaryText_(idToken, customer) {
  if (!customer) return "";
  var ownRem = Number(customer.remainingSessions || 0);
  var ownTot = Number(customer.totalSessions || 0);
  if (ownRem > 0 || ownTot > 0) {
    return "剩餘 " + ownRem + " 堂";
  }
  if (customer.sharedPackageHolderPhone) {
    var holder = getFirestoreCustomer_(idToken, normalizePhone_(customer.sharedPackageHolderPhone));
    if (holder && Number(holder.remainingSessions || 0) > 0) {
      return "共用主卡 (" + (holder.name || holder.phone) + ") 剩 " + Number(holder.remainingSessions || 0) + " 堂";
    }
  }
  return "";
}

function buildCustomerSessionReply_(idToken, customer) {
  var ownRem = Number(customer.remainingSessions || 0);
  var ownTot = Number(customer.totalSessions || 0);
  var lines = ["🎫【智理運動恢復・您的套票堂數存摺】", ""];

  if (ownTot > 0 || ownRem > 0) {
    lines.push("👤 持卡貴賓：" + (customer.name || customer.phone));
    lines.push("✨ 目前剩餘：" + ownRem + " / " + ownTot + " 堂");
  } else if (customer.sharedPackageHolderPhone) {
    var holder = getFirestoreCustomer_(idToken, normalizePhone_(customer.sharedPackageHolderPhone));
    if (holder) {
      lines.push("👨‍👩‍👧 共用主卡人：" + (holder.name || holder.phone));
      lines.push("✨ 主卡目前剩餘：" + Number(holder.remainingSessions || 0) + " / " + Number(holder.totalSessions || 0) + " 堂");
    } else {
      lines.push("目前尚無啟用中的套票堂數紀錄。");
    }
  } else {
    lines.push("👤 " + (customer.name || "貴賓") + " 您好，目前尚無啟用中的套票堂數紀錄。");
  }

  lines.push("");
  lines.push("👉 點此開啟完整「數位運動恢復護照」（含歷次扣堂明細與預約查詢）：");
  lines.push(RECOVERY_DASHBOARD_URL);
  return lines.join("\n");
}

function buildCustomerHomeworkReply_(idToken, customer) {
  var latest = queryLatestCustomerHomework_(idToken, customer.phone || customer.id);
  if (!latest || !latest.homework) {
    return (
      "🌿 " + (customer.name || "貴賓") + " 您好，目前尚無已建檔的課後居家建議小卡。\n\n" +
      "完成服務後，顧問為您撰寫的專屬日常保養與發力建議都會自動同步至此！"
    );
  }
  return [
    "🌿【智理運動恢復・您的專屬課後建議】",
    "",
    "📅 服務日期：" + (latest.date || "-"),
    "🧑‍🏫 負責顧問：" + (latest.advisorName || "專屬顧問"),
    "",
    String(latest.homework).trim(),
    "",
    "💡 有任何動作發力或緊繃疑問，歡迎隨時在此留言給我們！"
  ].join("\n");
}

// ==========================================
// 📲 LINE Messaging API 輔助函式
// ==========================================
function hasValidLineConfig_() {
  return (
    LINE_CHANNEL_ACCESS_TOKEN &&
    LINE_CHANNEL_ACCESS_TOKEN.indexOf("請貼回") === -1 &&
    LINE_USER_ID &&
    LINE_USER_ID.indexOf("請貼回") === -1
  );
}

function replyLineMessages_(replyToken, messagesArray) {
  if (!LINE_CHANNEL_ACCESS_TOKEN || LINE_CHANNEL_ACCESS_TOKEN.indexOf("請貼回") !== -1) return false;
  var res = UrlFetchApp.fetch("https://api.line.me/v2/bot/message/reply", {
    method: "post",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + LINE_CHANNEL_ACCESS_TOKEN
    },
    payload: JSON.stringify({
      replyToken: replyToken,
      messages: messagesArray
    }),
    muteHttpExceptions: true
  });
  return res.getResponseCode() >= 200 && res.getResponseCode() < 300;
}

function replyLineMessage_(replyToken, text) {
  return replyLineMessages_(replyToken, [{ type: "text", text: text }]);
}

function pushLineMessages_(toUserId, messagesArray) {
  if (!LINE_CHANNEL_ACCESS_TOKEN || LINE_CHANNEL_ACCESS_TOKEN.indexOf("請貼回") !== -1 || !toUserId) return false;
  var res = UrlFetchApp.fetch("https://api.line.me/v2/bot/message/push", {
    method: "post",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + LINE_CHANNEL_ACCESS_TOKEN
    },
    payload: JSON.stringify({
      to: toUserId,
      messages: messagesArray
    }),
    muteHttpExceptions: true
  });
  return res.getResponseCode() >= 200 && res.getResponseCode() < 300;
}

function pushLineMessage_(toUserId, text) {
  return pushLineMessages_(toUserId, [{ type: "text", text: text }]);
}

function getLineRemainingQuota_() {
  try {
    if (!LINE_CHANNEL_ACCESS_TOKEN || LINE_CHANNEL_ACCESS_TOKEN.indexOf("請貼回") !== -1) {
      return { remaining: 0, limit: 200, used: 0 };
    }
    var headers = { Authorization: "Bearer " + LINE_CHANNEL_ACCESS_TOKEN };
    var qRes = UrlFetchApp.fetch("https://api.line.me/v2/bot/message/quota", { headers: headers, muteHttpExceptions: true });
    var cRes = UrlFetchApp.fetch("https://api.line.me/v2/bot/message/quota/consumption", { headers: headers, muteHttpExceptions: true });
    var qJson = JSON.parse(qRes.getContentText() || "{}");
    var cJson = JSON.parse(cRes.getContentText() || "{}");
    if (qJson.type === "limited" && typeof qJson.value === "number") {
      var used = Number(cJson.totalUsage || 0);
      return { remaining: Math.max(0, qJson.value - used), limit: qJson.value, used: used };
    }
    return { remaining: null, limit: null, used: Number(cJson.totalUsage || 0) };
  } catch (err) {
    return { remaining: null, limit: null, used: 0 };
  }
}

function buildClientReminderText_(appt, tomorrowStr, weekday, normPhone, needsIntake) {
  var lines = [
    "🌿【智理運動恢復・明日預約提醒】",
    "",
    (appt.name || "貴賓") + " 您好！提醒您明天在智理運動恢復的預約：",
    "📅 日期：" + tomorrowStr + " (週" + weekday + ")",
    "⏰ 時間：" + (appt.exactDisplayTime || appt.gasTime || "請見預約紀錄"),
    "✨ 項目：" + (appt.serviceType || "運動恢復調理")
  ];
  if (appt.advisorName && appt.advisorName !== "不指定顧問") {
    lines.push("🧑‍🏫 顧問：" + appt.advisorName);
  }
  if (needsIntake) {
    var link =
      MEDICAL_INTAKE_BASE_URL +
      "?name=" + encodeURIComponent(appt.name || "") +
      "&phone=" + encodeURIComponent(normPhone || "");
    lines.push("");
    lines.push("📝 首次來訪可先線上預填行前評估與服務同意書（現場免等待）：");
    lines.push(link);
  }
  lines.push("");
  lines.push("📍 明日抵達工作室現場後，請掃描櫃檯立牌完成到店報到。");
  lines.push("若需調整時間，請直接回覆此官方 LINE 通知我們，期待與您見面！");
  return lines.join("\n");
}

function notifyBossDailySummary_(idToken, studioCfg, tomorrowStr, weekday, sentList, manualList, remainingQuota) {
  var lines = [
    "📅【智理運動恢復・明日預約提醒回報】" + tomorrowStr + " (週" + weekday + ")",
    "",
    "✅ 已自動 LINE OA 黑金卡推播：" + sentList.length + " 位",
    "⚠️ 需手動提醒：" + manualList.length + " 位"
  ];
  if (remainingQuota !== null) {
    lines.push("📊 本月 LINE 免費推播剩餘約：" + remainingQuota + " 則");
  }

  if (manualList.length > 0) {
    lines.push("");
    lines.push("👇 以下貴賓請至後台「明日預約提醒卡片」一鍵複製提醒：");
    for (var i = 0; i < manualList.length; i++) {
      var item = manualList[i];
      lines.push(
        "• " + (item.appt.exactDisplayTime || item.appt.gasTime || "") +
        "｜" + item.appt.name + "（" + (item.appt.phone || "無電話") + "）— " + item.reason
      );
    }
    lines.push("");
    lines.push("🔗 開啟預約戰情室：" + RECOVERY_DASHBOARD_URL);
  }

  if (sentList.length > 0) {
    lines.push("");
    lines.push("💚 已自動推播名單（後台已自動標記）：");
    for (var j = 0; j < sentList.length; j++) {
      lines.push("• " + (sentList[j].exactDisplayTime || sentList[j].gasTime || "") + "｜" + sentList[j].name);
    }
  }

  var body = lines.join("\n");

  sendInternalFreeChannelsOnly_(studioCfg, body);

  if (BOSS_NOTIFY_EMAIL) {
    try {
      var subject =
        manualList.length > 0
          ? "[智理提醒] 明日 " + tomorrowStr + " 有 " + manualList.length + " 位需手動提醒（已自動推播 " + sentList.length + " 位）"
          : "[智理提醒] 明日 " + tomorrowStr + " 共 " + sentList.length + " 位已全數自動推播黑金卡 ✅";
      MailApp.sendEmail(BOSS_NOTIFY_EMAIL, subject, body);
    } catch (mailErr) {
      console.log("Gmail 摘要寄送失敗：" + mailErr);
    }
  }

  if (BOSS_DAILY_SUMMARY_USE_LINE && manualList.length > 0 && hasValidLineConfig_()) {
    pushLineMessage_(LINE_USER_ID, body);
  }
}

// ==========================================
// 🔥 Firebase Firestore REST API 輔助函式
// ==========================================
function getFirebaseAnonToken_() {
  try {
    var cache = CacheService.getScriptCache();
    var cached = cache.get("sr_fb_anon_token");
    if (cached) return cached;

    var res = UrlFetchApp.fetch(
      "https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=" + FIREBASE_WEB_API_KEY,
      {
        method: "post",
        contentType: "application/json",
        payload: JSON.stringify({ returnSecureToken: true }),
        muteHttpExceptions: true
      }
    );
    var json = JSON.parse(res.getContentText() || "{}");
    var token = json.idToken || "";
    if (token) {
      cache.put("sr_fb_anon_token", token, 2700); // 快取 45 分鐘減少重複驗證
    }
    return token;
  } catch (err) {
    console.log("Firebase 匿名驗證失敗：" + err);
    return "";
  }
}

function firestoreBaseUrl_() {
  return "https://firestore.googleapis.com/v1/projects/" + FIREBASE_PROJECT_ID + "/databases/(default)/documents";
}

function fromFsValue_(v) {
  if (!v) return "";
  if (v.stringValue !== undefined) return v.stringValue;
  if (v.booleanValue !== undefined) return v.booleanValue;
  if (v.integerValue !== undefined) return Number(v.integerValue);
  if (v.doubleValue !== undefined) return Number(v.doubleValue);
  return "";
}

function parseFsDoc_(docObj) {
  var nameParts = String(docObj.name || "").split("/");
  var out = { id: nameParts[nameParts.length - 1] || "" };
  var fields = docObj.fields || {};
  for (var k in fields) {
    if (Object.prototype.hasOwnProperty.call(fields, k)) {
      out[k] = fromFsValue_(fields[k]);
    }
  }
  return out;
}

function getFirestoreStudioConfig_(idToken) {
  var cfg = {};
  try {
    var res = UrlFetchApp.fetch(firestoreBaseUrl_() + "/settings/studioConfig", {
      headers: { Authorization: "Bearer " + idToken },
      muteHttpExceptions: true
    });
    if (res.getResponseCode() === 200) {
      cfg = parseFsDoc_(JSON.parse(res.getContentText()));
    }
  } catch (err) {
    // ignore public config read error
  }
  try {
    var privRes = UrlFetchApp.fetch(firestoreBaseUrl_() + "/settings/notificationConfig", {
      headers: { Authorization: "Bearer " + idToken },
      muteHttpExceptions: true
    });
    if (privRes.getResponseCode() === 200) {
      var privCfg = parseFsDoc_(JSON.parse(privRes.getContentText()));
      for (var k in privCfg) {
        if (Object.prototype.hasOwnProperty.call(privCfg, k) && k !== "id") {
          cfg[k] = privCfg[k];
        }
      }
    }
  } catch (err) {
    // ignore private config read error (falls back to studioConfig)
  }
  return cfg;
}

function getAdvisorEmailFromFirestore_(idToken, advisorId) {
  try {
    var res = UrlFetchApp.fetch(firestoreBaseUrl_() + "/users/" + encodeURIComponent(advisorId), {
      headers: { Authorization: "Bearer " + idToken },
      muteHttpExceptions: true
    });
    if (res.getResponseCode() !== 200) return "";
    var u = parseFsDoc_(JSON.parse(res.getContentText()));
    return String(u.notifyEmail || u.calendarId || "").trim();
  } catch (err) {
    return "";
  }
}

function resolveAdvisorCalendarId_(idToken, advisorId, providedCalId, cache) {
  var direct = String(providedCalId || "").trim();
  if (direct) return direct;
  var cleanId = String(advisorId || "").trim();
  if (!idToken || !cleanId || cleanId === "any") return "";
  if (cache && Object.prototype.hasOwnProperty.call(cache, cleanId)) {
    return cache[cleanId];
  }
  try {
    var res = UrlFetchApp.fetch(firestoreBaseUrl_() + "/users/" + encodeURIComponent(cleanId), {
      headers: { Authorization: "Bearer " + idToken },
      muteHttpExceptions: true
    });
    var calId = "";
    if (res.getResponseCode() === 200) {
      var u = parseFsDoc_(JSON.parse(res.getContentText()));
      calId = String(u.calendarId || "").trim();
    }
    if (cache) cache[cleanId] = calId;
    return calId;
  } catch (err) {
    if (cache) cache[cleanId] = "";
    return "";
  }
}

function queryWaitingWaitlistByDate_(idToken, targetDate) {
  try {
    var res = UrlFetchApp.fetch(firestoreBaseUrl_() + ":runQuery", {
      method: "post",
      contentType: "application/json",
      headers: { Authorization: "Bearer " + idToken },
      payload: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: "waitlist" }],
          where: {
            fieldFilter: {
              field: { fieldPath: "date" },
              op: "EQUAL",
              value: { stringValue: String(targetDate || "") }
            }
          }
        }
      }),
      muteHttpExceptions: true
    });
    var rows = JSON.parse(res.getContentText() || "[]");
    var list = [];
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].document) {
        var docObj = parseFsDoc_(rows[i].document);
        if (docObj.status === "waiting") list.push(docObj);
      }
    }
    return list;
  } catch (err) {
    console.log("查詢候補名單失敗：" + err);
    return [];
  }
}

function cleanupExpiredSsoTokens_(idToken) {
  if (!idToken) return;
  try {
    var res = UrlFetchApp.fetch(firestoreBaseUrl_() + "/sso_tokens?pageSize=100", {
      headers: { Authorization: "Bearer " + idToken },
      muteHttpExceptions: true
    });
    if (res.getResponseCode() !== 200) return;
    var body = JSON.parse(res.getContentText() || "{}");
    var docs = Array.isArray(body.documents) ? body.documents : [];
    var cutoff = Date.now() - 60 * 60 * 1000;
    var deleted = 0;
    for (var i = 0; i < docs.length && deleted < 50; i++) {
      var parsed = parseFsDoc_(docs[i]);
      var expiresAt = Number(parsed.expiresAt || 0);
      if (expiresAt > 0 && expiresAt < cutoff && docs[i].name) {
        var delUrl = "https://firestore.googleapis.com/v1/" + docs[i].name;
        UrlFetchApp.fetch(delUrl, {
          method: "delete",
          headers: { Authorization: "Bearer " + idToken },
          muteHttpExceptions: true
        });
        deleted++;
      }
    }
    if (deleted > 0) console.log("已清理過期 sso_tokens：" + deleted + " 筆");
  } catch (err) {
    console.log("清理過期 sso_tokens 略過：" + err);
  }
}

function getFirestoreCustomer_(idToken, normPhone) {
  try {
    var res = UrlFetchApp.fetch(firestoreBaseUrl_() + "/customers/" + encodeURIComponent(normPhone), {
      headers: { Authorization: "Bearer " + idToken },
      muteHttpExceptions: true
    });
    if (res.getResponseCode() !== 200) return null;
    return parseFsDoc_(JSON.parse(res.getContentText()));
  } catch (err) {
    return null;
  }
}

function bindCustomerLineUser_(idToken, cleanPhone, lineUserId) {
  try {
    var nowIso = new Date().toISOString();
    var existing = getFirestoreCustomer_(idToken, cleanPhone);
    var resolvedName = existing && existing.name ? String(existing.name).trim() : cleanPhone;

    var fields = {
      phone: { stringValue: cleanPhone },
      lineUserId: { stringValue: lineUserId },
      lineBoundAt: { stringValue: nowIso }
    };
    var maskParams = [
      "updateMask.fieldPaths=phone",
      "updateMask.fieldPaths=lineUserId",
      "updateMask.fieldPaths=lineBoundAt"
    ];

    if (!existing || !existing.name || existing.name === cleanPhone) {
      try {
        var appts = queryUpcomingAppointmentsByPhone_(idToken, cleanPhone, "2020-01-01");
        if (appts && appts.length > 0 && appts[appts.length - 1].name) {
          resolvedName = String(appts[appts.length - 1].name).trim();
        }
      } catch (e) {}
      fields.name = { stringValue: resolvedName };
      maskParams.push("updateMask.fieldPaths=name");
    }

    var url = firestoreBaseUrl_() + "/customers/" + encodeURIComponent(cleanPhone) + "?" + maskParams.join("&");
    var res = UrlFetchApp.fetch(url, {
      method: "patch",
      contentType: "application/json",
      headers: { Authorization: "Bearer " + idToken },
      payload: JSON.stringify({ fields: fields }),
      muteHttpExceptions: true
    });
    return {
      ok: res.getResponseCode() >= 200 && res.getResponseCode() < 300,
      name: resolvedName
    };
  } catch (err) {
    console.log("寫入 LINE 綁定失敗：" + err);
    return { ok: false, name: cleanPhone };
  }
}

function findCustomerByLineUserId_(idToken, lineUserId) {
  try {
    var res = UrlFetchApp.fetch(firestoreBaseUrl_() + ":runQuery", {
      method: "post",
      contentType: "application/json",
      headers: { Authorization: "Bearer " + idToken },
      payload: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: "customers" }],
          where: {
            fieldFilter: {
              field: { fieldPath: "lineUserId" },
              op: "EQUAL",
              value: { stringValue: lineUserId }
            }
          },
          limit: 1
        }
      }),
      muteHttpExceptions: true
    });
    var rows = JSON.parse(res.getContentText() || "[]");
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].document) return parseFsDoc_(rows[i].document);
    }
    return null;
  } catch (err) {
    return null;
  }
}

function queryLatestCustomerHomework_(idToken, cleanPhone) {
  try {
    var res = UrlFetchApp.fetch(firestoreBaseUrl_() + ":runQuery", {
      method: "post",
      contentType: "application/json",
      headers: { Authorization: "Bearer " + idToken },
      payload: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: "medical_records" }],
          where: {
            fieldFilter: {
              field: { fieldPath: "phone" },
              op: "EQUAL",
              value: { stringValue: normalizePhone_(cleanPhone) }
            }
          }
        }
      }),
      muteHttpExceptions: true
    });
    var rows = JSON.parse(res.getContentText() || "[]");
    var list = [];
    for (var i = 0; i < rows.length; i++) {
      if (!rows[i].document) continue;
      var rec = parseFsDoc_(rows[i].document);
      if (rec.homework && String(rec.homework).trim() !== "") {
        list.push(rec);
      }
    }
    list.sort(function (a, b) {
      return String(b.date || "").localeCompare(String(a.date || ""));
    });
    return list.length > 0 ? list[0] : null;
  } catch (err) {
    return null;
  }
}

function queryFirestoreAppointmentsByDate_(idToken, targetDate) {
  try {
    var res = UrlFetchApp.fetch(firestoreBaseUrl_() + ":runQuery", {
      method: "post",
      contentType: "application/json",
      headers: { Authorization: "Bearer " + idToken },
      payload: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: "appointments" }],
          where: {
            fieldFilter: {
              field: { fieldPath: "date" },
              op: "EQUAL",
              value: { stringValue: targetDate }
            }
          }
        }
      }),
      muteHttpExceptions: true
    });
    var rows = JSON.parse(res.getContentText() || "[]");
    var list = [];
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].document) list.push(parseFsDoc_(rows[i].document));
    }
    return list;
  } catch (err) {
    console.log("查詢明日預約失敗：" + err);
    return [];
  }
}

function queryUpcomingAppointmentsByPhone_(idToken, cleanPhone, todayStr) {
  try {
    var res = UrlFetchApp.fetch(firestoreBaseUrl_() + ":runQuery", {
      method: "post",
      contentType: "application/json",
      headers: { Authorization: "Bearer " + idToken },
      payload: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: "appointments" }],
          where: {
            fieldFilter: {
              field: { fieldPath: "date" },
              op: "GREATER_THAN_OR_EQUAL",
              value: { stringValue: todayStr }
            }
          }
        }
      }),
      muteHttpExceptions: true
    });
    var rows = JSON.parse(res.getContentText() || "[]");
    var list = [];
    for (var i = 0; i < rows.length; i++) {
      if (!rows[i].document) continue;
      var appt = parseFsDoc_(rows[i].document);
      if (normalizePhone_(appt.phone) === cleanPhone && appt.status !== "已取消" && appt.status !== "已完成") {
        list.push(appt);
      }
    }
    list.sort(function (a, b) {
      return (String(a.date) + " " + String(a.exactDisplayTime || "")).localeCompare(
        String(b.date) + " " + String(b.exactDisplayTime || "")
      );
    });
    return list;
  } catch (err) {
    return [];
  }
}

function patchFirestoreAppointmentReminded_(idToken, apptId, nowIso, remindedBy) {
  try {
    var url =
      firestoreBaseUrl_() +
      "/appointments/" +
      encodeURIComponent(apptId) +
      "?updateMask.fieldPaths=isReminded&updateMask.fieldPaths=remindedAt&updateMask.fieldPaths=remindedBy";
    UrlFetchApp.fetch(url, {
      method: "patch",
      contentType: "application/json",
      headers: { Authorization: "Bearer " + idToken },
      payload: JSON.stringify({
        fields: {
          isReminded: { booleanValue: true },
          remindedAt: { stringValue: nowIso },
          remindedBy: { stringValue: remindedBy }
        }
      }),
      muteHttpExceptions: true
    });
  } catch (err) {
    console.log("更新 isReminded 狀態失敗：" + err);
  }
}

function patchFirestoreAppointmentConfirmed_(idToken, apptId, nowIso) {
  try {
    var url =
      firestoreBaseUrl_() +
      "/appointments/" +
      encodeURIComponent(apptId) +
      "?updateMask.fieldPaths=clientConfirmed&updateMask.fieldPaths=clientConfirmedAt";
    UrlFetchApp.fetch(url, {
      method: "patch",
      contentType: "application/json",
      headers: { Authorization: "Bearer " + idToken },
      payload: JSON.stringify({
        fields: {
          clientConfirmed: { booleanValue: true },
          clientConfirmedAt: { stringValue: nowIso }
        }
      }),
      muteHttpExceptions: true
    });
  } catch (err) {
    console.log("更新 clientConfirmed 狀態失敗：" + err);
  }
}

// ==========================================
// 📅 日曆、試算表與字串輔助函式
// ==========================================
function parseQueryString_(qs) {
  var out = {};
  var parts = String(qs || "").split("&");
  for (var i = 0; i < parts.length; i++) {
    var kv = parts[i].split("=");
    if (kv[0]) {
      out[decodeURIComponent(kv[0])] = kv[1] ? decodeURIComponent(kv[1]) : "";
    }
  }
  return out;
}

function normalizePhone_(raw) {
  return String(raw || "").trim().replace(/[\s\-()]/g, "");
}

function isFirstTimeService_(serviceText) {
  var s = String(serviceText || "");
  return s.indexOf("首次") !== -1 || s.indexOf("初次預約") !== -1;
}

function resolveTargetCalendar_(calendarId) {
  var cleanId = String(calendarId || "").trim();
  if (cleanId) {
    try {
      var empCal = CalendarApp.getCalendarById(cleanId);
      if (empCal) return empCal;
    } catch (err) {
      console.log("無法存取指定員工日曆 (" + cleanId + ")，改用工作室日曆：" + err);
    }
  }

  var namedCals = CalendarApp.getCalendarsByName(DEFAULT_CALENDAR_NAME);
  if (namedCals && namedCals.length > 0) return namedCals[0];

  try {
    var studioCal = CalendarApp.getCalendarById(STUDIO_CALENDAR_EMAIL);
    if (studioCal) return studioCal;
  } catch (err) {}

  return CalendarApp.getDefaultCalendar();
}

function parseTimeRange_(dateStr, timeStr) {
  var cleanDate = String(dateStr || "").trim();
  var normalized = String(timeStr || "").trim().replace(/[～~—–]/g, "-");
  var match = normalized.match(/(\d{1,2}:\d{2})(?:\s*-\s*(\d{1,2}:\d{2}))?/);

  var pad = function (clock) {
    var parts = clock.split(":");
    return ("0" + parts[0]).slice(-2) + ":" + ("0" + parts[1]).slice(-2);
  };

  var DAY_MS = 24 * 60 * 60 * 1000;
  var startClock = match ? pad(match[1]) : "09:00";
  var startHour = Number(startClock.split(":")[0]);
  var startTime = new Date(cleanDate + "T" + startClock + ":00" + TIMEZONE_OFFSET);
  if (startHour < 6) {
    startTime = new Date(startTime.getTime() + DAY_MS);
  }

  var endTime;
  if (match && match[2]) {
    var endClock = pad(match[2]);
    var endHour = Number(endClock.split(":")[0]);
    endTime = new Date(cleanDate + "T" + endClock + ":00" + TIMEZONE_OFFSET);
    if (endHour < 6) {
      endTime = new Date(endTime.getTime() + DAY_MS);
    }
    if (endTime.getTime() <= startTime.getTime()) {
      endTime = new Date(endTime.getTime() + DAY_MS);
    }
  } else {
    endTime = new Date(startTime.getTime() + 60 * 60 * 1000);
  }

  return { startTime: startTime, endTime: endTime };
}

function createCalendarEvent_(params) {
  try {
    var targetCalendar = resolveTargetCalendar_(params.calendarId);
    var range = parseTimeRange_(params.date, params.time);
    var isFirstTime = isFirstTimeService_(params.service);
    var targetTitle = "[預約] " + params.name + " - " + (params.service || "預約服務");

    var descLines = [
      "📞 客戶電話：" + (params.phone || "未提供"),
      "📝 客戶需求：" + (params.needs || "無"),
      params.advisorName ? "🧑‍🏫 負責顧問：" + params.advisorName : "",
      params.intakeUrl ? "📋 首次行前評估表：" + params.intakeUrl : "",
      "",
      "💡 記得提前準備專屬空間喔！",
      params.appointmentId ? "[APPT_ID:" + params.appointmentId + "]" : ""
    ].filter(function (line, idx) {
      return line !== "" || idx === 4;
    });

    var newEvent = targetCalendar.createEvent(targetTitle, range.startTime, range.endTime, {
      description: descLines.join("\n"),
      location: "智理運動恢復"
    });

    if (params.appointmentId) {
      try {
        newEvent.setTag("appointmentId", String(params.appointmentId));
      } catch (tagErr) {}
    }

    newEvent.setColor(isFirstTime ? CalendarApp.EventColor.YELLOW : CalendarApp.EventColor.PALE_BLUE);
    newEvent.removeAllReminders();
    newEvent.addPopupReminder(1440);
    newEvent.addPopupReminder(30);

    if (targetCalendar.getId() !== STUDIO_CALENDAR_EMAIL) {
      try {
        newEvent.addGuest(STUDIO_CALENDAR_EMAIL);
      } catch (guestErr) {}
    }
  } catch (calError) {
    console.log("日曆寫入失敗：" + calError);
  }
}

function deleteCalendarEvent_(opts) {
  try {
    var dateStr = String(opts.date || "").trim();
    if (!dateStr) return;

    var startOfDay = new Date(dateStr + "T00:00:00" + TIMEZONE_OFFSET);
    var endOfDay = new Date(dateStr + "T23:59:59" + TIMEZONE_OFFSET);
    var apptId = String(opts.appointmentId || "").trim();
    var name = String(opts.name || "").trim();

    var calendars = [];
    var seenIds = {};
    var addCal = function (cal) {
      if (cal && !seenIds[cal.getId()]) {
        seenIds[cal.getId()] = true;
        calendars.push(cal);
      }
    };

    if (opts.calendarId) {
      try {
        addCal(CalendarApp.getCalendarById(String(opts.calendarId).trim()));
      } catch (e) {}
    }
    var namedCals = CalendarApp.getCalendarsByName(DEFAULT_CALENDAR_NAME);
    if (namedCals && namedCals.length > 0) addCal(namedCals[0]);
    try {
      addCal(CalendarApp.getCalendarById(STUDIO_CALENDAR_EMAIL));
    } catch (e) {}
    addCal(CalendarApp.getDefaultCalendar());

    var deleted = false;
    if (apptId) {
      for (var c = 0; c < calendars.length; c++) {
        var events = calendars[c].getEvents(startOfDay, endOfDay);
        for (var i = 0; i < events.length; i++) {
          var ev = events[i];
          var tagId = "";
          try {
            tagId = String(ev.getTag("appointmentId") || "");
          } catch (e) {}
          var desc = String(ev.getDescription() || "");

          if (tagId === apptId || desc.indexOf("[APPT_ID:" + apptId + "]") !== -1) {
            ev.deleteEvent();
            deleted = true;
          }
        }
      }
    }

    if (!deleted && name) {
      for (var c2 = 0; c2 < calendars.length; c2++) {
        var events2 = calendars[c2].getEvents(startOfDay, endOfDay);
        for (var j = 0; j < events2.length; j++) {
          if (events2[j].getTitle().indexOf(name) !== -1) {
            events2[j].deleteEvent();
            break;
          }
        }
      }
    }
  } catch (calCancelError) {
    console.log("日曆刪除失敗：" + calCancelError);
  }
}

function appendSheetRow_(sheet, params) {
  try {
    sheet.appendRow([
      "",
      new Date(),
      params.date,
      params.time,
      params.name,
      params.phone || "",
      params.service || "",
      params.needs || ""
    ]);
  } catch (sheetError) {
    console.log("寫入表格失敗：" + sheetError);
  }
}

function deleteSheetRow_(sheet, targetDate, targetName) {
  try {
    var data = sheet.getDataRange().getValues();
    for (var r = data.length - 1; r >= 1; r--) {
      var rowDateObj = data[r][2];
      var rowName = data[r][4];

      var rowDateStr = "";
      if (rowDateObj instanceof Date) {
        var y = rowDateObj.getFullYear();
        var m = ("0" + (rowDateObj.getMonth() + 1)).slice(-2);
        var d = ("0" + rowDateObj.getDate()).slice(-2);
        rowDateStr = y + "-" + m + "-" + d;
      } else {
        rowDateStr = String(rowDateObj).trim();
      }

      if (rowDateStr === targetDate && rowName === targetName) {
        sheet.deleteRow(r + 1);
        break;
      }
    }
  } catch (sheetCancelError) {
    console.log("表格刪除失敗：" + sheetCancelError);
  }
}
