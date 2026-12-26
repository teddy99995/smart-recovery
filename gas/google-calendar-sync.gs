/**
 * 智理運動恢復 (Smart Recovery) — Google 日曆 + Google 試算表 + LINE 推播整合腳本
 *
 * 【部署／更新步驟】
 * 1. 開啟您原本的 Google Apps Script 專案（對應 smart-recovery 的 WEBHOOK_URL）。
 * 2. 將本檔案完整覆蓋貼入 Code.gs，並將下方 LINE_CHANNEL_ACCESS_TOKEN 與 LINE_USER_ID
 *    換回您原本的 LINE Bot 權杖與 User ID，按 Ctrl+S 儲存。
 * 3. 點選右上角「部署 → 管理部署作業 → 編輯 (鉛筆圖示) → 版本選擇『建立新版本』→ 部署」。
 *    （※ 用「管理部署作業 → 建立新版本」可保留原本的 Web App URL，前端完全免改！）
 * 4. 若未來新增員工並要同步到員工個人日曆：
 *    請該員工將自己的 Google 日曆共用給執行此腳本的帳號（權限選「進行變更活動」），
 *    再到 Smart Recovery「後台 → 團隊管理」填入該員工的 Google 日曆 Email 即可。
 *
 * 【支援功能】
 * - new        : 新增預約（LINE 通知 + 寫入員工/工作室日曆 + 24hr/30m 提醒 + 寫入試算表）
 * - reschedule : 預約改期／更換顧問（自動刪舊日曆與舊表格列 + 建新日曆與新表格列 + LINE 改期通知）
 * - cancel     : 取消預約（自動刪日曆 + 刪試算表列 + LINE 取消通知）
 * - delete     : 刪除預約（自動刪日曆 + 刪試算表列，不重複發取消通知）
 * - export     : 匯出財務「營業營收」分頁（保留原本 B2 起始與 #e3b5a1 品牌色排版）
 */

// ==========================================
// ⚙️ 基本設定（請填入您原本的 LINE 金鑰）
// ==========================================
var MASTER_SHEET_ID = "1jwZI4QUyVBS7x877B1dMsZurw40NfX85hQ4t7ZTEJnY";
var DEFAULT_CALENDAR_NAME = "智理運動恢復";
var STUDIO_CALENDAR_EMAIL = "smartrecovery.studio@gmail.com";
var TIMEZONE_OFFSET = "+08:00";

// ⚠️ 請貼回您原本腳本中的 LINE 權杖與 User ID（切勿公開外流）
var LINE_CHANNEL_ACCESS_TOKEN = "請貼回您原本的_LINE_CHANNEL_ACCESS_TOKEN";
var LINE_USER_ID = "請貼回您原本的_LINE_USER_ID";

function doPost(e) {
  try {
    var params = JSON.parse(e.postData.contents);
    var action = String(params.action || "").trim();
    var message = "";

    var spreadsheet = SpreadsheetApp.openById(MASTER_SHEET_ID);
    var sheet = spreadsheet.getSheets()[0]; // 第一個分頁（預約清單）

    // ==========================================
    // 💰 1. 處理「財務營業營收匯出」(保留原本 B2 排版與品牌色)
    // ==========================================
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

    // ==========================================
    // 🔄 2. 新增：處理「改期／更換顧問」(刪舊日曆與表格 + 建新日曆與表格 + LINE)
    // ==========================================
    if (action === "reschedule") {
      var oldDate = params.oldDate || params.date;
      var oldTime = params.oldTime || "未提供";

      // (1) 刪除舊的日曆活動（檢查舊顧問日曆與工作室預設日曆）
      deleteCalendarEvent_({
        appointmentId: params.appointmentId,
        name: params.name,
        date: oldDate,
        calendarId: params.oldCalendarId || params.calendarId || ""
      });

      // (2) 刪除試算表舊紀錄並寫入更新後紀錄
      deleteSheetRow_(sheet, oldDate, params.name);
      appendSheetRow_(sheet, params);

      // (3) 於新日期／新顧問日曆建立活動（含 24 小時前 + 30 分鐘前提醒）
      createCalendarEvent_(params);

      // (4) 組裝 LINE 改期通知
      message =
        "🔄【智理運動恢復 - 預約改期通知】🔄\n\n" +
        "👤 姓名：" + params.name + "\n" +
        "⏮️ 原時段：" + oldDate + " " + oldTime + "\n" +
        "📅 新日期：" + params.date + "\n" +
        "⏰ 新時間：" + (params.time || "未提供") + "\n" +
        "📌 項目：" + (params.service || "未提供") + "\n" +
        (params.advisorName ? "🧑‍🏫 顧問：" + params.advisorName + "\n" : "") +
        "\n✅ Google 日曆與試算表已自動同步更新！";
    }

    // ==========================================
    // 🔴 3. 處理「取消」或「刪除」(刪日曆 + 刪表格 + LINE)
    // ==========================================
    else if (action === "cancel" || action === "delete") {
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
    }

    // ==========================================
    // 🟢 4. 處理「新增預約」(LINE + 員工/工作室日曆 + 24hr/30m 提醒 + 表格)
    // ==========================================
    else if (action === "new") {
      var isFirstTime = isFirstTimeService_(params.service);

      message =
        "🎉【智理運動恢復 - 新預約】🎉\n\n" +
        "👤 姓名：" + params.name + (isFirstTime ? " (🆕首次體驗)" : " (🔄舊客)") + "\n" +
        "📅 日期：" + params.date + "\n" +
        "⏰ 時間：" + params.time + "\n" +
        "📌 項目：" + params.service + "\n" +
        "📞 電話：" + (params.phone || "未提供") + "\n" +
        "📝 需求：" + (params.needs || "無") +
        (params.intakeUrl ? "\n📋 首次評估表：" + params.intakeUrl : "");

      createCalendarEvent_(params);
      appendSheetRow_(sheet, params);
    }

    // ==========================================
    // 📲 5. 傳送 LINE 推播訊息
    // ==========================================
    if (
      message !== "" &&
      LINE_CHANNEL_ACCESS_TOKEN &&
      LINE_CHANNEL_ACCESS_TOKEN.indexOf("請貼回") === -1 &&
      LINE_USER_ID &&
      LINE_USER_ID.indexOf("請貼回") === -1
    ) {
      var url = "https://api.line.me/v2/bot/message/push";
      var payload = {
        to: LINE_USER_ID,
        messages: [{ type: "text", text: message }]
      };
      var options = {
        method: "post",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + LINE_CHANNEL_ACCESS_TOKEN
        },
        payload: JSON.stringify(payload),
        muteHttpExceptions: true
      };
      UrlFetchApp.fetch(url, options);
    }

    return ContentService.createTextOutput("Success");
  } catch (error) {
    console.log("doPost Error: " + error.toString());
    return ContentService.createTextOutput("Error: " + error.toString());
  }
}

// ==========================================
// 🧩 內部輔助函式
// ==========================================

function isFirstTimeService_(serviceText) {
  var s = String(serviceText || "");
  return s.indexOf("首次") !== -1 || s.indexOf("初次預約") !== -1;
}

/**
 * 取得寫入目標日曆：
 * 1. 優先使用員工專屬 calendarId（若在團隊管理有設定且已共用權限）
 * 2. 否則使用「智理運動恢復」日曆
 * 3. 再退回 smartrecovery.studio@gmail.com 或帳號預設日曆
 */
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
  if (namedCals && namedCals.length > 0) {
    return namedCals[0];
  }

  try {
    var studioCal = CalendarApp.getCalendarById(STUDIO_CALENDAR_EMAIL);
    if (studioCal) return studioCal;
  } catch (err) {}

  return CalendarApp.getDefaultCalendar();
}

/**
 * 解析日期與時段字串（支援 "14:00-15:00" 或單一 "14:00"）
 */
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

/**
 * 建立日曆活動（含色標、24 小時前 + 30 分鐘前提醒、appointmentId 精準追蹤、工作室同步邀請）
 */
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
      params.intakeUrl ? "📋 首次評估表：" + params.intakeUrl : "",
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
    newEvent.addPopupReminder(1440); // 前一天（24 小時前）自動彈出提醒
    newEvent.addPopupReminder(30);   // 30 分鐘前再次提醒

    // 若目標日曆不是工作室總日曆本身，自動邀請工作室帳號同步留存
    if (targetCalendar.getId() !== STUDIO_CALENDAR_EMAIL) {
      try {
        newEvent.addGuest(STUDIO_CALENDAR_EMAIL);
      } catch (guestErr) {}
    }
  } catch (calError) {
    console.log("日曆寫入失敗：" + calError);
  }
}

/**
 * 精準搜尋並刪除日曆活動（優先比對 appointmentId，相容舊紀錄以姓名比對）
 */
function deleteCalendarEvent_(opts) {
  try {
    var dateStr = String(opts.date || "").trim();
    if (!dateStr) return;

    var startOfDay = new Date(dateStr + "T00:00:00" + TIMEZONE_OFFSET);
    var endOfDay = new Date(dateStr + "T23:59:59" + TIMEZONE_OFFSET);
    var apptId = String(opts.appointmentId || "").trim();
    var name = String(opts.name || "").trim();

    // 收集所有可能存放該活動的日曆（去重）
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

    // 第一輪：優先用 appointmentId 精準刪除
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

    // 第二輪：若為舊活動（未帶 appointmentId），退回原本的姓名比對刪除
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
