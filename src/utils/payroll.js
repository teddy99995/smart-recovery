import { extractRecordDateStr } from './shared';

const toSafeNumber = (val) => {
  const n = Number(val);
  return Number.isFinite(n) ? n : 0;
};

/**
 * Unified payroll calculation shared with smart-ledger.
 * Returns { kpi, advisorStats, sortedServices, payrollList }
 */
export function calculateTeamPayroll({
  appointments = [],
  revenueRecords = [],
  teamMembers = [],
  payrollSnapshots = {},
  month,
  selectedAdvisorIds = null
}) {
  const advisorFilter = Array.isArray(selectedAdvisorIds) ? new Set(selectedAdvisorIds) : null;
  const kpi = { total: 0, new: 0, return: 0, totalHours: 0 };
  const advisorStats = {};
  const serviceStats = {};

  const ensureStats = (aid) => {
    if (!advisorStats[aid]) {
      advisorStats[aid] = {
        count: 0,
        hours: 0,
        newClientCount: 0,
        newCount: 0,
        revenue: 0,
        regularRevenue: 0,
        designatedRevenue: 0,
        addonRevenue: 0,
        addonCommission: 0,
        regularRate: 0.5,
        designatedRate: 0.6,
        laborPay: 0,
        bonus: 0,
        totalSalary: 0,
        isLocked: false,
        isPaid: false,
        paidAt: null,
        ledgerTxId: null
      };
    }
    return advisorStats[aid];
  };

  // 1. Appointments count, new clients & service hours
  appointments.forEach((appt) => {
    if (!appt || !appt.date || !appt.date.startsWith(month) || appt.status === '已取消') return;
    const aid = appt.advisorId || 'any';
    if (advisorFilter && !advisorFilter.has(aid)) return;

    kpi.total += 1;
    if (appt.customerType === '首次評估') kpi.new += 1;
    else kpi.return += 1;

    const stats = ensureStats(aid);
    stats.count += 1;
    if (appt.customerType === '首次評估') {
      stats.newClientCount += 1;
      stats.newCount += 1;
    }

    const slotsCount = Array.isArray(appt.timeSlots) && appt.timeSlots.length > 0
      ? appt.timeSlots.length
      : (appt.exactDisplayTime ? appt.exactDisplayTime.split(',').length : 1);
    const sessionHours = slotsCount * 0.5;
    stats.hours += sessionHours;
    kpi.totalHours += sessionHours;

    const sType = appt.serviceType || '未填寫';
    serviceStats[sType] = (serviceStats[sType] || 0) + 1;
  });

  // 2. Revenue records & addon commissions
  revenueRecords.forEach((record) => {
    if (!record) return;
    const recordDate = extractRecordDateStr(record);
    const aid = record.advisorId;
    if (!recordDate.startsWith(month) || !aid) return;
    if (advisorFilter && !advisorFilter.has(aid)) return;

    const amount = toSafeNumber(record.finalAmount ?? record.amount);
    const stats = ensureStats(aid);
    stats.revenue += amount;

    let addonRevenue = 0;
    let addonComm = 0;

    if (Array.isArray(record.items)) {
      record.items.forEach((item) => {
        if (!item.isBase && toSafeNumber(item.commission) > 0) {
          const qty = toSafeNumber(item.qty) || 1;
          addonComm += toSafeNumber(item.commission) * qty;
          addonRevenue += toSafeNumber(item.price) * qty;
        }
      });
    }

    const baseRev = Math.max(0, amount - addonRevenue);
    if (record.isDesignated) {
      stats.designatedRevenue += baseRev;
    } else {
      stats.regularRevenue += baseRev;
    }

    stats.addonCommission += addonComm;
    stats.addonRevenue += addonRevenue;
  });

  // 3. Calculate payroll & apply unified payroll_snapshots
  Object.keys(advisorStats).forEach((aid) => {
    const stats = advisorStats[aid];
    const member = teamMembers.find((m) => m.id === aid);
    const isBoss = member?.role === 'admin';

    const customRate = member?.commissionRate !== undefined ? Number(member.commissionRate) : 50;
    const baseRate = customRate / 100;
    const bonusRate = stats.count >= 40 ? 0.05 : 0;
    const finalRegularRate = Math.min(baseRate + bonusRate, 0.60);

    const calcRegularRate = isBoss ? 1.0 : finalRegularRate;
    const calcDesignatedRate = isBoss ? 1.0 : 0.60;
    const calcLaborPay =
      Math.round(stats.regularRevenue * calcRegularRate) +
      Math.round(stats.designatedRevenue * calcDesignatedRate) +
      stats.addonCommission;
    const calcBonus =
      stats.newClientCount >= 20 ? 2000 :
      stats.newClientCount >= 10 ? 1000 :
      stats.newClientCount >= 5 ? 500 : 0;
    const calcTotalSalary = calcLaborPay + calcBonus;

    const snapId = `${aid}_${month}`;
    const snapshot = payrollSnapshots[snapId];

    if (snapshot) {
      stats.regularRate = snapshot.regularRate !== undefined ? toSafeNumber(snapshot.regularRate) : calcRegularRate;
      stats.designatedRate = snapshot.designatedRate !== undefined ? toSafeNumber(snapshot.designatedRate) : calcDesignatedRate;
      stats.laborPay = snapshot.laborPay !== undefined ? toSafeNumber(snapshot.laborPay) : calcLaborPay;
      stats.bonus = snapshot.bonus !== undefined ? toSafeNumber(snapshot.bonus) : calcBonus;
      stats.totalSalary = snapshot.totalSalary !== undefined ? toSafeNumber(snapshot.totalSalary) : calcTotalSalary;
      stats.isLocked = snapshot.isLocked !== undefined ? Boolean(snapshot.isLocked) : true;
      stats.isPaid = Boolean(snapshot.isPaid || snapshot.paidAt);
      stats.paidAt = snapshot.paidAt || null;
      stats.ledgerTxId = snapshot.ledgerTxId || null;
    } else {
      stats.regularRate = calcRegularRate;
      stats.designatedRate = calcDesignatedRate;
      stats.laborPay = calcLaborPay;
      stats.bonus = calcBonus;
      stats.totalSalary = calcTotalSalary;
      stats.isLocked = false;
      stats.isPaid = false;
      stats.paidAt = null;
      stats.ledgerTxId = null;
    }
  });

  const sortedServices = Object.keys(serviceStats)
    .map((name) => ({ name, count: serviceStats[name] }))
    .sort((a, b) => b.count - a.count);

  const payrollList = teamMembers
    .map((m) => {
      const stats = advisorStats[m.id];
      if (!stats) return null;
      const hasActivity =
        stats.count > 0 ||
        stats.regularRevenue > 0 ||
        stats.designatedRevenue > 0 ||
        stats.addonCommission > 0;
      if (!hasActivity) return null;
      return {
        advisorId: m.id,
        advisorName: m.name,
        month,
        ...stats
      };
    })
    .filter(Boolean);

  return { kpi, advisorStats, sortedServices, payrollList };
}

export function buildPayrollSnapshotPayload(advisorId, advisorName, month, stats, overrides = {}) {
  return {
    advisorId,
    advisorName: advisorName || advisorId,
    month,
    count: stats.count || 0,
    newClientCount: stats.newClientCount ?? stats.newCount ?? 0,
    regularRevenue: stats.regularRevenue || 0,
    designatedRevenue: stats.designatedRevenue || 0,
    addonCommission: stats.addonCommission || 0,
    regularRate: stats.regularRate ?? 0.5,
    designatedRate: stats.designatedRate ?? 0.6,
    laborPay: stats.laborPay || 0,
    bonus: stats.bonus || 0,
    totalSalary: stats.totalSalary || 0,
    isLocked: true,
    isPaid: Boolean(stats.isPaid),
    paidAt: stats.paidAt || null,
    ledgerTxId: stats.ledgerTxId || null,
    updatedAt: new Date().toISOString(),
    ...overrides
  };
}
