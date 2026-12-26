/**
 * Smart Recovery — Google Calendar & Sheets Auto-Sync Webhook (Google Apps Script)
 *
 * 部署方式：
 * 1. 前往 https://script.google.com/ 建立或開啟現有的 Apps Script 專案。
 * 2. 將本檔案完整貼入 Code.gs 並儲存。
 * 3. 若需讓員工同步至個人 Google 日曆，請該員工將其日曆共用給部署此腳本的 Google 帳號（權限：「進行變更及管理共用設定」或「變更活動」），
 *    並在 Smart Recovery「後台 → 團隊管理」填入該員工的 Google 日曆 ID / Email。
 * 4. 點選「部署 → 新增部署作業 → 網頁應用程式」：
 *    - 執行身分：我
 *    - 誰可以存取：所有人
 * 5. 將產生的 Web App URL 填入 Smart Recovery 的 VITE_WEBHOOK_URL（或 src/utils/webhook.js）。
 *
 * 支援 action：
 * - new        : 新增預約活動（自動帶入 appointmentId 標籤、24 小時前 + 30 分鐘前彈出提醒）
 * - reschedule : 改期／更換顧問（先於舊日曆刪除原活動，再於新日曆建立更新後活動）
 * - cancel     : 取消預約（自動刪除對應日曆活動）
 * - delete     : 刪除預約（自動刪除對應日曆活動）
 * - export     : 匯出營收紀錄至 Google Sheets（「營收匯出」工作表）
 */

// 工作室預設 Google 日曆（當員工未填個人日曆 ID 時自動同步到此日曆）
const DEFAULT_STUDIO_CALENDAR_ID = 'smartrecovery.studio@gmail.com';
// 若本腳本非綁定於特定試算表，可在此填入目標 Google Sheets 的試算表 ID（留空則使用綁定試算表）
const EXPORT_SPREADSHEET_ID = '';
const EXPORT_SHEET_NAME = '營收匯出';
const TIMEZONE_OFFSET = '+08:00'; // 台灣時間 Asia/Taipei

function doPost(e) {
  try {
    const rawBody = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    const data = JSON.parse(rawBody);
    const action = String(data.action || '').trim();

    if (action === 'new') {
      const result = handleCreateEvent_(data);
      return jsonResponse_({ ok: true, action: 'new', ...result });
    }

    if (action === 'reschedule') {
      const deletedCount = handleDeleteEvent_({
        appointmentId: data.appointmentId,
        name: data.name,
        date: data.oldDate || data.date,
        time: data.oldTime || '',
        calendarId: data.oldCalendarId || data.calendarId || ''
      });
      const created = handleCreateEvent_(data);
      return jsonResponse_({
        ok: true,
        action: 'reschedule',
        deletedCount: deletedCount,
        ...created
      });
    }

    if (action === 'cancel' || action === 'delete') {
      const deletedCount = handleDeleteEvent_(data);
      return jsonResponse_({ ok: true, action: action, deletedCount: deletedCount });
    }

    if (action === 'export') {
      const exported = handleExportRevenue_(data.data || []);
      return jsonResponse_({ ok: true, action: 'export', ...exported });
    }

    return jsonResponse_({ ok: false, error: 'Unsupported action: ' + action });
  } catch (err) {
    return jsonResponse_({
      ok: false,
      error: err && err.message ? err.message : String(err)
    });
  }
}

/**
 * 取得目標日曆：優先使用指定的 calendarId，若無權限或留空則退回工作室預設日曆。
 */
function getTargetCalendar_(calendarId) {
  const candidates = [String(calendarId || '').trim(), DEFAULT_STUDIO_CALENDAR_ID].filter(Boolean);
  for (let i = 0; i < candidates.length; i++) {
    const id = candidates[i];
    try {
      const cal = CalendarApp.getCalendarById(id);
      if (cal) return cal;
    } catch (err) {
      Logger.log('無法存取指定日曆 (' + id + ')，嘗試下一個預設日曆：' + err);
    }
  }
  return CalendarApp.getDefaultCalendar();
}

/**
 * 將 YYYY-MM-DD 與 HH:mm-HH:mm（或單一 HH:mm）解析為 Date 區間。
 */
function parseDateTimeRange_(dateStr, timeStr) {
  const cleanDate = String(dateStr || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
    throw new Error('無效的日期格式：' + cleanDate);
  }

  const normalized = String(timeStr || '')
    .trim()
    .replace(/[～~—–]/g, '-');
  const match = normalized.match(/(\d{1,2}:\d{2})(?:\s*-\s*(\d{1,2}:\d{2}))?/);

  const startClock = match ? padClock_(match[1]) : '09:00';
  const startDate = new Date(cleanDate + 'T' + startClock + ':00' + TIMEZONE_OFFSET);

  let endDate;
  if (match && match[2]) {
    const endClock = padClock_(match[2]);
    endDate = new Date(cleanDate + 'T' + endClock + ':00' + TIMEZONE_OFFSET);
    if (endDate.getTime() <= startDate.getTime()) {
      endDate = new Date(startDate.getTime() + 60 * 60 * 1000);
    }
  } else {
    endDate = new Date(startDate.getTime() + 60 * 60 * 1000);
  }

  return { startDate: startDate, endDate: endDate };
}

function padClock_(clockStr) {
  const parts = String(clockStr || '').split(':');
  const h = String(parts[0] || '0').padStart(2, '0');
  const m = String(parts[1] || '0').padStart(2, '0');
  return h + ':' + m;
}

/**
 * 建立預約活動並設定 24 小時前 + 30 分鐘前提醒。
 */
function handleCreateEvent_(data) {
  const calendar = getTargetCalendar_(data.calendarId);
  const range = parseDateTimeRange_(data.date, data.time);

  const customerName = String(data.name || '客戶').trim();
  const serviceText = String(data.service || '預約服務').trim();
  const title = '[預約] ' + customerName + ' - ' + serviceText;

  const descLines = [
    '客戶姓名：' + customerName,
    '聯絡電話：' + (data.phone || '未提供'),
    '服務項目：' + serviceText,
    data.advisorName ? '負責顧問：' + data.advisorName : '',
    data.needs ? '備註需求：' + data.needs : '',
    data.intakeUrl ? '初診評估表：' + data.intakeUrl : '',
    data.appointmentId ? '[APPT_ID:' + data.appointmentId + ']' : ''
  ].filter(Boolean);

  const event = calendar.createEvent(title, range.startDate, range.endDate, {
    description: descLines.join('\n')
  });

  if (data.appointmentId) {
    try {
      event.setTag('appointmentId', String(data.appointmentId));
    } catch (err) {
      Logger.log('設定 event tag 略過：' + err);
    }
  }

  event.removeAllReminders();
  event.addPopupReminder(1440); // 24 小時前提醒
  event.addPopupReminder(30); // 30 分鐘前提醒

  return {
    calendarId: calendar.getId(),
    eventId: event.getId()
  };
}

/**
 * 依 appointmentId 或 (日期 + 客戶姓名) 搜尋並刪除對應日曆活動。
 */
function handleDeleteEvent_(data) {
  const calendarsToCheck = [];
  const primaryCal = getTargetCalendar_(data.calendarId);
  calendarsToCheck.push(primaryCal);

  const defaultCal = CalendarApp.getDefaultCalendar();
  if (defaultCal && defaultCal.getId() !== primaryCal.getId()) {
    calendarsToCheck.push(defaultCal);
  }

  const apptId = String(data.appointmentId || '').trim();
  const name = String(data.name || '').trim();
  const dateStr = String(data.date || '').trim();

  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return 0;
  }

  const dayStart = new Date(dateStr + 'T00:00:00' + TIMEZONE_OFFSET);
  const dayEnd = new Date(dateStr + 'T23:59:59' + TIMEZONE_OFFSET);

  let deletedCount = 0;

  for (let i = 0; i < calendarsToCheck.length; i++) {
    const cal = calendarsToCheck[i];
    const events = cal.getEvents(dayStart, dayEnd);

    for (let j = 0; j < events.length; j++) {
      const ev = events[j];
      const desc = String(ev.getDescription() || '');
      const title = String(ev.getTitle() || '');

      let tagId = '';
      try {
        tagId = String(ev.getTag('appointmentId') || '');
      } catch (err) {
        tagId = '';
      }

      const matchedById =
        Boolean(apptId) &&
        (tagId === apptId || desc.indexOf('[APPT_ID:' + apptId + ']') !== -1);

      const matchedByName = !apptId && Boolean(name) && title.indexOf(name) !== -1;

      if (matchedById || matchedByName) {
        ev.deleteEvent();
        deletedCount++;
      }
    }

    // 若已在指定日曆透過 appointmentId 找到並刪除，不需再掃描預設日曆
    if (deletedCount > 0 && apptId) {
      break;
    }
  }

  // 若有傳 appointmentId 但舊活動（未帶 ID 的歷史活動）未命中，退回以姓名比對一次
  if (deletedCount === 0 && apptId && name) {
    for (let i = 0; i < calendarsToCheck.length; i++) {
      const cal = calendarsToCheck[i];
      const events = cal.getEvents(dayStart, dayEnd);
      for (let j = 0; j < events.length; j++) {
        const ev = events[j];
        const title = String(ev.getTitle() || '');
        if (title.indexOf(name) !== -1) {
          ev.deleteEvent();
          deletedCount++;
        }
      }
      if (deletedCount > 0) break;
    }
  }

  return deletedCount;
}

/**
 * 保留既有 Google Sheets 營收匯出相容性。
 */
function handleExportRevenue_(records) {
  const ss = EXPORT_SPREADSHEET_ID
    ? SpreadsheetApp.openById(EXPORT_SPREADSHEET_ID)
    : SpreadsheetApp.getActiveSpreadsheet();

  if (!ss) {
    throw new Error('找不到目標試算表，請設定 EXPORT_SPREADSHEET_ID 或將腳本綁定至試算表。');
  }

  let sheet = ss.getSheetByName(EXPORT_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(EXPORT_SHEET_NAME);
  }

  sheet.clearContents();

  const headers = [
    '日期',
    '時間',
    '客戶姓名',
    '電話',
    '負責顧問',
    '消費項目',
    '實收金額',
    '付款方式',
    '抽成金額',
    '備註'
  ];

  const rows = [headers];
  const list = Array.isArray(records) ? records : [];

  for (let i = 0; i < list.length; i++) {
    const r = list[i] || {};
    rows.push([
      r.date || '',
      r.time || '',
      r.customerName || r.name || '',
      r.phone || '',
      r.advisorName || r.advisorId || '',
      r.serviceItem || r.item || r.serviceType || '',
      Number(r.totalAmount !== undefined ? r.totalAmount : r.amount || 0),
      r.paymentMethod || '',
      Number(r.commission !== undefined ? r.commission : 0),
      r.note || r.memo || ''
    ]);
  }

  sheet.getRange(1, 1, rows.length, headers.length).setValues(rows);

  return {
    sheetName: EXPORT_SHEET_NAME,
    rowCount: list.length
  };
}

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}
