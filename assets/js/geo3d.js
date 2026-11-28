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

  // 优先使用真实海岸线数据（Natural Earth），否则退化为手绘轮廓
  E._land = (G.landData && G.landData.length)
    ? G.landData.map((r) => r.map(([x, y]) => [x / 100, y / 100]))
    : LAND;

  /** 点是否在陆地上（奇数射线法 + 极点特判 + 网格缓存） */
  const cache = new Map();
  E.isLand = (lat, lon) => {
    const key = Math.round(lat) + ',' + Math.round(lon);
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

    // 程序化地表纹理：让大陆与海洋不再是一块纯色
    const colorFn = (lat, lon) => {
      const n1 = U.fbm(lon * 0.055 + 13.2, lat * 0.055 + 5.7, 4);
      const n2 = U.fbm(lon * 0.19 + 3.1, lat * 0.19 + 9.4, 3);
      const n3 = U.fbm(lon * 0.42, lat * 0.42, 2);
      // 海岸线抗锯齿：多点采样求陆地占比
      const d0 = 0.9;
      let landFrac = 0;
      landFrac += E.isLand(lat, lon) ? 0.4 : 0;
      landFrac += E.isLand(lat + d0, lon) ? 0.15 : 0;
      landFrac += E.isLand(lat - d0, lon) ? 0.15 : 0;
      landFrac += E.isLand(lat, lon + d0) ? 0.15 : 0;
      landFrac += E.isLand(lat, lon - d0) ? 0.15 : 0;
      const isLand = landFrac > 0.5;

      // 极地冰盖（边缘做噪声扰动，避免生硬的圆）
      const iceEdge = 66 + n1 * 7;
      if (Math.abs(lat) > iceEdge) {
        const k = U.clamp((Math.abs(lat) - iceEdge) / 12, 0, 1);
        return U.mix('#b9cfe0', '#f2f8ff', k * 0.9 + n2 * 0.1);
      }

      // 若启用多边形陆地，球面只画海洋底色（陆地稍后叠加）
      if (isLand && o.polygonLand !== false) return '#0d2d47';

      if (isLand) {
        const dry = (lat > 13 && lat < 36 && lon > -18 && lon < 62) ||
                    (lat > -33 && lat < -19 && lon > 113 && lon < 146) ||
                    (lat > 35 && lat < 50 && lon > 55 && lon < 110);
        const alt = U.clamp(n2 * 0.5 + 0.5, 0, 1);
        let base;
        if (dry) base = U.mix('#b8894f', '#e0c289', alt);
        else {
          base = U.mix('#2f6b3f', '#7f9a4a', U.clamp(alt * 1.2, 0, 1));
          base = U.mix(base, '#a08b5f', U.clamp((alt - 0.72) * 3, 0, 1));
        }
        return U.mix(base, n3 > 0 ? '#000000' : '#ffffff', Math.abs(n3) * 0.045);
      }

      // 海洋：近岸浅、深海暗
      const deep = U.clamp(0.52 + n1 * 0.40 + n2 * 0.10, 0, 1);
      return U.mix('#2278a6', '#061d33', deep);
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
        const c = U.hex2rgb(f.color);
        // 晨昏线做平滑过渡，避免生硬的切口
        const k = U.smooth(U.clamp((d + 0.18) / 0.5, 0, 1));
        const day = 0.72 + 0.50 * Math.max(0, d);
        const nightK = 0.20;
        const r = U.lerp(c.r * nightK + 3, c.r * day, k);
        const g = U.lerp(c.g * nightK + 6, c.g * day, k);
        const b = U.lerp(c.b * nightK + 12, c.b * day, k);
        f.color = `rgb(${Math.min(255, r) | 0},${Math.min(255, g) | 0},${Math.min(255, b) | 0})`;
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

  /**
   * 把大陆轮廓投影为平滑多边形（解决逐格判断造成的锯齿）
   * 背面顶点会被压到视野边缘，再整体裁剪到球面圆内
   */
  E.landPolygons = (ctx, cam, w, h, R, opt = {}) => {
    const c0 = T.project(cam, T.v3(0, 0, 0), w, h);
    if (!c0.on) return;
    const rim = c0.scale * R;
    const toEye = T.norm(cam.eye);
    const light = opt.lightDir || T.norm(T.v3(-0.6, 0.5, 0.8));
    const landCol = opt.land || '#3f7d54';
    const desertCol = opt.desert || '#a98a54';

    const front = (p) => T.dot(T.norm(p), toEye) > 0;
    // 求边与地平线的交点（二分）
    const horizon = (a, b) => {
      let lo = 0, hi = 1;
      for (let i = 0; i < 12; i++) {
        const mid = (lo + hi) / 2;
        const p = T.v3(U.lerp(a.x, b.x, mid), U.lerp(a.y, b.y, mid), U.lerp(a.z, b.z, mid));
        if (front(p)) lo = mid; else hi = mid;
      }
      const p = T.v3(U.lerp(a.x, b.x, lo), U.lerp(a.y, b.y, lo), U.lerp(a.z, b.z, lo));
      return T.mul(T.norm(p), R);
    };

    ctx.save();
    ctx.beginPath();
    ctx.arc(c0.x, c0.y, rim, 0, U.TAU);
    ctx.clip();

    for (let pi = 0; pi < LAND.length; pi++) {
      const poly = LAND[pi];
      const verts = poly.map(([lat, lon]) => E.latLonToPoint(lat, lon, R));
      const frontFlags = verts.map(front);
      if (!frontFlags.some(Boolean)) continue;

      // 构建裁剪后的路径
      const clipped = [];
      const N = verts.length;
      for (let i = 0; i < N; i++) {
        const a = verts[i], b = verts[(i + 1) % N];
        const fa = frontFlags[i], fb = frontFlags[(i + 1) % N];
        if (fa) clipped.push(a);
        if (fa !== fb) clipped.push(horizon(a, b));
      }
      if (clipped.length < 3) continue;

      const pts = clipped.map((p) => T.project(cam, p, w, h)).filter((q) => q.on);
      if (pts.length < 3) continue;

      let sLat = 0;
      for (const [lat] of poly) sLat += lat;
      const mLat = sLat / poly.length;
      const isDesertish =
        (mLat > 10 && mLat < 38 && pi === 3) ||
        (mLat > -36 && mLat < -16 && pi === 6);
      const base = isDesertish ? desertCol : landCol;

      let cx = 0, cy = 0;
      for (const q of pts) { cx += q.x; cy += q.y; }
      cx /= pts.length; cy /= pts.length;
      const g = ctx.createLinearGradient(cx - rim * 0.55, cy - rim * 0.55, cx + rim * 0.55, cy + rim * 0.55);
      g.addColorStop(0, U.mix(base, '#ffffff', 0.18));
      g.addColorStop(0.5, base);
      g.addColorStop(1, U.mix(base, '#000000', 0.34));

      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.closePath();
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = U.mix(base, '#ffffff', 0.25);
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }
    ctx.restore();
  };
  /** 海面镜面高光 */
  E.specular = (ctx, cam, w, h, R, sunDir, strength = 0.5) => {
    const toEye = T.norm(cam.eye);
    const sun = T.norm(sunDir);
    const halfV = T.norm(T.add(sun, toEye));
    const p = T.mul(halfV, R * 1.002);
    const q = T.project(cam, p, w, h);
    if (!q.on) return;
    const rr = q.scale * R * 0.85;
    const g = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, rr);
    g.addColorStop(0, `rgba(255,252,240,${0.42 * strength})`);
    g.addColorStop(0.35, `rgba(210,235,255,${0.16 * strength})`);
    g.addColorStop(1, 'rgba(200,230,255,0)');
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.beginPath();
    const c0 = T.project(cam, T.v3(0, 0, 0), w, h);
    if (c0.on) {
      ctx.arc(c0.x, c0.y, c0.scale * R, 0, U.TAU);
      ctx.clip();
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(q.x, q.y, rr, 0, U.TAU);
    ctx.fill();
    ctx.restore();
  };

  /** 云层（噪声控制的软斑块，只画朝向相机的一侧） */
  E.clouds = (ctx, cam, w, h, R, opt = {}) => {
    const stepLat = opt.stepLat ?? 5;
    const stepLon = opt.stepLon ?? 5;
    const threshold = opt.threshold ?? 0.16;
    const alpha = opt.alpha ?? 0.20;
    const scale = opt.scale ?? 1;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let lat = -78; lat <= 78; lat += stepLat) {
      for (let lon = -180; lon < 180; lon += stepLon) {
        const n = U.fbm(lon * 0.032 + 21.3, lat * 0.05 + 7.9, 4);
        if (n < threshold) continue;
        const p = E.latLonToPoint(lat, lon, R * 1.012);
        const nn = T.norm(p);
        const toEye = T.norm(T.sub(cam.eye, p));
        const facing = T.dot(nn, toEye);
        if (facing <= 0.08) continue;
        const q = T.project(cam, p, w, h);
        if (!q.on) continue;
        const a = alpha * (n - threshold) / (1 - threshold) * facing;
        const r = q.scale * R * (0.045 + n * 0.05) * scale;
        const g = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, r);
        g.addColorStop(0, `rgba(255,255,255,${a})`);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(q.x, q.y, r, 0, U.TAU);
        ctx.fill();
      }
    }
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









