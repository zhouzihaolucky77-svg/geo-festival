/* =========================================================
   模型 03 · 地球圈层结构（3D 剖切版）
   球体挖去一个楔形，露出内部同心圈层
   ========================================================= */
(function (G) {
  'use strict';
  const U = G.util;
  const T = G.td;
  const E = G.earth;

  const LAYERS = [
    {
      id: 'crust', name: '地壳', en: 'Crust', r: 1.0, rIn: 0.965,
      color: '#6f9c5c', depth: '0 – 33 km', state: '固态（岩石）', comp: '氧、硅、铝为主',
      note: '厚度不均：大陆地壳平均约 33 km，海洋地壳仅约 6 km。'
    },
    {
      id: 'mantle', name: '地幔', en: 'Mantle', r: 0.965, rIn: 0.545,
      color: '#c0722f', depth: '33 – 2900 km', state: '固态（具塑性流动）', comp: '铁、镁硅酸盐',
      note: '体积最大的圈层。上地幔顶部的软流层是岩浆发源地。'
    },
    {
      id: 'outer', name: '外核', en: 'Outer Core', r: 0.545, rIn: 0.192,
      color: '#d94f2b', depth: '2900 – 5150 km', state: '液态（熔融金属）', comp: '铁、镍（液态）',
      note: '液态铁镍层，其对流产生地球磁场，横波无法穿过。'
    },
    {
      id: 'inner', name: '内核', en: 'Inner Core', r: 0.192, rIn: 0,
      color: '#ffcf5c', depth: '5150 – 6371 km', state: '固态（高压下）', comp: '铁、镍（固态）',
      note: '温度极高但压力巨大，因此保持固态。'
    }
  ];

  G.models_impl = G.models_impl || {};

  G.models_impl['earth-layers'] = function (root, ctxInfo) {
    const accent = ctxInfo.accent;
    const { box, shell, hintEl } = U.stageShell(root, {
      accent,
      hint: '拖动旋转 · 滚轮缩放 · 点击圈层查看详情',
      hintRight: '3D 剖切视图'
    });

    const cam = { yaw: U.rad(-20 + 62 + 8), pitch: 0.20, dist: 2.85 };
    let selected = 'mantle';
    let hover = null;
    let spin = true;
    let cut = 62;            // 挖去的角度（度）
    let cutStart = -20;      // 起始经度
    let waveOn = false;
    let waveT = 0;
    let quakeDepth = 60;
    let hits = [];
    let lastT = 0;

    const light = T.norm(T.v3(-0.5, 0.6, 0.7));

    /* ---- 生成某一圈层的面（挖去楔形） ---- */
    const shellFaces = (L, segLon, segLat) => {
      const faces = [];
      for (let i = 0; i < segLat; i++) {
        const lat0 = -90 + (180 * i) / segLat;
        const lat1 = -90 + (180 * (i + 1)) / segLat;
        for (let j = 0; j < segLon; j++) {
          // 跳过被挖去的楔形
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
          faces.push({
            pts: [p00, p01, p11, p10],
            color: T.shade(L.color, normal, light, 0.5, 0.62),
            normal, center: c
          });
        }
      }
      return faces;
    };

    /* ---- 剖切面（半环形扇面） ---- */
    const cutFace = (L, lonDeg) => {
      const pts = [];
      const N = 26;
      for (let i = 0; i <= N; i++) {
        const lat = -90 + (180 * i) / N;
        pts.push(E.latLonToPoint(lat, lonDeg, L.r));
      }
      for (let i = N; i >= 0; i--) {
        const lat = -90 + (180 * i) / N;
        pts.push(E.latLonToPoint(lat, lonDeg, L.rIn || 0.0001));
      }
      return pts;
    };

    const draw = (c, w, h, t) => {
      const dt = lastT ? Math.min(0.05, t - lastT) : 0.016;
      lastT = t;
      if (spin) cam.yaw += dt * 0.09;

      c.clearRect(0, 0, w, h);
      const bg = c.createRadialGradient(w * 0.5, h * 0.5, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.8);
      bg.addColorStop(0, '#08101c');
      bg.addColorStop(1, '#03060c');
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);

      const cm = T.camera(cam);
      T.starfield(c, cm, w, h, 11, 120);
      E.atmosphere(c, cm, w, h, 1, 'rgba(110,190,255,', 0.7);

      hits = [];

      // 逐层：背面 → 内核 → 正面
      const segs = { crust: [72, 44], mantle: [72, 40], outer: [64, 34], inner: [56, 28] };
      const shells = LAYERS.map((L) => ({
        L,
        faces: shellFaces(L, segs[L.id][0], segs[L.id][1])
      }));

      // 1) 从外到内画背面
      for (const s of shells) {
        const back = s.faces.filter((f) => {
          const toEye = T.norm(T.sub(cm.eye, f.center));
          return T.dot(f.normal, toEye) < 0;
        });
        T.drawFaces(c, cm, w, h, back);
        // 剖切面（两层）
        for (const lon of [cutStart, cutStart + cut]) {
          const pts = cutFace(s.L, lon);
          const f = {
            pts,
            color: U.mix(s.L.color, '#000000', 0.38),
            normal: T.norm(E.latLonToPoint(0, lon, 1)),
            center: T.v3(0, 0, 0)
          };
          // 直接绘制多边形
          const qs = pts.map((p) => T.project(cm, p, w, h));
          if (qs.every((q) => q.on)) {
            c.beginPath();
            c.moveTo(qs[0].x, qs[0].y);
            for (let i = 1; i < qs.length; i++) c.lineTo(qs[i].x, qs[i].y);
            c.closePath();
            c.fillStyle = f.color;
            c.fill();
          }
        }
      }

      // 2) 从内到外画正面
      for (let k = shells.length - 1; k >= 0; k--) {
        const s = shells[k];
        const front = s.faces.filter((f) => {
          const toEye = T.norm(T.sub(cm.eye, f.center));
          return T.dot(f.normal, toEye) >= 0;
        });
        const isSel = selected === s.L.id;
        if (isSel) {
          // 高亮描边
          for (const f of front) {
            const qs = f.pts.map((p) => T.project(cm, p, w, h));
            if (!qs.every((q) => q.on)) continue;
            c.beginPath();
            c.moveTo(qs[0].x, qs[0].y);
            for (let i = 1; i < qs.length; i++) c.lineTo(qs[i].x, qs[i].y);
            c.closePath();
            c.fillStyle = f.color;
            c.fill();
            c.strokeStyle = 'rgba(255,255,255,.10)';
            c.lineWidth = 0.4;
            c.stroke();
          }
        } else {
          T.drawFaces(c, cm, w, h, front);
        }



        // 命中：取该层球面正前方一点
        const midR = (s.L.r + (s.L.rIn || 0)) / 2;
        const p = E.latLonToPoint(18, cutStart + cut + 120, midR);
        const toEye = T.norm(T.sub(cm.eye, p));
        if (T.dot(T.norm(p), toEye) > 0.15) {
          const q = T.project(cm, p, w, h);
          hits.push({ x: q.x, y: q.y, id: s.L.id, r: 34 });
        }
      }

      /* ---- 剖面上的圈层标注 ---- */
      LAYERS.forEach((L, li) => {
        const midR = ((L.r + (L.rIn || 0)) / 2) * 0.995;
        const p = E.latLonToPoint(52 - li * 34, cutStart, midR);
        const q = T.project(cm, p, w, h);
        if (!q.on) return;
        const isSel = selected === L.id;
        c.save();
        c.strokeStyle = isSel ? '#fff' : U.rgba(L.color, 0.9);
        c.lineWidth = isSel ? 1.6 : 1;
        c.beginPath();
        c.moveTo(q.x, q.y);
        c.lineTo(q.x + 26, q.y - 10);
        c.lineTo(q.x + 52, q.y - 10);
        c.stroke();
        c.restore();
        U.text(c, L.name, q.x + 56, q.y - 10, {
          size: isSel ? 11 : 9.5, weight: isSel ? 700 : 500,
          color: isSel ? '#fff' : 'rgba(235,242,255,.85)', shadow: 4
        });
      });

      /* ---- 地震波 ---- */
      if (waveOn) {
        waveT += dt * 0.55;
        if (waveT > 1.6) waveT = 0;
        const qd = quakeDepth / 6371;
        const origin = E.latLonToPoint(28, cutStart + cut + 95, 1 - qd);
        for (let i = 0; i < 4; i++) {
          const rr = (waveT - i * 0.16) * 1.15;
          if (rr <= 0) continue;
          const faces = T.sphereFaces(rr, 48, 24, () => (i % 2 ? '#ffd166' : '#8fd4ff'), light, { alpha: 0.16 });
          const qs = [];
          for (const f of faces) {
            const q = T.project(cm, T.add(origin, T.mul(T.norm(f.center), rr)), w, h);
            if (q.on) qs.push(q);
          }
          // 画成半透明球
          c.save();
          c.globalAlpha = 0.13 * (1 - waveT * 0.5);
          c.strokeStyle = i % 2 ? '#ffd166' : '#8fd4ff';
          c.lineWidth = 1.2;
          c.beginPath();
          const cq = T.project(cm, origin, w, h);
          if (cq.on) {
            c.arc(cq.x, cq.y, cq.scale * rr, 0, U.TAU);
            c.stroke();
          }
          c.restore();
        }
        const oq = T.project(cm, origin, w, h);
        if (oq.on) {
          U.glowDot(c, oq.x, oq.y, 3.4, '#ff5a5a', 14);
          U.text(c, '震源', oq.x + 8, oq.y - 8, { size: 9, color: '#ff9a9a', weight: 600, shadow: 4 });
        }
      }

      /* ---- HUD ---- */
      U.text(c, '地球圈层 · 三维剖切', 16, 22, { size: 12.5, weight: 700, color: '#e8f0ff' });
      U.text(c, '拖动旋转 · 滚轮缩放 · 点击圈层', 16, 40, { size: 9.5, color: 'rgba(140,168,210,.8)' });

      // 选中信息
      const L = LAYERS.find((x) => x.id === selected) || LAYERS[1];
      const bw = Math.min(250, w - 32);
      c.save();
      U.roundRect(c, 14, h - 96, bw, 80, 10);
      c.fillStyle = 'rgba(8,16,30,.88)';
      c.fill();
      c.strokeStyle = U.rgba(L.color, 0.55);
      c.lineWidth = 1;
      c.stroke();
      c.restore();
      U.text(c, L.name, 28, h - 74, { size: 14, weight: 800, color: '#fff' });
      U.text(c, L.depth, 28, h - 56, { size: 9.6, color: 'rgba(190,210,238,.85)', family: 'ui-monospace, monospace' });
      U.text(c, L.state, 28, h - 40, { size: 9.6, color: U.rgba(L.color, 0.95) });
      U.text(c, L.comp, 28, h - 24, { size: 9.4, color: 'rgba(150,175,215,.8)' });

      U.text(c, '拖动旋转 · 滚轮缩放', w - 16, h - 14, {
        size: 9, align: 'right', color: 'rgba(140,168,210,.55)'
      });
    };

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
          cam.yaw -= dx * 0.007;
          cam.pitch = U.clamp(cam.pitch + dy * 0.005, -1.2, 1.2);
          spin = false;
          tgSpin.set(false);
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
    T.wheelZoom(cam, box, 1.9, 7);

    /* ---- 控制区 ---- */
    const ctrls = U.el('div', 'controls');
    const layerSeg = U.segmented({
      label: '跳转到圈层', accent,
      options: LAYERS.map((L) => ({ label: L.name })),
      value: 1,
      onChange: (i) => { selected = LAYERS[i].id; }
    });
    const sCut = U.slider({
      label: '剖切角度', min: 20, max: 120, step: 1, value: cut,
      format: (v) => v + '°', accent,
      onInput: (v) => { cut = v; }
    });
    const sDepth = U.slider({
      label: '震源深度', min: 5, max: 600, step: 5, value: quakeDepth,
      format: (v) => v + ' km', accent,
      onInput: (v) => { quakeDepth = v; }
    });
    const tgWave = U.toggle({
      label: '播放地震波', value: false, accent,
      onChange: (v) => { waveOn = v; waveT = 0; }
    });
    const tgSpin = U.toggle({
      label: '自动旋转', value: true, accent,
      onChange: (v) => { spin = v; }
    });
    ctrls.append(layerSeg.el, sCut.el, sDepth.el, tgWave.el, tgSpin.el);
    shell.append(ctrls);

    shell.append(U.legend(LAYERS.map((L) => ({ label: L.name, color: L.color }))));
    shell.append(U.el('div', 'model-note',
      '把地球"切开"看内部：地壳最薄，地幔体积最大，外核是液态金属、内核因高压保持固态。' +
      '拖动旋转可以从不同角度观察剖面，剖切角度滑块能让你看到更多或更少的内部结构。'));

    if (hintEl) hintEl.textContent = '3D 剖切 · 可旋转';
    return { destroy() { stage.destroy(); } };
  };
})(window.GEO);





