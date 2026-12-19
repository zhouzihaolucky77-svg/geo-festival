/* =========================================================
   模型 07 · 世界洋流分布
   简化世界地图 + 流动粒子 + 寒暖流性质
   ========================================================= */
(function (G) {
  'use strict';
  const U = G.util;

  /* 简化大陆轮廓（经度, 纬度），刻意粗化，只求辨识 */
  const LAND = [
    // 北美洲
    [[-168, 65], [-156, 71], [-135, 70], [-110, 72], [-90, 73], [-78, 70], [-64, 61],
     [-56, 50], [-66, 44], [-76, 36], [-81, 26], [-97, 26], [-105, 21], [-114, 29],
     [-124, 40], [-130, 52], [-145, 60], [-168, 65]],
    // 中美洲
    [[-97, 16], [-88, 15], [-83, 9], [-77, 8], [-83, 15], [-92, 18], [-97, 16]],
    // 南美洲
    [[-78, 8], [-66, 11], [-52, 9], [-44, 2], [-35, -6], [-39, -16], [-48, -25],
     [-58, -36], [-62, -44], [-68, -54], [-74, -50], [-73, -40], [-71, -20], [-79, -6], [-78, 8]],
    // 非洲
    [[-17, 15], [-16, 21], [-10, 27], [0, 32], [10, 37], [20, 33], [32, 31], [35, 24],
     [40, 15], [43, 11], [51, 11], [47, 4], [42, -2], [40, -12], [35, -22], [32, -29],
     [24, -34], [18, -34], [13, -23], [9, -10], [5, 2], [-4, 5], [-13, 9], [-17, 15]],
    // 欧洲
    [[-10, 37], [-9, 43], [-2, 47], [2, 51], [7, 54], [10, 58], [18, 62], [26, 66],
     [30, 70], [22, 70], [12, 65], [5, 59], [-1, 55], [-5, 50], [-10, 44], [-10, 37]],
    // 亚洲
    [[30, 70], [50, 72], [70, 74], [95, 77], [120, 75], [145, 72], [170, 68], [178, 64],
     [165, 60], [155, 56], [143, 50], [140, 44], [130, 38], [122, 30], [115, 22],
     [108, 14], [103, 4], [99, 10], [95, 18], [90, 22], [88, 20], [80, 8], [73, 18],
     [64, 24], [57, 26], [52, 34], [46, 40], [40, 41], [36, 36], [30, 40], [30, 70]],
    // 澳大利亚
    [[113, -22], [122, -18], [130, -12], [142, -11], [147, -19], [153, -28], [150, -38],
     [140, -38], [130, -32], [118, -34], [113, -22]],
    // 南极洲
    [[-180, -72], [-120, -73], [-60, -68], [0, -72], [60, -69], [120, -72], [180, -72],
     [180, -90], [-180, -90]]
  ];

  /* 主要洋流：路径点（经,纬）+ 性质 */
  const CURRENTS = [
    /* ---- 太平洋 ---- */
    // 北赤道暖流：自东向西，跨日界线写成连续经度（260°=100°W），避免横穿整幅
    { name: '北赤道暖流', type: 'warm', path: [[260, 10], [220, 8], [180, 10], [140, 12]] },
    { name: '日本暖流（黑潮）', type: 'warm', path: [[128, 18], [135, 24], [142, 31], [150, 40]] },
    { name: '北太平洋暖流', type: 'warm', path: [[150, 40], [180, 43], [215, 45], [240, 43]] },
    { name: '加利福尼亚寒流', type: 'cold', path: [[232, 42], [235, 32], [240, 22], [250, 14]] },
    // 北太平洋副极地环流（高纬环流圈）：阿拉斯加暖流北上 + 千岛寒流南下闭合
    { name: '阿拉斯加暖流', type: 'warm', path: [[220, 45], [205, 52], [195, 58], [188, 60]] },
    { name: '千岛寒流（亲潮）', type: 'cold', path: [[162, 57], [157, 50], [150, 44], [145, 40]] },
    // 南赤道暖流（太平洋）
    { name: '南赤道暖流', type: 'warm', path: [[270, -4], [230, -3], [185, -5], [150, -3]] },
    { name: '东澳大利亚暖流', type: 'warm', path: [[155, -16], [154, -26], [151, -36]] },
    { name: '秘鲁寒流', type: 'cold', path: [[282, -38], [280, -25], [275, -12], [268, -5]] },
    // 南半球高纬环流：南极绕极流 + 沿岸东风漂流
    { name: '西风漂流（南极绕极流）', type: 'cold', path: [[-180, -48], [-120, -50], [-60, -52], [0, -50], [60, -50], [120, -48], [180, -48]] },
    { name: '南极沿岸流（东风漂流）', type: 'cold', path: [[180, -70], [120, -70], [60, -70], [0, -70], [-60, -69], [-120, -71], [-180, -70]] },

    /* ---- 大西洋 ---- */
    { name: '大西洋北赤道暖流', type: 'warm', path: [[-20, 12], [-40, 10], [-58, 12]] },
    { name: '墨西哥湾暖流', type: 'warm', path: [[-85, 24], [-78, 30], [-72, 36], [-62, 40]] },
    { name: '北大西洋暖流', type: 'warm', path: [[-62, 40], [-45, 48], [-20, 55], [2, 61]] },
    // 北大西洋副极地环流：拉布拉多寒流 + 东格陵兰寒流
    { name: '拉布拉多寒流', type: 'cold', path: [[-56, 62], [-53, 54], [-50, 47], [-55, 43]] },
    { name: '东格陵兰寒流', type: 'cold', path: [[2, 78], [-6, 74], [-16, 70], [-26, 66]] },
    { name: '加那利寒流', type: 'cold', path: [[-12, 40], [-16, 30], [-20, 20], [-22, 13]] },
    { name: '南赤道暖流（大西洋）', type: 'warm', path: [[2, -1], [-14, -1], [-30, -3]] },
    { name: '巴西暖流', type: 'warm', path: [[-35, -10], [-40, -20], [-48, -30]] },
    { name: '本格拉寒流', type: 'cold', path: [[15, -30], [12, -20], [10, -10], [8, -2]] },

    /* ---- 印度洋 ---- */
    { name: '南赤道暖流（印度洋）', type: 'warm', path: [[100, -8], [80, -6], [60, -8], [40, -10]] },
    { name: '莫桑比克/厄加勒斯暖流', type: 'warm', path: [[42, -12], [40, -22], [35, -33]] },
    { name: '西澳大利亚寒流', type: 'cold', path: [[112, -34], [110, -25], [107, -15]] }
  ];

  const WARM = '#ff7a59', COLD = '#5cc8ff';

  G.models_impl = G.models_impl || {};

  /* 真实卫星底图（NASA Blue Marble） */
  let earthImg = null;
  (function loadEarth() {
    const im = new Image();
    im.onload = () => { earthImg = im; };
    im.src = 'assets/img/earth-day.jpg';
  })();



  G.models_impl['ocean-currents'] = function (root, ctxInfo) {
    const accent = ctxInfo.accent;
    const { box, shell } = U.stageShell(root, {
      accent,
      hint: '点击洋流查看名称与性质 · 拖动地图平移',
      hintRight: '简化世界地图'
    });

    let showLabels = true;
    let showWarm = true, showCold = true;
    let speed = 1;
    let selected = -1;
    let hover = -1;
    let particles = [];
    let panFrac = -0.5;   // 视角中心：-0.5 = 以 180° 经线为中心，太平洋完整居中
    let dragging = false;
    let lastT = 0;

    const P = (lon, lat, w, h, ox) => {
      const x = ((lon + 180) / 360) * w + ox;
      const y = ((90 - lat) / 180) * h;
      return { x, y };
    };

    // 初始化粒子
    CURRENTS.forEach((cur, ci) => {
      const per = Math.max(3, Math.round(cur.path.length * 2.2));
      particles[ci] = Array.from({ length: per }, (_, i) => ({ t: i / per, off: Math.random() * 6 - 3 }));
    });

    const draw = (c, w, h, t) => {
      const dt = lastT ? Math.min(0.05, t - lastT) : 0.016;
      lastT = t;

      c.clearRect(0, 0, w, h);
      // 海洋底色
      const og = c.createLinearGradient(0, 0, 0, h);
      og.addColorStop(0, '#0d2440');
      og.addColorStop(0.5, '#102c4c');
      og.addColorStop(1, '#0d2440');
      c.fillStyle = og;
      c.fillRect(0, 0, w, h);

      const labelBoxes = [];
      const mapW = w * 1.0;
      const mapH = h * 0.86;
      const oy = h * 0.07;
      // 视角偏移按比例存：-0.5 表示把 0° 经线推到左边缘，180° 落在正中，太平洋整片看得全
      const ox = panFrac * mapW;

      /* ---- 真实卫星底图（暗化冷调，作为洋流底衬） ---- */
      if (earthImg) {
        c.save();
        c.beginPath();
        c.rect(0, oy, w, mapH);
        c.clip();
        c.filter = 'brightness(0.92) saturate(0.95) contrast(1.02)';
        for (const dx of [-mapW, 0, mapW]) {
          c.drawImage(earthImg, ox + dx, oy, mapW, mapH);
        }
        c.filter = 'none';
        c.globalCompositeOperation = 'multiply';
        c.fillStyle = 'rgba(34,104,158,.26)';
        c.fillRect(0, oy, w, mapH);
        c.globalCompositeOperation = 'source-over';
        const fade = c.createLinearGradient(0, oy, 0, oy + mapH);
        // 只压两极（冰盖太亮会抢眼睛），中低纬保持明亮
        fade.addColorStop(0, 'rgba(7,12,24,.88)');
        fade.addColorStop(0.07, 'rgba(7,12,24,.60)');
        fade.addColorStop(0.15, 'rgba(7,12,24,.10)');
        fade.addColorStop(0.18, 'rgba(7,12,24,0)');
        fade.addColorStop(0.80, 'rgba(7,12,24,0)');
        fade.addColorStop(0.86, 'rgba(7,12,24,.45)');
        fade.addColorStop(0.93, 'rgba(7,12,24,.80)');
        fade.addColorStop(1, 'rgba(7,12,24,.94)');
        c.fillStyle = fade;
        c.fillRect(0, oy, w, mapH);
        c.restore();
      }

      // 平移到太平洋为中心后，内容层要跟着地图一起循环，否则右半幅是空的
      for (const wx of [-mapW, 0, mapW]) {
      c.save();
      c.translate(wx, 0);

      // 经纬网
      c.save();
      c.strokeStyle = 'rgba(120,160,210,.10)';
      c.lineWidth = 1;
      for (let lon = -180; lon <= 180; lon += 30) {
        const p0 = P(lon, 90, mapW, mapH, ox), p1 = P(lon, -90, mapW, mapH, ox);
        c.beginPath(); c.moveTo(p0.x, oy + p0.y); c.lineTo(p1.x, oy + p1.y); c.stroke();
      }
      for (let lat = -60; lat <= 60; lat += 30) {
        const p0 = P(-180, lat, mapW, mapH, ox), p1 = P(180, lat, mapW, mapH, ox);
        c.beginPath(); c.moveTo(p0.x, oy + p0.y); c.lineTo(p1.x, oy + p1.y); c.stroke();
      }
      // 赤道
      const e0 = P(-180, 0, mapW, mapH, ox), e1 = P(180, 0, mapW, mapH, ox);
      U.line(c, e0.x, oy + e0.y, e1.x, oy + e1.y, 'rgba(255,180,120,.18)', 1.2, [5, 6]);
      c.restore();

      // 陆地
      for (const poly of LAND) {
        if (earthImg) break;   // 有卫星底图时不再画简化陆地，避免错位
        c.beginPath();
        poly.forEach(([lon, lat], i) => {
          const p = P(lon, lat, mapW, mapH, ox);
          if (i === 0) c.moveTo(p.x, oy + p.y); else c.lineTo(p.x, oy + p.y);
        });
        c.closePath();
        // 有卫星底图时只做轻描边，避免"双重大陆"
        if (earthImg) {
          c.fillStyle = 'rgba(150,200,180,.05)';
          c.fill();
          c.strokeStyle = 'rgba(160,215,195,.30)';
          c.lineWidth = 0.9;
          c.stroke();
        } else {
          c.fillStyle = 'rgba(46,62,58,.92)';
          c.fill();
          c.strokeStyle = 'rgba(120,170,150,.35)';
          c.lineWidth = 1;
          c.stroke();
        }
      }

      // 赤道文字
      U.text(c, '赤道', e1.x - 44, oy + e0.y + 12, { size: 8, color: 'rgba(255,190,140,.38)' });

      // 洋流
      for (let ci = 0; ci < CURRENTS.length; ci++) {
        const cur = CURRENTS[ci];
        const isWarm = cur.type === 'warm';
        if (isWarm ? !showWarm : !showCold) continue;
        const base = isWarm ? WARM : COLD;
        const isSel = selected === ci;
        const isHov = hover === ci;

        // 路径
        const pts = cur.path.map(([lon, lat]) => {
          const p = P(lon, lat, mapW, mapH, ox);
          return { x: p.x, y: oy + p.y };
        });

        c.save();
        c.strokeStyle = U.rgba(base, isSel ? 0.85 : isHov ? 0.6 : 0.3);
        c.lineWidth = isSel ? 3 : isHov ? 2.2 : 1.4;
        if (isSel) { c.shadowColor = base; c.shadowBlur = 12; }
        U.smoothLine(c, pts, U.rgba(base, isSel ? 0.85 : isHov ? 0.6 : 0.28), isSel ? 3 : 1.4);
        c.restore();

        // 粒子
        for (const pt of particles[ci]) {
          pt.t = (pt.t + dt * 0.075 * speed * (isSel ? 1.5 : 1)) % 1;
          const seg = pt.t * (pts.length - 1);
          const i0 = Math.floor(seg);
          const frac = seg - i0;
          const a = pts[i0], b = pts[Math.min(pts.length - 1, i0 + 1)];
          const x = U.lerp(a.x, b.x, frac);
          const y = U.lerp(a.y, b.y, frac) + pt.off;
          const ang = Math.atan2(b.y - a.y, b.x - a.x);
          c.save();
          c.translate(x, y);
          c.rotate(ang);
          c.fillStyle = U.rgba(base, isSel ? 1 : 0.8);
          if (isSel) { c.shadowColor = base; c.shadowBlur = 8; }
          c.beginPath();
          c.moveTo(4.2, 0); c.lineTo(-2.6, 2.4); c.lineTo(-2.6, -2.4);
          c.closePath();
          c.fill();
          c.restore();
        }

        // 标签：沿法线抬离线条 + 半透明底片；统一用屏幕坐标，跟随循环平移
        // 窄屏只标选中的那一条，其余靠点击查看，避免名字叠字
        if (showLabels && (w >= 620 || isSel)) {
          const k = Math.floor(pts.length / 2);
          const mid = pts[k];
          const midSX = mid.x + wx;                 // 该副本在屏幕上的位置
          if (midSX > 46 && midSX < w - 46) {
            const pa = pts[Math.max(0, k - 1)];
            const pb = pts[Math.min(pts.length - 1, k + 1)];
            let nx = -(pb.y - pa.y), ny = (pb.x - pa.x);
            const LL = Math.hypot(nx, ny) || 1;
            nx /= LL; ny /= LL;
            if (ny > 0) { nx = -nx; ny = -ny; }        // 统一往上方偏
            const OFF = 16;
            const fs = isSel ? 10.5 : 9;
            const twd = cur.name.length * fs + 12;
            // 撞了不丢，换四个候选位置再试；全撞才放弃
            const cand = [
              [nx * OFF, ny * OFF],
              [nx * OFF, ny * OFF + 21],
              [nx * OFF * 1.9, ny * OFF - 15],
              [-nx * OFF * 0.8, ny * OFF + 36]
            ];
            let sx2 = null, sy2 = null, box = null;
            for (const [dx, dy] of cand) {
              const txS = U.clamp(midSX + dx, 84, w - 84);
              const ty = mid.y + dy;
              const b = { x0: txS - twd / 2, x1: txS + twd / 2, y0: ty - 9.5, y1: ty + 9.5 };
              const hit = labelBoxes.some((q) =>
                b.x0 < q.x1 && b.x1 > q.x0 && b.y0 < q.y1 && b.y1 > q.y0);
              if (!hit) { sx2 = txS; sy2 = ty; box = b; break; }
            }
            if (sx2 !== null || isSel || isHov) {
              if (sx2 === null) {
                sx2 = U.clamp(midSX + nx * OFF, 84, w - 84);
                sy2 = mid.y + ny * OFF;
                box = { x0: sx2 - twd / 2, x1: sx2 + twd / 2, y0: sy2 - 9.5, y1: sy2 + 9.5 };
              }
              labelBoxes.push(box);
              const lx2 = sx2 - wx;                 // 转回当前平移坐标系
              c.save();
              U.roundRect(c, box.x0 - wx, box.y0, twd, 19, 5);
              c.fillStyle = isSel ? 'rgba(8,20,38,.82)' : 'rgba(6,13,26,.58)';
              c.fill();
              c.restore();
              U.text(c, cur.name, lx2, sy2 + 0.5, {
                size: fs, align: 'center', weight: isSel ? 700 : 600,
                color: U.rgba(base, isSel ? 1 : isHov ? 1 : 0.95)
              });
            }
          }
        }
      }

      /* ---- 图例 ---- */
      const lx = 14, ly = h - 52;
      if (!(w < 620 && selected >= 0)) {
      c.save();
      U.roundRect(c, lx, ly, 150, 42, 9);
      c.fillStyle = 'rgba(10,18,34,.82)';
      c.fill();
      c.strokeStyle = 'rgba(140,175,220,.2)';
      c.stroke();
      c.restore();
      U.line(c, lx + 12, ly + 14, lx + 30, ly + 14, WARM, 2.6);
      U.text(c, '暖流（增温增湿）', lx + 36, ly + 14, { size: 9.5, color: 'rgba(255,180,150,.95)' });
      U.line(c, lx + 12, ly + 30, lx + 30, ly + 30, COLD, 2.6);
      U.text(c, '寒流（降温减湿）', lx + 36, ly + 30, { size: 9.5, color: 'rgba(150,215,255,.95)' });
      }

      // 选中信息
      if (selected >= 0) {
        const cur = CURRENTS[selected];
        const isWarm = cur.type === 'warm';
        const txt = isWarm
          ? '暖流：水温高于流经海区，使沿岸气温升高、降水增多'
          : '寒流：水温低于流经海区，使沿岸气温降低、降水减少';
        const bw = Math.min(w - 28, 330);
        c.save();
        U.roundRect(c, w - bw - 14, h - 62, bw, 52, 10);
        c.fillStyle = 'rgba(10,18,34,.9)';
        c.fill();
        c.strokeStyle = U.rgba(isWarm ? WARM : COLD, 0.45);
        c.stroke();
        c.restore();
        U.text(c, cur.name, w - bw - 14 + 14, h - 62 + 17, {
          size: 11.5, weight: 700, color: isWarm ? '#ffb49a' : '#9fdcff'
        });
        U.text(c, txt, w - bw - 14 + 14, h - 62 + 36, { size: 9, color: 'rgba(180,200,232,.85)' });
      }

      // 顶部标题
      U.text(c, '世界主要洋流（简化）', 16, 20, { size: 11.5, weight: 700, color: '#dbe9ff' });
      U.text(c, w < 620 ? '中低纬「北顺南逆」· 北中高纬逆时针' : '洋流规律：中低纬大洋环流「北顺南逆」；北半球中高纬呈逆时针；南半球中高纬为西风漂流', 16, 37, {
        size: 9.4, color: 'rgba(150,172,210,.7)'
      });

      c.restore();
      }
    };

    /* ---- 命中检测 ---- */
    const hitTest = (mx, my) => {
      const w = stage.width, h = stage.height;
      const mapW = w, mapH = h * 0.86, oy = h * 0.07;
      let best = -1, bestD = 22;
      for (let ci = 0; ci < CURRENTS.length; ci++) {
        const cur = CURRENTS[ci];
        // 世界地图横向循环三份，命中也必须把三份副本都算上
        for (const wx of [-mapW, 0, mapW]) {
          const pts = cur.path.map(([lon, lat]) => {
            const p = P(lon, lat, mapW, mapH, panFrac * mapW);
            return { x: p.x + wx, y: oy + p.y };
          });
          for (let i = 0; i < pts.length - 1; i++) {
            const seg = distToSeg(mx, my, pts[i], pts[i + 1]);
            if (seg.d < bestD) { bestD = seg.d; best = ci; }
          }
        }
      }
      return best;
    };

    const distToSeg = (px, py, a, b) => {
      const dx = b.x - a.x, dy = b.y - a.y;
      const L2 = dx * dx + dy * dy;
      let t2 = L2 ? ((px - a.x) * dx + (py - a.y) * dy) / L2 : 0;
      t2 = U.clamp(t2, 0, 1);
      const x = a.x + t2 * dx, y = a.y + t2 * dy;
      return { d: Math.hypot(px - x, py - y) };
    };

    const stage = U.stage(box, draw, {
      pointer: true,
      onPointer: (type, x, y, e, dx) => {
        if (type === 'move') {
          const hit = hitTest(x, y);
          hover = hit;
          box.style.cursor = hit >= 0 ? 'pointer' : 'grab';
        } else if (type === 'down') {
          const hit = hitTest(x, y);
          if (hit >= 0) {
            selected = hit;
            if (window.GEO.toast && stage.width >= 620) window.GEO.toast(CURRENTS[hit].name + (CURRENTS[hit].type === 'warm' ? '（暖流）' : '（寒流）'));
          } else {
            dragging = true;
          }
        } else if (type === 'drag' && dragging) {
          panFrac = U.clamp(panFrac + dx / Math.max(1, stage.width), -1, 1);
        } else if (type === 'up') {
          dragging = false;
        } else if (type === 'leave') {
          hover = -1;
        }
      }
    });

    /* ---- 控制区 ---- */
    const ctrls = U.el('div', 'controls');
    const sSpeed = U.slider({
      label: '洋流流速', min: 0.2, max: 3, step: 0.1, value: 1,
      format: (v) => v.toFixed(1) + ' ×', accent,
      onInput: (v) => { speed = v; }
    });
    const tgWarm = U.toggle({ label: '显示暖流', value: true, accent, onChange: (v) => { showWarm = v; } });
    const tgCold = U.toggle({ label: '显示寒流', value: true, accent, onChange: (v) => { showCold = v; } });
    const tgLab = U.toggle({ label: '显示洋流名称', value: true, accent, onChange: (v) => { showLabels = v; } });
    ctrls.append(sSpeed.el, tgWarm.el, tgCold.el, tgLab.el);
    shell.append(ctrls);

    const ro = U.readouts([
      { key: 'warm', label: '暖流数量' },
      { key: 'cold', label: '寒流数量' },
      { key: 'sel', label: '当前选中' },
      { key: 'rule', label: '环流规律' }
    ]);
    shell.append(ro.el);

    const update = () => {
      ro.set('warm', CURRENTS.filter((c) => c.type === 'warm').length + ' 条');
      ro.set('cold', CURRENTS.filter((c) => c.type === 'cold').length + ' 条');
      ro.set('sel', selected >= 0 ? CURRENTS[selected].name : '点击洋流选择');
      ro.set('rule', '中低纬北顺南逆 · 北中高纬逆时针');
    };
    update();
    const iv = setInterval(update, 400);

    shell.append(U.el('div', 'model-note',
      '判断寒暖流：从水温高的海区流向水温低的海区为暖流，反之为寒流。' +
      '洋流对地理环境的影响：① 调节全球热量平衡 ② 影响沿岸气候（暖流增温增湿、寒流降温减湿）' +
      '③ 影响渔场分布（寒暖流交汇、上升流处易形成大渔场）④ 影响航行 ⑤ 影响污染物扩散。'));

    return { destroy() { clearInterval(iv); stage.destroy(); } };
  };
})(window.GEO);
