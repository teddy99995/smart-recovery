import { useEffect, useRef, useState } from 'react';
import { X, Download, Share2, Eye, EyeOff, FileBarChart2 } from 'lucide-react';
import { showToast } from '../utils/uiFeedback';

const drawRoundRect = (ctx, x, y, w, h, r) => {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
};

const fmtMoney = (val, hideAmounts) => {
  if (hideAmounts) return 'NT$ •••••';
  return `NT$ ${Math.round(Number(val) || 0).toLocaleString('en-US')}`;
};

export default function ExecutiveBriefingCardModal({
  open,
  onClose,
  clock,
  metrics,
  closingData,
  currentUser
}) {
  const canvasRef = useRef(null);
  const logoRef = useRef(null);
  const [logoLoaded, setLogoLoaded] = useState(false);
  const [scope, setScope] = useState('today'); // 'today' | 'month'
  const [aspect, setAspect] = useState('portrait'); // 'portrait' (1080x1920) | 'landscape' (1600x900)
  const [hideAmounts, setHideAmounts] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      logoRef.current = img;
      setLogoLoaded(true);
    };
    img.src = '/logo.png';
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose?.();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !canvasRef.current || !metrics || !clock) return;
    const canvas = canvasRef.current;
    const isPortrait = aspect === 'portrait';
    const W = isPortrait ? 1080 : 1600;
    const H = isPortrait ? 1920 : 900;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const fontSans =
      '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", system-ui, -apple-system, sans-serif';

    // 1. Deep obsidian navy gradient (#0b1628 Business-Card surface)
    const bg = ctx.createLinearGradient(0, 0, W * 0.35, H);
    bg.addColorStop(0, '#152238');
    bg.addColorStop(0.52, '#0b1628');
    bg.addColorStop(1, '#060c17');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Ambient champagne & sage radial glows
    const g1 = ctx.createRadialGradient(W * 0.5, H * 0.14, 30, W * 0.5, H * 0.14, W * 0.55);
    g1.addColorStop(0, 'rgba(227, 181, 161, 0.16)');
    g1.addColorStop(1, 'rgba(227, 181, 161, 0)');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, W, H);

    const g2 = ctx.createRadialGradient(W * 0.15, H * 0.86, 20, W * 0.15, H * 0.86, W * 0.45);
    g2.addColorStop(0, 'rgba(154, 164, 134, 0.14)');
    g2.addColorStop(1, 'rgba(154, 164, 134, 0)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, W, H);

    // 5 Business-Card contour wave lines
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      const baseY = H - (isPortrait ? 200 : 126) + i * 24;
      for (let x = 0; x <= W; x += 24) {
        const y = baseY + Math.sin(x * 0.0045 + i * 0.7) * (18 + i * 5);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(227,181,161,0.12)' : 'rgba(154,164,134,0.12)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Outer double champagne hairline frame
    drawRoundRect(ctx, 40, 40, W - 80, H - 80, 34);
    ctx.strokeStyle = 'rgba(227, 181, 161, 0.36)';
    ctx.lineWidth = 2;
    ctx.stroke();

    drawRoundRect(ctx, 50, 50, W - 100, H - 100, 28);
    ctx.strokeStyle = 'rgba(227, 181, 161, 0.14)';
    ctx.lineWidth = 1;
    ctx.stroke();

    const drawLogo = (cx, cy, rad) => {
      ctx.beginPath();
      ctx.arc(cx, cy, rad + 7, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(227, 181, 161, 0.6)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = '#0b1628';
      ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
      if (logoRef.current) {
        ctx.drawImage(logoRef.current, cx - rad, cy - rad, rad * 2, rad * 2);
      }
      ctx.restore();
    };

    const isToday = scope === 'today';
    const stampLabel = `台北時間 ${clock.todayStr} ${clock.taipeiTimeLabel}`;
    const tomorrowText =
      metrics.tomorrowTotalSlots > 0
        ? `${metrics.tomorrowApptsCount} 筆 · ${metrics.tomorrowUtilizationPct}%`
        : `${metrics.tomorrowApptsCount} 筆 · 未排班`;

    const kpiCards = isToday
      ? [
          {
            label: '今日有效預約',
            value: `${metrics.todayActiveAppts.length} 筆`,
            sub: `已完成 ${metrics.completedCount} · 已報到 ${metrics.checkedInCount}`
          },
          {
            label: '排班產能滿載率',
            value: `${metrics.utilizationPct}%`,
            sub: `當班顧問 ${metrics.scheduledAdvisorCount} 位`
          },
          {
            label: '收款結構明細',
            value: hideAmounts ? '•••••' : `現金 $${Math.round(metrics.todayCash).toLocaleString()}`,
            sub: hideAmounts
              ? '轉帳 •••••'
              : `轉帳 $${Math.round(metrics.todayTransfer).toLocaleString()}`
          },
          {
            label: '明日預約預告',
            value: `${metrics.tomorrowApptsCount} 筆`,
            sub:
              metrics.tomorrowTotalSlots > 0
                ? `預估滿載率 ${metrics.tomorrowUtilizationPct}%`
                : '明日尚未設定排班'
          }
        ]
      : [
          {
            label: '本月收款筆數',
            value: `${metrics.monthRevCount} 筆`,
            sub: `月份 ${clock.currentMonth}`
          },
          {
            label: '今日實收貢獻',
            value: fmtMoney(metrics.todayRevenue, hideAmounts),
            sub: `今日有效預約 ${metrics.todayActiveAppts.length} 筆`
          },
          {
            label: '今日排班產能',
            value: `${metrics.utilizationPct}%`,
            sub: `明日預告 ${tomorrowText}`
          },
          {
            label: '待辦與異常雷達',
            value: `${metrics.totalAlertCount} 項`,
            sub: metrics.totalAlertCount === 0 ? '營運全數正常' : '建議開啟指揮艙確認'
          }
        ];

    const rankedBoard = [...(metrics.teamBoard || [])]
      .sort((a, b) => (isToday ? b.todayCount - a.todayCount || b.monthRev - a.monthRev : b.monthRev - a.monthRev))
      .slice(0, 5);

    const maxBarMetric = Math.max(
      1,
      ...rankedBoard.map((m) => (isToday ? Math.max(m.todayCount, 1) : Math.max(m.monthRev, 1)))
    );

    const statusBadgeText = isToday
      ? closingData
        ? '今日已完成日結封存'
        : '營業即時營運快照'
      : metrics.monthDeltaPct !== null
        ? `較上月 ${metrics.monthDeltaPct >= 0 ? '+' : ''}${metrics.monthDeltaPct}%`
        : `本月累計 ${clock.currentMonth}`;

    const heroTitle = isToday ? 'TODAY ACTUAL REVENUE' : 'MONTH-TO-DATE REVENUE';
    const heroValue = isToday
      ? fmtMoney(metrics.todayRevenue, hideAmounts)
      : fmtMoney(metrics.monthRevenue, hideAmounts);

    if (isPortrait) {
      // Portrait 1080 x 1920
      drawLogo(W / 2, 168, 56);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 36px ${fontSans}`;
      ctx.fillText('智理運動恢復', W / 2, 272);

      ctx.fillStyle = '#e3b5a1';
      ctx.font = `700 18px ${fontSans}`;
      ctx.fillText('SMART RECOVERY · EXECUTIVE OPERATIONS BRIEFING', W / 2, 314);

      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.font = `600 20px ${fontSans}`;
      ctx.fillText(`${stampLabel}  ·  ${currentUser?.name || '執行長'}`, W / 2, 356);

      // Hairline divider
      const lineGrad = ctx.createLinearGradient(160, 0, W - 160, 0);
      lineGrad.addColorStop(0, 'rgba(227,181,161,0)');
      lineGrad.addColorStop(0.5, 'rgba(227,181,161,0.75)');
      lineGrad.addColorStop(1, 'rgba(227,181,161,0)');
      ctx.fillStyle = lineGrad;
      ctx.fillRect(160, 396, W - 320, 2);

      // Hero Revenue Card
      drawRoundRect(ctx, 88, 434, W - 176, 250, 28);
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(227,181,161,0.35)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = 'rgba(227,181,161,0.9)';
      ctx.font = `700 18px ${fontSans}`;
      ctx.fillText(heroTitle, W / 2, 490);

      ctx.fillStyle = '#ffffff';
      ctx.font = `900 72px ${fontSans}`;
      ctx.fillText(heroValue, W / 2, 566);

      // Status pill
      ctx.font = `800 20px ${fontSans}`;
      const pillW = ctx.measureText(statusBadgeText).width + 48;
      drawRoundRect(ctx, W / 2 - pillW / 2, 618, pillW, 44, 22);
      ctx.fillStyle =
        isToday && closingData
          ? 'rgba(154,164,134,0.28)'
          : !isToday && metrics.monthDeltaPct !== null && metrics.monthDeltaPct >= 0
            ? 'rgba(154,164,134,0.28)'
            : 'rgba(227,181,161,0.18)';
      ctx.fill();
      ctx.strokeStyle =
        isToday && closingData ? 'rgba(154,164,134,0.65)' : 'rgba(227,181,161,0.5)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = isToday && closingData ? '#dce7c9' : '#e3b5a1';
      ctx.fillText(statusBadgeText, W / 2, 641);

      // 2x2 KPI Grid
      const kpiW = (W - 176 - 24) / 2;
      const kpiH = 166;
      kpiCards.forEach((card, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const x = 88 + col * (kpiW + 24);
        const y = 716 + row * (kpiH + 24);
        drawRoundRect(ctx, x, y, kpiW, kpiH, 24);
        ctx.fillStyle = 'rgba(255,255,255,0.045)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.12)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.textAlign = 'left';
        ctx.fillStyle = 'rgba(227,181,161,0.88)';
        ctx.font = `700 20px ${fontSans}`;
        ctx.fillText(card.label, x + 28, y + 46);

        ctx.fillStyle = '#ffffff';
        ctx.font = `900 38px ${fontSans}`;
        ctx.fillText(card.value, x + 28, y + 98);

        ctx.fillStyle = 'rgba(255,255,255,0.6)';
        ctx.font = `600 18px ${fontSans}`;
        ctx.fillText(card.sub, x + 28, y + 138);
      });

      // Team Leaderboard Panel
      const boardY = 1106;
      const boardH = 540;
      drawRoundRect(ctx, 88, boardY, W - 176, boardH, 28);
      ctx.fillStyle = 'rgba(255,255,255,0.04)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.11)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.fillStyle = '#e3b5a1';
      ctx.font = `800 22px ${fontSans}`;
      ctx.fillText(
        isToday ? '團隊當班與今日預約動態' : '顧問本月業績排行（Top 5）',
        122,
        boardY + 48
      );

      if (rankedBoard.length === 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.font = `600 22px ${fontSans}`;
        ctx.fillText('尚無顧問統計資料', 122, boardY + 130);
      } else {
        rankedBoard.forEach((member, idx) => {
          const rowY = boardY + 106 + idx * 84;
          const valRatio = isToday
            ? Math.min(1, member.todayCount / maxBarMetric)
            : Math.min(1, member.monthRev / maxBarMetric);
          const barMaxW = W - 260;

          ctx.textAlign = 'left';
          ctx.fillStyle = '#ffffff';
          ctx.font = `800 22px ${fontSans}`;
          const dutyTag = member.isOnDuty ? ' · 當班' : ' · 休假';
          ctx.fillText(`${idx + 1}. ${member.name}${isToday ? dutyTag : ''}`, 122, rowY);

          ctx.textAlign = 'right';
          ctx.fillStyle = member.isOnDuty ? '#dce7c9' : '#e3b5a1';
          ctx.font = `800 22px ${fontSans}`;
          ctx.fillText(
            isToday
              ? `${member.todayCount} 筆 · ${hideAmounts ? '•••••' : `$${Math.round(member.monthRev).toLocaleString()}`}`
              : fmtMoney(member.monthRev, hideAmounts),
            W - 122,
            rowY
          );

          // Bar track
          drawRoundRect(ctx, 122, rowY + 24, barMaxW, 14, 7);
          ctx.fillStyle = 'rgba(255,255,255,0.08)';
          ctx.fill();

          if (valRatio > 0) {
            const barGrad = ctx.createLinearGradient(122, 0, 122 + barMaxW * valRatio, 0);
            barGrad.addColorStop(0, '#e3b5a1');
            barGrad.addColorStop(1, '#9aa486');
            drawRoundRect(ctx, 122, rowY + 24, Math.max(18, barMaxW * valRatio), 14, 7);
            ctx.fillStyle = barGrad;
            ctx.fill();
          }
        });
      }

      // Footer
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(227,181,161,0.8)';
      ctx.font = `700 18px ${fontSans}`;
      ctx.fillText('MOVEMENT & RECOVERY  ·  IG @_SMART.RECOVERY  ·  CEO REMOTE COCKPIT', W / 2, H - 110);
    } else {
      // Landscape 1600 x 900
      drawLogo(126, 124, 46);

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 32px ${fontSans}`;
      ctx.fillText('智理運動恢復', 194, 108);

      ctx.fillStyle = '#e3b5a1';
      ctx.font = `700 16px ${fontSans}`;
      ctx.fillText('SMART RECOVERY · EXECUTIVE OPERATIONS BRIEFING', 194, 146);

      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.font = `600 19px ${fontSans}`;
      ctx.fillText(`${stampLabel}  ·  ${currentUser?.name || '執行長'}`, W - 82, 114);

      ctx.fillStyle = isToday && closingData ? '#dce7c9' : '#e3b5a1';
      ctx.font = `800 18px ${fontSans}`;
      ctx.fillText(statusBadgeText, W - 82, 148);

      // Divider
      ctx.fillStyle = 'rgba(227,181,161,0.22)';
      ctx.fillRect(82, 192, W - 164, 1.5);

      // Left Hero Column
      drawRoundRect(ctx, 82, 224, 590, 210, 24);
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(227,181,161,0.35)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(227,181,161,0.9)';
      ctx.font = `700 16px ${fontSans}`;
      ctx.fillText(heroTitle, 118, 274);

      ctx.fillStyle = '#ffffff';
      ctx.font = `900 58px ${fontSans}`;
      ctx.fillText(heroValue, 118, 344);

      ctx.fillStyle = 'rgba(255,255,255,0.62)';
      ctx.font = `600 17px ${fontSans}`;
      ctx.fillText(
        isToday
          ? `明日預告：${tomorrowText}`
          : `本月累計 ${metrics.monthRevCount} 筆收款 · 今日已收 ${fmtMoney(metrics.todayRevenue, hideAmounts)}`,
        118,
        396
      );

      // 2x2 KPI Grid below Hero
      const kw = 284;
      const kh = 148;
      kpiCards.forEach((card, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const x = 82 + col * (kw + 22);
        const y = 458 + row * (kh + 20);
        drawRoundRect(ctx, x, y, kw, kh, 20);
        ctx.fillStyle = 'rgba(255,255,255,0.045)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.11)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.textAlign = 'left';
        ctx.fillStyle = 'rgba(227,181,161,0.88)';
        ctx.font = `700 16px ${fontSans}`;
        ctx.fillText(card.label, x + 22, y + 38);

        ctx.fillStyle = '#ffffff';
        ctx.font = `900 28px ${fontSans}`;
        ctx.fillText(card.value, x + 22, y + 84);

        ctx.fillStyle = 'rgba(255,255,255,0.58)';
        ctx.font = `600 14px ${fontSans}`;
        ctx.fillText(card.sub, x + 22, y + 120);
      });

      // Right Leaderboard Panel
      drawRoundRect(ctx, 706, 224, W - 788, 550, 24);
      ctx.fillStyle = 'rgba(255,255,255,0.04)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.11)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.fillStyle = '#e3b5a1';
      ctx.font = `800 20px ${fontSans}`;
      ctx.fillText(
        isToday ? '團隊當班與今日預約動態' : '顧問本月業績排行（Top 5）',
        742,
        270
      );

      rankedBoard.forEach((member, idx) => {
        const rowY = 330 + idx * 84;
        const valRatio = isToday
          ? Math.min(1, member.todayCount / maxBarMetric)
          : Math.min(1, member.monthRev / maxBarMetric);
        const barMaxW = W - 860;

        ctx.textAlign = 'left';
        ctx.fillStyle = '#ffffff';
        ctx.font = `800 20px ${fontSans}`;
        const dutyTag = member.isOnDuty ? ' · 當班' : ' · 休假';
        ctx.fillText(`${idx + 1}. ${member.name}${isToday ? dutyTag : ''}`, 742, rowY);

        ctx.textAlign = 'right';
        ctx.fillStyle = member.isOnDuty ? '#dce7c9' : '#e3b5a1';
        ctx.font = `800 20px ${fontSans}`;
        ctx.fillText(
          isToday
            ? `${member.todayCount} 筆 · ${hideAmounts ? '•••••' : `$${Math.round(member.monthRev).toLocaleString()}`}`
            : fmtMoney(member.monthRev, hideAmounts),
          W - 118,
          rowY
        );

        drawRoundRect(ctx, 742, rowY + 24, barMaxW, 12, 6);
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.fill();

        if (valRatio > 0) {
          const barGrad = ctx.createLinearGradient(742, 0, 742 + barMaxW * valRatio, 0);
          barGrad.addColorStop(0, '#e3b5a1');
          barGrad.addColorStop(1, '#9aa486');
          drawRoundRect(ctx, 742, rowY + 24, Math.max(16, barMaxW * valRatio), 12, 6);
          ctx.fillStyle = barGrad;
          ctx.fill();
        }
      });

      // Footer
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(227,181,161,0.8)';
      ctx.font = `700 16px ${fontSans}`;
      ctx.fillText('MOVEMENT & RECOVERY  ·  IG @_SMART.RECOVERY  ·  CEO REMOTE COCKPIT', W / 2, H - 72);
    }
  }, [open, aspect, scope, hideAmounts, logoLoaded, metrics, clock, closingData, currentUser]);

  if (!open) return null;

  const fileLabel = scope === 'today' ? `今日戰報_${clock?.todayStr || 'today'}` : `本月戰報_${clock?.currentMonth || 'month'}`;

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas || isExporting) return;
    setIsExporting(true);
    try {
      const link = document.createElement('a');
      link.download = `智理營運_${fileLabel}.png`;
      link.href = canvas.toDataURL('image/png');
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      showToast('已下載高畫質營運戰報圖卡！', 'success');
    } finally {
      setIsExporting(false);
    }
  };

  const handleShare = async () => {
    const canvas = canvasRef.current;
    if (!canvas || isExporting) return;
    setIsExporting(true);
    try {
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) {
        handleDownload();
        return;
      }
      const file = new File([blob], `智理營運_${fileLabel}.png`, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          title: `智理運動恢復 ${fileLabel}`,
          files: [file]
        });
      } else {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.download = file.name;
        link.href = url;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        showToast('已下載圖卡（此裝置不支援直接分享，可直接傳送 PNG）。', 'info');
      }
    } catch (err) {
      if (err?.name !== 'AbortError') {
        showToast('分享失敗，請改用下載 PNG 圖卡。', 'error');
      }
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[240] bg-[#070d18]/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-[#faf9f6] border-t sm:border border-[#e3b5a1]/35 rounded-t-[28px] sm:rounded-3xl w-full sm:max-w-3xl max-h-[94dvh] flex flex-col overflow-hidden shadow-[0_-20px_50px_rgba(0,0,0,0.6)] sm:shadow-2xl animate-sheet-up sm:animate-fade-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="brand-card-surface text-white px-5 sm:px-6 pt-3 pb-4 border-b border-[#e3b5a1]/20 shrink-0">
          <div className="w-10 h-1 rounded-full bg-white/25 mx-auto mb-3 sm:hidden" />
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#e3b5a1]/15 border border-[#e3b5a1]/30 text-[#e3b5a1] flex items-center justify-center shrink-0">
                <FileBarChart2 size={18} />
              </div>
              <div className="min-w-0">
                <h3 className="text-base sm:text-lg font-black tracking-tight truncate">
                  執行長營運戰報圖卡
                </h3>
                <p className="text-[11px] text-[#e3b5a1]/85 font-semibold truncate">
                  一鍵輸出高畫質深黑金 PNG，方便海外瀏覽與內部群組匯報
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="關閉戰報圖卡"
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white/80 transition-colors shrink-0"
            >
              <X size={18} />
            </button>
          </div>
          <div className="brand-hairline w-full mt-3 opacity-80" />
        </div>

        {/* Controls */}
        <div className="px-5 sm:px-6 py-3 bg-[#f6f5f0] border-b border-stone-200/80 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex bg-white border border-stone-200 rounded-xl p-0.5">
              <button
                type="button"
                onClick={() => setScope('today')}
                className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all ${
                  scope === 'today' ? 'bg-[#0b1628] text-[#e3b5a1]' : 'text-slate-600'
                }`}
              >
                今日戰報
              </button>
              <button
                type="button"
                onClick={() => setScope('month')}
                className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all ${
                  scope === 'month' ? 'bg-[#0b1628] text-[#e3b5a1]' : 'text-slate-600'
                }`}
              >
                本月戰報
              </button>
            </div>

            <div className="inline-flex bg-white border border-stone-200 rounded-xl p-0.5">
              <button
                type="button"
                onClick={() => setAspect('portrait')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  aspect === 'portrait' ? 'bg-[#192039] text-white' : 'text-slate-600'
                }`}
              >
                直式 9:16
              </button>
              <button
                type="button"
                onClick={() => setAspect('landscape')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  aspect === 'landscape' ? 'bg-[#192039] text-white' : 'text-slate-600'
                }`}
              >
                橫式 16:9
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setHideAmounts((p) => !p)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 transition-colors ${
              hideAmounts
                ? 'bg-[#0b1628] text-[#e3b5a1] border-[#0b1628]'
                : 'bg-white text-slate-600 border-stone-200 hover:border-[#e3b5a1]'
            }`}
          >
            {hideAmounts ? <EyeOff size={13} /> : <Eye size={13} />}
            <span>{hideAmounts ? '已隱藏金額' : '隱藏金額'}</span>
          </button>
        </div>

        {/* Canvas Preview */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-[#e9e6de] flex items-center justify-center min-h-[260px]">
          <canvas
            ref={canvasRef}
            className={`rounded-2xl shadow-[0_18px_45px_-12px_rgba(11,22,40,0.45)] border border-[#e3b5a1]/25 max-w-full ${
              aspect === 'portrait' ? 'max-h-[56vh] w-auto' : 'w-full max-w-[680px] h-auto'
            }`}
          />
        </div>

        {/* Footer Actions */}
        <div className="px-5 sm:px-6 pt-3.5 pb-[max(1rem,env(safe-area-inset-bottom))] sm:pb-4 bg-white border-t border-stone-200/80 flex flex-col sm:flex-row gap-2.5 shrink-0">
          <button
            type="button"
            disabled={isExporting}
            onClick={handleDownload}
            className="flex-1 py-3 px-4 rounded-xl bg-[#0b1628] hover:bg-[#192039] text-[#e3b5a1] border border-[#e3b5a1]/30 font-black text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
          >
            <Download size={16} />
            <span>下載 PNG 戰報圖卡</span>
          </button>
          <button
            type="button"
            disabled={isExporting}
            onClick={handleShare}
            className="sm:w-44 py-3 px-4 rounded-xl bg-[#f6f5f0] hover:bg-stone-200/80 text-[#192039] border border-stone-200 font-black text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
          >
            <Share2 size={16} />
            <span>分享戰報</span>
          </button>
        </div>
      </div>
    </div>
  );
}
