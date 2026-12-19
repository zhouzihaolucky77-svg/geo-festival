/* =========================================================
   模型 06 · 三圈环流与气压带（写实 3D 版 + 教材剖面图）
   高精度地球 + 程序化地表 + 云层 + 3D 几何箭头
   右侧（窄屏为下方）配一张 90°N→90°S 的 2D 教材剖面图：
   七条气压带、六个风带、三圈环流闭合圈一一对应。
   ========================================================= */
(function (G) {
  'use strict';
  const U = G.util;
  const T = G.td;
  const E = G.earth;

  /* 三类风带的配色：高饱和、彼此区分，并与气压带红/蓝拉开距离 */
  const WIND_KINDS = {
    trade:    { color: '#22e6ff', label: '信风' },       // 青 · 低纬信风
    westerly: { color: '#ffb02e', label: '盛行西风' },   // 琥珀 · 中纬西风
    polar:    { color: '#ff6ad5', label: '极地东风' }    // 品红 · 极地东风
  };

  // rise = 上升所在纬度，sink = 下沉所在纬度（环流方向由这两者决定）
  const CELLS = [
    { id: 'hadley-n', name: '低纬环流', sub: '信风带', lat0: 0, lat1: 30, color: '#4cc9f0', rise: 0, sink: 30, wind: 0 },
    { id: 'ferrel-n', name: '中纬环流', sub: '西风带', lat0: 30, lat1: 60, color: '#b388ff', rise: 60, sink: 30, wind: 2 },
    { id: 'polar-n', name: '高纬环流', sub: '极地东风带', lat0: 60, lat1: 90, color: '#9aa8bd', rise: 60, sink: 90, wind: 4 },
    { id: 'hadley-s', name: '低纬环流', sub: '信风带', lat0: -30, lat1: 0, color: '#4cc9f0', rise: 0, sink: -30, wind: 1 },
    { id: 'ferrel-s', name: '中纬环流', sub: '西风带', lat0: -60, lat1: -30, color: '#b388ff', rise: -60, sink: -30, wind: 3 },
    { id: 'polar-s', name: '高纬环流', sub: '极地东风带', lat0: -90, lat1: -60, color: '#9aa8bd', rise: -60, sink: -90, wind: 5 }
  ];

  /* 七个气压带（含南北极地高压） */
  const BELTS = [
    { lat: 0, half: 4.5, type: 'low', name: '赤道低气压带', deg: '0°' },
    { lat: 30, half: 3.5, type: 'high', name: '副热带高气压带', deg: '30°N' },
    { lat: -30, half: 3.5, type: 'high', name: '副热带高气压带', deg: '30°S' },
    { lat: 60, half: 3.2, type: 'low', name: '副极地低气压带', deg: '60°N' },
    { lat: -60, half: 3.2, type: 'low', name: '副极地低气压带', deg: '60°S' },
    { lat: 86, half: 4.5, type: 'high', name: '极地高气压带', deg: '90°N' },
    { lat: -86, half: 4.5, type: 'high', name: '极地高气压带', deg: '90°S' }
  ];

  /* 六个风带
     heading：去向方位角，0°=向北，90°=向东，180°=向南，270°=向西
       东北信风  235° → 吹向西南（↙）
       东南信风  305° → 吹向西北（↖）
       北半球西风 55° → 吹向东北（↗）
       南半球西风 125° → 吹向东南（↘）
       北半球极地东风 235° → 吹向西南（↙）
       南半球极地东风 305° → 吹向西北（↖）
     dirText 是给学生看的“从哪来 → 往哪吹”。 */
  const WINDS = [
    { lat0: 6, lat1: 26, heading: 235, color: '#22e6ff', kind: 'trade', name: '东北信风带', dir: '东北 → 西南', arrow: '↙' },
    { lat0: -26, lat1: -6, heading: 305, color: '#22e6ff', kind: 'trade', name: '东南信风带', dir: '东南 → 西北', arrow: '↖' },
    { lat0: 34, lat1: 56, heading: 55, color: '#ffb02e', kind: 'westerly', name: '盛行西风带', dir: '西南 → 东北', arrow: '↗' },
    { lat0: -56, lat1: -34, heading: 125, color: '#ffb02e', kind: 'westerly', name: '盛行西风带', dir: '西北 → 东南', arrow: '↘' },
    { lat0: 64, lat1: 84, heading: 235, color: '#ff6ad5', kind: 'polar', name: '极地东风带', dir: '东北 → 西南', arrow: '↙' },
    { lat0: -84, lat1: -64, heading: 305, color: '#ff6ad5', kind: 'polar', name: '极地东风带', dir: '东南 → 西北', arrow: '↖' }
  ];

  /* ---------------- 2D 剖面图的 SVG 小工具 ---------------- */
  const n1 = (v) => (Math.round(v * 10) / 10).toString();
  const n2 = (v) => (Math.round(v * 100) / 100).toString();

  const arrowHead = (x, y, ux, uy, size) => {
    const bx = x - ux * size, by = y - uy * size;
    const px = -uy * size * 0.58, py = ux * size * 0.58;
    return `M${n1(x)} ${n1(y)} L${n1(bx + px)} ${n1(by + py)} L${n1(bx - px)} ${n1(by - py)} Z`;
  };

  /* 带柔光 + 深色衬底的平面箭头 */
  const svgArrow = (x1, y1, x2, y2, color, opt = {}) => {
    const { width = 2.8, head = 9.5, halo = true } = opt;
    let out = '';
    if (halo) {
      out += `<line x1="${n1(x1)}" y1="${n1(y1)}" x2="${n1(x2)}" y2="${n1(y2)}" stroke="#020814" stroke-opacity=".55" stroke-width="${n1(width + 3.4)}" stroke-linecap="round"/>`;
      out += `<line x1="${n1(x1)}" y1="${n1(y1)}" x2="${n1(x2)}" y2="${n1(y2)}" stroke="${color}" stroke-opacity=".20" stroke-width="${n1(width * 3.6)}" stroke-linecap="round"/>`;
    }
    out += `<line x1="${n1(x1)}" y1="${n1(y1)}" x2="${n1(x2)}" y2="${n1(y2)}" stroke="${color}" stroke-width="${width}" stroke-linecap="round"/>`;
    const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1;
    out += `<path d="${arrowHead(x2, y2, dx / L, dy / L, head)}" fill="${color}"/>`;
    return out;
  };

  /* 沿 A→B→C→D→A 方向生成闭合圆角回路（dash 流动动画顺着这个方向走） */
  const roundedFlowPath = (pts, r) => {
    const n = pts.length;
    const entries = [], exits = [];
    for (let i = 0; i < n; i++) {
      const cur = pts[i], prev = pts[(i - 1 + n) % n], next = pts[(i + 1) % n];
      const vpx = prev[0] - cur[0], vpy = prev[1] - cur[1];
      const vnx = next[0] - cur[0], vny = next[1] - cur[1];
      const lp = Math.hypot(vpx, vpy) || 1, ln = Math.hypot(vnx, vny) || 1;
      const rr = Math.min(r, lp * 0.44, ln * 0.44);
      entries[i] = [cur[0] + vpx / lp * rr, cur[1] + vpy / lp * rr];
      exits[i] = [cur[0] + vnx / ln * rr, cur[1] + vny / ln * rr];
    }
    let d = `M${n2(exits[0][0])} ${n2(exits[0][1])}`;
    for (let k = 1; k <= n; k++) {
      const i = k % n;
      d += ` L${n2(entries[i][0])} ${n2(entries[i][1])} Q${n2(pts[i][0])} ${n2(pts[i][1])} ${n2(exits[i][0])} ${n2(exits[i][1])}`;
    }
    return d + ' Z';
  };

  /* ---------------- 只在模型存活期间生效的局部样式 ---------------- */
  const STYLE_ID = 'tc-cells-extra-style';
  const STYLE_CSS = `
.tc-layout{position:relative;display:grid;grid-template-columns:minmax(0,1fr);width:100%;min-width:0}
.tc-layout>.canvas-box{grid-column:1;grid-row:1;min-width:0}
.tc-layout>.tc-diagram{grid-column:2;grid-row:1;display:none;position:relative;min-width:0;overflow:hidden;
  background:radial-gradient(120% 55% at 25% 0%,rgba(34,211,238,.07),transparent 62%),linear-gradient(180deg,#071426 0%,#050b17 100%);
  border-left:1px solid rgba(120,170,255,.16)}
.tc-layout .first-hint{display:none!important}
.tc-layout.tc-split{grid-template-columns:minmax(0,1fr) clamp(380px,38%,430px)}
.tc-layout.tc-split>.canvas-box{height:auto;aspect-ratio:auto;min-height:540px;align-self:stretch}
.tc-layout.tc-split>.tc-diagram{display:flex;align-items:center}
.tc-layout.tc-stack>.tc-diagram{display:block;grid-column:1;grid-row:2;border-left:0;border-top:1px solid rgba(120,170,255,.16)}
.tc-diagram-inner{position:relative;width:100%;margin:0 auto}
.tc-layout.tc-stack .tc-diagram-inner{max-width:480px}
.tc-diagram svg{display:block;width:100%;height:auto;font-family:"PingFang SC","Microsoft YaHei","Noto Sans SC",system-ui,sans-serif}
.tc-diagram .tc-cell{cursor:pointer;outline:none}
.tc-diagram .tc-cell:hover .tc-loop-main{stroke-width:3.5px}
.tc-diagram .tc-cell:focus-visible .tc-loop-main{stroke-dasharray:4 3}
.tc-diagram .tc-monotx{font-family:ui-monospace,"Cascadia Mono",Consolas,monospace}
.tc-flow{animation:tcFlow 1.25s linear infinite}
@keyframes tcFlow{to{stroke-dashoffset:-20}}
@media (prefers-reduced-motion:reduce){.tc-flow{animation:none;opacity:0}}
`;

  G.models_impl = G.models_impl || {};

  G.models_impl['three-cell'] = function (root, ctxInfo) {
    const accent = ctxInfo.accent;
    const { box, shell, hintEl } = U.stageShell(root, {
      accent,
      hint: '拖动旋转地球 · Ctrl+滚轮缩放 · 点击环流圈 / 剖面图切换',
      dragHint: '拖动旋转 · 双击重置视角',
      hintRight: '3D 实时光照'
    });

    /* ---- 布局：画布 + 教材剖面图（宽屏右侧、窄屏下方） ---- */
    const oldStyle = document.getElementById(STYLE_ID);
    if (oldStyle) oldStyle.remove();
    const styleEl = document.createElement('style');
    styleEl.id = STYLE_ID;
    styleEl.textContent = STYLE_CSS;
    document.head.appendChild(styleEl);

    const layoutEl = U.el('div', 'tc-layout tc-nodiagram');
    const diagramEl = U.el('div', 'tc-diagram');
    const diagramInner = U.el('div', 'tc-diagram-inner');
    diagramEl.appendChild(diagramInner);
    box.parentNode.insertBefore(layoutEl, box);
    layoutEl.appendChild(box);
    layoutEl.appendChild(diagramEl);

    const cam = { yaw: 0.9, pitch: 0.26, dist: 2.75 };
    const LIGHT = T.norm(T.v3(-0.62, 0.42, 0.66));
    let rot = true;          // 物理：地球是否自转（决定地转偏向力）
    let autoSpin = true;     // 动画：视角是否自动旋转
    let showWind = true;
    let showClouds = true;
    let showDiagram = true;  // 教材剖面图开关（默认开）
    let cloudSpeed = 1;
    let selected = 'hadley-n';
    let hover = null;
    let spin = U.deg(cam.yaw);
    let hits = [];
    let lastT = 0;
    let cellSeg = null;
    let compactDiag = typeof window !== 'undefined' && window.innerWidth < 720;

    const R = 1;

    /* ---- 地表点 → 风的方向（3D） ---- */
    const windDir3 = (lat, lon, heading) => {
      const a = U.rad(lat), b = U.rad(lon);
      const east = T.v3(Math.cos(b), 0, -Math.sin(b));
      const north = T.v3(-Math.sin(a) * Math.sin(b), Math.cos(a), -Math.sin(a) * Math.cos(b));
      const h = U.rad(heading);
      return T.norm(T.add(T.mul(north, Math.cos(h)), T.mul(east, Math.sin(h))));
    };

    const isFront = (p, threshold = 0.02) => {
      const n = T.norm(p);
      const toEye = T.norm(T.sub(camObj.eye, p));
      return T.dot(n, toEye) > threshold;
    };
    let camObj = T.camera(cam);

    /* =========================================================
       教材剖面图（2D SVG）
       ========================================================= */
    const renderDiagram = () => {
      const C = compactDiag;
      const P = C ? {
        W: 360, H: 606,
        titleX: 21, titleY: 22.5, titleSize: 15.4, barX: 12, barY: 8, barW: 3, barH: 16,
        subX: 21, subY: 40, subSize: 9.3,
        pillW: 108, pillH: 22, pillX: 240, pillY: 9, pillSize: 9.3, pillRx: 11, pillTX: 294, pillTY: 20.3,
        capY: 63, capSize: 8.5,
        axisX: 33, tickTextX: 28, tickSize: 9.0,
        colL: 40, colR: 176, colW: 136,
        top: 88, bottom: 520, y0: 304, ppd: 2.4,
        blockH: 19, blockFont: 10.4, blockRx: 6,
        windX0: 48, windX1: 92, windTextX: 99, windFont: 10.0, windDirFont: 8.2,
        windLineW: 2.5, windHead: 8.3,
        hlX: 37, hlW: 142, hlH: 44,
        xL: 190, xR: 346, loopW: 2.2, loopSelW: 2.8, loopRadius: 11.5,
        cellTitleFont: 9.6, branchFont: 8.3, loopHead: 8.4, edgeAbove: 5.0, edgeBelow: 12.2,
        singleTitle: 11.4, singleOver: 8.8, singleBranch: 8.9, singleSub: 8.0, singleHead: 9.6, singleLoopW: 2.7, singleRadius: 16,
        legendX: 14, legendFont: 9.0, legendDivY: 542, legendY1: 555, legendY2: 571, legendY3: 587,
        dimLoop: 0.62, dimWind: 0.70
      } : {
        W: 440, H: 604,
        titleX: 29, titleY: 26.5, titleSize: 17, barX: 18, barY: 10, barW: 3.2, barH: 17,
        subX: 29, subY: 47, subSize: 10.4,
        pillW: 118, pillH: 24, pillX: 302, pillY: 12, pillSize: 10.2, pillRx: 12, pillTX: 361, pillTY: 24.4,
        capY: 72, capSize: 9.3,
        axisX: 38, tickTextX: 32, tickSize: 9.6,
        colL: 48, colR: 200, colW: 152,
        top: 94, bottom: 526, y0: 310, ppd: 2.4,
        blockH: 22, blockFont: 11.3, blockRx: 7,
        windX0: 60, windX1: 110, windTextX: 120, windFont: 11.2, windDirFont: 9.1,
        windLineW: 2.9, windHead: 9.7,
        hlX: 45, hlW: 158, hlH: 45,
        xL: 222, xR: 420, loopW: 2.5, loopSelW: 3.1, loopRadius: 15,
        cellTitleFont: 11.0, branchFont: 9.2, loopHead: 10.6, edgeAbove: 5.6, edgeBelow: 13.6,
        singleTitle: 13.2, singleOver: 9.4, singleBranch: 9.7, singleSub: 8.7, singleHead: 12.2, singleLoopW: 3.0, singleRadius: 20,
        legendX: 22, legendFont: 9.6, legendDivY: 548, legendY1: 562, legendY2: 578, legendY3: 594,
        dimLoop: 0.62, dimWind: 0.70
      };
      const W = P.W, H = P.H;
      const yOf = (lat) => P.y0 - lat * P.ppd;
      const f = (v) => n1(v);

      let s = `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${rot ? '教材剖面图：三圈环流、七个气压带与六个风带' : '教材剖面图：不自转时的单圈环流'}">`;

      /* ---- 标题栏 ---- */
      const accentC = rot ? '#22d3ee' : '#ff9f6b';
      s += `<rect x="${P.barX}" y="${P.barY}" width="${P.barW}" height="${P.barH}" rx="1.5" fill="${accentC}"/>`;
      s += `<text x="${P.titleX}" y="${P.titleY}" font-size="${P.titleSize}" font-weight="800" fill="#eaf3ff" letter-spacing=".4">教材剖面图</text>`;
      s += `<text x="${P.subX}" y="${P.subY}" font-size="${P.subSize}" fill="#8ea6ca">${rot ? '90°N → 90°S · 七带六风 · 三圈环流' : '90°N → 90°S · 单圈环流 · 无地转偏向力'}</text>`;
      s += `<rect x="${P.pillX}" y="${P.pillY}" width="${P.pillW}" height="${P.pillH}" rx="${P.pillRx}" fill="${rot ? 'rgba(34,211,238,.10)' : 'rgba(255,159,107,.10)'}" stroke="${rot ? 'rgba(34,211,238,.38)' : 'rgba(255,159,107,.44)'}"/>`;
      s += `<text x="${P.pillTX}" y="${P.pillTY}" text-anchor="middle" font-size="${P.pillSize}" font-weight="600" fill="${rot ? '#a5f3fc' : '#ffc7a3'}">${rot ? '三圈环流 · 自转' : '单圈环流 · 不自转'}</text>`;

      /* ---- 纬度参考线 + 纵轴刻度 ---- */
      const ticks = [90, 60, 30, 0, -30, -60, -90];
      for (const lat of ticks) {
        const y = yOf(lat);
        s += `<line x1="${P.axisX + 4}" y1="${f(y)}" x2="${W - P.legendX}" y2="${f(y)}" stroke="rgba(140,180,240,${lat === 0 ? 0.15 : 0.085})" stroke-width="1" stroke-dasharray="2 5"/>`;
      }
      const colDivX = (P.colR + P.xL) / 2;
      s += `<line x1="${f(colDivX)}" y1="${P.top - 10}" x2="${f(colDivX)}" y2="${P.bottom + 10}" stroke="rgba(140,180,240,.15)" stroke-width="1" stroke-dasharray="3 5"/>`;
      s += `<line x1="${P.axisX}" y1="${P.top}" x2="${P.axisX}" y2="${P.bottom}" stroke="rgba(142,184,240,.34)" stroke-width="1.2"/>`;
      for (const lat of ticks) {
        const y = yOf(lat);
        const label = lat > 0 ? `${lat}°N` : lat < 0 ? `${-lat}°S` : '0°';
        s += `<line x1="${P.axisX - 3.5}" y1="${f(y)}" x2="${P.axisX + 3.5}" y2="${f(y)}" stroke="rgba(150,190,245,.55)" stroke-width="1.1"/>`;
        s += `<text x="${P.tickTextX}" y="${f(y + P.tickSize * 0.35)}" text-anchor="end" class="tc-monotx" font-size="${P.tickSize}" fill="${lat === 0 ? '#d6e6fb' : '#8fa9cf'}" font-weight="${lat === 0 ? 600 : 400}">${label}</text>`;
      }

      /* ---- 两栏小标题 ---- */
      s += `<text x="${P.colL}" y="${P.capY}" font-size="${P.capSize}" font-weight="600" fill="rgba(142,170,214,.82)">${rot ? '近地面 · 气压带与风带' : '近地面 · 气压带'}</text>`;
      s += `<text x="${P.xL}" y="${P.capY}" font-size="${P.capSize}" font-weight="600" fill="rgba(142,170,214,.82)">${rot ? '大气环流剖面 · 高度 →' : '单圈环流剖面 · 高度 →'}</text>`;

      const legendCells = [];
      const legendWinds = [];

      if (rot) {
        /* ================= 三圈环流模式 · 左栏：七条气压带 ================= */
        for (const b of BELTS) {
          // 极地高压带 86° → 在剖面里贴到 90° 极点上，与纵轴刻度对齐
          const latDisp = Math.abs(b.lat) > 80 ? Math.sign(b.lat) * 90 : b.lat;
          const y = yOf(latDisp);
          const low = b.type === 'low';
          const fill = low ? 'rgba(255,95,109,.15)' : 'rgba(77,163,255,.14)';
          const stroke = low ? 'rgba(255,107,125,.74)' : 'rgba(92,168,255,.74)';
          const textCol = low ? '#ffd6da' : '#d5e8ff';
          s += `<g class="tc-belt"><rect x="${P.colL}" y="${f(y - P.blockH / 2)}" width="${P.colW}" height="${P.blockH}" rx="${P.blockRx}" fill="${fill}" stroke="${stroke}" stroke-width="1.1"/>`;
          s += `<text x="${f(P.colL + P.colW / 2)}" y="${f(y + P.blockFont * 0.35)}" text-anchor="middle" font-size="${P.blockFont}" font-weight="700" fill="${textCol}">${low ? '↑' : '↓'} ${b.name}</text></g>`;
        }

        /* ================= 三圈环流模式 · 左栏：六个风带 ================= */
        WINDS.forEach((wb, wi) => {
          const mid = (wb.lat0 + wb.lat1) / 2;
          const y = yOf(mid);
          const isSel = selected && CELLS.find((c) => c.id === selected).wind === wi;
          const h = U.rad(wb.heading);
          const ux = Math.sin(h), uy = -Math.cos(h);   // 屏幕坐标：向北 = 向上
          const cx = (P.windX0 + P.windX1) / 2;
          const half = ((P.windX1 - P.windX0) / 2) / Math.max(0.2, Math.abs(ux));
          const x1 = cx - ux * half, y1 = y - uy * half;
          const x2 = cx + ux * half, y2 = y + uy * half;
          const bright = U.mix(wb.color, '#ffffff', 0.16);
          s += `<g class="tc-wind-row" data-wind="${wi}" opacity="${isSel ? 1 : P.dimWind}">`;
          if (isSel) {
            const cellCol = CELLS.find((c) => c.id === selected).color;
            s += `<rect x="${P.hlX}" y="${f(y - P.hlH / 2)}" width="${P.hlW}" height="${P.hlH}" rx="11" fill="${U.rgba(cellCol, 0.11)}" stroke="${U.rgba(cellCol, 0.48)}" stroke-width="1"/>`;
          }
          s += svgArrow(x1, y1, x2, y2, wb.color, { width: P.windLineW, head: P.windHead });
          s += `<text x="${P.windTextX}" y="${f(y - P.windFont * 0.30)}" font-size="${P.windFont}" font-weight="700" fill="${bright}">${wb.name}</text>`;
          s += `<text x="${P.windTextX}" y="${f(y + P.windDirFont * 1.28)}" font-size="${P.windDirFont}" fill="rgba(192,210,240,.78)">${wb.dir}</text>`;
          s += `</g>`;
        });

        /* ================= 三圈环流模式 · 右栏：六个环流闭合圈 ================= */
        const drawLoop = (c, isSelected) => {
          const latMin = Math.min(c.lat0, c.lat1), latMax = Math.max(c.lat0, c.lat1);
          const inset = 3;
          const insetLat = (lat) => yOf(lat) + (lat === latMax ? inset : -inset);
          const yRise = insetLat(c.rise), ySink = insetLat(c.sink);
          const xL = P.xL, xR = P.xR, w = xR - xL, xMid = (xL + xR) / 2;
          const yTop = Math.min(yRise, ySink), yBot = Math.max(yRise, ySink), h = yBot - yTop, yMid = (yRise + ySink) / 2;
          const rr = Math.min(P.loopRadius, w * 0.2, h * 0.28);
          const d = roundedFlowPath([[xL, yRise], [xR, yRise], [xR, ySink], [xL, ySink]], rr);
          const col = c.color;
          const bright = U.mix(col, '#ffffff', 0.22);
          const lineW = isSelected ? P.loopSelW : P.loopW;
          const head = isSelected ? P.loopHead * 1.08 : P.loopHead;
          const hemi = c.lat0 >= 0 ? '北' : '南';

          let g = `<g class="tc-cell" data-cell="${c.id}" tabindex="0" role="button" aria-label="选中${hemi}半球${c.name}，对应${c.sub}" opacity="${isSelected ? 1 : P.dimLoop}">`;
          if (isSelected) g += `<path d="${d}" fill="none" stroke="${col}" stroke-opacity=".15" stroke-width="${lineW + 7}" stroke-linecap="round"/>`;
          g += `<path d="${d}" fill="${U.rgba(col, isSelected ? 0.085 : 0.04)}" stroke="none"/>`;
          g += `<path class="tc-loop-main" d="${d}" fill="none" stroke="${col}" stroke-width="${lineW}" stroke-linejoin="round" stroke-linecap="round"/>`;
          if (isSelected) {
            g += `<path class="tc-flow" d="${d}" fill="none" stroke="#ffffff" stroke-opacity=".78" stroke-width="${C ? 1.1 : 1.4}" stroke-linecap="round" stroke-dasharray="${C ? '2.2 17.8' : '2.8 17.2'}"/>`;
          }
          const xRise = xL + 0.34 * w, xSink = xL + 0.66 * w;
          g += `<path d="${arrowHead(xRise, yRise, 1, 0, head)}" fill="${bright}"/>`;
          g += `<path d="${arrowHead(xR, yMid, 0, Math.sign(ySink - yRise), head)}" fill="${bright}"/>`;
          g += `<path d="${arrowHead(xSink, ySink, -1, 0, head)}" fill="${bright}"/>`;
          g += `<path d="${arrowHead(xL, yMid, 0, Math.sign(yRise - ySink), head)}" fill="${bright}"/>`;

          g += `<text x="${f(xMid)}" y="${f(yMid + P.cellTitleFont * 0.35)}" text-anchor="middle" font-size="${P.cellTitleFont}" font-weight="700" fill="${bright}">${c.name}·${hemi}</text>`;
          const riseLabelY = yRise > ySink ? yRise - P.edgeAbove : yRise + P.edgeBelow;
          const sinkLabelY = ySink > yRise ? ySink - P.edgeAbove : ySink + P.edgeBelow;
          g += `<text x="${f(xRise)}" y="${f(riseLabelY)}" text-anchor="middle" font-size="${P.branchFont}" font-weight="600" fill="rgba(222,234,252,.88)">上升</text>`;
          g += `<text x="${f(xSink)}" y="${f(sinkLabelY)}" text-anchor="middle" font-size="${P.branchFont}" font-weight="600" fill="rgba(222,234,252,.88)">下沉</text>`;
          g += `<text x="${f(xL + (C ? 8 : 10))}" y="${f(yMid + P.branchFont * 0.35)}" font-size="${P.branchFont}" fill="rgba(196,215,244,.74)">近地面</text>`;
          g += `<text x="${f(xR - (C ? 8 : 10))}" y="${f(yMid + P.branchFont * 0.35)}" text-anchor="end" font-size="${P.branchFont}" fill="rgba(196,215,244,.74)">高空回流</text>`;
          g += `<rect class="tc-hit" x="${xL - 3}" y="${f(yTop - 2)}" width="${w + 6}" height="${f(h + 4)}" fill="none" pointer-events="all"/>`;
          g += `</g>`;
          return g;
        };

        const order = CELLS.slice().sort((a, b) => (a.id === selected ? 1 : 0) - (b.id === selected ? 1 : 0));
        for (const c of order) s += drawLoop(c, c.id === selected);

        legendCells.push({ label: '低纬环流', color: '#4cc9f0' }, { label: '中纬环流', color: '#b388ff' }, { label: '高纬环流', color: '#9aa8bd' });
        legendWinds.push({ label: '信风（低纬）', color: WIND_KINDS.trade.color }, { label: '盛行西风（中纬）', color: WIND_KINDS.westerly.color }, { label: '极地东风（高纬）', color: WIND_KINDS.polar.color });
      } else {
        /* ================= 单圈环流模式（不自转） ================= */
        for (const lat of [90, 0, -90]) {
          const low = lat === 0;
          const y = yOf(lat);
          const name = low ? '赤道低气压带' : '极地高气压带';
          const fill = low ? 'rgba(255,95,109,.15)' : 'rgba(77,163,255,.14)';
          const stroke = low ? 'rgba(255,107,125,.74)' : 'rgba(92,168,255,.74)';
          const textCol = low ? '#ffd6da' : '#d5e8ff';
          s += `<g class="tc-belt"><rect x="${P.colL}" y="${f(y - P.blockH / 2)}" width="${P.colW}" height="${P.blockH}" rx="${P.blockRx}" fill="${fill}" stroke="${stroke}" stroke-width="1.1"/>`;
          s += `<text x="${f(P.colL + P.colW / 2)}" y="${f(y + P.blockFont * 0.35)}" text-anchor="middle" font-size="${P.blockFont}" font-weight="700" fill="${textCol}">${low ? '↑' : '↓'} ${name}</text></g>`;
        }
        const cx = (P.colL + P.colR) / 2;
        const notes = C ? [
          [176, '假设地球不自转', '#ffc09a', 9.8, 700],
          [194, '没有地转偏向力', '#cbdaf1', 8.8, 400],
          [211, '→ 无七带六风', 'rgba(160,186,224,.82)', 8.4, 400],
          [404, '南北各一个单圈环流', '#cbdaf1', 8.8, 400],
          [421, '近地面：极地 → 赤道', 'rgba(160,186,224,.84)', 8.4, 400]
        ] : [
          [182, '假设地球不自转', '#ffc09a', 10.8, 700],
          [201, '没有地转偏向力', '#cbdaf1', 9.6, 400],
          [219, '→ 无七个气压带、六个风带', 'rgba(160,186,224,.84)', 9.1, 400],
          [410, '南北各一个单圈环流', '#cbdaf1', 9.6, 400],
          [430, '近地面：极地 → 赤道', 'rgba(160,186,224,.84)', 9.1, 400]
        ];
        for (const ln of notes) {
          s += `<text x="${f(cx)}" y="${ln[0]}" text-anchor="middle" font-size="${ln[3]}" font-weight="${ln[4]}" fill="${ln[2]}">${ln[1]}</text>`;
        }

        const drawSingle = (c, hemi) => {
          const latMin = Math.min(c.lat0, c.lat1), latMax = Math.max(c.lat0, c.lat1);
          const inset = 3;
          const insetLat = (lat) => yOf(lat) + (lat === latMax ? inset : -inset);
          const yRise = insetLat(0), ySink = insetLat(c.sink);
          const xL = P.xL, xR = P.xR, w = xR - xL, xMid = (xL + xR) / 2;
          const yTop = Math.min(yRise, ySink), yBot = Math.max(yRise, ySink), yMid = (yRise + ySink) / 2;
          const d = roundedFlowPath([[xL, yRise], [xR, yRise], [xR, ySink], [xL, ySink]], P.singleRadius);
          const col = c.color;
          const bright = U.mix(col, '#ffffff', 0.18);
          let g = `<g class="tc-single">`;
          g += `<path d="${d}" fill="none" stroke="${col}" stroke-opacity=".16" stroke-width="${P.singleLoopW + 7}" stroke-linecap="round"/>`;
          g += `<path d="${d}" fill="rgba(255,159,107,.07)" stroke="none"/>`;
          g += `<path class="tc-loop-main" d="${d}" fill="none" stroke="${col}" stroke-width="${P.singleLoopW}" stroke-linejoin="round" stroke-linecap="round"/>`;
          g += `<path class="tc-flow" d="${d}" fill="none" stroke="#fff3e6" stroke-opacity=".8" stroke-width="${C ? 1.2 : 1.5}" stroke-linecap="round" stroke-dasharray="${C ? '2.4 17.6' : '3 17'}"/>`;
          const head = P.singleHead;
          const xRise = xL + 0.36 * w, xSink = xL + 0.64 * w;
          g += `<path d="${arrowHead(xRise, yRise, 1, 0, head)}" fill="${bright}"/>`;
          g += `<path d="${arrowHead(xR, yMid, 0, Math.sign(ySink - yRise), head)}" fill="${bright}"/>`;
          g += `<path d="${arrowHead(xSink, ySink, -1, 0, head)}" fill="${bright}"/>`;
          g += `<path d="${arrowHead(xL, yMid, 0, Math.sign(yRise - ySink), head)}" fill="${bright}"/>`;

          g += `<text x="${f(xMid)}" y="${f(yMid - 4)}" text-anchor="middle" font-size="${P.singleOver}" font-weight="600" fill="rgba(208,226,250,.8)" letter-spacing="1.5">${hemi}半球</text>`;
          g += `<text x="${f(xMid)}" y="${f(yMid + P.singleTitle * 0.92)}" text-anchor="middle" font-size="${P.singleTitle}" font-weight="800" fill="${bright}">单圈环流</text>`;

          const riseLabelY = yRise > ySink ? yRise - P.singleBranch * 0.9 : yRise + P.singleBranch * 1.75;
          const sinkLabelY = ySink > yRise ? ySink - P.singleBranch * 0.9 : ySink + P.singleBranch * 1.75;
          g += `<text x="${f(xRise)}" y="${f(riseLabelY)}" text-anchor="middle" font-size="${P.singleBranch}" font-weight="600" fill="${bright}">赤道受热上升</text>`;
          g += `<text x="${f(xSink)}" y="${f(sinkLabelY)}" text-anchor="middle" font-size="${P.singleBranch}" font-weight="600" fill="${bright}">极地冷却下沉</text>`;
          g += `<text x="${f(xR - (C ? 8 : 10))}" y="${f(yMid - 13)}" text-anchor="end" font-size="${P.singleBranch}" font-weight="600" fill="${bright}">高空流向极地</text>`;
          g += `<text x="${f(xL + (C ? 8 : 10))}" y="${f(yMid + 22)}" font-size="${P.singleBranch}" font-weight="600" fill="${bright}">近地面回流</text>`;
          g += `<text x="${f(xL + (C ? 8 : 10))}" y="${f(yMid + 22 + P.singleSub * 1.65)}" font-size="${P.singleSub}" fill="rgba(196,215,244,.78)">极地 → 赤道</text>`;
          g += `</g>`;
          return g;
        };
        s += drawSingle({ lat0: 0, lat1: 90, rise: 0, sink: 90, color: '#ff9f6b' }, '北');
        s += drawSingle({ lat0: -90, lat1: 0, rise: 0, sink: -90, color: '#ff9f6b' }, '南');
      }

      /* ---- 图例 ---- */
      const ly1 = P.legendY1, ly2 = P.legendY2, ly3 = P.legendY3, lf = P.legendFont, lx = P.legendX;
      s += `<line x1="${lx}" y1="${P.legendDivY}" x2="${W - lx}" y2="${P.legendDivY}" stroke="rgba(140,180,240,.13)" stroke-width="1"/>`;
      if (rot) {
        // 第一行：低压 / 高压
        s += `<rect x="${lx}" y="${ly1 - 8.5}" width="10" height="10" rx="2.5" fill="#ff5f6d"/><text x="${lx + 16}" y="${ly1}" font-size="${lf}" fill="#c4d2e8">低压（气流上升）</text>`;
        const xB = C ? 172 : 186;
        s += `<rect x="${xB}" y="${ly1 - 8.5}" width="10" height="10" rx="2.5" fill="#4da3ff"/><text x="${xB + 16}" y="${ly1}" font-size="${lf}" fill="#c4d2e8">高压（气流下沉）</text>`;
        s += `<text x="${W - lx}" y="${ly1}" text-anchor="end" font-size="${C ? 8.2 : 8.9}" fill="rgba(140,168,210,.62)">点环流圈切换</text>`;
        // 第二行：三类风
        const starts = C ? [14, 100, 204] : [22, 118, 233];
        legendWinds.forEach((it, i) => {
          const x = starts[i];
          s += svgArrow(x, ly2 + 3, x + (C ? 15 : 17), ly2 - 3.5, it.color, { width: 1.9, head: C ? 5.6 : 6.4, halo: false });
          s += `<text x="${x + (C ? 20 : 22)}" y="${ly2}" font-size="${lf}" fill="#bdcbe2">${it.label}</text>`;
        });
        // 第三行：三类环流圈
        const cStarts = C ? [14, 92, 170] : [22, 104, 186];
        legendCells.forEach((it, i) => {
          const x = cStarts[i];
          s += `<line x1="${x}" y1="${ly3 - 3}" x2="${x + 15}" y2="${ly3 - 3}" stroke="${it.color}" stroke-width="2.6" stroke-linecap="round"/><circle cx="${x + 7.5}" cy="${ly3 - 3}" r="2.7" fill="${it.color}"/>`;
          s += `<text x="${x + (C ? 20 : 22)}" y="${ly3}" font-size="${lf}" fill="#bdcbe2">${it.label}</text>`;
        });
      } else {
        const xB = C ? 172 : 186;
        s += `<rect x="${lx}" y="${ly1 - 8.5}" width="10" height="10" rx="2.5" fill="#ff5f6d"/><text x="${lx + 16}" y="${ly1}" font-size="${lf}" fill="#c4d2e8">低压（气流上升）</text>`;
        s += `<rect x="${xB}" y="${ly1 - 8.5}" width="10" height="10" rx="2.5" fill="#4da3ff"/><text x="${xB + 16}" y="${ly1}" font-size="${lf}" fill="#c4d2e8">高压（气流下沉）</text>`;
        s += `<rect x="${lx}" y="${ly2 - 8}" width="17" height="10" rx="5" fill="none" stroke="#ff9f6b" stroke-width="2"/><text x="${lx + 23}" y="${ly2}" font-size="${C ? 8.8 : 9.4}" fill="#ffc7a3">单圈环流：赤道上升 → 极地下沉 → 近地面回流</text>`;
        s += `<text x="${lx + 1}" y="${ly3}" font-size="${C ? 8.4 : 9.0}" fill="rgba(160,186,224,.82)">无地转偏向力：不形成七个气压带和六个风带</text>`;
      }

      s += `</svg>`;
      diagramInner.innerHTML = s;
    };

    /* ---- 剖面图交互：点击/回车选中环流圈 ---- */
    const activateDiagramTarget = (ev) => {
      const t = ev.target && ev.target.closest ? ev.target.closest('[data-cell]') : null;
      if (!t) return;
      const id = t.getAttribute('data-cell');
      if (id) selectCellById(id, { toast: true });
    };
    diagramInner.addEventListener('click', activateDiagramTarget);
    diagramInner.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        if (ev.target && ev.target.closest && ev.target.closest('[data-cell]')) {
          ev.preventDefault();
          activateDiagramTarget(ev);
        }
      }
    });

    /* ---- 布局同步：宽屏右栏 / 窄屏下方 / 关闭时全宽 ---- */
    let splitMode = false;
    const SPLIT_MIN = 1000;
    const syncLayout = () => {
      const L = layoutEl.clientWidth || 0;
      const canSplit = showDiagram && L >= SPLIT_MIN;
      splitMode = canSplit;
      layoutEl.classList.toggle('tc-split', canSplit);
      layoutEl.classList.toggle('tc-stack', showDiagram && !canSplit);
      layoutEl.classList.toggle('tc-nodiagram', !showDiagram);
      if (showDiagram && L > 0) {
        const dw = diagramInner.clientWidth || Math.min(L, 480);
        const compactNow = !canSplit && dw < 430;
        if (compactNow !== compactDiag) {
          compactDiag = compactNow;
          renderDiagram();
        }
      }
    };
    let layoutRo = null;
    if (typeof ResizeObserver !== 'undefined') {
      layoutRo = new ResizeObserver(() => syncLayout());
      layoutRo.observe(layoutEl);
      layoutRo.observe(diagramInner);
    } else {
      window.addEventListener('resize', syncLayout);
    }

    /* ---- 环流圈选择（球面 / 分段按钮 / 剖面图共用） ---- */
    function selectCellById(id, opt = {}) {
      const idx = CELLS.findIndex((c) => c.id === id);
      if (idx < 0) return;
      selected = id;
      if (cellSeg && cellSeg.select) cellSeg.select(idx);
      renderDiagram();
      if (opt.toast && G.toast) G.toast(CELLS[idx].name + ' · ' + CELLS[idx].sub);
    }

    /* =========================================================
       3D 场景绘制
       ========================================================= */
    const draw = (c, w, h, t) => {
      const dt = lastT ? Math.min(0.05, t - lastT) : 0.016;
      lastT = t;
      if (autoSpin) cam.yaw += dt * 0.15;
      // 拖拽惯性：松手后继续滑一小段，再缓慢停下
      if (!autoSpin && !dragging) {
        if (Math.abs(inertiaY) > 0.0015 || Math.abs(inertiaP) > 0.0015) {
          cam.yaw += inertiaY * 0.18;
          cam.pitch = U.clamp(cam.pitch + inertiaP * 0.18, -1.25, 1.25);
          inertiaY *= 0.86;
          inertiaP *= 0.86;
        } else { inertiaY = 0; inertiaP = 0; }
      }
      spin = U.deg(cam.yaw);
      camObj = T.camera(cam);
      const cm = camObj;

      const wide = w >= 560;   // 是否有足够空间在球两侧放标注列

      c.clearRect(0, 0, w, h);
      const bg = c.createRadialGradient(w * 0.5, h * 0.45, 0, w * 0.5, h * 0.45, Math.max(w, h) * 0.85);
      bg.addColorStop(0, '#060d18');
      bg.addColorStop(1, '#010306');
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);

      T.starfield(c, cm, w, h, 21, wide ? 170 : 90);

      // 大气层外辉光
      E.atmosphere(c, cm, w, h, R, 'rgba(96,190,255,', 1.15);

      /* ---- 地球：烘焙贴图 + 逐像素采样 ---- */
      E.drawRealistic(c, cm, w, h, R, {
        sample: w >= 840 ? 460 : w >= 560 ? 410 : 280,
        time: t,
        clouds: showClouds,
        cloudWind: cloudSpeed
      });

      // 海面高光
      E.specular(c, cm, w, h, R, LIGHT, 0.5);

      // 经纬网（只画正面）
      E.graticule3(c, cm, w, h, R * 1.002, { stepLat: 30, stepLon: 30, color: 'rgba(150,215,255,.10)' });

      /* ---- 气压带（自转模式才有七带六风） ---- */
      if (rot) for (const b of BELTS) {
        const col = b.type === 'low' ? '#ff5f6d' : '#4da3ff';
        const lo = Math.max(-90, b.lat - b.half), hi = Math.min(90, b.lat + b.half);
        const faces = T.sphereFaces(R * 1.006, 60, 2, () => col, LIGHT, {
          startLat: lo, endLat: hi, alpha: 0.21, unlit: true
        });
        T.drawFaces(c, cm, w, h, T.cullFaces(faces, cm));
        for (const edge of [lo, hi]) {
          const pts = [];
          for (let ln = -180; ln <= 180; ln += 4) pts.push(E.latLonToPoint(edge, ln, R * 1.008));
          E.surfaceLine(c, cm, w, h, pts, U.rgba(col, 0.72), 1.4);
        }
      }

      /* ---- 3D 风带箭头：加粗、发光、高饱和；选中环流对应的风带高亮，其余淡出 ---- */
      const overlay = [];
      const glows = [];
      if (rot && showWind) {
        const selCellObj = CELLS.find((x) => x.id === selected);
        const selWind = selCellObj ? selCellObj.wind : -1;
        WINDS.forEach((wb, wi) => {
          const isSel = wi === selWind;
          const n = (wb.kind === 'trade') ? 12 : 10;
          // 经度分布跟着当前正对镜头的经线（spin）走：风带是绕地球一圈的，
          // 这样任意时刻正对镜头的一侧都有近处箭头，极地风带也不会转到背面而“消失”。
          const phase = (wi % 2 ? 12 : 0) + (wb.kind === 'westerly' ? 8 : 0);
          for (let i = 0; i < n; i++) {
            const lon = spin + (i / n) * 360 + phase;
            const lat = (wb.lat0 + wb.lat1) / 2 + ((i % 2) ? 3.1 : -3.1);
            const p = E.latLonToPoint(lat, lon, R * 1.010);
            if (!isFront(p, 0.03)) continue;
            const dir = windDir3(lat, lon, wb.heading);
            const len = R * (isSel ? 0.235 : 0.205);
            const to = T.add(p, T.mul(dir, len));
            const faces = T.arrow3d({
              from: p, to,
              r: R * (isSel ? 0.0145 : 0.0102),
              headLen: R * (isSel ? 0.096 : 0.074),
              headR: R * (isSel ? 0.037 : 0.027),
              color: wb.color, light: LIGHT, seg: 8
            });
            const alpha = isSel ? 1 : 0.30;
            for (const face of faces) { face.alpha = alpha; overlay.push(face); }
            const qa = T.project(cm, p, w, h), qb = T.project(cm, to, w, h);
            if (qa.on && qb.on) glows.push({ a: qa, b: qb, color: wb.color, sel: isSel });
          }
        });
      }

      /* ---- 环流圈：闭合回路（上升 → 高空回流 → 下沉 → 近地面回流） ---- */
      const drawCellRing = (riseLat, sinkLat, col, hi, lw) => {
        const lon = spin + 18;
        const ring = [];
        const NSEG = 56;
        // 高空高度在 72° 以上向极地逐渐收拢：环流到极地附近一边流向极地、一边下沉，
        // 既符合“高空流向极地 → 极地下沉”的形态，也保证高纬环流不会顶出画布上沿。
        const altAt = (lat) => hi * (Math.abs(lat) <= 72 ? 1 : 1 - 0.44 * (Math.abs(lat) - 72) / 18);
        const hiRise = altAt(riseLat), hiSink = altAt(sinkLat);
        for (let i = 0; i <= NSEG; i++) {
          const u = i / NSEG;
          let la, hh;
          if (u < 0.25) {                                  // ① 上升侧
            la = riseLat; hh = hiRise * (u / 0.25);
          } else if (u < 0.5) {                            // ② 高空回流 上升侧 → 下沉侧
            const f = (u - 0.25) / 0.25;
            la = riseLat + (sinkLat - riseLat) * f; hh = U.lerp(hiRise, hiSink, f);
          } else if (u < 0.75) {                           // ③ 下沉侧
            const f = (u - 0.5) / 0.25;
            la = sinkLat; hh = hiSink * (1 - f);
          } else {                                          // ④ 近地面回流 下沉侧 → 上升侧
            const f = (u - 0.75) / 0.25;
            la = sinkLat + (riseLat - sinkLat) * f; hh = 0.014;
          }
          ring.push(E.latLonToPoint(la, lon, R * 1.004 + R * hh));
        }

        // 投影成屏幕折线（断开背面的部分）
        const screenRuns = [];
        let run = [];
        for (let i = 0; i < ring.length; i++) {
          const vis = isFront(ring[i], 0.02);
          if (vis) {
            const q = T.project(cm, ring[i], w, h);
            if (q.on) run.push(q);
          } else if (run.length) { screenRuns.push(run); run = []; }
        }
        if (run.length) screenRuns.push(run);

        c.save();
        c.lineJoin = 'round';
        c.strokeStyle = U.rgba(col, 0.88);
        c.lineWidth = lw;
        c.shadowColor = U.rgba(col, 0.55);
        c.shadowBlur = 11;
        for (const rr of screenRuns) {
          if (rr.length < 2) continue;
          c.beginPath();
          c.moveTo(rr[0].x, rr[0].y);
          for (let i = 1; i < rr.length; i++) c.lineTo(rr[i].x, rr[i].y);
          c.stroke();
        }
        c.restore();

        // 沿回路点四个方向箭头
        const marks = [0.10, 0.36, 0.60, 0.86];
        for (const u of marks) {
          const idx = Math.round(u * NSEG);
          const a = ring[Math.max(0, idx - 1)];
          const b = ring[Math.min(ring.length - 1, idx + 1)];
          if (!isFront(a, 0.05) || !isFront(b, 0.05)) continue;
          const qa = T.project(cm, a, w, h);
          const qb = T.project(cm, b, w, h);
          if (!qa.on || !qb.on) continue;
          const ang = Math.atan2(qb.y - qa.y, qb.x - qa.x);
          c.save();
          c.translate(qb.x, qb.y);
          c.rotate(ang);
          c.beginPath();
          c.moveTo(8, 0); c.lineTo(-5, 4.7); c.lineTo(-5, -4.7);
          c.closePath();
          c.fillStyle = U.rgba(U.mix(col, '#ffffff', 0.35), 0.96);
          c.fill();
          c.restore();
        }
      };

      const pressAt = (lat) => {
        const a = Math.abs(lat);
        if (a < 8) return '低压';
        if (Math.abs(a - 30) < 8) return '高压';
        if (Math.abs(a - 60) < 8) return '低压';
        return '高压';
      };
      const pressColor = (txt) => txt === '低压' ? '#ff8b8b' : '#7fb4ff';
      const drawPressTag = (lat, txt) => {
        // 极地附近的标签别浮到画布外：极地高压贴着极点上空一点放
        // 窄画布（手机）上顶部留白有限，极地高压只在下方剖面图里标注，避免与 HUD 标题行重叠
        if (Math.abs(lat) >= 80 && w < 560) return;
        const rr = Math.abs(lat) >= 80 ? R * 1.035 : R * 1.30;
        const pp = E.latLonToPoint(lat, spin + 18, rr);
        const qq = T.project(cm, pp, w, h);
        // 极点上空/南极附近的点在球面法向意义下可能已在“地平线”之外，
        // 但投影仍在画布内，所以只做屏幕边界判断，不丢掉极地高压标签。
        if (!qq.on || qq.x < 14 || qq.x > w - 14 || qq.y < 10 || qq.y > h - 10) return;
        U.text(c, txt, qq.x, qq.y, { size: 10, align: 'center', weight: 700, color: pressColor(txt), shadow: 4 });
      };

      const cell = rot ? CELLS.find((x) => x.id === selected) : null;
      if (rot) {
        if (cell) {
          drawCellRing(cell.rise, cell.sink, cell.color, 0.21, 2.9);
          drawPressTag(cell.rise, pressAt(cell.rise));
          drawPressTag(cell.sink, pressAt(cell.sink));
        }
      } else {
        // 不自转：没有地转偏向力 → 只形成南北两个单圈环流
        // 赤道受热上升 → 高空流向极地 → 极地冷却下沉 → 近地面流回赤道
        drawCellRing(0, 90, '#ff9f6b', 0.19, 2.9);
        drawCellRing(0, -90, '#ff9f6b', 0.19, 2.9);
        drawPressTag(0, '低压');
        drawPressTag(90, '高压');
        drawPressTag(-90, '高压');
      }

      /* ---- 3D 箭头下方的柔光（只负责把风带从云层里“托”出来） ---- */
      if (glows.length) {
        c.save();
        c.lineCap = 'round';
        for (const g of glows) {
          c.strokeStyle = `rgba(2,7,18,${g.sel ? 0.5 : 0.25})`;
          c.lineWidth = g.sel ? 12 : 8;
          c.beginPath(); c.moveTo(g.a.x, g.a.y); c.lineTo(g.b.x, g.b.y); c.stroke();
        }
        for (const g of glows) {
          c.save();
          c.strokeStyle = U.rgba(g.color, g.sel ? 0.42 : 0.10);
          c.lineWidth = g.sel ? 11 : 6;
          c.shadowColor = g.color;
          c.shadowBlur = g.sel ? 18 : 7;
          c.beginPath(); c.moveTo(g.a.x, g.a.y); c.lineTo(g.b.x, g.b.y); c.stroke();
          c.restore();
        }
        c.restore();
      }

      // 统一排序绘制（近处遮挡远处）
      const twoSided = T.twoSided(overlay);
      T.drawFaces(c, cm, w, h, twoSided);

      /* ---- 球面两侧的紧凑标注列（宽画布才显示；窄屏看下方剖面图） ---- */
      if (wide && rot) {
        const cc = T.project(cm, T.v3(0, 0, 0), w, h);
        // 取「正对镜头的经线 +90°」那一点：它在球体边缘，与球心距离就是屏幕半径
        const pe = T.project(cm, E.latLonToPoint(0, spin + 90, R), w, h);
        let Rpx = Math.hypot(pe.x - cc.x, pe.y - cc.y);
        if (!(Rpx > 40)) {
          const f = (h * 0.5) / Math.tan(cm.fov * 0.5);
          Rpx = f * R / Math.sqrt(Math.max(0.04, cm.dist * cm.dist - R * R));
        }
        Rpx = Math.min(Rpx, Math.min(w, h) * 0.52);
        const leftEdge = cc.x - Rpx, rightEdge = cc.x + Rpx;
        const leftTextRight = leftEdge - 12;
        const leftDotX = leftEdge - 6.5;
        const rightDotX = rightEdge + 6.5;
        const rightTextLeft = rightEdge + 12;
        // 按可用空白自适应字号，并保证不越过画布左/右边界
        const fsL = U.clamp((leftEdge - 15) / 6.9, 7.4, 10.0);
        const fsR = U.clamp((w - rightEdge - 15) / 5.2, 7.6, 10.0);
        const topLimit = 94, botLimit = h - 102;   // 让开标题与底部提示胶囊

        // 纬线圈的屏幕高度：沿整圈采样，只取看得见的那段，避免背面点投到画面中心
        const ringY = (lat) => {
          let sum = 0, n = 0;
          for (let k = 0; k < 48; k++) {
            const pj = T.project(cm, E.latLonToPoint(lat, (k / 48) * 360, R), w, h);
            if (pj.z > 0.02) { sum += pj.y; n++; }
          }
          if (!n) return lat > 0 ? cc.y - Rpx * 0.92 : cc.y + Rpx * 0.92;
          return sum / n;
        };

        // 竖直方向排布：先按真实纬度投影，再把拥挤的标签推开
        const layout = (list, keyLat) => {
          const items = list.map((it) => {
            const la = Math.max(-89, Math.min(89, it[keyLat]));
            return Object.assign({}, it, { y: ringY(la) });
          }).sort((a, b) => a.y - b.y);
          const n = items.length;
          const GAP = Math.min(27, (botLimit - topLimit) / Math.max(1, n - 1));
          const pushDown = () => {
            for (let i = 0; i < n; i++) {
              items[i].y = Math.max(items[i].y, i === 0 ? topLimit : items[i - 1].y + GAP);
            }
          };
          pushDown();
          const over = items[n - 1].y - botLimit;
          if (over > 0) {
            for (let i = 0; i < n; i++) items[i].y -= over;
            pushDown();
          }
          return items;
        };

        // 左侧：七个气压带
        layout(BELTS.map((b) => Object.assign({}, b, { latL: Math.abs(b.lat) > 80 ? Math.sign(b.lat) * 89 : b.lat })), 'latL').forEach((b) => {
          const low = b.type === 'low';
          const col = low ? '#ff8a95' : '#78baff';
          c.save();
          c.strokeStyle = U.rgba(col, 0.32);
          c.lineWidth = 1;
          c.setLineDash([2, 3]);
          c.beginPath(); c.moveTo(leftDotX + 4, b.y); c.lineTo(leftDotX + 24, b.y); c.stroke();
          c.restore();
          U.dot(c, leftDotX, b.y, 2.3, col);
          U.text(c, b.name, leftTextRight, b.y - 4.8, {
            size: fsL, align: 'right', color: U.rgba(col, 0.97), weight: 600, shadow: 4
          });
          U.text(c, b.deg, leftTextRight, b.y + fsL * 0.82, {
            size: Math.max(7.2, fsL * 0.78), align: 'right', color: 'rgba(154,184,220,.82)',
            family: 'ui-monospace, monospace'
          });
        });

        // 右侧：六个风带（选中环流对应的风带高亮）
        const selObj = cell || CELLS[0];
        layout(WINDS.map((wb, wi) => Object.assign({}, wb, { midLat: (wb.lat0 + wb.lat1) / 2, wi })), 'midLat')
          .forEach((wb) => {
            const isSel = wb.wi === selObj.wind;
            const col = U.mix(wb.color, '#ffffff', 0.10);
            c.save();
            c.strokeStyle = U.rgba(wb.color, isSel ? 0.48 : 0.22);
            c.lineWidth = 1;
            c.setLineDash([2, 3]);
            c.beginPath(); c.moveTo(rightDotX - 4, wb.y); c.lineTo(rightDotX - 24, wb.y); c.stroke();
            c.restore();
            if (isSel) U.glowDot(c, rightDotX, wb.y, 2.8, wb.color, 9);
            else U.dot(c, rightDotX, wb.y, 2.2, wb.color);
            U.text(c, wb.name, rightTextLeft, wb.y, {
              size: isSel ? fsR * 1.04 : fsR,
              color: U.rgba(col, isSel ? 1 : 0.66),
              weight: isSel ? 700 : 500,
              shadow: isSel ? 6 : 3
            });
          });
      }

      /* ---- 命中区 ---- */
      hits = [];
      if (rot) for (const cl of CELLS) {
        const midLat = (cl.lat0 + cl.lat1) / 2;
        const p = E.latLonToPoint(midLat, spin + 55, R * 1.02);
        if (!isFront(p, 0.15)) continue;
        const q = T.project(cm, p, w, h);
        hits.push({ x: q.x, y: q.y, id: cl.id });
      }

      /* ---- HUD ---- */
      U.text(c, rot ? '3D 三圈环流' : '单圈环流（不自转）', 16, 22, {
        size: 12.5, weight: 700, color: '#dbe9ff'
      });
      const subTxt = rot ? '气压带 · 风带 · 环流圈 在球面上闭合'
        : (w >= 540 ? '假设不自转：赤道受热上升 → 高空流向极地 → 极地冷却下沉 → 近地面流回赤道'
                    : '赤道受热上升 → 极地下沉 → 近地面流回赤道');
      U.text(c, subTxt, 16, 40, {
        size: 9.6, color: 'rgba(150,172,210,.82)'
      });

      if (!rot) {
        const bw = Math.min(300, w - 32);
        c.save();
        U.roundRect(c, 14, h - 76, bw, 60, 10);
        c.fillStyle = 'rgba(6,14,26,.88)';
        c.fill();
        c.strokeStyle = 'rgba(255,159,107,.5)';
        c.lineWidth = 1;
        c.stroke();
        c.restore();
        U.text(c, '单圈环流 · 不自转假设', 28, h - 56, { size: 12, weight: 700, color: '#ff9f6b' });
        U.text(c, '没有地转偏向力，就不存在七个气压带和六个风带', 28, h - 39, { size: 9.2, color: 'rgba(180,200,232,.82)' });
        U.text(c, '打开「地球自转」看真实的三圈环流', 28, h - 24, { size: 8.5, color: 'rgba(140,168,210,.66)' });
      }
      if (cell) {
        const bw = Math.min(236, w - 32);
        c.save();
        U.roundRect(c, 14, h - 76, bw, 60, 10);
        c.fillStyle = 'rgba(6,14,26,.88)';
        c.fill();
        c.strokeStyle = U.rgba(cell.color, 0.52);
        c.lineWidth = 1;
        c.stroke();
        c.restore();
        U.text(c, cell.name + ' · ' + cell.sub, 28, h - 56, {
          size: 12, weight: 700, color: cell.color
        });
        U.text(c, `${Math.abs(cell.lat0)}°–${Math.abs(cell.lat1)}° ${cell.lat0 >= 0 ? 'N' : 'S'} · 上升 ${Math.abs(cell.rise)}° → 下沉 ${Math.abs(cell.sink)}°`, 28, h - 38, {
          size: 9.2, color: 'rgba(180,200,232,.84)', family: 'ui-monospace, monospace'
        });
        U.text(c, '点击球面环流圈或右侧剖面图可切换', 28, h - 23, { size: 8.5, color: 'rgba(140,168,210,.66)' });
      }

      // 视角状态
      {
        const label = autoSpin ? '视角：自动旋转' : '视角：手动（点此恢复）';
        const col = autoSpin ? 'rgba(140,200,240,.78)' : accent;
        const tw = label.length * 11.5;
        c.save();
        tagRect = { x: w - tw - 26, y: 14, w: tw + 16, h: 20 };
        U.roundRect(c, w - tw - 26, 14, tw + 16, 20, 6);
        c.fillStyle = 'rgba(8,16,30,.7)';
        c.fill();
        c.strokeStyle = U.rgba(autoSpin ? '#8fd4ff' : accent, 0.35);
        c.lineWidth = 1;
        c.stroke();
        c.restore();
        U.text(c, label, w - 18, 24, {
          size: 9.2, align: 'right', color: col, weight: 600, family: 'ui-monospace, monospace'
        });
      }

      if (w >= 430) {
        U.text(c, '拖动旋转 · Ctrl+滚轮缩放', w - 16, h - 14, {
          size: 9, align: 'right', color: 'rgba(140,168,210,.58)'
        });
      }
    };

    /* ---- 交互 ---- */
    let dragging = false;
    let moved = 0;
    let sTiltRef = null;
    let sYawRef = null;
    let tagRect = null;
    let inertiaY = 0, inertiaP = 0;
    const stage = U.stage(box, draw, {
      pointer: true,
      onPointer: (type, x, y, e, dx, dy) => {
        if (type === 'down') {
          dragging = true;
          moved = 0;
          inertiaY = 0; inertiaP = 0;
        } else if (type === 'drag' && dragging) {
          moved += Math.abs(dx) + Math.abs(dy);
          const dyaw = -dx * 0.0095;
          const dpit = dy * 0.0065;
          cam.yaw += dyaw;
          cam.pitch = U.clamp(cam.pitch + dpit, -1.25, 1.25);
          inertiaY = U.clamp(inertiaY * 0.65 + dyaw * 0.35, -0.28, 0.28);
          inertiaP = U.clamp(inertiaP * 0.65 + dpit * 0.35, -0.20, 0.20);
          autoSpin = false;
          if (tgSpin && tgSpin.set) tgSpin.set(false);
          // 同步滑块，防止之后拖动滑块把视角「拉回去」
          if (sTiltRef && sTiltRef.set) sTiltRef.set(Math.round(U.deg(cam.pitch)));
          if (sYawRef && sYawRef.set) {
            let yv = U.deg(cam.yaw);
            yv = ((yv + 180) % 360 + 360) % 360 - 180;
            sYawRef.set(Math.round(yv));
          }
        } else if (type === 'up') {
          // 轻点（几乎没移动）才算选择，拖动一律只旋转
          if (moved < 7) {
            // 点在右上角「视角」标签上 → 切换自动旋转
            if (tagRect && x >= tagRect.x && x <= tagRect.x + tagRect.w &&
                y >= tagRect.y && y <= tagRect.y + tagRect.h) {
              autoSpin = !autoSpin;
              if (tgSpin && tgSpin.set) tgSpin.set(autoSpin);
              dragging = false;
              return;
            }
            try {
              const hit = hits.find((q) => Math.hypot(x - q.x, y - q.y) < 30);
              if (hit) {
                selectCellById(hit.id, { toast: true });
              }
            } catch (err) { console.warn(err); }
          }
          dragging = false;
        } else if (type === 'move') {
          const hit = hits.find((q) => Math.hypot(x - q.x, y - q.y) < 30);
          hover = hit ? hit.id : null;
          box.style.cursor = hit ? 'pointer' : 'grab';
        } else if (type === 'leave') {
          hover = null;
        }
      }
    });
    T.wheelZoom(cam, box, 1.9, 7);
    T.bindCameraKeys(cam, box, { defaults: { yaw: 0.9, pitch: 0.26, dist: 2.75 }, min: 1.9, max: 7,
      onReset: () => { autoSpin = true; if (tgSpin && tgSpin.set) tgSpin.set(true); if (sTiltRef && sTiltRef.set) sTiltRef.set(15); } });
    window.__cam3d = cam;   // DEBUG

    /* ---- 控制区 ---- */
    const ctrls = U.el('div', 'controls');
    const tgRot = U.toggle({
      label: '地球自转（地转偏向力）', value: true, accent,
      onChange: (v) => { rot = v; renderDiagram(); }
    });
    const tgSpin = U.toggle({
      label: '视角自动旋转', value: true, accent,
      onChange: (v) => { autoSpin = v; }
    });
    const tgWind = U.toggle({
      label: '显示风带箭头', value: true, accent,
      onChange: (v) => { showWind = v; }
    });
    const tgCloud = U.toggle({
      label: '显示云层', value: true, accent,
      onChange: (v) => { showClouds = v; }
    });
    const tgDiagram = U.toggle({
      label: '显示教材剖面图', value: true, accent,
      onChange: (v) => { showDiagram = v; syncLayout(); }
    });
    cellSeg = U.segmented({
      label: '定位环流圈', accent,
      options: [
        { label: '低纬 N' }, { label: '中纬 N' }, { label: '高纬 N' },
        { label: '低纬 S' }, { label: '中纬 S' }, { label: '高纬 S' }
      ],
      value: 0,
      onChange: (i) => { selected = CELLS[i].id; renderDiagram(); }
    });
    const sTilt = U.slider({
      label: '视角高度', min: -55, max: 65, step: 1, value: 15,
      format: (v) => v + '°', accent,
      onInput: (v) => { cam.pitch = U.rad(v); }
    });
    sTiltRef = sTilt;
    // 转动地球：拖动之外的备用入口（有些设备横向手势会被系统抢走）
    const sYaw = U.slider({
      label: '转动地球', min: -180, max: 180, step: 1, value: 52,
      format: (v) => (v >= 0 ? '东经 ' : '西经 ') + Math.abs(v) + '°', accent,
      onInput: (v) => {
        cam.yaw = U.rad(v);
        autoSpin = false;
        if (tgSpin && tgSpin.set) tgSpin.set(false);
      }
    });
    sYawRef = sYaw;
    const sCloud = U.slider({
      label: '云层移动速度', min: 0, max: 3, step: 0.1, value: 1,
      format: (v) => v.toFixed(1) + ' ×', accent,
      onInput: (v) => { cloudSpeed = v; }
    });
    const resetBtn = U.el('button', 'filter-btn', '↺ 重置视角');
    resetBtn.type = 'button';
    resetBtn.addEventListener('click', () => {
      cam.yaw = 0.9; cam.pitch = 0.26; cam.dist = 2.75;
      autoSpin = true; tgSpin.set(true);
      if (sTiltRef && sTiltRef.set) sTiltRef.set(15);
      sTilt.set(15);
      if (sYawRef && sYawRef.set) sYawRef.set(52);
    });
    const rowReset = U.el('div', 'ctrl');
    rowReset.append(U.el('div', 'ctrl-label', '<span>视角</span>'));
    const rowBtn = U.el('div', 'btn-row');
    rowBtn.append(resetBtn);
    rowReset.append(rowBtn);

    ctrls.append(tgRot.el, tgSpin.el, tgWind.el, tgCloud.el, tgDiagram.el, sCloud.el, cellSeg.el, sYaw.el, sTilt.el, rowReset);
    shell.append(ctrls);

    shell.append(U.legend([
      { label: '低气压带（气流上升）', color: '#ff5f6d' },
      { label: '高气压带（气流下沉）', color: '#4da3ff' },
      { label: '信风', color: WIND_KINDS.trade.color },
      { label: '盛行西风', color: WIND_KINDS.westerly.color },
      { label: '极地东风', color: WIND_KINDS.polar.color },
      { label: '低纬环流', color: '#4cc9f0' },
      { label: '中纬环流', color: '#b388ff' },
      { label: '高纬环流', color: '#9aa8bd' }
    ]));

    shell.append(U.el('div', 'model-note',
      '球面上的粗箭头是风带的真实去向：左侧「教材剖面图」把同一时刻的七带六风展开成 90°N→90°S 的纬度剖面——' +
      '左栏看近地面气压带与六个风带（箭头由风的来向指向去向），右栏看三圈环流的上升、高空回流、下沉与近地面回流。' +
      '点击任一环流圈，对应的风带会一起高亮。关闭「地球自转」可对比没有地转偏向力时的单圈环流。'));

    if (hintEl) hintEl.textContent = '写实 3D · 可旋转';
    renderDiagram();
    syncLayout();
    return {
      destroy() {
        if (layoutRo) layoutRo.disconnect();
        else window.removeEventListener('resize', syncLayout);
        if (styleEl && styleEl.parentNode) styleEl.parentNode.removeChild(styleEl);
        stage.destroy();
      }
    };
  };
})(window.GEO);
