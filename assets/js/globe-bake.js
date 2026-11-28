/* =========================================================
   写实地球渲染器（方案 A）
   1) 启动时烘焙一张 1024×512 等经纬贴图（平滑海岸线）
   2) 按当前俯仰角预计算「屏幕像素 → 球面经纬 + 光照」查找表
   3) 每帧仅做贴图采样 + 光照，逐像素输出
   ========================================================= */
(function (G) {
  'use strict';
  const U = G.util;
  const T = G.td;
  const E = G.earth;

  const TW = 1024, TH = 512;

  /* ---------------- 1. 烘焙贴图 ---------------- */
  let texCanvas = null, texData = null;

  const bakeTexture = () => {
    if (texCanvas) return;
    const cv = document.createElement('canvas');
    cv.width = TW; cv.height = TH;
    const c = cv.getContext('2d');

    // 海洋底色：赤道暖、两极冷、深海暗
    const og = c.createLinearGradient(0, 0, 0, TH);
    og.addColorStop(0, '#13466e');
    og.addColorStop(0.28, '#1a6a97');
    og.addColorStop(0.5, '#2292c2');
    og.addColorStop(0.72, '#1a6a97');
    og.addColorStop(1, '#13466e');
    c.fillStyle = og;
    c.fillRect(0, 0, TW, TH);

    // 海洋纹理（大尺度洋流色差）
    for (let i = 0; i < 900; i++) {
      const x = Math.random() * TW, y = Math.random() * TH;
      const r = 18 + Math.random() * 60;
      const g2 = c.createRadialGradient(x, y, 0, x, y, r);
      const a = 0.02 + Math.random() * 0.035;
      g2.addColorStop(0, `rgba(90,190,255,${a})`);
      g2.addColorStop(1, 'rgba(90,190,255,0)');
      c.fillStyle = g2;
      c.beginPath(); c.arc(x, y, r, 0, U.TAU); c.fill();
    }

    const toXY = (lon, lat) => [((lon + 180) / 360) * TW, ((90 - lat) / 180) * TH];

    // 大陆
    const LAND = E.landPolygonsRaw();
    LAND.forEach((poly, pi) => {
      c.beginPath();
      poly.forEach(([lon, lat], i) => {
        const [x, y] = toXY(lon, lat);
        if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
      });
      c.closePath();

      // 按纬度上色：热带深绿、温带黄绿、干旱带沙黄
      let sLat = 0;
      for (const [, la] of poly) sLat += la;
      const mLat = sLat / poly.length;
      const isDesert =
        (mLat > 8 && mLat < 40 && pi === 3) ||
        (mLat > -38 && mLat < -14 && pi === 6) ||
        (mLat > 33 && mLat < 52 && pi === 5);

      const lg = c.createLinearGradient(0, 0, 0, TH);
      if (isDesert) {
        lg.addColorStop(0, '#c2b183');
        lg.addColorStop(0.45, '#d9c187');
        lg.addColorStop(0.55, '#e0cb93');
        lg.addColorStop(1, '#c2b183');
      } else {
        lg.addColorStop(0, '#93a48c');
        lg.addColorStop(0.32, '#5d9e63');
        lg.addColorStop(0.5, '#4f9459');
        lg.addColorStop(0.68, '#66a562');
        lg.addColorStop(1, '#93a48c');
      }
      c.fillStyle = lg;
      c.fill();
      c.strokeStyle = isDesert ? 'rgba(235,220,180,.35)' : 'rgba(190,230,180,.28)';
      c.lineWidth = 1.2;
      c.stroke();
    });

    // 陆地纹理：山脉/森林斑块
    c.save();
    c.globalCompositeOperation = 'overlay';
    for (let i = 0; i < 2600; i++) {
      const x = Math.random() * TW, y = Math.random() * TH;
      const lon = (x / TW) * 360 - 180;
      const lat = 90 - (y / TH) * 180;
      if (!E.isLand(lat, lon)) continue;
      const r = 3 + Math.random() * 14;
      const g3 = c.createRadialGradient(x, y, 0, x, y, r);
      const dark = Math.random() > 0.5;
      g3.addColorStop(0, dark ? 'rgba(40,60,30,.30)' : 'rgba(200,190,140,.26)');
      g3.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g3;
      c.beginPath(); c.arc(x, y, r, 0, U.TAU); c.fill();
    }
    c.restore();

    // 极地冰盖（带扰动边缘）
    const ice = (south) => {
      c.save();
      c.beginPath();
      const y0 = south ? TH : 0;
      c.moveTo(0, y0);
      for (let x = 0; x <= TW; x += 8) {
        const lon = (x / TW) * 360 - 180;
        const wob = U.fbm(lon * 0.05, south ? 9 : 3, 3) * 10;
        const edgeLat = (south ? -66 : 66) + wob;
        const y = ((90 - edgeLat) / 180) * TH;
        c.lineTo(x, y);
      }
      c.lineTo(TW, y0);
      c.closePath();
      const g4 = c.createLinearGradient(0, south ? TH * 0.78 : 0, 0, south ? TH : TH * 0.22);
      g4.addColorStop(0, 'rgba(245,250,255,.96)');
      g4.addColorStop(0.65, 'rgba(230,242,252,.80)');
      g4.addColorStop(1, 'rgba(220,235,248,.05)');
      c.fillStyle = g4;
      c.fill();
      c.restore();
    };
    ice(false);
    ice(true);

    texCanvas = cv;
    texData = c.getImageData(0, 0, TW, TH).data;
  };

  /* ---------------- 2. 查找表 ---------------- */
  const lutCache = new Map();

  const buildLUT = (cam, R, S, pitchKey) => {
    const key = pitchKey + '|' + S + '|' + R.toFixed(3);
    const hit = lutCache.get(key);
    if (hit) return hit;

    const u0 = new Int32Array(S * S);
    const v0 = new Int32Array(S * S);
    const lit = new Uint8Array(S * S);
    const valid = new Uint8Array(S * S);

    const eye = cam.eye;
    const eyeLen2 = eye.x * eye.x + eye.y * eye.y + eye.z * eye.z;
    const dist = Math.sqrt(eyeLen2);
    // 使查找表恰好覆盖球的屏幕剪影
    const k = R / Math.sqrt(Math.max(1e-6, dist * dist - R * R));
    // 光照固定在相机坐标系（地球自转时明暗相对相机不变）
    const lightCam = T.norm(T.v3(-0.42, 0.36, 0.84));

    for (let j = 0; j < S; j++) {
      const ndcY = (1 - 2 * (j + 0.5) / S) * k;
      for (let i = 0; i < S; i++) {
        const ndcX = (2 * (i + 0.5) / S - 1) * k;
        // 射线方向
        const dx = cam.forward.x + cam.right.x * ndcX + cam.up.x * ndcY;
        const dy = cam.forward.y + cam.right.y * ndcX + cam.up.y * ndcY;
        const dz = cam.forward.z + cam.right.z * ndcX + cam.up.z * ndcY;
        const dl = Math.hypot(dx, dy, dz) || 1;
        const ex = dx / dl, ey = dy / dl, ez = dz / dl;

        // 与单位球求交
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
        u0[idx] = Math.round(((lon + Math.PI) / (Math.PI * 2)) * TW);
        v0[idx] = Math.round(((Math.PI / 2 - lat) / Math.PI) * (TH - 1));
        // 法向转到相机坐标系后与固定光向点乘
        const ncx = nx * cam.right.x + ny * cam.right.y + nz * cam.right.z;
        const ncy = nx * cam.up.x + ny * cam.up.y + nz * cam.up.z;
        const ncz = nx * cam.forward.x + ny * cam.forward.y + nz * cam.forward.z;
        const d = Math.max(0, ncx * lightCam.x + ncy * lightCam.y + ncz * lightCam.z);
        lit[idx] = Math.round(U.clamp(0.30 + 0.85 * d, 0, 1.55) * 100);
      }
    }

    const out = { S, u0, v0, lit, valid };
    lutCache.set(key, out);
    if (lutCache.size > 8) lutCache.delete(lutCache.keys().next().value);
    return out;
  };

  /* ---------------- 3. 每帧绘制 ---------------- */
  let bufCanvas = null, bufCtx = null, bufData = null, bufS = 0;

  E.drawRealistic = (ctx, cam, w, h, R, opt = {}) => {
    bakeTexture();

    const S = opt.sample || (w > 720 ? 300 : 220);
    const key = (cam.dist).toFixed(2) + '|' + cam.pitch.toFixed(3);
    const lut = buildLUT(cam, R, S, key);

    if (bufS !== S) {
      bufCanvas = document.createElement('canvas');
      bufCanvas.width = S; bufCanvas.height = S;
      bufCtx = bufCanvas.getContext('2d');
      bufData = bufCtx.createImageData(S, S);
      bufS = S;
    }
    const out = bufData.data;

    // 水平旋转量（贴图列偏移）
    const rot = ((cam.yaw / (Math.PI * 2)) % 1 + 1) % 1;
    const shift = Math.round(rot * TW);

    // 昼夜混合色（晨昏带偏冷）
    const dayR = 1.18, dayG = 1.15, dayB = 1.10;
    const nightR = 0.20, nightG = 0.24, nightB = 0.36;

    for (let idx = 0, p = 0; idx < S * S; idx++, p += 4) {
      if (!lut.valid[idx]) { out[p + 3] = 0; continue; }
      let ux = lut.u0[idx] - shift;
      if (ux < 0) ux += TW;
      else if (ux >= TW) ux -= TW;
      const ti = (lut.v0[idx] * TW + ux) * 4;

      const L = lut.lit[idx] / 100;
      // 平滑晨昏：L<0.5 时向夜色过渡
      const k = U.smooth(U.clamp((L - 0.12) / 0.55, 0, 1));
      const rK = U.lerp(nightR, dayR * L, k);
      const gK = U.lerp(nightG, dayG * L, k);
      const bK = U.lerp(nightB, dayB * L, k);

      out[p] = texData[ti] * rK;
      out[p + 1] = texData[ti + 1] * gK;
      out[p + 2] = texData[ti + 2] * bK;
      out[p + 3] = 255;
    }

    bufCtx.putImageData(bufData, 0, 0);

    // 计算球的屏幕包围盒
    const c0 = T.project(cam, T.v3(0, 0, 0), w, h);
    const dist = Math.hypot(cam.eye.x, cam.eye.y, cam.eye.z);
    const silR = (h * 0.5) / Math.tan(cam.fov * 0.5) * (R / Math.sqrt(Math.max(1e-6, dist * dist - R * R)));
    const boxW = silR * 2;

    ctx.save();
    ctx.beginPath();
    ctx.arc(c0.x, c0.y, silR * 1.002, 0, U.TAU);
    ctx.clip();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bufCanvas, c0.x - silR, c0.y - silR, boxW, boxW);
    ctx.restore();

    return { cx: c0.x, cy: c0.y, r: silR };
  };

  /** 供贴图烘焙使用的大陆数据 */
  E.landPolygonsRaw = () => E._land || [];

  G.realGlobe = E;
})(window.GEO);





