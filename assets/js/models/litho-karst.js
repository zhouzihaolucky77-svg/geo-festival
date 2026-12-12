/* =========================================================
   模型 11 · 喀斯特地貌（3D 剖切）
   地上：峰林 / 峰丛 / 溶蚀洼地 / 天坑 / 溶丘
   地下：溶洞 / 石钟乳 / 石笋 / 石柱 / 地下河 / 地下瀑布
   溶蚀只做减法：岩石只会被溶掉，不会长回来
   ========================================================= */
(function (G) {
  'use strict';
  // 安全的椭圆：半径为负会让 Canvas 抛异常并中断整帧绘制
  const ell = (c, x, y, rx, ry, rot, a0, a1) => {
    if (!(rx > 0.05) || !(ry > 0.05)) return;
    c.ellipse(x, y, rx, ry, rot, a0, a1);
  };
  const U = G.util;

  const STAGES = [
    { t: 0.00, sur: '溶沟 · 石芽', und: '裂隙渗水' },
    { t: 0.22, sur: '溶蚀洼地', und: '落水洞' },
    { t: 0.45, sur: '峰丛', und: '溶洞 · 地下河' },
    { t: 0.72, sur: '峰林', und: '石钟乳 · 石笋' },
    { t: 0.92, sur: '孤峰 · 残丘', und: '石柱 · 天窗' }
  ];
  const stageOf = (p) => {
    let best = STAGES[0];
    for (const s of STAGES) if (p >= s.t - 0.02) best = s;
    return best;
  };
  const hash = (i) => {
    const v = Math.sin(i * 127.1 + 311.7) * 43758.5453;
    return v - Math.floor(v);
  };

  // 地表石峰（固定位置：只随溶蚀变化，不随机跳动）
  const PEAKS = [];
  for (let i = 0; i < 30; i++) {
    const r1 = hash(i * 3 + 1), r2 = hash(i * 7 + 2), r3 = hash(i * 11 + 5);
    PEAKS.push({
      u: 0.05 + r1 * 0.74,
      v: 0.05 + r2 * 0.82,
      h: 0.45 + r3 * 0.75,
      w: 0.030 + r1 * 0.020
    });
  }
  PEAKS.sort((a, b) => a.v - b.v);   // 由远及近画

  G.models_impl = G.models_impl || {};

  G.models_impl['karst'] = function (root, ctxInfo) {
    const accent = ctxInfo.accent;
    const { box, shell } = U.stageShell(root, {
      accent,
      hint: '拖进度条看溶蚀推进 · 点「降雨」开关看水往哪走',
      hintRight: '喀斯特地貌 · 地上 + 地下'
    });

    let prog = 0.20;
    let playing = false;
    let raining = true;
    let showLabels = true;
    let rainDrops = [];

    /* ---------------- 绘制 ---------------- */
    const draw = (c, w, h, t) => {
      c.clearRect(0, 0, w, h);

      // 背景
      const bg = c.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#0b1a2b');
      bg.addColorStop(0.6, '#0a1522');
      bg.addColorStop(1, '#060b13');
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);

      const p = prog;
      const e = U.clamp(p * p * 0.5 + p * 0.5, 0, 1);

      /* ---- 地块几何 ---- */
      const narrow = w < 720;
      const X0 = narrow ? 26 : Math.max(70, w * 0.085);
      const X1 = w - (narrow ? 34 : Math.max(74, w * 0.10)) - (narrow ? 26 : 74);
      const Y0 = Math.max(150, h * 0.38);
      const Y1 = h - (narrow ? 74 : 92);
      const DX = narrow ? 40 : 150;     // 纵深（右上）
      const DY = narrow ? 20 : 86;

      const top = (u, v) => ({
        x: X0 + u * (X1 - X0) + v * DX,
        y: Y0 - v * DY
      });

      /* ---- 右侧面 ---- */
      {
        const gs = c.createLinearGradient(X1, Y0, X1 + DX, Y0 - DY);
        gs.addColorStop(0, '#3b3128');
        gs.addColorStop(1, '#241d17');
        c.beginPath();
        c.moveTo(X1, Y0); c.lineTo(X1 + DX, Y0 - DY);
        c.lineTo(X1 + DX, Y1 - DY); c.lineTo(X1, Y1);
        c.closePath();
        c.fillStyle = gs;
        c.fill();
        // 侧面的层理
        c.save();
        c.beginPath();
        c.moveTo(X1, Y0); c.lineTo(X1 + DX, Y0 - DY);
        c.lineTo(X1 + DX, Y1 - DY); c.lineTo(X1, Y1);
        c.closePath();
        c.clip();
        for (let k = 0; k < 8; k++) {
          const yy = Y0 + (Y1 - Y0) * (k / 8) + 6;
          c.beginPath();
          c.moveTo(X1, yy); c.lineTo(X1 + DX, yy - DY);
          c.strokeStyle = 'rgba(20,14,10,.35)';
          c.lineWidth = 2;
          c.stroke();
        }
        c.restore();
      }

      /* ---- 正面剖面：岩层 ---- */
      const bands = [
        { c1: '#6d5b45', c2: '#5a4a37' },   // 表层土
        { c1: '#96876f', c2: '#7b6c57' },
        { c1: '#a89a80', c2: '#8a7c66' },
        { c1: '#6e6353', c2: '#574d3f' },
        { c1: '#9b8d74', c2: '#7d7159' },
        { c1: '#5f5646', c2: '#4a4234' }
      ];
      const soilH = Math.max(10, (Y1 - Y0) * 0.055);
      c.save();
      c.beginPath();
      c.rect(X0, Y0, X1 - X0, Y1 - Y0);
      c.clip();
      // 土层
      c.fillStyle = '#5d6b43';
      c.fillRect(X0, Y0, X1 - X0, soilH);
      c.fillStyle = '#4b5736';
      c.fillRect(X0, Y0 + soilH * 0.55, X1 - X0, soilH * 0.45);
      // 岩层
      const yTop = Y0 + soilH, yBot = Y1;
      const n = bands.length;
      for (let k = 0; k < n; k++) {
        const ya = yTop + (yBot - yTop) * (k / n);
        const yb = yTop + (yBot - yTop) * ((k + 1) / n);
        const gb = c.createLinearGradient(0, ya, 0, yb);
        const band = bands[k];
        gb.addColorStop(0, band.c1 || '#8d7f6b');
        gb.addColorStop(1, band.c2 || '#736655');
        c.fillStyle = gb;
        c.fillRect(X0, ya, X1 - X0, yb - ya + 0.6);
        // 层理线
        c.beginPath();
        c.moveTo(X0, ya);
        for (let x = 0; x <= 12; x++) {
          const px = X0 + (X1 - X0) * (x / 12);
          c.lineTo(px, ya + Math.sin(x * 1.1 + k) * 1.6);
        }
        c.strokeStyle = 'rgba(40,32,22,.35)';
        c.lineWidth = 1.4;
        c.stroke();
      }
      c.restore();

      /* ---- 溶洞 ---- */
      const caveOpen = U.clamp((p - 0.06) / 0.94, 0, 1);
      const cx0 = X0 + (X1 - X0) * 0.10;
      const cx1 = X0 + (X1 - X0) * 0.94;
      const midX = (cx0 + cx1) / 2;
      const caveW = (cx1 - cx0) * (0.28 + 0.62 * caveOpen);
      const ceilY = Y0 + soilH + (Y1 - Y0) * (0.34 - 0.06 * caveOpen);
      const floorY = Y0 + soilH + (Y1 - Y0) * (0.52 + 0.30 * caveOpen);

      const cavTop = (x) => {
        const u = (x - (midX - caveW / 2)) / caveW;
        const bow = Math.sin(Math.PI * U.clamp(u, 0, 1));
        return ceilY + (1 - bow) * 44 - Math.sin(u * 6.5) * 6;
      };
      const cavBot = (x) => {
        const u = (x - (midX - caveW / 2)) / caveW;
        const bow = Math.sin(Math.PI * U.clamp(u, 0, 1));
        return floorY - (1 - bow) * 48 + Math.sin(u * 4.2) * 5;
      };

      if (caveOpen > 0.02) {
        c.save();
        c.beginPath();
        c.moveTo(midX - caveW / 2, cavTop(midX - caveW / 2));
        for (let k = 1; k <= 44; k++) {
          const x = midX - caveW / 2 + caveW * (k / 44);
          c.lineTo(x, cavTop(x));
        }
        for (let k = 44; k >= 0; k--) {
          const x = midX - caveW / 2 + caveW * (k / 44);
          c.lineTo(x, cavBot(x));
        }
        c.closePath();
        const cg = c.createLinearGradient(0, ceilY - 20, 0, floorY + 40);
        cg.addColorStop(0, 'rgba(28,22,16,.98)');
        cg.addColorStop(0.5, 'rgba(16,12,9,.99)');
        cg.addColorStop(1, 'rgba(10,8,6,1)');
        c.fillStyle = cg;
        c.fill();
        c.strokeStyle = 'rgba(120,96,68,.55)';
        c.lineWidth = 2;
        c.stroke();

        c.clip();

        /* 地下河 */
        const rivY = floorY + 26;
        c.beginPath();
        c.moveTo(midX - caveW / 2, cavBot(midX - caveW / 2));
        for (let k = 1; k <= 30; k++) {
          const x = midX - caveW / 2 + caveW * (k / 30);
          c.lineTo(x, cavBot(x));
        }
        for (let k = 30; k >= 0; k--) {
          const x = midX - caveW / 2 + caveW * (k / 30);
          c.lineTo(x, cavBot(x) - 44 + Math.sin(k * 0.6 + t * 0.8) * 2);
        }
        c.closePath();
        const rg = c.createLinearGradient(0, rivY - 46, 0, rivY + 16);
        rg.addColorStop(0, 'rgba(58,168,186,.35)');
        rg.addColorStop(0.5, 'rgba(86,206,214,.75)');
        rg.addColorStop(1, 'rgba(120,236,232,.95)');
        c.fillStyle = rg;
        c.fill();
        // 水面亮芯
        c.beginPath();
        let rs = false;
        for (let k = 0; k <= 30; k++) {
          const x = midX - caveW / 2 + caveW * (k / 30);
          const y = cavBot(x) - 16 + Math.sin(k * 0.6 + t * 0.8) * 1.5;
          if (!rs) { c.moveTo(x, y); rs = true; } else c.lineTo(x, y);
        }
        c.strokeStyle = 'rgba(200,255,255,.55)';
        c.lineWidth = 2;
        c.stroke();

        /* 石钟乳 / 石笋 / 石柱 */
        const grow = U.clamp((p - 0.22) / 0.78, 0, 1);
        const count = narrow ? 7 : 11;
        for (let k = 0; k < count; k++) {
          const u = 0.07 + k * (0.86 / Math.max(1, count - 1));
          const x = midX - caveW / 2 + caveW * u;
          const topY = cavTop(x), botY = cavBot(x);
          const gap = botY - topY;
          if (gap < 16) continue;
          const r = hash(k * 9 + 4);
          const lenS = gap * 0.55 * grow * (0.55 + 0.75 * r);
          const lenG = gap * 0.45 * grow * (0.5 + 0.8 * hash(k * 5 + 7));
          const wS = Math.max(3.4, (X1 - X0) * 0.006) * (0.8 + 0.5 * r);
          const merged = lenS + lenG >= gap * 0.95;

          // 石钟乳
          c.beginPath();
          c.moveTo(x - wS, topY);
          c.lineTo(x + wS, topY);
          c.quadraticCurveTo(x + wS * 0.45, topY + lenS * 0.65, x, topY + lenS);
          c.quadraticCurveTo(x - wS * 0.45, topY + lenS * 0.65, x - wS, topY);
          c.closePath();
          const gS = c.createLinearGradient(x - wS, topY, x + wS, topY + lenS);
          gS.addColorStop(0, 'rgba(226,222,208,.95)');
          gS.addColorStop(1, 'rgba(176,168,150,.92)');
          c.fillStyle = gS;
          c.fill();

          // 石笋
          c.beginPath();
          c.moveTo(x - wS * 1.05, botY);
          c.lineTo(x + wS * 1.05, botY);
          c.quadraticCurveTo(x + wS * 0.5, botY - lenG * 0.6, x, botY - lenG);
          c.quadraticCurveTo(x - wS * 0.5, botY - lenG * 0.6, x - wS * 1.05, botY);
          c.closePath();
          const gG = c.createLinearGradient(x - wS, botY, x + wS, botY - lenG);
          gG.addColorStop(0, 'rgba(206,200,184,.95)');
          gG.addColorStop(1, 'rgba(162,154,136,.92)');
          c.fillStyle = gG;
          c.fill();

          // 接成石柱
          if (merged) {
            c.beginPath();
            c.moveTo(x - wS * 0.62, topY);
            c.lineTo(x + wS * 0.62, topY);
            c.lineTo(x + wS * 0.86, botY);
            c.lineTo(x - wS * 0.86, botY);
            c.closePath();
            c.fillStyle = 'rgba(214,208,192,.97)';
            c.fill();
          }
        }
        c.restore();
      }

      /* ---- 天坑（顶部塌陷） ---- */
      const sink = top(0.60, 0.52);
      const sinkRX = (X1 - X0) * (narrow ? 0.10 : 0.085);
      const sinkRY = sinkRX * (DY / DX) * 1.05;
      const sinkOpen = U.clamp((p - 0.30) / 0.7, 0, 1);

      /* ---- 顶面（地形） ---- */
      c.save();
      c.beginPath();
      const t0 = top(0, 0), t1 = top(1, 0), t2 = top(1, 1), t3 = top(0, 1);
      c.moveTo(t0.x, t0.y); c.lineTo(t1.x, t1.y);
      c.lineTo(t2.x, t2.y); c.lineTo(t3.x, t3.y);
      c.closePath();
      const gTop = c.createLinearGradient(0, Y0 - DY, 0, Y0 + 10);
      gTop.addColorStop(0, '#6f8f52');
      gTop.addColorStop(1, '#54743f');
      c.fillStyle = gTop;
      c.fill();
      c.clip();

      // 草地纹理
      for (let k = 0; k < 90; k++) {
        const u = hash(k * 13 + 1), v = hash(k * 17 + 3);
        const q = top(u, v);
        c.fillStyle = k % 3 ? 'rgba(110,150,80,.28)' : 'rgba(86,120,62,.30)';
        c.beginPath();
        ell(c, q.x, q.y, DX * 0.10, DY * 0.16, 0, 0, Math.PI * 2);
        c.fill();
      }

      // 洼地里的地表水塘
      const PONDS = narrow ? [[0.30, 0.30, 0.050], [0.47, 0.62, 0.038]] : [[0.30, 0.28, 0.048], [0.46, 0.60, 0.034], [0.74, 0.24, 0.030]];
      for (const [u, v, rw] of PONDS) {
        const q = top(u, v);
        c.fillStyle = 'rgba(70,180,190,.85)';
        c.beginPath();
        ell(c, q.x, q.y, (X1 - X0) * rw, (X1 - X0) * rw * 0.42, 0, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = 'rgba(160,240,240,.5)';
        c.lineWidth = 1;
        c.stroke();
      }

      c.restore();   // 顶面底色 / 水塘已画完，石峰要长到顶面之外

      // 天坑
      if (sinkOpen > 0.02) {
        c.fillStyle = 'rgba(26,20,14,.96)';
        c.beginPath();
        ell(c, sink.x, sink.y, sinkRX * sinkOpen, sinkRY * sinkOpen, 0, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = 'rgba(150,120,86,.75)';
        c.lineWidth = 2;
        c.stroke();
        // 内壁阶梯
        for (let k = 1; k <= 3; k++) {
          const f = 1 - k * 0.22;
          c.beginPath();
          ell(c, sink.x, sink.y + k * 3, sinkRX * sinkOpen * f, sinkRY * sinkOpen * f, 0, 0, Math.PI * 2);
          c.strokeStyle = 'rgba(120,96,68,.45)';
          c.lineWidth = 1.2;
          c.stroke();
        }
      }

      // 石峰（由远及近）：溶蚀只做减法 —— 越往后越矮、越瘦、越破碎
      const peakScale = 1.0 - 0.56 * e;
      for (const pk of PEAKS) {
        // 天坑范围内不长峰
        const du = (pk.u - 0.60) / 0.13, dv = (pk.v - 0.52) / 0.13;
        if (sinkOpen > 0.4 && du * du + dv * dv < 1) continue;
        // 矮峰先被溶平
        if (pk.h < 0.78 && e > 0.52 + pk.u * 0.34) continue;

        const depth = 0.62 + 0.38 * (1 - pk.v);
        const H = (Y1 - Y0) * 0.62 * pk.h * peakScale * depth;
        if (H < 8) continue;
        const bw = (X1 - X0) * pk.w * (0.75 + 0.55 * (1 - pk.v)) * (1 - 0.24 * e);
        const q = top(pk.u, pk.v);
        const bx = q.x, by = q.y;
        const seed = pk.u * 131 + pk.v * 977;

        // 影子（越溶越短）
        c.fillStyle = 'rgba(28,38,24,.26)';
        c.beginPath();
        ell(c, bx + bw * 0.25, by + 2, bw * 1.15 * peakScale, bw * 0.40, 0, 0, Math.PI * 2);
        c.fill();

        // 峰体轮廓：底宽顶尖，侧壁带溶蚀坑洼
        const STEPS = 9;
        const L = [], R = [];
        for (let k = 0; k <= STEPS; k++) {
          const f = k / STEPS;                    // 0 底 → 1 顶
          const taper = Math.max(0.50 - 0.12 * e, Math.pow(1 - f, 0.62));
          const jagL = (hash(seed + k * 7.13) - 0.5) * 0.22 * e;
          const jagR = (hash(seed + k * 11.7 + 40) - 0.5) * 0.22 * e;
          const yy = by - H * f;
          L.push({ x: bx - bw * Math.max(0.04, taper * (1 + jagL)), y: yy });
          R.push({ x: bx + bw * Math.max(0.04, taper * (1 + jagR)) * (1 - 0.06 * e), y: yy });
        }
        const bodyPath = () => {
          c.beginPath();
          c.moveTo(L[0].x, by + 2);
          for (let k = 1; k <= STEPS; k++) c.lineTo(L[k].x, L[k].y);
          c.lineTo(R[STEPS].x, R[STEPS].y);
          for (let k = STEPS; k >= 0; k--) c.lineTo(R[k].x, R[k].y);
          c.closePath();
        };

        // 峰体：左亮右暗
        bodyPath();
        const gp = c.createLinearGradient(bx - bw, by - H, bx + bw, by);
        gp.addColorStop(0, '#e2ddcd');
        gp.addColorStop(0.42, '#c8c2b0');
        gp.addColorStop(0.72, '#a8a291');
        gp.addColorStop(1, '#7d7767');
        c.fillStyle = gp;
        c.fill();

        // 层理 + 溶沟（裁在峰体内）
        c.save();
        bodyPath();
        c.clip();
        // 水平层理
        c.strokeStyle = 'rgba(120,112,96,.28)';
        c.lineWidth = 0.9;
        for (let k = 1; k <= 4; k++) {
          const yy = by - H * (k / 5) + (hash(seed + k * 3.3) - 0.5) * 3;
          c.beginPath();
          c.moveTo(bx - bw * 1.2, yy);
          c.lineTo(bx + bw * 1.2, yy - 1.5);
          c.stroke();
        }
        // 竖向溶沟：越溶越深
        const grooves = 3 + Math.round(3 * e);
        for (let k = 0; k < grooves; k++) {
          const u = (k + 0.5) / grooves - 0.5;
          const x0 = bx + u * bw * 1.7;
          const yTop = by - H * (0.92 - Math.abs(u) * 0.5);
          c.strokeStyle = `rgba(92,86,72,${0.10 + 0.22 * e})`;
          c.lineWidth = 1.1 + 1.2 * e;
          c.beginPath();
          c.moveTo(x0, by - 2);
          c.quadraticCurveTo(x0 + u * 6, (by + yTop) / 2, x0 + u * 10, yTop);
          c.stroke();
        }
        c.restore();

        // 轮廓
        bodyPath();
        c.strokeStyle = 'rgba(70,64,52,.35)';
        c.lineWidth = 0.8;
        c.stroke();

        // 峰顶：越溶越小、越秃
        const capR = 0.34 * (1 - 0.35 * e);
        c.beginPath();
        ell(c, bx - bw * 0.02, by - H * 0.99, bw * capR, bw * capR * 0.52, 0, 0, Math.PI * 2);
        c.fillStyle = `rgba(${96 + Math.round(26 * hash(seed))},${146 + Math.round(26 * hash(seed + 5))},78,${0.92 - 0.35 * e})`;
        c.fill();
        // 山腰灌丛（越溶越少）
        const shrubs = e < 0.7 ? 2 : 1;
        for (let k = 0; k < shrubs; k++) {
          const f = 0.42 + k * 0.26;
          c.beginPath();
          ell(c, bx - bw * (0.26 - k * 0.26), by - H * f, bw * 0.18, bw * 0.10, 0, 0, Math.PI * 2);
          c.fillStyle = `rgba(80,120,60,${0.7 - 0.3 * e})`;
          c.fill();
        }
      }

      /* ---- 天坑瀑布：顺剖面灌进溶洞 ---- */
      if (sinkOpen > 0.25 && caveOpen > 0.2) {
        const wfX = sink.x;
        const wfTop = sink.y + sinkRY * 0.6;
        const wfBot = cavTop(wfX) + 6;
        if (wfBot > wfTop) {
          const gg = c.createLinearGradient(0, wfTop, 0, wfBot);
          gg.addColorStop(0, 'rgba(200,240,255,.85)');
          gg.addColorStop(1, 'rgba(140,210,235,.35)');
          c.strokeStyle = gg;
          c.lineWidth = Math.max(4, (X1 - X0) * 0.010);
          c.lineCap = 'round';
          c.beginPath();
          c.moveTo(wfX, wfTop);
          c.lineTo(wfX - 2, wfBot);
          c.stroke();
          // 水花
          for (let k = 0; k < 5; k++) {
            const ph = ((t * 0.5) + k / 5) % 1;
            c.fillStyle = 'rgba(215,245,255,.55)';
            c.beginPath();
            c.arc(wfX - 2 + Math.sin(ph * 9) * 4, wfTop + (wfBot - wfTop) * ph, 2.2, 0, Math.PI * 2);
            c.fill();
          }
        }
      }

      /* ---- 降雨 ---- */
      if (raining) {
        if (rainDrops.length === 0) {
          for (let k = 0; k < 56; k++) {
            rainDrops.push({ x: Math.random() * w, y: Math.random() * h * 0.65, v: 2.4 + Math.random() * 3, l: 9 + Math.random() * 11 });
          }
        }
        c.save();
        c.strokeStyle = 'rgba(150,205,255,.28)';
        c.lineWidth = 1.1;
        for (const d of rainDrops) {
          d.y += d.v;
          if (d.y > Y0 + 20) { d.y = -24; d.x = Math.random() * w; }
          c.beginPath();
          c.moveTo(d.x, d.y); c.lineTo(d.x - 1.6, d.y + d.l);
          c.stroke();
        }
        c.restore();
      }

      /* ---- 标注 ---- */
      if (showLabels) {
        const pill = (x, y, text, color, size) => {
          const fs = size || 9.5;
          const tw = text.length * fs + 13;
          c.save();
          U.roundRect(c, x - tw / 2, y - 9, tw, 18, 9);
          c.fillStyle = 'rgba(8,14,10,.72)';
          c.fill();
          c.strokeStyle = U.rgba(color, 0.5);
          c.lineWidth = 1;
          c.stroke();
          c.restore();
          U.text(c, text, x, y + 0.5, { size: fs, align: 'center', weight: 600, color: U.rgba(color, 0.96) });
        };
        const st = stageOf(p);

        // 峰林
        const pk1 = top(0.22, 0.70);
        pill(pk1.x, pk1.y - (Y1 - Y0) * 0.40, narrow ? '峰林' : '峰林 · 峰丛', '#e6f0dc');
        // 洼地
        const wd = top(0.30, 0.28);
        pill(wd.x + 30, wd.y - 34, '溶蚀洼地', '#bfe0ff');
        // 天坑
        if (sinkOpen > 0.3) pill(sink.x, sink.y - sinkRY - 16, '天坑', '#ffd9a6');
        // 地下
        if (caveOpen > 0.2) {
          pill(midX - caveW * 0.24, ceilY + 34, '石钟乳', '#eef3f8');
          pill(midX + caveW * 0.22, floorY + 8, '石笋 · 石柱', '#e2e8f0');
          pill(midX + caveW * 0.20, cavBot(midX + caveW * 0.20) - 22, '地下河', '#7ff0f0');
        }
        pill(midX, Y1 - 16, '地下 · ' + st.und, '#7fd0ff', 10);
        pill((X0 + X1) / 2, Y0 - DY - 18, '地上 · ' + st.sur, '#a8e08a', 10);
      }

      /* ---- 溶蚀量标尺 ---- */
      const bx = 18, by = 42, bh = Math.min(180, h * 0.40);
      c.save();
      U.roundRect(c, bx, by, 8, bh, 4);
      c.fillStyle = 'rgba(255,255,255,.08)';
      c.fill();
      U.roundRect(c, bx, by + bh * (1 - e), 8, bh * e, 4);
      c.fillStyle = 'rgba(255,150,90,.85)';
      c.fill();
      c.restore();
      U.text(c, '溶蚀量', bx + 17, by + 8, { size: 9, color: 'rgba(255,180,130,.9)' });
      U.text(c, Math.round(e * 100) + '%', bx + 17, by + 23, { size: 10.5, weight: 700, color: '#ffd9c2' });
      U.text(c, '只增不减', bx + 17, by + bh - 2, { size: 8.2, color: 'rgba(150,172,210,.55)' });
    };

    /* ---------------- 交互 ---------------- */
    const stage = U.stage(box, draw, { pointer: true, onPointer: () => {} });

    /* ---------------- 控制区 ---------------- */
    const ctrls = U.el('div', 'controls');

    const srow = U.el('div', 'ctrl');
    srow.append(U.el('div', 'ctrl-label', '<span>演化进程</span>'));
    const srowInner = U.el('div', 'btn-row');
    const range = U.el('input');
    range.type = 'range';
    range.min = '0'; range.max = '100'; range.value = String(Math.round(prog * 100));
    range.style.flex = '1';
    range.addEventListener('input', () => {
      prog = Number(range.value) / 100;
      playing = false;
      if (playBtn) playBtn.textContent = '▶ 自动演化';
    });
    const pct = U.el('span', 'num', Math.round(prog * 100) + '%');
    const num = U.el('div', 'num-box');
    num.append(pct);
    srowInner.append(range, num);
    srow.append(srowInner);

    const row = U.el('div', 'ctrl');
    row.append(U.el('div', 'ctrl-label', '<span>切换</span>'));
    const brow = U.el('div', 'btn-row');

    const playBtn = U.el('button', 'filter-btn', '▶ 自动演化');
    playBtn.type = 'button';
    playBtn.addEventListener('click', () => {
      playing = !playing;
      if (playing && prog >= 0.995) prog = 0;
      playBtn.textContent = playing ? '⏸ 暂停' : '▶ 自动演化';
    });

    const rainBtn = U.el('button', 'filter-btn', '☔ 降雨中');
    rainBtn.type = 'button';
    rainBtn.addEventListener('click', () => {
      raining = !raining;
      rainBtn.textContent = raining ? '☔ 降雨中' : '☁ 停雨';
      rainDrops = [];
    });

    const labBtn = U.el('button', 'filter-btn', '标注：开');
    labBtn.type = 'button';
    labBtn.addEventListener('click', () => {
      showLabels = !showLabels;
      labBtn.textContent = '标注：' + (showLabels ? '开' : '关');
    });

    brow.append(playBtn, rainBtn, labBtn);
    row.append(brow);

    ctrls.append(srow, row);
    shell.append(ctrls);

    let raf = 0, last = 0;
    const tick = (ts) => {
      if (last) {
        const dt = Math.min(0.05, (ts - last) / 1000);
        if (playing) {
          prog = U.clamp(prog + dt * 0.07, 0, 1);
          range.value = String(Math.round(prog * 100));
          if (prog >= 1) { playing = false; playBtn.textContent = '▶ 自动演化'; }
        }
        pct.textContent = Math.round(prog * 100) + '%';
      }
      last = ts;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    shell.append(U.legend([
      { label: '地上：石芽 → 洼地 → 峰丛 → 峰林 → 孤峰', color: '#a8e08a' },
      { label: '地下：溶洞 → 石钟乳 / 石笋 / 石柱 → 地下河', color: '#7fd0ff' }
    ]));

    shell.append(U.el('div', 'model-note',
      '两个容易搞反的地方。第一，溶蚀只做减法：雨水溶掉的是岩石，岩石不会自己长回来，' +
      '所以左边那条「溶蚀量」只会往上涨。看着石峰"变高"是错觉——石峰本身也在降低，只是周围地面被溶得更快，' +
      '相对就突出成了石芽、石林、峰林；到最后石峰自己也被溶掉，只剩孤峰和残丘。' +
      '第二，地下的石钟乳和石笋反过来，是水里碳酸钙重新沉淀堆上去的，所以它们才是"长"出来的：' +
      '洞顶滴水往下长成石钟乳，水滴到洞底往上长成石笋，两头接上就成石柱。' +
      '天坑是洞顶塌了露出来的，地表水顺着它灌下去，就成了洞里的地下瀑布。'));

    return {
      destroy() {
        cancelAnimationFrame(raf);
        stage.destroy();
      }
    };
  };
})(window.GEO);
