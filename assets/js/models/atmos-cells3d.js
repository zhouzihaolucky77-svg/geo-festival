/* =========================================================
   模型 06 · 三圈环流与气压带（3D 球面版）
   ========================================================= */
(function (G) {
  'use strict';
  const U = G.util;
  const T = G.td;
  const E = G.earth;

  const CELLS = [
    { id: 'hadley-n', name: '低纬环流', sub: '信风带', lat0: 0, lat1: 30, color: '#38bdf8', dir: 1 },
    { id: 'ferrel-n', name: '中纬环流', sub: '西风带', lat0: 30, lat1: 60, color: '#a78bfa', dir: -1 },
    { id: 'polar-n', name: '高纬环流', sub: '极地东风带', lat0: 60, lat1: 90, color: '#94a3b8', dir: 1 },
    { id: 'hadley-s', name: '低纬环流', sub: '信风带', lat0: -30, lat1: 0, color: '#38bdf8', dir: -1 },
    { id: 'ferrel-s', name: '中纬环流', sub: '西风带', lat0: -60, lat1: -30, color: '#a78bfa', dir: 1 },
    { id: 'polar-s', name: '高纬环流', sub: '极地东风带', lat0: -90, lat1: -60, color: '#94a3b8', dir: -1 }
  ];

  const BELTS = [
    { lat: 0, half: 8, type: 'low', name: '赤道低气压带' },
    { lat: 30, half: 6, type: 'high', name: '副热带高气压带' },
    { lat: -30, half: 6, type: 'high', name: '副热带高气压带' },
    { lat: 60, half: 5, type: 'low', name: '副极地低气压带' },
    { lat: -60, half: 5, type: 'low', name: '副极地低气压带' },
    { lat: 88, half: 4, type: 'high', name: '极地高气压带' },
    { lat: -88, half: 4, type: 'high', name: '极地高气压带' }
  ];

  const WINDS = [
    { lat0: 5, lat1: 28, heading: 235, name: '东北信风' },
    { lat0: -28, lat1: -5, heading: 125, name: '东南信风' },
    { lat0: 33, lat1: 58, heading: 55, name: '盛行西风' },
    { lat0: -58, lat1: -33, heading: 305, name: '盛行西风' },
    { lat0: 62, lat1: 86, heading: 235, name: '极地东风' },
    { lat0: -86, lat1: -62, heading: 125, name: '极地东风' }
  ];

  G.models_impl = G.models_impl || {};

  G.models_impl['three-cell'] = function (root, ctxInfo) {
    const accent = ctxInfo.accent;
    const { box, shell, hintEl } = U.stageShell(root, {
      accent,
      hint: '拖动旋转地球 · 滚轮缩放 · 点击环流圈查看成因',
      hintRight: '3D 球面视图'
    });

    const cam = { yaw: 0.9, pitch: 0.26, dist: 2.95 };
    let rot = true;
    let showWind = true;
    let showCells = true;
    let selected = 'hadley-n';
    let hover = null;
    let spin = U.deg(cam.yaw);
    let hits = [];
    let lastT = 0;

    const R = 1;

    /* ---- 球面上的环流圈（垂直平面内的闭合环） ---- */
    const cellLoop = (cell, lonDeg, phase = 0) => {
      const mid = (cell.lat0 + cell.lat1) / 2;
      const half = Math.abs(cell.lat1 - cell.lat0) / 2;
      const amp = 0.13;     // 高度幅度（相对半径）
      const pts = [];
      const N = 60;
      for (let i = 0; i <= N; i++) {
        const a = (i / N) * U.TAU;
        const lat = mid + half * Math.cos(a);
        const alt = amp * (0.5 + 0.5 * Math.sin(a));
        pts.push(E.latLonToPoint(lat, lonDeg, R * 1.005, R * alt));
      }
      return pts;
    };

    /* ---- 风带箭头 ---- */
    const windArrow = (lat, lon, heading, len, color) => {
      const a = U.rad(lat), b = U.rad(lon);
      const p = E.latLonToPoint(lat, lon, R * 1.01, 0);
      const east = T.v3(Math.cos(b), 0, -Math.sin(b));
      const north = T.v3(-Math.sin(a) * Math.sin(b), Math.cos(a), -Math.sin(a) * Math.cos(b));
      const h = U.rad(heading);
      const dir = T.norm(T.add(T.mul(north, Math.cos(h)), T.mul(east, Math.sin(h))));
      const p2 = T.add(p, T.mul(dir, len));
      return { p, p2, dir };
    };

    /* ---- 绘制 ---- */
    const draw = (c, w, h, t) => {
      const dt = lastT ? Math.min(0.05, t - lastT) : 0.016;
      lastT = t;
      if (rot) cam.yaw += dt * 0.10;
      spin = U.deg(cam.yaw);

      c.clearRect(0, 0, w, h);
      const bg = c.createRadialGradient(w * 0.5, h * 0.5, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.8);
      bg.addColorStop(0, '#08111f');
      bg.addColorStop(1, '#03060c');
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);

      const cm = T.camera(cam);
      T.starfield(c, cm, w, h, 21, 150);

      // 大气辉光
      E.atmosphere(c, cm, w, h, R, 'rgba(80,190,255,', 0.9);

      // 地球
      E.globe(c, cm, w, h, {
        radius: R,
        lightDir: T.norm(T.v3(-0.55, 0.55, 0.62)),
        land: '#4f9464', sea: '#123a63', ice: '#d3e2ee',
        desert: '#8f7d4e',
        segLat: 40, segLon: 76
      });

      // 经纬网
      E.graticule3(c, cm, w, h, R * 1.002, { stepLat: 30, stepLon: 30 });

      /* ---- 气压带（球面带） ---- */
      for (const b of BELTS) {
        const isLow = b.type === 'low';
        const col = isLow ? '#ff5f6d' : '#4d9bff';
        const faces = T.sphereFaces(R * 1.012, 46, 2, () => col, T.norm(T.v3(0, 1, 0)), {
          startLat: b.lat - b.half, endLat: b.lat + b.half,
          alpha: 0.34, unlit: true
        });
        T.drawFaces(c, cm, w, h, T.cullFaces(faces, cm));
        // 边界线
        for (const edge of [b.lat - b.half, b.lat + b.half]) {
          const pts = [];
          for (let lo = -180; lo <= 180; lo += 5) pts.push(E.latLonToPoint(edge, lo, R * 1.014));
          E.surfaceLine(c, cm, w, h, pts, U.rgba(col, 0.5), 0.9);
        }
      }

      /* ---- 环流圈 ---- */
      hits = [];
      if (showCells) {
        for (const cell of CELLS) {
          const isSel = selected === cell.id;
          const isHov = hover === cell.id;
          const baseAlpha = isSel ? 0.95 : isHov ? 0.7 : 0.28;
          // 画在三个经度上，形成立体感
          const lons = cell.id === selected ? [spin + 90] : [spin + 200];
          for (const lo of lons) {
            const pts = cellLoop(cell, lo);
            if (isSel) {
              // 选中的环流圈画成半透明立体环：背面淡、正面亮
              const front = [], back = [];
              for (const p of pts) {
                const n = T.norm(p);
                const toEye = T.norm(T.sub(cm.eye, p));
                (T.dot(n, toEye) > 0 ? front : back).push(p);
              }
              if (back.length > 1) T.polyline(c, cm, w, h, back.concat([pts[0]]), U.rgba(cell.color, 0.22), 1.2);
              if (front.length > 1) T.polyline(c, cm, w, h, front, U.rgba(cell.color, 0.95), 2.6);
            } else {
              E.surfaceLine(c, cm, w, h, pts, U.rgba(cell.color, baseAlpha), 1.3);
            }
            if (isSel) {
              // 粒子
              for (let k = 0; k < 5; k++) {
                const a = ((t * 0.5 + k / 5) * U.TAU) % U.TAU;
                const mid = (cell.lat0 + cell.lat1) / 2;
                const half = Math.abs(cell.lat1 - cell.lat0) / 2;
                const lat = mid + half * Math.cos(a);
                const alt = 0.13 * (0.5 + 0.5 * Math.sin(a));
                const p = E.latLonToPoint(lat, lo, R * 1.005, R * alt);
                const n = T.norm(p);
                const toEye = T.norm(T.sub(cm.eye, p));
                if (T.dot(n, toEye) <= 0) continue;
                const q = T.project(cm, p, w, h);
                U.glowDot(c, q.x, q.y, 2.6, cell.color, 10);
              }
            }
          }
          // 垂直运动箭头（上升 / 下沉）——环流的动力核心
          if (isSel) {
            const baseLat = Math.abs(cell.lat0) < Math.abs(cell.lat1) ? cell.lat0 : cell.lat1;
            const topLat = Math.abs(cell.lat0) < Math.abs(cell.lat1) ? cell.lat1 : cell.lat0;
            for (const [la, up] of [[baseLat, true], [topLat, false]]) {
              const p0 = E.latLonToPoint(la, spin, R * 1.005, 0);
              const p1 = E.latLonToPoint(la, spin, R * 1.005, R * 0.26);
              const nn = T.norm(p0);
              const te = T.norm(T.sub(cm.eye, p0));
              if (T.dot(nn, te) <= 0.05) continue;
              const a = T.project(cm, up ? p0 : p1, w, h);
              const b = T.project(cm, up ? p1 : p0, w, h);
              if (!a.on || !b.on) continue;
              c.save();
              c.strokeStyle = U.rgba(cell.color, 0.95);
              c.lineWidth = 2.2;
              c.lineCap = 'round';
              c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
              const ang = Math.atan2(b.y - a.y, b.x - a.x);
              c.fillStyle = U.rgba(cell.color, 0.95);
              c.beginPath();
              c.moveTo(b.x, b.y);
              c.lineTo(b.x - 8 * Math.cos(ang - 0.4), b.y - 8 * Math.sin(ang - 0.4));
              c.lineTo(b.x - 8 * Math.cos(ang + 0.4), b.y - 8 * Math.sin(ang + 0.4));
              c.closePath(); c.fill();
              c.restore();
              U.text(c, up ? '上升' : '下沉', b.x + (up ? 9 : 9), b.y + (up ? -6 : 6), {
                size: 9.5, color: U.rgba(cell.color, 0.95), weight: 700, shadow: 4
              });
            }
          }

          // 命中：环流圈中心纬度的球面点
          const midLat = (cell.lat0 + cell.lat1) / 2;
          const p = E.latLonToPoint(midLat, spin + 60, R * 1.02);
          const n = T.norm(p);
          const toEye = T.norm(T.sub(cm.eye, p));
          if (T.dot(n, toEye) > 0) {
            const q = T.project(cm, p, w, h);
            hits.push({ x: q.x, y: q.y, id: cell.id });
          }
        }
      }

      /* ---- 风带 ---- */
      if (showWind && rot) {
        for (const wb of WINDS) {
          const nLon = 8;
          for (let i = 0; i < nLon; i++) {
            const lon = spin + (i / nLon) * 360;
            const lat = (wb.lat0 + wb.lat1) / 2 + ((i % 2) ? 4 : -4);
            const n = E.latLonToPoint(lat, lon, R);
            const toEye = T.norm(T.sub(cm.eye, n));
            if (T.dot(T.norm(n), toEye) <= 0) continue;
            const a = windArrow(lat, lon, wb.heading, 0.16, '#bfe0ff');
            T.polyline(c, cm, w, h, [a.p, a.p2], 'rgba(190,224,255,.5)', 1.2);
            // 箭头
            const q1 = T.project(cm, a.p, w, h);
            const q2 = T.project(cm, a.p2, w, h);
            if (q1.on && q2.on) {
              const ang = Math.atan2(q2.y - q1.y, q2.x - q1.x);
              c.save();
              c.translate(q2.x, q2.y);
              c.rotate(ang);
              c.fillStyle = 'rgba(190,224,255,.65)';
              c.beginPath();
              c.moveTo(0, 0); c.lineTo(-4, 2.4); c.lineTo(-4, -2.4);
              c.closePath(); c.fill();
              c.restore();
            }
          }
        }
      }

      /* ---- 不可见时的“自转/不自转”对比 ---- */
      if (!rot) {
        // 单圈环流：赤道上升到高空、流向极地、下沉、沿地面回流
        for (const lo of [spin + 20, spin + 140]) {
          const pts = [];
          for (let i = 0; i <= 70; i++) {
            const a = (i / 70) * U.TAU;
            const lat = 45 * Math.cos(a);
            const alt = 0.2 * (0.5 + 0.5 * Math.sin(a));
            pts.push(E.latLonToPoint(lat, lo, R * 1.005, R * alt));
          }
          E.surfaceLine(c, cm, w, h, pts, 'rgba(255,205,130,.75)', 2.2);
        }
      }

      /* ---- HUD ---- */
      U.text(c, rot ? '3D 三圈环流' : '单圈环流（不自转）', 16, 22, {
        size: 12.5, weight: 700, color: '#dbe9ff'
      });
      U.text(c, rot ? '气压带 · 风带 · 环流圈 在球面上闭合' : '无地转偏向力时，只形成一个大环流',
        16, 40, { size: 9.6, color: 'rgba(150,172,210,.8)' });

      // 选中信息
      const cell = CELLS.find((x) => x.id === selected);
      if (cell) {
        const bw = Math.min(240, w - 32);
        c.save();
        U.roundRect(c, 14, h - 74, bw, 58, 10);
        c.fillStyle = 'rgba(8,16,30,.86)';
        c.fill();
        c.strokeStyle = U.rgba(cell.color, 0.5);
        c.lineWidth = 1;
        c.stroke();
        c.restore();
        U.text(c, cell.name + ' · ' + cell.sub, 28, h - 54, {
          size: 12, weight: 700, color: cell.color
        });
        U.text(c, `${Math.abs(cell.lat0)}°–${Math.abs(cell.lat1)}° ${cell.lat0 >= 0 ? 'N' : 'S'}`, 28, h - 36, {
          size: 9.5, color: 'rgba(180,200,232,.8)', family: 'ui-monospace, monospace'
        });
        U.text(c, '点击另一条环流可切换', 28, h - 22, { size: 8.5, color: 'rgba(140,168,210,.6)' });
      }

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
          const hit = hits.find((q) => Math.hypot(x - q.x, y - q.y) < 26);
          if (hit) {
            selected = hit.id;
            cellSeg.select(CELLS.findIndex((q) => q.id === hit.id));
            if (G.toast) G.toast(CELLS.find((q) => q.id === hit.id).name);
          }
          dragging = true;
        } else if (type === 'drag' && dragging) {
          cam.yaw -= dx * 0.007;
          cam.pitch = U.clamp(cam.pitch + dy * 0.005, -1.2, 1.2);
          spin = U.deg(cam.yaw) * 1.0;
          rot = false;
          tgRot.set(false);
        } else if (type === 'up') {
          dragging = false;
        } else if (type === 'move') {
          const hit = hits.find((q) => Math.hypot(x - q.x, y - q.y) < 26);
          hover = hit ? hit.id : null;
          box.style.cursor = hit ? 'pointer' : 'grab';
        } else if (type === 'leave') {
          hover = null;
        }
      }
    });
    T.wheelZoom(cam, box, 2.0, 7);

    /* ---- 控制区 ---- */
    const ctrls = U.el('div', 'controls');
    const tgRot = U.toggle({
      label: '地球自转（地转偏向力）', value: true, accent,
      onChange: (v) => { rot = v; }
    });
    const tgWind = U.toggle({
      label: '显示近地面风带', value: true, accent,
      onChange: (v) => { showWind = v; }
    });
    const tgCell = U.toggle({
      label: '显示环流圈', value: true, accent,
      onChange: (v) => { showCells = v; }
    });
    const cellSeg = U.segmented({
      label: '定位环流圈', accent,
      options: [
        { label: '低纬 N' }, { label: '中纬 N' }, { label: '高纬 N' },
        { label: '低纬 S' }, { label: '中纬 S' }, { label: '高纬 S' }
      ],
      value: 0,
      onChange: (i) => { selected = CELLS[i].id; }
    });
    const sLat = U.slider({
      label: '视角高度', min: -60, max: 60, step: 1, value: 17,
      format: (v) => v + '°', accent,
      onInput: (v) => { cam.pitch = U.rad(v); }
    });
    ctrls.append(tgRot.el, tgWind.el, tgCell.el, cellSeg.el, sLat.el);
    shell.append(ctrls);

    shell.append(U.legend([
      { label: '低气压带（上升）', color: '#ff6b6b' },
      { label: '高气压带（下沉）', color: '#5aa9ff' },
      { label: '低纬环流', color: '#38bdf8' },
      { label: '中纬环流', color: '#a78bfa' },
      { label: '高纬环流', color: '#94a3b8' }
    ]));

    const note = U.el('div', 'model-note');
    note.textContent = '拖动地球可以从任意角度观察：七个气压带与六个风带是"球面"上的结构，' +
      '在三维视角下可以看到它们如何绕地球闭合。关闭"地球自转"后，环流会退化为一个大的单圈环流——' +
      '这就是地转偏向力存在的意义。';
    shell.append(note);

    if (hintEl) hintEl.textContent = '3D 球面 · 可旋转';
    return { destroy() { stage.destroy(); } };
  };
})(window.GEO);






