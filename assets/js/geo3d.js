/* =========================================================
   地球与地形的 3D 公共绘制
   依赖 lib3d.js（G.td）
   ========================================================= */
(function (G) {
  'use strict';
  const U = G.util;
  const T = G.td;

  const E = {};

  /* 简化大陆轮廓（经度, 纬度）—— 仅求辨识 */
  const LAND = [
    // 北美
    [[-168, 65], [-156, 71], [-135, 70], [-110, 72], [-90, 73], [-78, 70], [-64, 61],
     [-56, 50], [-66, 44], [-76, 36], [-81, 26], [-97, 26], [-105, 21], [-114, 29],
     [-124, 40], [-130, 52], [-145, 60]],
    // 中美
    [[-97, 16], [-88, 15], [-83, 9], [-77, 8], [-83, 15], [-92, 18]],
    // 南美
    [[-78, 8], [-66, 11], [-52, 9], [-44, 2], [-35, -6], [-39, -16], [-48, -25],
     [-58, -36], [-62, -44], [-68, -54], [-74, -50], [-73, -40], [-71, -20], [-79, -6]],
    // 非洲
    [[-17, 15], [-16, 21], [-10, 27], [0, 32], [10, 37], [20, 33], [32, 31], [35, 24],
     [40, 15], [43, 11], [51, 11], [47, 4], [42, -2], [40, -12], [35, -22], [32, -29],
     [24, -34], [18, -34], [13, -23], [9, -10], [5, 2], [-4, 5], [-13, 9]],
    // 欧洲
    [[-10, 37], [-9, 43], [-2, 47], [2, 51], [7, 54], [10, 58], [18, 62], [26, 66],
     [30, 70], [22, 70], [12, 65], [5, 59], [-1, 55], [-5, 50], [-10, 44]],
    // 亚洲
    [[30, 70], [50, 72], [70, 74], [95, 77], [120, 75], [145, 72], [170, 68], [178, 64],
     [165, 60], [155, 56], [143, 50], [140, 44], [130, 38], [122, 30], [115, 22],
     [108, 14], [103, 4], [99, 10], [95, 18], [90, 22], [88, 20], [80, 8], [73, 18],
     [64, 24], [57, 26], [52, 34], [46, 40], [40, 41], [36, 36], [30, 40]],
    // 澳大利亚
    [[113, -22], [122, -18], [130, -12], [142, -11], [147, -19], [153, -28], [150, -38],
     [140, -38], [130, -32], [118, -34]],
    // 南极
    [[-180, -72], [-120, -73], [-60, -68], [0, -72], [60, -69], [120, -72], [180, -72],
     [180, -90], [-180, -90]]
  ];

  /** 点是否在陆地上（奇数射线法 + 极点特判 + 网格缓存） */
  const cache = new Map();
  E.isLand = (lat, lon) => {
    const key = Math.round(lat / 2) + ',' + Math.round(lon / 2);
    if (cache.has(key)) return cache.get(key);
    let inside = false;
    for (const poly of LAND) {
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [xi, yi] = poly[i], [xj, yj] = poly[j];
        if ((yi > lat) !== (yj > lat) &&
            lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) {
          inside = !inside;
        }
      }
    }
    cache.set(key, inside);
    return inside;
  };

  E.landAt = (lat, lon) => E.isLand(lat, lon);

  /* ---------------- 地球 ---------------- */
  /**
   * @param {object} o {
   *   lightDir, radius, colors:{land, sea, ice}, sunLat, sunLon,
   *   graticule, atmosphere, terminator, alpha, cutaway
   * }
   */
  E.globe = (ctx, cam, w, h, o = {}) => {
    const R = o.radius ?? 1;
    const segLat = o.segLat ?? 28;
    const segLon = o.segLon ?? 56;
    const light = o.lightDir || T.norm(T.v3(-0.6, 0.5, 0.85));

    const colorFn = (lat, lon) => {
      const isLand = E.isLand(lat, lon);
      const polar = Math.abs(lat) > 68;
      if (polar) return o.ice || '#cdd9e4';
      if (isLand) {
        // 高原/沙漠略带暖色
        const dry = (lat > 15 && lat < 35 && lon > -20 && lon < 60) || (lat < -20 && lat > -32 && lon > 115 && lon < 145);
        return dry ? (o.desert || '#b9a06a') : (o.land || '#3f7d54');
      }
      return o.sea || '#123a63';
    };

    let faces = T.sphereFaces(R, segLon, segLat, colorFn, light, {
      startLat: o.startLat ?? -90,
      endLat: o.endLat ?? 90,
      startLon: o.startLon ?? -180,
      endLon: o.endLon ?? 180,
      stroke: o.wire || null
    });

    // 晨昏线：太阳方向决定明暗
    if (o.terminator && o.sunDir) {
      const sun = T.norm(o.sunDir);
      for (const f of faces) {
        const d = T.dot(f.normal, sun);
        if (d < 0) {
          const c = U.hex2rgb(f.color);
          // 暗面：压暗并偏冷
          f.color = `rgb(${Math.round(c.r * 0.22 + 4)},${Math.round(c.g * 0.26 + 7)},${Math.round(c.b * 0.34 + 14)})`;
        } else {
          const c = U.hex2rgb(f.color);
          const k = 0.75 + 0.45 * d;
          f.color = `rgb(${Math.min(255, c.r * k) | 0},${Math.min(255, c.g * k) | 0},${Math.min(255, c.b * k) | 0})`;
        }
      }
    }

    faces = T.cullFaces(faces, cam);
    // 背面先画，正面后画，保证遮挡关系
    const sorted = faces.slice().sort((a, b) => {
      return T.dot(T.sub(cam.eye, b.center), b.normal) - T.dot(T.sub(cam.eye, a.center), a.normal);
    });
    T.drawFaces(ctx, cam, w, h, sorted);

    return { faces: sorted, R };
  };

  /** 大气边缘辉光 */
  E.atmosphere = (ctx, cam, w, h, R, color = 'rgba(90,190,255,', strength = 0.5) => {
    const c = T.project(cam, T.v3(0, 0, 0), w, h);
    if (!c.on) return;
    const edge = c.scale * R;
    const g = ctx.createRadialGradient(c.x, c.y, edge * 0.92, c.x, c.y, edge * 1.28);
    g.addColorStop(0, `${color}0)`);
    g.addColorStop(0.55, `${color}${0.20 * strength})`);
    g.addColorStop(1, `${color}0)`);
    ctx.save();
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(c.x, c.y, edge * 1.28, 0, U.TAU);
    ctx.fill();
    ctx.restore();
  };

  /** 经纬网（3D） */
  E.graticule3 = (ctx, cam, w, h, R, opt = {}) => {
    const stepLat = opt.stepLat ?? 30;
    const stepLon = opt.stepLon ?? 30;
    const color = opt.color || 'rgba(150,210,255,.16)';
    const lines = T.graticule(R * 1.002, stepLat, stepLon, color);
    for (const ln of lines) {
      // 只画朝向相机的部分
      const pts = ln.pts.filter((p) => {
        const n = T.norm(p);
        return T.dot(n, T.norm(T.sub(cam.eye, p))) > 0;
      });
      if (pts.length > 1) T.polyline(ctx, cam, w, h, pts, color, opt.lw || 0.9);
    }
  };

  /** 球面上一组经纬点 → 3D 点列 */
  E.latLonToPoint = (lat, lon, R, alt = 0) => {
    const a = U.rad(lat), b = U.rad(lon);
    const r = R + alt;
    return T.v3(
      r * Math.cos(a) * Math.sin(b),
      r * Math.sin(a),
      r * Math.cos(a) * Math.cos(b)
    );
  };

  /** 大圆弧插值（用于画洋流、环流线） */
  E.arcPath = (lat1, lon1, lat2, lon2, R, steps = 24, alt = 0.004) => {
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const lat = U.lerp(lat1, lat2, t);
      const lon = U.lerp(lon1, lon2, t);
      pts.push(E.latLonToPoint(lat, lon, R, alt));
    }
    return pts;
  };

  /** 在球面上画一条折线（自动做背面剔除） */
  E.surfaceLine = (ctx, cam, w, h, pts, color, lw = 2, dash = null) => {
    const visible = [];
    for (const p of pts) {
      const n = T.norm(p);
      const toEye = T.norm(T.sub(cam.eye, p));
      visible.push({ p, front: T.dot(n, toEye) > 0.02 });
    }
    let run = [];
    for (const it of visible) {
      if (it.front) run.push(it.p);
      else { if (run.length > 1) T.polyline(ctx, cam, w, h, run, color, lw, dash); run = []; }
    }
    if (run.length > 1) T.polyline(ctx, cam, w, h, run, color, lw, dash);
  };

  /** 贴地的小标记 */
  E.pin = (ctx, cam, w, h, lat, lon, R, color, label) => {
    const p = E.latLonToPoint(lat, lon, R, R * 0.02);
    const n = T.norm(p);
    const toEye = T.norm(T.sub(cam.eye, p));
    if (T.dot(n, toEye) <= 0) return;
    const q = T.project(cam, p, w, h);
    if (!q.on) return;
    U.glowDot(ctx, q.x, q.y, 3.2, color, 12);
    if (label) {
      U.text(ctx, label, q.x + 7, q.y - 7, { size: 9, color, weight: 600, shadow: 4 });
    }
  };

  G.earth = E;
})(window.GEO);
