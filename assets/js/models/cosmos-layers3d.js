/* =========================================================
   模型 03 · 地球圈层结构（重制版）
   3D 剖切 + 真实地表外壳 + 地核热辐射 + 地震波速度剖面
   ========================================================= */
(function (G) {
  'use strict';
  const U = G.util;
  const T = G.td;
  const E = G.earth;

  const R_EARTH = 6371;

  const LAYERS = [
    {
      id: 'crust', name: '地壳', en: 'Crust', r: 1.0, rIn: 0.9647, d0: 0, d1: 33,
      color: '#6f9c5c', depth: '0 – 33 km', state: '固态（岩石）', comp: '氧、硅、铝',
      note: '厚度不均：大陆约 33 km，海洋仅 6 km。是岩石圈的一部分。图上为便于观察，地壳厚度已放大显示。'
    },
    {
      id: 'mantle', name: '地幔', en: 'Mantle', r: 0.9647, rIn: 0.5463, d0: 33, d1: 2900,
      color: '#c0722f', depth: '33 – 2900 km', state: '固态（可塑性流动）', comp: '铁、镁硅酸盐',
      note: '体积最大。上地幔顶部的软流层是岩浆发源地，也是板块运动的动力来源。'
    },
    {
      id: 'outer', name: '外核', en: 'Outer Core', r: 0.5463, rIn: 0.1916, d0: 2900, d1: 5150,
      color: '#d94f2b', depth: '2900 – 5150 km', state: '液态（熔融金属）', comp: '铁、镍（液态）',
      note: '液态铁镍对流产生地磁场；横波无法通过，形成地震波阴影区。'
    },
    {
      id: 'inner', name: '内核', en: 'Inner Core', r: 0.1916, rIn: 0, d0: 5150, d1: 6371,
      color: '#ffcf5c', depth: '5150 – 6371 km', state: '固态（超高压）', comp: '铁、镍（固态）',
      note: '温度约 5000 ℃，但巨大压力使其保持固态，自转与地壳略有差异。'
    }
  ];

  /* 地震波速度：PREM 参考地球模型（Dziewonski & Anderson, 1981）的离散采样值。
     形态与人教版必修一「地震波传播速度与地球内部圈层」示意图一致：
       · 33 km   莫霍面   P 6.9 → 8.1  S 3.9 → 4.5（地壳/地幔分界）
       · 2900 km 古登堡面 P 13.7 → 8.1 S 7.26 → 0 （外核液态，横波不能通过）
       · 5150 km 莱曼面   P 10.4 → 11.0 S 0 → 3.5 （内核固态，横波重新出现）
     同一深度连写两行 = 该不连续面两侧的跳变，画图时会画成近乎垂直的台阶。 */
  const VELO = [
    [0, 5.80, 3.20], [15, 5.90, 3.28], [24, 6.40, 3.70],
    [33, 6.90, 3.90],                       // 地壳底部
    [33, 8.10, 4.50],                       // 莫霍面
    [80, 8.08, 4.47], [220, 8.56, 4.64], [400, 8.90, 4.77],
    [410, 9.13, 4.93],                      // 410 km 不连续面
    [600, 10.16, 5.55],
    [660, 10.27, 5.57],                     // 660 km 不连续面
    [771, 11.07, 6.13], [1000, 11.46, 6.37], [1500, 12.03, 6.64],
    [2000, 12.53, 6.89], [2500, 13.06, 7.14],
    [2900, 13.72, 7.26],                    // 古登堡面（地幔底）
    [2900, 8.06, 0.00],                     // 外核顶：P 骤降、S 归零
    [3480, 9.51, 0.00], [4000, 9.90, 0.00], [4500, 10.24, 0.00],
    [5150, 10.36, 0.00],                    // 莱曼面（外核底）
    [5150, 11.03, 3.50],                    // 内核顶：P 回升、S 重出
    [5500, 11.13, 3.56], [6000, 11.26, 3.62], [6371, 11.30, 3.67]
  ];

  /* 教材示意图（人教版必修一「地震波传播速度与地球内部圈层」）的简化折线：
     · 只保留两个不连续面的突变，段内直线连接
     · 横波在外核消失后「不再回来」——教材不画内核里 S 波重新出现的那一段
     真实数据看 PREM，一键可切。 */
  const TEXTBOOK = [
    [0, 8.50, 4.60],
    [33, 8.90, 4.80],
    [2900, 13.60, 7.40],
    [2900, 9.20, 0.00],
    [5150, 10.30, 0.00],
    [6371, 11.20, 0.00]
  ];

  let textbookMode = false;      // false = PREM 参考模型；true = 教材示意图

  const veloAt = (d, i) => {
    const T = textbookMode ? TEXTBOOK : VELO;
    if (d <= 0) return T[0][i];
    if (d >= R_EARTH) return T[T.length - 1][i];
    let k = 0;
    for (let m = 1; m < T.length; m++) if (T[m][0] <= d) k = m;
    let n = k + 1;
    while (n < T.length && T[n][0] === T[k][0]) n++;   // 跳过同一深度的另一半
    if (n >= T.length) return T[k][i];
    const a = T[k], b = T[n];
    const t = (d - a[0]) / (b[0] - a[0]);
    return a[i] + (b[i] - a[i]) * t;
  };
  const vpAt = (d) => veloAt(d, 1);
  const vsAt = (d) => veloAt(d, 2);

  /* 剖面采样：每 10 km 一点，三个不连续面两侧各补一点，
     让跳变画成近乎垂直的台阶，而不是一段斜线 */
  let CURVE_D = (() => {
    const a = [];
    for (let d = 0; d <= R_EARTH; d += 10) a.push(d);
    for (const b of [33, 2900, 5150]) a.push(b - 0.5, b + 0.5);
    return a.sort((x, y) => x - y);
  })();
  const rebuildCurve = () => {
    const a = [];
    for (let d = 0; d <= R_EARTH; d += 10) a.push(d);
    for (const b of [33, 2900, 5150]) a.push(b - 0.5, b + 0.5);
    CURVE_D = a.sort((x, y) => x - y);
  };
  const tempAt = (d) => {
    if (d < 33) return 20 + (d / 33) * 880;
    if (d < 2900) return 900 + ((d - 33) / (2900 - 33)) * 3100;
    if (d < 5150) return 4000 + ((d - 2900) / (5150 - 2900)) * 1000;
    return 5000 + ((d - 5150) / (6371 - 5150)) * 1000;
  };

  G.models_impl = G.models_impl || {};

  G.models_impl['earth-layers'] = function (root, ctxInfo) {
    const accent = ctxInfo.accent;
    const compactLayout = window.innerWidth <= 780;
    const { box, shell, hintEl } = U.stageShell(root, {
      accent,
      hint: compactLayout
        ? '单指拖动旋转 · 点击圈层 · 滑块/下方曲线调深度'
        : '拖动旋转 · Ctrl+滚轮缩放 · 点击圈层 · 拖动深度指针',
      dragHint: compactLayout ? '' : '拖动旋转 · 双击重置视角',
      hintRight: '3D 剖切 + 地震波'
    });

    const cam = { yaw: U.rad(208), pitch: 0.16, dist: 2.95 };
    const light = T.norm(T.v3(-0.5, 0.6, 0.72));
    let selected = 'mantle';
    let hover = null;
    let spin = false;
    let cut = 58;
    let cutStart = 18;
    let waveOn = false;
    let waveT = 0;
    let probeDepth = 1200;      // 深度指针
    let showChart = true;
    let hits = [];
    let lastT = 0;
    let stripWrap = null, stripCanvas = null, drawStrip = null;
    if (compactLayout) {
      stripWrap = U.el('div', '');
      stripWrap.style.cssText = 'padding:10px 12px 12px;border-top:1px solid rgba(148,180,255,.14);background:rgba(8,13,26,.55);';
      stripCanvas = document.createElement('canvas');
      stripCanvas.style.cssText = 'display:block;width:100%;height:238px;border-radius:10px;touch-action:none;cursor:crosshair;';
      stripCanvas.setAttribute('aria-label', '地震波速度随深度的变化：P 波与 S 波');
      stripWrap.appendChild(stripCanvas);
      box.insertAdjacentElement('afterend', stripWrap);
    }

    /* ---- 圈层球面 ---- */
    const shellFaces = (L, segLon, segLat) => {
      const faces = [];
      for (let i = 0; i < segLat; i++) {
        const lat0 = -90 + (180 * i) / segLat;
        const lat1 = -90 + (180 * (i + 1)) / segLat;
        for (let j = 0; j < segLon; j++) {
          const lon0 = cutStart + cut + (360 - cut) * (j / segLon);
          const lon1 = cutStart + cut + (360 - cut) * ((j + 1) / segLon);
          const P = (la, lo, rad) => {
            const a = U.rad(la), b = U.rad(lo);
            return T.v3(rad * Math.cos(a) * Math.sin(b), rad * Math.sin(a), rad * Math.cos(a) * Math.cos(b));
          };
          const p00 = P(lat0, lon0, L.r), p01 = P(lat0, lon1, L.r);
          const p11 = P(lat1, lon1, L.r), p10 = P(lat1, lon0, L.r);
          const c = T.v3(
            (p00.x + p01.x + p11.x + p10.x) / 4,
            (p00.y + p01.y + p11.y + p10.y) / 4,
            (p00.z + p01.z + p11.z + p10.z) / 4
          );
          const normal = T.norm(c);
          const mLat = (lat0 + lat1) / 2;
          const mLon = (lon0 + lon1) / 2;

          let base;
          if (L.id === 'crust') {
            // 平滑的大陆/海洋着色（多点采样避免马赛克）
            const dd = 2.4;
            let lf = E.isLand(mLat, mLon) ? 0.40 : 0;
            lf += E.isLand(mLat + dd, mLon) ? 0.15 : 0;
            lf += E.isLand(mLat - dd, mLon) ? 0.15 : 0;
            lf += E.isLand(mLat, mLon + dd) ? 0.15 : 0;
            lf += E.isLand(mLat, mLon - dd) ? 0.15 : 0;
            const sea = U.mix('#0e3d63', '#1a6b9e', U.clamp(0.5 + 0.5 * U.fbm(mLon * 0.03, mLat * 0.03, 2), 0, 1));
            const land = U.mix('#3e7f4c', '#8d9a55', U.clamp(0.5 + 0.5 * U.fbm(mLon * 0.05 + 3, mLat * 0.05, 2), 0, 1));
            base = U.mix(sea, land, U.smooth(lf));
            // 极地冰盖
            if (Math.abs(mLat) > 70) base = U.mix(base, '#dfeaf4', U.clamp((Math.abs(mLat) - 70) / 16, 0, 1));
          } else {
            base = L.color;
          }
          faces.push({
            pts: [p00, p01, p11, p10],
            color: T.shade(base, normal, light, 0.68, 0.46),
            normal, center: c, lat: mLat, lon: mLon
          });
        }
      }
      return faces;
    };

    /* ---- 剖切面 ---- */
    const cutFace = (L, lonDeg) => {
      const pts = [];
      const N = 30;
      for (let i = 0; i <= N; i++) {
        const lat = -90 + (180 * i) / N;
        pts.push(E.latLonToPoint(lat, lonDeg, L.r));
      }
      for (let i = N; i >= 0; i--) {
        const lat = -90 + (180 * i) / N;
        pts.push(E.latLonToPoint(lat, lonDeg, L.rIn || 0.0005));
      }
      return pts;
    };

    const draw = (c, w, h, t) => {
      const dt = lastT ? Math.min(0.05, t - lastT) : 0.016;
      lastT = t;
      if (spin) cam.yaw += dt * 0.035;

      const wide = w > 780;
      const sceneW = wide ? w * 0.62 : w;
      const cxScene = sceneW * 0.5;

      c.clearRect(0, 0, w, h);
      const bg = c.createRadialGradient(cxScene, h * 0.5, 0, cxScene, h * 0.5, Math.max(w, h) * 0.85);
      bg.addColorStop(0, '#08101c');
      bg.addColorStop(1, '#02040a');
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);

      const cm = T.camera({ ...cam, target: T.v3(0, 0, 0) });
      T.starfield(c, cm, w, h, 11, 110);

      // 大气辉光
      const c0 = T.project(cm, T.v3(0, 0, 0), w, h);
      const dist = Math.hypot(cm.eye.x, cm.eye.y, cm.eye.z);
      const silR = (h * 0.5) / Math.tan(cm.fov * 0.5) * (1 / Math.sqrt(Math.max(1e-6, dist * dist - 1)));
      const offX = cxScene - c0.x;

      c.save();
      c.translate(offX, 0);
      const c0s = T.project(cm, T.v3(0, 0, 0), w, h);
      E.atmosphere(c, cm, w, h, 1, 'rgba(110,190,255,', 0.65);

      hits = [];
      const segs = { crust: [80, 56], mantle: [76, 44], outer: [68, 36], inner: [56, 30] };

      /* ---- 真实地表：先画卫星地球，再把楔形挖掉 ---- */
      {
        const merA = [], merB = [];
        for (let la = -90; la <= 90; la += 6) {
          merA.push(T.project(cm, E.latLonToPoint(la, cutStart, 1.001), w, h));
          merB.push(T.project(cm, E.latLonToPoint(la, cutStart + cut, 1.001), w, h));
        }
        c.save();
        c.beginPath();
        c.arc(c0s.x, c0s.y, silR * 1.004, 0, U.TAU);
        c.moveTo(merA[0].x, merA[0].y);
        for (let i = 1; i < merA.length; i++) c.lineTo(merA[i].x, merA[i].y);
        for (let i = merB.length - 1; i >= 0; i--) c.lineTo(merB[i].x, merB[i].y);
        c.closePath();
        c.clip('evenodd');                      // 圆内、去掉楔形
        E.drawRealistic(c, cm, w, h, 1, {
          sample: wide ? 360 : 240,
          time: t,
          clouds: true,
          cloudWind: 1
        });
        c.restore();
      }
      const shells = LAYERS.map((L) => ({ L, faces: shellFaces(L, segs[L.id][0], segs[L.id][1]) }));

      // 1) 背面
      for (const s of shells) {
        const back = s.faces.filter((f) => T.dot(f.normal, T.norm(T.sub(cm.eye, f.center))) < 0);
        // 球面由真实地球负责，这里不画
        for (const lon of [cutStart, cutStart + cut]) {
          const qs = cutFace(s.L, lon).map((p) => T.project(cm, p, w, h));
          if (!qs.every((q) => q.on)) continue;
          c.beginPath();
          c.moveTo(qs[0].x, qs[0].y);
          for (let i = 1; i < qs.length; i++) c.lineTo(qs[i].x, qs[i].y);
          c.closePath();
          c.fillStyle = U.mix(s.L.color, '#000000', 0.18);
          c.fill();
        }
      }

      // 2) 正面
      for (let k = shells.length - 1; k >= 0; k--) {
        const s = shells[k];
        const front = s.faces.filter((f) => T.dot(f.normal, T.norm(T.sub(cm.eye, f.center))) >= 0);
        // 同上

        // 层界：截面上的边界线
        for (const lon of [cutStart, cutStart + cut]) {
          const ring = [];
          for (let i = 0; i <= 40; i++) {
            const lat = -90 + (180 * i) / 40;
            ring.push(E.latLonToPoint(lat, lon, s.L.r * 1.001));
          }
          const rq = ring.map((p) => T.project(cm, p, w, h));
          if (rq.every((q) => q.on)) {
            c.beginPath();
            c.moveTo(rq[0].x, rq[0].y);
            for (let i = 1; i < rq.length; i++) c.lineTo(rq[i].x, rq[i].y);
            c.strokeStyle = 'rgba(255,255,255,.34)';
            c.lineWidth = 1.2;
            c.stroke();
          }
        }

        // 剖切面（带径向渐变）
        for (const lon of [cutStart, cutStart + cut]) {
          const pts3 = cutFace(s.L, lon);
          const qs = pts3.map((p) => T.project(cm, p, w, h));
          if (!qs.every((q) => q.on)) continue;
          c.beginPath();
          c.moveTo(qs[0].x, qs[0].y);
          for (let i = 1; i < qs.length; i++) c.lineTo(qs[i].x, qs[i].y);
          c.closePath();

          const midR = ((s.L.r + s.L.rIn) / 2);
          const pc = T.project(cm, E.latLonToPoint(0, lon, midR), w, h);
          const pg = c.createRadialGradient(pc.x, pc.y, 2, pc.x, pc.y, silR * midR * 1.15);
          const base = U.mix(s.L.color, '#ffffff', 0.10);
          pg.addColorStop(0, U.mix(base, '#000000', 0.30));
          pg.addColorStop(0.7, base);
          pg.addColorStop(1, U.mix(base, '#000000', 0.10));
          c.fillStyle = pg;
          c.fill();
          c.strokeStyle = 'rgba(255,255,255,.18)';
          c.lineWidth = 0.8;
          c.stroke();
        }
      }

      // 3) 地核热辐射
      {
        const coreP = T.project(cm, T.v3(0, 0, 0), w, h);
        const rr = silR * 0.42;
        c.save();
        c.globalCompositeOperation = 'lighter';
        const hg = c.createRadialGradient(coreP.x, coreP.y, 0, coreP.x, coreP.y, rr);
        hg.addColorStop(0, 'rgba(255,140,40,.30)');
        hg.addColorStop(0.5, 'rgba(220,90,30,.14)');
        hg.addColorStop(1, 'rgba(180,60,20,0)');
        c.fillStyle = hg;
        c.beginPath(); c.arc(coreP.x, coreP.y, rr, 0, U.TAU); c.fill();
        c.restore();
      }

      // 4) 深度指针（在剖面上画一圈）
      {
        const rr = U.clamp(1 - probeDepth / R_EARTH, 0.02, 0.995);
        const pts3 = [];
        for (let i = 0; i <= 40; i++) {
          const lat = -90 + (180 * i) / 40;
          pts3.push(E.latLonToPoint(lat, cutStart + 2, rr));
        }
        const qs = pts3.map((p) => T.project(cm, p, w, h));
        const ok = [];
        for (let i = 0; i < qs.length; i++) if (qs[i].on) ok.push(qs[i]);
        if (ok.length > 2) {
          c.save();
          c.strokeStyle = accent;
          c.lineWidth = 1.8;
          c.setLineDash([5, 4]);
          c.shadowColor = accent;
          c.shadowBlur = 8;
          c.beginPath();
          c.moveTo(ok[0].x, ok[0].y);
          for (let i = 1; i < ok.length; i++) c.lineTo(ok[i].x, ok[i].y);
          c.stroke();
          c.restore();
        }
      }

      // 5) 地震波
      if (waveOn) {
        waveT += dt * 0.55;
        if (waveT > 1.7) waveT = 0;
        const origin = E.latLonToPoint(28, cutStart + cut * 0.5, 0.99);
        for (let i = 0; i < 4; i++) {
          const rr = (waveT - i * 0.17) * 1.1;
          if (rr <= 0) continue;
          const oq = T.project(cm, origin, w, h);
          if (!oq.on) continue;
          c.save();
          c.globalAlpha = Math.max(0, 0.22 * (1 - rr * 0.8));
          c.strokeStyle = i % 2 ? '#ffd166' : '#8fd4ff';
          c.lineWidth = 1.4;
          c.beginPath();
          c.arc(oq.x, oq.y, oq.scale * rr, 0, U.TAU);
          c.stroke();
          c.restore();
        }
        const oq = T.project(cm, origin, w, h);
        if (oq.on) {
          U.glowDot(c, oq.x, oq.y, 3.6, '#ff5a5a', 16);
          U.text(c, '震源', oq.x + 9, oq.y - 9, { size: 9, color: '#ff9a9a', weight: 600, shadow: 4 });
        }
      }

      // 6) 圈层标注
      LAYERS.forEach((L, li) => {
        const midR = ((L.r + (L.rIn || 0)) / 2) * 0.995;
        // 标签沿子午线错开：地壳/地幔在上，外核/内核往下拉，避免叠在一起
        const latPick = [62, 8, -50, -84][li] ?? 0;
        const p = E.latLonToPoint(latPick, cutStart + 6, midR);
        const anchor = T.project(cm, p, w, h);
        if (!anchor.on) return;
        // 内核半径小、投影落在球心附近，标签必然和外核挤；挪到球外右下角再拉回来
        const isInner = L.id === 'inner';
        const q = isInner
          ? { x: c0s.x + silR * 0.95, y: c0s.y + silR * 0.66, on: true }
          : anchor;
        const isSel = selected === L.id;
        c.save();
        c.strokeStyle = isSel ? '#fff' : U.rgba(L.color, 0.85);
        c.lineWidth = isSel ? 1.6 : 1;
        c.beginPath();
        const dx = 22 + li * 22;      // 越靠内的层，引线越长，标签才不叠
        c.moveTo(anchor.x, anchor.y);
        if (isInner) {
          c.lineTo(q.x - 30, q.y + 7);
          c.lineTo(q.x - 8, q.y + 7);
        } else {
          c.lineTo(q.x + dx * 0.5, q.y - 8);
          c.lineTo(q.x + dx, q.y - 8);
        }
        c.stroke();
        c.restore();
        U.text(c, L.name, isInner ? q.x : q.x + dx + 6, isInner ? q.y + 7 : q.y - 9, {
          size: isSel ? 11 : 9.5, weight: isSel ? 700 : 500,
          color: isSel ? '#fff' : 'rgba(235,242,255,.88)', shadow: 4
        });
      });

      c.restore();

      /* ---- 右侧：地震波速度剖面 ---- */
      if (wide && showChart) {
        drawChart(c, w, h, w * 0.645, w * 0.335);
      }

      /* ---- HUD ---- */
      if (wide) {
        U.text(c, '地球圈层 · 三维剖切', 16, 22, { size: 12.5, weight: 700, color: '#e8f0ff' });
        U.text(c, '拖动旋转 · Ctrl+滚轮缩放 · 点击圈层', 16, 40, { size: 9.5, color: 'rgba(140,168,210,.8)' });
        U.text(c, '注：地壳真实厚度仅占半径 0.5%，图中已放大以便观察', sceneW - 18, 26, {
          size: 8.6, align: 'right', color: 'rgba(150,175,205,.72)'
        });
      } else {
        U.text(c, '地球圈层 · 三维剖切', 16, 20, { size: 11.5, weight: 700, color: '#e8f0ff' });
        U.text(c, '注：地壳厚度已放大', w - 12, 20, { size: 8.5, align: 'right', color: 'rgba(150,175,205,.78)' });
        U.text(c, '拖动旋转 · 点击圈层', 16, 38, { size: 9.5, color: 'rgba(140,168,210,.8)' });
      }

      const L = LAYERS.find((x) => x.id === selected) || LAYERS[1];
      const bw = Math.min(250, sceneW - 32);
      const cardH = 100;
      const cardY = h - cardH - 12;
      c.save();
      U.roundRect(c, 14, cardY, bw, cardH, 10);
      c.fillStyle = 'rgba(8,16,30,.9)';
      c.fill();
      c.strokeStyle = U.rgba(L.color, 0.55);
      c.lineWidth = 1;
      c.stroke();
      c.restore();
      U.text(c, L.name + '  ' + L.en, 28, cardY + 22, { size: 13, weight: 800, color: '#fff' });
      U.text(c, L.depth, 28, cardY + 40, { size: 9.6, color: 'rgba(190,210,238,.85)', family: 'ui-monospace, monospace' });
      U.text(c, L.state, 28, cardY + 56, { size: 9.6, color: U.rgba(L.color, 0.95) });
      U.text(c, L.comp, 28, cardY + 72, { size: 9.4, color: 'rgba(150,175,215,.8)' });
      U.text(c, `此刻探测深度 ${Math.round(probeDepth)} km`, 28, cardY + 90, {
        size: 9, color: U.rgba(accent, 0.9)
      });
      if (compactLayout && showChart && drawStrip) drawStrip();
    };

    /* ---- 速度剖面图 ---- */
    const drawChart = (c, w, h, x0, cw) => {
      const y0 = 54, chh = h - 130;
      const padL = 34, padR = 12;
      const plotX = x0 + padL, plotW = cw - padL - padR;

      // 面板
      c.save();
      U.roundRect(c, x0, y0 - 10, cw, chh + 30, 10);
      c.fillStyle = 'rgba(8,15,28,.72)';
      c.fill();
      c.strokeStyle = 'rgba(148,180,255,.16)';
      c.lineWidth = 1;
      c.stroke();
      c.restore();

      U.text(c, '地震波速度随深度的变化', x0 + 12, y0 + 2, {
        size: 10, weight: 700, color: 'rgba(220,234,252,.95)'
      });

      const plotY = y0 + 16, plotH = chh - 20;
      const dToY = (d) => plotY + (d / R_EARTH) * plotH;
      // 0 值留 3px 内缩，免得 S 波归零那一段和坐标轴重合看不出来
      const vToX = (v) => plotX + 3 + (v / 14) * (plotW - 3);

      // 圈层色带
      for (const L of LAYERS) {
        const yy0 = dToY(L.d0), yy1 = dToY(L.d1);
        c.fillStyle = U.rgba(L.color, selected === L.id ? 0.16 : 0.08);
        c.fillRect(plotX, yy0, plotW, yy1 - yy0);
      }

      // 网格
      c.save();
      c.strokeStyle = 'rgba(148,180,255,.10)';
      c.lineWidth = 1;
      for (let d = 0; d <= 6371; d += 1000) {
        const yy = dToY(d);
        c.beginPath(); c.moveTo(plotX, yy); c.lineTo(plotX + plotW, yy); c.stroke();
        U.text(c, d === 0 ? '0 km' : d, plotX - 5, yy, {
          size: 7.6, align: 'right', color: 'rgba(140,168,210,.65)', family: 'ui-monospace, monospace'
        });
      }
      for (let v = 0; v <= 14; v += 4) {
        const xx = vToX(v);
        c.beginPath(); c.moveTo(xx, plotY); c.lineTo(xx, plotY + plotH); c.stroke();
        U.text(c, v, xx, plotY + plotH + 9, {
          size: 7.6, align: 'center', color: 'rgba(140,168,210,.65)', family: 'ui-monospace, monospace'
        });
      }
      c.restore();

      U.text(c, '速度 km/s', plotX + plotW / 2, plotY + plotH + 20, {
        size: 7.4, align: 'center', color: 'rgba(140,168,210,.6)'
      });
      U.text(c, textbookMode ? '教材示意图（简化折线）' : '数据：PREM 参考模型', plotX + plotW, plotY + plotH + 20, {
        size: 7, align: 'right', color: 'rgba(140,168,210,.5)'
      });

      // S 波无法通过区
      {
        const yy0 = dToY(2900), yy1 = dToY(5150);
        c.save();
        c.fillStyle = 'rgba(255,90,90,.10)';
        c.fillRect(plotX, yy0, plotW, yy1 - yy0);
        c.strokeStyle = 'rgba(255,90,90,.35)';
        c.setLineDash([3, 3]);
        c.strokeRect(plotX, yy0, plotW, yy1 - yy0);
        c.restore();
        U.text(c, 'S 波无法通过', plotX + 14, (yy0 + yy1) / 2, {
          size: 7.8, color: 'rgba(255,150,150,.9)', weight: 600
        });
        U.text(c, '（液态外核）', plotX + 14, (yy0 + yy1) / 2 + 11, {
          size: 7.2, color: 'rgba(255,150,150,.62)'
        });
      }

      // 曲线
      const drawCurve = (fn, color, width) => {
        c.save();
        c.strokeStyle = color;
        c.lineWidth = width;
        c.lineJoin = 'round';
        c.beginPath();
        let first = true;
        for (const d of CURVE_D) {
          const xx = vToX(fn(d)), yy = dToY(d);
          if (first) { c.moveTo(xx, yy); first = false; } else c.lineTo(xx, yy);
        }
        c.stroke();
        c.restore();
      };
      drawCurve(vpAt, '#5ab0ff', 2);
      drawCurve(vsAt, '#ffb454', 2);

      // 深度指针
      const py = dToY(probeDepth);
      c.save();
      c.strokeStyle = 'rgba(255,255,255,.55)';
      c.lineWidth = 1;
      c.setLineDash([4, 4]);
      c.beginPath(); c.moveTo(plotX, py); c.lineTo(plotX + plotW, py); c.stroke();
      c.restore();
      U.dot(c, vToX(vpAt(probeDepth)), py, 3, '#5ab0ff');
      U.dot(c, vToX(vsAt(probeDepth)), py, 3, '#ffb454');

      // 图例
      const lx = x0 + 12, ly = plotY + plotH + 34;
      c.save();
      c.fillStyle = '#5ab0ff';
      c.fillRect(lx, ly - 3, 10, 3);
      c.fillStyle = '#ffb454';
      c.fillRect(lx, ly + 9, 10, 3);
      c.restore();
      U.text(c, 'P 波（纵波）', lx + 15, ly, { size: 8.2, color: 'rgba(200,218,245,.9)' });
      U.text(c, 'S 波（横波）', lx + 15, ly + 12, { size: 8.2, color: 'rgba(200,218,245,.9)' });

      // 当前读数
      U.text(c, `${Math.round(probeDepth)} km`, x0 + cw - 12, ly, {
        size: 9.5, align: 'right', color: '#fff', weight: 700, family: 'ui-monospace, monospace'
      });
      const sNow = vsAt(probeDepth);
      const sRead = textbookMode && probeDepth >= 5150 ? 'S 未绘' : `S ${sNow.toFixed(1)}`;
      U.text(c, `P ${vpAt(probeDepth).toFixed(1)} · ${sRead}`, x0 + cw - 12, ly + 12, {
        size: 8, align: 'right', color: 'rgba(180,200,230,.85)', family: 'ui-monospace, monospace'
      });
    };

    /* ---- 窄屏独立紧凑剖面（DOM 画布，位于主舞台画布与控件之间） ---- */
    drawStrip = () => {
      if (!stripCanvas) return;
      const cw = Math.max(280, Math.round(stripCanvas.clientWidth || 332));
      const ch = 238;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const bw = Math.round(cw * dpr), bh = Math.round(ch * dpr);
      if (stripCanvas.width !== bw || stripCanvas.height !== bh) {
        stripCanvas.width = bw;
        stripCanvas.height = bh;
      }
      const c = stripCanvas.getContext('2d');
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, cw, ch);
      const bg = c.createLinearGradient(0, 0, 0, ch);
      bg.addColorStop(0, '#0a1426');
      bg.addColorStop(1, '#060d1a');
      c.fillStyle = bg;
      c.fillRect(0, 0, cw, ch);

      U.text(c, '地震波速度随深度的变化', 12, 17, { size: 11, weight: 700, color: '#e8f0ff' });
      U.text(c, textbookMode ? '教材示意曲线' : 'PREM 参考模型', cw - 12, 17, {
        size: 8.6, align: 'right', color: 'rgba(150,195,235,.86)', weight: 600
      });

      const plotX = 46, plotRight = cw - 12, plotW = plotRight - plotX;
      const plotY = 36, plotBottom = ch - 62, plotH = plotBottom - plotY;
      const dToY = (d) => plotY + (d / R_EARTH) * plotH;
      const vToX = (v) => plotX + 2 + (v / 14) * (plotW - 2);

      // 圈层色带
      for (const L of LAYERS) {
        c.fillStyle = U.rgba(L.color, selected === L.id ? 0.18 : 0.085);
        c.fillRect(plotX, dToY(L.d0), plotW, dToY(L.d1) - dToY(L.d0));
      }

      // 深度轴：只标四个关键深度，保证窄屏不挤
      c.save();
      c.strokeStyle = 'rgba(148,180,255,.13)';
      c.lineWidth = 1;
      for (const d of [0, 2900, 5150, 6371]) {
        const yy = dToY(d);
        c.beginPath(); c.moveTo(plotX, yy); c.lineTo(plotRight, yy); c.stroke();
        U.text(c, d === 0 ? '0' : (d === 6371 ? '6371 km' : String(d)), plotX - 5, yy, {
          size: 8, align: 'right', color: 'rgba(150,178,220,.8)', family: 'ui-monospace, monospace'
        });
      }
      for (const v of [0, 4, 8, 12]) {
        const xx = vToX(v);
        c.beginPath(); c.moveTo(xx, plotY); c.lineTo(xx, plotBottom); c.stroke();
        U.text(c, String(v), xx, plotBottom + 12, {
          size: 8, align: 'center', color: 'rgba(150,178,220,.8)', family: 'ui-monospace, monospace'
        });
      }
      c.restore();
      U.text(c, '速度 km/s', plotX + plotW / 2, plotBottom + 26, {
        size: 8.2, align: 'center', color: 'rgba(150,178,220,.72)'
      });

      // 液态外核 S 波禁区
      {
        const yA = dToY(2900), yB = dToY(5150);
        c.save();
        c.fillStyle = 'rgba(255,90,90,.11)';
        c.fillRect(plotX, yA, plotW, yB - yA);
        c.strokeStyle = 'rgba(255,110,110,.38)';
        c.setLineDash([3, 3]);
        c.strokeRect(plotX, yA, plotW, yB - yA);
        c.restore();
        U.text(c, 'S 波无法通过', plotX + 22, (yA + yB) / 2 - 6, {
          size: 8.2, color: 'rgba(255,160,160,.95)', weight: 600
        });
        U.text(c, '（液态外核）', plotX + 22, (yA + yB) / 2 + 7, {
          size: 7.6, color: 'rgba(255,160,160,.7)'
        });
      }

      // P / S 速度折线
      const curve = (fn, color) => {
        c.save();
        c.strokeStyle = color;
        c.lineWidth = 1.9;
        c.lineJoin = 'round';
        c.beginPath();
        let first = true;
        for (const d of CURVE_D) {
          const xx = vToX(fn(d)), yy = dToY(d);
          if (first) { c.moveTo(xx, yy); first = false; } else c.lineTo(xx, yy);
        }
        c.stroke();
        c.restore();
      };
      curve(vpAt, '#5ab0ff');
      curve(vsAt, '#ffb454');

      // 当前深度指针与交点
      const py = dToY(probeDepth);
      c.save();
      c.strokeStyle = 'rgba(255,255,255,.58)';
      c.lineWidth = 1;
      c.setLineDash([4, 4]);
      c.beginPath(); c.moveTo(plotX, py); c.lineTo(plotRight, py); c.stroke();
      c.restore();
      U.dot(c, vToX(vpAt(probeDepth)), py, 3.2, '#5ab0ff');
      U.dot(c, vToX(vsAt(probeDepth)), py, 3.2, '#ffb454');

      // 图例与当前读数
      const ly = ch - 22;
      c.fillStyle = '#5ab0ff'; c.fillRect(12, ly - 4, 12, 3);
      c.fillStyle = '#ffb454'; c.fillRect(62, ly - 4, 12, 3);
      U.text(c, 'P 波', 29, ly, { size: 8.8, color: 'rgba(210,226,248,.95)', weight: 600 });
      U.text(c, 'S 波', 79, ly, { size: 8.8, color: 'rgba(210,226,248,.95)', weight: 600 });
      const sNow = vsAt(probeDepth);
      const sRead = textbookMode && probeDepth >= 5150 ? 'S 未绘' : `S ${sNow.toFixed(1)}`;
      U.text(c, `${Math.round(probeDepth)} km`, cw - 12, ly, {
        size: 9.5, align: 'right', color: '#fff', weight: 700, family: 'ui-monospace, monospace'
      });
      U.text(c, '拖动曲线可调深度', 12, ly + 15, {
        size: 8, color: 'rgba(145,170,210,.72)'
      });
      U.text(c, `P ${vpAt(probeDepth).toFixed(1)} · ${sRead}`, cw - 12, ly + 15, {
        size: 8.4, align: 'right', color: 'rgba(190,210,240,.9)', family: 'ui-monospace, monospace'
      });
    };

    if (stripCanvas) {
      let stripDown = false;
      const setDepthFromStrip = (e) => {
        const rect = stripCanvas.getBoundingClientRect();
        const y = (e.clientY - rect.top) * (238 / rect.height);
        const plotY = 36, plotBottom = 238 - 62;
        const d = U.clamp((y - plotY) / (plotBottom - plotY), 0, 1) * R_EARTH;
        probeDepth = d;
        sDepth.set(Math.round(d));
        update();
      };
      stripCanvas.addEventListener('pointerdown', (e) => {
        stripDown = true;
        setDepthFromStrip(e);
        try { stripCanvas.setPointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }
        e.preventDefault();
      });
      stripCanvas.addEventListener('pointermove', (e) => {
        if (!stripDown) return;
        setDepthFromStrip(e);
        e.preventDefault();
      });
      const endStripDrag = () => { stripDown = false; };
      stripCanvas.addEventListener('pointerup', endStripDrag);
      stripCanvas.addEventListener('pointercancel', endStripDrag);
    }

    /* ---- 交互 ---- */
    let dragging = false;
    const stage = U.stage(box, draw, {
      pointer: true,
      onPointer: (type, x, y, e, dx, dy) => {
        if (type === 'down') {
          const hit = hits.find((q) => Math.hypot(x - q.x, y - q.y) < q.r);
          if (hit) {
            selected = hit.id;
            layerSeg.select(LAYERS.findIndex((q) => q.id === hit.id));
          }
          dragging = true;
        } else if (type === 'drag' && dragging) {
          // 若在图表区域内拖动 → 调深度；否则旋转
          if (e && e.clientX && stage.width > 780 && x > stage.width * 0.645) {
            const y0 = 54 + 16, chh = stage.height - 130 - 20;
            const d = U.clamp(((y - y0) / chh) * R_EARTH, 0, R_EARTH);
            probeDepth = d;
            sDepth.set(Math.round(d));
          } else {
            cam.yaw -= dx * 0.0075;
            cam.pitch = U.clamp(cam.pitch + dy * 0.005, -1.2, 1.2);
            spin = false;
            tgSpin.set(false);
          }
        } else if (type === 'up') {
          dragging = false;
        } else if (type === 'move') {
          const hit = hits.find((q) => Math.hypot(x - q.x, y - q.y) < q.r);
          hover = hit ? hit.id : null;
          box.style.cursor = hit ? 'pointer' : 'grab';
        } else if (type === 'leave') {
          hover = null;
        }
      }
    });
    T.wheelZoom(cam, box, 1.85, 7);
    T.bindCameraKeys(cam, box, { defaults: { yaw: 0.22, pitch: 0.16, dist: 2.8 }, min: 1.85, max: 7,
      onReset: () => { spin = true; tgSpin?.set?.(true); } });

    /* ---- 控制区 ---- */
    const ctrls = U.el('div', 'controls');
    const layerSeg = U.segmented({
      label: '跳转到圈层', accent,
      options: LAYERS.map((L) => ({ label: L.name })),
      value: 1,
      onChange: (i) => { selected = LAYERS[i].id; }
    });
    const sDepth = U.slider({
      label: '探测深度', min: 0, max: 6371, step: 1, value: probeDepth,
      format: (v) => Math.round(v) + ' km', accent,
      onInput: (v) => { probeDepth = v; }
    });
    const sCut = U.slider({
      label: '剖切角度', min: 30, max: 140, step: 1, value: cut,
      format: (v) => v + '°', accent,
      onInput: (v) => { cut = v; }
    });
    const tgWave = U.toggle({
      label: '播放地震波', value: false, accent,
      onChange: (v) => { waveOn = v; waveT = 0; }
    });
    const tgSpin = U.toggle({
      label: '自动旋转', value: true, accent,
      onChange: (v) => { spin = v; }
    });
    const tgChart = U.toggle({
      label: '显示速度剖面', value: true, accent,
      onChange: (v) => {
        showChart = v;
        if (stripWrap) stripWrap.style.display = compactLayout && v ? 'block' : 'none';
        if (compactLayout && v && drawStrip) drawStrip();
      }
    });
    const tgTextbook = U.toggle({
      label: '教材示意曲线', value: false, accent,
      onChange: (v) => {
        textbookMode = v; rebuildCurve();
        if (compactLayout && showChart && drawStrip) drawStrip();
      }
    });
    ctrls.append(layerSeg.el, sDepth.el, sCut.el, tgWave.el, tgSpin.el, tgChart.el, tgTextbook.el);
    shell.append(ctrls);

    const ro = U.readouts([
      { key: 'temp', label: '该深度温度' },
      { key: 'p', label: 'P 波速度' },
      { key: 's', label: 'S 波速度' },
      { key: 'state', label: '物质状态' }
    ]);
    shell.append(ro.el);
    const update = () => {
      const d = probeDepth;
      ro.set('temp', '≈ ' + Math.round(tempAt(d)) + ' ℃');
      ro.set('p', vpAt(d).toFixed(2), 'km/s');
      const sv = vsAt(d);
      if (sv < 0.05) {
        // 教材简化图不画内核里的 S 波重现；不能把“未画”误写成“无法通过”。
        ro.set('s', textbookMode && d >= 5150 ? '教材图未绘' : '0（无法通过）');
      } else {
        ro.set('s', sv.toFixed(2) + ' km/s');
      }
      const L = LAYERS.find((x) => d >= x.d0 && d < x.d1) || LAYERS[3];
      ro.set('state', L.name + ' · ' + (L.id === 'outer' ? '液态' : '固态'));
    };
    update();
    const iv = setInterval(update, 300);

    shell.append(U.legend(LAYERS.map((L) => ({ label: L.name, color: L.color }))));
    shell.append(U.el('div', 'model-note',
      '人类无法直接进入地球内部，地核是"听"出来的。' +
      (compactLayout ? '本模型采用 PREM 参考地球模型（基于地震观测反演）的速度值。' : '右侧剖面用的是 PREM 参考地球模型（基于地震观测反演）的速度值，') +
      '三处台阶就是划分圈层的全部依据：33 km 处 P 波 6.9→8.1、S 波 3.9→4.5（莫霍面，地壳与地幔）；' +
      '2900 km 处 P 波 13.7→8.1、S 波直接归零（古登堡面，外核是液态，横波过不去，这就是地震波阴影区的由来）；' +
      '5150 km 处 P 波又跳回 11.0、S 波重新出现（莱曼面，内核是固态）。'));
    shell.append(U.el('div', 'model-note',
      compactLayout
        ? '拖动下方剖面曲线或调节“探测深度”滑块，观察温度、P 波、S 波如何随深度变化。'
        : '拖动右侧剖面图或在滑块上调节深度，观察温度、P 波、S 波如何随深度变化。'));

    if (hintEl) hintEl.textContent = '3D 剖切 · 地震波';
    return { destroy() { clearInterval(iv); stage.destroy(); } };
  };
})(window.GEO);
