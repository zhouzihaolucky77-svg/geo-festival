/* =========================================================
   模型 08 · 等高线与地形
   程序化高程场 + marching squares 实时等高线 + 剖面
   ========================================================= */
(function (G) {
  'use strict';
  const U = G.util;

  // 基础山峰（相对坐标 0-1）
  const BASE_PEAKS = [
    { x: 0.28, y: 0.34, h: 0.92, sx: 0.20, sy: 0.22, name: '主峰' },
    { x: 0.62, y: 0.52, h: 0.68, sx: 0.17, sy: 0.15, name: '次峰' },
    { x: 0.78, y: 0.24, h: 0.52, sx: 0.13, sy: 0.14, name: '山肩' },
    { x: 0.40, y: 0.76, h: 0.34, sx: 0.16, sy: 0.12, name: '缓丘' }
  ];

  const ramp = U.ramp([
    [0.00, '#123a4a'],
    [0.16, '#1d5a52'],
    [0.34, '#3f7a4a'],
    [0.52, '#7c9a44'],
    [0.68, '#b6a24c'],
    [0.82, '#c98652'],
    [0.93, '#d9d3c8'],
    [1.00, '#ffffff']
  ]);

  G.models_impl = G.models_impl || {};

  G.models_impl['contour-map'] = function (root, ctxInfo) {
    const accent = ctxInfo.accent;
    const { box, shell } = U.stageShell(root, {
      accent,
      hint: '拖动山峰移动 · 点击地形读取海拔 · Ctrl+滚轮缩放',
      hintRight: '等高线实时重算'
    });

    let peaks = BASE_PEAKS.map((p) => ({ ...p }));
    let selected = 0;
    let interval = 50;          // 等高距（米）
    let maxH = 1200;            // 最高海拔
    let showFill = true;        // 分层设色
    let showLines = true;
    let dragPeak = -1;
    let probe = null;           // 点击读取的点
    let zoom = 1;
    let offX = 0, offY = 0;
    let dragMap = false;
    let lastM = { x: 0, y: 0 };
    let needSample = true;
    let samples = null;
    let cols = 0, rows = 0;
    let gridData = null;

    /* ---- 高程函数 ---- */
    const height = (u, v) => {
      let h = 0.06;
      for (const p of peaks) {
        const dx = (u - p.x) / p.sx;
        const dy = (v - p.y) / p.sy;
        h += p.h * Math.exp(-(dx * dx + dy * dy) * 0.85);
      }
      // 山脊噪声
      h += U.fbm(u * 5.5, v * 5.5, 3) * 0.09;
      return U.clamp(h, 0, 1.15);
    };

    /* ---- marching squares ---- */
    const contourSegments = (grid, c, colsN, rowsN) => {
      const segs = [];
      const at = (i, j) => grid[j * colsN + i];
      for (let j = 0; j < rowsN - 1; j++) {
        for (let i = 0; i < colsN - 1; i++) {
          const v0 = at(i, j), v1 = at(i + 1, j), v2 = at(i + 1, j + 1), v3 = at(i, j + 1);
          let idx = 0;
          if (v0 > c) idx |= 1;
          if (v1 > c) idx |= 2;
          if (v2 > c) idx |= 4;
          if (v3 > c) idx |= 8;
          if (idx === 0 || idx === 15) continue;

          const ip = (a, b, va, vb) => a + ((c - va) / (vb - va)) * (b - a);
          const top = [ip(i, i + 1, v0, v1), j];
          const right = [i + 1, ip(j, j + 1, v1, v2)];
          const bottom = [ip(i, i + 1, v3, v2), j + 1];
          const left = [i, ip(j, j + 1, v0, v3)];

          const push = (a, b) => segs.push([a[0], a[1], b[0], b[1]]);
          switch (idx) {
            case 1: case 14: push(left, top); break;
            case 2: case 13: push(top, right); break;
            case 3: case 12: push(left, right); break;
            case 4: case 11: push(right, bottom); break;
            case 5: push(left, top); push(right, bottom); break;
            case 6: case 9: push(top, bottom); break;
            case 7: case 8: push(left, bottom); break;
            case 10: push(left, bottom); push(top, right); break;
          }
        }
      }
      return segs;
    };

    const draw = (c, w, h, t) => {
      c.clearRect(0, 0, w, h);
      c.fillStyle = '#060a12';
      c.fillRect(0, 0, w, h);

      // 地图区域
      const mapH = h * 0.72;
      const mapW = w;
      const mapY = 42;
      const sx = mapW / (cols || 1);
      const sy = mapH / (rows || 1);

      if (needSample) {
        cols = Math.max(90, Math.min(180, Math.round(mapW / 5)));
        rows = Math.max(60, Math.min(120, Math.round(mapH / 5)));
        samples = new Float32Array(cols * rows);
        for (let j = 0; j < rows; j++) {
          for (let i = 0; i < cols; i++) {
            samples[j * cols + i] = height(i / (cols - 1), j / (rows - 1));
          }
        }
        needSample = false;
      }

      /* ---- 分层设色 + 山体阴影 ---- */
      const img = c.createImageData(cols, rows);
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const v = samples[j * cols + i];
          const rgb = U.hex2rgb(ramp(v / 1.1));
          // 山体阴影
          const hL = samples[j * cols + Math.max(0, i - 1)];
          const hU = samples[Math.max(0, j - 1) * cols + i];
          const shade = 1 + (v - hL) * 3.2 + (v - hU) * 2.4;
          const k = U.clamp(shade, 0.45, 1.5);
          const o = (j * cols + i) * 4;
          img.data[o] = U.clamp(rgb.r * k, 0, 255);
          img.data[o + 1] = U.clamp(rgb.g * k, 0, 255);
          img.data[o + 2] = U.clamp(rgb.b * k, 0, 255);
          img.data[o + 3] = 255;
        }
      }
      // 用离屏 canvas 放大绘制
      if (!draw._off) {
        draw._off = document.createElement('canvas');
        draw._offCtx = draw._off.getContext('2d');
      }
      draw._off.width = cols; draw._off.height = rows;
      draw._offCtx.putImageData(img, 0, 0);
      c.save();
      c.imageSmoothingEnabled = true;
      c.drawImage(draw._off, 0, mapY, mapW, mapH);
      c.restore();

      /* ---- 等高线 ---- */
      if (showLines) {
        const maxLevel = Math.ceil((maxH + interval) / interval) * interval;
        for (let lv = interval; lv <= maxLevel; lv += interval) {
          const cVal = (lv / maxH) * 1.1;
          if (cVal > 1.2) break;
          const segs = contourSegments(samples, cVal, cols, rows);
          const isIndex = lv % (interval * 5) === 0;
          c.save();
          c.strokeStyle = isIndex ? 'rgba(255,244,220,.92)' : 'rgba(255,240,210,.45)';
          c.lineWidth = isIndex ? 1.5 : 0.9;
          c.beginPath();
          for (const s of segs) {
            c.moveTo(s[0] * sx, mapY + s[1] * sy);
            c.lineTo(s[2] * sx, mapY + s[3] * sy);
          }
          c.stroke();
          c.restore();

          // 计曲线标注
          if (isIndex && segs.length > 8) {
            const s = segs[Math.floor(segs.length * 0.35)];
            const lx = ((s[0] + s[2]) / 2) * sx;
            const ly = mapY + ((s[1] + s[3]) / 2) * sy;
            c.save();
            U.roundRect(c, lx - 15, ly - 7, 30, 13, 3);
            c.fillStyle = 'rgba(10,16,28,.72)';
            c.fill();
            c.restore();
            U.text(c, lv, lx, ly, { size: 8, align: 'center', color: 'rgba(255,244,215,.95)', weight: 600, family: 'ui-monospace, monospace' });
          }
        }
      }

      /* ---- 山峰标记 ---- */
      peaks.forEach((p, i) => {
        const x = p.x * mapW, y = mapY + p.y * mapH;
        const isSel = i === selected;
        const hgt = Math.round(p.h * maxH);
        c.save();
        c.strokeStyle = isSel ? '#fff' : 'rgba(255,255,255,.55)';
        c.lineWidth = isSel ? 2 : 1.2;
        c.beginPath(); c.arc(x, y, isSel ? 6 : 4, 0, U.TAU); c.stroke();
        if (isSel) {
          c.fillStyle = 'rgba(34,211,238,.9)';
          c.beginPath(); c.arc(x, y, 3, 0, U.TAU); c.fill();
        }
        c.restore();
        U.text(c, `${p.name}·${hgt}m`, x, y + (isSel ? 18 : 15), {
          size: 9.5, align: 'center', weight: isSel ? 700 : 500,
          color: isSel ? '#ffffff' : 'rgba(220,232,250,.8)', shadow: 5
        });
      });

      /* ---- 剖面线 ---- */
      const py = mapY + mapH * 0.5;
      U.line(c, 0, py, mapW, py, 'rgba(34,211,238,.5)', 1.2, [6, 5]);

      /* ---- 剖面图 ---- */
      const profY = mapY + mapH;
      const profH = h - profY - 6;
      if (profH > 34) {
        c.save();
        c.fillStyle = 'rgba(8,14,26,.95)';
        c.fillRect(0, profY, w, profH);
        c.restore();
        U.line(c, 0, profY, w, profY, 'rgba(140,175,220,.25)', 1);

        // 剖面曲线（沿 py 这一行）
        const jj = Math.round(rows * 0.5);
        const pts = [];
        for (let i = 0; i < cols; i++) {
          const v = samples[jj * cols + i];
          pts.push({ x: (i / (cols - 1)) * mapW, y: profY + profH - 8 - (v / 1.1) * (profH - 18) });
        }
        c.save();
        c.beginPath();
        c.moveTo(0, profY + profH);
        pts.forEach((p) => c.lineTo(p.x, p.y));
        c.lineTo(mapW, profY + profH);
        c.closePath();
        const pg = c.createLinearGradient(0, profY, 0, profY + profH);
        pg.addColorStop(0, 'rgba(240,160,32,.45)');
        pg.addColorStop(1, 'rgba(240,160,32,.04)');
        c.fillStyle = pg;
        c.fill();
        c.restore();
        U.smoothLine(c, pts, 'rgba(255,200,120,.9)', 1.6);

        // 峰顶标注
        U.text(c, '沿中间蓝线剖面（地形起伏）', 10, profY + 12, {
          size: 9, color: 'rgba(150,175,215,.7)'
        });
      }

      /* ---- 顶部信息 ---- */
      U.text(c, '等高线地形图', 14, 20, {
        size: 12, weight: 700, color: '#e8f0ff'
      });
      U.text(c, `等高距 ${interval} m ｜ 最高海拔 ${Math.round(maxH)} m ｜ 网格 ${cols}×${rows}`, 14, 34, {
        size: 9.5, color: 'rgba(140,168,210,.8)'
      });

      // 色标
      const lgW = 14, lgH = Math.min(120, mapH * 0.4);
      const lgX = w - lgW - 16, lgY = mapY + 14;
      for (let i = 0; i < lgH; i++) {
        const v = 1 - i / lgH;
        c.fillStyle = ramp(v);
        c.fillRect(lgX, lgY + i, lgW, 1);
      }
      c.strokeStyle = 'rgba(255,255,255,.25)';
      c.strokeRect(lgX, lgY, lgW, lgH);
      U.text(c, `${Math.round(maxH)}m`, lgX + lgW + 5, lgY + 4, { size: 8.5, color: 'rgba(220,232,250,.8)' });
      U.text(c, '0m', lgX + lgW + 5, lgY + lgH - 2, { size: 8.5, color: 'rgba(220,232,250,.8)' });

      /* ---- 点击探测 ---- */
      if (probe) {
        const px = probe.x, pyy = probe.y;
        if (px >= 0 && px <= mapW && pyy >= mapY && pyy <= mapY + mapH) {
          const u = px / mapW, v = (pyy - mapY) / mapH;
          probe.h = height(u, v) * maxH;
          c.save();
          c.strokeStyle = accent;
          c.lineWidth = 1.4;
          c.beginPath(); c.arc(px, pyy, 7, 0, U.TAU); c.stroke();
          c.beginPath();
          c.moveTo(px - 12, pyy); c.lineTo(px - 4, pyy);
          c.moveTo(px + 4, pyy); c.lineTo(px + 12, pyy);
          c.moveTo(px, pyy - 12); c.lineTo(px, pyy - 4);
          c.moveTo(px, pyy + 4); c.lineTo(px, pyy + 12);
          c.stroke();
          c.restore();
          const label = `海拔 ${Math.round(probe.h)} m`;
          c.save();
          U.roundRect(c, px + 12, pyy - 22, 86, 18, 5);
          c.fillStyle = 'rgba(8,16,30,.92)';
          c.fill();
          c.strokeStyle = U.rgba(accent, 0.6);
          c.stroke();
          c.restore();
          U.text(c, label, px + 55, pyy - 13, { size: 9.2, align: 'center', color: '#bff4ff', weight: 600 });
        }
      }
    };

    /* ---- 交互 ---- */
    const hitPeak = (x, y) => {
      const mapH = stage.height * 0.72;
      const mapW = stage.width;
      let best = -1, bd = 20;
      peaks.forEach((p, i) => {
        const d = Math.hypot(x - p.x * mapW, y - (42 + p.y * mapH));
        if (d < bd) { bd = d; best = i; }
      });
      return best;
    };

    const stage = U.stage(box, draw, {
      pointer: true,
      onPointer: (type, x, y, e, dx, dy) => {
        const mapH = stage.height * 0.72;
        const mapY = 42;
        if (type === 'down') {
          const p = hitPeak(x, y);
          if (p >= 0) {
            dragPeak = p;
            selected = p;
            peakSeg.select(p);
          } else if (y > mapY && y < mapY + mapH) {
            probe = { x, y };
            if (window.GEO.toast) {
              const u = x / stage.width, v = (y - mapY) / mapH;
              window.GEO.toast('该点海拔约 ' + Math.round(height(u, v) * maxH) + ' m');
            }
          }
        } else if (type === 'drag') {
          if (dragPeak >= 0) {
            const p = peaks[dragPeak];
            p.x = U.clamp(x / stage.width, 0.06, 0.94);
            p.y = U.clamp((y - mapY) / mapH, 0.06, 0.94);
            needSample = true;
          }
        } else if (type === 'up') {
          dragPeak = -1;
        } else if (type === 'move') {
          const p = hitPeak(x, y);
          box.style.cursor = p >= 0 ? 'grab' : 'crosshair';
        }
      }
    });

    /* ---- 控制区 ---- */
    const ctrls = U.el('div', 'controls');
    const peakSeg = U.segmented({
      label: '选择山峰', accent,
      options: peaks.map((p) => ({ label: p.name })),
      value: 0,
      onChange: (i) => { selected = i; }
    });
    const sHeight = U.slider({
      label: '所选山峰高度', min: 0.1, max: 1.3, step: 0.01, value: peaks[0].h,
      format: (v) => Math.round(v * maxH) + ' m', accent,
      onInput: (v) => { peaks[selected].h = v; needSample = true; }
    });
    const sInterval = U.slider({
      label: '等高距', min: 20, max: 200, step: 10, value: interval,
      format: (v) => v + ' m', accent,
      onInput: (v) => { interval = v; }
    });
    const sMax = U.slider({
      label: '地形最大海拔', min: 600, max: 2000, step: 50, value: maxH,
      format: (v) => v + ' m', accent,
      onInput: (v) => { maxH = v; }
    });
    const tgFill = U.toggle({ label: '分层设色', value: true, accent, onChange: (v) => { showFill = v; } });
    const tgLine = U.toggle({ label: '显示等高线', value: true, accent, onChange: (v) => { showLines = v; } });

    ctrls.append(peakSeg.el, sHeight.el, sInterval.el, sMax.el, tgFill.el, tgLine.el);
    shell.append(ctrls);

    const ro = U.readouts([
      { key: 'max', label: '最高海拔' },
      { key: 'int', label: '等高距' },
      { key: 'peak', label: '当前山峰' },
      { key: 'steep', label: '判断要点' }
    ]);
    shell.append(ro.el);

    const update = () => {
      ro.set('max', Math.round(maxH), 'm');
      ro.set('int', interval, 'm');
      ro.set('peak', peaks[selected].name + ' ' + Math.round(peaks[selected].h * maxH) + 'm');
      ro.set('steep', '密则陡 · 疏则缓');
    };
    update();
    const iv = setInterval(update, 400);

    shell.append(U.legend([
      { label: '计曲线（每 5 条加粗）', color: '#fff4dc' },
      { label: '首曲线', color: 'rgba(255,240,210,.5)' },
      { label: '剖面线', color: '#22d3ee' }
    ]));

    shell.append(U.el('div', 'model-note',
      '等高线判读口诀：①同线等高 ②同图等距 ③密陡疏缓 ④凸高为谷、凸低为脊 ⑤重合为崖。' +
      '试着拖动山峰，观察等高线圈的疏密如何随之变化——这就是「坡度」在等值线上的表达方式。'));

    return { destroy() { clearInterval(iv); stage.destroy(); } };
  };
})(window.GEO);


