/* =========================================================
   模型 12 · GIS 图层叠加分析
   示意 DEM / 相对坡度 · 坡度 / 水系 / 土地覆盖 → 叠加求交 → 水库选址
   ========================================================= */
(function (G) {
  'use strict';
  // 安全的椭圆：半径为负会让 Canvas 抛异常并中断整帧绘制
  const ell = (c, x, y, rx, ry, rot, a0, a1) => {
    if (!(rx > 0.05) || !(ry > 0.05)) return;
    c.ellipse(x, y, rx, ry, rot, a0, a1);
  };
  const U = G.util;

  G.models_impl = G.models_impl || {};

  G.models_impl['gis-layers'] = function (root, ctxInfo) {
    const accent = ctxInfo.accent;
    const { box, shell } = U.stageShell(root, {
      accent,
      hint: '逐个打开图层，最后叠加求交 · 点击结果查看是否适合建水库',
      hintRight: '示意 DEM · 相对坡度'
    });

    const on = { slope: false, river: false, land: false, result: false };
    let slopeMax = 18;         // 相对坡度指数阈值（教学示意，非实测度数）
    let bufferR = 0.06;        // 距河道缓冲距离（归一化图面单位）
    let grid = null;           // 预计算栅格
    let selected = null;

    const GX = 84, GY = 48;

    /* ---- 统一的城区/城镇掩膜：底图、土地覆盖、选址判定和地名共用 ---- */
    const URBAN_AREAS = [
      { name: '石岐城区', u: 0.585, v: 0.480, rx: 0.085, ry: 0.062 },
      { name: '小榄', u: 0.270, v: 0.180, rx: 0.050, ry: 0.038 }
    ];
    const urbanD = (u, v) => {
      let d = 99;
      for (const a of URBAN_AREAS) {
        const q = Math.hypot((u - a.u) / a.rx, (v - a.v) / a.ry);
        if (q < d) d = q;
      }
      return d;
    };
    const inUrban = (u, v) => urbanD(u, v) <= 1;

    const QIJIANG = [[0.63, 0.63], [0.61, 0.57], [0.585, 0.515], [0.55, 0.455],
                     [0.50, 0.395], [0.42, 0.345], [0.32, 0.305], [0.22, 0.285], [0.12, 0.265]];
    const XIJIANG = [[0.055, 0.98], [0.05, 0.80], [0.052, 0.62], [0.062, 0.45],
                     [0.078, 0.30], [0.10, 0.16], [0.12, 0.03]];
    const TRIBUTARIES = [
      [[0.62, 0.72], [0.61, 0.66], [0.615, 0.60]],
      [[0.72, 0.76], [0.70, 0.70], [0.66, 0.65]]
    ];

    /* ---- 预计算示意地形与图层 ---- */
    const buildGrid = () => {
      grid = {
        cols: GX, rows: GY,
        elev: new Float32Array(GX * GY),
        slope: new Float32Array(GX * GY),
        riverD: new Float32Array(GX * GY),
        hshade: new Float32Array(GX * GY)
      };
      /* 示意 DEM：仅参照五桂山、大尖山、铁炉山的大致相对位置生成平滑地形，
         不是实测高程栅格；山名旁的高程仅作地名提示。 */
      const elevAt = (u, v) => {
        let e = 0.07;                                            // 北部冲积平原基准
        e += 1.00 * Math.exp(-(((u - 0.68) ** 2) / 0.0060 + ((v - 0.66) ** 2) / 0.0090));
        e += 0.52 * Math.exp(-(((u - 0.60) ** 2) / 0.0032 + ((v - 0.545) ** 2) / 0.0040));
        e += 0.44 * Math.exp(-(((u - 0.63) ** 2) / 0.0030 + ((v - 0.80) ** 2) / 0.0034));
        e += 0.20 * Math.exp(-(((u - 0.82) ** 2) / 0.0080 + ((v - 0.74) ** 2) / 0.0080));
        e += 0.09 * Math.exp(-(((u - 0.26) ** 2) / 0.010 + ((v - 0.16) ** 2) / 0.0090));
        const sea = U.clamp((u - 0.88) / 0.12, 0, 1);
        e *= (1 - sea * 0.96);
        e += U.fbm(u * 3.2, v * 3.2, 3) * 0.05;
        return U.clamp(e, 0, 1);
      };
      for (let j = 0; j < GY; j++) {
        for (let i = 0; i < GX; i++) grid.elev[j * GX + i] = elevAt(i / (GX - 1), j / (GY - 1));
      }
      // 相对高程归一化：只保留图内高低起伏，不宣称为真实米数栅格
      {
        let mn = 1e9, mx = -1e9;
        for (let i = 0; i < grid.elev.length; i++) {
          if (grid.elev[i] < mn) mn = grid.elev[i];
          if (grid.elev[i] > mx) mx = grid.elev[i];
        }
        const span = Math.max(0.001, mx - mn);
        for (let i = 0; i < grid.elev.length; i++) grid.elev[i] = (grid.elev[i] - mn) / span;
      }

      // 相对坡度指数 0–65（用于教学对比，不是实测坡度角）
      for (let j = 0; j < GY; j++) {
        for (let i = 0; i < GX; i++) {
          const i0 = Math.max(0, i - 1), i1 = Math.min(GX - 1, i + 1);
          const j0 = Math.max(0, j - 1), j1 = Math.min(GY - 1, j + 1);
          const dx = (grid.elev[j * GX + i1] - grid.elev[j * GX + i0]) / ((i1 - i0) / GX);
          const dy = (grid.elev[j1 * GX + i] - grid.elev[j0 * GX + i]) / ((j1 - j0) / GY);
          grid.slope[j * GX + i] = U.clamp(Math.atan(Math.hypot(dx, dy) * 0.55) * 180 / Math.PI, 0, 60);

          // 山体阴影（西北光照），让示意地形有立体感
          const hx = -(grid.elev[j * GX + i1] - grid.elev[j * GX + i0]) * 11.0;
          const hy = -(grid.elev[j1 * GX + i] - grid.elev[j0 * GX + i]) * 11.0;
          const nl = Math.hypot(hx, hy, 1);
          grid.hshade[j * GX + i] = U.clamp((hx * -0.62 + hy * -0.62 + 0.66) / nl, -1, 1);
        }
      }
      // 用中位数标定指数，让默认阈值 18 在示意地形上有区分度
      {
        const raw = Array.from(grid.slope).slice().sort((a, b) => a - b);
        const med = raw[Math.floor(raw.length * 0.52)] || 18;
        const k2 = 18 / Math.max(0.001, med * 2.1);
        for (let i = 0; i < grid.slope.length; i++) grid.slope[i] = U.clamp(grid.slope[i] * k2, 0, 65);
      }

      const segDist = (px, py, a, b) => {
        const dx = b[0] - a[0], dy = b[1] - a[1];
        const L2 = dx * dx + dy * dy || 1e-9;
        const t = U.clamp(((px - a[0]) * dx + (py - a[1]) * dy) / L2, 0, 1);
        return Math.hypot(px - (a[0] + t * dx), py - (a[1] + t * dy));
      };
      const polyDist = (px, py, poly) => {
        let d = 9;
        for (let k = 0; k < poly.length - 1; k++) d = Math.min(d, segDist(px, py, poly[k], poly[k + 1]));
        return d;
      };
      for (let j = 0; j < GY; j++) {
        for (let i = 0; i < GX; i++) {
          const u = i / (GX - 1), v = j / (GY - 1);
          let bestD = Math.min(polyDist(u, v, QIJIANG), polyDist(u, v, XIJIANG));
          for (const br of TRIBUTARIES) bestD = Math.min(bestD, polyDist(u, v, br));
          grid.riverD[j * GX + i] = bestD;
        }
      }
      grid.qijiang = QIJIANG;
      grid.xijiang = XIJIANG;
      grid.tributaries = TRIBUTARIES;
    };
    buildGrid();

    /* ---- 选址规则：缓坡 + 近河缓冲区 + 避让统一城区掩膜 ---- */
    const siteScore = (i, j) => {
      const k = j * GX + i;
      const sOK = grid.slope[k] <= slopeMax;
      const rOK = grid.riverD[k] <= bufferR;
      const u = i / (GX - 1), v = j / (GY - 1);
      const lOK = !inUrban(u, v);
      const score = (sOK ? 0.35 : 0) + (rOK ? 0.35 : 0) + (lOK ? 0.30 : 0);
      return { ok: sOK && rOK && lOK, sOK, rOK, lOK, score };
    };

    const mapPath = (poly, mx, my, mw, mh) => poly.map(([u, v]) => ({ x: mx + u * mw, y: my + v * mh }));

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

      /* =========================================================
         ① 底图：示意 DEM 色带 + 山体阴影 + 水系底图 + 道路 + 统一城区
         —— 必须先画底图，后面的专题层才能覆盖在它上面
         ========================================================= */
      c.save();
      c.beginPath();
      c.rect(mx, my, mw, mh);
      c.clip();

      for (let j = 0; j < GY; j++) {
        for (let i = 0; i < GX; i++) {
          const k = j * GX + i;
          const e = U.clamp(grid.elev[k], 0, 1);
          // 低地青绿 → 中段淡黄绿 → 高地暖米色（与左上角相对高程色标方向一致）
          let col;
          if (e < 0.5) col = U.mix('#a7cfc4', '#cfd8b6', e / 0.5);
          else col = U.mix('#cfd8b6', '#ead8b4', (e - 0.5) / 0.5);
          const hs = grid.hshade[k];
          if (hs > 0.02) col = U.mix(col, '#ffffff', hs * 0.30);
          else if (hs < -0.02) col = U.mix(col, '#173042', (-hs) * 0.30);
          c.fillStyle = col;
          c.fillRect(mx + i * cellW, my + j * cellH, cellW + 0.6, cellH + 0.6);
        }
      }

      // 东侧伶仃洋（浅蓝水域）
      const seaG = c.createLinearGradient(mx + mw * 0.88, my, mx + mw, my + mh * 0.4);
      seaG.addColorStop(0, '#96c8d8');
      seaG.addColorStop(1, '#82b9d0');
      c.fillStyle = seaG;
      c.fillRect(mx + mw * 0.88, my, mw * 0.12 + 0.6, mh + 0.6);

      // 西江干流、岐江与支流：底图上先画浅水色，打开“水系”后再叠加缓冲与亮色
      U.smoothLine(c, mapPath(grid.xijiang, mx, my, mw, mh), 'rgba(104,174,201,.95)', Math.max(8, mw * 0.022));
      U.smoothLine(c, mapPath(grid.xijiang, mx, my, mw, mh), 'rgba(180,225,236,.65)', Math.max(2, mw * 0.006));
      U.smoothLine(c, mapPath(grid.qijiang, mx, my, mw, mh), 'rgba(104,174,201,.96)', Math.max(2.2, mw * 0.006));
      for (const br of grid.tributaries) {
        U.smoothLine(c, mapPath(br, mx, my, mw, mh), 'rgba(120,186,207,.86)', Math.max(1.4, mw * 0.0032));
      }

      // 主干道路：深色外衬 + 浅色路面，避免在浅底图上消失
      const roads = [
        [[0, 0.34], [1, 0.30]],
        [[0.28, 0], [0.34, 1]]
      ];
      c.save();
      c.lineCap = 'round';
      for (const line of roads) {
        c.beginPath();
        c.moveTo(mx + line[0][0] * mw, my + line[0][1] * mh);
        c.lineTo(mx + line[1][0] * mw, my + line[1][1] * mh);
        c.strokeStyle = 'rgba(30,41,59,.55)';
        c.lineWidth = Math.max(5, mw * 0.014);
        c.stroke();
        c.strokeStyle = 'rgba(255,255,255,.96)';
        c.lineWidth = Math.max(2.6, mw * 0.008);
        c.stroke();
      }
      c.restore();

      // 统一城区/城镇底图色块：坐标、形状与土地覆盖和选址判定完全一致
      for (const a of URBAN_AREAS) {
        c.save();
        c.beginPath();
        ell(c, mx + a.u * mw, my + a.v * mh, a.rx * mw, a.ry * mh, 0, 0, Math.PI * 2);
        c.fillStyle = 'rgba(224,232,240,.92)';
        c.fill();
        c.strokeStyle = 'rgba(51,65,85,.68)';
        c.lineWidth = 1;
        c.stroke();
        c.restore();
      }
      c.restore(); // 底图裁剪结束

      /* =========================================================
         ② 专题图层：全部画在底图之上，并裁剪在地图区
         ========================================================= */
      c.save();
      c.beginPath();
      c.rect(mx, my, mw, mh);
      c.clip();

      // —— 坡度专题：暖橙（缓）→ 红（超过阈值的陡坡），透明度足够在浅底图上辨认 ——
      if (on.slope) {
        for (let j = 0; j < GY; j++) {
          for (let i = 0; i < GX; i++) {
            const k = j * GX + i;
            const s = grid.slope[k];
            if (s < 3) continue;
            const steep = s > slopeMax;
            const a = U.clamp((s - 3) / Math.max(1, slopeMax - 3), 0, 1);
            const col = steep ? '#dc2626' : U.mix('#fdba74', '#f97316', a);
            c.fillStyle = U.rgba(col, steep ? 0.74 : 0.30 + a * 0.30);
            c.fillRect(mx + i * cellW, my + j * cellH, cellW + 0.6, cellH + 0.6);
          }
        }
        // 超过阈值的边界再描一遍深红线，阈值改变时肉眼可见
        c.save();
        c.strokeStyle = 'rgba(127,29,29,.58)';
        c.lineWidth = 0.85;
        for (let j = 0; j < GY - 1; j++) {
          for (let i = 0; i < GX - 1; i++) {
            const k = j * GX + i;
            if ((grid.slope[k] > slopeMax) !== (grid.slope[k + 1] > slopeMax)) {
              c.beginPath();
              c.moveTo(mx + i * cellW, my + j * cellH);
              c.lineTo(mx + i * cellW, my + (j + 1) * cellH);
              c.stroke();
            }
            if ((grid.slope[k] > slopeMax) !== (grid.slope[k + GX] > slopeMax)) {
              c.beginPath();
              c.moveTo(mx + i * cellW, my + j * cellH);
              c.lineTo(mx + (i + 1) * cellW, my + j * cellH);
              c.stroke();
            }
          }
        }
        c.restore();
      }

      // —— 土地覆盖专题：林地（绿）、耕地/其他（黄褐）、建设用地（紫，和统一城区掩膜一致） ——
      if (on.land) {
        for (let j = 0; j < GY; j++) {
          for (let i = 0; i < GX; i++) {
            const u = i / (GX - 1), v = j / (GY - 1);
            if (u >= 0.88) continue;                       // 海面不涂陆地分类
            if (grid.riverD[j * GX + i] < 0.004) continue; // 留出河道
            let col = null;
            if (inUrban(u, v)) col = 'rgba(109,40,217,.66)';          // 建设用地
            else {
              const n = U.fbm(u * 8 + 5, v * 8 + 3, 2);
              col = n > 0.03 ? 'rgba(22,163,74,.58)' : 'rgba(202,138,4,.42)';
            }
            c.fillStyle = col;
            c.fillRect(mx + i * cellW, my + j * cellH, cellW + 0.6, cellH + 0.6);
          }
        }
        // 给统一城区掩膜描边，表明“建设用地”和底图城区是同一范围
        c.save();
        c.strokeStyle = 'rgba(46,16,101,.78)';
        c.lineWidth = 1.2;
        for (const a of URBAN_AREAS) {
          c.beginPath();
          ell(c, mx + a.u * mw, my + a.v * mh, a.rx * mw, a.ry * mh, 0, 0, Math.PI * 2);
          c.stroke();
        }
        c.restore();
      }

      // —— 水系专题：河道缓冲区 + 亮蓝河网 + 顺坡流向箭头 ——
      if (on.river) {
        for (let j = 0; j < GY; j++) {
          for (let i = 0; i < GX; i++) {
            const k = j * GX + i;
            const d = grid.riverD[k];
            if (d > bufferR * 1.8) continue;
            const near = d <= bufferR;
            c.fillStyle = U.rgba('#0284c7', near ? 0.42 : 0.16);
            c.fillRect(mx + i * cellW, my + j * cellH, cellW + 0.6, cellH + 0.6);
          }
        }
        c.save();
        c.lineCap = 'round';
        for (const poly of [grid.xijiang, grid.qijiang, ...grid.tributaries]) {
          const pts = mapPath(poly, mx, my, mw, mh);
          U.smoothLine(c, pts, 'rgba(224,242,254,.82)', Math.max(4, mw * 0.011));
          U.smoothLine(c, pts, 'rgba(3,105,161,.96)', Math.max(2.2, mw * 0.0055));
        }
        c.restore();

        // 顺坡流路：水从高处往低处走（只在打开水系图层时出现）
        c.save();
        c.strokeStyle = 'rgba(3,105,161,.78)';
        c.fillStyle = 'rgba(3,105,161,.86)';
        c.lineWidth = 1.15;
        for (let j = 3; j < GY - 3; j += 6) {
          for (let i = 3; i < GX - 3; i += 6) {
            const ex = grid.elev[j * GX + i + 1] - grid.elev[j * GX + i - 1];
            const ey = grid.elev[(j + 1) * GX + i] - grid.elev[(j - 1) * GX + i];
            const g = Math.hypot(ex, ey);
            if (g < 0.006) continue;
            const len = 9 + U.clamp(g * 24, 0, 8);
            const ang = Math.atan2(-ey, -ex);
            const cxp = mx + (i + 0.5) * cellW;
            const cyp = my + (j + 0.5) * cellH;
            c.beginPath();
            c.moveTo(cxp - Math.cos(ang) * len * 0.5, cyp - Math.sin(ang) * len * 0.5);
            c.lineTo(cxp + Math.cos(ang) * len * 0.5, cyp + Math.sin(ang) * len * 0.5);
            c.stroke();
            c.beginPath();
            c.moveTo(cxp + Math.cos(ang) * len * 0.5, cyp + Math.sin(ang) * len * 0.5);
            c.lineTo(cxp + Math.cos(ang) * len * 0.5 - Math.cos(ang - 0.5) * 4.4,
                     cyp + Math.sin(ang) * len * 0.5 - Math.sin(ang - 0.5) * 4.4);
            c.lineTo(cxp + Math.cos(ang) * len * 0.5 - Math.cos(ang + 0.5) * 4.4,
                     cyp + Math.sin(ang) * len * 0.5 - Math.sin(ang + 0.5) * 4.4);
            c.closePath();
            c.fill();
          }
        }
        c.restore();
      }

      // —— 叠加结果：满足三条件的栅格用高亮金色画出，再标记最靠近河道的候选坝址 ——
      if (on.result) {
        let bi = -1, bj = -1, bs = -1;
        for (let j = 0; j < GY; j++) {
          for (let i = 0; i < GX; i++) {
            const r = siteScore(i, j);
            if (!r.ok) continue;
            c.fillStyle = 'rgba(250,204,21,.94)';
            c.fillRect(mx + i * cellW, my + j * cellH, cellW + 0.7, cellH + 0.7);
            const s = 1 - grid.riverD[j * GX + i];
            if (s > bs) { bs = s; bi = i; bj = j; }
          }
        }
        if (bi >= 0) {
          const bx = mx + (bi + 0.5) * cellW, by = my + (bj + 0.5) * cellH;
          c.save();
          c.strokeStyle = '#1f2937';
          c.lineWidth = 4.5;
          c.beginPath(); c.arc(bx, by, 10.5, 0, U.TAU); c.stroke();
          c.strokeStyle = '#fde047';
          c.lineWidth = 2.4;
          c.shadowColor = 'rgba(120,72,0,.7)';
          c.shadowBlur = 5;
          c.beginPath(); c.arc(bx, by, 10.5, 0, U.TAU); c.stroke();
          c.restore();
          c.save();
          c.fillStyle = '#fef08a';
          c.strokeStyle = '#1f2937';
          c.lineWidth = 2;
          c.beginPath(); c.arc(bx, by, 3.4, 0, U.TAU); c.fill(); c.stroke();
          c.restore();

          c.save();
          c.font = '700 10px "PingFang SC","Microsoft YaHei",system-ui,sans-serif';
          const label = '推荐坝址';
          const tw = c.measureText(label).width + 14;
          let tx = U.clamp(bx, mx + tw / 2 + 4, mx + mw - tw / 2 - 4);
          let ty = by - 23;
          if (ty - 10 < my) ty = by + 23;
          U.roundRect(c, tx - tw / 2, ty - 9.5, tw, 19, 6);
          c.fillStyle = 'rgba(10,16,28,.92)';
          c.fill();
          c.strokeStyle = '#fde047';
          c.lineWidth = 1.1;
          c.stroke();
          c.restore();
          U.text(c, label, tx, ty + 0.5, { size: 10, align: 'center', weight: 700, color: '#fef08a' });
        }
      }
      c.restore(); // 专题图层裁剪结束

      /* ---- 地名：亮色字 + 深色描边，在浅底图与专题层上都可读 ---- */
      const PLACES = [
        { u: 0.68, v: 0.66, name: '五桂山 531m', color: '#ffe08a', up: true, dx: 7, dy: -8, align: 'left' },
        { u: 0.60, v: 0.545, name: '大尖山 390m', color: '#ffe08a', up: true, dx: 7, dy: -6, align: 'left' },
        { u: 0.63, v: 0.80, name: '铁炉山 300m', color: '#ffe08a', up: true, dx: 7, dy: -4, align: 'left' },
        { u: URBAN_AREAS[0].u, v: URBAN_AREAS[0].v, name: '石岐城区', color: '#ffffff', up: false, dx: -5, dy: 16, align: 'right' },
        { u: URBAN_AREAS[1].u, v: URBAN_AREAS[1].v, name: '小榄', color: '#ffffff', up: false, dx: 0, dy: 16, align: 'center' },
        { u: 0.47, v: 0.37, name: '岐江', color: '#7dd3fc', up: false, dx: 5, dy: 12, align: 'left' },
        { u: 0.07, v: 0.55, name: '西江', color: '#7dd3fc', up: false, dx: 0, dy: 15, align: 'center' },
        { u: 0.94, v: 0.42, name: '伶仃洋', color: '#7dd3fc', up: false, dx: -4, dy: -10, align: 'right' }
      ];
      const placeFont = `${wide ? 10.3 : 9.8}px "PingFang SC","Microsoft YaHei",system-ui,sans-serif`;
      for (const pl of PLACES) {
        const px = mx + pl.u * mw, py = my + pl.v * mh;
        // 点位加一圈暗描边
        c.save();
        c.beginPath();
        c.arc(px, py, pl.up ? 3.0 : 2.3, 0, Math.PI * 2);
        c.fillStyle = pl.color;
        c.fill();
        c.strokeStyle = 'rgba(8,16,30,.95)';
        c.lineWidth = 1.4;
        c.stroke();
        c.restore();

        const tx = U.clamp(px + pl.dx, mx + 8, mx + mw - 8);
        const ty = U.clamp(py + pl.dy, my + 12, my + mh - 12);
        c.save();
        c.font = `${pl.up ? 700 : 600} ${placeFont}`;
        c.textAlign = pl.align;
        c.textBaseline = 'middle';
        c.lineJoin = 'round';
        c.strokeStyle = 'rgba(8,16,30,.94)';
        c.lineWidth = 3.4;
        c.strokeText(pl.name, tx, ty);
        c.fillStyle = pl.color;
        c.fillText(pl.name, tx, ty);
        c.restore();
      }

      /* ---- 相对高程色标（示意） ---- */
      {
        const lx = mx + 8, lh = 62;
        // 手机图幅窄：色标放左下，避免与左上角的推荐坝址标记/标签互相遮挡
        const ly = mw < 520 ? my + mh - lh - 44 : my + 8;
        const gr = c.createLinearGradient(0, ly, 0, ly + lh);
        gr.addColorStop(0, '#ead8b4');
        gr.addColorStop(0.5, '#cfd8b6');
        gr.addColorStop(1, '#a7cfc4');
        c.save();
        c.fillStyle = gr;
        c.fillRect(lx, ly, 8, lh);
        c.strokeStyle = 'rgba(15,23,42,.75)';
        c.lineWidth = 1;
        c.strokeRect(lx, ly, 8, lh);
        c.restore();
        const halo = (txt, x, y) => {
          c.save();
          c.font = '600 8.6px "PingFang SC","Microsoft YaHei",system-ui,sans-serif';
          c.textBaseline = 'middle';
          c.lineJoin = 'round';
          c.strokeStyle = 'rgba(8,16,30,.92)';
          c.lineWidth = 3;
          c.strokeText(txt, x, y);
          c.fillStyle = '#f8fafc';
          c.fillText(txt, x, y);
          c.restore();
        };
        halo('高', lx + 12, ly + 5);
        halo('低', lx + 12, ly + lh - 5);
        halo('相对高程', lx, ly + lh + 13);
        halo('（示意）', lx, ly + lh + 25);
      }

      /* ---- 空状态提示：最后盖在地名之上，提示卡文字必须完整可读 ---- */
      if (!on.slope && !on.river && !on.land && !on.result) {
        const cw2 = Math.min(320, mw - 48);
        const cxx = mx + (mw - cw2) / 2, cyy = my + mh / 2 - 40;
        c.save();
        U.roundRect(c, cxx, cyy, cw2, 80, 12);
        c.fillStyle = 'rgba(6,14,26,.975)';
        c.fill();
        c.strokeStyle = U.rgba(accent, 0.62);
        c.lineWidth = 1.2;
        c.stroke();
        c.restore();
        U.text(c, '先打开一个图层', mx + mw / 2, cyy + 30, {
          size: 13.5, weight: 700, align: 'center', color: '#eaf2ff'
        });
        U.text(c, '点下方 ① 坡度 / ② 水系 / ③ 土地覆盖，逐层叠加', mx + mw / 2, cyy + 54, {
          size: wide ? 10 : 9.4, align: 'center', color: 'rgba(190,212,240,.94)'
        });
      }

      c.save();
      c.strokeStyle = 'rgba(140,175,220,.38)';
      c.lineWidth = 1;
      c.strokeRect(mx, my, mw, mh);
      c.restore();

      /* ---- 点击格点：深色浮窗（在底图和多层叠加之上仍然可读） ---- */
      if (selected) {
        const sx = mx + (selected.i + 0.5) * cellW;
        const sy = my + (selected.j + 0.5) * cellH;
        const r = siteScore(selected.i, selected.j);
        c.save();
        c.strokeStyle = accent;
        c.lineWidth = 1.8;
        c.strokeRect(mx + selected.i * cellW - 1, my + selected.j * cellH - 1, cellW + 2, cellH + 2);
        c.restore();
        const txt = r.ok ? '✔ 适合建水库' : '✘ 不适合';
        const sub = r.ok ? '缓坡 · 近河缓冲带 · 非城区' : (!r.sOK ? '相对坡度过大' : !r.rOK ? '离河流太远' : '占用城区');
        const bw = Math.min(190, w - 20);
        const bx = U.clamp(sx + 12, 8, w - bw - 8);
        const by = U.clamp(sy - 46, my, my + mh - 46);
        c.save();
        U.roundRect(c, bx, by, bw, 42, 8);
        c.fillStyle = 'rgba(10,16,28,.96)';
        c.fill();
        c.strokeStyle = r.ok ? 'rgba(74,222,128,.72)' : 'rgba(251,113,133,.7)';
        c.lineWidth = 1.2;
        c.stroke();
        c.restore();
        U.text(c, txt, bx + 10, by + 15, { size: 10.5, weight: 700, color: r.ok ? '#86efac' : '#fda4af' });
        U.text(c, sub, bx + 10, by + 30, { size: 9, color: 'rgba(196,214,242,.9)' });
      }

      /* ---- 顶部标题与图层状态 ---- */
      const chips = [
        { key: 'slope', label: '坡度' },
        { key: 'river', label: '水系' },
        { key: 'land', label: '土地覆盖' },
        { key: 'result', label: '叠加结果' }
      ];
      let cx0 = 16;
      U.text(c, 'GIS 图层叠加 · 示意 DEM', 16, 20, { size: 12, weight: 700, color: '#e8f0ff' });
      U.text(c, '示意 DEM · 相对坡度（非实测）｜ 逐层打开看适宜区收敛', 16, 36, {
        size: 9.3, color: 'rgba(170,192,225,.88)'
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

      /* ---- 右侧规则说明（宽屏） ---- */
      if (wide) {
        const px0 = w - padR + 12;
        const pw = padR - 26;
        let yy = 64;
        U.text(c, '选址规则（示意）', px0, yy, { size: 10.5, weight: 700, color: 'rgba(210,225,250,.92)' });
        yy += 22;
        const rules = [
          { t: `相对坡度 ≤ ${slopeMax}`, d: '缓坡优先，工程量小' },
          { t: `距河缓冲 ≤ ${(bufferR * 100).toFixed(0)}（相对）`, d: '近河带，汇水条件好' },
          { t: '避让城区/城镇', d: '减少淹没与搬迁' }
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
        U.text(c, '叠加逻辑（AND）', px0, yy, { size: 10.5, weight: 700, color: 'rgba(210,225,250,.9)' });
        yy += 20;
        U.text(c, '坡度 ∧ 水系 ∧ 土地', px0, yy, { size: 9.5, color: 'rgba(255,209,102,.9)', family: 'ui-monospace, monospace' });
        yy += 16;
        U.text(c, '三个条件同时满足才为真', px0, yy, { size: 8.8, color: 'rgba(150,172,210,.75)' });
        yy += 30;
        U.text(c, '示意 DEM / 相对坡度指数', px0, yy, { size: 9, color: 'rgba(125,211,252,.88)', weight: 600 });
        yy += 17;
        U.text(c, '非实测栅格，仅用于教学演示', px0, yy, { size: 8.8, color: 'rgba(150,172,210,.8)' });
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
        i: U.clamp(Math.floor(((x - padL) / mw) * GX), 0, GX - 1),
        j: U.clamp(Math.floor(((y - padT) / mh) * GY), 0, GY - 1)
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
              window.GEO.toast(r.ok ? '该格适合建水库' : '该格不适合：' + (!r.sOK ? '相对坡度过大' : !r.rOK ? '离河流太远' : '占用城区'));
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
      label: '相对坡度阈值', min: 5, max: 40, step: 1, value: slopeMax,
      format: (v) => '≤ ' + v, accent,
      onInput: (v) => { slopeMax = v; }
    });
    const sBuf = U.slider({
      label: '示意河流缓冲范围', min: 0.02, max: 0.16, step: 0.01, value: bufferR,
      format: (v) => (v * 100).toFixed(0) + ' 相对单位', accent,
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
      { key: 'area', label: '适宜区占比（示意）' },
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
      { label: '坡度（缓→橙，陡→红）', color: '#f97316' },
      { label: '水系缓冲/流向', color: '#0ea5e9' },
      { label: '建设用地（城区）', color: '#7c3aed' },
      { label: '植被', color: '#16a34a' },
      { label: '耕地/其他', color: '#ca8a04' },
      { label: '适宜区', color: '#facc15' }
    ]));

    shell.append(U.el('div', 'model-note',
      'GIS 的核心能力是对空间数据做叠加与查询。本模型用“示意 DEM”和相对坡度指数演示水库选址的图层叠加（AND 求交）：' +
      '缓坡优先、贴近河流缓冲带、避让统一城区/城镇掩膜。坡度数值是教学示意，不是实测坡度角；地名旁高程仅作位置提示，' +
      '不作为测量依据。现实中水库选址还要考虑地质、移民、生态等更多图层与权重。'));

    return { destroy() { clearInterval(iv); stage.destroy(); } };
  };
})(window.GEO);
