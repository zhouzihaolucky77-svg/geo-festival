/* =========================================================
   模型 08 · 等高线与地形（3D 地表版）
   三维地形网格 + 贴地等高线 + 剖面
   ========================================================= */
(function (G) {
  'use strict';
  const U = G.util;
  const T = G.td;

  const BASE_PEAKS = [
    { x: 0.28, y: 0.34, h: 0.92, sx: 0.20, sy: 0.22, name: '主峰' },
    { x: 0.62, y: 0.52, h: 0.68, sx: 0.17, sy: 0.15, name: '次峰' },
    { x: 0.78, y: 0.24, h: 0.52, sx: 0.13, sy: 0.14, name: '山肩' },
    { x: 0.40, y: 0.76, h: 0.34, sx: 0.16, sy: 0.12, name: '缓丘' }
  ];

  const ramp = U.ramp([
    [0.00, '#0e3a4a'],
    [0.18, '#1d6b57'],
    [0.36, '#4a8a45'],
    [0.54, '#9aa842'],
    [0.70, '#c9a24c'],
    [0.84, '#c47a4a'],
    [0.94, '#cdbfb2'],
    [1.00, '#ffffff']
  ]);

  G.models_impl = G.models_impl || {};

  G.models_impl['contour-map'] = function (root, ctxInfo) {
    const accent = ctxInfo.accent;
    const { box, shell, hintEl } = U.stageShell(root, {
      accent,
      hint: '拖动旋转地形 · Ctrl+滚轮缩放 · 点击地表读取海拔',
      dragHint: '拖动旋转 · 双击重置视角',
      hintRight: '3D 地形视图'
    });

    const cam = { yaw: 0.7, pitch: 0.58, dist: 2.85 };
    let peaks = BASE_PEAKS.map((p) => ({ ...p }));
    let selected = 0;
    let interval = 50;
    let maxH = 1200;
    let showLines = true;
    let spin = true;
    let probe = null;

    const COLS = 96, ROWS = 68;
    const SIZE = 2.0;
    const HEIGHT = 0.80;

    const height = (u, v) => {
      let h = 0.05;
      for (const p of peaks) {
        const dx = (u - p.x) / p.sx;
        const dy = (v - p.y) / p.sy;
        h += p.h * Math.exp(-(dx * dx + dy * dy) * 0.85);
      }
      h += U.fbm(u * 5.5, v * 5.5, 3) * 0.08;
      return U.clamp(h, 0, 1.15);
    };

    let grid = null;
    let faces = null;
    const rebuild = () => {
      grid = new Float32Array(COLS * ROWS);
      for (let j = 0; j < ROWS; j++) {
        for (let i = 0; i < COLS; i++) grid[j * COLS + i] = height(i / (COLS - 1), j / (ROWS - 1));
      }
      faces = T.terrainFaces(
        grid, COLS, ROWS, SIZE, HEIGHT,
        (y) => ramp(y / HEIGHT / 1.05),
        T.norm(T.v3(-0.55, 0.75, 0.45))
      );
    };
    rebuild();

    /* ---- 等高线（marching squares → 3D 贴地） ---- */
    const contourSegs = (c, w, h) => {
      const segs = [];
      const at = (i, j) => grid[j * COLS + i];
      const P3 = (i, j) => {
        const hh = at(i, j);
        return T.v3(-SIZE / 2 + (i / (COLS - 1)) * SIZE, hh * HEIGHT, -SIZE / 2 + (j / (ROWS - 1)) * SIZE);
      };
      for (let j = 0; j < ROWS - 1; j++) {
        for (let i = 0; i < COLS - 1; i++) {
          const v0 = at(i, j), v1 = at(i + 1, j), v2 = at(i + 1, j + 1), v3 = at(i, j + 1);
          let idx = 0;
          if (v0 > c) idx |= 1;
          if (v1 > c) idx |= 2;
          if (v2 > c) idx |= 4;
          if (v3 > c) idx |= 8;
          if (idx === 0 || idx === 15) continue;
          const lerpP = (a, b, va, vb) => {
            const t = (c - va) / (vb - va);
            return {
              x: U.lerp(a.x, b.x, t),
              y: c * HEIGHT,
              z: U.lerp(a.z, b.z, t)
            };
          };
          const p00 = P3(i, j), p10 = P3(i + 1, j), p11 = P3(i + 1, j + 1), p01 = P3(i, j + 1);
          const top = lerpP(p00, p10, v0, v1);
          const right = lerpP(p10, p11, v1, v2);
          const bottom = lerpP(p01, p11, v3, v2);
          const left = lerpP(p00, p01, v0, v3);
          const push = (a, b) => segs.push([a, b]);
          switch (idx) {
            case 1: case 14: push(left, top); break;
            case 2: case 13: push(top, right); break;
            case 3: case 12: push(left, right); break;
            case 4: case 11: push(right, bottom); break;
            case 5: push(left, top); push(right, bottom); break;
            case 6: case 9: push(top, bottom); break;
            case 7: case 8: push(left, bottom); break;
            case 10: push(left, bottom); push(top, right); break;
          }
        }
      }
      return segs;
    };

    let c0ctx = true;
    const draw = (c, w, h, t) => {
      const dt = 1 / 60;
      if (spin) cam.yaw += dt * 0.12;

      c.clearRect(0, 0, w, h);
      const bg = c.createRadialGradient(w * 0.5, h * 0.45, 0, w * 0.5, h * 0.45, Math.max(w, h) * 0.8);
      bg.addColorStop(0, '#0a1220');
      bg.addColorStop(1, '#03060c');
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);

      const cm = T.camera({ ...cam, target: T.v3(0, HEIGHT * 0.35, 0) });
      T.starfield(c, cm, w, h, 5, 130);

      // 海平面（半透明水面，衬托地形）
      const waterY = -0.004;
      const wq = [
        T.v3(-SIZE * 0.62, waterY, -SIZE * 0.62),
        T.v3(SIZE * 0.62, waterY, -SIZE * 0.62),
        T.v3(SIZE * 0.62, waterY, SIZE * 0.62),
        T.v3(-SIZE * 0.62, waterY, SIZE * 0.62)
      ];
      const wqP = wq.map((p) => T.project(cm, p, w, h));
      if (wqP.every((q) => q.on)) {
        c.save();
        c.beginPath();
        c.moveTo(wqP[0].x, wqP[0].y);
        for (let i = 1; i < 4; i++) c.lineTo(wqP[i].x, wqP[i].y);
        c.closePath();
        const wg = c.createRadialGradient(wqP[0].x, wqP[0].y, 0, wqP[2].x, wqP[2].y, SIZE * 60);
        wg.addColorStop(0, 'rgba(30,90,140,.55)');
        wg.addColorStop(1, 'rgba(8,26,44,.75)');
        c.fillStyle = wg;
        c.fill();
        c.strokeStyle = 'rgba(120,200,255,.18)';
        c.lineWidth = 1;
        c.stroke();
        c.restore();
      }

      // 地形
      T.drawFaces(c, cm, w, h, faces);

      // 边缘雾化（增强纵深）
      if (c0ctx) {
        const fog = c.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.18, w * 0.5, h * 0.5, Math.max(w, h) * 0.62);
        fog.addColorStop(0, 'rgba(6,10,20,0)');
        fog.addColorStop(1, 'rgba(6,10,20,.55)');
        c.fillStyle = fog;
        c.fillRect(0, 0, w, h);
      }

      // 等高线
      if (showLines) {
        const levels = [];
        for (let lv = interval; lv <= maxH; lv += interval) levels.push(lv);
        for (const lv of levels) {
          const cv = (lv / maxH) * 1.05;
          if (cv > 1.12) break;
          const segs = contourSegs(cv);
          const isIndex = lv % (interval * 5) === 0;
          c.save();
          c.strokeStyle = isIndex ? 'rgba(255,250,235,.95)' : 'rgba(255,245,225,.42)';
          c.lineWidth = isIndex ? 1.6 : 0.85;
          c.beginPath();
          for (const [a, b] of segs) {
            const qa = T.project(cm, a, w, h);
            const qb = T.project(cm, b, w, h);
            if (!qa.on || !qb.on) continue;
            c.moveTo(qa.x, qa.y);
            c.lineTo(qb.x, qb.y);
          }
          c.stroke();
          c.restore();
        }
      }

      // 峰顶标记
      for (let i = 0; i < peaks.length; i++) {
        const p = peaks[i];
        const p3 = T.v3(
          -SIZE / 2 + p.x * SIZE,
          height(p.x, p.y) * HEIGHT + 0.03,
          -SIZE / 2 + p.y * SIZE
        );
        const q = T.project(cm, p3, w, h);
        if (!q.on) continue;
        const isSel = i === selected;
        U.glowDot(c, q.x, q.y, isSel ? 4 : 2.8, isSel ? '#fff' : '#ffd98a', 10);
        U.text(c, `${p.name}·${Math.round(p.h * maxH)}m`, q.x, q.y - 12, {
          size: isSel ? 10.5 : 9, align: 'center', weight: isSel ? 700 : 500,
          color: isSel ? '#fff' : 'rgba(240,235,220,.85)', shadow: 5
        });
      }

      // 点选标高
      if (probe) {
        const p3 = T.v3(-SIZE / 2 + probe.u * SIZE, height(probe.u, probe.v) * HEIGHT + 0.02, -SIZE / 2 + probe.v * SIZE);
        const q = T.project(cm, p3, w, h);
        if (q.on) {
          c.save();
          c.strokeStyle = accent;
          c.lineWidth = 1.4;
          c.beginPath(); c.arc(q.x, q.y, 8, 0, U.TAU); c.stroke();
          c.restore();
          const hh = Math.round(height(probe.u, probe.v) * maxH);
          const bw = 92;
          c.save();
          U.roundRect(c, q.x + 10, q.y - 11, bw, 22, 6);
          c.fillStyle = 'rgba(8,16,30,.94)';
          c.fill();
          c.strokeStyle = U.rgba(accent, 0.6);
          c.stroke();
          c.restore();
          U.text(c, `${hh} m`, q.x + 10 + bw / 2, q.y, {
            size: 10, align: 'center', color: '#bff4ff', weight: 700, family: 'ui-monospace, monospace'
          });
        }
      }

      // HUD
      U.text(c, '三维地形与等高线', 16, 22, { size: 12.5, weight: 700, color: '#e8f0ff' });
      U.text(c, `等高距 ${interval} m ｜ 网格 ${COLS}×${ROWS} ｜ 最高 ${Math.round(maxH)} m`, 16, 40, {
        size: 9.5, color: 'rgba(140,168,210,.8)'
      });
      U.text(c, '拖动旋转 · Ctrl+滚轮缩放', w - 16, h - 14, {
        size: 9, align: 'right', color: 'rgba(140,168,210,.55)'
      });

      // 色标
      const lgH = Math.min(110, h * 0.28), lgW = 10;
      const lgX = w - 26, lgY = 58;
      for (let i = 0; i < lgH; i++) {
        c.fillStyle = ramp(1 - i / lgH);
        c.fillRect(lgX, lgY + i, lgW, 1);
      }
      c.strokeStyle = 'rgba(255,255,255,.22)';
      c.strokeRect(lgX, lgY, lgW, lgH);
      U.text(c, `${Math.round(maxH)}m`, lgX - 4, lgY, { size: 8, align: 'right', color: 'rgba(220,232,250,.8)' });
      U.text(c, '0', lgX - 4, lgY + lgH, { size: 8, align: 'right', color: 'rgba(220,232,250,.8)' });
    };

    /* ---- 交互 ---- */
    let dragging = false;
    const stage = U.stage(box, draw, {
      pointer: true,
      onPointer: (type, x, y, e, dx, dy) => {
        if (type === 'down') {
          dragging = true;
          // 拾取：遍历峰顶附近
          const cm = T.camera({ ...cam, target: T.v3(0, HEIGHT * 0.35, 0) });
          let hit = -1, bd = 22;
          for (let i = 0; i < peaks.length; i++) {
            const p = peaks[i];
            const p3 = T.v3(-SIZE / 2 + p.x * SIZE, height(p.x, p.y) * HEIGHT + 0.03, -SIZE / 2 + p.y * SIZE);
            const q = T.project(cm, p3, stage.width, stage.height);
            if (!q.on) continue;
            const d = Math.hypot(x - q.x, y - q.y);
            if (d < bd) { bd = d; hit = i; }
          }
          if (hit >= 0) {
            selected = hit;
            peakSeg.select(hit);
            sHeight.set(peaks[hit].h);
          } else {
            // 反投影到地面：简化为用屏幕位置估计 uv
            probe = {
              u: U.clamp((x / stage.width) * 0.9 + 0.05, 0, 1),
              v: U.clamp((y / stage.height) * 0.9 + 0.05, 0, 1)
            };
          }
        } else if (type === 'drag' && dragging) {
          cam.yaw -= dx * 0.007;
          cam.pitch = U.clamp(cam.pitch + dy * 0.005, 0.12, 1.35);
          spin = false;
          tgSpin.set(false);
        } else if (type === 'up') {
          dragging = false;
        }
      }
    });
    T.bindCameraKeys(cam, box, { min: 1.4, max: 6 });
    T.wheelZoom(cam, box, 1.8, 7);

    /* ---- 控制区 ---- */
    const ctrls = U.el('div', 'controls');
    const peakSeg = U.segmented({
      label: '选择山峰', accent,
      options: peaks.map((p) => ({ label: p.name })),
      value: 0,
      onChange: (i) => { selected = i; sHeight.set(peaks[i].h); }
    });
    const sHeight = U.slider({
      label: '所选山峰高度', min: 0.10, max: 1.30, step: 0.005, value: peaks[0].h,
      format: (v) => Math.round(v * maxH) + ' m', accent,
      onInput: (v) => { peaks[selected].h = v; rebuild(); }
    });
    const sInterval = U.slider({
      label: '等高距', min: 10, max: 200, step: 5, value: interval,
      format: (v) => v + ' m', accent,
      onInput: (v) => { interval = v; }
    });
    const sMax = U.slider({
      label: '地形最大海拔', min: 600, max: 2000, step: 10, value: maxH,
      format: (v) => v + ' m', accent,
      onInput: (v) => { maxH = v; }
    });
    const tgLine = U.toggle({ label: '显示等高线', value: true, accent, onChange: (v) => { showLines = v; } });
    const tgSpin = U.toggle({ label: '自动旋转', value: true, accent, onChange: (v) => { spin = v; } });
    ctrls.append(peakSeg.el, sHeight.el, sInterval.el, sMax.el, tgLine.el, tgSpin.el);
    shell.append(ctrls);

    const ro = U.readouts([
      { key: 'max', label: '最高海拔' },
      { key: 'int', label: '等高距' },
      { key: 'peak', label: '当前山峰' },
      { key: 'rule', label: '判读口诀' }
    ]);
    shell.append(ro.el);
    const update = () => {
      ro.set('max', Math.round(maxH), 'm');
      ro.set('int', interval, 'm');
      ro.set('peak', peaks[selected].name + ' ' + Math.round(peaks[selected].h * maxH) + 'm');
      ro.set('rule', '密陡疏缓');
    };
    update();
    const iv = setInterval(update, 400);

    shell.append(U.legend([
      { label: '计曲线（每 5 条加粗）', color: '#fffaf0' },
      { label: '首曲线', color: 'rgba(255,245,225,.45)' },
      { label: '低地 → 高地', color: '#1d6b57' }
    ]));
    shell.append(U.el('div', 'model-note',
      '三维视角下可以直观看到：等高线在陡坡处密集、在缓坡处稀疏，它们其实是"水平面与地表的交线"。' +
      '拖动地形旋转，注意观察同一个山体在不同角度下等高线的形状变化。'));

    if (hintEl) hintEl.textContent = '3D 地形 · 可旋转';
    return { destroy() { clearInterval(iv); stage.destroy(); } };
  };
})(window.GEO);


