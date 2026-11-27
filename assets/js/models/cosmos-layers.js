/* =========================================================
   模型 03 · 地球圈层结构
   交互剖面 + 地震波传播 + 地震波阴影区
   ========================================================= */
(function (G) {
  'use strict';
  const U = G.util;

  // 圈层数据（半径按真实比例压缩）
  const LAYERS = [
    {
      id: 'crust', name: '地壳', en: 'Crust', depth: '0 – 33 km', r0: 0.964, r1: 1,
      color: '#6f9c5c', temp: '0 – 900 ℃', state: '固态（岩石）',
      note: '厚度不均：大陆地壳平均约 33 km，海洋地壳仅约 6 km。由各种岩石组成，是岩石圈的一部分。',
      comp: '氧、硅、铝为主'
    },
    {
      id: 'mantle', name: '地幔', en: 'Mantle', depth: '33 – 2900 km', r0: 0.545, r1: 0.964,
      color: '#c0722f', temp: '900 – 4000 ℃', state: '固态（具塑性流动）',
      note: '体积最大的圈层。上地幔顶部存在软流层，被认为是岩浆的发源地，也是板块运动的动力来源。',
      comp: '铁、镁硅酸盐'
    },
    {
      id: 'outer', name: '外核', en: 'Outer Core', depth: '2900 – 5150 km', r0: 0.192, r1: 0.545,
      color: '#d94f2b', temp: '4000 – 5000 ℃', state: '液态（熔融金属）',
      note: '液态铁镍层。它的对流运动产生了地球磁场，并导致横波（S 波）无法穿过。',
      comp: '铁、镍（液态）'
    },
    {
      id: 'inner', name: '内核', en: 'Inner Core', depth: '5150 – 6371 km', r0: 0, r1: 0.192,
      color: '#ffcf5c', temp: '5000 – 6000 ℃', state: '固态（高压下）',
      note: '虽然温度极高，但巨大的压力使其保持固态。主要由铁构成，自转速度与地壳略有差异。',
      comp: '铁、镍（固态）'
    }
  ];

  const LINERS = ['岩石圈', '软流层', '地幔', '地核'];

  G.models_impl = G.models_impl || {};

  G.models_impl['earth-layers'] = function (root, ctxInfo) {
    const accent = ctxInfo.accent;
    const { box, shell } = U.stageShell(root, {
      accent,
      hint: '点击圈层查看详情 · 拖动旋转剖面缺口',
      hintRight: '地球半径 6371 km'
    });

    let hover = null;
    let selected = 1;          // 默认选中地幔
    let wedgeAng = 0;          // 剖面缺口旋转（度）
    let dragging = false;
    let waveOn = false;        // 地震波动画
    let waveType = 'P';        // P / S
    let waveT = 0;             // 波前半径（0-1）
    let quakeDepth = 0.06;     // 震源深度（相对半径）
    let showShadow = true;
    let layerHits = [];
    let autoRotate = true;

    const layerAt = (nx, ny) => {
      // nx, ny 相对圆心，已除以 R
      const d = Math.hypot(nx, ny);
      if (d > 1) return null;
      for (const L of LAYERS) {
        if (d >= L.r0 && d <= L.r1) return L;
      }
      return LAYERS[LAYERS.length - 1];
    };

    /* ---- 主绘制 ---- */
    const draw = (c, w, h, t) => {
      if (autoRotate && !dragging) wedgeAng += 0.12;

      c.clearRect(0, 0, w, h);
      const bg = c.createRadialGradient(w * 0.5, h * 0.48, 0, w * 0.5, h * 0.48, Math.max(w, h) * 0.75);
      bg.addColorStop(0, '#0b1122');
      bg.addColorStop(1, '#05080f');
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);

      /* 布局：左地球，右信息 */
      const wide = w > 760;
      const cx = wide ? w * 0.31 : w * 0.5;
      const cy = wide ? h * 0.5 : h * 0.40;
      const R = wide ? Math.min(w * 0.24, h * 0.40) : Math.min(w * 0.33, h * 0.27);

      layerHits = [];

      /* --- 地球本体 --- */
      // 外发光
      const halo = c.createRadialGradient(cx, cy, R * 0.9, cx, cy, R * 1.18);
      halo.addColorStop(0, 'rgba(120,180,255,.16)');
      halo.addColorStop(1, 'rgba(120,180,255,0)');
      c.fillStyle = halo;
      c.beginPath(); c.arc(cx, cy, R * 1.18, 0, U.TAU); c.fill();

      // 从外到内画圈层，缺口朝右下
      const gapCenter = U.rad(wedgeAng % 360);
      const gapHalf = U.rad(28);

      LAYERS.forEach((L) => {
        const r0 = L.r0 * R, r1 = L.r1 * R;
        c.save();
        // 缺口：从 gapCenter+gapHalf 画到 gapCenter-gapHalf+2π
        c.beginPath();
        c.arc(cx, cy, r1, gapCenter + gapHalf, gapCenter - gapHalf + U.TAU);
        c.arc(cx, cy, r0, gapCenter - gapHalf + U.TAU, gapCenter + gapHalf, true);
        c.closePath();

        const isSel = selected === L.id;
        const isHov = hover === L.id;

        const g = c.createRadialGradient(cx, cy, r0, cx, cy, r1);
        g.addColorStop(0, U.mix(L.color, '#000000', 0.32));
        g.addColorStop(0.65, L.color);
        g.addColorStop(1, U.mix(L.color, '#ffffff', isHov ? 0.3 : 0.12));
        c.fillStyle = g;
        c.fill();

        if (isSel || isHov) {
          c.strokeStyle = isSel ? '#ffffff' : 'rgba(255,255,255,.55)';
          c.lineWidth = isSel ? 2.2 : 1.2;
          c.stroke();
        }
        c.restore();
      });

      // 缺口两侧的剖面边（高光）
      const ex1 = gapCenter + gapHalf, ex2 = gapCenter - gapHalf + U.TAU;
      c.save();
      c.strokeStyle = 'rgba(255,255,255,.18)';
      c.lineWidth = 1;
      for (const a of [ex1, ex2]) {
        c.beginPath();
        c.moveTo(cx + Math.cos(a) * 0, cy + Math.sin(a) * 0);
        c.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
        c.stroke();
      }
      c.restore();

      // 圈层边界细线
      LAYERS.forEach((L) => {
        if (L.r1 >= 0.999) return;
        c.save();
        c.strokeStyle = 'rgba(255,255,255,.14)';
        c.lineWidth = 1;
        c.setLineDash([4, 5]);
        c.beginPath();
        c.arc(cx, cy, L.r1 * R, gapCenter + gapHalf, gapCenter - gapHalf + U.TAU);
        c.stroke();
        c.setLineDash([]);
        c.restore();
      });

      // 地表薄壳高光
      c.save();
      c.strokeStyle = 'rgba(160,220,255,.5)';
      c.lineWidth = 2;
      c.beginPath();
      c.arc(cx, cy, R, gapCenter + gapHalf, gapCenter - gapHalf + U.TAU);
      c.stroke();
      c.restore();

      /* --- 地震波 --- */
      if (waveOn) {
        drawWaves(c, cx, cy, R, t);
      }

      /* --- 圈层标注（右侧竖排） --- */
      if (wide) {
        drawLayerLabels(c, w, h, cx, cy, R);
      }

      /* --- 选中圈层信息卡 --- */
      const L = LAYERS.find((x) => x.id === selected) || LAYERS[1];
      drawInfoCard(c, w, h, L);

      /* --- 左上标题 --- */
      U.text(c, '地球圈层剖面', 16, 24, { size: 11.5, color: 'rgba(160,190,230,.75)', weight: 600 });
      U.text(c, '点击色块或右侧条目查看', 16, 41, { size: 10, color: 'rgba(120,145,185,.7)' });

      // 半径标尺
      if (wide) {
        U.text(c, '半径 6371 km', cx, cy + R + 26, { size: 10, align: 'center', color: 'rgba(150,175,215,.7)' });
      }
    };

    /* ---- 层标注 ---- */
    const drawLayerLabels = (c, w, h, cx, cy, R) => {
      const gapCenter = U.rad(wedgeAng % 360);
      const gapHalf = U.rad(28);
      const startA = gapCenter + gapHalf;
      const endA = gapCenter - gapHalf + U.TAU;
      const midA = (startA + endA) / 2 - Math.PI;  // 对面方向
      const lx = w * 0.60;

      LAYERS.forEach((L, i) => {
        const rr = ((L.r0 + L.r1) / 2) * R;
        const isSel = selected === L.id;
        const isHov = hover === L.id;
        const y = h * 0.16 + i * Math.min(60, h * 0.11);

        // 引线
        const ax = cx + Math.cos(midA + (i - 1.5) * 0.42) * rr;
        const ay = cy + Math.sin(midA + (i - 1.5) * 0.42) * rr;
        c.save();
        c.strokeStyle = isSel ? U.rgba(L.color, 0.9) : 'rgba(140,170,215,.28)';
        c.lineWidth = isSel ? 1.6 : 1;
        c.beginPath();
        c.moveTo(ax, ay);
        c.lineTo(lx - 16, y);
        c.stroke();
        c.restore();

        // 色块
        c.save();
        c.fillStyle = L.color;
        c.globalAlpha = isSel || isHov ? 1 : 0.7;
        U.roundRect(c, lx - 12, y - 9, 18, 18, 5);
        c.fill();
        c.restore();

        U.text(c, L.name, lx + 14, y - 5, {
          size: 14, weight: isSel ? 700 : 600,
          color: isSel ? '#ffffff' : 'rgba(210,226,248,.88)'
        });
        U.text(c, `${L.depth}`, lx + 14, y + 12, { size: 10.5, color: 'rgba(140,165,205,.75)' });

        layerHits.push({ x: lx - 12, y: y - 14, w: 200, h: 30, id: L.id, labelY: y });
      });
    };

    /* ---- 地震波 ---- */
    const drawWaves = (c, cx, cy, R, t) => {
      // 震源
      const qx = cx + R * 0.10, qy = cy - R * quakeDepth;
      const speed = waveType === 'P' ? 0.34 : 0.20;  // P 快，S 慢
      const maxR = waveT;
      const isS = waveType === 'S';

      // 震源标记
      U.glowDot(c, qx, qy, 4.5, '#ff5a5a', 16);
      U.text(c, '震源', qx + 9, qy - 8, { size: 10, color: 'rgba(255,140,140,.95)', weight: 600 });

      // 波前：一圈一圈
      c.save();
      c.beginPath(); c.arc(cx, cy, R, 0, U.TAU); c.clip();

      for (let k = 0; k < 7; k++) {
        const prog = (maxR - k * 0.13) * R;
        if (prog <= 0) continue;
        const alpha = U.clamp(1 - k * 0.14, 0, 1) * (1 - maxR * 0.55);
        if (alpha <= 0.02) continue;

        // S 波遇到外核：半径 > 0.545R 内无法通过
        if (isS) {
          // 绘制时把外核区域排除
          c.save();
          c.beginPath();
          c.arc(qx, qy, prog, 0, U.TAU);
          c.arc(cx, cy, 0.545 * R, 0, U.TAU, true);
          c.fill('evenodd');
          c.restore();
        }

        c.strokeStyle = isS ? `rgba(120,220,255,${alpha * 0.85})` : `rgba(255,215,110,${alpha * 0.8})`;
        c.lineWidth = 2;
        c.beginPath();
        c.arc(qx, qy, prog, 0, U.TAU);
        c.stroke();
      }
      c.restore();

      // S 波被外核挡住：在外核里画"禁止通行"
      if (isS && maxR > 0.25) {
        const ccx = cx, ccy = cy;
        const rr = 0.545 * R;
        c.save();
        c.beginPath(); c.arc(ccx, ccy, rr, 0, U.TAU);
        c.fillStyle = 'rgba(30,10,10,.55)';
        c.fill();
        c.strokeStyle = 'rgba(255,90,90,.7)';
        c.lineWidth = 1.8;
        c.setLineDash([6, 5]);
        c.stroke();
        c.setLineDash([]);
        c.restore();
        if (maxR > 0.5) {
          U.text(c, 'S 波无法穿过液态外核', ccx, ccy + 4, {
            size: 10.5, align: 'center', color: 'rgba(255,150,150,.95)', weight: 700
          });
        }
      }

      // 地表着色：P 波遍布全球，S 波出现阴影区
      if (showShadow && maxR > 0.35) {
        const rr = R;
        c.save();
        c.beginPath(); c.arc(cx, cy, rr, 0, U.TAU); c.clip();
        const glare = c.createRadialGradient(qx, qy, rr * 0.2, qx, qy, rr * 1.1);
        if (isS) {
          glare.addColorStop(0, 'rgba(90,200,255,.10)');
          glare.addColorStop(0.4, 'rgba(90,200,255,.05)');
          glare.addColorStop(1, 'rgba(90,200,255,0)');
        } else {
          glare.addColorStop(0, 'rgba(255,210,110,.10)');
          glare.addColorStop(1, 'rgba(255,210,110,0)');
        }
        c.fillStyle = glare;
        c.fillRect(cx - rr, cy - rr, rr * 2, rr * 2);
        c.restore();

        // 阴影区标注（对跖点附近）
        if (isS) {
          const oppX = cx - (qx - cx), oppY = cy - (qy - cy);
          const ang = Math.atan2(oppY - cy, oppX - cx);
          c.save();
          c.strokeStyle = 'rgba(255,90,90,.55)';
          c.lineWidth = 3;
          c.beginPath();
          c.arc(cx, cy, R + 4, ang - 0.62, ang + 0.62);
          c.stroke();
          c.restore();
          U.text(c, '地震波阴影区', cx + Math.cos(ang) * (R + 22), cy + Math.sin(ang) * (R + 22), {
            size: 10, align: 'center', color: 'rgba(255,130,130,.95)', weight: 600
          });
        }
      }

      // 波速比例
      U.text(c, isS ? 'S 波（横波）' : 'P 波（纵波）', 16, h2 - 16, { size: 10.5, color: 'rgba(150,180,220,.75)' });
    };

    let h2 = 0;

    /* ---- 信息卡 ---- */
    const drawInfoCard = (c, w, h, L) => {
      const wide = w > 760;
      const cw = U.clamp(wide ? Math.min(330, w * 0.32) : w - 32, 160, w - 16);
      const ch = U.clamp(wide ? 218 : 168, 80, h - 16);
      const cx0 = wide ? Math.max(8, w - cw - 20) : 16;
      const cy0 = wide ? Math.max(8, h - ch - 20) : Math.max(8, h - ch - 14);

      c.save();
      U.roundRect(c, cx0, cy0, cw, ch, 14);
      c.fillStyle = 'rgba(11,18,36,.94)';
      c.fill();
      c.strokeStyle = U.rgba(L.color, 0.55);
      c.lineWidth = 1.2;
      c.stroke();
      c.restore();

      U.text(c, L.name, cx0 + 16, cy0 + 24, { size: 17, weight: 800, color: '#fff' });
      U.text(c, L.en, cx0 + 16 + (L.name.length * 17) + 8, cy0 + 25, { size: 10.5, color: 'rgba(140,165,205,.7)' });

      const rows = [
        ['深度范围', L.depth],
        ['物质状态', L.state],
        ['主要成分', L.comp]
      ];
      rows.forEach((r, i) => {
        const yy = cy0 + 50 + i * 19;
        U.text(c, r[0], cx0 + 16, yy, { size: 10.5, color: 'rgba(140,165,205,.8)' });
        U.text(c, r[1], cx0 + 84, yy, { size: 11.5, color: 'rgba(220,234,252,.95)', weight: 600 });
      });

      // 描述换行
      const maxW = cw - 32;
      c.font = '11.5px "PingFang SC","Microsoft YaHei",system-ui,sans-serif';
      const chars = L.note.split('');
      let line = '', yy = cy0 + 50 + 3 * 19 + 8;
      const lines = [];
      for (const ch of chars) {
        if (c.measureText(line + ch).width > maxW) { lines.push(line); line = ch; }
        else line += ch;
      }
      if (line) lines.push(line);
      lines.slice(0, 4).forEach((ln, i) => {
        U.text(c, ln, cx0 + 16, yy + i * 16, { size: 11.5, color: 'rgba(175,195,225,.92)' });
      });
    };

    /* ---- 交互 ---- */
    const hitTest = (x, y) => {
      // 右侧条目
      for (const z of layerHits) {
        if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) return z.id;
      }
      // 地球内部
      const wide = stage.width > 760;
      const cx = wide ? stage.width * 0.31 : stage.width * 0.5;
      const cy = wide ? stage.height * 0.5 : stage.height * 0.40;
      const R = wide ? Math.min(stage.width * 0.24, stage.height * 0.40) : Math.min(stage.width * 0.33, stage.height * 0.27);
      const d = Math.hypot(x - cx, y - cy) / R;
      if (d > 1) return null;
      const L = layerAt((x - cx) / R, (y - cy) / R);
      return L ? L.id : null;
    };

    const stage = U.stage(box, (c, w, h, t) => {
      h2 = h;
      // 波前进
      if (waveOn) {
        waveT += (waveType === 'P' ? 0.0055 : 0.0042) * (U.waveSpeed || 1);
        if (waveT > 1.5) waveT = 0;
      }
      draw(c, w, h, t);
    }, {
      pointer: true,
      onPointer: (type, x, y, e, dx, dy) => {
        if (type === 'move') {
          const id = hitTest(x, y);
          hover = id;
          box.style.cursor = id ? 'pointer' : (dragging ? 'grabbing' : 'grab');
        } else if (type === 'down') {
          const id = hitTest(x, y);
          if (id) {
            selected = id;
            if (window.GEO.toast) window.GEO.toast('已选中：' + (LAYERS.find(l => l.id === id)?.name || ''));
          }
          dragging = true;
        } else if (type === 'drag' && dragging) {
          wedgeAng += dx * 0.4;
        } else if (type === 'up') {
          dragging = false;
        } else if (type === 'leave') {
          hover = null;
        }
      }
    });

    /* ---- 控制区 ---- */
    const ctrls = U.el('div', 'controls');
    const waveSeg = U.segmented({
      label: '地震波类型', accent,
      options: [{ label: 'P 波（纵波）' }, { label: 'S 波（横波）' }],
      value: 0,
      onChange: (i) => { waveType = i === 0 ? 'P' : 'S'; waveT = 0; waveOn = true; tgWave.set(true); }
    });
    const tgWave = U.toggle({
      label: '播放地震波', value: false, accent,
      onChange: (v) => { waveOn = v; waveT = 0; }
    });
    const tgShadow = U.toggle({
      label: '显示阴影区', value: true, accent,
      onChange: (v) => { showShadow = v; }
    });
    const tgRot = U.toggle({
      label: '自动旋转剖面', value: true, accent,
      onChange: (v) => { autoRotate = v; }
    });
    const sDepth = U.slider({
      label: '震源深度', min: 0.02, max: 0.5, step: 0.01, value: quakeDepth,
      format: (v) => Math.round(v * 6371) + ' km', accent,
      onInput: (v) => { quakeDepth = v; }
    });
    const layerSeg = U.segmented({
      label: '跳转到圈层', accent,
      options: LAYERS.map((L) => ({ label: L.name })),
      value: 1,
      onChange: (i) => { selected = LAYERS[i].id; }
    });

    ctrls.append(layerSeg.el, waveSeg.el, sDepth.el, tgWave.el, tgShadow.el, tgRot.el);
    shell.append(ctrls);

    shell.append(U.legend([
      { label: '地壳', color: LAYERS[0].color },
      { label: '地幔', color: LAYERS[1].color },
      { label: '外核（液态）', color: LAYERS[2].color },
      { label: '内核（固态）', color: LAYERS[3].color }
    ]));

    const note = U.el('div', 'model-note',
      '提示：地震波分为纵波（P 波）和横波（S 波）。P 波速度较快，可通过固体、液体和气体；' +
      'S 波速度较慢，只能通过固体。地震发生时，人们先感到上下颠簸（P 波），后感到左右摇晃（S 波）。');
    shell.append(note);

    return {
      destroy() { stage.destroy(); }
    };
  };
})(window.GEO);
