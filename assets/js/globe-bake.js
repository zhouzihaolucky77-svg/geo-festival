/* =========================================================
   写实地球渲染器 v2
   ① 烘焙 2048×1024 地表贴图（真实海岸线 + 深浅海 + 植被/荒漠/冰盖）
   ② 烘焙云层贴图（含赤道辐合带与中纬风暴带，与气压带呼应）
   ③ 逐像素采样：地表 + 云层（按纬度风向差速漂移）
   ========================================================= */
(function (G) {
  'use strict';
  const U = G.util;
  const T = G.td;
  const E = G.earth;

  const TW = 1536, TH = 768;       // 地表贴图
  const CW = 1280, CH = 640;       // 云层贴图

  let texData = null;              // 地表 RGBA
  let cloudA = null;               // 云层 alpha（0-255）

  /* 真实卫星贴图（NASA Blue Marble 衍生，无云） */
  let satImg = null;
  const SAT_SRC = 'assets/img/earth-day.jpg';
  (function loadSat() {
    const im = new Image();
    im.onload = () => {
      satImg = im;
      texData = null;   // 触发重新烘焙
    };
    im.onerror = () => { /* 加载失败则退回程序化贴图 */ };
    im.src = SAT_SRC;
  })();
  const toXY = (lon, lat, W, H) => [((lon + 180) / 360) * W, ((90 - lat) / 180) * H];

  /* ---------------- 1. 地表贴图 ---------------- */
  const bakeSurface = () => {
    if (texData) return;
    const cv = document.createElement('canvas');
    cv.width = TW; cv.height = TH;
    const c = cv.getContext('2d');

    // 优先：真实卫星贴图（用 canvas 滤镜调色，接近参考图观感）
    if (satImg) {
      c.imageSmoothingEnabled = true;
      c.imageSmoothingQuality = 'high';
      c.filter = 'brightness(1.30) saturate(1.55) contrast(1.04)';
      c.drawImage(satImg, 0, 0, TW, TH);
      c.filter = 'none';

      // 只提亮陆地：按颜色判断"陆地/海洋"
      const id = c.getImageData(0, 0, TW, TH);
      const d = id.data;
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i], g = d[i + 1], b = d[i + 2];
        // 陆地：红绿相对蓝更强；海洋：蓝远大于红
        const landness = (r + g) / (2 * b + 1);
        let t = U.clamp((landness - 0.86) / 0.42, 0, 1);
        if (t <= 0.01) continue;
        // 白色冰雪不过度提亮
        const bright = (r + g + b) / 765;
        t *= (1 - bright * 0.55);
        d[i] = Math.min(255, r * (1 + 0.30 * t) + 6 * t);
        d[i + 1] = Math.min(255, g * (1 + 0.22 * t) + 5 * t);
        d[i + 2] = Math.min(255, b * (1 + 0.06 * t) + 2 * t);
      }
      c.putImageData(id, 0, 0);
      texData = id.data;
      return;
    }
    // 海洋：赤道明亮、两极深沉
    const og = c.createLinearGradient(0, 0, 0, TH);
    og.addColorStop(0.00, '#0b3768');
    og.addColorStop(0.16, '#0d4a82');
    og.addColorStop(0.34, '#1167a4');
    og.addColorStop(0.50, '#1a80bd');
    og.addColorStop(0.66, '#1167a4');
    og.addColorStop(0.84, '#0d4a82');
    og.addColorStop(1.00, '#0b3768');
    c.fillStyle = og;
    c.fillRect(0, 0, TW, TH);

    // 海洋纹理：大尺度涡旋
    c.save();
    c.globalCompositeOperation = 'overlay';
    for (let i = 0; i < 1400; i++) {
      const x = Math.random() * TW, y = Math.random() * TH;
      const r = 30 + Math.random() * 120;
      const g2 = c.createRadialGradient(x, y, 0, x, y, r);
      const bright = Math.random() > 0.45;
      g2.addColorStop(0, bright ? 'rgba(70,170,230,.10)' : 'rgba(2,18,40,.14)');
      g2.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g2;
      c.beginPath(); c.arc(x, y, r, 0, U.TAU); c.fill();
    }
    c.restore();

    const LAND = E.landPolygonsRaw();

    // 浅海：大陆外扩一圈亮青色
    c.save();
    c.globalCompositeOperation = 'lighter';
    LAND.forEach((poly) => {
      c.beginPath();
      poly.forEach(([lon, lat], i) => {
        const [x, y] = toXY(lon, lat, TW, TH);
        if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
      });
      c.closePath();
      c.strokeStyle = 'rgba(30,130,190,.30)';
      c.lineWidth = 26;
      c.stroke();
      c.strokeStyle = 'rgba(60,180,235,.26)';
      c.lineWidth = 10;
      c.stroke();
    });
    c.restore();

    // 大陆
    LAND.forEach((poly, pi) => {
      c.beginPath();
      poly.forEach(([lon, lat], i) => {
        const [x, y] = toXY(lon, lat, TW, TH);
        if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
      });
      c.closePath();

      let sLat = 0;
      for (const [, la] of poly) sLat += la;
      const mLat = sLat / poly.length;
      const isDesert =
        (mLat > 8 && mLat < 40 && pi >= 3 && pi <= 4) ||
        (mLat > -38 && mLat < -14 && pi >= 6 && pi <= 7) ||
        (mLat > 33 && mLat < 52 && pi === 5);

      const lg = c.createLinearGradient(0, 0, 0, TH);
      if (isDesert) {
        lg.addColorStop(0.30, '#a08a5c');
        lg.addColorStop(0.45, '#c7ab74');
        lg.addColorStop(0.55, '#d4bb84');
        lg.addColorStop(0.70, '#a08a5c');
      } else {
        lg.addColorStop(0.10, '#6d8a6a');
        lg.addColorStop(0.28, '#2f6b3a');
        lg.addColorStop(0.45, '#2b7a3f');
        lg.addColorStop(0.55, '#2f7d3f');
        lg.addColorStop(0.72, '#3d7a44');
        lg.addColorStop(0.90, '#6d8a6a');
      }
      c.fillStyle = lg;
      c.fill();
      c.strokeStyle = 'rgba(0,0,0,.22)';
      c.lineWidth = 2;
      c.stroke();
    });

    // 陆地细节：山脉亮、林区暗
    c.save();
    c.globalCompositeOperation = 'overlay';
    for (let i = 0; i < 5200; i++) {
      const x = Math.random() * TW, y = Math.random() * TH;
      const lon = (x / TW) * 360 - 180;
      const lat = 90 - (y / TH) * 180;
      if (!E.isLand(lat, lon)) continue;
      const r = 4 + Math.random() * 26;
      const g3 = c.createRadialGradient(x, y, 0, x, y, r);
      const dark = Math.random() > 0.48;
      g3.addColorStop(0, dark ? 'rgba(20,45,20,.34)' : 'rgba(215,205,165,.30)');
      g3.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g3;
      c.beginPath(); c.arc(x, y, r, 0, U.TAU); c.fill();
    }
    c.restore();

    // 极地冰盖
    const ice = (south) => {
      c.save();
      c.beginPath();
      const y0 = south ? TH : 0;
      c.moveTo(0, y0);
      for (let x = 0; x <= TW; x += 6) {
        const lon = (x / TW) * 360 - 180;
        const wob = U.fbm(lon * 0.04, south ? 9 : 3, 4) * 9;
        const edgeLat = (south ? -65 : 65) + wob;
        c.lineTo(x, ((90 - edgeLat) / 180) * TH);
      }
      c.lineTo(TW, y0);
      c.closePath();
      const g4 = c.createLinearGradient(0, south ? TH * 0.80 : 0, 0, south ? TH : TH * 0.20);
      g4.addColorStop(0, 'rgba(248,252,255,.98)');
      g4.addColorStop(0.55, 'rgba(228,240,250,.86)');
      g4.addColorStop(1, 'rgba(215,232,246,.06)');
      c.fillStyle = g4;
      c.fill();
      c.restore();
    };
    ice(false); ice(true);

    texData = c.getImageData(0, 0, TW, TH).data;
  };

  /* ---------------- 2. 云层贴图 ---------------- */
  const bakeClouds = () => {
    if (cloudA) return;
    const cv = document.createElement('canvas');
    cv.width = CW; cv.height = CH;
    const c = cv.getContext('2d');
    const img = c.createImageData(CW, CH);

    // 纬度带上的云量：赤道辐合带多、副热带少、中纬风暴带多、极地少
    const latDensity = (lat) => {
      const a = Math.abs(lat);
      let d = 0.30;
      d += 0.55 * Math.exp(-Math.pow((a - 4) / 13, 2));      // 赤道辐合带
      d += 0.50 * Math.exp(-Math.pow((a - 56) / 16, 2));     // 中纬风暴带
      d += 0.22 * Math.exp(-Math.pow((a - 30) / 12, 2)) * 0.4; // 副热带少量
      d -= 0.18 * Math.exp(-Math.pow((a - 28) / 10, 2));     // 副热带高压少云
      return U.clamp(d, 0.05, 1);
    };

    for (let y = 0; y < CH; y++) {
      const lat = 90 - (y / (CH - 1)) * 180;
      const dens = latDensity(lat);
      for (let x = 0; x < CW; x++) {
        const lon = (x / CW) * 360 - 180;
        // 各向异性噪声：经向压缩、纬向拉伸 → 形成沿纬线延展的云带
        const warp = U.fbm(lon * 0.020 + 31, lat * 0.030 + 17, 2) * 26;
        const L1 = lon * 0.016 + warp * 0.4;
        const B1 = lat * 0.085;
        const n1 = U.fbm(L1 + 11, B1 + 7, 4);
        const n2 = U.fbm(L1 * 2.6 + 3, B1 * 2.2 + 2, 3);
        const n3 = U.fbm(L1 * 6.5 + 5, B1 * 5.0 + 9, 2);
        const nIso = U.fbm(lon * 0.048 + 41, lat * 0.095 + 23, 3);
        const v = n1 * 0.46 + nIso * 0.26 + n2 * 0.18 + n3 * 0.10;

        // 阈值随纬度云量变化（dens 越大越容易出云）
        const thr = 0.26 - dens * 0.30;
        let a = U.clamp((v - thr) / 0.14, 0, 1);
        a = U.smooth(a);
        const o = (y * CW + x) * 4;
        img.data[o] = 255;
        img.data[o + 1] = 255;
        img.data[o + 2] = 255;
        img.data[o + 3] = Math.round(Math.pow(a, 1.45) * 214);
      }
    }
    c.putImageData(img, 0, 0);
    cloudA = img.data;
  };

  /* ---------------- 3. 查找表 ---------------- */
  const lutCache = new Map();

  const buildLUT = (cam, R, S, key) => {
    const hit = lutCache.get(key);
    if (hit) return hit;

    const u0 = new Int32Array(S * S);
    const v0 = new Int32Array(S * S);
    const latA = new Float32Array(S * S);
    const cuA = new Int32Array(S * S);
    const cvA = new Int32Array(S * S);
    const dirA = new Float32Array(S * S);
    const lit = new Uint8Array(S * S);
    const valid = new Uint8Array(S * S);
    // 相机空间法线：与 yaw 无关（球体对称），供传入世界坐标 sunDir 时逐像素点乘。
    const nX = new Float32Array(S * S);
    const nY = new Float32Array(S * S);
    const nZ = new Float32Array(S * S);

    const eye = cam.eye;
    const eyeLen2 = eye.x * eye.x + eye.y * eye.y + eye.z * eye.z;
    const dist = Math.sqrt(eyeLen2);
    const k = R / Math.sqrt(Math.max(1e-6, dist * dist - R * R));
    const lightCam = T.norm(T.v3(-0.30, 0.34, 0.89));

    for (let j = 0; j < S; j++) {
      const ndcY = (1 - 2 * (j + 0.5) / S) * k;
      for (let i = 0; i < S; i++) {
        const ndcX = (2 * (i + 0.5) / S - 1) * k;
        const dx = cam.forward.x + cam.right.x * ndcX + cam.up.x * ndcY;
        const dy = cam.forward.y + cam.right.y * ndcX + cam.up.y * ndcY;
        const dz = cam.forward.z + cam.right.z * ndcX + cam.up.z * ndcY;
        const dl = Math.hypot(dx, dy, dz) || 1;
        const ex = dx / dl, ey = dy / dl, ez = dz / dl;

        const b = 2 * (eye.x * ex + eye.y * ey + eye.z * ez);
        const cc = eyeLen2 - R * R;
        const disc = b * b - 4 * cc;
        const idx = j * S + i;
        if (disc < 0) { valid[idx] = 0; continue; }
        const sq = Math.sqrt(disc);
        const t = (-b - sq) / 2;
        if (t <= 1e-4) { valid[idx] = 0; continue; }

        const px = eye.x + ex * t, py = eye.y + ey * t, pz = eye.z + ez * t;
        const nx = px / R, ny = py / R, nz = pz / R;
        const lat = Math.asin(U.clamp(ny, -1, 1));
        const lon = Math.atan2(nx, nz);

        valid[idx] = 1;
        u0[idx] = Math.round(((lon + Math.PI) / (Math.PI * 2)) * TW) % TW;
        v0[idx] = Math.floor(((Math.PI / 2 - lat) / Math.PI) * (TH - 1));
        const latDeg = (lat * 180) / Math.PI;
        latA[idx] = latDeg;
        cuA[idx] = Math.round(((lon + Math.PI) / (Math.PI * 2)) * CW) % CW;
        cvA[idx] = Math.floor(((Math.PI / 2 - lat) / Math.PI) * (CH - 1));
        {
          const a2 = Math.abs(latDeg);
          let dd;
          if (a2 < 27) dd = -1;
          else if (a2 < 33) dd = U.lerp(-1, 1, (a2 - 27) / 6);
          else if (a2 < 57) dd = 1;
          else if (a2 < 63) dd = U.lerp(1, -1, (a2 - 57) / 6);
          else dd = -1;
          dirA[idx] = dd;
        }

        const ncx = nx * cam.right.x + ny * cam.right.y + nz * cam.right.z;
        const ncy = nx * cam.up.x + ny * cam.up.y + nz * cam.up.z;
        const ncz = nx * cam.forward.x + ny * cam.forward.y + nz * cam.forward.z;
        nX[idx] = ncx; nY[idx] = ncy; nZ[idx] = ncz;
        const d = Math.max(0, ncx * lightCam.x + ncy * lightCam.y + ncz * lightCam.z);
        lit[idx] = Math.round(U.clamp(0.28 + 0.86 * d, 0, 1.55) * 100);
      }
    }
    const out = {
      S, u0, v0, latA, cuA, cvA, dirA, lit, valid, nX, nY, nZ,
      refYaw: cam.yaw, refRight: cam.right, refUp: cam.up, refForward: cam.forward
    };
    lutCache.set(key, out);
    if (lutCache.size > 6) lutCache.delete(lutCache.keys().next().value);
    return out;
  };

  /* ---------------- 4. 每帧（单缓冲 + 单次绘制） ---------------- */
  let bufCv = null, bufCtx = null, bufImg = null, bufS = 0;

  E.drawRealistic = (ctx, cam, w, h, R, opt = {}) => {
    bakeSurface();
    bakeClouds();

    const S = opt.sample || (w > 720 ? 330 : 220);
    const lut = buildLUT(cam, R, S, `${cam.dist.toFixed(2)}|${cam.pitch.toFixed(3)}|${S}`);

    if (bufS !== S) {
      bufCv = document.createElement('canvas');
      bufCv.width = S; bufCv.height = S;
      bufCtx = bufCv.getContext('2d');
      bufImg = bufCtx.createImageData(S, S);
      bufS = S;
    }
    const out = bufImg.data;

    const sunDir = opt.sunDir ? T.norm(opt.sunDir) : null;
    // 传入 sunDir 时，贴图与几何统一用当前 cam.yaw 的真实世界方向；
    // 未传 sunDir 时保持原路径（其他模型的观感不变）。
    const rotTurns = sunDir ? (lut.refYaw - cam.yaw) / (Math.PI * 2) : cam.yaw / (Math.PI * 2);
    const rot = (((rotTurns % 1) + 1) % 1);
    const shiftU = Math.round(rot * TW);
    const shiftC = Math.round(rot * CW);

    const withClouds = opt.clouds !== false;
    const driftDeg = (opt.time || 0) * 2.6 * (opt.cloudWind ?? 1);
    const driftPix = (driftDeg / 360) * CW;

    const day = 1.62;
    let sunCamX = 0, sunCamY = 0, sunCamZ = 0;
    if (sunDir) {
      // LUT 法线存于构建时的相机基；贴图相对 LUT 转动 (cam.yaw - refYaw)。
      // 把太阳方向反向转回 LUT 几何经度，再投到构建相机基，点乘即与屏幕上的陆地和晨昏线对齐。
      const theta = lut.refYaw - cam.yaw;
      const ct = Math.cos(theta), st = Math.sin(theta);
      const sx = sunDir.x * ct + sunDir.z * st;
      const syy = sunDir.y;
      const sz = -sunDir.x * st + sunDir.z * ct;
      sunCamX = sx * lut.refRight.x + syy * lut.refRight.y + sz * lut.refRight.z;
      sunCamY = sx * lut.refUp.x + syy * lut.refUp.y + sz * lut.refUp.z;
      sunCamZ = sx * lut.refForward.x + syy * lut.refForward.y + sz * lut.refForward.z;
    }

    for (let idx = 0, p = 0; idx < S * S; idx++, p += 4) {
      if (!lut.valid[idx]) { out[p + 3] = 0; continue; }

      let ux = lut.u0[idx] - shiftU;
      if (ux < 0) ux += TW; else if (ux >= TW) ux -= TW;
      const ti = (lut.v0[idx] * TW + ux) * 4;

      let nd = 0, twilight = 0, L = 0;
      if (sunDir) {
        nd = lut.nX[idx] * sunCamX + lut.nY[idx] * sunCamY + lut.nZ[idx] * sunCamZ;
        const daylight = Math.max(0, nd);
        // 昼侧平滑增亮，夜侧保留很低的环境微光，地球轮廓仍可辨认。
        L = 0.24 + 1.02 * Math.sqrt(daylight);
        const band = Math.abs(nd);
        if (band < 0.14) {
          const t = 1 - band / 0.14;
          twilight = t * t * (3 - 2 * t);                 // 晨昏线附近的柔和暖色散射带
        }
      } else {
        L = lut.lit[idx] / 100;                           // 未传 sunDir：保持原有相机空间固定光向
      }
      const k = U.smooth(U.clamp((L - 0.10) / 0.50, 0, 1));
      const nr = sunDir ? 0.22 : 0.56;
      const ng = sunDir ? 0.27 : 0.62;
      const nb = sunDir ? 0.40 : 0.78;
      const rK = U.lerp(nr, day * L, k);
      const gK = U.lerp(ng, day * L, k);
      const bK = U.lerp(nb, day * L, k);

      let r = texData[ti] * rK;
      let g = texData[ti + 1] * gK;
      let b = texData[ti + 2] * bK;

      // 云层
      if (withClouds) {
        let cu = lut.cuA[idx] - shiftC - Math.round(driftPix * lut.dirA[idx]);
        while (cu < 0) cu += CW;
        while (cu >= CW) cu -= CW;
        const ca = cloudA[(lut.cvA[idx] * CW + cu) * 4 + 3];
        if (ca > 8) {
          const a = ca / 255;
          const cb = U.lerp(196, 255, k);
          const cloudLit = sunDir ? U.lerp(0.30, 1, k) : 1;
          r += (cb * cloudLit - r) * a;
          g += (cb * cloudLit - g) * a;
          b += (Math.min(255, cb * 1.02) * cloudLit - b) * a;
        }
      }

      if (sunDir && twilight > 0) {
        // 少量橙红色前向散射，只出现在昼夜交界，不改变昼半球主色。
        r += 20 * twilight;
        g += 9 * twilight;
        b += 2 * twilight;
      }

      out[p] = r > 255 ? 255 : r;
      out[p + 1] = g > 255 ? 255 : g;
      out[p + 2] = b > 255 ? 255 : b;
      out[p + 3] = 255;
    }

    bufCtx.putImageData(bufImg, 0, 0);

    const c0 = T.project(cam, T.v3(0, 0, 0), w, h);
    const dist = Math.hypot(cam.eye.x, cam.eye.y, cam.eye.z);
    const silR = (h * 0.5) / Math.tan(cam.fov * 0.5) * (R / Math.sqrt(Math.max(1e-6, dist * dist - R * R)));

    ctx.save();
    ctx.beginPath();
    ctx.arc(c0.x, c0.y, silR * 1.002, 0, U.TAU);
    ctx.clip();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'medium';
    ctx.drawImage(bufCv, c0.x - silR, c0.y - silR, silR * 2, silR * 2);
    ctx.restore();

    return { cx: c0.x, cy: c0.y, r: silR };
  };
  /** 按经纬度取地表贴图颜色（供其他模型复用） */
  E.sampleSurface = (lat, lon) => {
    bakeSurface();
    if (!texData) return '#3f7d54';
    let u0 = Math.round(((lon + 180) / 360) * TW) % TW;
    if (u0 < 0) u0 += TW;
    let v0 = Math.round(((90 - lat) / 180) * (TH - 1));
    v0 = U.clamp(v0, 0, TH - 1);
    // 3×3 平均，避免逐面采样产生马赛克
    let r = 0, g2 = 0, b = 0, n = 0;
    for (let dy = -1; dy <= 1; dy++) {
      const vv = U.clamp(v0 + dy, 0, TH - 1);
      for (let dx = -1; dx <= 1; dx++) {
        let uu = u0 + dx;
        if (uu < 0) uu += TW; else if (uu >= TW) uu -= TW;
        const i = (vv * TW + uu) * 4;
        r += texData[i]; g2 += texData[i + 1]; b += texData[i + 2]; n++;
      }
    }
    return `rgb(${Math.round(r / n)},${Math.round(g2 / n)},${Math.round(b / n)})`;
  };

  E.landPolygonsRaw = () => E._land || [];
  G.realGlobe = E;
})(window.GEO);















