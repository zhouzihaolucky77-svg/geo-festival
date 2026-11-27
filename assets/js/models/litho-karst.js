/* =========================================================
   模型 09 · 喀斯特地貌演化
   时间滑块驱动：溶沟 → 漏斗 → 落水洞 → 溶洞 → 峰林
   ========================================================= */
(function (G) {
  'use strict';
  const U = G.util;

  const STAGES = [
    { t: 0, name: '初期 · 溶沟石芽', desc: '地表水沿石灰岩裂隙下渗，溶蚀出细小的溶沟与石芽。' },
    { t: 0.22, name: '发育 · 溶蚀漏斗', desc: '裂隙扩大形成溶蚀漏斗，地表水开始集中下渗。' },
    { t: 0.45, name: '成熟 · 落水洞与溶洞', desc: '漏斗底部出现落水洞，地下水沿层面溶蚀形成地下溶洞。' },
    { t: 0.72, name: '鼎盛 · 峰丛峰林', desc: '溶洞坍塌、地表被分割，残留的石峰连成峰丛或孤立成峰林。' },
    { t: 0.95, name: '晚期 · 残丘与溶蚀平原', desc: '石峰被进一步溶蚀降低，形成残丘与宽广的溶蚀平原。' }
  ];

  G.models_impl = G.models_impl || {};

  G.models_impl['karst'] = function (root, ctxInfo) {
    const accent = ctxInfo.accent;
    const { box, shell } = U.stageShell(root, {
      accent,
      hint: '拖动时间轴，观察地表与地下的同步演化',
      hintRight: '时间已加速百万倍'
    });

    let prog = 0.45;         // 0-1 演化进度
    let playing = false;
    let rain = 0.6;          // 降水强度
    let showCave = true;
    let showRain = true;
    let drops = [];
    let lastT = 0;
    let playBtn = null;   // 在控制区创建后赋值，避免绘制时未定义

    const stageName = (p) => {
      let best = STAGES[0];
      for (const s of STAGES) if (p >= s.t - 0.02) best = s;
      return best;
    };

    /* ---- 地表高程函数（随 prog 演化） ---- */
    // 峰林：若干石峰，随演化逐渐"长高"再降低、变孤立
    const surfaceAt = (x, p, seed = 0) => {
      // base 平原高度
      let y = 0.72;
      // 石峰群
      const peaks = [
        { c: 0.18, h: 0.42, w: 0.055 },
        { c: 0.30, h: 0.55, w: 0.045 },
        { c: 0.41, h: 0.34, w: 0.06 },
        { c: 0.54, h: 0.48, w: 0.05 },
        { c: 0.66, h: 0.62, w: 0.042 },
        { c: 0.78, h: 0.38, w: 0.055 },
        { c: 0.90, h: 0.5, w: 0.048 }
      ];
      // 演化阶段：早期整体高（台地），中期抬升出峰，晚期降低孤立
      const plateau = 1 - U.smooth(U.clamp(p / 0.45, 0, 1));       // 台地残余量
      const peakGrow = U.smooth(U.clamp((p - 0.15) / 0.5, 0, 1));
      const decay = U.smooth(U.clamp((p - 0.75) / 0.25, 0, 1));

      y -= plateau * 0.10;
      for (const pk of peaks) {
        const dx = (x - pk.c) / pk.w;
        const g = Math.exp(-dx * dx * 1.5);
        y -= g * pk.h * 0.78 * (peakGrow * (1 - decay * 0.45));
      }
      // 溶沟（早期细密沟槽）
      const gully = Math.sin(x * 90 + seed) * 0.004 * (1 - p * 0.6);
      y -= gully;
      return U.clamp(y, 0.06, 0.86);
    };

    const draw = (c, w, h, t) => {
      const dt = lastT ? Math.min(0.05, t - lastT) : 0.016;
      lastT = t;
      if (playing) {
        prog += dt * 0.09;
        if (prog > 1) { prog = 1; playing = false; playBtn.classList.remove('active'); playBtn.textContent = '▶ 播放'; }
        sProg.set(prog);
      }

      c.clearRect(0, 0, w, h);
      const bg = c.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#0a1020');
      bg.addColorStop(1, '#070c16');
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);

      const groundY0 = h * 0.52;      // 地表基准
      const bottom = h - 26;
      const sx = w / 200;             // 采样精度

      /* ---- 地下岩层 ---- */
      // 石灰岩层
      const rockGrad = c.createLinearGradient(0, groundY0, 0, bottom);
      rockGrad.addColorStop(0, '#cfc9b8');
      rockGrad.addColorStop(0.35, '#b3ab99');
      rockGrad.addColorStop(1, '#8a8375');
      c.fillStyle = rockGrad;
      c.fillRect(0, groundY0 + 20, w, bottom - groundY0 - 20);

      // 岩层纹理（水平层理）
      for (let i = 0; i < 14; i++) {
        const yy = groundY0 + 40 + i * (bottom - groundY0) / 14;
        U.line(c, 0, yy, w, yy, `rgba(80,72,62,${0.10 + (i % 3) * 0.04})`, 1);
      }

      /* ---- 地表轮廓 ---- */
      const pts = [];
      for (let i = 0; i <= 200; i++) {
        const x = i / 200;
        const yv = surfaceAt(x, prog, 0);
        pts.push({ x: x * w, y: yv * h });
      }

      // 地表以上的天空
      c.save();
      c.beginPath();
      c.moveTo(0, 0);
      pts.forEach((p) => c.lineTo(p.x, p.y));
      c.lineTo(w, 0);
      c.closePath();
      const sky = c.createLinearGradient(0, 0, 0, groundY0);
      sky.addColorStop(0, 'rgba(20,40,70,.0)');
      sky.addColorStop(1, 'rgba(30,60,90,.25)');
      c.fillStyle = sky;
      c.fill();
      c.restore();

      // 地表填充（覆盖岩层顶部）
      c.save();
      c.beginPath();
      c.moveTo(0, bottom);
      pts.forEach((p) => c.lineTo(p.x, p.y));
      c.lineTo(w, bottom);
      c.closePath();
      c.fillStyle = rockGrad;
      c.fill();
      c.restore();

      // 地表线
      U.smoothLine(c, pts, 'rgba(230,240,255,.75)', 1.6);

      /* ---- 溶蚀漏斗 / 落水洞 ---- */
      const funnels = [
        { c: 0.30, born: 0.18, w: 0.028, d: 0.16 },
        { c: 0.54, born: 0.3, w: 0.034, d: 0.22 },
        { c: 0.78, born: 0.42, w: 0.03, d: 0.18 }
      ];
      for (const f of funnels) {
        const a = U.clamp((prog - f.born) / 0.35, 0, 1);
        if (a <= 0) continue;
        const cx = f.c * w;
        const cy = surfaceAt(f.c, prog) * h;
        const fw = f.w * w * (0.4 + a * 0.8);
        const fd = f.d * h * a;
        // 漏斗
        c.save();
        c.beginPath();
        c.moveTo(cx - fw, cy);
        c.quadraticCurveTo(cx - fw * 0.4, cy + fd * 0.2, cx - fw * 0.18, cy + fd);
        c.lineTo(cx + fw * 0.18, cy + fd);
        c.quadraticCurveTo(cx + fw * 0.4, cy + fd * 0.2, cx + fw, cy);
        c.closePath();
        c.fillStyle = 'rgba(24,32,30,.92)';
        c.fill();
        c.strokeStyle = 'rgba(200,220,240,.35)';
        c.stroke();
        c.restore();

        // 落水洞（竖直井）
        if (a > 0.6) {
          const dw = fw * 0.16;
          const dd = fd * 1.6;
          c.save();
          c.fillStyle = 'rgba(12,18,20,.95)';
          c.fillRect(cx - dw, cy + fd * 0.6, dw * 2, dd);
          c.strokeStyle = 'rgba(180,205,230,.28)';
          c.strokeRect(cx - dw, cy + fd * 0.6, dw * 2, dd);
          c.restore();
        }
      }

      /* ---- 地下溶洞 ---- */
      if (showCave) {
        const caveA = U.smooth(U.clamp((prog - 0.28) / 0.45, 0, 1));
        if (caveA > 0.01) {
          const cy0 = groundY0 + (bottom - groundY0) * 0.58;
          const caveH = h * 0.085 * caveA;
          const cavePts = [];
          for (let i = 0; i <= 120; i++) {
            const u = i / 120;
            const x = u * w;
            const wob = U.fbm(u * 6, 3.7, 3) * 0.5;
            const y = cy0 + Math.sin(u * Math.PI * 2.2 + 1) * h * 0.018 + wob * h * 0.02;
            cavePts.push({ x, y });
          }
          // 洞体
          c.save();
          c.beginPath();
          c.moveTo(cavePts[0].x, cavePts[0].y);
          cavePts.forEach((p) => c.lineTo(p.x, p.y));
          for (let i = cavePts.length - 1; i >= 0; i--) {
            const p = cavePts[i];
            c.lineTo(p.x, p.y + caveH * (0.55 + 0.45 * Math.sin((i / cavePts.length) * 7)));
          }
          c.closePath();
          const cg = c.createLinearGradient(0, cy0 - caveH, 0, cy0 + caveH * 2);
          cg.addColorStop(0, 'rgba(26,34,42,.94)');
          cg.addColorStop(0.6, 'rgba(34,44,52,.97)');
          cg.addColorStop(1, 'rgba(22,30,38,.94)');
          c.fillStyle = cg;
          c.fill();
          c.strokeStyle = `rgba(120,150,180,${0.35 * caveA})`;
          c.lineWidth = 1.2;
          c.stroke();
          c.restore();

          // 钟乳石 / 石笋
          if (caveA > 0.4) {
            const n = Math.floor(6 + caveA * 8);
            for (let i = 0; i < n; i++) {
              const u = (i + 0.5) / n;
              const x = u * w;
              const yy = cy0 + Math.sin(u * Math.PI * 2.2 + 1) * h * 0.018 + caveH * 0.15;
              const lh = caveH * (0.25 + (U.noise2(i * 3.1, 1) + 1) * 0.2);
              c.save();
              c.fillStyle = 'rgba(190,205,215,.55)';
              c.beginPath();
              c.moveTo(x - 2.5, yy);
              c.lineTo(x + 2.5, yy);
              c.lineTo(x, yy + lh);
              c.closePath();
              c.fill();
              // 石笋
              c.beginPath();
              c.moveTo(x - 2.5 + (U.noise2(i, 5) * 4), yy + caveH);
              c.lineTo(x + 2.5 + (U.noise2(i, 5) * 4), yy + caveH);
              c.lineTo(x + (U.noise2(i, 5) * 4), yy + caveH - lh * 0.8);
              c.closePath();
              c.fillStyle = 'rgba(170,190,205,.45)';
              c.fill();
              c.restore();
            }
          }

          // 洞内暗河
          c.save();
          c.strokeStyle = `rgba(90,180,220,${0.5 * caveA})`;
          c.lineWidth = 3;
          const rp = cavePts.map((p) => ({ x: p.x, y: p.y + caveH * 0.92 }));
          U.smoothLine(c, rp, `rgba(90,180,220,${0.45 * caveA})`, 3);
          c.restore();
        }
      }

      /* ---- 降雨与下渗 ---- */
      if (showRain) {
        if (!drops.length) drops = Array.from({ length: 34 }, () => ({
          x: Math.random(), y: Math.random(), sp: 0.4 + Math.random() * 0.8
        }));
        for (const d of drops) {
          d.y += dt * d.sp * 1.6;
          if (d.y > 1) { d.y = -0.05; d.x = Math.random(); }
          const px = d.x * w;
          const sy0 = (d.y * 0.5) * h;
          const groundYv = surfaceAt(d.x, prog) * h;
          if (sy0 > groundYv - 6) continue;
          c.save();
          c.strokeStyle = `rgba(120,190,255,${0.18 + rain * 0.3})`;
          c.lineWidth = 1;
          c.beginPath();
          c.moveTo(px, sy0);
          c.lineTo(px - 1.4, sy0 + 7);
          c.stroke();
          c.restore();
        }
        // 下渗箭头
        if (prog > 0.1) {
          for (const f of funnels) {
            const a = U.clamp((prog - f.born) / 0.3, 0, 1);
            if (a <= 0.2) continue;
            const cx = f.c * w;
            const cy = surfaceAt(f.c, prog) * h + f.d * h * a;
            U.arrow(c, cx, cy - 6, cx, cy + 24 * a, `rgba(120,200,255,${0.5 * a})`, 1.2, 4);
          }
        }
      }

      /* ---- 标注 ---- */
      U.text(c, '喀斯特地貌发育过程', 16, 20, { size: 12, weight: 700, color: '#e8f0ff' });
      const st = stageName(prog);
      U.text(c, st.name, 16, 38, { size: 10.5, color: U.rgba(accent, 0.95), weight: 600 });
      U.text(c, st.desc, 16, 54, { size: 9.5, color: 'rgba(150,175,215,.8)' });

      // 岩性说明
      const rockLabel = '石灰岩（可溶性岩石）';
      U.text(c, rockLabel, w - 14, bottom + 14, {
        size: 9.5, align: 'right', color: 'rgba(220,225,210,.7)'
      });

      // 阶段刻度
      const barY = h - 26;
      U.line(c, 16, barY, w - 16, barY, 'rgba(140,170,220,.18)', 3);
      U.line(c, 16, barY, 16 + (w - 32) * prog, barY, U.rgba(accent, 0.85), 3);
      for (const s of STAGES) {
        const x = 16 + (w - 32) * s.t;
        c.save();
        c.fillStyle = 'rgba(150,180,225,.55)';
        c.beginPath(); c.arc(x, barY, 2.6, 0, U.TAU); c.fill();
        c.restore();
        U.text(c, s.name.split(' · ')[0], x, barY - 9, {
          size: 8, align: 'center', color: 'rgba(150,172,210,.6)'
        });
      }
      // 当前指示
      const cxNow = 16 + (w - 32) * prog;
      c.save();
      c.fillStyle = accent;
      c.shadowColor = accent; c.shadowBlur = 10;
      c.beginPath(); c.arc(cxNow, barY, 4.5, 0, U.TAU); c.fill();
      c.restore();
    };

    /* ---- 交互 ---- */
    const stage = U.stage(box, draw, {
      pointer: true,
      onPointer: (type, x, y, e, dx) => {
        if (type === 'down' || (type === 'drag' && true)) {
          // 在底部刻度条区域拖动 → 设置进度；否则在整个画布上也按 x 比例
          const barY = stage.height - 12;
          if (Math.abs(y - barY) < 24 || type === 'drag') {
            prog = U.clamp((x - 16) / (stage.width - 32), 0, 1);
            sProg.set(prog);
            playing = false;
            playBtn.classList.remove('active');
            playBtn.textContent = '▶ 播放';
          }
        }
      }
    });

    /* ---- 控制区 ---- */
    const ctrls = U.el('div', 'controls');
    const sProg = U.slider({
      label: '演化进度', min: 0, max: 1, step: 0.005, value: prog,
      format: (v) => Math.round(v * 100) + '% ｜ ' + stageName(v).name.split(' · ')[0],
      accent,
      onInput: (v) => { prog = v; playing = false; playBtn.classList.remove('active'); playBtn.textContent = '▶ 播放'; }
    });
    const sRain = U.slider({
      label: '降水强度', min: 0.1, max: 1, step: 0.05, value: rain,
      format: (v) => Math.round(v * 100) + '%', accent,
      onInput: (v) => { rain = v; }
    });
    const row = U.el('div', 'ctrl');
    row.append(U.el('div', 'ctrl-label', '<span>播放演化</span>'));
    const brow = U.el('div', 'btn-row');
    playBtn = U.el('button', 'filter-btn', '▶ 播放');
    playBtn.type = 'button';
    playBtn.addEventListener('click', () => {
      if (prog >= 1) prog = 0;
      playing = !playing;
      playBtn.textContent = playing ? '⏸ 暂停' : '▶ 播放';
      playBtn.classList.toggle('active', playing);
    });
    const resetBtn = U.el('button', 'filter-btn', '↺ 重置');
    resetBtn.type = 'button';
    resetBtn.addEventListener('click', () => {
      prog = 0; playing = false;
      sProg.set(0);
      playBtn.textContent = '▶ 播放'; playBtn.classList.remove('active');
    });
    brow.append(playBtn, resetBtn);
    row.append(brow);

    const tgCave = U.toggle({ label: '显示地下溶洞', value: true, accent, onChange: (v) => { showCave = v; } });
    const tgRain = U.toggle({ label: '显示降水与下渗', value: true, accent, onChange: (v) => { showRain = v; } });

    ctrls.append(sProg.el, row, sRain.el, tgCave.el, tgRain.el);
    shell.append(ctrls);

    shell.append(U.legend([
      { label: '石灰岩', color: '#9a9384' },
      { label: '溶洞与暗河', color: '#5ab4dc' },
      { label: '下渗水流', color: '#78c8ff' }
    ]));

    shell.append(U.el('div', 'model-note',
      '喀斯特地貌形成的两个必要条件：① 岩石具有可溶性（石灰岩、白云岩等）② 流水具有溶蚀力且不断流动。' +
      '我国喀斯特地貌以广西、贵州、云南最为典型，桂林山水、云南石林都是其代表。' +
      '注意区分：地表形态有溶沟、石芽、溶蚀漏斗、落水洞、峰丛、峰林、残丘；地下形态有溶洞、暗河、钟乳石、石笋、石柱。'));

    return { destroy() { stage.destroy(); } };
  };
})(window.GEO);



