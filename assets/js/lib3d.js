/* =========================================================
   地理科创节 · 轻量 3D 内核
   纯 Canvas 2D 实现：透视投影 / 背面剔除 / 深度排序 / 光照
   无任何第三方依赖
   ========================================================= */
(function (G) {
  'use strict';
  const U = G.util;

  const T = {};

  /* ---------------- 向量 ---------------- */
  const v3 = (x = 0, y = 0, z = 0) => ({ x, y, z });
  T.v3 = v3;
  T.add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
  T.sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
  T.mul = (a, k) => ({ x: a.x * k, y: a.y * k, z: a.z * k });
  T.dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
  T.cross = (a, b) => ({
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x
  });
  T.len = (a) => Math.hypot(a.x, a.y, a.z);
  T.norm = (a) => {
    const l = T.len(a) || 1;
    return { x: a.x / l, y: a.y / l, z: a.z / l };
  };

  /* ---------------- 相机 ---------------- */
  /**
   * 球坐标轨道相机
   * @param {object} s {yaw, pitch, dist, target, fov}
   */
  T.camera = (s = {}) => {
    const yaw = s.yaw ?? 0.6;
    const pitch = s.pitch ?? 0.42;
    const dist = s.dist ?? 3.2;
    const target = s.target || v3(0, 0, 0);
    const fov = s.fov ?? 0.9;

    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const eye = {
      x: target.x + Math.sin(yaw) * cp * dist,
      y: target.y + sp * dist,
      z: target.z + Math.cos(yaw) * cp * dist
    };
    const forward = T.norm(T.sub(target, eye));
    let up = v3(0, 1, 0);
    // 若视线接近垂直，换一个 up 避免退化
    if (Math.abs(forward.y) > 0.995) up = v3(0, 0, 1);
    const right = T.norm(T.cross(forward, up));
    const up2 = T.cross(right, forward);

    return { eye, forward, right, up: up2, dist, fov, target, yaw, pitch };
  };

  /**
   * 投影到屏幕
   * @returns {{x,y,z,scale,on:boolean}}
   */
  T.project = (cam, p, w, h) => {
    const v = T.sub(p, cam.eye);
    const z = T.dot(v, cam.forward);
    const x = T.dot(v, cam.right);
    const y = T.dot(v, cam.up);
    const f = (h * 0.5) / Math.tan(cam.fov * 0.5);
    const s = z > 1e-3 ? f / z : 0;
    return { x: w * 0.5 + x * s, y: h * 0.5 - y * s, z, scale: s, on: z > 1e-3 };
  };

  /* ---------------- 光照 ---------------- */
  T.shade = (hex, normal, lightDir, ambient = 0.42, diffuse = 0.72) => {
    const n = T.norm(normal);
    const d = Math.max(0, T.dot(n, lightDir));
    const k = U.clamp(ambient + diffuse * d, 0, 1.35);
    const c = U.hex2rgb(hex);
    return `rgb(${Math.min(255, Math.round(c.r * k))},${Math.min(255, Math.round(c.g * k))},${Math.min(255, Math.round(c.b * k))})`;
  };

  /* ---------------- 面片渲染（画家算法） ---------------- */
  /**
   * faces: [{ pts:[p3,...], color, stroke, alpha, depthBias }]
   */
  T.drawFaces = (ctx, cam, w, h, faces, opts = {}) => {
    const list = [];
    for (const f of faces) {
      let zsum = 0, ok = true;
      const pts = [];
      for (const p of f.pts) {
        const q = T.project(cam, p, w, h);
        if (!q.on) { ok = false; break; }
        pts.push(q);
        zsum += q.z;
      }
      if (!ok) continue;
      list.push({ f, pts, z: zsum / f.pts.length + (f.depthBias || 0) });
    }
    list.sort((a, b) => b.z - a.z);
    for (const it of list) {
      const { f, pts } = it;
      if (f.alpha != null) ctx.globalAlpha = f.alpha;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.closePath();
      if (f.color) { ctx.fillStyle = f.color; ctx.fill(); }
      if (f.stroke) { ctx.strokeStyle = f.stroke; ctx.lineWidth = f.lw || 1; ctx.stroke(); }
      ctx.globalAlpha = 1;
    }
  };

  /* ---------------- 球体 ---------------- */
  /**
   * 生成球面四边形
   * @param {function} colorFn (latDeg, lonDeg) => '#rrggbb'
   */
  T.sphereFaces = (R, segLon, segLat, colorFn, lightDir, opts = {}) => {
    const faces = [];
    const { startLat = -90, endLat = 90, startLon = -180, endLon = 180, alpha = 1,
      stroke = null, bulge = 1, unlit = false } = opts;
    for (let i = 0; i < segLat; i++) {
      const lat0 = startLat + (endLat - startLat) * (i / segLat);
      const lat1 = startLat + (endLat - startLat) * ((i + 1) / segLat);
      for (let j = 0; j < segLon; j++) {
        const lon0 = startLon + (endLon - startLon) * (j / segLon);
        const lon1 = startLon + (endLon - startLon) * ((j + 1) / segLon);
        const P = (la, lo) => {
          const a = U.rad(la), b = U.rad(lo);
          return v3(
            R * bulge * Math.cos(a) * Math.sin(b),
            R * bulge * Math.sin(a),
            R * bulge * Math.cos(a) * Math.cos(b)
          );
        };
        const p00 = P(lat0, lon0), p01 = P(lat0, lon1), p11 = P(lat1, lon1), p10 = P(lat1, lon0);
        const c = v3(
          (p00.x + p01.x + p11.x + p10.x) / 4,
          (p00.y + p01.y + p11.y + p10.y) / 4,
          (p00.z + p01.z + p11.z + p10.z) / 4
        );
        const normal = T.norm(c);
        const base = colorFn ? colorFn((lat0 + lat1) / 2, (lon0 + lon1) / 2) : '#3b82f6';
        faces.push({
          pts: [p00, p01, p11, p10],
          color: unlit ? base : T.shade(base, normal, lightDir),
          alpha,
          stroke,
          lw: 0.5,
          normal,
          center: c,
          lat: (lat0 + lat1) / 2,
          lon: (lon0 + lon1) / 2
        });
      }
    }
    return faces;
  };

  /** 背面剔除：仅保留朝向相机的面 */
  T.cullFaces = (faces, cam, cullFactor = -0.02) => {
    return faces.filter((f) => {
      const toEye = T.norm(T.sub(cam.eye, f.center));
      return T.dot(f.normal, toEye) > cullFactor;
    });
  };

  /* ---------------- 经纬网 ---------------- */
  T.graticule = (R, stepLat = 30, stepLon = 30, color = 'rgba(160,220,255,.22)') => {
    const lines = [];
    for (let lat = -60; lat <= 60; lat += stepLat) {
      const pts = [];
      for (let lon = -180; lon <= 180; lon += 6) {
        const a = U.rad(lat), b = U.rad(lon);
        pts.push(v3(R * Math.cos(a) * Math.sin(b), R * Math.sin(a), R * Math.cos(a) * Math.cos(b)));
      }
      lines.push({ pts, color });
    }
    for (let lon = -180; lon < 180; lon += stepLon) {
      const pts = [];
      for (let lat = -90; lat <= 90; lat += 6) {
        const a = U.rad(lat), b = U.rad(lon);
        pts.push(v3(R * Math.cos(a) * Math.sin(b), R * Math.sin(a), R * Math.cos(a) * Math.cos(b)));
      }
      lines.push({ pts, color });
    }
    return lines;
  };

  /** 绘制一条 3D 折线（自动裁剪背面） */
  T.polyline = (ctx, cam, w, h, pts, color, lw = 1, dash = null) => {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    if (dash) ctx.setLineDash(dash);
    ctx.beginPath();
    let started = false;
    for (const p of pts) {
      const q = T.project(cam, p, w, h);
      if (!q.on) { started = false; continue; }
      if (!started) { ctx.moveTo(q.x, q.y); started = true; }
      else ctx.lineTo(q.x, q.y);
    }
    ctx.stroke();
    ctx.restore();
  };

  /* ---------------- 地形网格 ---------------- */
  /**
   * heightmap → 3D 网格面
   * @param {Float32Array} hgt  (cols×rows, 0..1)
   */
  T.terrainFaces = (hgt, cols, rows, size, heightScale, colorFn, lightDir) => {
    const faces = [];
    const sx = size / (cols - 1), sz = size / (rows - 1);
    const P = (i, j) => {
      const h = hgt[j * cols + i];
      return v3(
        -size / 2 + i * sx,
        h * heightScale,
        -size / 2 + j * sz
      );
    };
    for (let j = 0; j < rows - 1; j++) {
      for (let i = 0; i < cols - 1; i++) {
        const p00 = P(i, j), p10 = P(i + 1, j), p11 = P(i + 1, j + 1), p01 = P(i, j + 1);
        // 法向
        const a = T.sub(p10, p00), b = T.sub(p01, p00);
        const n = T.norm(T.cross(b, a));
        const c = v3(
          (p00.x + p10.x + p11.x + p01.x) / 4,
          (p00.y + p10.y + p11.y + p01.y) / 4,
          (p00.z + p10.z + p11.z + p01.z) / 4
        );
        faces.push({
          pts: [p00, p10, p11, p01],
          color: T.shade(colorFn(c.y, i / (cols - 1), j / (rows - 1)), n, lightDir, 0.5, 0.8),
          normal: n,
          center: c
        });
      }
    }
    return faces;
  };

  /* ---------------- 基础几何体 ---------------- */
  const basis = (dir) => {
    const d = T.norm(dir);
    const up = Math.abs(d.y) > 0.95 ? v3(1, 0, 0) : v3(0, 1, 0);
    const u = T.norm(T.cross(up, d));
    const w = T.cross(d, u);
    return { d, u, w };
  };

  /** 圆柱（带端盖可选） */
  T.cylinder = (a, b, r, seg, color, light, caps = false) => {
    const faces = [];
    const dir = T.sub(b, a);
    const { u, w } = basis(dir);
    const ring = (c) => {
      const pts = [];
      for (let i = 0; i < seg; i++) {
        const t = (i / seg) * U.TAU;
        pts.push(T.add(c, T.add(T.mul(u, Math.cos(t) * r), T.mul(w, Math.sin(t) * r))));
      }
      return pts;
    };
    const ra = ring(a), rb = ring(b);
    for (let i = 0; i < seg; i++) {
      const j = (i + 1) % seg;
      const pts = [ra[i], ra[j], rb[j], rb[i]];
      const c = v3(
        (pts[0].x + pts[1].x + pts[2].x + pts[3].x) / 4,
        (pts[0].y + pts[1].y + pts[2].y + pts[3].y) / 4,
        (pts[0].z + pts[1].z + pts[2].z + pts[3].z) / 4
      );
      const nx = c.x - (a.x + b.x) / 2, ny = c.y - (a.y + b.y) / 2, nz = c.z - (a.z + b.z) / 2;
      const normal = T.norm(v3(nx, ny, nz));
      faces.push({ pts, color: T.shade(color, normal, light, 0.45, 0.75), normal, center: c });
    }
    if (caps) {
      for (const [centre, ringPts, nSign] of [[a, ra, -1], [b, rb, 1]]) {
        const n = T.mul(T.norm(dir), nSign);
        faces.push({
          pts: ringPts.slice(),
          color: T.shade(color, n, light, 0.45, 0.75),
          normal: n,
          center: centre
        });
      }
    }
    return faces;
  };

  /** 圆锥（底面 a，尖端 b） */
  T.cone = (a, b, r, seg, color, light) => {
    const faces = [];
    const dir = T.sub(b, a);
    const { u, w } = basis(dir);
    const ring = [];
    for (let i = 0; i < seg; i++) {
      const t = (i / seg) * U.TAU;
      ring.push(T.add(a, T.add(T.mul(u, Math.cos(t) * r), T.mul(w, Math.sin(t) * r))));
    }
    for (let i = 0; i < seg; i++) {
      const j = (i + 1) % seg;
      const mid = v3(
        (ring[i].x + ring[j].x + b.x) / 3,
        (ring[i].y + ring[j].y + b.y) / 3,
        (ring[i].z + ring[j].z + b.z) / 3
      );
      const ax = T.sub(ring[j], ring[i]);
      const bx = T.sub(b, ring[i]);
      const n = T.norm(T.cross(ax, bx));
      faces.push({
        pts: [ring[i], ring[j], b],
        color: T.shade(color, n, light, 0.42, 0.8),
        normal: n,
        center: mid,
        twoSided: true
      });
    }
    // 底面
    const n2 = T.mul(T.norm(dir), -1);
    faces.push({
      pts: ring.slice().reverse(),
      color: T.shade(color, n2, light, 0.35, 0.6),
      normal: n2,
      center: a
    });
    return faces;
  };

  /**
   * 三维箭头：杆 + 锥头
   * @param {object} o { from, to, r, headLen, headR, color }
   */
  T.arrow3d = (o) => {
    const from = o.from, to = o.to;
    const color = o.color || '#8fd4ff';
    const dir = T.sub(to, from);
    const len = T.len(dir) || 1e-6;
    const d = T.mul(dir, 1 / len);
    const headLen = Math.min(o.headLen ?? len * 0.38, len * 0.9);
    const r = o.r ?? len * 0.045;
    const headR = o.headR ?? r * 2.3;
    const joint = T.sub(to, T.mul(d, headLen));
    const light = o.light || T.norm(v3(-0.4, 0.7, 0.6));
    let faces = [];
    if (len - headLen > 1e-4) faces = faces.concat(T.cylinder(from, joint, r, o.seg || 10, color, light));
    faces = faces.concat(T.cone(joint, to, headR, o.seg || 12, color, light));
    return faces;
  };

  /** 双面渲染支持：为面片补一个反向副本 */
  T.twoSided = (faces) => {
    const out = [];
    for (const f of faces) {
      out.push(f);
      if (f.twoSided) {
        out.push({
          pts: f.pts.slice().reverse(),
          color: f.color,
          normal: T.mul(f.normal, -1),
          center: f.center
        });
      }
    }
    return out;
  };
  /* ---------------- 工具 ---------------- */
  /** 将 UI 拖拽转换为相机轨道 */
  T.orbitControls = (state, onPointer, box) => {
    return (type, x, y, e, dx, dy) => {
      if (type === 'drag') {
        state.yaw -= dx * 0.008;
        state.pitch = U.clamp(state.pitch + dy * 0.006, -1.35, 1.35);
      } else if (type === 'down') {
        state._drag = true;
      } else if (type === 'up') {
        state._drag = false;
      }
      onPointer?.(type, x, y, e, dx, dy);
    };
  };

  T.wheelZoom = (state, box, min = 1.4, max = 9) => {
    // 只有在按住 Ctrl/⌘ 时才缩放；否则让页面正常滚动，
    // 避免鼠标停在画布上时整个网页滚不动
    box.addEventListener('wheel', (e) => {
      // 只有按住 Ctrl/⌘ 才缩放；普通滚轮交还给浏览器，页面正常滚动
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      state.dist = U.clamp(state.dist * (e.deltaY > 0 ? 1.08 : 0.92), min, max);
    }, { passive: false });
  };

  /**
   * 给 3D 模型绑定键盘与双击操作
   * ← → 旋转，↑ ↓ 俯仰，+ - 缩放，R 重置，双击画布重置
   */
  T.bindCameraKeys = (cam, box, opt = {}) => {
    const def = Object.assign({ yaw: cam.yaw, pitch: cam.pitch, dist: cam.dist }, opt.defaults || {});
    const minD = opt.min ?? 1.6, maxD = opt.max ?? 7;
    const reset = () => {
      cam.yaw = def.yaw; cam.pitch = def.pitch; cam.dist = def.dist;
      try { opt.onReset?.(); } catch (e) {}
    };

    if (!box.hasAttribute('tabindex')) box.tabIndex = 0;
    const focusBox = () => { try { box.focus({ preventScroll: true }); } catch (err) { /* ignore */ } };
    const onFocusIn = (e) => { if (e.target && e.target.tagName === 'CANVAS') focusBox(); };
    box.addEventListener('pointerdown', focusBox);

    const onKey = (e) => {
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      // 只有焦点落在画布/舞台上才响应，否则把方向键留给页面滚动
      if (!box.contains(document.activeElement)) return;
      let used = true;
      switch (e.key) {
        case 'ArrowLeft':  cam.yaw += 0.06; break;
        case 'ArrowRight': cam.yaw -= 0.06; break;
        case 'ArrowUp':    cam.pitch = U.clamp(cam.pitch + 0.05, -1.25, 1.25); break;
        case 'ArrowDown':  cam.pitch = U.clamp(cam.pitch - 0.05, -1.25, 1.25); break;
        case '+': case '=': cam.dist = U.clamp(cam.dist * 0.94, minD, maxD); break;
        case '-': case '_': cam.dist = U.clamp(cam.dist * 1.06, minD, maxD); break;
        case 'r': case 'R': reset(); break;
        default: used = false;
      }
      if (used) e.preventDefault();
    };

    window.addEventListener('keydown', onKey);

    const onDbl = (e) => { e.preventDefault(); reset(); };
    box.addEventListener('dblclick', onDbl);
    box.__camKeyCleanup = () => {
      window.removeEventListener('keydown', onKey);
      box.removeEventListener('dblclick', onDbl);
      box.removeEventListener('pointerdown', focusBox);
      box.removeEventListener('focusin', onFocusIn);
    };
    box.addEventListener('focusin', onFocusIn);
    return box.__camKeyCleanup;
  };

  /** 星空（3D 球壳上的点，随相机旋转） */
  T.starfield = (ctx, cam, w, h, seed = 7, count = 260) => {
    const rnd = U.seedRandom(seed);
    ctx.save();
    for (let i = 0; i < count; i++) {
      const th = rnd() * Math.PI * 2;
      const ph = Math.acos(2 * rnd() - 1);
      const R = 40;
      const p = v3(
        R * Math.sin(ph) * Math.cos(th),
        R * Math.cos(ph),
        R * Math.sin(ph) * Math.sin(th)
      );
      const q = T.project(cam, p, w, h);
      if (!q.on) continue;
      const a = 0.25 + rnd() * 0.65;
      const r = 0.5 + rnd() * 1.1;
      ctx.globalAlpha = a;
      ctx.fillStyle = rnd() > 0.85 ? '#bde6ff' : '#ffffff';
      ctx.beginPath();
      ctx.arc(q.x, q.y, r, 0, U.TAU);
      ctx.fill();
    }
    ctx.restore();
  };

  G.td = T;
})(window.GEO);



