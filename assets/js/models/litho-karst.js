/* =========================================================
   模型 11 · 喀斯特地貌（3D 剖切：地表 + 地下）
   溶蚀只做减法：岩石只会被溶掉，不会长回来
   ========================================================= */
(function (G) {
  'use strict';
  const U = G.util;

  const STAGES = [
    { t: 0.00, sur: '溶沟 · 石芽', und: '裂隙渗水', desc: '雨水沿裂隙下渗溶蚀，刻出细沟和石芽。' },
    { t: 0.22, sur: '溶蚀洼地', und: '落水洞', desc: '裂隙扩大成漏斗，地表水从这里灌进地下。' },
    { t: 0.45, sur: '峰丛', und: '溶洞 · 地下河', desc: '地下水横向溶出洞腔，串成地下河。' },
    { t: 0.72, sur: '峰林', und: '钟乳石 · 石笋', desc: '洞顶滴水沉积出钟乳石，洞底长起石笋。' },
    { t: 0.92, sur: '孤峰 · 残丘', und: '石柱 · 天窗', desc: '石峰被溶低，只剩孤峰残丘；钟乳石与石笋接成石柱。' }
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
    const drops = [];

    // 石峰的固定位置（同一根柱子位置不变，只是高度在变）
    const PILLARS = [];
    {
      let u = 0.035;
      let k = 0;
      while (u < 0.96) {
        const r = hash(k * 3 + 1);
        PILLARS.push({ u, hard: 0.30 + r * 0.70, w: 0.014 + r * 0.020 });
        u += 0.052 + hash(k * 7 + 5) * 0.062;
        k++;
      }
    }

    /* ---------------- 绘制 ---------------- */
    const draw = (c, w, h, t) => {
      c.clearRect(0, 0, w, h);

      // 背景
      const bg = c.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#0a1a2e');
      bg.addColorStop(0.6, '#0a1524');
      bg.addColorStop(1, '#060b14');
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);

      const p = prog;
      const e = U.clamp(p * p * 0.5 + p * 0.5, 0, 1);   // 溶蚀量，单调递增

      /* ---- 画布布局 ---- */
      const X0 = Math.max(96, w * 0.10);
      const X1 = w - Math.max(70, w * 0.09) - 62;
      const Y0 = Math.max(96, h * 0.22);      // 地表基准线
      const Y1 = h - 86;                      // 剖面底
      const DX = 62, DY = 30;                 // 顶面的纵深方向（右上）

      /* ---- 顶面（石板） ---- */
      const surfPlate = Y0 + 42 * e;
      const gTop = c.createLinearGradient(0, surfPlate - DY, 0, surfPlate + 8);
      gTop.addColorStop(0, '#7c8a6e');
      gTop.addColorStop(1, '#5d6a55');
      c.beginPath();
      c.moveTo(X0, surfPlate);
      c.lineTo(X1, surfPlate);
      c.lineTo(X1 + DX, surfPlate - DY);
      c.lineTo(X0 + DX, surfPlate - DY);
      c.closePath();
      c.fillStyle = gTop;
      c.fill();
      c.strokeStyle = 'rgba(20,30,26,.35)';
      c.lineWidth = 1;
      c.stroke();

      // 顶面网格
      c.save();
      c.beginPath();
      c.moveTo(X0, surfPlate); c.lineTo(X1, surfPlate); c.lineTo(X1 + DX, surfPlate - DY); c.lineTo(X0 + DX, surfPlate - DY);
      c.closePath();
      c.clip();
      c.strokeStyle = 'rgba(30,42,32,.22)';
      for (let k = 1; k < 10; k++) {
        const x = X0 + (X1 - X0) * (k / 10);
        c.beginPath(); c.moveTo(x, surfPlate); c.lineTo(x + DX, surfPlate - DY); c.stroke();
      }
      for (let k = 1; k < 4; k++) {
        const f = k / 4;
        c.beginPath();
        c.moveTo(X0 + DX * f, surfPlate - DY * f);
        c.lineTo(X1 + DX * f, surfPlate - DY * f);
        c.stroke();
      }
      c.restore();

      /* ---- 剖面（正面） ---- */
      // 地表随溶蚀整体下沉
      const sink = 42 * e;
      const surfY = Y0 + sink;

      const gRock = c.createLinearGradient(0, Y0, 0, Y1);
      gRock.addColorStop(0, '#4a5a63');
      gRock.addColorStop(0.45, '#33424e');
      gRock.addColorStop(1, '#1b2531');
      c.fillStyle = gRock;
      c.fillRect(X0, surfY, X1 - X0, Y1 - surfY);

      // 层理
      c.save();
      c.beginPath();
      c.rect(X0, surfY, X1 - X0, Y1 - surfY);
      c.clip();
      for (let k = 0; k < 7; k++) {
        const y = surfY + 26 + k * ((Y1 - surfY) / 7);
        c.beginPath();
        c.moveTo(X0, y);
        c.bezierCurveTo(X0 + (X1 - X0) * 0.3, y - 6, X0 + (X1 - X0) * 0.7, y + 6, X1, y);
        c.strokeStyle = 'rgba(150,190,225,.10)';
        c.lineWidth = 1;
        c.stroke();
      }
      c.restore();

      // 剖面描边
      c.strokeStyle = 'rgba(150,190,225,.28)';
      c.lineWidth = 1.4;
      c.beginPath();
      c.moveTo(X0, surfY); c.lineTo(X1, surfY); c.lineTo(X1, Y1); c.lineTo(X0, Y1);
      c.stroke();

      /* ---- 右侧面 ---- */
      const gSide = c.createLinearGradient(X1, Y0, X1 + DX, Y0 - DY);
      gSide.addColorStop(0, '#26323d');
      gSide.addColorStop(1, '#1a242f');
      c.beginPath();
      c.moveTo(X1, surfY);
      c.lineTo(X1 + DX, surfY - DY);
      c.lineTo(X1 + DX, Y1 - DY);
      c.lineTo(X1, Y1);
      c.closePath();
      c.fillStyle = gSide;
      c.fill();
      c.strokeStyle = 'rgba(150,190,225,.22)';
      c.stroke();

      /* ---- 地下洞腔（画在剖面上） ---- */
      const caveOpen = U.clamp((p - 0.06) / 0.94, 0, 1);
      const midX = (X0 + X1) / 2;
      const caveW = (X1 - X0) * (0.14 + 0.44 * caveOpen);
      const ceilY = Y0 + 96 + 20 * (1 - caveOpen);
      const floorY = Y0 + 128 + 86 * caveOpen;

      const cavTop = (x) => {
        const u = (x - (midX - caveW / 2)) / caveW;
        const bow = Math.sin(Math.PI * U.clamp(u, 0, 1));
        return ceilY + (1 - bow) * 46 - Math.sin(u * 7.5) * 5;
      };
      const cavBot = (x) => {
        const u = (x - (midX - caveW / 2)) / caveW;
        const bow = Math.sin(Math.PI * U.clamp(u, 0, 1));
        return floorY - (1 - bow) * 40 + Math.sin(u * 5.5) * 4;
      };

      if (caveOpen > 0.02) {
        c.save();
        c.beginPath();
        c.moveTo(midX - caveW / 2, cavTop(midX - caveW / 2));
        for (let k = 1; k <= 40; k++) {
          const x = midX - caveW / 2 + caveW * (k / 40);
          c.lineTo(x, cavTop(x));
        }
        for (let k = 40; k >= 0; k--) {
          const x = midX - caveW / 2 + caveW * (k / 40);
          c.lineTo(x, cavBot(x));
        }
        c.closePath();
        const cg = c.createLinearGradient(0, ceilY, 0, floorY + 30);
        cg.addColorStop(0, 'rgba(8,14,22,.97)');
        cg.addColorStop(1, 'rgba(5,9,15,.99)');
        c.fillStyle = cg;
        c.fill();
        c.strokeStyle = 'rgba(120,180,220,.34)';
        c.lineWidth = 1.4;
        c.stroke();

        // 裁剪到洞腔，再画钟乳石 / 石笋 / 地下河
        c.clip();

        // 地下河：贴着洞底的一条水带
        c.beginPath();
        c.moveTo(midX - caveW / 2, cavBot(midX - caveW / 2));
        for (let k = 1; k <= 24; k++) {
          const x = midX - caveW / 2 + caveW * (k / 24);
          c.lineTo(x, cavBot(x));
        }
        for (let k = 24; k >= 0; k--) {
          const x = midX - caveW / 2 + caveW * (k / 24);
          c.lineTo(x, cavBot(x) - 26 - Math.sin(k * 0.7 + t * 1.1) * 2);
        }
        c.closePath();
        const rg = c.createLinearGradient(0, floorY - 30, 0, floorY + 6);
        rg.addColorStop(0, 'rgba(70,160,220,.28)');
        rg.addColorStop(1, 'rgba(96,190,240,.66)');
        c.fillStyle = rg;
        c.fill();

        // 沉积生长：钟乳石 ↓ 石笋 ↑
        const grow = U.clamp((p - 0.24) / 0.76, 0, 1);
        const nSt = 8;
        for (let k = 0; k < nSt; k++) {
          const u = 0.10 + k * 0.112;
          const x = midX - caveW / 2 + caveW * u;
          const topY = cavTop(x), botY = cavBot(x);
          const gap = botY - topY;
          if (gap < 16) continue;
          const rs = hash(k * 5 + 2);
          const lenS = gap * 0.58 * grow * (0.55 + 0.75 * rs);
          const lenG = gap * 0.46 * grow * (0.5 + 0.85 * hash(k * 7 + 3));
          const wS = Math.max(4.5, (X1 - X0) * 0.0085) * (0.85 + 0.5 * rs);
          const merged = lenS + lenG >= gap * 0.96;

          // 钟乳石
          c.beginPath();
          c.moveTo(x - wS, topY);
          c.lineTo(x + wS, topY);
          c.lineTo(x + wS * 0.2, topY + lenS);
          c.lineTo(x - wS * 0.2, topY + lenS);
          c.closePath();
          c.fillStyle = 'rgba(216,228,240,.9)';
          c.fill();

          // 石笋
          c.beginPath();
          c.moveTo(x - wS * 0.95, botY);
          c.lineTo(x + wS * 0.95, botY);
          c.lineTo(x + wS * 0.18, botY - lenG);
          c.lineTo(x - wS * 0.18, botY - lenG);
          c.closePath();
          c.fillStyle = 'rgba(192,208,226,.86)';
          c.fill();

          if (merged) {
            c.strokeStyle = 'rgba(230,240,250,.92)';
            c.lineWidth = wS * 1.4;
            c.beginPath();
            c.moveTo(x, topY); c.lineTo(x, botY);
            c.stroke();
          }
        }
        c.restore();
      }

      /* ---- 地表石芽 / 石林 / 峰林 ---- */
      for (let k = 0; k < PILLARS.length; k++) {
        const q = PILLARS[k];
        const cx = X0 + (X1 - X0) * q.u;
        const halfW = (X1 - X0) * q.w;
        // 顶端基本留在原始地面附近（只缓慢降低），底面随地表一起被溶下去
        const topY = Y0 - 20 - 30 * q.hard - 16 * e;
        const baseY = surfY;
        const hgt = baseY - topY;
        if (hgt < 3) continue;

        // 侧面（暗）
        c.beginPath();
        c.moveTo(cx + halfW, baseY);
        c.lineTo(cx + halfW * 0.35, topY);
        c.lineTo(cx + halfW * 0.35 + DX * 0.16, topY - DY * 0.16);
        c.lineTo(cx + halfW + DX * 0.16, baseY - DY * 0.16);
        c.closePath();
        c.fillStyle = 'rgba(120,132,104,.95)';
        c.fill();

        // 正面
        const gp = c.createLinearGradient(cx - halfW, topY, cx + halfW, baseY);
        gp.addColorStop(0, '#cfd6b4');
        gp.addColorStop(1, '#8e9878');
        c.beginPath();
        c.moveTo(cx - halfW, baseY);
        c.lineTo(cx + halfW, baseY);
        c.lineTo(cx + halfW * 0.34, topY);
        c.lineTo(cx - halfW * 0.34, topY);
        c.closePath();
        c.fillStyle = gp;
        c.fill();
        c.strokeStyle = 'rgba(40,52,36,.30)';
        c.lineWidth = 0.8;
        c.stroke();

        // 顶盖
        c.beginPath();
        c.moveTo(cx - halfW * 0.34, topY);
        c.lineTo(cx + halfW * 0.34, topY);
        c.lineTo(cx + halfW * 0.34 + DX * 0.16, topY - DY * 0.16);
        c.lineTo(cx - halfW * 0.34 + DX * 0.16, topY - DY * 0.16);
        c.closePath();
        c.fillStyle = '#dfe5c6';
        c.fill();
      }

      /* ---- 雨 ---- */
      if (raining) {
        if (drops.length === 0) {
          for (let k = 0; k < 54; k++) {
            drops.push({ x: Math.random() * w, y: Math.random() * h * 0.7, v: 2.2 + Math.random() * 3, l: 9 + Math.random() * 11 });
          }
        }
        c.save();
        c.strokeStyle = 'rgba(140,200,255,.30)';
        c.lineWidth = 1.1;
        for (const d of drops) {
          d.y += d.v;
          if (d.y > surfY + 10) { d.y = -24; d.x = Math.random() * w; }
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
          const tw = text.length * fs + 14;
          c.save();
          U.roundRect(c, x - tw / 2, y - 9.5, tw, 19, 9.5);
          c.fillStyle = 'rgba(6,14,26,.78)';
          c.fill();
          c.strokeStyle = U.rgba(color, 0.55);
          c.lineWidth = 1;
          c.stroke();
          c.restore();
          U.text(c, text, x, y + 0.5, { size: fs, align: 'center', weight: 600, color: U.rgba(color, 0.96) });
        };
        const st = stageOf(p);

        pill((X0 + X1) / 2 - 60, Y0 - 52, '地上 · ' + st.sur, '#7fd08a', 10);

        if (caveOpen > 0.15) {
          pill(midX - caveW * 0.30, ceilY + 30, '钟乳石', '#e7eef8');
          pill(midX + caveW * 0.26, floorY - 22, '石笋', '#d6e2f0');
          pill(midX + caveW * 0.5 + 34, floorY + 2, '地下河', '#58b2eb');
        }
        pill(midX, Y1 - 14, '地下 · ' + st.und, '#6fb6ff', 10);
      }

      /* ---- 溶蚀量尺（只增不减） ---- */
      const bx = 20, by = 44, bh = Math.min(190, h * 0.46);
      c.save();
      U.roundRect(c, bx, by, 8, bh, 4);
      c.fillStyle = 'rgba(255,255,255,.08)';
      c.fill();
      U.roundRect(c, bx, by + bh * (1 - e), 8, bh * e, 4);
      c.fillStyle = 'rgba(255,150,90,.85)';
      c.fill();
      c.restore();
      U.text(c, '溶蚀量', bx + 18, by + 8, { size: 9, color: 'rgba(255,180,130,.9)' });
      U.text(c, Math.round(e * 100) + '%', bx + 18, by + 23, { size: 10.5, weight: 700, color: '#ffd9c2' });
      U.text(c, '只增不减', bx + 18, by + bh - 2, { size: 8.2, color: 'rgba(150,172,210,.55)' });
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
      drops.length = 0;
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
      { label: '地上：溶沟石芽 → 溶蚀洼地 → 峰丛 → 峰林 → 孤峰残丘', color: '#7fd08a' },
      { label: '地下：裂隙 → 落水洞 → 溶洞地下河 → 钟乳石石笋 → 石柱', color: '#6fb6ff' }
    ]));

    shell.append(U.el('div', 'model-note',
      '两个容易搞反的地方。第一，溶蚀只做减法：雨水溶掉的是岩石，岩石不会自己长回来，' +
      '所以左边那条「溶蚀量」只会往上涨。看着石峰"变高"是错觉——石峰本身也在降低，只是周围地面被溶得更快，' +
      '相对就突出成了石芽、石林、峰林；到最后石峰自己也被溶掉，只剩孤峰和残丘，地表接近溶蚀平原。' +
      '第二，地下的钟乳石和石笋反过来，是水里碳酸钙重新沉淀堆上去的，所以它们才是"长"出来的：' +
      '洞顶滴水往下长成钟乳石，水滴到洞底往上长成石笋，两头接上就成石柱。洞底常年流水那条是地下河，' +
      '地表水灌下去的那个竖井是落水洞。'));

    return {
      destroy() {
        cancelAnimationFrame(raf);
        stage.destroy();
      }
    };
  };
})(window.GEO);
