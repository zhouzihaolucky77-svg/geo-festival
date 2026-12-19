/* =========================================================
   模型 06 · 三圈环流与气压带（写实 3D 版）
   高精度地球 + 程序化地表 + 云层 + 3D 几何箭头
   ========================================================= */
(function (G) {
  'use strict';
  const U = G.util;
  const T = G.td;
  const E = G.earth;

  // rise = 上升所在纬度，sink = 下沉所在纬度（环流方向由这两者决定）
  const CELLS = [
    { id: 'hadley-n', name: '低纬环流', sub: '信风带', lat0: 0, lat1: 30, color: '#4cc9f0', rise: 0, sink: 30 },
    { id: 'ferrel-n', name: '中纬环流', sub: '西风带', lat0: 30, lat1: 60, color: '#b388ff', rise: 60, sink: 30 },
    { id: 'polar-n', name: '高纬环流', sub: '极地东风带', lat0: 60, lat1: 90, color: '#9aa8bd', rise: 60, sink: 90 },
    { id: 'hadley-s', name: '低纬环流', sub: '信风带', lat0: -30, lat1: 0, color: '#4cc9f0', rise: 0, sink: -30 },
    { id: 'ferrel-s', name: '中纬环流', sub: '西风带', lat0: -60, lat1: -30, color: '#b388ff', rise: -60, sink: -30 },
    { id: 'polar-s', name: '高纬环流', sub: '极地东风带', lat0: -90, lat1: -60, color: '#9aa8bd', rise: -60, sink: -90 }
  ];

  /* 七个气压带（含南北极地高压） */
  const BELTS = [
    { lat: 0, half: 4.5, type: 'low', name: '赤道低气压带', deg: '0°' },
    { lat: 30, half: 3.5, type: 'high', name: '副热带高气压带', deg: '30°N' },
    { lat: -30, half: 3.5, type: 'high', name: '副热带高气压带', deg: '30°S' },
    { lat: 60, half: 3.2, type: 'low', name: '副极地低气压带', deg: '60°N' },
    { lat: -60, half: 3.2, type: 'low', name: '副极地低气压带', deg: '60°S' },
    { lat: 86, half: 4.5, type: 'high', name: '极地高气压带', deg: '90°N' },
    { lat: -86, half: 4.5, type: 'high', name: '极地高气压带', deg: '90°S' }
  ];

  /* 六个风带 */
  const WINDS = [
    { lat0: 6, lat1: 26, heading: 235, color: '#8be9ff', name: '东北信风带' },
    { lat0: -26, lat1: -6, heading: 305, color: '#8be9ff', name: '东南信风带' },
    { lat0: 34, lat1: 56, heading: 55, color: '#c9b3ff', name: '盛行西风带' },
    { lat0: -56, lat1: -34, heading: 125, color: '#c9b3ff', name: '盛行西风带' },
    { lat0: 64, lat1: 84, heading: 235, color: '#c3cfdf', name: '极地东风带' },
    { lat0: -84, lat1: -64, heading: 305, color: '#c3cfdf', name: '极地东风带' }
  ];

  G.models_impl = G.models_impl || {};

  G.models_impl['three-cell'] = function (root, ctxInfo) {
    const accent = ctxInfo.accent;
    const { box, shell, hintEl } = U.stageShell(root, {
      accent,
      hint: '拖动旋转地球 · Ctrl+滚轮缩放 · 点击环流圈切换',
      dragHint: '拖动旋转 · 双击重置视角',
      hintRight: '3D 实时光照'
    });

    const cam = { yaw: 0.9, pitch: 0.26, dist: 2.75 };
    const LIGHT = T.norm(T.v3(-0.62, 0.42, 0.66));
    let rot = true;          // 物理：地球是否自转（决定地转偏向力）
    let autoSpin = true;     // 动画：视角是否自动旋转
    let showWind = true;
    let showClouds = true;
    let cloudSpeed = 1;
    let selected = 'hadley-n';
    let hover = null;
    let spin = U.deg(cam.yaw);
    let hits = [];
    let lastT = 0;

    const R = 1;

    /* ---- 地表点 → 风的方向（3D） ---- */
    const windDir3 = (lat, lon, heading) => {
      const a = U.rad(lat), b = U.rad(lon);
      const east = T.v3(Math.cos(b), 0, -Math.sin(b));
      const north = T.v3(-Math.sin(a) * Math.sin(b), Math.cos(a), -Math.sin(a) * Math.cos(b));
      const h = U.rad(heading);
      return T.norm(T.add(T.mul(north, Math.cos(h)), T.mul(east, Math.sin(h))));
    };

    const isFront = (p, threshold = 0.02) => {
      const n = T.norm(p);
      const toEye = T.norm(T.sub(camObj.eye, p));
      return T.dot(n, toEye) > threshold;
    };
    let camObj = T.camera(cam);

    /* ---- 绘制 ---- */
    const draw = (c, w, h, t) => {
      const dt = lastT ? Math.min(0.05, t - lastT) : 0.016;
      lastT = t;
      if (autoSpin) cam.yaw += dt * 0.15;
      // 拖拽惯性：松手后继续滑一小段，再缓慢停下
      if (!autoSpin && !dragging) {
        if (Math.abs(inertiaY) > 0.0015 || Math.abs(inertiaP) > 0.0015) {
          cam.yaw += inertiaY * 0.18;
          cam.pitch = U.clamp(cam.pitch + inertiaP * 0.18, -1.25, 1.25);
          inertiaY *= 0.86;
          inertiaP *= 0.86;
        } else { inertiaY = 0; inertiaP = 0; }
      }
      spin = U.deg(cam.yaw);
      camObj = T.camera(cam);
      const cm = camObj;

      const wide = w > 720;

      c.clearRect(0, 0, w, h);
      const bg = c.createRadialGradient(w * 0.5, h * 0.45, 0, w * 0.5, h * 0.45, Math.max(w, h) * 0.85);
      bg.addColorStop(0, '#060d18');
      bg.addColorStop(1, '#010306');
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);

      T.starfield(c, cm, w, h, 21, wide ? 170 : 90);

      // 大气层外辉光
      E.atmosphere(c, cm, w, h, R, 'rgba(96,190,255,', 1.15);

      /* ---- 地球：烘焙贴图 + 逐像素采样 ---- */
      E.drawRealistic(c, cm, w, h, R, {
        sample: wide ? 460 : 290,
        time: t,
        clouds: showClouds,
        cloudWind: cloudSpeed
      });

      // 海面高光
      E.specular(c, cm, w, h, R, LIGHT, 0.5);

      // 经纬网（只画正面）
      E.graticule3(c, cm, w, h, R * 1.002, { stepLat: 30, stepLon: 30, color: 'rgba(150,215,255,.10)' });
      /* ---- 气压带（自转模式才有七带六风） ---- */
      if (rot) for (const b of BELTS) {
        const col = b.type === 'low' ? '#ff5f6d' : '#4da3ff';
        const lo = Math.max(-90, b.lat - b.half), hi = Math.min(90, b.lat + b.half);
        const faces = T.sphereFaces(R * 1.006, 60, 2, () => col, LIGHT, {
          startLat: lo, endLat: hi, alpha: 0.20, unlit: true
        });
        T.drawFaces(c, cm, w, h, T.cullFaces(faces, cm));
        for (const edge of [lo, hi]) {
          const pts = [];
          for (let ln = -180; ln <= 180; ln += 4) pts.push(E.latLonToPoint(edge, ln, R * 1.008));
          E.surfaceLine(c, cm, w, h, pts, U.rgba(col, 0.72), 1.4);
        }
      }

      /* ---- 3D 风带箭头 ---- */
      const overlay = [];
      if (rot && showWind) {
        WINDS.forEach((wb, wi) => {
          const n = wide ? 10 : 6;
          for (let i = 0; i < n; i++) {
            const lon = (i / n) * 360 + wi * 17;
            const lat = (wb.lat0 + wb.lat1) / 2 + ((i % 2) ? 3 : -3);
            const p = E.latLonToPoint(lat, lon, R * 1.006);
            if (!isFront(p, 0.22)) continue;
            const dir = windDir3(lat, lon, wb.heading);
            const len = R * 0.16;
            const from = p;
            const to = T.add(p, T.mul(dir, len));
            overlay.push(...T.arrow3d({
              from, to,
              r: R * 0.0065, headLen: R * 0.055, headR: R * 0.016,
              color: wb.color, light: LIGHT, seg: 7
            }));
          }
        });
      }

      /* ---- 环流圈：闭合回路（上升 → 高空回流 → 下沉 → 近地面回流） ---- */
      const drawCellRing = (riseLat, sinkLat, col, hi, lw) => {
        const lon = spin + 18;
        const ring = [];
        const NSEG = 56;
        for (let i = 0; i <= NSEG; i++) {
          const u = i / NSEG;
          let la, hh;
          if (u < 0.25) {                                  // ① 上升侧
            la = riseLat; hh = hi * (u / 0.25);
          } else if (u < 0.5) {                            // ② 高空回流 上升侧 → 下沉侧
            const f = (u - 0.25) / 0.25;
            la = riseLat + (sinkLat - riseLat) * f; hh = hi;
          } else if (u < 0.75) {                           // ③ 下沉侧
            const f = (u - 0.5) / 0.25;
            la = sinkLat; hh = hi * (1 - f);
          } else {                                          // ④ 近地面回流 下沉侧 → 上升侧
            const f = (u - 0.75) / 0.25;
            la = sinkLat + (riseLat - sinkLat) * f; hh = 0.014;
          }
          ring.push(E.latLonToPoint(la, lon, R * 1.004 + R * hh));
        }

        // 投影成屏幕折线（断开背面的部分）
        const screenRuns = [];
        let run = [];
        for (let i = 0; i < ring.length; i++) {
          const vis = isFront(ring[i], 0.02);
          if (vis) {
            const q = T.project(cm, ring[i], w, h);
            if (q.on) run.push(q);
          } else if (run.length) { screenRuns.push(run); run = []; }
        }
        if (run.length) screenRuns.push(run);

        c.save();
        c.lineJoin = 'round';
        c.strokeStyle = U.rgba(col, 0.85);
        c.lineWidth = lw;
        c.shadowColor = U.rgba(col, 0.5);
        c.shadowBlur = 10;
        for (const rr of screenRuns) {
          if (rr.length < 2) continue;
          c.beginPath();
          c.moveTo(rr[0].x, rr[0].y);
          for (let i = 1; i < rr.length; i++) c.lineTo(rr[i].x, rr[i].y);
          c.stroke();
        }
        c.restore();

        // 沿回路点四个方向箭头
        const marks = [0.10, 0.36, 0.60, 0.86];
        for (const u of marks) {
          const idx = Math.round(u * NSEG);
          const a = ring[Math.max(0, idx - 1)];
          const b = ring[Math.min(ring.length - 1, idx + 1)];
          if (!isFront(a, 0.05) || !isFront(b, 0.05)) continue;
          const qa = T.project(cm, a, w, h);
          const qb = T.project(cm, b, w, h);
          if (!qa.on || !qb.on) continue;
          const ang = Math.atan2(qb.y - qa.y, qb.x - qa.x);
          c.save();
          c.translate(qb.x, qb.y);
          c.rotate(ang);
          c.beginPath();
          c.moveTo(7, 0); c.lineTo(-4.5, 4.2); c.lineTo(-4.5, -4.2);
          c.closePath();
          c.fillStyle = U.rgba(U.mix(col, '#ffffff', 0.35), 0.95);
          c.fill();
          c.restore();
        }
      };

      const pressAt = (lat) => {
        const a = Math.abs(lat);
        if (a < 8) return '低压';
        if (Math.abs(a - 30) < 8) return '高压';
        if (Math.abs(a - 60) < 8) return '低压';
        return '高压';
      };
      const pressColor = (txt) => txt === '低压' ? '#ff8b8b' : '#7fb4ff';
      const drawPressTag = (lat, txt) => {
        const pp = E.latLonToPoint(lat, spin + 18, R * 1.30);
        if (!isFront(pp, 0.02)) return;
        const qq = T.project(cm, pp, w, h);
        if (!qq.on) return;
        U.text(c, txt, qq.x, qq.y, { size: 10, align: 'center', weight: 700, color: pressColor(txt) });
      };

      const cell = rot ? CELLS.find((x) => x.id === selected) : null;
      if (rot) {
        if (cell) {
          drawCellRing(cell.rise, cell.sink, cell.color, 0.23, 2.7);
          drawPressTag(cell.rise, pressAt(cell.rise));
          drawPressTag(cell.sink, pressAt(cell.sink));
        }
      } else {
        // 不自转：没有地转偏向力 → 只形成南北两个单圈环流
        // 赤道受热上升 → 高空流向极地 → 极地冷却下沉 → 近地面流回赤道
        drawCellRing(0, 90, '#ff9f6b', 0.17, 2.7);
        drawCellRing(0, -90, '#ff9f6b', 0.17, 2.7);
        drawPressTag(0, '低压');
        drawPressTag(90, '高压');
        drawPressTag(-90, '高压');
      }

      // 统一排序绘制（近处遮挡远处）
      const twoSided = T.twoSided(overlay);
      T.drawFaces(c, cm, w, h, twoSided);

      /* ---- 七个气压带 / 六个风带 同时标注（避开重叠，仿教材示意图） ---- */
      if (wide && rot) {
        const cc = T.project(cm, T.v3(0, 0, 0), w, h);
        // 取「正对镜头的经线 +90°」那一点：它在球体边缘，与球心距离就是屏幕半径
        const pe = T.project(cm, E.latLonToPoint(0, spin + 90, R), w, h);
        let Rpx = Math.hypot(pe.x - cc.x, pe.y - cc.y);
        if (!(Rpx > 40)) {
          const f = (h * 0.5) / Math.tan(cm.fov * 0.5);
          Rpx = f * R / Math.sqrt(Math.max(0.04, cm.dist * cm.dist - R * R));
        }
        Rpx = Math.min(Rpx, Math.min(w, h) * 0.52);
        const labL = Math.max(152, cc.x - Rpx - 16);
        const labR = Math.min(w - 152, cc.x + Rpx + 16);
        const topLimit = 112, botLimit = h - 176;   // 让开标题与底部提示胶囊

        // 纬线圈的屏幕高度：沿整圈采样，只取看得见的那段，避免背面点投到画面中心
        const ringY = (lat) => {
          let sum = 0, n = 0;
          for (let k = 0; k < 48; k++) {
            const pj = T.project(cm, E.latLonToPoint(lat, (k / 48) * 360, R), w, h);
            if (pj.z > 0.02) { sum += pj.y; n++; }
          }
          if (!n) return lat > 0 ? cc.y - Rpx * 0.92 : cc.y + Rpx * 0.92;
          return sum / n;
        };

        // 竖直方向排布：先按真实纬度投影，再把拥挤的标签推开
        const layout = (list, keyLat) => {
          const items = list.map((it) => {
            const la = Math.max(-89, Math.min(89, it[keyLat]));
            return Object.assign({}, it, { y: ringY(la) });
          }).sort((a, b) => a.y - b.y);
          const n = items.length;
          // 可用高度不足时自动压缩间距，保证首尾都落在安全区内
          const GAP = Math.min(28, (botLimit - topLimit) / Math.max(1, n - 1));
          const pushDown = () => {
            for (let i = 0; i < n; i++) {
              items[i].y = Math.max(items[i].y, i === 0 ? topLimit : items[i - 1].y + GAP);
            }
          };
          pushDown();
          const over = items[n - 1].y - botLimit;
          if (over > 0) {
            for (let i = 0; i < n; i++) items[i].y -= over;
            pushDown();
          }
          return items;
        };

        const leader = (x0, y, x1, col) => {
          c.save();
          c.strokeStyle = U.rgba(col, .30);
          c.lineWidth = 1;
          c.setLineDash([2, 3]);
          c.beginPath();
          c.moveTo(x0, y);
          c.lineTo(x1, y);
          c.stroke();
          c.restore();
        };

        // 左侧：七个气压带
        layout(BELTS, 'lat').forEach((b) => {
          const col = b.type === 'low' ? '#ff7b86' : '#5db4ff';
          const latC = Math.max(-89, Math.min(89, b.lat));
          const limbX = cc.x - Rpx * Math.cos(latC * Math.PI / 180) * 0.99;
          leader(labL + 7, b.y, Math.min(Math.max(limbX, labL + 40), labL + 58), col);
          U.dot(c, labL + 4, b.y, 2.3, col);
          U.text(c, b.name, labL - 1, b.y - 5, {
            size: 9, align: 'right', color: U.rgba(col, .96), weight: 600
          });
          U.text(c, b.deg, labL - 1, b.y + 8, {
            size: 7.4, align: 'right', color: 'rgba(150,182,218,.78)',
            family: 'ui-monospace, monospace'
          });
        });

        // 右侧：六个风带
        layout(WINDS.map((wb) => Object.assign({}, wb, { midLat: (wb.lat0 + wb.lat1) / 2 })), 'midLat')
          .forEach((wb) => {
            const limbX = cc.x + Rpx * Math.cos(wb.midLat * Math.PI / 180) * 0.99;
            leader(labR - 7, wb.y, Math.max(Math.min(limbX, labR - 40), labR - 58), wb.color);
            U.dot(c, labR - 4, wb.y, 2.3, wb.color);
            U.text(c, wb.name, labR + 1, wb.y, {
              size: 9, color: U.rgba(wb.color, .96), weight: 600
            });
          });
      }

      /* ---- 命中区 ---- */
      hits = [];
      if (rot) for (const cl of CELLS) {
        const midLat = (cl.lat0 + cl.lat1) / 2;
        const p = E.latLonToPoint(midLat, spin + 55, R * 1.02);
        if (!isFront(p, 0.15)) continue;
        const q = T.project(cm, p, w, h);
        hits.push({ x: q.x, y: q.y, id: cl.id });
      }

      /* ---- HUD ---- */
      U.text(c, rot ? '3D 三圈环流' : '单圈环流（不自转）', 16, 22, {
        size: 12.5, weight: 700, color: '#dbe9ff'
      });
      U.text(c, rot ? '气压带 · 风带 · 环流圈 在球面上闭合' : '假设不自转：赤道受热上升 → 高空流向极地 → 极地冷却下沉 → 近地面流回赤道', 16, 40, {
        size: 9.6, color: 'rgba(150,172,210,.8)'
      });

      if (!rot) {
        const bw = Math.min(300, w - 32);
        c.save();
        U.roundRect(c, 14, h - 76, bw, 60, 10);
        c.fillStyle = 'rgba(6,14,26,.88)';
        c.fill();
        c.strokeStyle = 'rgba(255,159,107,.5)';
        c.lineWidth = 1;
        c.stroke();
        c.restore();
        U.text(c, '单圈环流 · 不自转假设', 28, h - 56, { size: 12, weight: 700, color: '#ff9f6b' });
        U.text(c, '没有地转偏向力，就不存在七个气压带和六个风带', 28, h - 39, { size: 9.2, color: 'rgba(180,200,232,.8)' });
        U.text(c, '打开「地球自转」看真实的三圈环流', 28, h - 24, { size: 8.5, color: 'rgba(140,168,210,.6)' });
      }
      if (cell) {
        const bw = Math.min(236, w - 32);
        c.save();
        U.roundRect(c, 14, h - 76, bw, 60, 10);
        c.fillStyle = 'rgba(6,14,26,.88)';
        c.fill();
        c.strokeStyle = U.rgba(cell.color, 0.5);
        c.lineWidth = 1;
        c.stroke();
        c.restore();
        U.text(c, cell.name + ' · ' + cell.sub, 28, h - 56, {
          size: 12, weight: 700, color: cell.color
        });
        U.text(c, `${Math.abs(cell.lat0)}°–${Math.abs(cell.lat1)}° ${cell.lat0 >= 0 ? 'N' : 'S'}`, 28, h - 38, {
          size: 9.5, color: 'rgba(180,200,232,.8)', family: 'ui-monospace, monospace'
        });
        U.text(c, '点击另一条环流可切换', 28, h - 23, { size: 8.5, color: 'rgba(140,168,210,.6)' });
      }

      // 视角状态
      {
        const label = autoSpin ? '视角：自动旋转' : '视角：手动（点此恢复）';
        const col = autoSpin ? 'rgba(140,200,240,.75)' : accent;
        const tw = label.length * 11.5;
        c.save();
        tagRect = { x: w - tw - 26, y: 14, w: tw + 16, h: 20 };
        U.roundRect(c, w - tw - 26, 14, tw + 16, 20, 6);
        c.fillStyle = 'rgba(8,16,30,.7)';
        c.fill();
        c.strokeStyle = U.rgba(autoSpin ? '#8fd4ff' : accent, 0.35);
        c.lineWidth = 1;
        c.stroke();
        c.restore();
        U.text(c, label, w - 18, 24, {
          size: 9.2, align: 'right', color: col, weight: 600, family: 'ui-monospace, monospace'
        });
      }

      U.text(c, '拖动旋转 · Ctrl+滚轮缩放', w - 16, h - 14, {
        size: 9, align: 'right', color: 'rgba(140,168,210,.55)'
      });
    };

    /* ---- 交互 ---- */
    let dragging = false;
    let moved = 0;
    let sTiltRef = null;
    let sYawRef = null;
    let tagRect = null;
    let inertiaY = 0, inertiaP = 0;
    const stage = U.stage(box, draw, {
      pointer: true,
      onPointer: (type, x, y, e, dx, dy) => {
        if (type === 'down') {
          dragging = true;
          moved = 0;
          inertiaY = 0; inertiaP = 0;
        } else if (type === 'drag' && dragging) {
          moved += Math.abs(dx) + Math.abs(dy);
          const dyaw = -dx * 0.0095;
          const dpit = dy * 0.0065;
          cam.yaw += dyaw;
          cam.pitch = U.clamp(cam.pitch + dpit, -1.25, 1.25);
          inertiaY = U.clamp(inertiaY * 0.65 + dyaw * 0.35, -0.28, 0.28);
          inertiaP = U.clamp(inertiaP * 0.65 + dpit * 0.35, -0.20, 0.20);
          autoSpin = false;
          if (tgSpin && tgSpin.set) tgSpin.set(false);
          // 同步滑块，防止之后拖动滑块把视角「拉回去」
          if (sTiltRef && sTiltRef.set) sTiltRef.set(Math.round(U.deg(cam.pitch)));
          if (sYawRef && sYawRef.set) {
            let yv = U.deg(cam.yaw);
            yv = ((yv + 180) % 360 + 360) % 360 - 180;
            sYawRef.set(Math.round(yv));
          }
        } else if (type === 'up') {
          // 轻点（几乎没移动）才算选择，拖动一律只旋转
          if (moved < 7) {
            // 点在右上角「视角」标签上 → 切换自动旋转
            if (tagRect && x >= tagRect.x && x <= tagRect.x + tagRect.w &&
                y >= tagRect.y && y <= tagRect.y + tagRect.h) {
              autoSpin = !autoSpin;
              if (tgSpin && tgSpin.set) tgSpin.set(autoSpin);
              dragging = false;
              return;
            }
            try {
              const hit = hits.find((q) => Math.hypot(x - q.x, y - q.y) < 30);
              if (hit) {
                selected = hit.id;
                cellSeg.select(CELLS.findIndex((q) => q.id === hit.id));
                if (G.toast) G.toast(CELLS.find((q) => q.id === hit.id).name);
              }
            } catch (err) { console.warn(err); }
          }
          dragging = false;
        } else if (type === 'move') {
          const hit = hits.find((q) => Math.hypot(x - q.x, y - q.y) < 30);
          hover = hit ? hit.id : null;
          box.style.cursor = hit ? 'pointer' : 'grab';
        } else if (type === 'leave') {
          hover = null;
        }
      }
    });
    T.wheelZoom(cam, box, 1.9, 7);
    T.bindCameraKeys(cam, box, { defaults: { yaw: 0.9, pitch: 0.26, dist: 2.75 }, min: 1.9, max: 7,
      onReset: () => { autoSpin = true; if (tgSpin && tgSpin.set) tgSpin.set(true); if (sTiltRef && sTiltRef.set) sTiltRef.set(15); } });
    window.__cam3d = cam;   // DEBUG

    /* ---- 控制区 ---- */
    const ctrls = U.el('div', 'controls');
    const tgRot = U.toggle({
      label: '地球自转（地转偏向力）', value: true, accent,
      onChange: (v) => { rot = v; }
    });
    const tgSpin = U.toggle({
      label: '视角自动旋转', value: true, accent,
      onChange: (v) => { autoSpin = v; }
    });
    const tgWind = U.toggle({
      label: '显示风带箭头', value: true, accent,
      onChange: (v) => { showWind = v; }
    });
    const tgCloud = U.toggle({
      label: '显示云层', value: true, accent,
      onChange: (v) => { showClouds = v; }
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
    const sTilt = U.slider({
      label: '视角高度', min: -55, max: 65, step: 1, value: 15,
      format: (v) => v + '°', accent,
      onInput: (v) => { cam.pitch = U.rad(v); }
    });
    sTiltRef = sTilt;
    // 转动地球：拖动之外的备用入口（有些设备横向手势会被系统抢走）
    const sYaw = U.slider({
      label: '转动地球', min: -180, max: 180, step: 1, value: 52,
      format: (v) => (v >= 0 ? '东经 ' : '西经 ') + Math.abs(v) + '°', accent,
      onInput: (v) => {
        cam.yaw = U.rad(v);
        autoSpin = false;
        if (tgSpin && tgSpin.set) tgSpin.set(false);
      }
    });
    sYawRef = sYaw;
    const sCloud = U.slider({
      label: '云层移动速度', min: 0, max: 3, step: 0.1, value: 1,
      format: (v) => v.toFixed(1) + ' ×', accent,
      onInput: (v) => { cloudSpeed = v; }
    });
    const resetBtn = U.el('button', 'filter-btn', '↺ 重置视角');
    resetBtn.type = 'button';
    resetBtn.addEventListener('click', () => {
      cam.yaw = 0.9; cam.pitch = 0.26; cam.dist = 2.75;
      autoSpin = true; tgSpin.set(true);
      if (sTiltRef && sTiltRef.set) sTiltRef.set(15);
      sTilt.set(15);
      if (sYawRef && sYawRef.set) sYawRef.set(52);
    });
    const rowReset = U.el('div', 'ctrl');
    rowReset.append(U.el('div', 'ctrl-label', '<span>视角</span>'));
    const rowBtn = U.el('div', 'btn-row');
    rowBtn.append(resetBtn);
    rowReset.append(rowBtn);

    ctrls.append(tgRot.el, tgSpin.el, tgWind.el, tgCloud.el, sCloud.el, cellSeg.el, sYaw.el, sTilt.el, rowReset);
    shell.append(ctrls);

    shell.append(U.legend([
      { label: '低气压带（气流上升）', color: '#ff5f6d' },
      { label: '高气压带（气流下沉）', color: '#4da3ff' },
      { label: '低纬环流', color: '#4cc9f0' },
      { label: '中纬环流', color: '#b388ff' },
      { label: '高纬环流', color: '#9aa8bd' }
    ]));

    shell.append(U.el('div', 'model-note',
      '箭头是真实的三维实体：会随地球旋转被遮挡、产生明暗。可以拖动从任意角度观察三圈环流如何绕地球闭合，' +
      '注意环流圈里"上升—高空回流—下沉—近地面回流"的完整路径。'));

    if (hintEl) hintEl.textContent = '写实 3D · 可旋转';
    return { destroy() { stage.destroy(); } };
  };
})(window.GEO);

















