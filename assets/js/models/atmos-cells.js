/* =========================================================
   模型 06 · 三圈环流与气压带风带
   ========================================================= */
(function (G) {
  'use strict';
  const U = G.util;

  // 气压带（纬度带）
  const BELTS = [
    { id: 'polar-h-n', lat0: 60, lat1: 90, name: '极地高气压带', short: '极地高压', type: 'high', color: '#93c5fd', hemi: 'N' },
    { id: 'subpolar-l-n', lat0: 60, lat1: 60, name: '副极地低气压带', short: '副极地低压', type: 'low', color: '#fca5a5', hemi: 'N' },
    { id: 'subtropical-h-n', lat0: 30, lat1: 30, name: '副热带高气压带', short: '副热带高压', type: 'high', color: '#93c5fd', hemi: 'N' },
    { id: 'equatorial-l', lat0: 0, lat1: 0, name: '赤道低气压带', short: '赤道低压', type: 'low', color: '#fca5a5', hemi: 'C' }
  ];

  // 环流圈（纬度区间）
  const CELLS = [
    { id: 'hadley-s', name: '低纬环流（信风带）', lat0: -30, lat1: 0, color: '#38bdf8', dir: 1, desc: '赤道受热上升，高空向副热带流动，在副热带下沉，近地面由副热带流回赤道，形成信风。' },
    { id: 'ferrel-s', name: '中纬环流（西风带）', lat0: -60, lat1: -30, color: '#a78bfa', dir: -1, desc: '副热带高压与副极地低压之间的环流，近地面形成西风带。' },
    { id: 'polar-s', name: '高纬环流（极地东风带）', lat0: -90, lat1: -60, color: '#94a3b8', dir: 1, desc: '极地冷空气下沉，近地面向副极地流动，形成极地东风。' },
    { id: 'hadley-n', name: '低纬环流（信风带）', lat0: 0, lat1: 30, color: '#38bdf8', dir: -1, desc: '赤道受热上升，高空向副热带流动，在副热带下沉，近地面由副热带流回赤道，形成信风。' },
    { id: 'ferrel-n', name: '中纬环流（西风带）', lat0: 30, lat1: 60, color: '#a78bfa', dir: 1, desc: '副热带高压与副极地低压之间的环流，近地面形成西风带。' },
    { id: 'polar-n', name: '高纬环流（极地东风带）', lat0: 60, lat1: 90, color: '#94a3b8', dir: -1, desc: '极地冷空气下沉，近地面向副极地流动，形成极地东风。' }
  ];

  // 风带（近地面风向）
  const WINDS = [
    { lat0: 0, lat1: 30, name: '东北信风带', en: 'NE Trades', dir: 'NE', hemi: 'N' },
    { lat0: -30, lat1: 0, name: '东南信风带', en: 'SE Trades', dir: 'SE', hemi: 'S' },
    { lat0: 30, lat1: 60, name: '盛行西风带', en: 'Westerlies', dir: 'SW', hemi: 'N' },
    { lat0: -60, lat1: -30, name: '盛行西风带', en: 'Westerlies', dir: 'NW', hemi: 'S' },
    { lat0: 60, lat1: 90, name: '极地东风带', en: 'Polar Easterlies', dir: 'NE', hemi: 'N' },
    { lat0: -90, lat1: -60, name: '极地东风带', en: 'Polar Easterlies', dir: 'SE', hemi: 'S' }
  ];

  G.models_impl = G.models_impl || {};

  G.models_impl['three-cell'] = function (root, ctxInfo) {
    const accent = ctxInfo.accent;
    const { box, shell } = U.stageShell(root, {
      accent,
      hint: '点击环流圈查看成因 · 切换「自转」对比风向偏转',
      hintRight: '经向剖面（高度已放大）'
    });

    let rot = true;            // 地球是否自转（决定地转偏向力）
    let selected = 'hadley-n';
    let hover = null;
    let cellHits = [];
    let showWinds = true;
    let particles = [];
    let lastT = 0;

    const latToY = (lat, h) => {
      // 90N 在顶部，90S 在底部
      return h * 0.12 + (1 - (lat + 90) / 180) * h * 0.66;
    };

    /* ---- 环流路径 ---- */
    const cellPath = (cell, geo) => {
      // 在纬度区间内画一个椭圆环流（经向剖面）
      const { latToYf, x0, x1, h } = geo;
      const yA = latToYf(Math.max(cell.lat0, cell.lat1));
      const yB = latToYf(Math.min(cell.lat0, cell.lat1));
      const yMid = (yA + yB) / 2;
      if (yB - yA < 6) return { cx: (x0 + x1) / 2, cy: yMid, rx: (x1 - x0) * 0.3, ry: 2, dir: cell.dir };
      const cx = (x0 + x1) / 2;
      const rx = (x1 - x0) * 0.30;
      const ry = Math.abs(yB - yA) * 0.30;
      return { cx, cy: yMid, rx, ry, dir: cell.dir };
    };

    const draw = (c, w, h, t) => {
      const dt = lastT ? Math.min(0.05, t - lastT) : 0.016;
      lastT = t;

      c.clearRect(0, 0, w, h);
      const bg = c.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#070d1a');
      bg.addColorStop(0.5, '#0a1324');
      bg.addColorStop(1, '#070d1a');
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);

      const padL = w > 720 ? 64 : 46;
      const padR = 18;
      const x0 = padL, x1 = w - padR;
      const geo = { x0, x1, h, latToYf: (lat) => latToY(lat, h) };

      /* ---- 纬度背景带 ---- */
      const bands = [
        { lat0: 60, lat1: 90, color: 'rgba(147,197,253,.05)' },
        { lat0: 30, lat1: 60, color: 'rgba(167,139,250,.05)' },
        { lat0: 0, lat1: 30, color: 'rgba(56,189,248,.06)' },
        { lat0: -30, lat1: 0, color: 'rgba(56,189,248,.04)' },
        { lat0: -60, lat1: -30, color: 'rgba(167,139,250,.05)' },
        { lat0: -90, lat1: -60, color: 'rgba(147,197,253,.05)' }
      ];
      for (const b of bands) {
        const y0 = latToY(b.lat1, h);
        const y1 = latToY(b.lat0, h);
        c.fillStyle = b.color;
        c.fillRect(x0, y0, x1 - x0, y1 - y0);
      }

      /* ---- 地面/高度轴 ---- */
      U.line(c, x0, latToY(90, h), x1, latToY(90, h), 'rgba(140,180,230,.25)', 1);
      U.line(c, x0, latToY(-90, h), x1, latToY(-90, h), 'rgba(140,180,230,.25)', 1);

      // 纬度刻度
      for (let lat = -90; lat <= 90; lat += 15) {
        const y = latToY(lat, h);
        U.line(c, x0 - 4, y, x0, y, 'rgba(140,170,220,.4)', 1);
        U.text(c, `${Math.abs(lat)}°${lat > 0 ? 'N' : lat < 0 ? 'S' : ''}`, x0 - 8, y, {
          size: 9.2, align: 'right', color: 'rgba(150,175,215,.7)'
        });
      }
      U.text(c, '纬度', x0 - 8, latToY(90, h) - 12, { size: 9.2, align: 'right', color: 'rgba(150,175,215,.55)' });

      // 高度标注（左侧）
      const altLabels = [
        { f: 0.98, txt: '高空' },
        { f: 0.5, txt: '中层' },
        { f: 0.06, txt: '近地面' }
      ];

      /* ---- 气压带 ---- */
      const eq = latToY(0, h);
      const tY = latToY(30, h);
      // 赤道低压带
      drawBelt(c, x0, x1, eq - 12, eq + 12, 'low', '赤道低气压带', '赤道低压');
      // 副热带高压带 30N / 30S
      drawBelt(c, x0, x1, tY - 10, tY + 10, 'high', '副热带高气压带', '副热带高压');
      drawBelt(c, x0, x1, latToY(-30, h) - 10, latToY(-30, h) + 10, 'high', '副热带高气压带', '副热带高压');
      // 副极地低压 60
      drawBelt(c, x0, x1, latToY(60, h) - 9, latToY(60, h) + 9, 'low', '副极地低气压带', '副极地低压');
      drawBelt(c, x0, x1, latToY(-60, h) - 9, latToY(-60, h) + 9, 'low', '副极地低气压带', '副极地低压');
      // 极地高压
      drawBelt(c, x0, x1, latToY(90, h) - 4, latToY(90, h) + 8, 'high', '极地高气压带', '极地高压');
      drawBelt(c, x0, x1, latToY(-90, h) - 8, latToY(-90, h) + 4, 'high', '极地高气压带', '极地高压');

      /* ---- 环流圈 ---- */
      cellHits = [];
      for (const cell of CELLS) {
        const p = cellPath(cell, { latToYf: (lat) => latToY(lat, h), x0, x1, h });
        const isSel = selected === cell.id;
        const isHov = hover === cell.id;

        // 椭圆
        c.save();
        c.strokeStyle = isSel ? U.rgba(cell.color, 0.9) : U.rgba(cell.color, isHov ? 0.6 : 0.3);
        c.lineWidth = isSel ? 2.2 : 1.4;
        if (isSel) { c.shadowColor = cell.color; c.shadowBlur = 10; }
        c.beginPath();
        c.ellipse(p.cx, p.cy, Math.max(2, Math.abs(p.rx)), Math.max(4, Math.abs(p.ry)), 0, 0, U.TAU);
        c.stroke();
        c.restore();

        // 粒子
        if (!particles[cell.id]) {
          particles[cell.id] = Array.from({ length: 7 }, (_, i) => ({ s: i / 7 }));
        }
        for (const pt of particles[cell.id]) {
          pt.s = (pt.s + dt * 0.22 * (rot ? 1 : 0.8)) % 1;
          const a = pt.s * U.TAU * p.dir;
          const px = p.cx + Math.cos(a) * p.rx;
          const py = p.cy + Math.sin(a) * Math.max(6, p.ry);
          // 切向
          const tx = -Math.sin(a) * p.rx * p.dir;
          const ty = Math.cos(a) * Math.max(6, p.ry) * p.dir;
          const ang = Math.atan2(ty, tx);
          c.save();
          c.translate(px, py);
          c.rotate(ang);
          c.fillStyle = U.rgba(cell.color, isSel ? 0.95 : 0.55);
          c.beginPath();
          c.moveTo(3.4, 0); c.lineTo(-2.4, 2.1); c.lineTo(-2.4, -2.1);
          c.closePath();
          c.fill();
          c.restore();
        }

        // 名称
        const lx = p.cx, ly = p.cy - Math.max(6, p.ry) - 8;
        U.text(c, cell.name.split('（')[0], lx, ly, {
          size: 9.5, align: 'center', weight: isSel ? 700 : 500,
          color: isSel ? '#fff' : U.rgba(cell.color, 0.8)
        });

        cellHits.push({
          x: p.cx - p.rx, y: p.cy - Math.max(6, p.ry), w: p.rx * 2,
          h: Math.max(12, p.ry * 2), id: cell.id
        });
      }

      /* ---- 风带 ---- */
      if (showWinds) {
        for (const wb of WINDS) {
          const y0 = latToY(wb.lat1, h), y1 = latToY(wb.lat0, h);
          const yMid = (y0 + y1) / 2;
          const n = 4;
          for (let i = 0; i < n; i++) {
            const xx = x0 + ((i + 0.5) / n) * (x1 - x0);
            drawWind(c, xx, yMid, wb, rot, x1 - x0);
          }
          // 风带名（右侧）
          c.save();
          c.textAlign = 'right';
          U.text(c, wb.name, x1 - 6, yMid - 11, {
            size: 9.2, align: 'right', color: 'rgba(180,200,235,.72)', weight: 500
          });
          c.restore();
        }
      }

      /* ---- 标题 ---- */
      U.text(c, rot ? '地球自转 → 三圈环流 + 气压带风带' : '地球不自转 → 单圈环流（理想状态）', 16, 20, {
        size: 11.5, weight: 700, color: rot ? '#dbe9ff' : '#ffd08a'
      });
      U.text(c, rot ? '地转偏向力使气流偏转，环流分裂为三圈' : '没有地转偏向力时，赤道上升、极地下沉，只形成一个大环流',
        16, 37, { size: 9.6, color: 'rgba(150,172,210,.75)' });

      // 不自转时：叠加单圈环流示意
      if (!rot) {
        const yTop = latToY(0, h) - 10;
        const yBot = latToY(-90, h);
        c.save();
        c.strokeStyle = 'rgba(255,208,138,.55)';
        c.lineWidth = 2;
        c.setLineDash([6, 5]);
        c.beginPath();
        c.moveTo(x1 - 12, latToY(-6, h));
        c.bezierCurveTo(x1 - 40, yTop - 30, x0 + 40, yTop - 30, x0 + 12, latToY(-6, h));
        c.stroke();
        c.setLineDash([]);
        c.restore();
        U.text(c, '单圈环流（赤道 → 极地）', (x0 + x1) / 2, yTop - 40, {
          size: 10, align: 'center', color: 'rgba(255,208,138,.9)', weight: 600
        });
      }
    };

    const drawBelt = (c, x0, x1, y0, y1, type, name, short) => {
      const isHigh = type === 'high';
      const color = isHigh ? '#93c5fd' : '#fca5a5';
      const grad = c.createLinearGradient(x0, 0, x1, 0);
      grad.addColorStop(0, U.rgba(color, 0.02));
      grad.addColorStop(0.5, U.rgba(color, 0.14));
      grad.addColorStop(1, U.rgba(color, 0.02));
      c.fillStyle = grad;
      c.fillRect(x0, y0, x1 - x0, y1 - y0);
      U.line(c, x0, y0, x1, y0, U.rgba(color, 0.18), 1, [3, 5]);
      U.line(c, x0, y1, x1, y1, U.rgba(color, 0.18), 1, [3, 5]);
      U.text(c, short, x0 + 6, (y0 + y1) / 2, { size: 8.6, color: U.rgba(color, 0.85), weight: 600 });
    };

    const drawWind = (c, x, y, wb, rotated, spanW) => {
      // ang 表示「风的去向」：东北信风从东北吹向西南，箭头应指向左下
      let ang;
      if (!rotated) {
        // 不自转：风沿经线由极地吹向赤道
        ang = wb.hemi === 'N' ? Math.PI * 0.5 : -Math.PI * 0.5;
      } else {
        const MAP = {
          NE: Math.PI * 0.75,        // 吹向西南 ↙
          SE: -Math.PI * 0.75,       // 吹向西北 ↖
          SW: -Math.PI * 0.25,       // 吹向东北 ↗
          NW: Math.PI * 0.25         // 吹向东南 ↘
        };
        ang = MAP[wb.dir] ?? 0;
      }
      const len = Math.min(36, spanW * 0.075);
      const ex = x + Math.cos(ang) * len, ey = y + Math.sin(ang) * len;
      U.arrow(c, x, y, ex, ey, 'rgba(200,222,255,.55)', 1.4, 5);
    };

    /* ---- 交互 ---- */
    const stage = U.stage(box, draw, {
      pointer: true,
      onPointer: (type, x, y, e) => {
        if (type === 'down' || type === 'move') {
          const hit = cellHits.find((q) => x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h);
          hover = hit ? hit.id : null;
          if (type === 'down' && hit) {
            selected = hit.id;
            cellSeg.select(CELLS.findIndex((q) => q.id === hit.id));
            if (window.GEO.toast) window.GEO.toast(CELLS.find((q) => q.id === hit.id).name);
          }
          box.style.cursor = hit ? 'pointer' : 'grab';
        } else if (type === 'leave') {
          hover = null;
        }
      }
    });

    /* ---- 控制区 ---- */
    const ctrls = U.el('div', 'controls');
    const tgRot = U.toggle({
      label: '地球自转（地转偏向力）', value: true, accent,
      onChange: (v) => { rot = v; }
    });
    const tgWind = U.toggle({
      label: '显示近地面风带', value: true, accent,
      onChange: (v) => { showWinds = v; }
    });
    const cellSeg = U.segmented({
      label: '定位环流圈', accent,
      options: [
        { label: '低纬 N' }, { label: '中纬 N' }, { label: '高纬 N' },
        { label: '低纬 S' }, { label: '中纬 S' }, { label: '高纬 S' }
      ],
      value: 3,
      onChange: (i) => {
        const map = ['hadley-n', 'ferrel-n', 'polar-n', 'hadley-s', 'ferrel-s', 'polar-s'];
        selected = map[i];
      }
    });
    cellSeg.el.querySelectorAll('button').forEach(() => {});
    ctrls.append(tgRot.el, tgWind.el, cellSeg.el);
    shell.append(ctrls);

    const ro = U.readouts([
      { key: 'belt', label: '气压带总数' },
      { key: 'wind', label: '风带总数' },
      { key: 'cell', label: '当前环流圈' },
      { key: 'rot', label: '地转偏向力' }
    ]);
    shell.append(ro.el);

    const descEl = U.el('div', 'model-note');
    const update = () => {
      const cell = CELLS.find((q) => q.id === selected) || CELLS[3];
      ro.set('belt', rot ? '7 个' : '2 个');
      ro.set('wind', rot ? '6 个' : '0 个');
      ro.set('cell', cell.name.split('（')[0]);
      ro.set('rot', rot ? '有（右偏/左偏）' : '无');
      descEl.textContent = rot
        ? cell.desc
        : '地球不自转时没有地转偏向力，赤道受热上升的气流在高空直接流向极地，极地下沉后沿地面流回赤道，只形成一个闭合的单圈环流。';
    };
    update();
    const iv = setInterval(update, 350);

    shell.append(U.legend([
      { label: '低气压带（气流上升）', color: '#fca5a5' },
      { label: '高气压带（气流下沉）', color: '#93c5fd' },
      { label: '低纬环流', color: '#38bdf8' },
      { label: '中纬环流', color: '#a78bfa' },
      { label: '高纬环流', color: '#94a3b8' }
    ]));
    shell.append(descEl);

    return { destroy() { clearInterval(iv); stage.destroy(); } };
  };
})(window.GEO);

