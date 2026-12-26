/**
 * 智理運動恢復 (Smart Recovery) — LINE OA 綁定 + 每日 13:30 預約前一日自動提醒 + Google 日曆與試算表整合腳本
 *
 * 【零月租・省額度設計】
 * 1. 0 AI Token：完全跑在 Google Apps Script 雲端排程，不消耗任何 AI 額度。
 * 2. 0 LINE 額度綁定：客戶加好友與綁定手機號碼走 LINE Reply API（無限則免費）。
 * 3. 每月 200 則免費推播全留給客人：老闆每日名單通知預設走免費 Gmail，不浪費 LINE 推播額度；
 *    月底若剛好滿 200 則會自動停止推播並把名單列在後台「明日預約提醒卡片」讓您免費 1 對 1 貼上。
 *
 * 【部署／更新步驟】
 * 1. 開啟您原本的 Google Apps Script 專案，完整覆蓋貼入 Code.gs。
 * 2. 填回下方 LINE_CHANNEL_ACCESS_TOKEN 與 LINE_USER_ID 後按 Ctrl+S 儲存。
 * 3. 右上角「部署 → 管理部署作業 → 編輯 (鉛筆) → 版本選『建立新版本』→ 部署」。
 * 4. 在上方函式下拉選單選取「setupDailyReminderTrigger」並按「執行」一次，
 *    完成授權後即啟用「每日 13:30（台灣時間）自動檢查並發送明日預約提醒」。
 * 5. 到 LINE Official Account Manager / LINE Developers 將 Messaging API Webhook URL
 *    填入這支 Web App 的網址並開啟「Use webhook」，客戶傳「綁定 09xxxxxxxx」或手機號碼即自動完成綁定！
 */

// ==========================================
// ⚙️ 基本設定
// ==========================================
var MASTER_SHEET_ID = "1jwZI4QUyVBS7x877B1dMsZurw40NfX85hQ4t7ZTEJnY";
var DEFAULT_CALENDAR_NAME = "智理運動恢復";
var STUDIO_CALENDAR_EMAIL = "smartrecovery.studio@gmail.com";
var TIMEZONE_OFFSET = "+08:00";
var TIMEZONE_NAME = "Asia/Taipei";

// Firebase 專案設定（與智理三系統共用，用於讀寫客戶 LINE 綁定與預約提醒狀態）
var FIREBASE_PROJECT_ID = "smart-recovery-9ec63";
var FIREBASE_WEB_API_KEY = "AIzaSyB86wjSD0jdCPeOY_7XJBCU9_tWzpbdGFk";
var MEDICAL_INTAKE_BASE_URL = "https://smart-recovery-chart.vercel.app/intake";
var RECOVERY_DASHBOARD_URL = "https://smart-recovery-studio.vercel.app";

// ⚠️ 請貼回您原本腳本中的 LINE 官方帳號 Messaging API 權杖與老闆 User ID
var LINE_CHANNEL_ACCESS_TOKEN = "請貼回您原本的_LINE_CHANNEL_ACCESS_TOKEN";
var LINE_USER_ID = "請貼回您原本的_LINE_USER_ID";

// 省額度開關（免費版 200 則建議維持預設值）
var BOSS_NOTIFY_EMAIL = "teddy99995@gmail.com"; // 每日 13:30 提醒摘要寄到此 Gmail（完全免費 0 額度）
var BOSS_DAILY_SUMMARY_USE_LINE = false;        // 設 false 把每月 200 則免費額度全部留給客戶

// ==========================================
// 🚀 入口：同時接收「LINE OA Webhook」與「智理系統 Webhook」
// ==========================================
function doPost(e) {
  try {
    var rawBody = e && e.postData && e.postData.contents ? e.postData.contents : "{}";
    var params = JSON.parse(rawBody);

    // 1️⃣ 若包含 events 陣列，代表來自 LINE Official Account Webhook
    if (params && Array.isArray(params.events)) {
      handleLineWebhookEvents_(params.events);
      return ContentService.createTextOutput("OK");
    }

    // 2️⃣ 否則為智理預約系統／收銀匯出呼叫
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

  console.log("✅ 已成功建立每日 13:30 (Asia/Taipei) 自動明日預約提醒排程！");
}

// ==========================================
// 🔔 每日 13:30 自動執行：推播明日預約提醒給已綁定 LINE 的客戶
// ==========================================
function sendTomorrowReminders() {
  var now = new Date();
  var tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  var tomorrowStr = Utilities.formatDate(tomorrow, TIMEZONE_NAME, "yyyy-MM-dd");
  var weekdayMap = ["日", "一", "二", "三", "四", "五", "六"];
  var tomorrowWeekday = weekdayMap[Number(Utilities.formatDate(tomorrow, TIMEZONE_NAME, "u")) % 7];

  var idToken = getFirebaseAnonToken_();
  if (!idToken) {
    console.log("無法取得 Firebase 驗證權杖，略過本次提醒。");
    return;
  }

  var appts = queryFirestoreAppointmentsByDate_(idToken, tomorrowStr);
  var pending = [];
  for (var i = 0; i < appts.length; i++) {
    var a = appts[i];
    if (a.status === "已取消" || a.status === "已完成" || a.isReminded === true) continue;
    pending.push(a);
  }

  // 明天沒有待提醒預約 → 0 消耗直接結束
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
    var needsIntake = isFirstTime && !(customer && customer.signature);
    var msgText = buildClientReminderText_(appt, tomorrowStr, tomorrowWeekday, normPhone, needsIntake);

    var pushOk = pushLineMessage_(lineUid, msgText);
    if (pushOk) {
      if (remainingQuota !== null) remainingQuota--;
      patchFirestoreAppointmentReminded_(idToken, appt.id, nowIso, "LINE OA 自動推播");
      sentList.push(appt);
    } else {
      manualList.push({ appt: appt, reason: "推播失敗（可能已封鎖或額度不足）" });
    }
  }

  // 免費 Gmail 寄送今日 13:30 執行摘要給老闆（不花任何 LINE 推播額度！）
  notifyBossDailySummary_(tomorrowStr, tomorrowWeekday, sentList, manualList, remainingQuota);
}

// ==========================================
// 💬 處理 LINE OA Webhook（客戶加好友 & 傳手機綁定，全程走免費 Reply API）
// ==========================================
function handleLineWebhookEvents_(events) {
  for (var i = 0; i < events.length; i++) {
    var ev = events[i];
    var replyToken = ev.replyToken;
    var sourceUserId = ev.source && ev.source.userId ? String(ev.source.userId) : "";
    if (!replyToken || !sourceUserId) continue;

    // 新加入好友自動歡迎與引導綁定（0 額度）
    if (ev.type === "follow") {
      replyLineMessage_(
        replyToken,
        "🌿 歡迎加入【智理運動恢復 Smart Recovery】官方帳號！\n\n" +
          "🔔 如需開啟「預約前一日 13:30 自動提醒」，請直接回覆您的 10 碼手機號碼（例如：綁定 0912345678）即可 3 秒完成綁定。\n\n" +
          "有任何預約或運動恢復相關問題，也歡迎直接傳訊息聯繫我們！"
      );
      continue;
    }

    if (ev.type === "message" && ev.message && ev.message.type === "text") {
      var rawText = String(ev.message.text || "").trim();
      var compactText = rawText.replace(/[\s\-()]/g, "");

      // 偵測綁定指令：「綁定 0912345678」或純輸入 10 碼手機「0912345678」
      var phoneMatch = compactText.match(/09\d{8}/);
      var isExplicitBind = rawText.indexOf("綁定") !== -1 || rawText.indexOf("提醒") !== -1;
      var isPurePhoneOnly = /^09\d{8}$/.test(compactText);

      if (phoneMatch && (isExplicitBind || isPurePhoneOnly) && rawText.length <= 30) {
        var cleanPhone = phoneMatch[0];
        var idToken = getFirebaseAnonToken_();
        if (idToken) {
          var saved = bindCustomerLineUser_(idToken, cleanPhone, sourceUserId);
          if (saved) {
            replyLineMessage_(
              replyToken,
              "✅ 官方 LINE 綁定完成！\n\n" +
                "📱 綁定號碼：" + cleanPhone + "\n" +
                "🔔 未來每次預約前一日下午 13:30，系統將自動發送預約提醒給您。\n\n" +
                "📍 貼心提醒：預約當日抵達工作室現場後，請掃描櫃檯立牌完成到店報到，期待與您見面！🌿"
            );
          } else {
            replyLineMessage_(replyToken, "⚠️ 綁定暫時忙碌中，請稍後再試一次，或直接告知顧問協助處理。");
          }
        }
        continue;
      }

      // 查詢「我的預約」（0 額度）
      if (rawText === "我的預約" || rawText === "查詢預約") {
        var token2 = getFirebaseAnonToken_();
        if (token2) {
          var boundCust = findCustomerByLineUserId_(token2, sourceUserId);
          if (!boundCust) {
            replyLineMessage_(
              replyToken,
              "您尚未綁定手機號碼喔！請直接輸入「綁定 您的手機號碼」（例如：綁定 0912345678）即可開啟查詢與自動提醒。"
            );
          } else {
            var todayStr = Utilities.formatDate(new Date(), TIMEZONE_NAME, "yyyy-MM-dd");
            var upcoming = queryUpcomingAppointmentsByPhone_(token2, boundCust.phone, todayStr);
            if (upcoming.length === 0) {
              replyLineMessage_(
                replyToken,
                "👤 " + (boundCust.name || "貴賓") + " 您好，目前尚無接下來的有效預約紀錄。\n\n如需預約請前往：\n" + RECOVERY_DASHBOARD_URL
              );
            } else {
              var lines = ["📅 " + (boundCust.name || "貴賓") + " 您好，您接下來的預約如下：\n"];
              for (var k = 0; k < Math.min(upcoming.length, 5); k++) {
                var u = upcoming[k];
                lines.push("• " + u.date + " " + (u.exactDisplayTime || u.gasTime || "") + "｜" + (u.serviceType || "預約服務") + "（" + (u.advisorName || "顧問") + "）");
              }
              lines.push("\n📍 抵達工作室現場後請掃描櫃檯立牌完成報到！");
              replyLineMessage_(replyToken, lines.join("\n"));
            }
          }
        }
        continue;
      }

      // 其他一般聊天訊息：不自動回覆，留給老闆 1 對 1 親切回覆（0 干擾、0 額度）
    }
  }
}

// ==========================================
// 📋 智理系統 Webhook（預約新增 / 改期 / 取消 / 刪除 / 營收匯出）
// ==========================================
function handleAppWebhook_(params) {
  var action = String(params.action || "").trim();
  var message = "";

  var spreadsheet = SpreadsheetApp.openById(MASTER_SHEET_ID);
  var sheet = spreadsheet.getSheets()[0];

  if (action === "export") {
    var revenueSheet = spreadsheet.getSheetByName("營業營收");
    if (!revenueSheet) {
      revenueSheet = spreadsheet.insertSheet("營業營收");
    }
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

  if (action === "reschedule") {
    var oldDate = params.oldDate || params.date;
    var oldTime = params.oldTime || "未提供";

    deleteCalendarEvent_({
      appointmentId: params.appointmentId,
      name: params.name,
      date: oldDate,
      calendarId: params.oldCalendarId || params.calendarId || ""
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
      message =
        "⚠️【智理運動恢復 - 取消通知】⚠️\n\n" +
        "👤 姓名：" + params.name + "\n" +
        "📅 日期：" + params.date + "\n" +
        "⏰ 時間：" + (params.time || "未提供") + "\n" +
        "📌 項目：" + (params.service || "未提供") + "\n\n" +
        "💡 日曆與試算表紀錄已自動刪除釋出！";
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

  if (message !== "" && hasValidLineConfig_()) {
    pushLineMessage_(LINE_USER_ID, message);
  }

  return ContentService.createTextOutput("Success");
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

function replyLineMessage_(replyToken, text) {
  if (!LINE_CHANNEL_ACCESS_TOKEN || LINE_CHANNEL_ACCESS_TOKEN.indexOf("請貼回") !== -1) return false;
  var res = UrlFetchApp.fetch("https://api.line.me/v2/bot/message/reply", {
    method: "post",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + LINE_CHANNEL_ACCESS_TOKEN
    },
    payload: JSON.stringify({
      replyToken: replyToken,
      messages: [{ type: "text", text: text }]
    }),
    muteHttpExceptions: true
  });
  return res.getResponseCode() >= 200 && res.getResponseCode() < 300;
}

function pushLineMessage_(toUserId, text) {
  if (!LINE_CHANNEL_ACCESS_TOKEN || LINE_CHANNEL_ACCESS_TOKEN.indexOf("請貼回") !== -1 || !toUserId) return false;
  var res = UrlFetchApp.fetch("https://api.line.me/v2/bot/message/push", {
    method: "post",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + LINE_CHANNEL_ACCESS_TOKEN
    },
    payload: JSON.stringify({
      to: toUserId,
      messages: [{ type: "text", text: text }]
    }),
    muteHttpExceptions: true
  });
  return res.getResponseCode() >= 200 && res.getResponseCode() < 300;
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

function notifyBossDailySummary_(tomorrowStr, weekday, sentList, manualList, remainingQuota) {
  var lines = [
    "📅【智理運動恢復・明日預約提醒回報】" + tomorrowStr + " (週" + weekday + ")",
    "",
    "✅ 已自動 LINE OA 推播：" + sentList.length + " 位",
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

  // 預設走免費 Gmail（0 LINE 額度）
  if (BOSS_NOTIFY_EMAIL) {
    try {
      var subject =
        manualList.length > 0
          ? "[智理提醒] 明日 " + tomorrowStr + " 有 " + manualList.length + " 位需手動提醒（已自動推播 " + sentList.length + " 位）"
          : "[智理提醒] 明日 " + tomorrowStr + " 共 " + sentList.length + " 位已全數自動提醒完成 ✅";
      MailApp.sendEmail(BOSS_NOTIFY_EMAIL, subject, body);
    } catch (mailErr) {
      console.log("Gmail 摘要寄送失敗：" + mailErr);
    }
  }

  // 若特別開啟 LINE 通知老闆，且確實有「需手動提醒」才扣 1 則推給老闆
  if (BOSS_DAILY_SUMMARY_USE_LINE && manualList.length > 0 && hasValidLineConfig_()) {
    pushLineMessage_(LINE_USER_ID, body);
  }
}

// ==========================================
// 🔥 Firebase Firestore REST API 輔助函式
// ==========================================
function getFirebaseAnonToken_() {
  try {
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
    return json.idToken || "";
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
    var fields = {
      phone: { stringValue: cleanPhone },
      lineUserId: { stringValue: lineUserId },
      lineBoundAt: { stringValue: nowIso }
    };
    var maskParams = ["updateMask.fieldPaths=phone", "updateMask.fieldPaths=lineUserId", "updateMask.fieldPaths=lineBoundAt"];
    if (!existing || !existing.name || existing.name === cleanPhone) {
      var resolvedName = cleanPhone;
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
    return res.getResponseCode() >= 200 && res.getResponseCode() < 300;
  } catch (err) {
    console.log("寫入 LINE 綁定失敗：" + err);
    return false;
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

// ==========================================
// 📅 日曆與試算表輔助函式
// ==========================================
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

  var startClock = match ? pad(match[1]) : "09:00";
  var startTime = new Date(cleanDate + "T" + startClock + ":00" + TIMEZONE_OFFSET);

  var endTime;
  if (match && match[2]) {
    var endClock = pad(match[2]);
    endTime = new Date(cleanDate + "T" + endClock + ":00" + TIMEZONE_OFFSET);
    if (endTime.getTime() <= startTime.getTime()) {
      endTime = new Date(startTime.getTime() + 60 * 60 * 1000);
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
    newEvent.addPopupReminder(1440); // 24 小時前提醒
    newEvent.addPopupReminder(30);   // 30 分鐘前提醒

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
