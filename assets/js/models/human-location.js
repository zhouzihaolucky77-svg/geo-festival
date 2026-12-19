/* =========================================================
   模型 11 · 区位因素分析
   多因子加权选址：权重一变，最优区位就迁移
   ========================================================= */
(function (G) {
  'use strict';
  const U = G.util;

  const FACTORS = [
    { key: 'trans', name: '交通', color: '#38bdf8', unit: '', desc: '公路、铁路、港口的可达性' },
    { key: 'market', name: '市场', color: '#f0a020', unit: '', desc: '到消费市场的距离与规模' },
    { key: 'labor', name: '劳动力', color: '#4ade80', unit: '', desc: '劳动力的数量、价格与技能' },
    { key: 'energy', name: '能源/原料', color: '#fb7185', unit: '', desc: '电力、燃料与原料供应' },
    { key: 'env', name: '环境', color: '#a78bfa', unit: '', desc: '环境容量与污染的约束' },
    { key: 'tech', name: '技术', color: '#22d3ee', unit: '', desc: '技术、人才与信息的接近程度' },
    { key: 'cluster', name: '集聚', color: '#f472b6', unit: '', desc: '配套产业与协作企业的集中度' }
  ];

  // 四类工厂：从手工小作坊到智能工厂，各自的要素结构完全不同
  const ARCH = [
    {
      id: 'craft', name: '手工小作坊',
      base: { trans: 0.20, market: 0.45, labor: 0.50, energy: 0.10, env: 0.15, tech: 0.05, cluster: 0.15 },
      note: '几十个人的小作坊：靠手艺和便宜的劳动力吃饭，产品就近卖，几乎不考虑环境和技术。'
    },
    {
      id: 'semi', name: '半机械化',
      base: { trans: 0.40, market: 0.50, labor: 0.55, energy: 0.35, env: 0.20, tech: 0.20, cluster: 0.30 },
      note: '有机器但还要大量工人：开始看重运输和电，劳动力成本仍然是生死线。'
    },
    {
      id: 'auto', name: '高度自动化',
      base: { trans: 0.55, market: 0.50, labor: 0.25, energy: 0.50, env: 0.35, tech: 0.60, cluster: 0.45 },
      note: '机器换人：用工人数掉下来，技术和稳定电力顶上来，配套厂家要近。'
    },
    {
      id: 'smart', name: '智能工厂',
      base: { trans: 0.50, market: 0.55, labor: 0.20, energy: 0.45, env: 0.45, tech: 0.80, cluster: 0.60 },
      note: '黑灯工厂：靠技术、数据和供应链，普通劳动力几乎不影响选址，环保是硬约束。'
    }
  ];

  // 同一档生产方式下，不同行业还会再掰一次权重
  const INDUSTRY = [
    { id: 'food', name: '面包厂', mod: { trans: 1.15, market: 1.75, labor: 0.85, energy: 0.90, env: 0.75, tech: 0.70, cluster: 0.90 },
      note: '产品轻、保质期短，市场压倒一切，往城里挤。' },
    { id: 'textile', name: '纺织服装', mod: { trans: 1.10, market: 1.00, labor: 1.70, energy: 1.00, env: 1.15, tech: 0.70, cluster: 1.25 },
      note: '劳动力成本是命门，配套辅料要近。' },
    { id: 'steel', name: '钢铁冶炼', mod: { trans: 1.45, market: 1.00, labor: 0.85, energy: 1.65, env: 1.55, tech: 1.05, cluster: 1.10 },
      note: '吃电吃矿，运输量大，环保卡得最死。' },
    { id: 'mine', name: '矿场（采掘）', mod: { trans: 1.30, market: 0.45, labor: 1.10, energy: 1.95, env: 1.25, tech: 0.70, cluster: 0.80 },
      note: '资源指向型：先受示意矿产富集区硬约束，只在矿区内比较运输、能源与环保条件。' },
    { id: 'chip', name: '芯片厂', mod: { trans: 1.00, market: 1.10, labor: 0.60, energy: 1.15, env: 1.40, tech: 1.95, cluster: 1.55 },
      note: '拼人才、拼净化环境、拼上下游配套。' },
    { id: 'auto', name: '汽车装配', mod: { trans: 1.40, market: 1.20, labor: 1.00, energy: 1.20, env: 1.00, tech: 1.10, cluster: 1.70 },
      note: '零部件半径就是成本，主机厂带一片配套。' }
  ];

  // 同一类工厂，不同年代各要素的分量也在变
  const ERA = {
    trans: [0.70, 1.30],
    market: [0.80, 1.35],
    labor: [1.60, 0.55],
    energy: [1.30, 0.85],
    env: [0.35, 1.50],
    tech: [0.15, 1.80],
    cluster: [0.50, 1.35]
  };
  const eraMul = (k, u) => {
    const e = ERA[k] || [1, 1];
    return e[0] + (e[1] - e[0]) * u;
  };

  G.models_impl = G.models_impl || {};

  G.models_impl['location'] = function (root, ctxInfo) {
    const accent = ctxInfo.accent;
    const { box, shell } = U.stageShell(root, {
      accent,
      hint: '拖动权重滑块，看最优区位如何迁移 · 点击地图查看该点条件',
      hintRight: '栅格评价 · 分值越高越优'
    });

    let archIdx = 0;
    let indIdx = 0;
    let yearU = 0.55;                 // 0 = 1950 年，1 = 2025 年
    let weights = {};

    // 权重 = 该类型的基础结构 × 该年代各要素的分量，然后归一化（合计恒为 1）
    const computeWeights = () => {
      const base = ARCH[archIdx].base;
      const mod = INDUSTRY[indIdx].mod;
      const raw = {};
      for (const f of FACTORS) {
        raw[f.key] = Math.max(0.02, (base[f.key] || 0.1) * eraMul(f.key, yearU) * (mod[f.key] || 1));
      }
      // 采掘业是资源指向型：默认把“能源/原料（此处代表矿产禀赋）”抬为主导分量；
      // 空间上另设矿产富集区硬约束，用户仍可手动调权比较其他因子。
      if (INDUSTRY[indIdx].id === 'mine') raw.energy *= 4.0;
      let sum = 0;
      for (const f of FACTORS) sum += raw[f.key];
      for (const f of FACTORS) raw[f.key] = raw[f.key] / sum;
      return raw;
    };
    const renorm = () => {
      let sum = 0;
      for (const f of FACTORS) sum += weights[f.key];
      if (sum <= 0) { weights = computeWeights(); return; }
      for (const f of FACTORS) weights[f.key] = weights[f.key] / sum;
    };
    weights = computeWeights();
    let selected = null;
    let best = null;
    let hover = null;

    // 设施点
    const CITY = { x: 0.62, y: 0.44, r: 0.16 };        // 市场（城市中心）
    const ROAD = { y: 0.30, w: 0.035 };                // 东西向公路
    const RAIL = { x: 0.24, w: 0.03 };                 // 南北向铁路
    const PORT = { x: 0.16, y: 0.78 };                 // 港口
    const LABOR = { x: 0.80, y: 0.76, r: 0.14 };       // 劳动力密集区
    const POWER = { x: 0.44, y: 0.86, r: 0.10 };       // 能源点
    const PARK = { x: 0.86, y: 0.20, r: 0.13 };        // 生态保护区
    // 示意矿产富集区（教学简化，非真实矿界）：采掘业只能在其中选址
    const DEPOSITS = [
      { id: 'W', name: '西翼矿产富集区', x: 0.34, y: 0.64, rx: 0.145, ry: 0.105 },
      { id: 'N', name: '北翼矿产富集区', x: 0.50, y: 0.195, rx: 0.105, ry: 0.075 }
    ];
    const isMine = () => INDUSTRY[indIdx].id === 'mine';
    const depositAt = (x, y) => {
      let best = -1;
      for (const d of DEPOSITS) {
        const q = ((x - d.x) / d.rx) ** 2 + ((y - d.y) / d.ry) ** 2;
        if (q <= 1) best = Math.max(best, 1 - q);   // 0 边界 → 1 中心（相对品位）
      }
      return best;
    };
    const inPark = (x, y) => Math.hypot(x - PARK.x, y - PARK.y) <= PARK.r;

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
      if (isMine()) {
        // 对采掘业而言，“能源/原料”这一维首先代表可采矿产的相对禀赋；
        // 富集区之外为 0，并由 totalScore 的硬约束直接排除。
        const dv = depositAt(x, y);
        return dv < 0 ? 0 : U.clamp(0.55 + 0.45 * Math.sqrt(dv), 0, 1);
      }
      const d = Math.hypot(x - POWER.x, y - POWER.y);
      return U.clamp(1 - d / 0.38, 0, 1);
    };
    const scoreEnv = (x, y) => {
      // 环境适宜度 = 对敏感区的避让：保护区内为 0，越靠边界得分越低；
      // 同时远离城区，避开位于城区上风向（北侧/西北侧）的敏感方位。
      const dCity = Math.hypot(x - CITY.x, y - CITY.y);
      const envSafe = U.clamp((dCity - 0.12) / 0.28, 0, 1);
      const dPark = Math.hypot(x - PARK.x, y - PARK.y);
      if (dPark <= PARK.r) return 0;
      const awayPark = U.clamp((dPark - PARK.r) / 0.30, 0, 1);
      // 画布坐标 y 向南增大：城区以北（较小 y）的西北侧为敏感上风向
      const upwind = U.clamp((CITY.y - 0.04 - y) / 0.24, 0, 1) * U.clamp((CITY.x - 0.08 - x) / 0.30, 0, 1);
      const base = 0.72 * awayPark + 0.28 * envSafe;
      return U.clamp(base * (1 - 0.45 * upwind), 0, 1);
    };
    const scoreTech = (x, y) => {
      // 技术、人才靠近城区与研究机构
      const dCity = Math.hypot((x - CITY.x) * 0.9, (y - CITY.y) * 0.9);
      const nearCollege = U.clamp(1 - Math.hypot(x - 0.70, y - 0.28) / 0.42, 0, 1);
      return U.clamp(0.65 * (1 - dCity / 0.52) + 0.35 * nearCollege, 0, 1);
    };
    const scoreCluster = (x, y) => {
      // 集聚：靠近干道、铁路和既有产业区，协作半径短
      const dRoad = 1 - U.clamp(Math.abs(y - ROAD.y) / 0.26, 0, 1);
      const dRail = 1 - U.clamp(Math.abs(x - RAIL.x) / 0.34, 0, 1);
      const nearZone = U.clamp(1 - Math.hypot(x - 0.40, y - 0.50) / 0.40, 0, 1);
      return U.clamp(0.35 * dRoad + 0.25 * dRail + 0.40 * nearZone, 0, 1);
    };

    const totalScore = (x, y) => {
      const s = {
        trans: scoreTrans(x, y),
        market: scoreMarket(x, y),
        labor: scoreLabor(x, y),
        energy: scoreEnergy(x, y),
        env: scoreEnv(x, y),
        tech: scoreTech(x, y),
        cluster: scoreCluster(x, y)
      };
      // 硬约束：生态保护区禁建；采掘业只允许落在示意矿产富集区内
      if (inPark(x, y)) return { total: 0, parts: s, restricted: 'park' };
      if (isMine() && depositAt(x, y) < 0) return { total: 0, parts: s, restricted: 'deposit' };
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

      // 矿产资源图层：仅采掘业显示，作为该行业的硬约束区
      if (isMine()) {
        for (const d of DEPOSITS) {
          const dx = PX(d.x), dy = PY(d.y), rx = d.rx * mw, ry = d.ry * mh;
          c.save();
          c.beginPath();
          c.ellipse(dx, dy, rx, ry, 0, 0, U.TAU);
          c.fillStyle = 'rgba(245,158,11,.20)';
          c.fill();
          c.clip();
          c.strokeStyle = 'rgba(251,191,36,.28)';
          c.lineWidth = 1;
          for (let off = -rx - ry; off <= rx + ry; off += 13) {
            c.beginPath();
            c.moveTo(dx + off - ry, dy - ry);
            c.lineTo(dx + off + ry, dy + ry);
            c.stroke();
          }
          c.restore();
          c.save();
          c.strokeStyle = '#fbbf24';
          c.lineWidth = 1.5;
          c.setLineDash([5, 4]);
          c.beginPath();
          c.ellipse(dx, dy, rx, ry, 0, 0, U.TAU);
          c.stroke();
          c.restore();
          // 名称放在富集区上缘之外，给中心的最优标记/标签让位
          U.text(c, d.name, dx, dy - ry - 7, {
            size: 9, align: 'center', weight: 700, color: '#ffe08a', shadow: 4
          });
        }
      }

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
      c.beginPath();
      c.ellipse(PX(LABOR.x), PY(LABOR.y), Math.max(6, LABOR.r * mw), Math.max(4, LABOR.r * mh), 0, 0, U.TAU);
      c.stroke();
      c.restore();
      U.text(c, '劳动力密集区', PX(LABOR.x), PY(LABOR.y), {
        size: 8.8, align: 'center', color: 'rgba(150,240,180,.9)'
      });

      // 能源点
      c.save();
      c.strokeStyle = 'rgba(251,113,133,.6)';
      c.lineWidth = 1.4;
      c.beginPath();
      c.ellipse(PX(POWER.x), PY(POWER.y), Math.max(5, POWER.r * mw), Math.max(4, POWER.r * mh), 0, 0, U.TAU);
      c.stroke();
      c.restore();
      U.text(c, '能源基地', PX(POWER.x), PY(POWER.y) + 18, {
        size: 8.8, align: 'center', color: 'rgba(255,160,175,.9)'
      });

      // 生态区
      c.save();
      c.fillStyle = 'rgba(34,197,94,.14)';
      c.beginPath();
      c.ellipse(PX(PARK.x), PY(PARK.y), Math.max(6, PARK.r * mw), Math.max(4, PARK.r * mh), 0, 0, U.TAU);
      c.fill();
      c.strokeStyle = 'rgba(120,220,150,.52)';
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
      const bx = U.clamp(PX(best.x), mx + 13, mx + mw - 13);
      const byRaw = PY(best.y);
      const by = U.clamp(byRaw, my + 14, my + mh - 14);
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
      const labelX = U.clamp(bx, mx + lw / 2 + 9, mx + mw - lw / 2 - 9);
      // 靠近底边时把标签放到圆环上方，圆环本身也留在画布安全区内
      const below = by + 34 <= h - 6;
      const boxY = below ? by + 14 : by - 32;
      U.roundRect(c, labelX - lw / 2 - 7, boxY, lw + 14, 18, 5);
      c.fillStyle = 'rgba(20,16,4,.9)';
      c.fill();
      c.strokeStyle = 'rgba(255,209,102,.7)';
      c.stroke();
      c.restore();
      U.text(c, label, labelX, boxY + 9, { size: 10, align: 'center', color: '#ffd166', weight: 700 });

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
              if (res.restricted === 'park') {
                window.GEO.toast('该点位于生态保护区（禁建），综合得分记 0');
              } else if (res.restricted === 'deposit') {
                window.GEO.toast('该点不在示意矿产富集区：采掘业只允许在富集区内选址');
              } else {
                window.GEO.toast(`该点综合得分 ${Math.round(res.total * 100)}｜最优区位得分 ${Math.round(best.score * 100)}`);
              }
            }
          }
          box.style.cursor = p ? 'crosshair' : 'default';
        }
      }
    });

    /* ---- 控制区 ---- */
    const ctrls = U.el('div', 'controls');

    const sliders = {};

    const refreshSliders = () => {
      for (const f of FACTORS) {
        if (sliders[f.key]) sliders[f.key].set(weights[f.key]);
      }
    };

    const archSeg = U.segmented({
      label: '工厂类型', accent,
      options: ARCH.map((a) => ({ label: a.name })),
      value: 0,
      onChange: (i) => {
        archIdx = i;
        weights = computeWeights();
        refreshSliders();
        best = findBest();
        update();
      }
    });
    ctrls.append(archSeg.el);

    const indSeg = U.segmented({
      label: '具体行业', accent,
      options: INDUSTRY.map((a) => ({ label: a.name })),
      value: 0,
      onChange: (i) => {
        indIdx = i;
        weights = computeWeights();
        refreshSliders();
        best = findBest();
        update();
      }
    });
    ctrls.append(indSeg.el);

    const eraRow = U.slider({
      label: '发展年代', min: 0, max: 1, step: 0.01, value: yearU,
      format: (v) => String(Math.round(1950 + v * 75)) + ' 年',
      accent: '#22d3ee',
      onInput: (v) => {
        yearU = v;
        weights = computeWeights();
        refreshSliders();
        best = findBest();
        update();
      }
    });
    ctrls.append(eraRow.el);

    for (const f of FACTORS) {
      const s2 = U.slider({
        label: f.name + ' 权重', min: 0, max: 1, step: 0.01, value: weights[f.key],
        format: (v) => Math.round(v * 100) + '%',
        accent: f.color,
        onInput: (v) => {
          weights[f.key] = U.clamp(v, 0, 1);
          renorm();
          refreshSliders();
          best = findBest();
          update();
        }
      });
      sliders[f.key] = s2;
      ctrls.append(s2.el);
    }
    shell.append(ctrls);

    const ro = U.readouts([
      { key: 'best', label: '最优区位得分' },
      { key: 'pos', label: '最优位置' },
      { key: 'type', label: '当前类型' },
      { key: 'dom', label: '主导因素' },
      { key: 'sum', label: '权重合计' }
    ]);
    shell.append(ro.el);

    const noteEl = U.el('div', 'model-note');
    const legendEl = U.legend(FACTORS.map((f) => ({ label: f.name, color: f.color })));
    const depositLegend = U.el('span', null, '<i style="background:#fbbf24"></i>矿产富集区（采掘硬约束）');
    const parkLegend = U.el('span', null, '<i style="background:#22c55e"></i>生态保护区（禁建）');
    legendEl.append(depositLegend, parkLegend);
    const update = () => {
      ro.set('best', Math.round(best.score * 100));
      // 位置描述（相对城市）
      const dx = best.x - CITY.x, dy = best.y - CITY.y;
      const ns = dy < -0.08 ? '北' : dy > 0.08 ? '南' : '';
      const ew = dx < -0.08 ? '西' : dx > 0.08 ? '东' : '';
      ro.set('pos', ew + ns ? ew + ns + '侧' : '城市附近');
      ro.set('type', INDUSTRY[indIdx].name + ' · ' + ARCH[archIdx].name + ' · ' + Math.round(1950 + yearU * 75) + '年');
      let sw = 0;
      for (const f of FACTORS) sw += weights[f.key];
      ro.set('sum', Math.round(sw * 100) + '%');
      // 主导因素
      let dom = FACTORS[0], dv = -1;
      for (const f of FACTORS) if (weights[f.key] > dv) { dv = weights[f.key]; dom = f; }
      ro.set('dom', dom.name);
      noteEl.textContent = ARCH[archIdx].note + INDUSTRY[indIdx].note +
        (isMine() ? ' 采矿硬约束：仅在两条示意矿产富集区内选址，富集区外得分为 0；能源/原料权重在此代表矿产禀赋。' : '') +
        ' 生态保护区为禁建硬约束；环境得分衡量远离保护区、城区与上风向敏感侧的避让程度。' +
        ' 权重不是拍脑袋定的，它由"什么厂子 + 什么年代"共同决定：同样是工厂，1950 年拼的是劳动力和原料，' +
        '2025 年拼的是技术、供应链和环境容量。所有因素的权重加起来恒等于 100%，' +
        '拖动任意一条，其余会自动按比例让位——一个因素变重要，别的必然变次要。';
      depositLegend.style.display = isMine() ? '' : 'none';
    };
    update();
    const iv = setInterval(update, 400);

    shell.append(legendEl);
    shell.append(noteEl);

    return { destroy() { clearInterval(iv); stage.destroy(); } };
  };
})(window.GEO);
