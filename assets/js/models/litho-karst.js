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
    { t: 0.20, sur: '溶蚀洼地', und: '落水洞' },
    { t: 0.40, sur: '峰丛', und: '溶洞 · 地下河 · 洞顶变薄' },
    { t: 0.60, sur: '峰丛 · 天坑', und: '洞顶坍塌 → 天坑 · 石钟乳' },
    { t: 0.78, sur: '峰林', und: '石笋 · 石柱 · 地下瀑布' },
    { t: 0.93, sur: '孤峰 · 残丘', und: '石柱 · 天窗' }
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
  // 分三带铺满整块地：后排峰丛密、中排塔状、前部稀疏散布
  const PEAKS = [];
  const pushPeak = (u, v, hh, ww) => PEAKS.push({ u, v, h: hh, w: ww });
  // 后排（远处）——峰丛，密
  for (let i = 0; i < 11; i++) {
    const u = 0.06 + (i / 10) * 0.86 + (hash(i * 3.1) - 0.5) * 0.05;
    const v = 0.80 + hash(i * 7.3) * 0.16;
    pushPeak(u, v, 0.72 + hash(i * 11.7) * 0.42, 0.026 + hash(i * 5.5) * 0.012);
  }
  // 中排——峰林，塔高
  for (let i = 0; i < 9; i++) {
    const u = 0.08 + (i / 8) * 0.82 + (hash(i * 4.9) - 0.5) * 0.06;
    const v = 0.44 + hash(i * 8.7) * 0.18;
    pushPeak(u, v, 0.80 + hash(i * 12.3) * 0.48, 0.024 + hash(i * 6.1) * 0.010);
  }
  // 前部——零散孤峰
  for (let i = 0; i < 6; i++) {
    const u = 0.10 + (i / 5) * 0.72 + (hash(i * 2.7) - 0.5) * 0.07;
    const v = 0.14 + hash(i * 9.3) * 0.16;
    pushPeak(u, v, 0.55 + hash(i * 13.1) * 0.35, 0.020 + hash(i * 3.9) * 0.008);
  }
  // 天坑附近留空，免得挡住坑口
  const PEAKS_KEEP = PEAKS.filter((q) => !(Math.abs(q.u - 0.62) < 0.14 && Math.abs(q.v - 0.50) < 0.22));
  PEAKS.length = 0;
  PEAKS_KEEP.forEach((q) => PEAKS.push(q));
  PEAKS.sort((a, b) => b.v - a.v);   // 由远及近画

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
    let prevP = 0, collapseAt = -9;   // 天坑由洞顶坍塌形成：跨过阈值时记录时刻做塌陷动画

    /* ---------------- 绘制 ---------------- */
    // 等轴测剖切块：顶面草地 + 前壁岩层 + 洞内空腔
    const draw = (c, w, h, t) => {
      c.clearRect(0, 0, w, h);

      /* ---------- 背景 ---------- */
      const bg = c.createLinearGradient(0, 0, w * 0.4, h);
      bg.addColorStop(0, '#081420');
      bg.addColorStop(0.55, '#0a1826');
      bg.addColorStop(1, '#05090f');
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);
      const glow = c.createRadialGradient(w * 0.46, h * 0.38, 10, w * 0.46, h * 0.38, w * 0.62);
      glow.addColorStop(0, 'rgba(70,120,160,.16)');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = glow;
      c.fillRect(0, 0, w, h);

      const p = prog;
      const e = U.clamp(p * p * 0.5 + p * 0.5, 0, 1);

      /* ---------- 几何：整块 ---------- */
      const narrow = w < 720;
      const W = Math.min(w * (narrow ? 0.76 : 0.585), 700);   // 前壁宽
      const Dx = W * 0.185;                                    // 纵深横向分量
      const Dy = W * 0.150;                                    // 纵深竖向分量
      const Depth = Math.min(h * (narrow ? 0.38 : 0.42), 290);
      const x0 = (w - W - Dx) * 0.5;
      const y0 = h * 0.5 + Depth * 0.10 - Dy * 0.10;
      const x1 = x0 + W;
      const y1 = y0 + Depth;

      // 顶面四角
      const PA = { x: x0 + Dx, y: y0 - Dy };   // 左后
      const PB = { x: x1 + Dx, y: y0 - Dy };   // 右后
      const PC = { x: x1, y: y0 };             // 右前
      const PD = { x: x0, y: y0 };             // 左前

      // 顶面 (u 沿前边, v 沿纵深) → 屏幕
      const topPt = (u, v) => ({
        x: PD.x + W * u + Dx * v,
        y: PD.y - Dy * v
      });

      /* ---------- 右侧壁 ---------- */
      const sideG = c.createLinearGradient(x1, 0, x1 + Dx, 0);
      sideG.addColorStop(0, '#3a2a1c');
      sideG.addColorStop(0.5, '#2c1f14');
      sideG.addColorStop(1, '#1c130c');
      c.beginPath();
      c.moveTo(PC.x, PC.y); c.lineTo(PB.x, PB.y);
      c.lineTo(PB.x, PB.y + Depth); c.lineTo(PC.x, PC.y + Depth);
      c.closePath();
      c.fillStyle = sideG;
      c.fill();
      // 侧壁岩层横纹
      c.save();
      c.beginPath();
      c.moveTo(PC.x, PC.y); c.lineTo(PB.x, PB.y);
      c.lineTo(PB.x, PB.y + Depth); c.lineTo(PC.x, PC.y + Depth);
      c.closePath();
      c.clip();
      for (let i = 1; i < 9; i++) {
        const fy = i / 9;
        c.beginPath();
        c.moveTo(PC.x, PC.y + Depth * fy);
        c.lineTo(PB.x, PB.y + Depth * fy);
        c.strokeStyle = 'rgba(0,0,0,.30)';
        c.lineWidth = 1.1;
        c.stroke();
      }
      c.restore();
      // 侧壁外缘高光
      c.beginPath();
      c.moveTo(PC.x, PC.y); c.lineTo(PB.x, PB.y);
      c.strokeStyle = 'rgba(255,220,170,.20)';
      c.lineWidth = 1.2;
      c.stroke();

      /* ---------- 前壁：岩层 ---------- */
      c.save();
      c.beginPath();
      c.rect(x0, y0, W, Depth);
      c.clip();

      // 底泥
      c.fillStyle = '#4a3423';
      c.fillRect(x0, y0, W, Depth);

      // 石灰岩层：8 层，每层顶边带轻微起伏
      const NLAY = 8;
      const layH = Depth / NLAY;
      const layEdge = (i) => {
        // 第 i 条层界（0 = 顶面，NLAY = 底）
        const ya = y0 + layH * i;
        const arr = [];
        for (let xx = 0; xx <= W; xx += 10) {
          const wob = Math.sin(xx * 0.019 + i * 1.7) * 2.4 + Math.sin(xx * 0.0067 + i * 0.9) * 1.8;
          arr.push(ya + (i === 0 || i === NLAY ? 0 : wob));
        }
        return arr;
      };
      const EDGES = [];
      for (let i = 0; i <= NLAY; i++) EDGES.push(layEdge(i));
      const LAYCOL = [
        ['#5d4128', '#4a3220'],
        ['#7d5a38', '#6a4a2c'],
        ['#96714a', '#83603c'],
        ['#ab8a5f', '#977851'],
        ['#8e6d47', '#7a5c3a'],
        ['#b99a6d', '#a5875e'],
        ['#84643f', '#705235'],
        ['#a1815a', '#8d7050']
      ];
      for (let i = 0; i < NLAY; i++) {
        const top = EDGES[i];
        const bot = EDGES[i + 1];
        const g2 = c.createLinearGradient(x0, y0 + layH * i, x0, y0 + layH * (i + 1));
        g2.addColorStop(0, LAYCOL[i][0]);
        g2.addColorStop(1, LAYCOL[i][1]);
        c.beginPath();
        c.moveTo(x0, top[0]);
        for (let k = 1; k < top.length; k++) c.lineTo(x0 + k * 10, top[k]);
        for (let k = bot.length - 1; k >= 0; k--) c.lineTo(x0 + k * 10, bot[k]);
        c.closePath();
        c.fillStyle = g2;
        c.fill();
        // 层界描线
        c.beginPath();
        c.moveTo(x0, top[0]);
        for (let k = 1; k < top.length; k++) c.lineTo(x0 + k * 10, top[k]);
        c.strokeStyle = 'rgba(28,16,8,.42)';
        c.lineWidth = 1.1;
        c.stroke();
      }

      // 岩层颗粒纹理
      for (let i = 0; i < 320; i++) {
        const rx = x0 + hash(i * 2.3) * W;
        const ry = y0 + hash(i * 5.7 + 1) * Depth;
        const a = 0.05 + hash(i * 9.1) * 0.10;
        c.fillStyle = hash(i * 3.3) > 0.5 ? 'rgba(255,240,210,' + a + ')' : 'rgba(20,12,6,' + a + ')';
        c.fillRect(rx, ry, 1.6, 1.2);
      }

      // 竖直节理（裂隙）
      for (let i = 0; i < 7; i++) {
        const jx = x0 + W * (0.08 + hash(i * 13.7) * 0.84);
        const jt = y0 + Depth * 0.12 + hash(i * 7.1) * Depth * 0.2;
        const jb = y1 - Depth * (0.06 + hash(i * 3.9) * 0.22);
        c.beginPath();
        c.moveTo(jx + hash(i) * 6 - 3, jt);
        c.bezierCurveTo(jx - 4, (jt + jb) * 0.5, jx + 5, (jt + jb) * 0.5, jx + hash(i * 2) * 8 - 4, jb);
        c.strokeStyle = 'rgba(28,16,8,.30)';
        c.lineWidth = 1.5;
        c.stroke();
      }
      c.restore();

      /* ---------- 溶洞：带纵深的空腔 ---------- */
      // 演化阶段：早期只有裂隙渗水，随溶蚀推进才依次出现溶洞、地下河、天坑、钟乳石、石柱
      const stageNow = stageOf(p);
      const hasCave = p > 0.07;
      const hasRiver = p > 0.26;
      const hasSink = p >= 0.60;
      const hasStal = p > 0.38;
      const hasPillar = p > 0.62;
      const caveGrow = p <= 0.07 ? 0.001 : 0.18 + 0.82 * U.clamp((p - 0.07) / 0.55, 0, 1);
      const sinkOpen = U.clamp((p - 0.60) / 0.32, 0, 1);
      // 洞顶坍塌：进度跨过 60% 的瞬间触发塌陷动画，退回则重置
      if (p >= 0.60 && prevP < 0.60) collapseAt = t;
      if (p < 0.60) collapseAt = -9;
      prevP = p;
      const collapseAge = collapseAt >= 0 ? t - collapseAt : -1;
      const roofThin = p > 0.30 && p < 0.60;      // 溶洞扩大、洞顶变薄、地面出现裂缝（坍塌前兆）
      // 洞的尺度随溶蚀扩大
      const caveCX = x0 + W * 0.50;
      const caveCY = y0 + Depth * (0.60 - 0.01 * e);
      const caveRX = W * (0.255 + 0.155 * e) * caveGrow;
      const caveRY = Depth * (0.215 + 0.135 * e) * caveGrow;

      // 洞顶轮廓（不规则）
      const caveTop = [];
      const caveBot = [];
      const NCT = 16;
      for (let i = 0; i <= NCT; i++) {
        const a = Math.PI + (i / NCT) * Math.PI;      // 上半圈
        const rj = 1 + (hash(i * 4.4) - 0.5) * 0.17;
        caveTop.push({
          x: caveCX + Math.cos(a) * caveRX * rj,
          y: caveCY + Math.sin(a) * caveRY * rj
        });
      }
      for (let i = 0; i <= NCT; i++) {
        const a = (i / NCT) * Math.PI;                // 下半圈
        const rj = 1 + (hash(i * 6.1 + 3) - 0.5) * 0.07;
        caveBot.push({
          x: caveCX + Math.cos(a) * caveRX * rj,
          y: caveCY + Math.sin(a) * caveRY * 0.88 * rj
        });
      }

      const cavePath = (dx2, dy2, sc) => {
        c.beginPath();
        const pts = caveTop.concat(caveBot.slice(1, -1));
        pts.forEach((q, i) => {
          const qx = caveCX + (q.x - caveCX) * sc + dx2;
          const qy = caveCY + (q.y - caveCY) * sc + dy2;
          if (i === 0) c.moveTo(qx, qy); else c.lineTo(qx, qy);
        });
        c.closePath();
      };

      // 洞内后壁（缩进 + 上移，做出进深）
      const inDx = -Dx * 0.20;
      const inDy = -Dy * 0.20;
      cavePath(inDx, inDy, 0.90);
      const innerG = c.createLinearGradient(caveCX, caveCY - caveRY, caveCX, caveCY + caveRY);
      innerG.addColorStop(0, '#120d08');
      innerG.addColorStop(0.55, '#221a11');
      innerG.addColorStop(1, '#0d0906');
      c.fillStyle = innerG;
      c.fill();

      // 洞壁：把前后轮廓之间填成侧壁（上明下暗）
      c.save();
      c.beginPath();
      const outer = caveTop.concat(caveBot.slice(1, -1));
      outer.forEach((q, i) => { if (i === 0) c.moveTo(q.x, q.y); else c.lineTo(q.x, q.y); });
      c.closePath();
      c.clip();
      // 洞顶内壁（受光）
      c.beginPath();
      caveTop.forEach((q, i) => { if (i === 0) c.moveTo(q.x, q.y); else c.lineTo(q.x, q.y); });
      c.lineTo(caveCX + Dx * 0.2, caveCY - Dy * 0.3);
      c.closePath();
      const topWall = c.createLinearGradient(0, caveCY - caveRY, 0, caveCY);
      topWall.addColorStop(0, 'rgba(120,95,64,.62)');
      topWall.addColorStop(1, 'rgba(60,44,28,.10)');
      c.fillStyle = topWall;
      c.fill();
      // 洞底内壁（背光）
      c.beginPath();
      caveBot.forEach((q, i) => { if (i === 0) c.moveTo(q.x, q.y); else c.lineTo(q.x, q.y); });
      c.lineTo(caveCX, caveCY + Dy * 0.2);
      c.closePath();
      const botWall = c.createLinearGradient(0, caveCY, 0, caveCY + caveRY);
      botWall.addColorStop(0, 'rgba(40,30,20,.10)');
      botWall.addColorStop(1, 'rgba(8,5,3,.55)');
      c.fillStyle = botWall;
      c.fill();
      c.restore();

      // 洞内暖光（像有光从洞厅深处漫出来）
      c.save();
      cavePath(0, 0, 1);
      c.clip();
      const glowIn = c.createRadialGradient(caveCX - caveRX * 0.15, caveCY - caveRY * 0.05, 2, caveCX, caveCY, caveRX * 1.08);
      glowIn.addColorStop(0, 'rgba(255,190,120,.17)');
      glowIn.addColorStop(0.5, 'rgba(255,150,90,.06)');
      glowIn.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = glowIn;
      c.fillRect(caveCX - caveRX * 1.3, caveCY - caveRY * 1.5, caveRX * 2.6, caveRY * 3.0);
      c.restore();

      // 洞穴整体轮廓光（岩—洞交界的高光）
      cavePath(0, 0, 1);
      c.strokeStyle = 'rgba(206,182,142,.42)';
      c.lineWidth = 1.6;
      c.stroke();

      /* ---------- 洞内：地下河 ---------- */
      const riverY = caveCY + caveRY * 0.42;
      const riverH = caveRY * (0.30 + 0.10 * e);
      c.save();
      if (hasRiver) {
      cavePath(0, 0, 1);
      c.clip();
      // 河床
      const rvG = c.createLinearGradient(0, riverY, 0, riverY + riverH);
      rvG.addColorStop(0, '#1a6b78');
      rvG.addColorStop(0.4, '#2a8b96');
      rvG.addColorStop(1, '#0f3f4a');
      c.fillStyle = rvG;
      c.beginPath();
      c.moveTo(caveCX - caveRX * 1.1, riverY);
      c.lineTo(caveCX + caveRX * 1.1, riverY);
      c.lineTo(caveCX + caveRX * 1.1, riverY + riverH);
      c.lineTo(caveCX - caveRX * 1.1, riverY + riverH);
      c.closePath();
      c.fill();
      // 水面高光条纹（缓慢流动）
      for (let i = 0; i < 5; i++) {
        const ph = (t * 0.22 + i * 0.27) % 1;
        const lx = caveCX - caveRX + caveRX * 2 * ph;
        c.beginPath();
        c.ellipse(lx, riverY + riverH * (0.25 + hash(i * 3) * 0.5),
          10 + hash(i * 5) * 16, 1.6, 0, 0, U.TAU);
        c.fillStyle = 'rgba(150,236,240,' + (0.20 + hash(i * 7) * 0.22) + ')';
        c.fill();
      }
      }
      c.restore();

      /* ---------- 洞内：石钟乳 / 石笋 / 石柱 ---------- */
      c.save();
      if (hasStal) {
      cavePath(0, 0, 1);
      c.clip();
      const stalN = narrow ? 8 : 12;
      for (let i = 0; i < stalN; i++) {
        const u = (i + 0.5) / stalN;
        const jitter = (hash(i * 9.7) - 0.5) * 0.055;
        const bx = caveCX - caveRX * 0.84 + caveRX * 1.68 * (u + jitter);
        // 洞顶对应 y（近似取上半轮廓）
        const topY = caveCY - caveRY * Math.sqrt(Math.max(0.04, 1 - Math.pow((bx - caveCX) / caveRX, 2))) * 0.96;
        const len = caveRY * (0.26 + hash(i * 3.7) * 0.62) * (0.50 + e * 0.62);
        const wid = 1.15 + hash(i * 5.1) * 1.25;
        // 石钟乳（从上往下）
        c.beginPath();
        c.moveTo(bx - wid, topY);
        c.quadraticCurveTo(bx - wid * 0.5, topY + len * 0.65, bx, topY + len);
        c.quadraticCurveTo(bx + wid * 0.5, topY + len * 0.65, bx + wid, topY);
        c.closePath();
        const stG = c.createLinearGradient(bx - wid, 0, bx + wid, 0);
        stG.addColorStop(0, 'rgba(232,220,198,.92)');
        stG.addColorStop(0.45, 'rgba(198,184,158,.88)');
        stG.addColorStop(1, 'rgba(120,108,88,.85)');
        c.fillStyle = stG;
        c.fill();

        // 石笋（从下往上），和石钟乳错开
        if (i % 2 === 0) {
          const gx = bx + caveRX * 0.11;
          const botY = riverY + riverH * 0.15;
          const gLen = caveRY * (0.22 + hash(i * 8.3) * 0.40) * (0.6 + e * 0.5);
          const gw = wid * 1.25;
          c.beginPath();
          c.moveTo(gx - gw, botY);
          c.quadraticCurveTo(gx - gw * 0.35, botY - gLen * 0.7, gx, botY - gLen);
          c.quadraticCurveTo(gx + gw * 0.35, botY - gLen * 0.7, gx + gw, botY);
          c.closePath();
          const sg = c.createLinearGradient(gx - gw, 0, gx + gw, 0);
          sg.addColorStop(0, 'rgba(214,202,180,.90)');
          sg.addColorStop(0.5, 'rgba(175,162,138,.86)');
          sg.addColorStop(1, 'rgba(104,92,74,.82)');
          c.fillStyle = sg;
          c.fill();

          // 足够熟的时候，两边接上成石柱
          if (e > 0.55 && topY + len > botY - gLen - 4) {
            c.beginPath();
            c.moveTo(gx - 2.2, botY - gLen);
            c.lineTo(gx + 2.2, botY - gLen);
            c.lineTo(bx + wid * 0.6, topY + len);
            c.lineTo(bx - wid * 0.6, topY + len);
            c.closePath();
            c.fillStyle = 'rgba(190,178,152,.85)';
            c.fill();
          }
        }
      }

      }
      c.restore();

      /* ---------- 洞内：石柱（钟乳石与石笋接上以后成的） ---------- */
      if (hasPillar && hasStal) {
        const colN = 3;
        for (let i = 0; i < colN; i++) {
          const cu = 0.22 + i * 0.30 + hash(i * 7.7) * 0.06;
          const px2 = caveCX - caveRX * 0.80 + caveRX * 1.60 * cu;
          const topY2 = caveCY - caveRY * Math.sqrt(Math.max(0.05, 1 - Math.pow((px2 - caveCX) / caveRX, 2))) * 0.92;
          const botY2 = riverY + riverH * 0.10;
          const cwid = 3.4 + hash(i * 4.3) * 2.6;
          const alpha = U.clamp((p - 0.62) * 4.5, 0, 1);
          c.save();
          c.globalAlpha = alpha;
          // 柱身
          const cg = c.createLinearGradient(px2 - cwid, 0, px2 + cwid, 0);
          cg.addColorStop(0, 'rgba(226,214,190,.94)');
          cg.addColorStop(0.38, 'rgba(196,182,156,.92)');
          cg.addColorStop(1, 'rgba(112,100,80,.88)');
          c.beginPath();
          c.moveTo(px2 - cwid * 1.5, botY2);
          c.quadraticCurveTo(px2 - cwid, (topY2 + botY2) * 0.5, px2 - cwid * 0.6, topY2);
          c.lineTo(px2 + cwid * 0.6, topY2);
          c.quadraticCurveTo(px2 + cwid, (topY2 + botY2) * 0.5, px2 + cwid * 1.5, botY2);
          c.closePath();
          c.fillStyle = cg;
          c.fill();
          // 柱上的横向环纹
          for (let k = 1; k < 5; k++) {
            const fy = topY2 + (botY2 - topY2) * (k / 5);
            c.beginPath();
            c.moveTo(px2 - cwid * 0.95, fy);
            c.lineTo(px2 + cwid * 0.95, fy);
            c.strokeStyle = 'rgba(90,78,60,.22)';
            c.lineWidth = 0.9;
            c.stroke();
          }
          c.restore();
        }
      }

      /* ---------- 顶面草地 ---------- */
      c.save();
      c.beginPath();
      c.moveTo(PA.x, PA.y); c.lineTo(PB.x, PB.y);
      c.lineTo(PC.x, PC.y); c.lineTo(PD.x, PD.y);
      c.closePath();
      const grG = c.createLinearGradient(PD.x, PD.y - Dy, PC.x, PD.y);
      grG.addColorStop(0, '#4a7439');
      grG.addColorStop(0.45, '#5d8c46');
      grG.addColorStop(1, '#3d6329');
      c.fillStyle = grG;
      c.fill();
      c.clip();
      // 草纹颗粒
      for (let i = 0; i < 300; i++) {
        const gu = hash(i * 2.1), gv = hash(i * 5.3);
        const gp = topPt(gu, gv);
        const ga = 0.05 + hash(i * 7.7) * 0.13;
        c.fillStyle = hash(i * 3.7) > 0.5
          ? 'rgba(160,210,120,' + ga + ')'
          : 'rgba(26,54,20,' + ga + ')';
        c.fillRect(gp.x, gp.y, 2.6, 1.7);
      }
      // 低洼处的深色斑
      for (let i = 0; i < 7; i++) {
        const lp = topPt(0.12 + hash(i * 4.4) * 0.72, 0.15 + hash(i * 8.1) * 0.66);
        c.beginPath();
        c.ellipse(lp.x, lp.y, W * (0.02 + hash(i * 2.9) * 0.03), W * (0.008 + hash(i * 6.6) * 0.012), 0, 0, U.TAU);
        c.fillStyle = 'rgba(24,48,20,.20)';
        c.fill();
      }
      // 草丛：贴近峰脚的几笔短线，让草地不只是一块平涂
      for (let i = 0; i < 90; i++) {
        const gp = topPt(hash(i * 3.7 + 2), hash(i * 6.1 + 5));
        const gh = 3 + hash(i * 2.3) * 4;
        c.beginPath();
        c.moveTo(gp.x, gp.y);
        c.lineTo(gp.x - 1.5, gp.y - gh);
        c.moveTo(gp.x, gp.y);
        c.lineTo(gp.x + 0.4, gp.y - gh * 1.15);
        c.moveTo(gp.x, gp.y);
        c.lineTo(gp.x + 2.0, gp.y - gh * 0.85);
        c.strokeStyle = hash(i * 9.7) > 0.5 ? 'rgba(126,178,96,.42)' : 'rgba(40,78,38,.42)';
        c.lineWidth = 0.9;
        c.stroke();
      }
      c.restore();
      // 顶面外缘
      c.beginPath();
      c.moveTo(PA.x, PA.y); c.lineTo(PB.x, PB.y);
      c.lineTo(PC.x, PC.y);
      c.strokeStyle = 'rgba(196,232,168,.38)';
      c.lineWidth = 1.3;
      c.stroke();
      // 顶面与切面交界的土线
      c.beginPath();
      c.moveTo(PD.x, PD.y); c.lineTo(PC.x, PC.y);
      c.strokeStyle = 'rgba(60,40,22,.55)';
      c.lineWidth = 1.6;
      c.stroke();

      /* ---------- 天坑 + 地下瀑布 ---------- */
      const sinkU = 0.62, sinkV = 0.50;
      const sinkP = topPt(sinkU, sinkV);
      const sinkRX = W * (0.090 + 0.060 * e) * (0.30 + 0.70 * sinkOpen);
      const sinkRY = sinkRX * 0.56;

      if (hasSink) {
      // 坑口外缘（翻起的土）
      c.beginPath();
      c.ellipse(sinkP.x, sinkP.y, sinkRX * 1.14, sinkRY * 1.14, 0, 0, U.TAU);
      c.fillStyle = 'rgba(70,52,30,.55)';
      c.fill();
      // 漏斗：四层逐级缩小下移的椭圆，形成内壁台阶
      const SINKLV = 5;
      for (let i = 0; i < SINKLV; i++) {
        const f = i / SINKLV;
        const nx = sinkP.x + sinkRX * f * 0.10;
        const ny = sinkP.y + sinkRY * f * 0.62;
        const rr = 1 - f * 0.70;
        const g3 = c.createLinearGradient(nx - sinkRX * rr, 0, nx + sinkRX * rr, 0);
        // 左壁受光、右壁背光
        const lv = 1 - f * 0.55;
        g3.addColorStop(0, 'rgb(' + Math.round(150 * lv) + ',' + Math.round(122 * lv) + ',' + Math.round(84 * lv) + ')');
        g3.addColorStop(0.45, 'rgb(' + Math.round(96 * lv) + ',' + Math.round(72 * lv) + ',' + Math.round(46 * lv) + ')');
        g3.addColorStop(1, 'rgb(' + Math.round(44 * lv) + ',' + Math.round(32 * lv) + ',' + Math.round(20 * lv) + ')');
        c.beginPath();
        c.ellipse(nx, ny, sinkRX * rr, sinkRY * rr, 0, 0, U.TAU);
        c.fillStyle = g3;
        c.fill();
      }
      // 坍塌堆积物：坑底堆着的石灰岩碎块（棱角分明）
      const rubble = 9;
      for (let i = 0; i < rubble; i++) {
        const ra = hash(i * 3.9 + 1) * Math.PI * 2;
        const rdist = hash(i * 7.3 + 2) * sinkRX * 0.48;
        const rx3 = sinkP.x + sinkRX * 0.06 + Math.cos(ra) * rdist;
        const ry3 = sinkP.y + sinkRY * 0.52 + Math.sin(ra) * rdist * 0.42;
        const rw = sinkRX * (0.07 + hash(i * 2.1) * 0.08);
        c.beginPath();
        c.moveTo(rx3 - rw, ry3 + rw * 0.3);
        c.lineTo(rx3 - rw * 0.3, ry3 - rw * 0.7);
        c.lineTo(rx3 + rw * 0.6, ry3 - rw * 0.45);
        c.lineTo(rx3 + rw, ry3 + rw * 0.35);
        c.closePath();
        c.fillStyle = i % 3 === 0 ? '#b9ad94' : i % 3 === 1 ? '#8e8570' : '#6f6757';
        c.fill();
      }
      // 坑底洞口（通到底下的溶洞）
      c.beginPath();
      c.ellipse(sinkP.x + sinkRX * 0.05, sinkP.y + sinkRY * 0.72, sinkRX * 0.24, sinkRY * 0.20, 0, 0, U.TAU);
      c.fillStyle = '#080503';
      c.fill();
      // 坑口高光边
      c.beginPath();
      c.ellipse(sinkP.x, sinkP.y, sinkRX * 1.14, sinkRY * 1.14, 0, Math.PI * 1.02, Math.PI * 1.92);
      c.strokeStyle = 'rgba(214,232,180,.50)';
      c.lineWidth = 1.5;
      c.stroke();
      }

      // 洞内天窗（瀑布从那下来）
      const fallX = caveCX - caveRX * 0.42;
      const fallTop = caveCY - caveRY * 0.92;
      c.save();
      cavePath(0, 0, 1);
      c.clip();
      if (raining && hasRiver) {
        const fg = c.createLinearGradient(0, fallTop, 0, riverY);
        fg.addColorStop(0, 'rgba(210,245,255,.30)');
        fg.addColorStop(0.5, 'rgba(180,232,248,.55)');
        fg.addColorStop(1, 'rgba(150,222,240,.70)');
        c.beginPath();
        c.moveTo(fallX - 3.5, fallTop);
        c.lineTo(fallX + 3.5, fallTop);
        c.lineTo(fallX + 7, riverY);
        c.lineTo(fallX - 7, riverY);
        c.closePath();
        c.fillStyle = fg;
        c.fill();
        // 水花
        for (let i = 0; i < 9; i++) {
          const ph = (t * 1.4 + i * 0.37) % 1;
          c.beginPath();
          c.arc(fallX + (hash(i * 3.1) - 0.5) * 20, riverY - ph * 12,
            1.2 + hash(i * 7) * 1.4, 0, U.TAU);
          c.fillStyle = 'rgba(200,244,255,' + (0.5 * (1 - ph)) + ')';
          c.fill();
        }
      }
      c.restore();

      /* ---------- 峰林 / 峰丛：桂林式的连片石山 ---------- */
      // 远山先画（雾里淡青），近山后画（颜色厚实），形成纵深
      const order = PEAKS.filter((_, qi) => qi % 3 === 0).sort((a, b) => b.v - a.v);
      for (const pk of order) {
        const shrink = 1.0 - 0.50 * e;
        if (pk.h < 0.80 && e > 0.55 + pk.u * 0.30) continue;
        const base = topPt(U.clamp(pk.u, 0.06, 0.92), U.clamp(pk.v, 0.05, 0.93));
        const room = base.y - (y0 - Dy) - 6;
        const ph = Math.max(34, Math.min((Depth * 0.86) * pk.h * shrink, room));
        const pw = W * pk.w * 2.85 * (1 - 0.10 * e);
        const seed = pk.u * 91.7 + pk.v * 37.3;
        const far = 1 - pk.v;
        const haze = 0.10 + 0.46 * far;

        // 山脚柔影
        const shg = c.createRadialGradient(base.x + pw * 0.25, base.y + 2, 2, base.x + pw * 0.25, base.y + 2, pw * 1.05);
        shg.addColorStop(0, 'rgba(8,22,14,.40)');
        shg.addColorStop(1, 'rgba(8,22,14,0)');
        c.fillStyle = shg;
        c.beginPath();
        c.ellipse(base.x + pw * 0.25, base.y + 2, pw * 1.05, pw * 0.20, 0, 0, U.TAU);
        c.fill();

        // 轮廓：一个山体上长着 3–4 个尖峰（峰丛/峰林），高低错落，山谷处凹下
        const kPeaks = 3 + (Math.floor(hash(seed * 3.3) * 2) > 0 ? 1 : 0);
        const phase = hash(seed * 1.7) * Math.PI;
        const ridge = (f) => {
          const env = Math.pow(Math.max(0, Math.sin(f * Math.PI)), 0.52);
          const peaks = Math.pow(Math.abs(Math.sin(f * Math.PI * kPeaks + phase)), 0.78);
          return env * (0.52 + 0.48 * peaks);
        };
        const NPR = 72;
        const sil = [];
        for (let i = 0; i <= NPR; i++) {
          const f = i / NPR;
          const x = base.x - pw + 2 * pw * f;
          const jag = (hash(i * 2.7 + seed) - 0.5) * ph * 0.028;
          sil.push({ x, y: base.y - ph * ridge(f) + jag });
        }
        const traceSil = () => {
          c.beginPath();
          c.moveTo(sil[0].x, base.y);
          for (let i = 0; i <= NPR; i++) c.lineTo(sil[i].x, sil[i].y);
          c.lineTo(sil[NPR].x, base.y);
          c.closePath();
        };

        // 岩体底色：顶部暖灰白，往下过渡成青灰
        traceSil();
        const pg = c.createLinearGradient(0, base.y - ph, 0, base.y);
        pg.addColorStop(0, '#f1ece0');
        pg.addColorStop(0.30, '#d9d4c2');
        pg.addColorStop(0.62, '#b3b4a2');
        pg.addColorStop(0.86, '#8b958b');
        pg.addColorStop(1, '#66746a');
        c.fillStyle = pg;
        c.fill();

        c.save();
        traceSil();
        c.clip();

        // 右侧背光面
        const sg = c.createLinearGradient(base.x - pw * 0.3, 0, base.x + pw, 0);
        sg.addColorStop(0, 'rgba(24,36,34,0)');
        sg.addColorStop(0.55, 'rgba(24,36,34,.10)');
        sg.addColorStop(1, 'rgba(12,24,26,.52)');
        c.fillStyle = sg;
        c.fillRect(base.x - pw, base.y - ph * 1.2, pw * 2, ph * 1.3);

        // 左侧受光面
        const hg = c.createLinearGradient(base.x - pw, 0, base.x - pw * 0.1, 0);
        hg.addColorStop(0, 'rgba(255,250,232,.40)');
        hg.addColorStop(1, 'rgba(255,250,232,0)');
        c.fillStyle = hg;
        c.fillRect(base.x - pw, base.y - ph * 1.2, pw * 1.05, ph * 1.3);

        // 每座尖峰：右侧一条背光面（折面感）
        for (let iPeak = 0; iPeak < kPeaks; iPeak++) {
          // 找峰顶位置：在 f 区间里取 ridge 最大
          let bestF = 0.5, bestV = -1;
          for (let q = 4; q < NPR - 3; q++) {
            const f = q / NPR;
            const v = Math.sin(f * Math.PI * kPeaks + phase);
            if (v > bestV) { bestV = v; bestF = f; }
          }
          const fx = base.x - pw + 2 * pw * bestF;
          const fy = base.y - ph * ridge(bestF);
          // 由峰顶向下的背光三角面
          const bw = pw * 0.16;
          c.beginPath();
          c.moveTo(fx, fy);
          c.lineTo(fx + bw, base.y);
          c.lineTo(fx - bw * 0.15, base.y);
          c.closePath();
          const fg = c.createLinearGradient(fx, fy, fx + bw, base.y);
          fg.addColorStop(0, 'rgba(40,52,48,.30)');
          fg.addColorStop(1, 'rgba(20,32,32,.02)');
          c.fillStyle = fg;
          c.fill();
          // 峰顶受光的小三角
          c.beginPath();
          c.moveTo(fx, fy);
          c.lineTo(fx - bw * 0.95, base.y);
          c.lineTo(fx - bw * 0.05, base.y);
          c.closePath();
          const lg = c.createLinearGradient(fx, fy, fx - bw, base.y);
          lg.addColorStop(0, 'rgba(255,250,236,.28)');
          lg.addColorStop(1, 'rgba(255,250,236,0)');
          c.fillStyle = lg;
          c.fill();
        }

        // 竖向溶沟与裂隙
        for (let i = 0; i < 14; i++) {
          const fx = base.x + (hash(i * 5.3 + seed) - 0.5) * pw * 1.9;
          const f = (fx - (base.x - pw)) / (2 * pw);
          const yTop = base.y - ph * ridge(U.clamp(f, 0, 1)) * (0.55 + hash(i * 2.9 + seed) * 0.30);
          c.beginPath();
          c.moveTo(fx, yTop);
          c.quadraticCurveTo(fx + (hash(i + seed) - 0.5) * pw * 0.05, (yTop + base.y) / 2,
            fx + (hash(i * 7 + seed) - 0.5) * pw * 0.08, base.y);
          c.strokeStyle = 'rgba(48,58,54,' + (0.10 + hash(i * 3 + seed) * 0.16) + ')';
          c.lineWidth = 0.9 + hash(i * 4 + seed) * 1.1;
          c.stroke();
        }

        // 山顶与坡面的绿被：一条条依山势的柔绿带
        for (let i = 0; i < 22; i++) {
          const f = 0.08 + hash(i * 3.13 + seed) * 0.84;
          const lx = base.x - pw + 2 * pw * f;
          const topY = base.y - ph * ridge(f);
          const drop = hash(i * 5.71 + seed) * ph * 0.17;
          const rr = pw * (0.05 + hash(i * 7.37 + seed) * 0.07);
          const gv = c.createRadialGradient(lx, topY + drop, 1, lx, topY + drop, rr * 1.7);
          gv.addColorStop(0, 'rgba(128,176,92,.88)');
          gv.addColorStop(0.55, 'rgba(76,128,62,.74)');
          gv.addColorStop(1, 'rgba(40,78,40,0)');
          c.beginPath();
          c.ellipse(lx, topY + drop, rr * 1.5, rr * (0.9 + hash(i * 4.4 + seed) * 0.8), 0, 0, U.TAU);
          c.fillStyle = gv;
          c.fill();
        }
        // 山脚苔绿
        const mg = c.createLinearGradient(0, base.y - ph * 0.14, 0, base.y);
        mg.addColorStop(0, 'rgba(60,104,58,0)');
        mg.addColorStop(1, 'rgba(48,92,56,.42)');
        c.fillStyle = mg;
        c.fillRect(base.x - pw, base.y - ph * 0.14, pw * 2, ph * 0.14);

        c.restore();

        // 外轮廓
        traceSil();
        c.strokeStyle = 'rgba(34,48,44,.42)';
        c.lineWidth = 1;
        c.stroke();
        if (haze > 0.2) {
          traceSil();
          c.fillStyle = 'rgba(150,180,190,' + (haze * 0.30).toFixed(3) + ')';
          c.fill();
        }
      }

      /* ---------- 地表细节：小路 / 水塘 ---------- */
      // 水塘
      const pondP = topPt(0.30, 0.22);
      c.beginPath();
      c.ellipse(pondP.x, pondP.y, W * 0.055, W * 0.026, 0, 0, U.TAU);
      c.fillStyle = '#2f7f8c';
      c.fill();
      c.beginPath();
      c.ellipse(pondP.x - W * 0.008, pondP.y - W * 0.004, W * 0.028, W * 0.012, 0, 0, U.TAU);
      c.fillStyle = 'rgba(140,226,232,.40)';
      c.fill();

      /* ---------- 标签 ---------- */
      /* ---- 暗角：把视线收回地块 ---- */
      {
        const vg = c.createRadialGradient(w * 0.5, h * 0.46, Math.min(w, h) * 0.34, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
        vg.addColorStop(0, 'rgba(0,0,0,0)');
        vg.addColorStop(1, 'rgba(0,0,0,.36)');
        c.fillStyle = vg;
        c.fillRect(0, 0, w, h);
      }

      /* ---- 雨滴：降雨时画在画面上方 ---- */
      if (raining) {
        c.save();
        for (let i = 0; i < 70; i++) {
          const rx2 = (hash(i * 2.7) * w + t * 26) % w;
          const ry2 = ((hash(i * 5.1) * h) + (t * 240 + i * 37)) % (h * 0.72);
          const len = 5 + hash(i * 3.3) * 7;
          c.beginPath();
          c.moveTo(rx2, ry2);
          c.lineTo(rx2 - len * 0.28, ry2 + len);
          c.strokeStyle = 'rgba(170,215,255,' + (0.10 + hash(i * 9.1) * 0.20) + ')';
          c.lineWidth = 1;
          c.stroke();
        }
        c.restore();
      }

      /* ---- 洞顶变薄：地表下陷、拉张裂缝（坍塌前兆） ---- */
      if (roofThin) {
        const rp = topPt(0.62, 0.50);
        const k = U.clamp((p - 0.30) / 0.30, 0, 1);
        const rr = W * (0.075 + 0.055 * k);
        c.save();
        c.beginPath();
        c.ellipse(rp.x, rp.y, rr, rr * 0.55, 0, 0, U.TAU);
        c.fillStyle = 'rgba(18,22,16,' + (0.28 + 0.25 * k).toFixed(2) + ')';
        c.fill();
        // 环状拉张裂缝
        for (let i = 0; i < 5; i++) {
          const a0 = i * 1.257 + k;
          c.beginPath();
          c.ellipse(rp.x, rp.y, rr * (1.02 + i * 0.02), rr * 0.56, 0, a0, a0 + 0.8 + k * 0.6);
          c.strokeStyle = 'rgba(250,236,190,' + (0.22 + k * 0.4).toFixed(2) + ')';
          c.lineWidth = 1.3;
          c.stroke();
        }
        // 从中心向外的裂纹
        for (let i = 0; i < 6; i++) {
          const ang = i * 1.05 + k * 2;
          c.beginPath();
          c.moveTo(rp.x, rp.y);
          c.lineTo(rp.x + Math.cos(ang) * rr * (0.6 + k * 0.55), rp.y + Math.sin(ang) * rr * 0.5 * (0.6 + k * 0.55));
          c.strokeStyle = 'rgba(30,22,12,.55)';
          c.lineWidth = 1.1;
          c.stroke();
        }
        c.restore();
      }

      /* ---- 阶段 HUD ---- */
      U.text(c, '演化阶段 ' + Math.round(p * 100) + '%', 18, 24, { size: 11.5, weight: 700, color: '#dbe9ff' });
      U.text(c, '地上：' + stageNow.sur + '　｜　地下：' + stageNow.und, 18, 42, {
        size: 10, color: 'rgba(170,196,230,.88)'
      });

      /* ---- 坍塌动画：尘土腾起 + 碎石下落 ---- */
      if (hasSink && collapseAge >= 0 && collapseAge < 1.8) {
        const k = collapseAge / 1.8;
        const rp = topPt(sinkU, sinkV);
        const rr = W * 0.12 * (0.4 + k * 1.2);
        c.save();
        // 尘土团
        for (let i = 0; i < 16; i++) {
          const ang = hash(i * 2.3) * Math.PI * 2;
          const dist = rr * (0.3 + hash(i * 5.1) * 0.9) * k;
          const dx = rp.x + Math.cos(ang) * dist;
          const dy = rp.y - Math.abs(Math.sin(ang)) * dist * 0.55 - k * 22;
          const dr = 8 + hash(i * 3.7) * 14 * (0.6 + k);
          c.beginPath();
          c.arc(dx, dy, dr, 0, U.TAU);
          c.fillStyle = 'rgba(206,190,158,' + (0.38 * (1 - k)).toFixed(3) + ')';
          c.fill();
        }
        // 飞溅的碎石
        for (let i = 0; i < 14; i++) {
          const vx = (hash(i * 4.3) - 0.5) * 90;
          const vy = -40 - hash(i * 6.7) * 70;
          const dx = rp.x + vx * collapseAge;
          const dy = rp.y + vy * collapseAge + 70 * collapseAge * collapseAge;
          const ds = 2 + hash(i * 8.1) * 3;
          c.save();
          c.translate(dx, dy);
          c.rotate(collapseAge * 3 + i);
          c.fillStyle = 'rgba(196,182,152,' + (1 - k).toFixed(2) + ')';
          c.fillRect(-ds, -ds * 0.6, ds * 2, ds * 1.2);
          c.restore();
        }
        c.restore();
      }

      if (showLabels) {
        const pill = (x, y, txt, col, lx, ly) => {
          c.save();
          c.font = '600 10px "PingFang SC","Microsoft YaHei",sans-serif';
          const tw = c.measureText(txt).width + 14;
          c.beginPath();
          c.moveTo(x + lx, y + ly);
          c.lineTo(x + lx * 0.55, y + ly * 0.8);
          c.strokeStyle = 'rgba(190,214,240,.40)';
          c.lineWidth = 0.9;
          c.stroke();
          U.roundRect(c, x + lx - tw / 2, y + ly - 8, tw, 17, 5);
          c.fillStyle = 'rgba(6,14,24,.80)';
          c.fill();
          c.strokeStyle = U.rgba(col, 0.42);
          c.lineWidth = 0.9;
          c.stroke();
          c.restore();
          U.text(c, txt, x + lx, y + ly + 0.5, { size: 10, align: 'center', weight: 600, color: col });
        };

        const pk1 = topPt(0.20, 0.72);
        const pkLab = p < 0.12 ? '溶沟 · 石芽' : p < 0.42 ? '峰丛' : p < 0.80 ? (narrow ? '峰林' : '峰林 · 峰丛') : '孤峰 · 残丘';
        pill(pk1.x, pk1.y, pkLab, '#dfe9d2', 16, -18);
        if (hasSink) {
          const sinkLbl = topPt(sinkU, sinkV);
          pill(sinkLbl.x, sinkLbl.y, '天坑（洞顶塌陷）', '#ffd9a8', -52, -20);
        } else if (roofThin) {
          const sinkLbl = topPt(sinkU, sinkV);
          pill(sinkLbl.x, sinkLbl.y, '洞顶变薄 · 将塌陷', '#ffd9a8', -52, -20);
        }
        if (hasStal) {
          pill(caveCX - caveRX * 0.5, caveCY - caveRY * 0.55, '石钟乳', '#e8dcc4', -42, -22);
          pill(caveCX + caveRX * 0.30, caveCY + caveRY * 0.18, '石笋', '#d9cbb0', 44, 18);
        }
        if (hasRiver) pill(caveCX + caveRX * 0.02, riverY + riverH * 0.5, '地下河', '#8fe7ef', 18, 26);
      }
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
      '所以进度只会往上涨、不会倒回去。看着石峰"变高"是错觉——石峰本身也在降低，只是周围地面被溶得更快，' +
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
