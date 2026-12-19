/* =========================================================
   模型 01 · 太阳系与天体系统
   ========================================================= */
(function (G) {
  'use strict';
  const U = G.util;

  // 行星数据（半径 km，轨道半长轴 AU，公转周期 年，自转周期 天）
  const PLANETS = [
    { name: '水星', en: 'Mercury', a: 0.387, P: 0.241, r: 2440, color: '#b9b2a8', ring: false, moons: 0, temp: '167 ℃', note: '离太阳最近，昼夜温差最大' },
    { name: '金星', en: 'Venus', a: 0.723, P: 0.615, r: 6052, color: '#e8c98a', ring: false, moons: 0, temp: '464 ℃', note: '浓厚 CO₂ 大气产生强温室效应' },
    { name: '地球', en: 'Earth', a: 1.0, P: 1.0, r: 6371, color: '#4aa3e0', ring: false, moons: 1, temp: '15 ℃', note: '目前已知唯一存在生命的行星' },
    { name: '火星', en: 'Mars', a: 1.524, P: 1.881, r: 3390, color: '#d9704a', ring: false, moons: 2, temp: '-63 ℃', note: '有稀薄大气与极冠，表面多氧化铁' },
    { name: '木星', en: 'Jupiter', a: 5.203, P: 11.86, r: 69911, color: '#d9a066', ring: false, moons: 95, temp: '-110 ℃', note: '质量最大的行星，大红斑是巨型风暴' },
    { name: '土星', en: 'Saturn', a: 9.537, P: 29.46, r: 58232, color: '#e3cf9a', ring: true, sizeK: 0.90, moons: 146, temp: '-140 ℃', note: '光环由冰粒与岩石碎块组成' },
    { name: '天王星', en: 'Uranus', a: 19.19, P: 84.01, r: 25362, color: '#8fd8dc', ring: false, moons: 28, temp: '-195 ℃', note: '自转轴几乎躺倒，四季极端' },
    { name: '海王星', en: 'Neptune', a: 30.07, P: 164.8, r: 24622, color: '#5878d8', ring: false, moons: 16, temp: '-200 ℃', note: '风速可达 2000 km/h，太阳系最强风' }
  ];

  G.models_impl = G.models_impl || {};

  /* 行星贴图集：4 列 × 3 行，每格 384×192，顺序与 PLANETS 一致 */
  const ATLAS_COLS = 4, ATLAS_CW = 384, ATLAS_CH = 192;
  const ATLAS_INDEX = [1, 2, 3, 4, 5, 6, 7, 8];   // 水星…海王星（0 号是太阳）
  let atlasImg = null;
  (function loadAtlas() {
    const im = new Image();
    im.onload = () => { atlasImg = im; };
    im.src = 'assets/img/planets.jpg';
  })();

  /** 画一个有贴图的球体 */
  const drawTexturedBall = (c, x, y, r, cell, spin, lightDX, lightDY, fallbackColor) => {
    if (!atlasImg || r < 2.2) {
      const g = c.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
      g.addColorStop(0, U.mix(fallbackColor, '#ffffff', 0.55));
      g.addColorStop(0.55, fallbackColor);
      g.addColorStop(1, U.mix(fallbackColor, '#000000', 0.55));
      c.fillStyle = g;
      c.beginPath(); c.arc(x, y, r, 0, U.TAU); c.fill();
      return;
    }
    const sx = (cell % ATLAS_COLS) * ATLAS_CW;
    const sy = Math.floor(cell / ATLAS_COLS) * ATLAS_CH;
    const tw = r * 4, th = r * 2;

    c.save();
    c.beginPath(); c.arc(x, y, r, 0, U.TAU); c.clip();
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = 'high';
    const ox = -(((spin % 1) + 1) % 1) * tw;
    c.drawImage(atlasImg, sx, sy, ATLAS_CW, ATLAS_CH, x - r + ox, y - r, tw, th);
    c.drawImage(atlasImg, sx, sy, ATLAS_CW, ATLAS_CH, x - r + ox + tw, y - r, tw, th);

    const g = c.createRadialGradient(
      x + lightDX * r * 0.45, y + lightDY * r * 0.45, r * 0.06,
      x, y, r * 1.18
    );
    g.addColorStop(0, 'rgba(255,255,255,.22)');
    g.addColorStop(0.45, 'rgba(255,255,255,.02)');
    g.addColorStop(0.72, 'rgba(0,0,0,.30)');
    g.addColorStop(1, 'rgba(0,0,0,.86)');
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
    c.restore();

    c.save();
    c.globalAlpha = 0.35;
    c.strokeStyle = U.rgba(fallbackColor, 0.9);
    c.lineWidth = Math.max(0.6, r * 0.045);
    c.beginPath(); c.arc(x, y, r, 0, U.TAU); c.stroke();
    c.restore();
  };


  G.models_impl['solar-system'] = function (root, ctxInfo) {
    const accent = ctxInfo.accent;
    const { box, shell } = U.stageShell(root, {
      accent,
      hint: '拖动旋转视角 · 双指/滑块缩放',
      dragHint: window.innerWidth > 780 ? '拖动旋转视角 · 双击重置' : '',
      hintRight: '天体大小为示意 · 距离可切换'
    });

    const INITIAL_VIEW = { rot: -0.42, tilt: 0.62, zoom: 1.15 };
    let rot = INITIAL_VIEW.rot;        // 视角旋转
    let tilt = INITIAL_VIEW.tilt;      // 视角俯仰（弧度，0=俯视）
    let zoom = INITIAL_VIEW.zoom;
    let speed = 1;          // 时间倍速
    let showOrbit = true;
    let showLabel = true;
    let distReal = false;
    let follow = -1;        // 跟随行星序号
    let elapsed = 0;        // 模拟时间（年）
    let selected = 2;

    /* ---- 布局：太阳在中心 ---- */
    // 紧凑模式：真正按 log(1+a/a水星) 压缩，保持单调且内行星不被太阳光晕吞没。
    // 真实距离模式：直接按轨道半长轴 a 线性映射（海王星 = R），不额外加偏移。
    const A_INNER = PLANETS[0].a;
    const A_OUTER = PLANETS[PLANETS.length - 1].a;
    const LOG_DEN = Math.log1p(A_OUTER / A_INNER);
    const orbitRadius = (a, R, real = false) => {
      if (real) return R * (a / A_OUTER);
      return R * Math.log1p(a / A_INNER) / LOG_DEN;
    };
    // 窄屏把轨道整体上移并略缩小，左上预览与底部信息卡各有独立空间。
    const layoutFor = (w, h) => {
      const compact = w < 560;
      return {
        compact,
        R: Math.min(w, h) * (compact ? 0.30 : 0.345),
        cx: w * 0.5,
        cy: h * (compact ? 0.395 : 0.5)
      };
    };

    const project = (x, y, z, w, h, cam) => {
      // 相机绕 z 轴旋转 rot，再绕 x 轴倾斜 tilt
      const cx = x * Math.cos(rot) - y * Math.sin(rot);
      const cy = x * Math.sin(rot) + y * Math.cos(rot);
      const sy = cy * Math.cos(tilt) - z * Math.sin(tilt);
      const depth = cy * Math.sin(tilt) + z * Math.cos(tilt);
      const fov = Math.min(w, h) * 0.95 * zoom;
      const persp = fov / (fov + depth * 0.9);
      return {
        x: (cam.cx ?? w / 2) + cx * persp,
        y: (cam.cy ?? h / 2) + sy * persp,
        depth,
        scale: persp
      };
    };

    /* ---- 绘制 ---- */
    let lastT = null;
    const draw = (c, w, h, t) => {
      // stage 传入的是秒；用真实经过时间，避免倍速随 60/120/144Hz 刷新率漂移。
      const dt = lastT == null ? 0 : Math.min(0.25, Math.max(0, t - lastT));
      lastT = t;
      elapsed += dt * speed * 0.12;

      c.clearRect(0, 0, w, h);
      // 深空背景
      const bg = c.createRadialGradient(w * 0.5, h * 0.5, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.8);
      bg.addColorStop(0, 'rgba(16,24,48,.95)');
      bg.addColorStop(0.55, 'rgba(9,14,29,.98)');
      bg.addColorStop(1, '#05080f');
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);

      // 背景星点（固定分布）
      if (!draw._stars) {
        const rnd = U.seedRandom(9);
        draw._stars = Array.from({ length: 160 }, () => ({ x: rnd(), y: rnd(), r: 0.3 + rnd() * 0.9, a: 0.15 + rnd() * 0.5 }));
      }
      for (const s of draw._stars) {
        c.globalAlpha = s.a;
        c.fillStyle = '#dce9ff';
        c.beginPath(); c.arc(s.x * w, s.y * h, s.r, 0, U.TAU); c.fill();
      }
      c.globalAlpha = 1;

      const layout = layoutFor(w, h);
      const R = layout.R;
      const camBase = { w, h, cx: layout.cx, cy: layout.cy };

      // 计算所有行星位置
      const pos = PLANETS.map((p, i) => {
        const ang = (elapsed / p.P) * U.TAU + i * 1.7;
        const r = orbitRadius(p.a, R, distReal ? 1 : 0);
        return { p, i, ang, r, x: Math.cos(ang) * r, y: Math.sin(ang) * r, z: 0 };
      });

      // 轨道
      if (showOrbit) {
        for (const o of pos) {
          const steps = 90;
          c.beginPath();
          for (let k = 0; k <= steps; k++) {
            const a = (k / steps) * U.TAU;
            const q = project(Math.cos(a) * o.r, Math.sin(a) * o.r, 0, w, h, camBase);
            if (k === 0) c.moveTo(q.x, q.y); else c.lineTo(q.x, q.y);
          }
          const isSel = o.i === selected;
          c.strokeStyle = isSel ? U.rgba(o.p.color, 0.6) : 'rgba(140,175,235,.16)';
          c.lineWidth = isSel ? 1.6 : 1;
          c.stroke();
        }
      }

      // 按深度排序（远的先画）
      const sorted = pos.slice().sort((a, b) => project(a.x, a.y, 0, w, h, camBase).depth - project(b.x, b.y, 0, w, h, camBase).depth);

      // 太阳
      const sun = project(0, 0, 0, w, h, camBase);
      const sunR = Math.max(11, Math.min(w, h) * 0.048) * sun.scale;
      const glow = c.createRadialGradient(sun.x, sun.y, 0, sun.x, sun.y, sunR * 6.5);
      glow.addColorStop(0, 'rgba(255,226,150,.95)');
      glow.addColorStop(0.18, 'rgba(255,180,60,.55)');
      glow.addColorStop(0.45, 'rgba(255,140,30,.16)');
      glow.addColorStop(1, 'rgba(255,120,20,0)');
      c.fillStyle = glow;
      c.beginPath(); c.arc(sun.x, sun.y, sunR * 6.5, 0, U.TAU); c.fill();

      drawTexturedBall(c, sun.x, sun.y, sunR, 0, elapsed * 0.05, 0, 0, '#ffb547');
      // 叠加暖色辉光，保持"燃烧"感
      c.save();
      c.globalCompositeOperation = 'lighter';
      const core = c.createRadialGradient(sun.x, sun.y, 0, sun.x, sun.y, sunR * 1.15);
      core.addColorStop(0, 'rgba(255,246,214,.55)');
      core.addColorStop(0.55, 'rgba(255,196,90,.22)');
      core.addColorStop(1, 'rgba(255,150,40,0)');
      c.fillStyle = core;
      c.beginPath(); c.arc(sun.x, sun.y, sunR * 1.15, 0, U.TAU); c.fill();
      c.restore();

      const placedLabels = [];
      if (showLabel) {
        U.text(c, '太阳', sun.x, sun.y + sunR + 13, { size: 11.5, color: 'rgba(255,214,120,.9)', align: 'center', weight: 600, shadow: 6 });
        placedLabels.push({ x: sun.x - 16, y: sun.y + sunR + 1, w: 32, h: 18 });
      }

      // 行星
      const minR = 2.8;
      for (const o of sorted) {
        const pr = project(o.x, o.y, 0, w, h, camBase);
        const trueR = Math.pow(o.p.r / 6371, 0.32) * (o.p.sizeK || 1) * Math.min(w, h) * 0.0152;
        // 与相邻轨道的间距约束：半径不超过间距的 46%，彻底避免穿模
        const rHere = orbitRadius(o.p.a, R, distReal ? 1 : 0);
        let gapMin = 1e9;
        for (const q of PLANETS) {
          if (q === o.p) continue;
          const rq = orbitRadius(q.a, R, distReal ? 1 : 0);
          const g = Math.abs(rq - rHere);
          if (g > 0.5 && g < gapMin) gapMin = g;
        }
        const capR = gapMin < 1e8 ? gapMin * 0.46 : 1e9;
        const rr = Math.min(Math.max(minR, trueR * pr.scale), Math.max(minR, capR));

        // 朝向太阳的方向 + 自转相位
        const sdx = sun.x - pr.x, sdy = sun.y - pr.y;
        const sl = Math.hypot(sdx, sdy) || 1;
        const spin = elapsed * (0.045 + o.i * 0.011) + o.i * 0.17;
        drawTexturedBall(c, pr.x, pr.y, rr, ATLAS_INDEX[o.i], spin, sdx / sl, sdy / sl, o.p.color);

        // 土星环
        if (o.p.ring && rr > 3) {
          c.save();
          c.translate(pr.x, pr.y);
          c.rotate(-0.36 + rot * 0.25);
          c.strokeStyle = U.rgba('#e8d9b0', 0.75);
          c.lineWidth = Math.max(1, rr * 0.28);
          c.beginPath(); c.ellipse(0, 0, rr * 1.95, rr * 0.52, 0, 0, U.TAU); c.stroke();
          c.strokeStyle = U.rgba('#f5e9c8', 0.4);
          c.lineWidth = Math.max(1, rr * 0.14);
          c.beginPath(); c.ellipse(0, 0, rr * 2.35, rr * 0.64, 0, 0, U.TAU); c.stroke();
          c.restore();
        }

        // 选中环
        if (o.i === selected) {
          c.strokeStyle = U.rgba(o.p.color, 0.9);
          c.lineWidth = 1.4;
          c.setLineDash([3, 4]);
          c.beginPath(); c.arc(pr.x, pr.y, rr + 6, 0, U.TAU); c.stroke();
          c.setLineDash([]);
        }

        if (showLabel) {
          const fs = w < 560 ? 10 : 11.5;
          // 标签沿"远离太阳"的方向放置，内行星自动散开
          const dxs = pr.x - sun.x, dys = pr.y - sun.y;
          const dl = Math.hypot(dxs, dys) || 1;
          const off = rr + 15;
          const lx = pr.x + (dxs / dl) * off;
          const ly = pr.y + (dys / dl) * off + 4;
          // 碰撞避让：估算文字框，和已放置的标签重叠则跳过
          const tw2 = o.p.name.length * fs * 1.02;
          const lbox = { x: lx - tw2 / 2, y: ly - fs, w: tw2, h: fs * 1.5 };
          let clash = false;
          for (const b of placedLabels) {
            if (lbox.x < b.x + b.w && lbox.x + lbox.w > b.x &&
                lbox.y < b.y + b.h && lbox.y + lbox.h > b.y) { clash = true; break; }
          }
          // 只跳过这一颗行星的标签，绝不中断整帧绘制。
          if (clash) continue;
          placedLabels.push(lbox);
          c.save();
          c.globalAlpha = 0.95;
          U.text(c, o.p.name, lx, ly, {
            size: fs, align: 'center', weight: o.i === selected ? 700 : 500,
            color: o.i === selected ? '#ffffff' : 'rgba(200,218,248,.78)', shadow: 6
          });
          c.restore();
        }
      }

      // 选中行星放大预览（左上角）
      if (!layout.compact) {
        const pv = PLANETS[selected];
        const compact = layout.compact;
        const px0 = compact ? 40 : 74, py0 = compact ? 64 : 92, pr0 = compact ? 22 : 38;
        // 底光
        const halo = c.createRadialGradient(px0, py0, pr0 * 0.8, px0, py0, pr0 * 2.1);
        halo.addColorStop(0, U.rgba(pv.color, 0.28));
        halo.addColorStop(1, U.rgba(pv.color, 0));
        c.fillStyle = halo;
        c.beginPath(); c.arc(px0, py0, pr0 * 2.1, 0, U.TAU); c.fill();

        drawTexturedBall(c, px0, py0, pr0, ATLAS_INDEX[selected], elapsed * 0.14, -0.55, -0.55, pv.color);
        U.text(c, pv.name, px0, py0 + pr0 + (compact ? 15 : 18), {
          size: compact ? 11.5 : 12, align: 'center', color: '#fff', weight: 700, shadow: 6
        });
        U.text(c, pv.en, px0, py0 + pr0 + (compact ? 28 : 33), {
          size: 9, align: 'center', color: 'rgba(160,185,220,.8)'
        });
      }

      // 右上角：视角与缩放
      {
        const deg = Math.round(Math.abs(tilt) * 180 / Math.PI);
        const txt = `视角 ${deg}° · ${Math.round(zoom * 100)}% · ${distReal ? '真实线性' : '对数压缩'}`;
        const tw = 176;
        const hudX = layout.compact ? 14 : w - tw - 16;
        const hudY = layout.compact ? 6 : 44;
        c.save();
        U.roundRect(c, hudX, hudY, tw, 20, 6);
        c.fillStyle = 'rgba(8,16,30,.72)';
        c.fill();
        c.strokeStyle = 'rgba(143,212,255,.28)';
        c.lineWidth = 1;
        c.stroke();
        c.restore();
        if (distReal) {
          U.text(c, '真实线性比例：内行星贴近太阳，可能被光晕遮挡', w - 24, 72, {
            size: 8.4, align: 'right', color: 'rgba(255,200,120,.75)'
          });
        }
        U.text(c, txt, hudX + tw - 8, hudY + 10, {
          size: 9.2, align: 'right', color: 'rgba(170,215,250,.9)',
          weight: 600, family: 'ui-monospace, monospace'
        });
      }

      // 左下角信息
      const p = PLANETS[selected];
      const compact = layout.compact;
      const padX = compact ? 14 : 16, padY = compact ? 12 : 16;
      const infoH = compact ? 90 : 96;
      const infoY = h - padY - infoH;
      const bw = compact ? Math.min(240, w - 28) : Math.min(228, w * 0.56);
      const bodyFS = compact ? 10.4 : 11;
      c.save();
      U.roundRect(c, padX, infoY, bw, infoH, 12);
      c.fillStyle = 'rgba(10,17,34,.82)';
      c.fill();
      c.strokeStyle = U.rgba(p.color, 0.45);
      c.lineWidth = 1;
      c.stroke();
      c.restore();
      U.text(c, p.name + '  ' + p.en, padX + 14, infoY + 22, { size: compact ? 13 : 13.5, weight: 700, color: '#fff' });
      U.text(c, `轨道半径 ${p.a} AU ｜ 公转 ${p.P < 1 ? (p.P * 365).toFixed(0) + ' 天' : p.P.toFixed(1) + ' 年'}`, padX + 14, infoY + 44, { size: bodyFS, color: 'rgba(190,208,238,.78)' });
      U.text(c, `平均半径 ${p.r.toLocaleString()} km ｜ 平均温度 ${p.temp}`, padX + 14, infoY + 63, { size: bodyFS, color: 'rgba(190,208,238,.78)' });
      U.text(c, p.note, padX + 14, infoY + 82, { size: compact ? 10.2 : 10.5, color: U.rgba(p.color, 0.95), weight: 500 });

      // 右上：年数
      U.text(c, `模拟时间 ${elapsed.toFixed(2)} 年`, compact ? w - 12 : w - 18, compact ? 16 : 26, {
        size: compact ? 11 : 12, align: 'right', color: 'rgba(160,190,230,.75)', family: 'ui-monospace, monospace'
      });
    };

    /* ---- 交互 ---- */
    let dragging = false;
    const ptrs = new Map();
    let pinchDist = 0;
    let sZoomRef = null;
    const ptrDist = () => {
      const a = Array.from(ptrs.values());
      if (a.length < 2) return 0;
      return Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
    };
    const stage = U.stage(box, draw, {
      pointer: true,
      onPointer: (type, x, y, e, dx, dy) => {
        const pid = e && e.pointerId != null ? e.pointerId : 'mouse';
        if (type === 'down') {
          ptrs.set(pid, { x, y });
          if (ptrs.size >= 2) { pinchDist = ptrDist(); dragging = false; return; }
          const hit = hitTest(x, y);
          if (hit != null) { selected = hit; }
          else dragging = true;
        } else if (type === 'drag') {
          if (ptrs.has(pid)) ptrs.set(pid, { x, y });
          // 双指缩放
          if (ptrs.size >= 2) {
            const d = ptrDist();
            if (pinchDist > 0 && d > 0) {
              zoom = U.clamp(zoom * (d / pinchDist), 0.45, 4.0);
              sZoomRef && sZoomRef.set(zoom);
            }
            pinchDist = d;
            return;
          }
          if (dragging) {
            rot -= dx * 0.008;
            tilt = U.clamp(tilt - dy * 0.006, -1.45, 1.45);
          }
        } else if (type === 'up') {
          ptrs.delete(pid);
          if (ptrs.size < 2) pinchDist = 0;
          dragging = false;
        } else if (type === 'move') {
          const hit = hitTest(x, y);
          box.style.cursor = hit != null ? 'pointer' : (dragging ? 'grabbing' : 'grab');
        }
      }
    });

    const hitTest = (mx, my) => {
      const w = stage.width, h = stage.height;
      const layout = layoutFor(w, h);
      const R = layout.R;
      const camBase = { w, h, cx: layout.cx, cy: layout.cy };
      for (let i = 0; i < PLANETS.length; i++) {
        const p = PLANETS[i];
        const ang = (elapsed / p.P) * U.TAU + i * 1.7;
        const r = orbitRadius(p.a, R, distReal ? 1 : 0);
        const q = project(Math.cos(ang) * r, Math.sin(ang) * r, 0, w, h, camBase);
        const rr = Math.max(2.8, Math.pow(p.r / 6371, 0.32) * Math.min(w, h) * 0.0152 * q.scale);
        if (Math.hypot(mx - q.x, my - q.y) < Math.max(14, rr + 9)) return i;
      }
      return null;
    };

    box.addEventListener('wheel', (e) => {
      if (!e.ctrlKey && !e.metaKey) {
        const d = e.deltaMode === 1 ? e.deltaY * 16
                : e.deltaMode === 2 ? e.deltaY * window.innerHeight
                : e.deltaY;
        window.scrollBy(0, d);
        return;
      }
      e.preventDefault();
      zoom = U.clamp(zoom * (e.deltaY > 0 ? 0.92 : 1.08), 0.45, 4.0);
      sZoomRef && sZoomRef.set(zoom);
    }, { passive: false });

    /* ---- 控制区 ---- */
    const ctrls = U.el('div', 'controls');
    const sp = U.slider({
      label: '时间流速', min: 0, max: 4, step: 0.1, value: 1,
      format: (v) => v.toFixed(1) + ' ×', accent,
      onInput: (v) => { speed = v; }
    });
    const sel = U.segmented({
      label: '聚焦行星', accent,
      options: PLANETS.map((p) => ({ label: p.name })),
      value: selected,
      onChange: (i) => { selected = i; }
    });
    const tgOrbit = U.toggle({
      label: '显示轨道', value: true, accent,
      onChange: (v) => { showOrbit = v; }
    });
    const tgLabel = U.toggle({
      label: '显示名称', value: true, accent,
      onChange: (v) => { showLabel = v; }
    });

    const sZoom = U.slider({
      label: '缩放', min: 0.45, max: 4, step: 0.01, value: zoom,
      format: (v) => Math.round(v * 100) + '%', accent,
      onInput: (v) => { zoom = v; }
    });
    sZoomRef = sZoom;

    const resetViewState = () => {
      rot = INITIAL_VIEW.rot; tilt = INITIAL_VIEW.tilt; zoom = INITIAL_VIEW.zoom;
      sZoom.set(zoom);
    };
    box.addEventListener('dblclick', (e) => { e.preventDefault(); resetViewState(); });

    const viewRow = U.el('div', 'ctrl');
    viewRow.append(U.el('div', 'ctrl-label', '<span>视角</span>'));
    const vrow = U.el('div', 'btn-row');
    const resetView = U.el('button', 'filter-btn', '⌖ 重置视角');
    resetView.type = 'button';
    resetView.addEventListener('click', resetViewState);
    const topView = U.el('button', 'filter-btn', '俯视');
    topView.type = 'button';
    topView.addEventListener('click', () => { tilt = 0.06; });
    const sideView = U.el('button', 'filter-btn', '侧视');
    sideView.type = 'button';
    sideView.addEventListener('click', () => { tilt = 1.42; });
    vrow.append(resetView, topView, sideView);
    viewRow.append(vrow);

    const tgDist = U.toggle({
      label: '真实距离比例', value: false, accent,
      onChange: (v) => { distReal = v; }
    });

    ctrls.append(sp.el, sZoom.el, viewRow, sel.el, tgOrbit.el, tgLabel.el, tgDist.el);
    shell.append(ctrls);

    const ro = U.readouts([
      { key: 'now', label: '模拟时间' },
      { key: 'p', label: '当前行星' },
      { key: 'au', label: '轨道半径' },
      { key: 'period', label: '公转周期' }
    ]);
    shell.append(ro.el);

    const refresh = () => {
      const p = PLANETS[selected];
      ro.set('now', elapsed.toFixed(2), '年');
      ro.set('p', p.name);
      ro.set('au', p.a, 'AU');
      ro.set('period', p.P < 1 ? (p.P * 365).toFixed(0) : p.P.toFixed(1), p.P < 1 ? '天' : '年');
      sel.select(selected);
    };
    refresh();
    const iv = setInterval(refresh, 400);

    shell.append(U.legend([
      { label: '行星轨道（对数压缩）', color: '#6c86b8' },
      { label: '当前选中', color: accent },
      { label: '行星大小按半径 0.32 次方缩放', color: '#d9a066' }
    ]));

    return {
      destroy() {
        clearInterval(iv);
        stage.destroy();
      }
    };
  };
})(window.GEO);







