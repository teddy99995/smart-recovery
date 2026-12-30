import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where
} from 'firebase/firestore';
import { getLocalDateStr, normalizeContact } from './shared';

export const TEST_CLIENT_PHONES = ['0900000001', '0900000002'];
export const TEST_CLIENT_PHONE_SET = new Set(TEST_CLIENT_PHONES);

export const TEST_CLIENT_PROFILES = [
  {
    phone: '0900000001',
    displayPhone: '0900-000-001',
    name: '林明（測試個案）',
    verifyHint: '林 或 測試',
    roleLabel: '主卡套票 8/10 堂・密集調整期',
    summary: '含 4 筆緊繃趨勢曲線、2 筆前後身體圖、課後建議、禮賓偏好、今日與明日預約'
  },
  {
    phone: '0900000002',
    displayPhone: '0900-000-002',
    name: '林家安（測試個案）',
    verifyHint: '林 或 家安',
    roleLabel: '家人共用副卡・常態保養期',
    summary: '共用林明套票、首次評估行前預填示範、今日預約與新評估提示'
  }
];

export const isTestClientPhone = (raw = '') =>
  TEST_CLIENT_PHONE_SET.has(normalizeContact(raw || ''));

export const isTestClientRecord = (record) => {
  if (!record || typeof record !== 'object') return false;
  if (record.isTestClient) return true;
  if (typeof record.id === 'string' && record.id.startsWith('test_')) return true;
  return isTestClientPhone(record.phone || record.customerPhone || record.id || '');
};

const getOffsetTaipeiDate = (offsetDays) => {
  const baseStr = getLocalDateStr();
  const parts = String(baseStr || '').split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return baseStr;
  }
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + offsetDays));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
    dt.getUTCDate()
  ).padStart(2, '0')}`;
};

const generateDemoBodyMapOverlay = (variant = 'before') => {
  if (typeof document === 'undefined') return '';
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 1000;
    canvas.height = 600;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    const drawSpot = (cx, cy, rx, ry, color, rot = 0) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.restore();
    };

    if (variant === 'before') {
      // 正面右肩與上斜方肌標記（紅＋黃）
      drawSpot(340, 175, 26, 16, 'rgba(239, 68, 68, 0.55)', -0.25);
      drawSpot(340, 192, 34, 14, 'rgba(245, 158, 11, 0.42)', -0.15);
      // 背面右肩胛與下背標記（紅＋黃）
      drawSpot(685, 185, 32, 22, 'rgba(239, 68, 68, 0.55)', 0.2);
      drawSpot(685, 210, 26, 18, 'rgba(245, 158, 11, 0.48)', 0.1);
      drawSpot(735, 285, 36, 20, 'rgba(245, 158, 11, 0.50)', -0.1);
    } else {
      // 調整後僅保留右肩輕度淡黃色標記
      drawSpot(685, 185, 18, 13, 'rgba(245, 158, 11, 0.38)', 0.15);
    }

    return canvas.toDataURL('image/png');
  } catch {
    return '';
  }
};

const generateDemoSignaturePng = () => {
  if (typeof document === 'undefined') return '';
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 240;
    canvas.height = 80;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    ctx.fillStyle = 'rgba(255, 255, 255, 0)';
    ctx.fillRect(0, 0, 240, 80);
    ctx.strokeStyle = '#192039';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(42, 46);
    ctx.quadraticCurveTo(64, 24, 78, 48);
    ctx.quadraticCurveTo(92, 62, 108, 34);
    ctx.moveTo(118, 38);
    ctx.lineTo(148, 34);
    ctx.moveTo(132, 20);
    ctx.quadraticCurveTo(136, 44, 128, 60);
    ctx.moveTo(154, 48);
    ctx.quadraticCurveTo(174, 26, 198, 44);
    ctx.stroke();
    return canvas.toDataURL('image/png');
  } catch {
    return '';
  }
};

export const purgeTestClientsData = async (db) => {
  if (!db) return 0;
  const queryTasks = [
    getDocs(query(collection(db, 'appointments'), where('phone', 'in', TEST_CLIENT_PHONES))),
    getDocs(query(collection(db, 'appointments'), where('isTestClient', '==', true))),
    getDocs(query(collection(db, 'medical_records'), where('phone', 'in', TEST_CLIENT_PHONES))),
    getDocs(query(collection(db, 'medical_records'), where('isTestClient', '==', true))),
    getDocs(query(collection(db, 'revenueRecords'), where('customerPhone', 'in', TEST_CLIENT_PHONES))),
    getDocs(query(collection(db, 'revenueRecords'), where('isTestClient', '==', true))),
    getDocs(query(collection(db, 'waitlist'), where('phone', 'in', TEST_CLIENT_PHONES))),
    getDocs(query(collection(db, 'waitlist'), where('isTestClient', '==', true))),
    getDocs(query(collection(db, 'customers'), where('isTestClient', '==', true))),
    getDocs(query(collection(db, 'customerMemos'), where('isTestClient', '==', true)))
  ].map((p) => p.catch(() => ({ docs: [] })));

  const snaps = await Promise.all(queryTasks);
  const refMap = new Map();

  for (const snap of snaps) {
    for (const d of snap.docs || []) {
      refMap.set(d.ref.path, d.ref);
    }
  }

  for (const phone of TEST_CLIENT_PHONES) {
    const custRef = doc(db, 'customers', phone);
    const memoRef = doc(db, 'customerMemos', phone);
    refMap.set(custRef.path, custRef);
    refMap.set(memoRef.path, memoRef);
  }

  const refs = Array.from(refMap.values());
  await Promise.all(refs.map((r) => deleteDoc(r).catch(() => {})));
  return refs.length;
};

export const seedTestClientsData = async (db, { advisorId = 'ted', advisorName = 'Ted' } = {}) => {
  if (!db) return;
  await purgeTestClientsData(db);

  const dMinus21 = getOffsetTaipeiDate(-21);
  const dMinus14 = getOffsetTaipeiDate(-14);
  const dMinus7 = getOffsetTaipeiDate(-7);
  const todayStr = getOffsetTaipeiDate(0);
  const tomorrowStr = getOffsetTaipeiDate(1);
  const nowIso = new Date().toISOString();

  const beforeMap = generateDemoBodyMapOverlay('before');
  const afterMap = generateDemoBodyMapOverlay('after');
  const demoSig = generateDemoSignaturePng();

  const resolvedAdvId = advisorId || 'ted';
  const resolvedAdvName = advisorName || 'Ted';

  const packageLogDeposit = {
    type: 'deposit_add',
    date: dMinus21,
    time: '14:45',
    targetName: '林明（測試個案）',
    holderName: '林明（測試個案）',
    holderPhone: '0900000001',
    serviceType: '10次套票 (9折) (+10堂)',
    amount: 16200,
    paymentMethod: '轉帳',
    advisorName: resolvedAdvName,
    remainingAfter: 10
  };
  const packageLogSelf = {
    type: 'self_deduct',
    date: dMinus14,
    time: '15:00-16:00',
    targetName: '林明（測試個案）',
    holderName: '林明（測試個案）',
    holderPhone: '0900000001',
    serviceType: '標準單堂 (60分)',
    advisorName: resolvedAdvName,
    remainingAfter: 9
  };
  const packageLogFamily = {
    type: 'family_deduct',
    date: dMinus7,
    time: '15:00-16:00',
    targetName: '林家安（測試個案）',
    holderName: '林明（測試個案）',
    holderPhone: '0900000001',
    serviceType: '標準單堂 (60分)',
    advisorName: resolvedAdvName,
    remainingAfter: 8
  };

  await Promise.all([
    // 1. 測試個案主卡：林明（0900-000-001）
    setDoc(doc(db, 'customers', '0900000001'), {
      isTestClient: true,
      name: '林明（測試個案）',
      phone: '0900000001',
      gender: 'male',
      birthday: '1991-06-15',
      occupation: '軟體工程師（久坐辦公）',
      sportsHabit: '週跑 3 次・重訓',
      injuryHistory: '右肩曾拉傷（已恢復），久坐易下背緊繃',
      totalSessions: 10,
      remainingSessions: 8,
      tags: ['green'],
      conciergeTags: ['pressure_deep', 'prefer_quiet', 'warn_before_deep'],
      conciergeNote: '偏好先說明動作原理，右肩加強前請先提醒（測試示範）',
      signature: demoSig,
      lastPainLevel: 3,
      intakeCompletedAt: `${dMinus21}T10:00:00.000Z`,
      hasNewIntake: false,
      note: '測試個案主卡：可供練習報到、改期、套票扣堂與服務紀錄。',
      packageLogs: [packageLogDeposit, packageLogSelf, packageLogFamily],
      createdAt: nowIso
    }),

    // 2. 測試個案家人共用副卡：林家安（0900-000-002）
    setDoc(doc(db, 'customers', '0900000002'), {
      isTestClient: true,
      name: '林家安（測試個案）',
      phone: '0900000002',
      gender: 'female',
      birthday: '1993-09-20',
      occupation: '室內設計師',
      sportsHabit: '皮拉提斯・慢跑',
      injuryHistory: '無重大舊傷，久站腰部較易緊繃',
      sharedPackageHolderPhone: '0900000001',
      sharedPackageHolderName: '林明（測試個案）',
      totalSessions: 0,
      remainingSessions: 0,
      tags: ['yellow'],
      conciergeTags: ['pressure_gentle', 'need_blanket', 'warm_water'],
      conciergeNote: '家人共用套票副卡示範，怕冷可準備毛毯（測試示範）',
      lastPainLevel: 5,
      hasNewIntake: true,
      packageLogs: [packageLogFamily],
      createdAt: nowIso
    }),

    // 3. 內部備忘與恢復階段狀態
    setDoc(doc(db, 'customerMemos', '0900000001'), {
      isTestClient: true,
      status: 'active',
      text: '【測試個案】密集調整期示範客檔，可供團隊練習完整流程。'
    }),
    setDoc(doc(db, 'customerMemos', '0900000002'), {
      isTestClient: true,
      status: 'maintenance',
      text: '【測試個案】常態保養期與家人共用副卡示範客檔。'
    }),

    // 4. 預約紀錄（含 3 筆歷史趨勢、2 筆今日演練、1 筆明日提醒示範）
    setDoc(doc(db, 'appointments', 'test_appt_001_hist1'), {
      isTestClient: true,
      name: '林明（測試個案）',
      phone: '0900000001',
      date: dMinus21,
      timeSlots: ['14:00-14:30', '14:30-15:00'],
      exactDisplayTime: '14:00-14:40',
      gasTime: '14:00-14:40',
      durationMinutes: 40,
      advisorId: resolvedAdvId,
      advisorName: resolvedAdvName,
      customerType: '首次評估',
      isFirstTime: 'yes',
      serviceType: '首次評估 (40分)',
      status: '已完成',
      isRecordWritten: true,
      packageDeducted: true,
      deductedFromDocId: '0900000001',
      deductedFromPhone: '0900000001',
      deductedFromName: '林明（測試個案）',
      painLevel: 8,
      bodyParts: ['肩頸', '上背/下背'],
      intakeCompleted: true,
      needs: '測試示範：首次評估紀錄（緊繃度 8/10）',
      createdAt: `${dMinus21}T06:00:00.000Z`
    }),
    setDoc(doc(db, 'appointments', 'test_appt_001_hist2'), {
      isTestClient: true,
      name: '林明（測試個案）',
      phone: '0900000001',
      date: dMinus14,
      timeSlots: ['15:00-15:30', '15:30-16:00'],
      exactDisplayTime: '15:00-16:00',
      gasTime: '15:00-16:00',
      durationMinutes: 60,
      advisorId: resolvedAdvId,
      advisorName: resolvedAdvName,
      customerType: '舊客保養',
      isFirstTime: 'no',
      serviceType: '標準單堂 (60分)',
      status: '已完成',
      isRecordWritten: true,
      packageDeducted: true,
      deductedFromDocId: '0900000001',
      deductedFromPhone: '0900000001',
      deductedFromName: '林明（測試個案）',
      painLevel: 6,
      bodyParts: ['肩頸', '上背/下背'],
      needs: '測試示範：第二次調整（緊繃度下降至 6/10）',
      createdAt: `${dMinus14}T07:00:00.000Z`
    }),
    setDoc(doc(db, 'appointments', 'test_appt_001_hist3'), {
      isTestClient: true,
      name: '林明（測試個案）',
      phone: '0900000001',
      date: dMinus7,
      timeSlots: ['15:00-15:30', '15:30-16:00'],
      exactDisplayTime: '15:00-16:00',
      gasTime: '15:00-16:00',
      durationMinutes: 60,
      advisorId: resolvedAdvId,
      advisorName: resolvedAdvName,
      customerType: '舊客保養',
      isFirstTime: 'no',
      serviceType: '標準單堂 (60分)',
      status: '已完成',
      isRecordWritten: true,
      packageDeducted: true,
      deductedFromDocId: '0900000001',
      deductedFromPhone: '0900000001',
      deductedFromName: '林明（測試個案）',
      painLevel: 4,
      bodyParts: ['肩頸'],
      needs: '測試示範：第三次調整（緊繃度降至 4/10）',
      createdAt: `${dMinus7}T07:00:00.000Z`
    }),
    setDoc(doc(db, 'appointments', 'test_appt_001_today'), {
      isTestClient: true,
      name: '林明（測試個案）',
      phone: '0900000001',
      date: todayStr,
      timeSlots: ['14:00-14:30', '14:30-15:00'],
      exactDisplayTime: '14:00-15:00',
      gasTime: '14:00-15:00',
      durationMinutes: 60,
      advisorId: resolvedAdvId,
      advisorName: resolvedAdvName,
      customerType: '舊客保養',
      isFirstTime: 'no',
      serviceType: '標準單堂 (60分)',
      status: 'confirmed',
      isRecordWritten: false,
      packageDeducted: false,
      painLevel: 3,
      bodyParts: ['肩頸'],
      needs: '測試演練：可練習報到、改期、套票扣堂與寫服務紀錄',
      createdAt: nowIso
    }),
    setDoc(doc(db, 'appointments', 'test_appt_001_tomorrow'), {
      isTestClient: true,
      name: '林明（測試個案）',
      phone: '0900000001',
      date: tomorrowStr,
      timeSlots: ['16:00-16:30', '16:30-17:00'],
      exactDisplayTime: '16:00-17:00',
      gasTime: '16:00-17:00',
      durationMinutes: 60,
      advisorId: resolvedAdvId,
      advisorName: resolvedAdvName,
      customerType: '舊客保養',
      isFirstTime: 'no',
      serviceType: '標準單堂 (60分)',
      status: 'confirmed',
      clientConfirmed: true,
      isReminded: false,
      isRecordWritten: false,
      packageDeducted: false,
      needs: '測試演練：明日提醒與護照自助改期示範',
      createdAt: nowIso
    }),
    setDoc(doc(db, 'appointments', 'test_appt_002_today'), {
      isTestClient: true,
      name: '林家安（測試個案）',
      phone: '0900000002',
      date: todayStr,
      timeSlots: ['15:30-16:00', '16:00-16:30'],
      exactDisplayTime: '15:30-16:10',
      gasTime: '15:30-16:10',
      durationMinutes: 40,
      advisorId: resolvedAdvId,
      advisorName: resolvedAdvName,
      customerType: '首次評估',
      isFirstTime: 'yes',
      intakeCompleted: false,
      serviceType: '首次評估 (40分)',
      status: 'confirmed',
      isRecordWritten: false,
      packageDeducted: false,
      painLevel: 5,
      bodyParts: ['上背/下背', '骨盆/髖'],
      needs: '測試演練：家人共用副卡扣堂與首次行前預填示範',
      createdAt: nowIso
    }),

    // 5. 服務紀錄（含前後身體評估對比圖與課後建議）
    setDoc(doc(db, 'medical_records', 'test_rec_001_before'), {
      isTestClient: true,
      phone: '0900000001',
      name: '林明（測試個案）',
      date: dMinus21,
      advisorId: resolvedAdvId,
      advisorName: resolvedAdvName,
      complaint: '久坐電腦工作導致右側肩頸明顯緊繃，下背微痠，緊繃感約 8/10。',
      assessment: '右肩胛骨上提代償，胸大肌與上斜方肌張力偏高，胸椎伸展活動度受限。',
      treatment: '筋膜刀放鬆、特定激痛點按壓、胸椎活動度引導與運動按摩。',
      homework:
        '1. 每日睡前胸椎開胸伸展 2 組（每組 8 次）\n2. 電腦工作每 50 分鐘起身活動肩胛\n3. 局部熱敷 15 分鐘協助放鬆',
      note: '測試示範：Before 基準身體圖',
      bodyMapBase64: beforeMap,
      createdAt: `${dMinus21}T08:00:00.000Z`
    }),
    setDoc(doc(db, 'medical_records', 'test_rec_001_after'), {
      isTestClient: true,
      phone: '0900000001',
      name: '林明（測試個案）',
      date: dMinus7,
      advisorId: resolvedAdvId,
      advisorName: resolvedAdvName,
      complaint: '上週調整後下背已明顯舒緩，僅右側上斜方肌偶有微緊，緊繃感降至 4/10。',
      assessment: '肩胛下壓控制較前次穩定，胸椎旋轉角度提升，右側肩頸殘餘輕度張力。',
      treatment: 'MET 肌肉能量技術放鬆右肩頸、肩胛穩定肌群喚醒與筋膜延展。',
      homework:
        '1. 彈力帶肩胛後收訓練每日 2 組（每組 12 次）\n2. 跑步前後維持 10 分鐘動態暖身與伸展',
      note: '測試示範：After 對照身體圖',
      bodyMapBase64: afterMap,
      createdAt: `${dMinus7}T09:00:00.000Z`
    }),
    setDoc(doc(db, 'medical_records', 'test_rec_002_init'), {
      isTestClient: true,
      phone: '0900000002',
      name: '林家安（測試個案）',
      date: dMinus7,
      advisorId: resolvedAdvId,
      advisorName: resolvedAdvName,
      complaint: '長時間站立與繪圖後腰部與骨盆周圍偏緊。',
      assessment: '骨盆輕微前傾，髖屈肌群緊繃，核心支撐耐力待加強。',
      treatment: '運動按摩放鬆腰方肌與髖屈肌、骨盆中立位呼吸引導。',
      homework:
        '1. 每日早晚 90/90 髖關節活動度伸展 5 分鐘\n2. 久站時注意骨盆中立與雙腳平均受力',
      note: '測試示範：家人共用副卡服務紀錄',
      bodyMapBase64: afterMap,
      createdAt: `${dMinus7}T10:00:00.000Z`
    })
  ]);
};

export const ensureTestClientsSeeded = async (db, opts = {}) => {
  if (!db) return false;
  const snap = await getDoc(doc(db, 'customers', '0900000001'));
  if (snap.exists()) return false;
  await seedTestClientsData(db, opts);
  return true;
};
