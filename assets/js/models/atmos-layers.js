/* =========================================================
   模型 04 · 大气的垂直分层
   ========================================================= */
(function (G) {
  'use strict';
  const U = G.util;

  // 各层温度分段（线性近似）
  const SEGS = [
    { h0: 0, h1: 12, t0: 15, t1: -57 },     // 对流层
    { h0: 12, h1: 50, t0: -57, t1: -3 },    // 平流层
    { h0: 50, h1: 85, t0: -3, t1: -90 },    // 中间层
    { h0: 85, h1: 100, t0: -90, t1: 30 }    // 热层（示意）
  ];

  const LAYERS = [
    {
      id: 'tropo', name: '对流层', en: 'Troposphere', h0: 0, h1: 12,
      color: '#4aa3e0', from: 0, to: 1,
      summary: '与人类关系最密切的一层，天气现象都发生在这里',
      facts: ['气温随高度增加而降低（约 0.6 ℃/100m）', '空气对流运动显著', '水汽、杂质集中，云、雨、雪、雾都出现在这一层', '厚度：低纬 17–18 km，中纬 10–12 km，高纬 8–9 km'],
      use: '飞机起飞与降落、绝大部分天气现象'
    },
    {
      id: 'strato', name: '平流层', en: 'Stratosphere', h0: 12, h1: 50,
      color: '#8b9dff', from: 0, to: 1,
      summary: '臭氧层所在地，气流平稳，适合高空飞行',
      facts: ['气温随高度增加而升高（臭氧吸收紫外线）', '大气以水平运动为主，气流平稳', '22–27 km 处臭氧浓度最大，形成臭氧层', '水汽和杂质极少，很少出现云雨'],
      use: '大型客机多在约 10–12 km 的对流层顶附近/平流层下部巡航'
    },
    {
      id: 'meso', name: '中间层', en: 'Mesosphere', h0: 50, h1: 85,
      color: '#b48bff', from: 0, to: 1,
      summary: '气温再次随高度降低，空气已很稀薄（热层更稀薄）',
      facts: ['气温随高度增加而降低', '空气稀薄，对流运动强烈', '顶部（约 85 km）是大气温度最低处，约 -90 ℃', '流星体大多在这一层燃烧殆尽'],
      use: '流星、夜光云'
    },
    {
      // 热层从 85 km 向上延伸很远；h1=100 只表示本图显示到 100 km。
      id: 'thermo', name: '热层（暖层）', en: 'Thermosphere', h0: 85, h1: 100,
      color: '#ff9a5c', from: 0, to: 1,
      summary: '吸收紫外线与 X 射线，温度极高，电离层在其中',
      facts: ['气温随高度增加而急剧升高', '空气处于高度电离状态，形成电离层', '电离层能反射无线电短波，对通信有重要作用', '极光多出现在这一层'],
      use: '无线电通信、极光、人造卫星'
    }
  ];

  G.models_impl = G.models_impl || {};

  G.models_impl['atmos-layers'] = function (root, ctxInfo) {
    const accent = ctxInfo.accent;
    const { box, shell } = U.stageShell(root, {
      accent,
      hint: '在剖面图上拖动高度指针 · 点击色带查看该层详情',
      hintRight: '高度 0 – 100 km'
    });

    let alt = 5;              // 当前高度 km
    let selected = 'tropo';
    let mode = 'temp';        // temp | press | density
    let hover = null;
    let hoverLayer = null;
    let zoneHits = [];
    let dragging = false;

    const tempAt = (h) => {
      for (const s of SEGS) {
        if (h >= s.h0 && h <= s.h1) {
          return U.lerp(s.t0, s.t1, (h - s.h0) / (s.h1 - s.h0));
        }
      }
      return -90;
    };
    const layerAt = (h) => LAYERS.find((L) => h >= L.h0 && h < L.h1) || LAYERS[LAYERS.length - 1];

    // 把热层边界写准：85 km 以上是热层，本图只截取到 100 km。
    const rangeLabel = (L) => L.id === 'thermo' ? '85 km 以上（图示至 100 km）' : `${L.h0}–${L.h1} km`;

    // 气压/密度（指数衰减，示意）
    const pressAt = (h) => 1013 * Math.exp(-h / 8.0);
    const densAt = (h) => 1.225 * Math.exp(-h / 8.5);

    const draw = (c, w, h, t) => {
      c.clearRect(0, 0, w, h);
      const bg = c.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#070c18');
      bg.addColorStop(1, '#05080f');
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);

      /* --- 背景氛围：高空星空 + 地面辉光 --- */
      {
        const starSeed = (i) => ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1;
        for (let i = 0; i < 90; i++) {
          const sx = starSeed(i) * w;
          const sy = starSeed(i + 77) * h * 0.55;
          const a = 0.10 + starSeed(i + 31) * 0.35;
          c.fillStyle = `rgba(200,225,255,${a})`;
          c.beginPath();
          c.arc(sx, sy, 0.5 + starSeed(i + 53) * 0.9, 0, U.TAU);
          c.fill();
        }
        const gg = c.createLinearGradient(0, h * 0.72, 0, h);
        gg.addColorStop(0, 'rgba(40,120,190,0)');
        gg.addColorStop(1, 'rgba(40,130,200,.16)');
        c.fillStyle = gg;
        c.fillRect(0, h * 0.72, w, h * 0.28);
      }

      const wide = w > 700;
      const padL = wide ? 66 : 52;
      // 宽屏给高度气泡和右栏之间留出独立空隙；窄屏在右侧预留气泡槽。
      const padR = wide ? Math.min(390, Math.max(310, w * 0.35)) : 64;
      const padT = 34, padB = wide ? 46 : 88;
      const plotW = w - padL - padR;
      const plotH = h - padT - padB;

      const xOf = (temp) => padL + ((temp + 100) / 140) * plotW;   // -100..40
      const yOf = (km) => padT + (1 - km / 100) * plotH;

      /* --- 层色带 --- */
      zoneHits = [];
      LAYERS.forEach((L) => {
        const y0 = yOf(L.h1), y1 = yOf(L.h0);
        const isSel = selected === L.id;
        const isHov = hoverLayer === L.id;
        c.save();
        const g = c.createLinearGradient(padL, 0, padL + plotW, 0);
        g.addColorStop(0, U.rgba(L.color, isSel ? 0.24 : isHov ? 0.18 : 0.10));
        g.addColorStop(1, U.rgba(L.color, isSel ? 0.10 : 0.03));
        c.fillStyle = g;
        c.fillRect(padL, y0, plotW, y1 - y0);
        c.restore();

        // 层名：窄屏给曲线与文字留出间距，热层的范围放同一行右侧。
        const shift = !wide && L.id === 'meso' ? 10 : 0;
        U.text(c, L.name, padL + 10, y0 + 14 + shift, {
          size: 11.5, weight: isSel ? 700 : 600,
          color: isSel ? '#fff' : U.rgba(L.color, 0.95)
        });
        const sub = L.id === 'thermo' ? '85 km 以上' : `${L.h0}–${L.h1} km`;
        if (L.id === 'thermo') {
          U.text(c, sub, padL + plotW - 8, y0 + 14, {
            size: 9.2, align: 'right', color: 'rgba(160,182,220,.82)'
          });
        } else {
          U.text(c, sub, padL + 10, y0 + 29 + shift, { size: 9.2, color: 'rgba(160,182,220,.78)' });
        }

        // 分隔线
        if (L.h1 < 100) U.line(c, padL, yOf(L.h1), padL + plotW, yOf(L.h1), 'rgba(140,170,220,.2)', 1, [4, 4]);

        zoneHits.push({ x: padL, y: y0, w: plotW, h: y1 - y0, id: L.id });
      });

      /* --- 坐标轴 --- */
      U.line(c, padL, padT, padL, padT + plotH, 'rgba(150,180,225,.4)', 1.2);
      U.line(c, padL, padT + plotH, padL + plotW, padT + plotH, 'rgba(150,180,225,.4)', 1.2);

      // 高度刻度
      for (let km = 0; km <= 100; km += 10) {
        const y = yOf(km);
        U.line(c, padL - 4, y, padL, y, 'rgba(150,180,225,.4)', 1);
        U.text(c, km, padL - 8, y, { size: 9.5, align: 'right', color: 'rgba(150,175,215,.75)' });
      }
      U.text(c, '高度 / km', padL - 8, padT - 12, { size: 9.5, align: 'right', color: 'rgba(150,175,215,.6)' });

      // 温度刻度
      for (let tp = -100; tp <= 40; tp += 20) {
        const x = xOf(tp);
        U.line(c, x, padT + plotH, x, padT + plotH + 4, 'rgba(150,180,225,.4)', 1);
        U.text(c, tp + '°', x, padT + plotH + 16, { size: 9.5, align: 'center', color: 'rgba(150,175,215,.75)' });
      }
      U.text(c, '气温 / ℃', padL + plotW / 2, padT + plotH + 34, {
        size: 9.5, align: 'center', color: 'rgba(150,175,215,.6)'
      });

      /* --- 温度曲线 --- */
      const pts = [];
      for (let km = 0; km <= 100; km += 0.5) pts.push({ x: xOf(tempAt(km)), y: yOf(km) });
      c.save();
      c.strokeStyle = 'rgba(255,196,110,.9)';
      c.lineWidth = 2.4;
      c.shadowColor = 'rgba(255,180,90,.6)';
      c.shadowBlur = 10;
      c.beginPath();
      pts.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
      c.stroke();
      c.restore();

      // 平流层/对流层温度趋势标注
      U.text(c, '气温随高度升高 → 平流层', xOf(-30) - 6, yOf(30), {
        size: 9, align: 'right', color: 'rgba(160,180,255,.75)'
      });
      U.text(c, '气温随高度降低 → 对流层', xOf(0) - 6, yOf(4), {
        size: 9, align: 'right', color: 'rgba(120,180,240,.75)'
      });

      /* --- 臭氧层标记 --- */
      const ozY0 = yOf(27), ozY1 = yOf(22);
      c.save();
      c.fillStyle = 'rgba(140,200,255,.18)';
      c.fillRect(padL, ozY0, plotW, ozY1 - ozY0);
      c.restore();
      U.text(c, '臭氧层', padL + plotW - 8, (ozY0 + ozY1) / 2, {
        size: 9, align: 'right', color: 'rgba(150,215,255,.9)', weight: 600
      });

      /* --- 当前高度指针 --- */
      const cyy = yOf(alt);
      const cxx = xOf(tempAt(alt));
      U.line(c, padL, cyy, padL + plotW, cyy, U.rgba(accent, 0.55), 1.2, [5, 4]);
      // 交点
      U.glowDot(c, cxx, cyy, 4.5, accent, 16);
      // 高度气泡：始终完整落在画布内，不压右栏信息卡
      const bubW = wide ? 54 : 48;
      const bubH = 22;
      const bubX = wide ? padL + plotW + 6 : w - bubW - 4;
      const bubY = U.clamp(cyy - bubH / 2, 4, h - bubH - 4);
      c.save();
      U.roundRect(c, bubX, bubY, bubW, bubH, 7);
      c.fillStyle = U.rgba(accent, 0.95);
      c.fill();
      c.restore();
      U.text(c, alt.toFixed(1) + ' km', bubX + bubW / 2, bubY + bubH / 2, {
        size: wide ? 10.5 : 9.4, align: 'center', color: '#04121c', weight: 700
      });

      /* --- 右侧信息 --- */
      const L = LAYERS.find((x) => x.id === selected) || LAYERS[0];
      if (wide) {
        const cx0 = padL + plotW + 68;
        const cw = w - cx0 - 16;
        drawInfo(c, cx0, padT, cw, h - padT - 16, L);
      } else {
        // 窄屏：简介放在温度轴标题下方独立区域，自动换行且不碰刻度。
        const summary = `${L.name}｜${rangeLabel(L)}｜${L.summary}`;
        const maxW = w - 28;
        const size = 9.8;
        c.save();
        c.font = `600 ${size}px "PingFang SC","Microsoft YaHei",system-ui,sans-serif`;
        const lines = [];
        let line = '';
        for (const ch of summary) {
          if (line && c.measureText(line + ch).width > maxW) {
            lines.push(line);
            line = ch;
          } else {
            line += ch;
          }
        }
        if (line) lines.push(line);
        c.restore();
        let sy = h - 16 - (lines.length - 1) * 14;
        for (const ln of lines) {
          U.text(c, ln, 14, sy, { size, color: U.rgba(L.color, 0.98), weight: 600 });
          sy += 14;
        }
      }

      /* --- 顶部提示 --- */
      U.text(c, '大气温度垂直变化曲线', padL + 8, 16, { size: 11, color: 'rgba(170,195,235,.8)', weight: 600 });
    };

    const drawInfo = (c, x0, y0, cw, chh, L) => {
      const panelH = Math.min(chh, 390);
      c.save();
      U.roundRect(c, x0, y0, cw, panelH, 13);
      c.fillStyle = 'rgba(12,20,40,.88)';
      c.fill();
      c.strokeStyle = U.rgba(L.color, 0.5);
      c.lineWidth = 1.2;
      c.stroke();
      c.restore();

      U.text(c, L.name, x0 + 16, y0 + 24, { size: 16, weight: 800, color: '#fff' });
      U.text(c, L.en, x0 + 16, y0 + 42, { size: 9.5, color: 'rgba(140,165,205,.75)' });

      // 高度条
      const by0 = y0 + 56;
      c.save();
      U.roundRect(c, x0 + 16, by0, cw - 32, 6, 3);
      c.fillStyle = 'rgba(148,180,255,.14)';
      c.fill();
      U.roundRect(c, x0 + 16 + (cw - 32) * (L.h0 / 100), by0, Math.max(4, (cw - 32) * ((L.h1 - L.h0) / 100)), 6, 3);
      c.fillStyle = L.color;
      c.fill();
      c.restore();
      U.text(c, rangeLabel(L), x0 + 16, by0 + 20, { size: 10, color: 'rgba(170,192,230,.85)' });

      const maxW = cw - 32;
      c.font = '11.2px "PingFang SC","Microsoft YaHei",system-ui,sans-serif';
      let yy = by0 + 40;

      const wrap = (text, color, size = 11.2, weight = 400, indent = 0) => {
        c.font = `${weight} ${size}px "PingFang SC","Microsoft YaHei",system-ui,sans-serif`;
        let line = '';
        for (const ch of text) {
          if (line && c.measureText(line + ch).width > maxW - indent) {
            U.text(c, line, x0 + 16 + indent, yy, { size, color, weight });
            yy += size + 5;
            line = ch;
          } else line += ch;
        }
        if (line) { U.text(c, line, x0 + 16 + indent, yy, { size, color, weight }); yy += size + 5; }
        yy += 4;
      };

      wrap(L.summary, 'rgba(200,220,250,.95)', 11.5, 600);
      yy += 3;
      for (const f of L.facts.slice(0, 3)) {
        U.text(c, '·', x0 + 16, yy, { size: 13, color: L.color, weight: 700 });
        wrap(f, 'rgba(165,188,222,.9)', 10.8, 400, 12);
      }
      if (yy < y0 + panelH - 24) {
        wrap('典型：' + L.use, U.rgba(L.color, 0.95), 10.2, 500);
      }
    };

    /* ---- 交互 ---- */
    let lastTemp = 0;
    const stage = U.stage(box, draw, {
      pointer: true,
      onPointer: (type, x, y, e, dx, dy) => {
        if (type === 'down') {
          const z = zoneHits.find((q) => x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h);
          if (z) {
            selected = z.id;
            // 同时把指针移到该层中部
            const L = LAYERS.find((q) => q.id === z.id);
            alt = (L.h0 + L.h1) / 2;
            sAlt.set(alt);
            if (window.GEO.toast) window.GEO.toast('已切换：' + L.name);
          }
          dragging = true;
        } else if (type === 'drag' && dragging) {
          const hh = stage.height;
          const padT = 34, padB = 46;
          const plotH = hh - padT - padB;
          const km = (1 - (y - padT) / plotH) * 100;
          alt = U.clamp(km, 0, 100);
          selected = layerAt(alt).id;
          sAlt.set(alt);
          layerSeg.select(LAYERS.findIndex((L) => L.id === selected));
        } else if (type === 'up') {
          dragging = false;
        } else if (type === 'move') {
          const z = zoneHits.find((q) => x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h);
          hoverLayer = z ? z.id : null;
          box.style.cursor = z ? 'pointer' : 'grab';
        }
      }
    });

    /* ---- 控制区 ---- */
    const ctrls = U.el('div', 'controls');
    const sAlt = U.slider({
      label: '当前高度', min: 0, max: 100, step: 0.5, value: alt,
      format: (v) => v.toFixed(1) + ' km', accent,
      onInput: (v) => {
        alt = v;
        selected = layerAt(v).id;
        layerSeg.select(LAYERS.findIndex((L) => L.id === selected));
      }
    });
    const layerSeg = U.segmented({
      label: '跳转到分层', accent,
      options: LAYERS.map((L) => ({ label: L.name.replace('（暖层）', '') })),
      value: 0,
      onChange: (i) => {
        selected = LAYERS[i].id;
        alt = (LAYERS[i].h0 + LAYERS[i].h1) / 2;
        sAlt.set(alt);
      }
    });
    ctrls.append(sAlt.el, layerSeg.el);
    shell.append(ctrls);

    const ro = U.readouts([
      { key: 't', label: '气温' },
      { key: 'layer', label: '所在分层' },
      { key: 'p', label: '气压（示意）' },
      { key: 'd', label: '空气密度' }
    ]);
    shell.append(ro.el);

    const update = () => {
      const L = layerAt(alt);
      ro.set('t', tempAt(alt).toFixed(1), '℃');
      ro.set('layer', L.name);
      ro.set('p', pressAt(alt) < 0.01 ? '≈0' : pressAt(alt).toFixed(1), 'hPa');
      ro.set('d', densAt(alt) < 0.005 ? '≈0' : densAt(alt).toFixed(3), 'kg/m³');
      layerSeg.select(LAYERS.findIndex((q) => q.id === selected));
    };
    update();
    const iv = setInterval(update, 300);

    shell.append(U.legend(LAYERS.map((L) => ({
      label: L.id === 'thermo' ? `${L.name} 85km 以上（图示至100km）` : `${L.name} ${L.h0}–${L.h1}km`,
      color: L.color
    }))));

    shell.append(U.el('div', 'model-note',
      '记忆要点：对流层「气温随高度降低」→ 平流层「气温随高度升高」→ 中间层「再降低」→ 热层「急剧升高」。' +
      '这条曲线的每一次转折，都是因为该层有不同的能量来源（地面辐射 / 臭氧吸收紫外线 / 电离层吸收短波辐射）。'));

    return { destroy() { clearInterval(iv); stage.destroy(); } };
  };
})(window.GEO);
