/* =========================================================
   模型 · 地球自转（写实 3D）
   真实地表纹理 + 太阳光照 + 晨昏线 + 时区/时刻
   ========================================================= */
(function (G) {
  'use strict';
  const U = G.util;
  const T = G.td;
  const E = G.earth;

  const D2R = Math.PI / 180;

  G.models_impl = G.models_impl || {};

  G.models_impl['earth-rotation'] = function (root, ctxInfo) {
    const accent = ctxInfo.accent;
    const { box, shell } = U.stageShell(root, {
      accent,
      hint: '拖动地球换视角 · 拖时刻滑块看晨昏线怎么扫过中国',
      hintRight: '地球自转 · 3D 写实'
    });

    const cam = { yaw: U.rad(24), pitch: 0.20, dist: 3.55 };
    const R = 1;
    let hourBJT = 12.0;      // 北京时间
    let dayOfYear = 172;     // 6 月 21 日
    let playing = true;
    let speed = 1;
    let view = 'side';
    let showTerm = true;
    let showLines = true;
    let showLabel = true;
    let dragging = false;
    let lastX = 0, lastY = 0;
    let nightCache = { key: '', faces: [] };
    let lastT = 0;

    /* ---------- 天文量 ---------- */
    const decl = () => 23.44 * Math.sin((2 * Math.PI * (dayOfYear - 81)) / 365);
    const sunLon = () => {
      const h = ((hourBJT % 24) + 24) % 24;          // 24:00 按次日 00:00 处理
      const lon = 300 - 15 * h;                      // 北京时间 12:00 → 120°E
      return ((lon + 180) % 360 + 360) % 360 - 180;  // 归一化到 [-180, 180]
    };
    const sunVec = () => E.latLonToPoint(decl(), sunLon(), R);

    /* ---------- 夜半球面片（按太阳位置缓存） ---------- */
    const buildNight = (sun) => {
      const key = `${decl().toFixed(1)}|${sunLon().toFixed(1)}`;
      if (nightCache.key === key) return nightCache.faces;
      const faces = [];
      const step = 8;
      for (let lat = -90; lat < 90; lat += step) {
        for (let lon = -180; lon < 180; lon += step) {
          const cen = E.latLonToPoint(lat + step / 2, lon + step / 2, R);
          const n = T.norm(cen);
          if (T.dot(n, sun) > -0.02) continue;      // 只留夜半球
          faces.push({
            pts: [
              E.latLonToPoint(lat, lon, R * 0.999),
              E.latLonToPoint(lat, lon + step, R * 0.999),
              E.latLonToPoint(lat + step, lon + step, R * 0.999),
              E.latLonToPoint(lat + step, lon, R * 0.999)
            ],
            normal: n,
            center: cen
          });
        }
      }
      nightCache = { key, faces };
      return faces;
    };

    /* ---------- 晨昏线（90° 大圆） ---------- */
    const terminatorPoints = (sun, r) => {
      const s = T.norm(sun);
      // 构造与 s 垂直的两个基向量
      const up = Math.abs(s.y) > 0.9 ? { x: 1, y: 0, z: 0 } : { x: 0, y: 1, z: 0 };
      const e1 = T.norm(T.cross(s, up));
      const e2 = T.norm(T.cross(s, e1));
      const out = [];
      for (let a = 0; a <= 360; a += 3) {
        const rad = a * D2R;
        const p = T.add(T.mul(e1, Math.cos(rad)), T.mul(e2, Math.sin(rad)));
        const lat = Math.asin(U.clamp(p.y, -1, 1)) / D2R;
        const lon = Math.atan2(p.z, p.x) / D2R;
        out.push({ lat, lon, v: E.latLonToPoint(lat, lon, r) });
      }
      return out;
    };

    /* ---------- 标注避让 ---------- */
    const labelFont = (size, weight) => `${weight} ${size}px "PingFang SC","Microsoft YaHei",system-ui,sans-serif`;
    const overlapArea = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
      Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
    const ringOffsets = (r) => [0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
      const a = deg * D2R;
      return [Math.cos(a) * r, Math.sin(a) * r];
    });
    const paintLabels = (c, w, h, queue, reserved) => {
      const boxes = reserved.map((r) => ({ ...r }));
      for (const it of queue) {
        const size = it.size || 10;
        const weight = it.weight || 600;
        c.save();
        c.font = labelFont(size, weight);
        const bw = Math.ceil(c.measureText(it.text).width) + 12;
        c.restore();
        const bh = size + 8;
        const candidates = [
          ...(it.offsets || []),
          ...ringOffsets(30), ...ringOffsets(46), ...ringOffsets(64),
          ...ringOffsets(84), ...ringOffsets(108)
        ];
        let best = null;
        let bestScore = Infinity;
        for (const [ox, oy] of candidates) {
          const cx = U.clamp(it.ax + ox, bw / 2 + 6, w - bw / 2 - 6);
          const cy = U.clamp(it.ay + oy, bh / 2 + 6, h - bh / 2 - 6);
          const box = { x: cx - bw / 2, y: cy - bh / 2, w: bw, h: bh };
          let overlap = 0;
          for (const b of boxes) overlap += overlapArea(box, b);
          const score = overlap * 1000 + Math.hypot(cx - it.ax, cy - it.ay);
          if (score < bestScore - 1e-6) {
            bestScore = score;
            best = { cx, cy, box };
          }
        }
        boxes.push(best.box);
        const edgeX = U.clamp(it.ax, best.box.x, best.box.x + bw);
        const edgeY = U.clamp(it.ay, best.box.y, best.box.y + bh);
        if (Math.hypot(edgeX - it.ax, edgeY - it.ay) > 7) {
          U.line(c, it.ax, it.ay, edgeX, edgeY, 'rgba(205,226,250,.55)', 1);
        }
        c.save();
        U.roundRect(c, best.box.x, best.box.y, bw, bh, bh / 2);
        c.fillStyle = 'rgba(4,10,22,.84)';
        c.fill();
        c.strokeStyle = 'rgba(148,180,255,.25)';
        c.lineWidth = 1;
        c.stroke();
        c.restore();
        U.text(c, it.text, best.cx, best.cy + 0.5, {
          size, weight, color: it.color, align: 'center', baseline: 'middle'
        });
      }
    };

    /* ---------- 绘制 ---------- */
    const draw = (c, w, h, t) => {
      const wide = w > 720;
      const dt = lastT ? Math.min(0.08, (t - lastT) / 1000) : 0.016;
      lastT = t;
      if (playing) {
        hourBJT += dt * 2 * speed;             // 1 秒 ≈ 2 小时
        if (hourBJT >= 24) hourBJT -= 24;
        if (range) range.value = String(hourBJT);
      }
      if (view === 'north') { cam.pitch = 1.15; }
      else if (view === 'south') { cam.pitch = -1.15; }
      else if (!dragging && Math.abs(cam.pitch) > 1.0) { cam.pitch *= 0.96; }

      const cm = T.camera(cam);
      const sun = sunVec();
      const declV = decl();
      const labelQueue = [];
      const reserved = [];

      c.clearRect(0, 0, w, h);
      const bg = c.createRadialGradient(w * (wide ? 0.42 : 0.5), h * 0.5, 0, w * 0.5, h * 0.5, Math.max(w, h));
      bg.addColorStop(0, '#050b16');
      bg.addColorStop(1, '#01030a');
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);

      T.starfield(c, cm, w, h, 31, wide ? 190 : 100);

      /* 太阳与光 */
      const sunFar = E.latLonToPoint(U.clamp(declV, -90, 90), sunLon(), R * 2.9);
      const sp = T.project(cm, sunFar, w, h);
      const sunR = Math.max(22, Math.min(w, h) * 0.055);
      if (sp.on) {
        const g = c.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, sunR * 3.4);
        g.addColorStop(0, 'rgba(255,246,214,1)');
        g.addColorStop(0.16, 'rgba(255,226,150,.95)');
        g.addColorStop(0.42, 'rgba(255,196,96,.25)');
        g.addColorStop(1, 'rgba(255,180,80,0)');
        c.fillStyle = g;
        c.beginPath();
        c.arc(sp.x, sp.y, sunR * 3.4, 0, Math.PI * 2);
        c.fill();
        c.beginPath();
        c.arc(sp.x, sp.y, sunR, 0, Math.PI * 2);
        c.fillStyle = '#fff6d2';
        c.fill();
        // 光线
        c.save();
        c.strokeStyle = 'rgba(255,226,160,.18)';
        c.lineWidth = 1.2;
        for (let k = 0; k < 12; k++) {
          const a = (k / 12) * Math.PI * 2;
          c.beginPath();
          c.moveTo(sp.x + Math.cos(a) * sunR * 1.35, sp.y + Math.sin(a) * sunR * 1.35);
          c.lineTo(sp.x + Math.cos(a) * sunR * 2.6, sp.y + Math.sin(a) * sunR * 2.6);
          c.stroke();
        }
        c.restore();
        reserved.push({ x: sp.x - sunR * 1.05, y: sp.y - sunR * 1.05, w: sunR * 2.1, h: sunR * 2.1 });
      }

      /* 大气辉光 + 地球 */
      E.atmosphere(c, cm, w, h, R, 'rgba(96,180,255,', 1.2);
      E.drawRealistic(c, cm, w, h, R, {
        sample: wide ? 420 : 260,
        time: t,
        clouds: true,
        cloudWind: 1
      });

      /* 夜半球：晨昏线 + 球轮廓围成多边形，往夜侧那一半绕 */
      const gc = T.project(cm, { x: 0, y: 0, z: 0 }, w, h);
      const gr = T.project(cm, T.mul(T.norm(cm.right || { x: 1, y: 0, z: 0 }), R), w, h);
      const Rp = Math.hypot(gr.x - gc.x, gr.y - gc.y) || Math.min(w, h) * 0.3;
      const TAU = Math.PI * 2;
      const norm2 = (x) => { x %= TAU; if (x < 0) x += TAU; return x; };
      const arcLen = (a, b) => norm2(b - a);
      const inArc = (a, b, x) => norm2(x - a) <= arcLen(a, b);

      // 晨昏线在球面上的可见段（球体遮挡会把它切成若干段，取最长一段）
      const termSegments = () => {
        const pts = terminatorPoints(sun, R * 1.004);
        const segs = [];
        let cur = [];
        for (const q of pts) {
          const pj = T.project(cm, q.v, w, h);
          // 既要投影成功，也要在球的正面（背面会被球体挡住）
          const vm = T.norm(T.sub(cm.eye, q.v));
          const facing = T.dot(T.norm(q.v), vm) > 0.04;
          if (pj.on && facing) cur.push({ q, pj });
          else { if (cur.length) segs.push(cur); cur = []; }
        }
        if (cur.length) segs.push(cur);
        // 首尾可能同一段（绕了一圈）
        if (segs.length > 1) {
          const a = segs[0], b = segs[segs.length - 1];
          if (a.length && b.length) {
            const d = Math.hypot(a[0].pj.x - b[b.length - 1].pj.x, a[0].pj.y - b[b.length - 1].pj.y);
            if (d < 12) { segs[0] = b.concat(a); segs.pop(); }
          }
        }
        segs.sort((x, y) => y.length - x.length);
        return segs[0] || [];
      };
      const tseg = termSegments();

      // 夜半球：逐面片判断（朝相机 且 背光），不依赖全局方向
      {
        const stepLat = 6;
        let lit = 0;
        const q = [];
        for (let la = -90; la < 90; la += stepLat) {
          for (let lo = -180; lo < 180; lo += stepLat * 1.4) {
            const cen = E.latLonToPoint(la + stepLat / 2, lo + stepLat * 0.7, R);
            const n = T.norm(cen);
            if (T.dot(n, sun) >= -0.01) continue;                 // 昼
            const toEye = T.norm(T.sub(cm.eye, cen));
            if (T.dot(n, toEye) <= 0.02) continue;                // 背向相机
            const a = T.project(cm, E.latLonToPoint(la, lo, R * 0.999), w, h);
            const b = T.project(cm, E.latLonToPoint(la, lo + stepLat * 1.4, R * 0.999), w, h);
            const d = T.project(cm, E.latLonToPoint(la + stepLat, lo + stepLat * 1.4, R * 0.999), w, h);
            const e2 = T.project(cm, E.latLonToPoint(la + stepLat, lo, R * 0.999), w, h);
            if (!a.on || !b.on || !d.on || !e2.on) continue;
            q.push([a, b, d, e2]);
            lit++;
          }
        }
        c.save();
        c.beginPath();
        c.arc(gc.x, gc.y, Rp * 1.004, 0, TAU);
        c.clip();
        c.fillStyle = 'rgba(5,12,28,.60)';
        for (const f of q) {
          c.beginPath();
          c.moveTo(f[0].x, f[0].y);
          c.lineTo(f[1].x, f[1].y);
          c.lineTo(f[2].x, f[2].y);
          c.lineTo(f[3].x, f[3].y);
          c.closePath();
          c.fill();
        }
        c.restore();
        if (window.__ROT_DEBUG__) console.log('night faces', lit);
      }

      /* 高光 */
      E.specular(c, cm, w, h, R, T.norm(sun), 0.55);

      /* 纬线：赤道 / 回归线 / 极圈 */
      if (showLines) {
        const rings = [
          { lat: 0, color: 'rgba(255,236,150,.85)', label: '赤道' },
          { lat: 23.44, color: 'rgba(255,190,120,.55)', label: '北回归线' },
          { lat: -23.44, color: 'rgba(255,190,120,.55)', label: '南回归线' },
          { lat: 66.56, color: 'rgba(150,215,255,.5)', label: '北极圈' },
          { lat: -66.56, color: 'rgba(150,215,255,.5)', label: '南极圈' }
        ];
        for (const rg of rings) {
          const pts = [];
          for (let lon = -180; lon <= 180; lon += 4) pts.push(E.latLonToPoint(rg.lat, lon, R * 1.004));
          E.surfaceLine(c, cm, w, h, pts, rg.color, rg.lat === 0 ? 1.8 : 1.1);
        }
      }

      /* 晨昏线 */
      if (showTerm) {
        if (tseg.length > 2) {
          c.save();
          c.beginPath();
          c.moveTo(tseg[0].pj.x, tseg[0].pj.y);
          for (let k = 1; k < tseg.length; k++) c.lineTo(tseg[k].pj.x, tseg[k].pj.y);
          c.strokeStyle = 'rgba(255,222,130,.96)';
          c.lineWidth = 2.4;
          c.lineJoin = 'round';
          c.shadowColor = 'rgba(255,214,110,.85)';
          c.shadowBlur = 10;
          c.stroke();
          c.restore();
        }
        const tp = terminatorPoints(sun, R * 1.006);

        // 切点 P（晨昏线与纬线相切处）
        let hi = tp[0], lo = tp[0];
        for (const q of tp) {
          if (q.lat > hi.lat) hi = q;
          if (q.lat < lo.lat) lo = q;
        }
        for (const q of [hi, lo]) {
          const pv = T.project(cm, E.latLonToPoint(q.lat, q.lon, R * 1.02), w, h);
          if (!pv.on) continue;
          c.beginPath();
          c.arc(pv.x, pv.y, 4.2, 0, Math.PI * 2);
          c.fillStyle = '#ff7be5';
          c.fill();
          c.strokeStyle = 'rgba(255,255,255,.85)';
          c.lineWidth = 1.2;
          c.stroke();
          reserved.push({ x: pv.x - 8, y: pv.y - 8, w: 16, h: 16 });
          if (showLabel) {
            const vx = pv.x - gc.x, vy = pv.y - gc.y;
            const vl = Math.hypot(vx, vy) || 1;
            const ux = vx / vl, uy = vy / vl;
            labelQueue.push({
              text: 'P 点', ax: pv.x, ay: pv.y, size: 10, weight: 700, color: '#ff9df0',
              offsets: [[ux * 32 - 10, uy * 32 - 8], [ux * 42, uy * 42], [-ux * 32, -uy * 32]]
            });
          }
        }
      }

      /* 地轴 + 自转箭头 */
      {
        const np = T.project(cm, E.latLonToPoint(90, 0, R * 1.22), w, h);
        const sp2 = T.project(cm, E.latLonToPoint(-90, 0, R * 1.22), w, h);
        if (np.on && sp2.on) {
          c.save();
          c.setLineDash([5, 6]);
          c.strokeStyle = 'rgba(180,210,255,.5)';
          c.lineWidth = 1.4;
          c.beginPath();
          c.moveTo(np.x, np.y); c.lineTo(sp2.x, sp2.y);
          c.stroke();
          c.restore();
        }
      }

      // 自转方向箭头（赤道上方一段弧 + 箭头）
      {
        const a0 = 20, a1 = 110;
        const arc = [];
        for (let a = a0; a <= a1; a += 4) arc.push(T.project(cm, E.latLonToPoint(12, a, R * 1.05), w, h));
        const vis = arc.filter((q) => q.on);
        if (vis.length > 4) {
          c.save();
          c.strokeStyle = 'rgba(120,240,220,.9)';
          c.lineWidth = 2.4;
          c.beginPath();
          c.moveTo(vis[0].x, vis[0].y);
          for (let k = 1; k < vis.length; k++) c.lineTo(vis[k].x, vis[k].y);
          c.stroke();
          const e0 = vis[vis.length - 1], e1 = vis[vis.length - 2];
          const ang = Math.atan2(e0.y - e1.y, e0.x - e1.x);
          c.translate(e0.x, e0.y);
          c.rotate(ang);
          c.fillStyle = 'rgba(120,240,220,.95)';
          c.beginPath();
          c.moveTo(10, 0); c.lineTo(-6, 6); c.lineTo(-6, -6);
          c.closePath();
          c.fill();
          c.restore();
          reserved.push({ x: e0.x - 12, y: e0.y - 12, w: 24, h: 24 });
          if (showLabel) {
            const vx = e0.x - gc.x, vy = e0.y - gc.y;
            const vl = Math.hypot(vx, vy) || 1;
            const ux = vx / vl, uy = vy / vl;
            labelQueue.push({
              text: '自转方向：自西向东', ax: e0.x, ay: e0.y, size: 9.5, weight: 600, color: '#8cf5df',
              offsets: [[ux * 48, uy * 48], [ux * 62, uy * 62 - 14], [ux * 62, uy * 62 + 14], [0, 52], [0, -52]]
            });
          }
        }
      }

      /* 直射点 */
      {
        const q = T.project(cm, E.latLonToPoint(declV, sunLon(), R * 1.01), w, h);
        if (q.on) {
          c.beginPath();
          c.arc(q.x, q.y, 5, 0, Math.PI * 2);
          c.fillStyle = 'rgba(255,225,120,.95)';
          c.fill();
          reserved.push({ x: q.x - 8, y: q.y - 8, w: 16, h: 16 });
          if (showLabel) {
            let vx = q.x - gc.x, vy = q.y - gc.y;
            if (Math.hypot(vx, vy) < 8) { vx = 1; vy = -0.5; }
            const vl = Math.hypot(vx, vy) || 1;
            const ux = vx / vl, uy = vy / vl;
            labelQueue.push({
              text: '直射点', ax: q.x, ay: q.y, size: 9.5, weight: 700, color: '#ffe68c',
              offsets: [[ux * 34, uy * 34], [ux * 48, uy * 48], [28, -24], [28, 24], [-28, -24]]
            });
          }
        }
      }

      /* 纬度标签 */
      if (showLabel && showLines) {
        const labs = [[0, '赤道', '#ffe8a0'], [23.44, '北回归线', '#ffd2a0'], [-23.44, '南回归线', '#ffd2a0']];
        for (const [la, name, color] of labs) {
          const q = T.project(cm, E.latLonToPoint(la, -60, R * 1.01), w, h);
          if (!q.on) continue;
          const vx = q.x - gc.x, vy = q.y - gc.y;
          const vl = Math.hypot(vx, vy) || 1;
          const ux = vx / vl, uy = vy / vl;
          labelQueue.push({
            text: name, ax: q.x, ay: q.y, size: 9.3, weight: 600, color,
            offsets: [[ux * 34, uy * 34], [ux * 48, uy * 48], [ux * 34 - 18, uy * 34 - 16],
              [ux * 34 + 18, uy * 34 + 16], [-34, 0], [34, 0]]
          });
        }
      }
      paintLabels(c, w, h, labelQueue, reserved);
    };

    /* ---------- 交互 ---------- */
    const stage = U.stage(box, draw, {
      pointer: true,
      onPointer: (type, x, y, e, dx, dy) => {
        if (type === 'down') { dragging = true; lastX = x; lastY = y; }
        else if (type === 'drag' && dragging) {
          cam.yaw -= dx * 0.008;
          cam.pitch = U.clamp(cam.pitch + dy * 0.006, -1.3, 1.3);
          view = 'side';
          viewSeg.select(0);
          lastX = x; lastY = y;
        } else if (type === 'up') { dragging = false; }
      }
    });

    /* ---------- 控制区 ---------- */
    const ctrls = U.el('div', 'controls');

    const hrow = U.el('div', 'ctrl');
    hrow.append(U.el('div', 'ctrl-label', '<span>北京时间</span>'));
    const hInner = U.el('div', 'btn-row');
    const range = U.el('input');
    range.type = 'range';
    range.min = '0'; range.max = '24'; range.step = '0.05'; range.value = String(hourBJT);
    range.style.flex = '1';
    range.addEventListener('input', () => {
      hourBJT = Number(range.value);
      playing = false;
      playBtn.textContent = '▶ 播放';
    });
    const clock = U.el('span', 'num', '');
    const nb = U.el('div', 'num-box');
    nb.append(clock);
    hInner.append(range, nb);
    hrow.append(hInner);

    const row = U.el('div', 'ctrl');
    row.append(U.el('div', 'ctrl-label', '<span>视图</span>'));
    const brow = U.el('div', 'btn-row');

    const playBtn = U.el('button', 'filter-btn', '⏸ 暂停');
    playBtn.type = 'button';
    playBtn.addEventListener('click', () => {
      playing = !playing;
      playBtn.textContent = playing ? '⏸ 暂停' : '▶ 播放';
    });

    const viewSeg = U.segmented({
      label: '', accent,
      options: [{ label: '侧视' }, { label: '北极俯视' }, { label: '南极俯视' }],
      value: 0,
      onChange: (i) => {
        view = ['side', 'north', 'south'][i];
        if (view === 'north') { cam.pitch = 1.15; cam.yaw = -1.57; }
        else if (view === 'south') { cam.pitch = -1.15; cam.yaw = -1.57; }
        else { cam.pitch = 0.20; cam.yaw = U.rad(24); }
      }
    });

    const tgTerm = U.toggle({
      label: '晨昏线', value: true, accent,
      onChange: (v) => { showTerm = v; }
    });
    const tgLine = U.toggle({
      label: '回归线/极圈', value: true, accent,
      onChange: (v) => { showLines = v; }
    });
    const tgLab = U.toggle({
      label: '文字标注', value: true, accent,
      onChange: (v) => { showLabel = v; }
    });

    brow.append(playBtn);
    row.append(brow);
    ctrls.append(hrow, row, viewSeg.el, tgTerm.el, tgLine.el, tgLab.el);
    shell.append(ctrls);

    /* ---------- 读数 ---------- */
    const ro = U.readouts([
      { key: 'clock', label: '北京时间' },
      { key: 'sub', label: '太阳直射点' },
      { key: 'term', label: '晨昏线与纬线切点' },
      { key: 'polar', label: '极昼范围' }
    ]);
    shell.append(ro.el);

    const update = () => {
      const hh = Math.floor(hourBJT) % 24;
      const mm = Math.floor((hourBJT - Math.floor(hourBJT)) * 60);
      ro.set('clock', `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`);
      clock.textContent = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
      const d = decl();
      const sl = sunLon();
      const lonTxt = Math.abs(sl) < 0.5 ? '0°' : (sl > 0 ? `${sl.toFixed(1)}°E` : `${(-sl).toFixed(1)}°W`);
      ro.set('sub', `${d >= 0 ? d.toFixed(1) + '°N' : (-d).toFixed(1) + '°S'} · ${lonTxt}`);
      const t = 90 - Math.abs(d);
      ro.set('term', `${t.toFixed(1)}°N / ${t.toFixed(1)}°S`);
      if (Math.abs(d) < 0.4) ro.set('polar', '无（全球昼夜等长）');
      else if (d > 0) ro.set('polar', `${t.toFixed(1)}°N 以北极昼`);
      else ro.set('polar', `${t.toFixed(1)}°S 以南极昼`);
    };
    update();
    const iv = setInterval(update, 300);

    shell.append(U.legend([
      { label: '黄线：晨昏线（昼夜分界）', color: '#ffd678' },
      { label: '粉点：晨昏线与纬线的切点 P', color: '#ff7be5' },
      { label: '青箭头：自转方向（自西向东）', color: '#78f0dc' }
    ]));

    shell.append(U.el('div', 'model-note',
      '地球自转是绕地轴自西向东转，一圈 24 小时，所以晨昏线看起来是自东向西在扫过地面——' +
      '其实是地面在转，太阳没动。直射点所在的经线是正午，它对面那条经线正好是子夜。' +
      '晨昏线和纬线相切的那个纬度就是极昼极夜的边界：夏至日北纬 66.5° 以北全是白天，' +
      '冬至日反过来。拖动时刻滑块，能看到晨昏线怎样从中国扫过去。'));

    return {
      destroy() {
        clearInterval(iv);
        stage.destroy();
      }
    };
  };
})(window.GEO);
