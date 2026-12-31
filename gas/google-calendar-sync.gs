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

// 官方 LINE OA（共軌低調精品版）
var LINE_OA_BASIC_ID = "@391rliyb";
var LINE_OA_INVITE_URL = "https://line.me/R/ti/p/@391rliyb";
var FLAGSHIP_RICH_MENU_IMAGE_URL = "https://smart-recovery-studio.vercel.app/line-rich-menu-flagship.png";

// 24H 精品小幫手可編輯文案（修改此區後重新部署新版本即生效）
var CONCIERGE_COPY = {
  brandTitle: "智理｜長照復能 · 運動恢復",
  ltcContactIntro:
    "歡迎家屬、照護夥伴或海外親友直接在此打字留言，請簡述「長輩稱呼／所在區域／想聯繫事項（訪視排程、時段調整或需求諮詢）」，將由專人親自為您回覆。",
  ltcGuidePublic:
    "依長照專業服務核定額度安排居家復能（常見為 12 次階段目標），聚焦日常生活功能維持、安全移位與動作獨立性。",
  ltcGuideExtension:
    "公費額度結束後，可無縫銜接自費延續訓練與個別化運動恢復規劃，讓長輩已建立的肌力與活動能力持續穩定；亦提供照顧者舒緩與省力移位提醒。",
  referralNote:
    "若您目前的狀況需要進一步的「醫療診斷」，或是具有「商業保險理賠」需求，請不用擔心！\n智理運動恢復有長期配合的專業醫療診所。我們可以協助將您轉介至診所，由醫師為您進行醫療評估與開立診斷證明。",
  firstVisitOverview:
    "首次預約安排約 40 分鐘動作評估與個人化恢復規劃（非醫療行為，屬運動恢復與健康促進）。建議穿著寬鬆好活動的服飾前來。",
  arrivalNote:
    "抵達預約現場後，掃描櫃檯報到立牌即可 3 秒完成報到；詳細停車與路線指引將於預約確認時同步提供。"
};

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
    var normPhone = normalizeContactId_(appt.phone);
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

    var isElder =
      isMemberCodeId_(normPhone) ||
      Boolean(appt.noPhone) ||
      Boolean(customer && customer.noPhone);
    var isFirstTime = appt.isFirstTime === "yes" || appt.customerType === "首次評估";
    var needsIntake = isFirstTime && !appt.intakeCompleted && !(customer && customer.signature);
    var sessionBadge = resolveSessionSummaryText_(idToken, customer);

    var flexMsg = buildReservationFlexMessage_({
      kicker: isElder ? "智理 · 家屬明日預約提醒" : "SMART RECOVERY · 明日預約提醒",
      heading: isElder
        ? "提醒您明日【" + (appt.name || "長輩") + "（" + formatContactDisplay_(normPhone) + "）】有預約"
        : (appt.name || "貴賓") + " 您好，期待明日與您見面",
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
      var plainFallback = buildClientReminderText_(
        appt,
        tomorrowStr,
        tomorrowWeekday,
        normPhone,
        needsIntake,
        isElder
      );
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
// 💬 處理 LINE OA Webhook（全程 0 額度 Reply API・一般留言保持安靜交由真人）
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

    // 1️⃣ 新加入好友（0 額度・低調雙軌歡迎卡 + 長照優先 Quick Reply）
    if (ev.type === "follow") {
      var welcomeMsg = buildWelcomeFlex_();
      if (!replyLineMessages_(replyToken, [welcomeMsg])) {
        replyLineMessage_(
          replyToken,
          "🌿 歡迎加入【" + CONCIERGE_COPY.brandTitle + "】官方帳號！\n\n" +
            "您可以直接點選下方圖文選單（上排長照復能、下排個人恢復與會員專區），或直接打字留言，由專人親自回覆您。"
        );
      }
      continue;
    }

    // 2️⃣ 點擊預約卡「✅ 我會準時出席」按鈕（Postback，0 額度！）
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
            "💚【客戶已確認明日出席】\n預約單號：" + pbData.apptId + "\n" + (pbData.label || "客戶已點擊提醒卡確認準時出席！")
          );
        }
        replyLineMessages_(replyToken, [
          {
            type: "text",
            text: "💚 感謝您的確認！我們已為您保留專屬時段。\n" + CONCIERGE_COPY.arrivalNote,
            quickReply: buildConciergeQuickReply_([
              { label: "📅 我的預約", text: "我的預約" },
              { label: "📍 位置與交通", text: "交通" },
              { label: "🎫 專屬會員專區", text: "會員專區" }
            ])
          }
        ]);
      }
      continue;
    }

    // 3️⃣ 文字互動指令（全走 0 額度 Reply API；一般顧客提問保持 100% 沉默）
    if (ev.type === "message" && ev.message && ev.message.type === "text") {
      var rawText = String(ev.message.text || "").trim();
      var compactText = toHalfWidthAscii_(rawText).replace(/[\s\-()]/g, "");

      // (A) 綁定手機號碼或無手機長輩編號（支援 09xxxxxxxx 與 SR-0001 / SR0001）
      var bindMatch = compactText.match(/(09\d{8}|SR\d{4,})/i);
      var isExplicitBind = rawText.indexOf("綁定") !== -1 || rawText.indexOf("提醒") !== -1;
      var isPureIdOnly = /^(09\d{8}|SR\d{4,})$/i.test(compactText);

      if (bindMatch && (isExplicitBind || isPureIdOnly) && rawText.length <= 32) {
        var cleanBindId = normalizeContactId_(bindMatch[1]);
        var token1 = ensureToken();
        if (token1) {
          var bindRes = bindCustomerLineUser_(token1, cleanBindId, sourceUserId);
          if (bindRes.ok) {
            var bindFlex = buildBindSuccessFlex_(bindRes);
            if (!replyLineMessages_(replyToken, [bindFlex])) {
              replyLineMessage_(
                replyToken,
                "💚 專屬提醒徽章已點亮開通！\n\n" +
                  (bindRes.name && bindRes.name !== cleanBindId ? "👤 姓名：" + bindRes.name + "\n" : "") +
                  "🪪 綁定編號：" + formatContactDisplay_(cleanBindId) + "\n" +
                  "🔔 每次預約前一日 13:30 將自動發送提醒卡片給您。"
              );
            }
          } else if (bindRes.notFound) {
            replyLineMessages_(replyToken, [
              {
                type: "text",
                text:
                  "⚠️ 目前系統尚未查到會員編號「" +
                  formatContactDisplay_(cleanBindId) +
                  "」。\n請再核對會員識別卡上的編號，或直接打字留言由專人協助確認！",
                quickReply: buildConciergeQuickReply_([
                  { label: "🎫 專屬會員專區", text: "會員專區" },
                  { label: "🏠 長照復能聯繫", text: "長照聯繫" }
                ])
              }
            ]);
          } else {
            replyLineMessage_(replyToken, "⚠️ 系統暫時忙碌中，請稍後再試一次，或直接留言由專人為您服務。");
          }
        }
        continue;
      }

      // (B) 長照復能聯繫（上排第 1 格）
      if (rawText === "長照聯繫" || rawText === "長照復能聯繫") {
        var ltcContactMsg = buildLtcContactFlex_();
        if (!replyLineMessages_(replyToken, [ltcContactMsg])) {
          replyLineMessage_(replyToken, "🏠【長照復能聯繫】\n\n" + CONCIERGE_COPY.ltcContactIntro);
        }
        continue;
      }

      // (C) 復能與延伸方案（上排第 2 格）
      if (rawText === "長照指南" || rawText === "復能與延伸方案" || rawText === "長照說明") {
        var ltcGuideMsg = buildLtcGuideFlex_();
        if (!replyLineMessages_(replyToken, [ltcGuideMsg])) {
          replyLineMessage_(
            replyToken,
            "📋【復能與延伸方案】\n\n1️⃣ 公費居家復能\n" +
              CONCIERGE_COPY.ltcGuidePublic +
              "\n\n2️⃣ 結案銜接自費延續\n" +
              CONCIERGE_COPY.ltcGuideExtension
          );
        }
        continue;
      }

      // (D) 醫療轉介諮詢（上排第 3 格）
      if (rawText === "轉介" || rawText === "醫療轉介" || rawText === "醫療轉介諮詢") {
        var referralMsg = buildReferralFlex_();
        if (!replyLineMessages_(replyToken, [referralMsg])) {
          replyLineMessage_(
            replyToken,
            "🤝【醫療轉介諮詢】\n\n" +
              CONCIERGE_COPY.referralNote +
              "\n\n如需協助媒合，請直接回覆您的「所在區域」與「保險評估需求」，將由專人親自回覆您。"
          );
        }
        continue;
      }

      // (E) 新客服務指南（下排第 1 格・低調不張揚）
      if (rawText === "新客指南" || rawText === "新客服務指南") {
        var guideMsg = buildFirstVisitGuideFlex_();
        if (!replyLineMessages_(replyToken, [guideMsg])) {
          replyLineMessage_(
            replyToken,
            "✨【初訪服務指南】\n\n" +
              CONCIERGE_COPY.firstVisitOverview +
              "\n\n📅 查看可用時段：" + RECOVERY_DASHBOARD_URL +
              "\n📝 預填行前評估：" + MEDICAL_INTAKE_BASE_URL
          );
        }
        continue;
      }

      // (F) 專屬會員專區 / 綁定說明 / 綁定長輩編號（下排第 3 格）
      if (
        rawText === "會員專區" ||
        rawText === "專屬會員專區" ||
        rawText === "我的會員卡" ||
        rawText === "綁定說明" ||
        rawText === "綁定長輩編號"
      ) {
        var tokenMember = ensureToken();
        if (tokenMember) {
          var memberList = findCustomersByLineUserId_(tokenMember, sourceUserId);
          if (memberList.length === 0 || rawText === "綁定長輩編號") {
            var nudgeMsg = buildUnboundNudgeFlex_(rawText === "綁定長輩編號", memberList.length > 0);
            if (!replyLineMessages_(replyToken, [nudgeMsg])) {
              replyLineMessage_(
                replyToken,
                "✦ 尚未點亮提醒徽章：請回覆「綁定 0912345678」或長輩編號「綁定 SR-0001」即可 3 秒開通前一日自動提醒。"
              );
            }
          } else {
            var hubMsg = buildMemberHubFlex_(tokenMember, memberList);
            if (!replyLineMessages_(replyToken, [hubMsg])) {
              replyLineMessage_(
                replyToken,
                "💚 您已點亮官方 LINE 專屬提醒徽章！\n👉 線上恢復護照：" + RECOVERY_DASHBOARD_URL
              );
            }
          }
        }
        continue;
      }

      // (G) 查詢「我的預約」（支援家屬同時綁定本人與長輩，0 額度！）
      if (rawText === "我的預約" || rawText === "查詢預約") {
        var token2 = ensureToken();
        if (token2) {
          var boundList2 = findCustomersByLineUserId_(token2, sourceUserId);
          if (boundList2.length === 0) {
            var nudge2 = buildUnboundNudgeFlex_(false, false);
            if (!replyLineMessages_(replyToken, [nudge2])) {
              replyLineMessage_(
                replyToken,
                "您尚未綁定喔！請回覆「綁定 0912345678」或長輩編號「綁定 SR-0001」，或直接前往線上查詢：\n" + RECOVERY_DASHBOARD_URL
              );
            }
          } else {
            var todayStr = Utilities.formatDate(new Date(), TIMEZONE_NAME, "yyyy-MM-dd");
            var cfg2 = getFirestoreStudioConfig_(token2);
            var mapsUrl2 = cfg2.studioMapsUrl || DEFAULT_MAPS_URL;
            var allUpcoming = [];
            for (var b = 0; b < boundList2.length; b++) {
              var bc = boundList2[b];
              var bcId = normalizeContactId_(bc.phone || bc.id);
              var upList = queryUpcomingAppointmentsByPhone_(token2, bcId, todayStr);
              for (var u = 0; u < upList.length; u++) {
                var upAppt = upList[u];
                upAppt._ownerCustomer = bc;
                upAppt._ownerNormId = bcId;
                allUpcoming.push(upAppt);
              }
            }
            allUpcoming.sort(function (a, bAppt) {
              return (String(a.date) + " " + String(a.exactDisplayTime || "")).localeCompare(
                String(bAppt.date) + " " + String(bAppt.exactDisplayTime || "")
              );
            });

            if (allUpcoming.length === 0) {
              replyLineMessages_(replyToken, [
                {
                  type: "text",
                  text:
                    "👤 " + (boundList2[0].name || "貴賓") + " 您好，目前尚無接下來的預約行程。\n\n" +
                    "👉 線上查看可用時段或開啟恢復護照：\n" + RECOVERY_DASHBOARD_URL,
                  quickReply: buildConciergeQuickReply_([
                    { label: "🎟️ 我的堂數", text: "我的堂數" },
                    { label: "🌿 課後建議", text: "課後建議" },
                    { label: "🎫 專屬會員專區", text: "會員專區" }
                  ])
                }
              ]);
            } else {
              var bubbles = [];
              var maxCards = Math.min(allUpcoming.length, 5);
              for (var k = 0; k < maxCards; k++) {
                var nextAppt = allUpcoming[k];
                var ownerCust = nextAppt._ownerCustomer;
                var ownerId = nextAppt._ownerNormId;
                var ownerIsElder =
                  isMemberCodeId_(ownerId) ||
                  Boolean(nextAppt.noPhone) ||
                  Boolean(ownerCust && ownerCust.noPhone);
                var isFt = nextAppt.isFirstTime === "yes" || nextAppt.customerType === "首次評估";
                var needItk = isFt && !nextAppt.intakeCompleted && !(ownerCust && ownerCust.signature);
                var cardMsg = buildReservationFlexMessage_({
                  kicker: ownerIsElder ? "智理 · 長輩近期預約" : "智理 · 您的近期預約",
                  heading: ownerIsElder
                    ? (nextAppt.name || ownerCust.name || "長輩") + "（" + formatContactDisplay_(ownerId) + "）"
                    : (nextAppt.name || ownerCust.name || "貴賓") + " 的專屬預約行程",
                  appt: nextAppt,
                  dateLabel: nextAppt.date,
                  normPhone: ownerId,
                  needsIntake: needItk,
                  sessionBadge: resolveSessionSummaryText_(token2, ownerCust),
                  mapsUrl: mapsUrl2,
                  allowConfirmBtn: !nextAppt.clientConfirmed
                });
                bubbles.push(cardMsg.contents);
              }
              var resQuickReply = buildConciergeQuickReply_([
                { label: "🎟️ 我的堂數", text: "我的堂數" },
                { label: "🌿 課後建議", text: "課後建議" },
                { label: "📍 位置與交通", text: "交通" },
                { label: "🎫 專屬會員專區", text: "會員專區" }
              ]);
              var flexPayload =
                bubbles.length === 1
                  ? {
                      type: "flex",
                      altText: "【智理】近期預約行程查詢",
                      contents: bubbles[0],
                      quickReply: resQuickReply
                    }
                  : {
                      type: "flex",
                      altText: "【智理】共有 " + allUpcoming.length + " 筆近期預約",
                      contents: { type: "carousel", contents: bubbles },
                      quickReply: resQuickReply
                    };
              if (!replyLineMessages_(replyToken, [flexPayload])) {
                replyLineMessage_(
                  replyToken,
                  "📅 您最近的預約：" + allUpcoming[0].date + " " + (allUpcoming[0].exactDisplayTime || "") + "｜" + (allUpcoming[0].serviceType || "運動恢復服務")
                );
              }
            }
          }
        }
        continue;
      }

      // (H) 查詢「我的堂數 / 套票存摺」（支援親友共用主卡與多筆綁定，0 額度！）
      if (rawText === "我的堂數" || rawText === "剩餘堂數" || rawText === "套票" || rawText === "查詢堂數") {
        var token3 = ensureToken();
        if (token3) {
          var boundList3 = findCustomersByLineUserId_(token3, sourceUserId);
          if (boundList3.length === 0) {
            var nudge3 = buildUnboundNudgeFlex_(false, false);
            if (!replyLineMessages_(replyToken, [nudge3])) {
              replyLineMessage_(
                replyToken,
                "請先傳送「綁定 0912345678」或長輩編號「綁定 SR-0001」，即可隨時查詢套票剩餘堂數！"
              );
            }
          } else {
            var sessFlex = buildSessionsFlex_(token3, boundList3);
            if (!replyLineMessages_(replyToken, [sessFlex])) {
              replyLineMessage_(replyToken, buildCustomerSessionReply_(token3, boundList3[0]));
            }
          }
        }
        continue;
      }

      // (I) 查詢「課後建議 / 居家建議」（支援多筆綁定，0 額度！）
      if (rawText === "課後建議" || rawText === "居家建議" || rawText === "保養建議" || rawText === "回家作業") {
        var token4 = ensureToken();
        if (token4) {
          var boundList4 = findCustomersByLineUserId_(token4, sourceUserId);
          if (boundList4.length === 0) {
            var nudge4 = buildUnboundNudgeFlex_(false, false);
            if (!replyLineMessages_(replyToken, [nudge4])) {
              replyLineMessage_(
                replyToken,
                "請先傳送「綁定 0912345678」或長輩編號「綁定 SR-0001」，即可隨時查看顧問給您的課後居家建議！"
              );
            }
          } else {
            var hwFlex = buildHomeworkFlex_(token4, boundList4);
            if (!replyLineMessages_(replyToken, [hwFlex])) {
              replyLineMessage_(replyToken, buildCustomerHomeworkReply_(token4, boundList4[0]));
            }
          }
        }
        continue;
      }

      // (J) 查詢「交通 / 位置 / 位置與交通 / 地址」（隱藏於選單之外，低調指引）
      if (rawText === "交通" || rawText === "位置" || rawText === "位置與交通" || rawText === "地址") {
        var tokenLoc = ensureToken();
        var mapsUrlLoc = DEFAULT_MAPS_URL;
        if (tokenLoc) {
          var locCfg = getFirestoreStudioConfig_(tokenLoc);
          mapsUrlLoc = locCfg.studioMapsUrl || DEFAULT_MAPS_URL;
        }
        var locFlex = buildLocationFlex_(mapsUrlLoc);
        if (!replyLineMessages_(replyToken, [locFlex])) {
          replyLineMessage_(
            replyToken,
            "📍【位置與交通指引】\n" + CONCIERGE_COPY.arrivalNote + "\n\n🗺️ 地圖導航：" + mapsUrlLoc
          );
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
        label: "🗺️ 預約地點地圖導航",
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
            text: opts.kicker || "智理 · 預約提醒",
            color: "#e3b5a1",
            size: "xs",
            weight: "bold"
          },
          {
            type: "text",
            text: opts.heading || "智理・預約提醒",
            color: "#ffffff",
            size: "lg",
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
            text: "📍 " + CONCIERGE_COPY.arrivalNote + " 如需調整時間請直接於此對話留言。",
            size: "sm",
            color: "#475569",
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
        color: "#64748b",
        size: "sm",
        flex: 3
      },
      {
        type: "text",
        text: String(val || "-"),
        color: "#192039",
        size: "md",
        weight: "bold",
        flex: 7,
        wrap: true
      }
    ]
  };
}

function buildConciergeQuickReply_(items) {
  var qrItems = [];
  for (var i = 0; i < items.length && qrItems.length < 13; i++) {
    var it = items[i];
    if (!it || !it.label) continue;
    var safeLabel = String(it.label).slice(0, 20);
    var action = it.uri
      ? { type: "uri", label: safeLabel, uri: it.uri }
      : { type: "message", label: safeLabel, text: String(it.text || safeLabel) };
    qrItems.push({ type: "action", action: action });
  }
  return qrItems.length > 0 ? { items: qrItems } : undefined;
}

function buildConciergeBubble_(opts) {
  var headerBg = opts.headerBg || "#192039";
  var kickerColor = opts.kickerColor || "#e3b5a1";
  var bodyContents = opts.bodyContents || [];
  var footerButtons = opts.footerButtons || [];

  var bubble = {
    type: "bubble",
    size: "mega",
    header: {
      type: "box",
      layout: "vertical",
      backgroundColor: headerBg,
      paddingAll: "20px",
      contents: [
        {
          type: "text",
          text: String(opts.kicker || "智理 · 24H 小幫手"),
          color: kickerColor,
          size: "xs",
          weight: "bold",
          wrap: true
        },
        {
          type: "text",
          text: String(opts.title || CONCIERGE_COPY.brandTitle),
          color: "#ffffff",
          size: "lg",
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
      contents: bodyContents.length > 0 ? bodyContents : [{ type: "text", text: "-", size: "md" }]
    }
  };

  if (footerButtons.length > 0) {
    bubble.footer = {
      type: "box",
      layout: "vertical",
      backgroundColor: "#faf9f6",
      spacing: "sm",
      paddingAll: "16px",
      contents: footerButtons
    };
  }

  return bubble;
}

function buildBulletBlock_(badge, title, body, accentColor) {
  return {
    type: "box",
    layout: "vertical",
    backgroundColor: "#ffffff",
    borderColor: "#e6e0d4",
    borderWidth: "1px",
    cornerRadius: "12px",
    paddingAll: "14px",
    spacing: "xs",
    contents: [
      {
        type: "text",
        text: String(badge) + "  " + String(title),
        color: accentColor || "#192039",
        size: "md",
        weight: "bold",
        wrap: true
      },
      {
        type: "text",
        text: String(body || "-"),
        color: "#334155",
        size: "sm",
        wrap: true
      }
    ]
  };
}

function buildWelcomeFlex_() {
  var bubble = buildConciergeBubble_({
    headerBg: "#162939",
    kickerColor: "#a9c5b8",
    kicker: "HOME CARE · MOVEMENT & RECOVERY",
    title: "歡迎加入｜" + CONCIERGE_COPY.brandTitle,
    bodyContents: [
      {
        type: "text",
        text: "您好，我是智理 24H 專屬小幫手。無論是居家復能聯繫或個人運動恢復預約，都可以透過下方選單快速查詢。",
        size: "md",
        color: "#1e293b",
        wrap: true
      },
      { type: "separator", color: "#e6e0d4" },
      buildBulletBlock_("上排", "長照復能服務", "訪視排程聯繫・公費與延伸方案・合作診所轉介指引", "#3f6f63"),
      buildBulletBlock_("下排", "個人恢復與會員專區", "初訪流程指南・線上查看可用空檔・預約／堂數／提醒綁定", "#7c5340"),
      {
        type: "text",
        text: "💡 任何個別情況都歡迎直接打字留言，將由專人親自回覆您。",
        size: "sm",
        color: "#475569",
        wrap: true
      }
    ]
  });

  return {
    type: "flex",
    altText: "歡迎加入【" + CONCIERGE_COPY.brandTitle + "】官方帳號",
    contents: bubble,
    quickReply: buildConciergeQuickReply_([
      { label: "🏠 長照復能聯繫", text: "長照聯繫" },
      { label: "📋 復能與延伸方案", text: "長照指南" },
      { label: "🤝 醫療轉介諮詢", text: "轉介" },
      { label: "✨ 新客服務指南", text: "新客指南" },
      { label: "🎫 專屬會員專區", text: "會員專區" }
    ])
  };
}

function buildLtcContactFlex_() {
  var bubble = buildConciergeBubble_({
    headerBg: "#162d38",
    kickerColor: "#a9c5b8",
    kicker: "HOME CARE · 居家復能",
    title: "長照復能聯繫與訪視排程",
    bodyContents: [
      {
        type: "text",
        text: CONCIERGE_COPY.ltcContactIntro,
        size: "md",
        color: "#1e293b",
        wrap: true
      },
      { type: "separator", color: "#e6e0d4" },
      buildBulletBlock_(
        "✦",
        "建議留言資訊（選填）",
        "• 長輩稱呼或會員編號\n• 居住行政區／方便聯繫時段\n• 想調整訪視或詢問的需求",
        "#3f6f63"
      ),
      {
        type: "text",
        text: "留言後此帳號不會再跳出干擾訊息，將由專人 1 對 1 親自回覆。",
        size: "sm",
        color: "#475569",
        wrap: true
      }
    ]
  });

  return {
    type: "flex",
    altText: "【智理】長照復能聯繫與訪視排程",
    contents: bubble,
    quickReply: buildConciergeQuickReply_([
      { label: "📋 復能與延伸方案", text: "長照指南" },
      { label: "🤝 醫療轉介諮詢", text: "轉介" },
      { label: "🪪 綁定長輩編號", text: "綁定長輩編號" }
    ])
  };
}

function buildLtcGuideFlex_() {
  var bubble = buildConciergeBubble_({
    headerBg: "#162d38",
    kickerColor: "#a9c5b8",
    kicker: "HOME CARE · 服務說明",
    title: "復能與延伸方案說明",
    bodyContents: [
      buildBulletBlock_("01", "公費居家復能流程", CONCIERGE_COPY.ltcGuidePublic, "#3f6f63"),
      buildBulletBlock_("02", "結案銜接自費延續訓練", CONCIERGE_COPY.ltcGuideExtension, "#3f6f63"),
      buildBulletBlock_(
        "03",
        "照顧者也能安心交接",
        "家屬或海外親友可透過此官方 LINE 綁定長輩編號（如 SR-0001），即時掌握提醒與後續規劃。",
        "#7c5340"
      )
    ]
  });

  return {
    type: "flex",
    altText: "【智理】復能與延伸方案說明",
    contents: bubble,
    quickReply: buildConciergeQuickReply_([
      { label: "🏠 長照復能聯繫", text: "長照聯繫" },
      { label: "🤝 醫療轉介諮詢", text: "轉介" },
      { label: "✨ 新客服務指南", text: "新客指南" }
    ])
  };
}

function buildReferralFlex_() {
  var bubble = buildConciergeBubble_({
    headerBg: "#192039",
    kickerColor: "#e3b5a1",
    kicker: "PARTNER CLINIC · 診所合作",
    title: "🤝 醫療轉介與保險理賠指南",
    bodyContents: [
      {
        type: "text",
        text: CONCIERGE_COPY.referralNote,
        size: "md",
        color: "#1e293b",
        wrap: true
      },
      { type: "separator", color: "#e6e0d4" },
      buildBulletBlock_(
        "👉",
        "請簡單留言您的需求",
        "告訴我您目前的「不適部位」或「想確認的保險類型」，我會為您評估並說明最適合的轉介流程喔！",
        "#192039"
      ),
      {
        type: "text",
        text: "※ 診斷評估與證明文件皆由合作醫療診所醫師專業判斷開立，本帳號僅提供轉介與流程說明協助。",
        size: "xs",
        color: "#64748b",
        wrap: true
      }
    ]
  });

  return {
    type: "flex",
    altText: "🤝【醫療轉介與保險理賠指南】",
    contents: bubble,
    quickReply: buildConciergeQuickReply_([
      { label: "🏠 長照復能聯繫", text: "長照聯繫" },
      { label: "📋 復能與延伸方案", text: "長照指南" },
      { label: "✨ 新客服務指南", text: "新客指南" }
    ])
  };
}

function buildFirstVisitGuideFlex_() {
  var bubble = buildConciergeBubble_({
    headerBg: "#192039",
    kickerColor: "#e3b5a1",
    kicker: "FIRST VISIT · 初訪引導",
    title: "✨ 初訪服務指南",
    bodyContents: [
      buildBulletBlock_("01", "約 40 分鐘動作評估與規劃", CONCIERGE_COPY.firstVisitOverview, "#192039"),
      buildBulletBlock_(
        "02",
        "行前準備與到場說明",
        "建議提前 5–10 分鐘抵達；初次來訪可先於線上預填評估表，現場無須重複填寫。",
        "#7c5340"
      )
    ],
    footerButtons: [
      {
        type: "button",
        style: "primary",
        color: "#192039",
        height: "sm",
        action: {
          type: "uri",
          label: "📅 查看可用預約時段",
          uri: RECOVERY_DASHBOARD_URL
        }
      },
      {
        type: "button",
        style: "secondary",
        color: "#f3e3d9",
        height: "sm",
        action: {
          type: "uri",
          label: "📝 預填首次行前評估表",
          uri: MEDICAL_INTAKE_BASE_URL
        }
      }
    ]
  });

  return {
    type: "flex",
    altText: "【智理】初訪服務指南",
    contents: bubble,
    quickReply: buildConciergeQuickReply_([
      { label: "🤝 醫療轉介諮詢", text: "轉介" },
      { label: "🎫 專屬會員專區", text: "會員專區" },
      { label: "📍 位置與交通", text: "交通" }
    ])
  };
}

function buildBindSuccessFlex_(bindRes) {
  var displayId = formatContactDisplay_(bindRes.id);
  var bodyRows = [
    {
      type: "box",
      layout: "vertical",
      backgroundColor: "#ecfdf5",
      borderColor: "#06C755",
      borderWidth: "1px",
      cornerRadius: "12px",
      paddingAll: "14px",
      contents: [
        {
          type: "text",
          text: "💚 專屬提醒徽章：已點亮開通",
          color: "#057a35",
          size: "md",
          weight: "bold",
          wrap: true
        },
        {
          type: "text",
          text: "未來每次預約前一日 13:30，系統將自動發送提醒卡片至此對話。",
          color: "#065f46",
          size: "sm",
          margin: "xs",
          wrap: true
        }
      ]
    },
    {
      type: "box",
      layout: "vertical",
      spacing: "sm",
      contents: [
        buildFlexRow_("綁定姓名", bindRes.name || displayId),
        buildFlexRow_(bindRes.isElderCode ? "長輩編號" : "聯絡號碼", displayId)
      ]
    }
  ];

  if (bindRes.isElderCode) {
    bodyRows.push({
      type: "text",
      text: "👨‍👩‍👧 同一組 LINE 帳號可同時綁定本人手機與多位長輩編號，查詢預約與堂數會一併彙整顯示。",
      size: "sm",
      color: "#475569",
      wrap: true
    });
  }

  var bubble = buildConciergeBubble_({
    headerBg: "#0f2e24",
    kickerColor: "#6ee7b7",
    kicker: "LINE REMINDER · ACTIVATED",
    title: "💚 專屬提醒徽章已點亮開通",
    bodyContents: bodyRows
  });

  return {
    type: "flex",
    altText: "【智理】專屬提醒徽章已點亮開通",
    contents: bubble,
    quickReply: buildConciergeQuickReply_([
      { label: "📅 我的預約", text: "我的預約" },
      { label: "🎟️ 我的堂數", text: "我的堂數" },
      { label: "🌿 課後建議", text: "課後建議" },
      { label: "🎫 專屬會員專區", text: "會員專區" }
    ])
  };
}

function buildUnboundNudgeFlex_(focusElder, hasExistingProfile) {
  var oaBindDeepLink =
    "https://line.me/R/oaMessage/" +
    encodeURIComponent(LINE_OA_BASIC_ID) +
    "/?" +
    encodeURIComponent("綁定 ");

  var bubble = buildConciergeBubble_({
    headerBg: "#192039",
    kickerColor: "#e3b5a1",
    kicker: focusElder ? "FAMILY CARE · 長輩編號綁定" : "MEMBER PASS · 待解鎖提醒徽章",
    title: hasExistingProfile
      ? "👨‍👩‍👧 再新增綁定長輩會員編號"
      : "✦ 尚未點亮您的專屬提醒徽章",
    bodyContents: [
      {
        type: "text",
        text: focusElder
          ? "家屬或海外親友可直接輸入長輩會員識別卡上的編號（例如：綁定 SR-0001），即可免費接收長輩預約前一日自動提醒。"
          : "點亮後可享「預約前一日 13:30 自動提醒」，並隨時在此自助查詢預約、套票堂數與課後居家建議。",
        size: "md",
        color: "#1e293b",
        wrap: true
      },
      buildBulletBlock_(
        "1",
        "一般會員綁定方式",
        "直接回覆：綁定 0912345678\n（換成您留存的 10 碼手機）",
        "#192039"
      ),
      buildBulletBlock_(
        "2",
        "無手機長輩／家屬代管",
        "直接回覆：綁定 SR-0001\n（輸入會員識別卡上的編號，支援 1 人綁定多位家人）",
        "#3f6f63"
      )
    ],
    footerButtons: [
      {
        type: "button",
        style: "primary",
        color: "#06C755",
        height: "sm",
        action: {
          type: "uri",
          label: "💬 一鍵帶入「綁定 」指令",
          uri: oaBindDeepLink
        }
      }
    ]
  });

  return {
    type: "flex",
    altText: "✦ 點亮您的專屬提醒徽章（輸入綁定 09xxxxxxxx 或 綁定 SR-0001）",
    contents: bubble,
    quickReply: buildConciergeQuickReply_([
      { label: "✨ 新客服務指南", text: "新客指南" },
      { label: "🏠 長照復能聯繫", text: "長照聯繫" }
    ])
  };
}

function buildMemberHubFlex_(idToken, boundList) {
  var primary = boundList[0];
  var primaryId = normalizeContactId_(primary.phone || primary.id);
  var passportUrl =
    RECOVERY_DASHBOARD_URL +
    "/?tab=passport&phone=" +
    encodeURIComponent(primaryId) +
    "&name=" +
    encodeURIComponent(primary.name || "");

  var bodyContents = [
    {
      type: "box",
      layout: "vertical",
      backgroundColor: "#ecfdf5",
      borderColor: "#06C755",
      borderWidth: "1px",
      cornerRadius: "12px",
      paddingAll: "14px",
      contents: [
        {
          type: "text",
          text: "💚 提醒徽章：已點亮開通",
          color: "#057a35",
          size: "md",
          weight: "bold"
        },
        {
          type: "text",
          text: "已綁定 " + boundList.length + " 位檔案，預約前一日 13:30 自動提醒中。",
          color: "#065f46",
          size: "sm",
          margin: "xs",
          wrap: true
        }
      ]
    }
  ];

  for (var i = 0; i < boundList.length && i < 5; i++) {
    var c = boundList[i];
    var cid = normalizeContactId_(c.phone || c.id);
    var dispId = formatContactDisplay_(cid);
    var isElder = isMemberCodeId_(cid) || Boolean(c.noPhone);
    var badge =
      resolveSessionSummaryText_(idToken, c) ||
      (isElder ? "長照／專屬照護檔案（提醒已開通）" : "單次預約檔案（提醒已開通）");
    var roleLabel = isElder ? "長輩檔案" : "會員檔案";
    bodyContents.push(
      buildBulletBlock_(
        isElder ? "🪪" : "👤",
        (c.name || dispId) + "（" + dispId + "）",
        roleLabel + " · " + badge,
        "#192039"
      )
    );
  }

  var bubble = buildConciergeBubble_({
    headerBg: "#192039",
    kickerColor: "#e3b5a1",
    kicker: "MEMBER HUB · 專屬會員專區",
    title: "您的數位會員識別與提醒狀態",
    bodyContents: bodyContents,
    footerButtons: [
      {
        type: "button",
        style: "primary",
        color: "#192039",
        height: "sm",
        action: {
          type: "uri",
          label: "📖 開啟線上恢復護照",
          uri: passportUrl
        }
      }
    ]
  });

  return {
    type: "flex",
    altText: "【智理】專屬會員專區（已點亮提醒徽章）",
    contents: bubble,
    quickReply: buildConciergeQuickReply_([
      { label: "📅 我的預約", text: "我的預約" },
      { label: "🎟️ 我的堂數", text: "我的堂數" },
      { label: "🌿 課後建議", text: "課後建議" },
      { label: "🪪 綁定長輩編號", text: "綁定長輩編號" },
      { label: "📍 位置與交通", text: "交通" }
    ])
  };
}

function buildSessionsFlex_(idToken, boundList) {
  var bodyContents = [];
  for (var i = 0; i < boundList.length && i < 5; i++) {
    var customer = boundList[i];
    var cid = normalizeContactId_(customer.phone || customer.id);
    var dispId = formatContactDisplay_(cid);
    var ownRem = Number(customer.remainingSessions || 0);
    var ownTot = Number(customer.totalSessions || 0);
    var summary = "目前尚無啟用中的套票堂數紀錄。";
    if (ownTot > 0 || ownRem > 0) {
      summary = "目前剩餘：" + ownRem + " / " + ownTot + " 堂";
    } else if (customer.sharedPackageHolderPhone) {
      var holder = getFirestoreCustomer_(idToken, normalizeContactId_(customer.sharedPackageHolderPhone));
      if (holder) {
        summary =
          "共用主卡人：" + (holder.name || formatContactDisplay_(holder.phone)) +
          "\n主卡剩餘：" + Number(holder.remainingSessions || 0) + " / " + Number(holder.totalSessions || 0) + " 堂";
      }
    }
    bodyContents.push(
      buildBulletBlock_("🎟️", (customer.name || dispId) + "（" + dispId + "）", summary, "#192039")
    );
  }

  var primary = boundList[0];
  var primaryId = normalizeContactId_(primary.phone || primary.id);
  var passportUrl =
    RECOVERY_DASHBOARD_URL +
    "/?tab=passport&phone=" +
    encodeURIComponent(primaryId) +
    "&name=" +
    encodeURIComponent(primary.name || "");

  var bubble = buildConciergeBubble_({
    headerBg: "#192039",
    kickerColor: "#e3b5a1",
    kicker: "SESSION LEDGER · 套票存摺",
    title: "您的套票堂數明細",
    bodyContents: bodyContents,
    footerButtons: [
      {
        type: "button",
        style: "primary",
        color: "#192039",
        height: "sm",
        action: {
          type: "uri",
          label: "📖 查看完整扣堂明細",
          uri: passportUrl
        }
      }
    ]
  });

  return {
    type: "flex",
    altText: "【智理】您的套票堂數明細",
    contents: bubble,
    quickReply: buildConciergeQuickReply_([
      { label: "📅 我的預約", text: "我的預約" },
      { label: "🌿 課後建議", text: "課後建議" },
      { label: "🎫 專屬會員專區", text: "會員專區" }
    ])
  };
}

function buildHomeworkFlex_(idToken, boundList) {
  var bodyContents = [];
  for (var i = 0; i < boundList.length && i < 3; i++) {
    var customer = boundList[i];
    var cid = normalizeContactId_(customer.phone || customer.id);
    var dispId = formatContactDisplay_(cid);
    var latest = queryLatestCustomerHomework_(idToken, cid);
    if (latest && latest.homework) {
      var hwText = String(latest.homework).trim().slice(0, 800);
      bodyContents.push(
        buildBulletBlock_(
          "🌿",
          (customer.name || dispId) + "｜" + (latest.date || "近期紀錄"),
          "顧問：" + (latest.advisorName || "專屬顧問") + "\n\n" + hwText,
          "#3f6f63"
        )
      );
    } else {
      bodyContents.push(
        buildBulletBlock_(
          "🌿",
          customer.name || dispId,
          "目前尚無已建檔的課後居家建議。完成服務後，專屬保養與活動建議會自動同步至此！",
          "#64748b"
        )
      );
    }
  }

  var bubble = buildConciergeBubble_({
    headerBg: "#162d38",
    kickerColor: "#a9c5b8",
    kicker: "HOME CARE NOTE · 課後建議",
    title: "專屬居家保養與活動建議",
    bodyContents: bodyContents
  });

  return {
    type: "flex",
    altText: "【智理】專屬居家保養與活動建議",
    contents: bubble,
    quickReply: buildConciergeQuickReply_([
      { label: "📅 我的預約", text: "我的預約" },
      { label: "🎟️ 我的堂數", text: "我的堂數" },
      { label: "🎫 專屬會員專區", text: "會員專區" }
    ])
  };
}

function buildLocationFlex_(mapsUrl) {
  var safeMapsUrl = mapsUrl || DEFAULT_MAPS_URL;
  var bubble = buildConciergeBubble_({
    headerBg: "#192039",
    kickerColor: "#e3b5a1",
    kicker: "LOCATION · 抵達指引",
    title: "📍 位置與交通資訊",
    bodyContents: [
      {
        type: "text",
        text: CONCIERGE_COPY.arrivalNote,
        size: "md",
        color: "#1e293b",
        wrap: true
      },
      {
        type: "text",
        text: "如需停車位資訊或臨時協助，請直接打字留言。",
        size: "sm",
        color: "#475569",
        wrap: true
      }
    ],
    footerButtons: [
      {
        type: "button",
        style: "primary",
        color: "#192039",
        height: "sm",
        action: {
          type: "uri",
          label: "🗺️ 開啟 Google 地圖導航",
          uri: safeMapsUrl
        }
      }
    ]
  });

  return {
    type: "flex",
    altText: "【智理】位置與交通資訊",
    contents: bubble,
    quickReply: buildConciergeQuickReply_([
      { label: "📅 我的預約", text: "我的預約" },
      { label: "✨ 新客服務指南", text: "新客指南" },
      { label: "🎫 專屬會員專區", text: "會員專區" }
    ])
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

function buildClientReminderText_(appt, tomorrowStr, weekday, normPhone, needsIntake, isElder) {
  var dispId = formatContactDisplay_(normPhone);
  var lines = [
    isElder ? "🌿【智理・家屬明日預約提醒】" : "🌿【智理運動恢復・明日預約提醒】",
    "",
    isElder
      ? "提醒您明日【" + (appt.name || "長輩") + "（" + dispId + "）】有預約："
      : (appt.name || "貴賓") + " 您好！提醒您明天在智理的預約：",
    "📅 日期：" + tomorrowStr + " (週" + weekday + ")",
    "⏰ 時間：" + (appt.exactDisplayTime || appt.gasTime || "請見預約紀錄"),
    "✨ 項目：" + (appt.serviceType || "運動恢復服務")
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
  lines.push("📍 " + CONCIERGE_COPY.arrivalNote);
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

function bindCustomerLineUser_(idToken, rawId, lineUserId) {
  var cleanId = normalizeContactId_(rawId);
  var isElderCode = isMemberCodeId_(cleanId);
  try {
    var nowIso = new Date().toISOString();
    var existing = getFirestoreCustomer_(idToken, cleanId);
    var resolvedName = existing && existing.name ? String(existing.name).trim() : cleanId;
    var appts = null;

    if (!existing && isElderCode) {
      try {
        appts = queryUpcomingAppointmentsByPhone_(idToken, cleanId, "2020-01-01");
      } catch (e0) {
        appts = [];
      }
      if (!appts || appts.length === 0) {
        return { ok: false, notFound: true, name: cleanId, id: cleanId, isElderCode: true };
      }
    }

    var fields = {
      phone: { stringValue: cleanId },
      lineUserId: { stringValue: lineUserId },
      lineBoundAt: { stringValue: nowIso }
    };
    var maskParams = [
      "updateMask.fieldPaths=phone",
      "updateMask.fieldPaths=lineUserId",
      "updateMask.fieldPaths=lineBoundAt"
    ];

    if (!existing || !existing.name || existing.name === cleanId) {
      try {
        if (appts === null) {
          appts = queryUpcomingAppointmentsByPhone_(idToken, cleanId, "2020-01-01");
        }
        if (appts && appts.length > 0 && appts[appts.length - 1].name) {
          resolvedName = String(appts[appts.length - 1].name).trim();
        }
      } catch (e) {}
      fields.name = { stringValue: resolvedName };
      maskParams.push("updateMask.fieldPaths=name");
    }

    var url = firestoreBaseUrl_() + "/customers/" + encodeURIComponent(cleanId) + "?" + maskParams.join("&");
    var res = UrlFetchApp.fetch(url, {
      method: "patch",
      contentType: "application/json",
      headers: { Authorization: "Bearer " + idToken },
      payload: JSON.stringify({ fields: fields }),
      muteHttpExceptions: true
    });
    return {
      ok: res.getResponseCode() >= 200 && res.getResponseCode() < 300,
      name: resolvedName,
      id: cleanId,
      isElderCode: isElderCode
    };
  } catch (err) {
    console.log("寫入 LINE 綁定失敗：" + err);
    return { ok: false, name: cleanId, id: cleanId, isElderCode: isElderCode };
  }
}

function findCustomersByLineUserId_(idToken, lineUserId) {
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
          limit: 5
        }
      }),
      muteHttpExceptions: true
    });
    var rows = JSON.parse(res.getContentText() || "[]");
    var list = [];
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].document) list.push(parseFsDoc_(rows[i].document));
    }
    list.sort(function (a, b) {
      var aId = normalizeContactId_(a.phone || a.id);
      var bId = normalizeContactId_(b.phone || b.id);
      var aCode = isMemberCodeId_(aId) ? 1 : 0;
      var bCode = isMemberCodeId_(bId) ? 1 : 0;
      if (aCode !== bCode) return aCode - bCode;
      return aId.localeCompare(bId);
    });
    return list;
  } catch (err) {
    return [];
  }
}

function findCustomerByLineUserId_(idToken, lineUserId) {
  var list = findCustomersByLineUserId_(idToken, lineUserId);
  return list.length > 0 ? list[0] : null;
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

function toHalfWidthAscii_(raw) {
  return String(raw || "")
    .replace(/[０-９Ａ-Ｚａ-ｚ]/g, function (ch) {
      return String.fromCharCode(ch.charCodeAt(0) - 0xfee0);
    })
    .replace(/－/g, "-");
}

function normalizeContactId_(raw) {
  var clean = toHalfWidthAscii_(raw).trim().replace(/[\s\-()]/g, "");
  if (/^SR\d{4,}$/i.test(clean)) return clean.toUpperCase();
  return clean;
}

function isMemberCodeId_(raw) {
  return /^SR\d{4,}$/.test(normalizeContactId_(raw));
}

function isMobilePhone_(raw) {
  return /^09\d{8}$/.test(normalizeContactId_(raw));
}

function formatContactDisplay_(raw) {
  var clean = normalizeContactId_(raw);
  if (/^09\d{8}$/.test(clean)) {
    return clean.slice(0, 4) + "-" + clean.slice(4, 7) + "-" + clean.slice(7);
  }
  if (/^SR(\d{4,})$/.test(clean)) {
    return "SR-" + clean.slice(2);
  }
  if (/^02\d{8}$/.test(clean)) {
    return "02-" + clean.slice(2, 6) + "-" + clean.slice(6);
  }
  if (/^0[3-8]\d{7,8}$/.test(clean)) {
    return clean.slice(0, 2) + "-" + clean.slice(2);
  }
  return String(raw || clean || "");
}

function normalizePhone_(raw) {
  return normalizeContactId_(raw);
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

// ==========================================
// 🎨 一鍵部署旗艦雙軌圖文選單（2500×1686・上排長照／下排低調恢復與會員）
// 使用方式：將最新 PNG 部署至 Vercel 後，於 Apps Script 選取 setupFlagshipRichMenu 執行一次即可！
// ==========================================
function setupFlagshipRichMenu() {
  if (!LINE_CHANNEL_ACCESS_TOKEN || LINE_CHANNEL_ACCESS_TOKEN.indexOf("請貼回") !== -1) {
    throw new Error("請先填入正確的 LINE_CHANNEL_ACCESS_TOKEN 後再執行 setupFlagshipRichMenu()");
  }

  var authHeaders = {
    Authorization: "Bearer " + LINE_CHANNEL_ACCESS_TOKEN
  };

  var menuBody = {
    size: { width: 2500, height: 1686 },
    selected: true,
    name: "智理旗艦選單 v1",
    chatBarText: "點此開啟服務選單",
    areas: [
      {
        bounds: { x: 0, y: 0, width: 833, height: 843 },
        action: { type: "message", label: "長照復能聯繫", text: "長照聯繫" }
      },
      {
        bounds: { x: 833, y: 0, width: 834, height: 843 },
        action: { type: "message", label: "復能與延伸方案", text: "長照指南" }
      },
      {
        bounds: { x: 1667, y: 0, width: 833, height: 843 },
        action: { type: "message", label: "醫療轉介諮詢", text: "轉介" }
      },
      {
        bounds: { x: 0, y: 843, width: 833, height: 843 },
        action: { type: "message", label: "新客服務指南", text: "新客指南" }
      },
      {
        bounds: { x: 833, y: 843, width: 834, height: 843 },
        action: { type: "uri", label: "預約時段查詢", uri: RECOVERY_DASHBOARD_URL }
      },
      {
        bounds: { x: 1667, y: 843, width: 833, height: 843 },
        action: { type: "message", label: "專屬會員專區", text: "會員專區" }
      }
    ]
  };

  // 1. 建立 Rich Menu 結構
  var createRes = UrlFetchApp.fetch("https://api.line.me/v2/bot/richmenu", {
    method: "post",
    contentType: "application/json",
    headers: authHeaders,
    payload: JSON.stringify(menuBody),
    muteHttpExceptions: true
  });
  if (createRes.getResponseCode() < 200 || createRes.getResponseCode() >= 300) {
    throw new Error("建立 Rich Menu 失敗 (" + createRes.getResponseCode() + ")：" + createRes.getContentText());
  }
  var created = JSON.parse(createRes.getContentText() || "{}");
  var richMenuId = created.richMenuId;
  if (!richMenuId) {
    throw new Error("未取得 richMenuId：" + createRes.getContentText());
  }

  // 2. 下載旗艦圖文選單 PNG（確認小於 1MB）
  var imgRes = UrlFetchApp.fetch(FLAGSHIP_RICH_MENU_IMAGE_URL, { muteHttpExceptions: true });
  if (imgRes.getResponseCode() !== 200) {
    throw new Error(
      "下載圖文選單圖片失敗 (" + imgRes.getResponseCode() + ")，請確認已 push 至 Vercel：" + FLAGSHIP_RICH_MENU_IMAGE_URL
    );
  }
  var imgBytes = imgRes.getBlob().getBytes();
  if (imgBytes.length > 1048576) {
    throw new Error("圖文選單圖片超過 1MB 限制（" + imgBytes.length + " bytes）");
  }

  // 3. 上傳 PNG 至 LINE api-data 端點
  var uploadRes = UrlFetchApp.fetch(
    "https://api-data.line.me/v2/bot/richmenu/" + encodeURIComponent(richMenuId) + "/content",
    {
      method: "post",
      contentType: "image/png",
      headers: authHeaders,
      payload: imgBytes,
      muteHttpExceptions: true
    }
  );
  if (uploadRes.getResponseCode() < 200 || uploadRes.getResponseCode() >= 300) {
    throw new Error("上傳圖文選單圖片失敗 (" + uploadRes.getResponseCode() + ")：" + uploadRes.getContentText());
  }

  // 4. 設為所有好友預設選單
  var defaultRes = UrlFetchApp.fetch(
    "https://api.line.me/v2/bot/user/all/richmenu/" + encodeURIComponent(richMenuId),
    {
      method: "post",
      headers: authHeaders,
      muteHttpExceptions: true
    }
  );
  if (defaultRes.getResponseCode() < 200 || defaultRes.getResponseCode() >= 300) {
    throw new Error("設為預設圖文選單失敗 (" + defaultRes.getResponseCode() + ")：" + defaultRes.getContentText());
  }

  console.log(
    "✅ 旗艦雙軌圖文選單已成功部署並設為全體預設！richMenuId=" + richMenuId + " (" + imgBytes.length + " bytes)"
  );
  return richMenuId;
}
