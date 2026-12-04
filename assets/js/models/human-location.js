/* =========================================================
   模型 11 · 区位因素分析
   多因子加权选址：权重一变，最优区位就迁移
   ========================================================= */
(function (G) {
  'use strict';
  const U = G.util;

  const FACTORS = [
    { key: 'trans', name: '交通', color: '#38bdf8', unit: '', desc: '公路、铁路、港口的可达性' },
    { key: 'market', name: '市场', color: '#f0a020', unit: '', desc: '到消费市场的距离与需求量' },
    { key: 'labor', name: '劳动力', color: '#4ade80', unit: '', desc: '劳动力数量、素质与工资水平' },
    { key: 'energy', name: '动力/能源', color: '#fb7185', unit: '', desc: '电力、燃料等能源供应' },
    { key: 'env', name: '环境', color: '#a78bfa', unit: '', desc: '环境容量与污染控制要求' }
  ];

  const PRESETS = [
    {
      id: 'steel', name: '钢铁厂', weights: { trans: 0.9, market: 0.4, labor: 0.4, energy: 1.0, env: 0.5 },
      note: '钢铁厂需要大量能源与原料运输，多靠近煤铁产地或交通枢纽，同时要避开城区上风向。'
    },
    {
      id: 'bakery', name: '面包厂', weights: { trans: 0.5, market: 1.0, labor: 0.3, energy: 0.2, env: 0.2 },
      note: '面包保质期短、运输成本高，属于市场指向型，应靠近消费市场。'
    },
    {
      id: 'school', name: '学校', weights: { trans: 0.5, market: 0.9, labor: 0.5, energy: 0.1, env: 0.9 },
      note: '学校要服务居民、环境安静、交通便利，属于公共服务业区位。'
    },
    {
      id: 'chip', name: '芯片厂', weights: { trans: 0.7, market: 0.3, labor: 1.0, energy: 0.5, env: 0.6 },
      note: '芯片厂对高技术人才（劳动力素质）要求极高，同时需要洁净环境。'
    }
  ];

  G.models_impl = G.models_impl || {};

  G.models_impl['location'] = function (root, ctxInfo) {
    const accent = ctxInfo.accent;
    const { box, shell } = U.stageShell(root, {
      accent,
      hint: '拖动权重滑块，看最优区位如何迁移 · 点击地图查看该点条件',
      hintRight: '栅格评价 · 分值越高越优'
    });

    const weights = { trans: 0.7, market: 0.6, labor: 0.5, energy: 0.6, env: 0.5 };
    let preset = 0;
    let selected = null;
    let best = null;
    let hover = null;
    let jobType = 'steel';

    // 设施点
    const CITY = { x: 0.62, y: 0.44, r: 0.16 };        // 市场（城市中心）
    const ROAD = { y: 0.30, w: 0.035 };                // 东西向公路
    const RAIL = { x: 0.24, w: 0.03 };                 // 南北向铁路
    const PORT = { x: 0.16, y: 0.78 };                 // 港口
    const LABOR = { x: 0.80, y: 0.76, r: 0.14 };       // 劳动力密集区
    const POWER = { x: 0.44, y: 0.86, r: 0.10 };       // 能源点
    const PARK = { x: 0.86, y: 0.20, r: 0.13 };        // 生态保护区

    // 各类因子得分函数（0-1）
    const scoreTrans = (x, y) => {
      const dRoad = Math.abs(y - ROAD.y) / 0.30;
      const dRail = Math.abs(x - RAIL.x) / 0.30;
      const dPort = Math.hypot(x - PORT.x, y - PORT.y) / 0.45;
      const s = Math.max(
        1 - U.clamp(dRoad, 0, 1),
        0.85 * (1 - U.clamp(dRail, 0, 1)),
        0.8 * (1 - U.clamp(dPort, 0, 1))
      );
      return U.clamp(s, 0, 1);
    };
    const scoreMarket = (x, y) => {
      const d = Math.hypot((x - CITY.x) * 1.0, (y - CITY.y) * 0.9);
      return U.clamp(1 - d / 0.55, 0, 1);
    };
    const scoreLabor = (x, y) => {
      const d = Math.hypot(x - LABOR.x, y - LABOR.y);
      return U.clamp(1 - d / 0.42, 0, 1);
    };
    const scoreEnergy = (x, y) => {
      const d = Math.hypot(x - POWER.x, y - POWER.y);
      return U.clamp(1 - d / 0.38, 0, 1);
    };
    const scoreEnv = (x, y) => {
      // 远离城区 + 靠近生态区 + 下风向
      const dCity = Math.hypot(x - CITY.x, y - CITY.y);
      const envSafe = U.clamp((dCity - 0.12) / 0.28, 0, 1);
      const nearPark = U.clamp(1 - Math.hypot(x - PARK.x, y - PARK.y) / 0.35, 0, 1);
      // 城区西北侧为环境敏感区（上风向）
      const upwind = U.clamp((y - 0.36) / 0.25, 0, 1) * U.clamp((0.5 - x) / 0.3, 0, 1);
      return U.clamp(envSafe * 0.7 + nearPark * 0.3 - upwind * 0.35, 0, 1);
    };

    const totalScore = (x, y) => {
      const s = {
        trans: scoreTrans(x, y),
        market: scoreMarket(x, y),
        labor: scoreLabor(x, y),
        energy: scoreEnergy(x, y),
        env: scoreEnv(x, y)
      };
      let sum = 0, wsum = 0;
      for (const f of FACTORS) { sum += s[f.key] * weights[f.key]; wsum += weights[f.key]; }
      return { total: wsum ? sum / wsum : 0, parts: s };
    };

    // 计算最优格点（网格搜索）
    const findBest = () => {
      let bb = { x: 0, y: 0, score: -1 };
      for (let j = 0; j < 20; j++) {
        for (let i = 0; i < 26; i++) {
          const x = 0.04 + (i / 25) * 0.92;
          const y = 0.06 + (j / 19) * 0.88;
          const s = totalScore(x, y).total;
          if (s > bb.score) bb = { x, y, score: s };
        }
      }
      return bb;
    };
    best = findBest();

    const draw = (c, w, h, t) => {
      c.clearRect(0, 0, w, h);
      const bg = c.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#0a1220');
      bg.addColorStop(1, '#060a12');
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);

      const padL = 16, padT = 42, padR = w > 800 ? 250 : 16, padB = 16;
      const mw = w - padL - padR;
      const mh = h - padT - padB;
      const mx = padL, my = padT;

      const PX = (u) => mx + u * mw;
      const PY = (v) => my + v * mh;

      /* ---- 栅格热力图 ---- */
      const gx = 52, gy = 30;
      const cellW = mw / gx, cellH = mh / gy;
      for (let j = 0; j < gy; j++) {
        for (let i = 0; i < gx; i++) {
          const u = (i + 0.5) / gx, v = (j + 0.5) / gy;
          const sc = U.clamp(totalScore(u, v).total, 0, 1);
          // 四段色带：深海军蓝 → 暗青 → 森林绿 → 暖金（只在很高分时出现）
          let col;
          if (sc < 0.35) col = U.mix('#08131f', '#0f2f38', sc / 0.35);
          else if (sc < 0.62) col = U.mix('#0f2f38', '#1f6b4e', (sc - 0.35) / 0.27);
          else if (sc < 0.84) col = U.mix('#1f6b4e', '#3f9d68', (sc - 0.62) / 0.22);
          else col = U.mix('#3f9d68', '#d8c169', (sc - 0.84) / 0.16);
          // 细颗粒纹理，避免大片纯色
          const grain = (U.noise2(u * 180, v * 180) * 0.5 + 0.5) * 0.06 - 0.03;
          col = U.mix(col, grain > 0 ? '#ffffff' : '#000000', Math.abs(grain) * 0.6);
          c.fillStyle = col;
          c.fillRect(PX(u) - cellW / 2, PY(v) - cellH / 2, cellW + 0.6, cellH + 0.6);
        }
      }

      // 网格线
      c.save();
      c.strokeStyle = 'rgba(255,255,255,.04)';
      c.lineWidth = 1;
      for (let i = 0; i <= gx; i += 4) {
        c.beginPath(); c.moveTo(mx + (i / gx) * mw, my); c.lineTo(mx + (i / gx) * mw, my + mh); c.stroke();
      }
      for (let j = 0; j <= gy; j += 3) {
        c.beginPath(); c.moveTo(mx, my + (j / gy) * mh); c.lineTo(mx + mw, my + (j / gy) * mh); c.stroke();
      }
      c.restore();

      /* ---- 地图要素 ---- */
      // 公路
      c.save();
      c.fillStyle = 'rgba(200,205,220,.30)';
      c.fillRect(mx, PY(ROAD.y) - ROAD.w * mh / 2, mw, ROAD.w * mh);
      c.strokeStyle = 'rgba(220,228,245,.35)';
      c.setLineDash([10, 7]);
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(mx, PY(ROAD.y));
      c.lineTo(mx + mw, PY(ROAD.y));
      c.stroke();
      c.restore();
      U.text(c, '公路', mx + mw - 8, PY(ROAD.y) - 9, { size: 8.5, align: 'right', color: 'rgba(210,220,240,.65)' });

      // 铁路
      c.save();
      c.fillStyle = 'rgba(140,160,190,.22)';
      c.fillRect(PX(RAIL.x) - RAIL.w * mw / 2, my, RAIL.w * mw, mh);
      c.strokeStyle = 'rgba(190,205,230,.4)';
      c.lineWidth = 1.4;
      c.beginPath();
      c.moveTo(PX(RAIL.x), my);
      c.lineTo(PX(RAIL.x), my + mh);
      c.stroke();
      for (let yy = my; yy < my + mh; yy += 8) {
        c.beginPath();
        c.moveTo(PX(RAIL.x) - 4, yy);
        c.lineTo(PX(RAIL.x) + 4, yy);
        c.stroke();
      }
      c.restore();
      U.text(c, '铁路', PX(RAIL.x) + 7, my + 14, { size: 8.5, color: 'rgba(200,215,240,.65)' });

      // 城市（市场）
      c.save();
      const cityR = Math.max(8, CITY.r * mw);
      const cg = c.createRadialGradient(PX(CITY.x), PY(CITY.y), 2, PX(CITY.x), PY(CITY.y), cityR);
      cg.addColorStop(0, 'rgba(240,160,32,.55)');
      cg.addColorStop(1, 'rgba(240,160,32,0)');
      c.fillStyle = cg;
      c.beginPath(); c.arc(PX(CITY.x), PY(CITY.y), cityR, 0, U.TAU); c.fill();
      c.restore();
      U.dot(c, PX(CITY.x), PY(CITY.y), 5, '#f0a020');
      U.text(c, '城市（市场）', PX(CITY.x), PY(CITY.y) - 12, {
        size: 9.5, align: 'center', color: 'rgba(255,225,160,.95)', weight: 600
      });

      // 劳动力区
      c.save();
      c.strokeStyle = 'rgba(74,222,128,.55)';
      c.setLineDash([5, 4]);
      c.lineWidth = 1.4;
      c.beginPath(); c.arc(PX(LABOR.x), PY(LABOR.y), Math.max(6, LABOR.r * mw), 0, U.TAU); c.stroke();
      c.restore();
      U.text(c, '劳动力密集区', PX(LABOR.x), PY(LABOR.y), {
        size: 8.8, align: 'center', color: 'rgba(150,240,180,.9)'
      });

      // 能源点
      c.save();
      c.strokeStyle = 'rgba(251,113,133,.6)';
      c.lineWidth = 1.4;
      c.beginPath(); c.arc(PX(POWER.x), PY(POWER.y), Math.max(5, POWER.r * mw), 0, U.TAU); c.stroke();
      c.restore();
      U.text(c, '能源基地', PX(POWER.x), PY(POWER.y) + 18, {
        size: 8.8, align: 'center', color: 'rgba(255,160,175,.9)'
      });

      // 生态区
      c.save();
      c.fillStyle = 'rgba(34,197,94,.14)';
      c.beginPath(); c.arc(PX(PARK.x), PY(PARK.y), Math.max(6, PARK.r * mw), 0, U.TAU); c.fill();
      c.strokeStyle = 'rgba(120,220,150,.4)';
      c.stroke();
      c.restore();
      U.text(c, '生态保护区', PX(PARK.x), PY(PARK.y), {
        size: 8.8, align: 'center', color: 'rgba(160,235,190,.9)'
      });

      // 港口
      U.dot(c, PX(PORT.x), PY(PORT.y), 4.5, '#38bdf8');
      U.text(c, '港口', PX(PORT.x) + 9, PY(PORT.y) + 3, { size: 8.8, color: 'rgba(150,215,255,.9)' });

      // 风玫瑰（上风向 = 北）
      const wx = mx + mw - 24, wy = my + 24;
      c.save();
      c.strokeStyle = 'rgba(200,215,240,.3)';
      c.lineWidth = 1;
      c.beginPath(); c.arc(wx, wy, 13, 0, U.TAU); c.stroke();
      U.arrow(c, wx, wy + 10, wx, wy - 11, 'rgba(200,220,250,.65)', 1.4, 5);
      c.restore();
      U.text(c, 'N', wx, wy - 20, { size: 8.5, align: 'center', color: 'rgba(200,220,250,.7)' });
      U.text(c, '上风向', wx, wy + 22, { size: 7.5, align: 'center', color: 'rgba(180,200,230,.5)' });

      /* ---- 候选点 ---- */
      // 最优
      const bx = PX(best.x), by = PY(best.y);
      c.save();
      c.strokeStyle = '#ffd166';
      c.lineWidth = 2;
      c.shadowColor = '#ffd166';
      c.shadowBlur = 16;
      c.beginPath(); c.arc(bx, by, 11, 0, U.TAU); c.stroke();
      c.restore();
      U.dot(c, bx, by, 4.5, '#ffd166');
      const label = '最优区位';
      c.save();
      c.font = '600 10px "PingFang SC",system-ui,sans-serif';
      const lw = c.measureText(label).width;
      U.roundRect(c, bx - lw / 2 - 7, by + 14, lw + 14, 18, 5);
      c.fillStyle = 'rgba(20,16,4,.9)';
      c.fill();
      c.strokeStyle = 'rgba(255,209,102,.7)';
      c.stroke();
      c.restore();
      U.text(c, label, bx, by + 23, { size: 10, align: 'center', color: '#ffd166', weight: 700 });

      // 点击点
      if (selected) {
        const sx = PX(selected.x), sy = PY(selected.y);
        c.save();
        c.strokeStyle = accent;
        c.lineWidth = 1.6;
        c.setLineDash([4, 3]);
        c.beginPath(); c.arc(sx, sy, 9, 0, U.TAU); c.stroke();
        c.setLineDash([]);
        c.restore();
      }

      /* ---- 标题 ---- */
      U.text(c, '区位因素综合评价', 16, 20, { size: 12, weight: 700, color: '#e8f0ff' });
      U.text(c, '颜色越亮 = 综合条件越优；黄色圆环 = 当前权重下的最优区位', 16, 35, {
        size: 9.3, color: 'rgba(150,172,210,.75)'
      });

      /* ---- 右侧：各因子得分 ---- */
      if (w > 800) {
        const px0 = w - padR + 14;
        const pw = padR - 28;
        const py0 = 52;
        U.text(c, '各因子得分（点击点）', px0, py0, { size: 10.5, weight: 700, color: 'rgba(210,225,250,.9)' });
        const pt = selected || best;
        const res = totalScore(pt.x, pt.y);
        let yy = py0 + 24;
        for (const f of FACTORS) {
          const sc = res.parts[f.key];
          c.save();
          U.roundRect(c, px0, yy - 9, pw, 6, 3);
          c.fillStyle = 'rgba(148,180,255,.12)';
          c.fill();
          U.roundRect(c, px0, yy - 9, Math.max(2, pw * sc), 6, 3);
          c.fillStyle = f.color;
          c.fill();
          c.restore();
          U.text(c, f.name, px0, yy + 12, { size: 9, color: 'rgba(180,200,232,.85)' });
          U.text(c, (sc * 100).toFixed(0), px0 + pw, yy + 12, {
            size: 9, align: 'right', color: U.rgba(f.color, 0.95), weight: 600, family: 'ui-monospace, monospace'
          });
          yy += 34;
        }
        // 综合得分
        yy += 4;
        c.save();
        U.roundRect(c, px0, yy - 6, pw, 46, 8);
        c.fillStyle = 'rgba(240,160,32,.12)';
        c.fill();
        c.strokeStyle = 'rgba(240,160,32,.35)';
        c.stroke();
        c.restore();
        U.text(c, '综合得分', px0 + 10, yy + 10, { size: 9, color: 'rgba(255,220,160,.85)' });
        U.text(c, Math.round(res.total * 100), px0 + 10, yy + 30, {
          size: 20, weight: 800, color: '#ffd166', family: 'ui-monospace, monospace'
        });
      }
    };

    /* ---- 交互 ---- */
    const mapPoint = (x, y) => {
      const w = stage.width, h = stage.height;
      const padL = 16, padT = 42, padR = w > 800 ? 250 : 16, padB = 16;
      const mw = w - padL - padR, mh = h - padT - padB;
      if (x < padL || x > padL + mw || y < padT || y > padT + mh) return null;
      return { x: (x - padL) / mw, y: (y - padT) / mh };
    };

    const stage = U.stage(box, draw, {
      pointer: true,
      onPointer: (type, x, y) => {
        if (type === 'down' || type === 'move') {
          const p = mapPoint(x, y);
          if (type === 'down' && p) {
            selected = p;
            const res = totalScore(p.x, p.y);
            if (window.GEO.toast) {
              window.GEO.toast(`该点综合得分 ${Math.round(res.total * 100)}｜最优区位得分 ${Math.round(best.score * 100)}`);
            }
          }
          box.style.cursor = p ? 'crosshair' : 'default';
        }
      }
    });

    /* ---- 控制区 ---- */
    const ctrls = U.el('div', 'controls');
    const presetSeg = U.segmented({
      label: '工厂类型预设', accent,
      options: PRESETS.map((p) => ({ label: p.name })),
      value: 0,
      onChange: (i) => {
        preset = i;
        jobType = PRESETS[i].id;
        const ws = PRESETS[i].weights;
        for (const f of FACTORS) {
          weights[f.key] = ws[f.key];
          sliders[f.key].set(ws[f.key]);
        }
        best = findBest();
        update();
      }
    });
    ctrls.append(presetSeg.el);

    const sliders = {};
    for (const f of FACTORS) {
      const s = U.slider({
        label: f.name + ' 权重', min: 0, max: 1, step: 0.05, value: weights[f.key],
        format: (v) => v.toFixed(2),
        accent: f.color,
        onInput: (v) => {
          weights[f.key] = v;
          best = findBest();
          update();
        }
      });
      sliders[f.key] = s;
      ctrls.append(s.el);
    }
    shell.append(ctrls);

    const ro = U.readouts([
      { key: 'best', label: '最优区位得分' },
      { key: 'pos', label: '最优位置' },
      { key: 'type', label: '当前类型' },
      { key: 'dom', label: '主导因素' }
    ]);
    shell.append(ro.el);

    const noteEl = U.el('div', 'model-note');
    const update = () => {
      ro.set('best', Math.round(best.score * 100));
      // 位置描述（相对城市）
      const dx = best.x - CITY.x, dy = best.y - CITY.y;
      const ns = dy < -0.08 ? '北' : dy > 0.08 ? '南' : '';
      const ew = dx < -0.08 ? '西' : dx > 0.08 ? '东' : '';
      ro.set('pos', (ew + ns || '城市附近') + '侧');
      ro.set('type', PRESETS[preset].name);
      // 主导因素
      let dom = FACTORS[0], dv = -1;
      for (const f of FACTORS) if (weights[f.key] > dv) { dv = weights[f.key]; dom = f; }
      ro.set('dom', dom.name);
      noteEl.textContent = PRESETS[preset].note + ' 提示：没有任何一种区位是绝对最优的，最优取决于你给各因素赋予的权重。';
    };
    update();
    const iv = setInterval(update, 400);

    shell.append(U.legend(FACTORS.map((f) => ({ label: f.name, color: f.color }))));
    shell.append(noteEl);

    return { destroy() { clearInterval(iv); stage.destroy(); } };
  };
})(window.GEO);


