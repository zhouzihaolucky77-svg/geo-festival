/* =========================================================
   模型 12 · GIS 图层叠加分析
   坡度 / 河流 / 土地覆盖 → 叠加求交 → 水库选址
   ========================================================= */
(function (G) {
  'use strict';
  // 安全的椭圆：半径为负会让 Canvas 抛异常并中断整帧绘制
  const ell = (c, x, y, rx, ry, rot, a0, a1) => {
    if (!(rx > 0.05) || !(ry > 0.05)) return;
    c.ellipse(x, y, rx, ry, rot, a0, a1);
  };
  const U = G.util;

  // 图层定义
  const LAYERS = [
    { key: 'slope', name: '坡度图层', color: '#f0a020', desc: '地形坡度，决定工程难度与水土流失风险' },
    { key: 'river', name: '水系图层', color: '#38bdf8', desc: '河流与沟谷，决定汇水条件' },
    { key: 'land', name: '土地覆盖', color: '#4ade80', desc: '植被与建设用地，决定淹没损失' }
  ];

  G.models_impl = G.models_impl || {};

  G.models_impl['gis-layers'] = function (root, ctxInfo) {
    const accent = ctxInfo.accent;
    const { box, shell } = U.stageShell(root, {
      accent,
      hint: '逐个打开图层，最后叠加求交 · 点击结果查看是否适合建水库',
      hintRight: '栅格叠加分析'
    });

    const on = { slope: false, river: false, land: false, result: false };
    let slopeMax = 18;         // 坡度阈值（度）
    let bufferR = 0.06;        // 距河流缓冲距离（相对）
    let viewMode = 'layers';   // layers | result
    let grid = null;           // 预计算栅格
    let selected = null;
    let hover = null;
    let showLegend = true;

    const GX = 84, GY = 48;



    /* ---- 预计算地形与图层 ---- */
    const buildGrid = () => {
      grid = { cols: GX, rows: GY, elev: new Float32Array(GX * GY), slope: new Float32Array(GX * GY), riverD: new Float32Array(GX * GY), hshade: new Float32Array(GX * GY) };
      /* 中山市真实地势（图幅约 113.10–113.60°E / 22.30–22.75°N）：
         五桂山主峰 531 m 在中南部，大尖山、铁炉山在其两侧；
         北部是小榄、古镇的冲积平原，东边是伶仃洋，西边是西江。 */
      const elevAt = (u, v) => {
        let e = 0.07;                                            // 北部冲积平原基准
        // 五桂山主体（531 m），东北—西南走向
        e += 1.00 * Math.exp(-(((u - 0.68) ** 2) / 0.0060 + ((v - 0.66) ** 2) / 0.0090));
        // 大尖山（约 390 m）
        e += 0.52 * Math.exp(-(((u - 0.60) ** 2) / 0.0032 + ((v - 0.545) ** 2) / 0.0040));
        // 铁炉山 / 南台山（约 300 m）
        e += 0.44 * Math.exp(-(((u - 0.63) ** 2) / 0.0030 + ((v - 0.80) ** 2) / 0.0034));
        // 东南丘陵（约 150 m）
        e += 0.20 * Math.exp(-(((u - 0.82) ** 2) / 0.0080 + ((v - 0.74) ** 2) / 0.0080));
        // 西北低丘（小榄、古镇一带）
        e += 0.09 * Math.exp(-(((u - 0.26) ** 2) / 0.010 + ((v - 0.16) ** 2) / 0.0090));
        // 东侧伶仃洋：海面归零
        const sea = U.clamp((u - 0.88) / 0.12, 0, 1);
        e *= (1 - sea * 0.96);
        e += U.fbm(u * 3.2, v * 3.2, 3) * 0.05;
        return U.clamp(e, 0, 1);
      };
      for (let j = 0; j < GY; j++) {
        for (let i = 0; i < GX; i++) {
          const u = i / (GX - 1), v = j / (GY - 1);
          grid.elev[j * GX + i] = elevAt(u, v);
        }
      }
      // 高程按实际范围归一化，保证色带有层次
      {
        let mn = 1e9, mx = -1e9;
        for (let i = 0; i < grid.elev.length; i++) {
          if (grid.elev[i] < mn) mn = grid.elev[i];
          if (grid.elev[i] > mx) mx = grid.elev[i];
        }
        const span = Math.max(0.001, mx - mn);
        for (let i = 0; i < grid.elev.length; i++) {
          grid.elev[i] = (grid.elev[i] - mn) / span;
        }
      }

      // 坡度 = 梯度模长（先算原始值，再按分位数标定到阈值体系）
      for (let j = 0; j < GY; j++) {
        for (let i = 0; i < GX; i++) {
          const i0 = Math.max(0, i - 1), i1 = Math.min(GX - 1, i + 1);
          const j0 = Math.max(0, j - 1), j1 = Math.min(GY - 1, j + 1);
          const dx = (grid.elev[j * GX + i1] - grid.elev[j * GX + i0]) / ((i1 - i0) / GX);
          const dy = (grid.elev[j1 * GX + i] - grid.elev[j0 * GX + i]) / ((j1 - j0) / GY);
          const g = Math.hypot(dx, dy);
          grid.slope[j * GX + i] = U.clamp(Math.atan(g * 0.55) * 180 / Math.PI, 0, 60);

          // 山体阴影（西北光照），让底图有立体感
          const hx = -(grid.elev[j * GX + i1] - grid.elev[j * GX + i0]) * 11.0;
          const hy = -(grid.elev[j1 * GX + i] - grid.elev[j0 * GX + i]) * 11.0;
          const nl = Math.hypot(hx, hy, 1);
          grid.hshade[j * GX + i] = U.clamp((hx * -0.62 + hy * -0.62 + 0.66) / nl, -1, 1);
        }
      }
      // 按中位数标定坡度，使阈值 18° 真正具有区分度
      {
        const raw = Array.from(grid.slope).slice().sort((a, b) => a - b);
        const med = raw[Math.floor(raw.length * 0.52)] || 18;
        const k2 = 18 / Math.max(0.001, med * 2.1);   // 只有真正陡的坡才超过阈值
        for (let i = 0; i < grid.slope.length; i++) {
          grid.slope[i] = U.clamp(grid.slope[i] * k2, 0, 65);
        }
      }

      // 真实河道：岐江（五桂山北麓 → 石岐 → 西北入西江）+ 西江（西海水道）
      const QIJIANG = [[0.63, 0.63], [0.61, 0.57], [0.585, 0.515], [0.55, 0.455],
                       [0.50, 0.395], [0.42, 0.345], [0.32, 0.305], [0.22, 0.285], [0.12, 0.265]];
      const XIJIANG = [[0.055, 0.98], [0.05, 0.80], [0.052, 0.62], [0.062, 0.45],
                       [0.078, 0.30], [0.10, 0.16], [0.12, 0.03]];
      const segDist = (px, py, a, b) => {
        const dx = b[0] - a[0], dy = b[1] - a[1];
        const L2 = dx * dx + dy * dy || 1e-9;
        let t = ((px - a[0]) * dx + (py - a[1]) * dy) / L2;
        t = U.clamp(t, 0, 1);
        return Math.hypot(px - (a[0] + t * dx), py - (a[1] + t * dy));
      };
      const polyDist = (px, py, poly) => {
        let d = 9;
        for (let k = 0; k < poly.length - 1; k++) {
          d = Math.min(d, segDist(px, py, poly[k], poly[k + 1]));
        }
        return d;
      };
      for (let j = 0; j < GY; j++) {
        for (let i = 0; i < GX; i++) {
          const u = i / (GX - 1), v = j / (GY - 1);
          let bestD = Math.min(polyDist(u, v, QIJIANG), polyDist(u, v, XIJIANG));
          // 五桂山南坡的两条小溪
          for (const br of [
            [[0.62, 0.72], [0.61, 0.66], [0.615, 0.60]],
            [[0.72, 0.76], [0.70, 0.70], [0.66, 0.65]]
          ]) bestD = Math.min(bestD, polyDist(u, v, br));
          grid.riverD[j * GX + i] = bestD;
        }
      }
      grid.qijiang = QIJIANG;
      grid.xijiang = XIJIANG;
    };
    buildGrid();

    /* ---- 选址规则 ---- */
    // 适合建水库：坡度小（<阈值）+ 靠近河流（汇水）+ 非建设用地区
    const siteScore = (i, j) => {
      const k = j * GX + i;
      const sOK = grid.slope[k] <= slopeMax;
      const rOK = grid.riverD[k] <= bufferR;
      const u = i / (GX - 1), v = j / (GY - 1);
      // 建设用地（城市）位置
      const cityD = Math.hypot((u - 0.66) * 1.0, (v - 0.42) * 1.1);
      const lOK = cityD > 0.13;
      const score = (sOK ? 0.35 : 0) + (rOK ? 0.35 : 0) + (lOK ? 0.30 : 0);
      return { ok: sOK && rOK && lOK, sOK, rOK, lOK, score };
    };

    const draw = (c, w, h, t) => {
      c.clearRect(0, 0, w, h);
      const bg = c.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#080e1a');
      bg.addColorStop(1, '#05080f');
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);

      const wide = w > 800;
      const padL = 16, padT = 74, padB = 16;
      const padR = wide ? 236 : 16;
      const mw = w - padL - padR;
      const mh = h - padT - padB;
      const mx = padL, my = padT;
      const cellW = mw / GX, cellH = mh / GY;

      /* ---- 底图：高程色带 + 山体阴影 ---- */
      for (let j = 0; j < GY; j++) {
        for (let i = 0; i < GX; i++) {
          const k = j * GX + i;
          const e = U.clamp(grid.elev[k], 0, 1);
          // 低地深青 → 丘陵黄绿 → 高地浅褐
          let col;
          if (e < 0.45) col = U.mix('#0b2438', '#2d6152', e / 0.45);
          else if (e < 0.75) col = U.mix('#2d6152', '#7e9050', (e - 0.45) / 0.30);
          else col = U.mix('#7e9050', '#c4ad80', (e - 0.75) / 0.25);
          const hs = grid.hshade[k];
          if (hs > 0.02) col = U.mix(col, '#fff2d6', hs * 0.46);
          else if (hs < -0.02) col = U.mix(col, '#02090f', (-hs) * 0.55);
          c.fillStyle = col;
          c.fillRect(mx + i * cellW, my + j * cellH, cellW + 1, cellH + 1);
        }
      }

      // 等高线：让地形可读
      c.save();
      c.strokeStyle = 'rgba(255,255,255,.10)';
      c.lineWidth = 0.7;
      for (let j = 0; j < GY - 1; j++) {
        for (let i = 0; i < GX - 1; i++) {
          const k0 = j * GX + i;
          const lv = (v) => Math.floor(v * 9);
          const a0 = lv(grid.elev[k0]);
          const a1 = lv(grid.elev[k0 + 1]);
          const a2 = lv(grid.elev[k0 + GX]);
          if (a0 !== a1) {
            c.beginPath();
            c.moveTo(mx + (i + 0.5) * cellW, my + j * cellH);
            c.lineTo(mx + (i + 0.5) * cellW, my + (j + 1) * cellH);
            c.stroke();
          }
          if (a0 !== a2) {
            c.beginPath();
            c.moveTo(mx + i * cellW, my + (j + 0.5) * cellH);
            c.lineTo(mx + (i + 1) * cellW, my + (j + 0.5) * cellH);
            c.stroke();
          }
        }
      }
      c.restore();

      /* ---- 图层 1：坡度 ---- */
      if (on.slope) {
        for (let j = 0; j < GY; j++) {
          for (let i = 0; i < GX; i++) {
            const k = j * GX + i;
            const s = grid.slope[k];
            if (s < 6) continue;
            const a = U.clamp((s - 6) / 34, 0, 1);
            const col = s > slopeMax ? '#ff5470' : U.mix('#ffd166', '#ff9f43', a);
            c.fillStyle = U.rgba(col, s > slopeMax ? 0.62 : a * 0.34);
            c.fillRect(mx + i * cellW, my + j * cellH, cellW + 0.5, cellH + 0.5);
          }
        }
        // 等高线感
        c.save();
        c.strokeStyle = 'rgba(255,255,255,.07)';
        c.lineWidth = 0.8;
        for (let j = 0; j < GY - 1; j++) {
          for (let i = 0; i < GX - 1; i++) {
            const k = j * GX + i;
            if ((grid.slope[k] > slopeMax) !== (grid.slope[k + 1] > slopeMax)) {
              c.beginPath();
              c.moveTo(mx + i * cellW, my + j * cellH);
              c.lineTo(mx + i * cellW, my + (j + 1) * cellH);
              c.stroke();
            }
          }
        }
        c.restore();
      }

      /* ---- 图层 2：水系 ---- */
      if (on.river) {
        // 缓冲带
        for (let j = 0; j < GY; j++) {
          for (let i = 0; i < GX; i++) {
            const k = j * GX + i;
            const d = grid.riverD[k];
            if (d > bufferR * 1.7) continue;
            const a = d <= bufferR ? 0.30 : 0.12;
            c.fillStyle = U.rgba('#38bdf8', a);
            c.fillRect(mx + i * cellW, my + j * cellH, cellW + 0.5, cellH + 0.5);
          }
        }
        // 河道
        const riverAt = (u, v) => {
          // 用栅格最近距离近似把河道画出来：找 d 最小的格
          let bi = 0, bj = 0, bd = 9;
          for (let j = 0; j < GY; j++) {
            for (let i = 0; i < GX; i++) {
              const d = grid.riverD[j * GX + i];
              if (d < bd) { bd = d; bi = i; bj = j; }
            }
          }
          return null;
        };
        // 直接用预定义路径画
        const path1 = [];
        for (let k = 0; k <= 40; k++) {
          const v = 0.14 + (k / 40) * 0.74;
          const u = 0.50 + Math.sin(k * 0.42) * 0.08 + (k / 40) * 0.06;
          path1.push({ x: mx + u * mw, y: my + v * mh });
        }
        const path2 = [];
        for (let k = 0; k <= 20; k++) {
          path2.push({ x: mx + (0.30 + (k / 20) * 0.20) * mw, y: my + (0.55 - (k / 20) * 0.10) * mh });
        }
        const path3 = [];
        for (let k = 0; k <= 20; k++) {
          path3.push({ x: mx + (0.58 + (k / 20) * 0.22) * mw, y: my + (0.62 - (k / 20) * 0.06) * mh });
        }
        for (const p of [path1, path2, path3]) {
          U.smoothLine(c, p, 'rgba(90,200,255,.92)', 2.2);
          U.smoothLine(c, p, 'rgba(180,235,255,.35)', 1);
        }
      }

      /* ---- 图层 3：土地覆盖 ---- */
      if (on.land) {
        for (let j = 0; j < GY; j++) {
          for (let i = 0; i < GX; i++) {
            const u = i / (GX - 1), v = j / (GY - 1);
            const k = j * GX + i;
            const n = U.fbm(u * 8 + 5, v * 8 + 3, 2);
            // 城市：以(0.66,0.42)为中心
            const cityD = Math.hypot((u - 0.66), (v - 0.42) * 1.1);
            let col = null;
            if (cityD < 0.11) col = 'rgba(214,204,186,.62)';
            else if (n > 0.24) col = 'rgba(46,150,96,.34)';
            else if (n < -0.26) col = 'rgba(186,176,124,.22)';
            if (col) {
              c.fillStyle = col;
              c.fillRect(mx + i * cellW, my + j * cellH, cellW + 0.5, cellH + 0.5);
            }
          }
        }
        // 城市标记
        U.dot(c, mx + 0.66 * mw, my + 0.42 * mh, 4, 'rgba(240,235,220,.9)');
        U.text(c, '城区', mx + 0.66 * mw, my + 0.42 * mh - 10, {
          size: 8.5, align: 'center', color: 'rgba(240,235,220,.9)'
        });
      }

      /* ---- 叠加结果 ---- */
      if (on.result) {
        for (let j = 0; j < GY; j++) {
          for (let i = 0; i < GX; i++) {
            const r = siteScore(i, j);
            if (!r.ok) continue;
            const cx = mx + (i + 0.5) * cellW;
            const cy = my + (j + 0.5) * cellH;
            c.save();
            c.fillStyle = 'rgba(255,209,102,.55)';
            c.fillRect(mx + i * cellW, my + j * cellH, cellW + 0.5, cellH + 0.5);
            c.restore();
          }
        }
        // 最优位置（连通区域中取最靠近河流的一块）
        let bi = -1, bj = -1, bs = -1;
        for (let j = 0; j < GY; j++) {
          for (let i = 0; i < GX; i++) {
            const r = siteScore(i, j);
            if (!r.ok) continue;
            const s = 1 - grid.riverD[j * GX + i];
            if (s > bs) { bs = s; bi = i; bj = j; }
          }
        }
        if (bi >= 0) {
          const bx = mx + (bi + 0.5) * cellW, by = my + (bj + 0.5) * cellH;
          c.save();
          c.strokeStyle = '#ffd166';
          c.lineWidth = 2;
          c.shadowColor = '#ffd166';
          c.shadowBlur = 14;
          c.beginPath(); c.arc(bx, by, 10, 0, U.TAU); c.stroke();
          c.restore();
          U.text(c, '推荐坝址', bx, by - 20, {
            size: 9.5, align: 'center', color: '#ffd166', weight: 700, shadow: 5
          });
        }
      }

      /* ---- 空状态提示 ---- */
      if (!on.slope && !on.river && !on.land && !on.result) {
        const cw2 = Math.min(320, mw - 30);
        const cxx = mx + (mw - cw2) / 2, cyy = my + mh / 2 - 40;
        c.save();
        U.roundRect(c, cxx, cyy, cw2, 80, 12);
        c.fillStyle = 'rgba(6,14,26,.86)';
        c.fill();
        c.strokeStyle = U.rgba(accent, 0.45);
        c.lineWidth = 1;
        c.stroke();
        c.restore();
        U.text(c, '先打开一个图层', mx + mw / 2, cyy + 30, {
          size: 13.5, weight: 700, align: 'center', color: '#eaf2ff'
        });
        U.text(c, '点上方 ① 坡度 / ② 水系 / ③ 土地覆盖，逐层叠加', mx + mw / 2, cyy + 54, {
          size: 10, align: 'center', color: 'rgba(160,192,228,.88)'
        });
      }

      /* ---- 地图边框与点击 ---- */
      /* ---- 北斗风格矢量底图：浅色地形 + 水域 + 主干道路 + 城区 ---- */
      {
        c.save();
        c.beginPath();
        c.rect(mx, my, mw, mh);
        c.clip();
        // 地形底色：低处淡绿、高处浅棕
        for (let j = 0; j < GY; j++) {
          for (let i = 0; i < GX; i++) {
            const e0 = grid.elev[j * GX + i];
            const r = Math.round(U.lerp(206, 232, 1 - e0));
            const g2 = Math.round(U.lerp(222, 214, 1 - e0));
            const b2 = Math.round(U.lerp(196, 176, 1 - e0));
            c.fillStyle = `rgb(${r},${g2},${b2})`;
            c.fillRect(mx + i * cellW, my + j * cellH, cellW + 0.6, cellH + 0.6);
          }
        }
        // 水体：东侧伶仃洋 + 西侧西江
        c.fillStyle = '#a8cfdd';
        c.fillRect(mx + mw * 0.88, my, mw * 0.12, mh);
        c.beginPath();
        c.moveTo(mx + mw * 0.02, my);
        c.bezierCurveTo(mx + mw * 0.10, my + mh * 0.3, mx + mw * 0.06, my + mh * 0.7, mx + mw * 0.09, my + mh);
        c.lineTo(mx + mw * 0.04, my + mh);
        c.bezierCurveTo(mx + mw * 0.01, my + mh * 0.7, mx + mw * 0.05, my + mh * 0.3, mx, my);
        c.closePath();
        c.fill();
        // 岐江
        c.strokeStyle = '#a8cfdd';
        c.lineWidth = Math.max(2, mw * 0.008);
        c.beginPath();
        c.moveTo(mx + mw * 0.63, my + mh * 0.63);
        c.quadraticCurveTo(mx + mw * 0.55, my + mh * 0.42, mx + mw * 0.36, my + mh * 0.3);
        c.quadraticCurveTo(mx + mw * 0.2, my + mh * 0.27, mx + mw * 0.08, my + mh * 0.27);
        c.stroke();
        // 主干道路
        c.strokeStyle = 'rgba(255,255,255,.85)';
        c.lineWidth = Math.max(3, mw * 0.010);
        c.beginPath();
        c.moveTo(mx, my + mh * 0.34);
        c.lineTo(mx + mw, my + mh * 0.30);
        c.stroke();
        c.beginPath();
        c.moveTo(mx + mw * 0.28, my);
        c.lineTo(mx + mw * 0.34, my + mh);
        c.stroke();
        c.strokeStyle = 'rgba(240,180,90,.75)';
        c.lineWidth = Math.max(1.6, mw * 0.005);
        c.stroke();
        // 城区色块
        c.fillStyle = 'rgba(226,232,238,.85)';
        c.beginPath();
        ell(c, mx + mw * 0.58, my + mh * 0.50, mw * 0.055, mh * 0.045, 0, 0, Math.PI * 2);
        c.fill();
        c.beginPath();
        ell(c, mx + mw * 0.27, my + mh * 0.18, mw * 0.035, mh * 0.030, 0, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }

      /* ---- 顺坡流路：水从高处往低处走，箭头就是坡向（只在看图时出现） ---- */
      const anyLayer = on.river;
      c.save();
      if (!anyLayer) { c.restore(); } else {
      c.strokeStyle = 'rgba(120,200,255,.42)';
      c.fillStyle = 'rgba(120,200,255,.55)';
      c.lineWidth = 1;
      for (let j = 2; j < GY - 2; j += 3) {
        for (let i = 2; i < GX - 2; i += 3) {
          const e0 = grid.elev[j * GX + i];
          const ex = grid.elev[j * GX + i + 1] - grid.elev[j * GX + i - 1];
          const ey = grid.elev[(j + 1) * GX + i] - grid.elev[(j - 1) * GX + i];
          const g = Math.hypot(ex, ey);
          if (g < 0.006) continue;                       // 平地不画
          const len = 9 + U.clamp(g * 26, 0, 9);
          // 坡向 = 梯度的反方向（下坡）
          const ang = Math.atan2(-ey, -ex);
          const cxp = mx + (i + 0.5) * cellW;
          const cyp = my + (j + 0.5) * cellH;
          c.beginPath();
          c.moveTo(cxp - Math.cos(ang) * len * 0.5, cyp - Math.sin(ang) * len * 0.5);
          c.lineTo(cxp + Math.cos(ang) * len * 0.5, cyp + Math.sin(ang) * len * 0.5);
          c.stroke();
          c.beginPath();
          c.moveTo(cxp + Math.cos(ang) * len * 0.5, cyp + Math.sin(ang) * len * 0.5);
          c.lineTo(cxp + Math.cos(ang) * len * 0.5 - Math.cos(ang - 0.5) * 4.2,
                   cyp + Math.sin(ang) * len * 0.5 - Math.sin(ang - 0.5) * 4.2);
          c.lineTo(cxp + Math.cos(ang) * len * 0.5 - Math.cos(ang + 0.5) * 4.2,
                   cyp + Math.sin(ang) * len * 0.5 - Math.sin(ang + 0.5) * 4.2);
          c.closePath();
          c.fill();
        }
      }
      c.restore();
      }

      /* ---- 中山真实地名 ---- */
      const PLACES = [
        { u: 0.68, v: 0.66, name: '五桂山 531m', color: '#fbbf24', up: true },
        { u: 0.60, v: 0.545, name: '大尖山 390m', color: '#fbbf24', up: true },
        { u: 0.63, v: 0.80, name: '铁炉山 300m', color: '#fbbf24', up: true },
        { u: 0.505, v: 0.455, name: '石岐城区', color: '#e5e7eb', up: false },
        { u: 0.26, v: 0.16, name: '小榄', color: '#e5e7eb', up: false },
        { u: 0.46, v: 0.36, name: '岐江', color: '#38bdf8', up: false },
        { u: 0.07, v: 0.55, name: '西江', color: '#38bdf8', up: false },
        { u: 0.93, v: 0.42, name: '伶仃洋', color: '#38bdf8', up: false }
      ];
      for (const pl of PLACES) {
        const px = mx + pl.u * mw, py = my + pl.v * mh;
        if (px < mx - 40 || px > mx + mw + 40) continue;
        c.save();
        c.beginPath();
        c.arc(px, py, pl.up ? 2.6 : 1.9, 0, Math.PI * 2);
        c.fillStyle = pl.color;
        c.fill();
        if (pl.up) {
          c.strokeStyle = U.rgba(pl.color, 0.55);
          c.lineWidth = 1;
          c.beginPath();
          c.arc(px, py, 5.5, 0, Math.PI * 2);
          c.stroke();
        }
        c.restore();
        U.text(c, pl.name, px + 5, py + (pl.up ? -6 : 13), {
          size: 9.2, weight: pl.up ? 700 : 600, color: U.rgba(pl.color, 0.95), shadow: 4
        });
      }

      /* ---- 高程色标 ---- */
      {
        const lx = mx + 8, ly = my + 8, lh = 62;
        const gr = c.createLinearGradient(0, ly, 0, ly + lh);
        gr.addColorStop(0, 'rgba(250,240,200,.95)');
        gr.addColorStop(0.35, 'rgba(214,190,120,.9)');
        gr.addColorStop(0.7, 'rgba(120,170,110,.85)');
        gr.addColorStop(1, 'rgba(60,120,160,.85)');
        c.fillStyle = gr;
        c.fillRect(lx, ly, 7, lh);
        U.text(c, '531m', lx + 11, ly + 4, { size: 8.4, color: 'rgba(250,240,200,.9)' });
        U.text(c, '0m', lx + 11, ly + lh, { size: 8.4, color: 'rgba(150,190,220,.9)' });
        U.text(c, '高程', lx, ly + lh + 14, { size: 8.4, color: 'rgba(200,215,235,.7)' });
      }

      c.save();
      c.strokeStyle = 'rgba(140,175,220,.25)';
      c.lineWidth = 1;
      c.strokeRect(mx, my, mw, mh);
      c.restore();

      if (selected) {
        const sx = mx + (selected.i + 0.5) * cellW;
        const sy = my + (selected.j + 0.5) * cellH;
        const r = siteScore(selected.i, selected.j);
        c.save();
        c.strokeStyle = accent;
        c.lineWidth = 1.8;
        c.strokeRect(mx + selected.i * cellW - 1, my + selected.j * cellH - 1, cellW + 2, cellH + 2);
        c.restore();
        // 浮窗
        const txt = r.ok ? '✔ 适合建水库' : '✘ 不适合';
        const sub = r.ok ? '坡度缓 · 近河流 · 非城区' : (!r.sOK ? '坡度过大' : !r.rOK ? '离河流太远' : '占用城区');
        const bw = Math.min(180, w - 20);
        const bx = U.clamp(sx + 12, 8, w - bw - 8);
        const by = U.clamp(sy - 46, my, my + mh - 46);
        c.save();
        U.roundRect(c, bx, by, bw, 42, 8);
        c.fillStyle = 'rgba(10,16,28,.95)';
        c.fill();
        c.strokeStyle = r.ok ? 'rgba(74,222,128,.6)' : 'rgba(251,113,133,.55)';
        c.lineWidth = 1.2;
        c.stroke();
        c.restore();
        U.text(c, txt, bx + 10, by + 15, {
          size: 10.5, weight: 700, color: r.ok ? '#86efac' : '#fda4af'
        });
        U.text(c, sub, bx + 10, by + 30, { size: 9, color: 'rgba(180,200,232,.85)' });
      }

      /* ---- 顶部图层开关状态 ---- */
      const chips = [
        { key: 'slope', label: '坡度' },
        { key: 'river', label: '水系' },
        { key: 'land', label: '土地覆盖' },
        { key: 'result', label: '叠加结果' }
      ];
      let cx0 = 16;
      U.text(c, 'GIS 图层叠加', 16, 20, { size: 12, weight: 700, color: '#e8f0ff' });
      U.text(c, '点击下方按钮逐层打开 → 观察适宜区如何一步步"收敛"', 16, 36, {
        size: 9.3, color: 'rgba(150,172,210,.75)'
      });
      chips.forEach((ch) => {
        const isOn = on[ch.key];
        c.save();
        c.font = '9.5px "PingFang SC",system-ui,sans-serif';
        const tw = c.measureText(ch.label).width;
        U.roundRect(c, cx0, 48, tw + 18, 17, 5);
        c.fillStyle = isOn ? 'rgba(74,222,128,.22)' : 'rgba(148,180,255,.06)';
        c.fill();
        c.strokeStyle = isOn ? 'rgba(74,222,128,.55)' : 'rgba(148,180,255,.18)';
        c.lineWidth = 1;
        c.stroke();
        c.restore();
        U.dot(c, cx0 + 9, 56.5, 2.6, isOn ? '#4ade80' : 'rgba(140,168,210,.4)');
        U.text(c, ch.label, cx0 + 15, 57, {
          size: 9.5, color: isOn ? '#c8f5d8' : 'rgba(150,172,210,.7)', weight: isOn ? 600 : 400
        });
        cx0 += tw + 26;
      });

      /* ---- 右侧规则说明 ---- */
      if (wide) {
        const px0 = w - padR + 12;
        const pw = padR - 26;
        let yy = 64;
        U.text(c, '选址规则', px0, yy, { size: 10.5, weight: 700, color: 'rgba(210,225,250,.9)' });
        yy += 22;
        const rules = [
          { t: `坡度 ≤ ${slopeMax}°`, d: '地势平缓，工程量小' },
          { t: `距河 ≤ ${(bufferR * 100).toFixed(0)} 个单位`, d: '汇水条件好' },
          { t: '避开城区', d: '减少淹没与搬迁' }
        ];
        for (const r of rules) {
          c.save();
          U.roundRect(c, px0, yy - 10, pw, 40, 8);
          c.fillStyle = 'rgba(148,180,255,.05)';
          c.fill();
          c.strokeStyle = 'rgba(148,180,255,.1)';
          c.stroke();
          c.restore();
          U.text(c, r.t, px0 + 10, yy + 2, { size: 10, color: 'rgba(220,234,252,.95)', weight: 600 });
          U.text(c, r.d, px0 + 10, yy + 18, { size: 9, color: 'rgba(150,172,210,.8)' });
          yy += 48;
        }
        yy += 6;
        U.text(c, '叠加逻辑', px0, yy, { size: 10.5, weight: 700, color: 'rgba(210,225,250,.9)' });
        yy += 20;
        U.text(c, '坡度 ∧ 水系 ∧ 土地', px0, yy, { size: 9.5, color: 'rgba(255,209,102,.9)', family: 'ui-monospace, monospace' });
        yy += 16;
        U.text(c, '三个条件同时满足才为真', px0, yy, { size: 8.8, color: 'rgba(150,172,210,.75)' });
      }
    };

    /* ---- 交互 ---- */
    const cellAt = (x, y) => {
      const w = stage.width, h = stage.height;
      const wide = w > 800;
      const padL = 16, padT = 74, padB = 16;
      const padR = wide ? 236 : 16;
      const mw = w - padL - padR, mh = h - padT - padB;
      if (x < padL || x > padL + mw || y < padT || y > padT + mh) return null;
      return {
        i: Math.floor(((x - padL) / mw) * GX),
        j: Math.floor(((y - padT) / mh) * GY)
      };
    };

    const stage = U.stage(box, draw, {
      pointer: true,
      onPointer: (type, x, y) => {
        if (type === 'down' || type === 'move') {
          const cell = cellAt(x, y);
          if (type === 'down' && cell) {
            selected = cell;
            const r = siteScore(cell.i, cell.j);
            if (window.GEO.toast) {
              window.GEO.toast(r.ok ? '该格适合建水库' : '该格不适合：' + (!r.sOK ? '坡度过大' : !r.rOK ? '离河流太远' : '占用城区'));
            }
          }
          box.style.cursor = cell ? 'crosshair' : 'default';
        }
      }
    });

    /* ---- 控制区 ---- */
    const ctrls = U.el('div', 'controls');
    const row = U.el('div', 'ctrl');
    row.append(U.el('div', 'ctrl-label', '<span>图层开关（建议按顺序打开）</span>'));
    const brow = U.el('div', 'btn-row');
    const btns = {};
    const ORDER = ['slope', 'river', 'land', 'result'];
    const LABEL = { slope: '① 坡度', river: '② 水系', land: '③ 土地覆盖', result: '④ 叠加结果' };
    ORDER.forEach((key) => {
      const b = U.el('button', 'filter-btn', LABEL[key]);
      b.type = 'button';
      b.addEventListener('click', () => {
        on[key] = !on[key];
        b.classList.toggle('active', on[key]);
        if (key === 'result') selected = null;
      });
      btns[key] = b;
      brow.append(b);
    });
    row.append(brow);

    const sSlope = U.slider({
      label: '坡度阈值', min: 5, max: 40, step: 1, value: slopeMax,
      format: (v) => '≤ ' + v + '°', accent,
      onInput: (v) => { slopeMax = v; }
    });
    const sBuf = U.slider({
      label: '河流缓冲范围', min: 0.02, max: 0.16, step: 0.01, value: bufferR,
      format: (v) => (v * 100).toFixed(0) + ' 单位', accent,
      onInput: (v) => { bufferR = v; }
    });
    const allBtn = U.el('button', 'filter-btn', '全部打开');
    allBtn.type = 'button';
    allBtn.addEventListener('click', () => {
      ORDER.forEach((k) => { on[k] = true; btns[k].classList.add('active'); });
    });
    const noneBtn = U.el('button', 'filter-btn', '全部关闭');
    noneBtn.type = 'button';
    noneBtn.addEventListener('click', () => {
      ORDER.forEach((k) => { on[k] = false; btns[k].classList.remove('active'); });
      selected = null;
    });
    const row2 = U.el('div', 'ctrl');
    row2.append(U.el('div', 'ctrl-label', '<span>快捷</span>'));
    const brow2 = U.el('div', 'btn-row');
    brow2.append(allBtn, noneBtn);
    row2.append(brow2);

    ctrls.append(row, sSlope.el, sBuf.el, row2);
    shell.append(ctrls);

    const ro = U.readouts([
      { key: 'layers', label: '已开启图层' },
      { key: 'area', label: '适宜区占比' },
      { key: 'cell', label: '当前格点' },
      { key: 'verdict', label: '判断' }
    ]);
    shell.append(ro.el);

    const update = () => {
      const n = ORDER.filter((k) => on[k]).length;
      ro.set('layers', n + ' / 4');
      let ok = 0, total = GX * GY;
      for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) if (siteScore(i, j).ok) ok++;
      ro.set('area', ((ok / total) * 100).toFixed(1), '%');
      if (selected) {
        const r = siteScore(selected.i, selected.j);
        ro.set('cell', `(${selected.i},${selected.j})`);
        ro.set('verdict', r.ok ? '适合 ✔' : '不适合 ✘');
      } else {
        ro.set('cell', '点击地图选择');
        ro.set('verdict', '—');
      }
    };
    update();
    const iv = setInterval(update, 350);

    shell.append(U.legend([
      { label: '坡度（陡→红，缓→橙）', color: '#f0a020' },
      { label: '水系缓冲', color: '#38bdf8' },
      { label: '植被', color: '#34ac6a' },
      { label: '适宜区', color: '#ffd166' }
    ]));

    shell.append(U.el('div', 'model-note',
      'GIS（地理信息系统）的核心能力不是"画地图"，而是"对空间数据做叠加与查询"。' +
      '本模型演示了选址中最常用的方法——图层叠加分析：先为每个因素单独建立图层，' +
      '再按规则求交，得到满足全部条件的区域。现实中水库选址还要考虑地质、移民、生态等更多图层与权重。'));

    return { destroy() { clearInterval(iv); stage.destroy(); } };
  };
})(window.GEO);

