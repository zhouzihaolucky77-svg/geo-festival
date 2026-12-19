/* =========================================================
   模型 02 · 地球公转与四季
   轨道视图 + 地球侧视图 + 正午影子，多视图联动
   ========================================================= */
(function (G) {
  'use strict';
  const U = G.util;

  // 关键节点（日序）
  const KEYS = [
    { doy: 80, name: '春分', note: '直射赤道' },
    { doy: 172, name: '夏至', note: '直射北回归线' },
    { doy: 266, name: '秋分', note: '直射赤道' },
    { doy: 355, name: '冬至', note: '直射南回归线' }
  ];

  // 地轴在屏幕上的固定指向（N 极），与侧视图的倾角表现保持一致。
  // 北半球夏至时地球位于太阳的相反方向，N 极正对太阳；冬至时背向太阳。
  const AXIS_SCREEN = { x: Math.cos(-0.95), y: Math.sin(-0.95) };
  const SUMMER_POS = { x: -AXIS_SCREEN.x, y: -AXIS_SCREEN.y };

  G.models_impl = G.models_impl || {};

  /* 真实贴图：地球（NASA Blue Marble）与太阳（Solar System Scope） */
  let earthImg = null, sunImg = null;
  (function loadTex() {
    const e = new Image();
    e.onload = () => { earthImg = e; };
    e.src = 'assets/img/earth-day.jpg';
    const p = new Image();
    p.onload = () => { sunImg = p; };
    p.src = 'assets/img/planets.jpg';
  })();

  /** 把等经纬贴图裁成球体（spin: 0-1 自转相位） */
  const drawTexturedSphere = (c, x, y, r, img, opt = {}) => {
    const spin = opt.spin ?? 0.4;
    const cell = opt.cell;              // 若为图集格号，按 4×3 网格切图
    const COLS = 4;
    c.save();
    c.beginPath();
    c.arc(x, y, r, 0, U.TAU);
    c.clip();
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = 'high';
    let sx = 0, sy = 0, sw = img.width, sh = img.height;
    if (cell != null) {
      const cw = img.width / COLS, chh = img.height / 3;
      sx = (cell % COLS) * cw;
      sy = Math.floor(cell / COLS) * chh;
      sw = cw; sh = chh;
    }
    const tw = r * 4, th = r * 2;
    const ox = -(((spin % 1) + 1) % 1) * tw;
    c.filter = opt.filter || 'none';
    c.drawImage(img, sx, sy, sw, sh, x - r + ox, y - r, tw, th);
    c.drawImage(img, sx, sy, sw, sh, x - r + ox + tw, y - r, tw, th);
    c.filter = 'none';
    c.restore();
  };


  G.models_impl['seasons'] = function (root, ctxInfo) {
    const accent = ctxInfo.accent;
    const { box, shell } = U.stageShell(root, {
      accent,
      hint: '拖动画布可切换到任意日期 · 点击四节气快速定位',
      hintRight: '北半球视角'
    });

    let doy = 172;          // 日序
    let lat = 30;           // 观察点纬度
    let playing = true;
    let playSpeed = 1;
    let hoverKey = -1;
    let hitZones = [];      // 命中区域
    let lastT = 0;
    let lastShownDoy = -1;
    let syncDate = null;

    const decl = () => U.declination(doy);

    /* ---------------- 几何：轨道位置 ---------------- */
    // 返回地球在轨道上的位置（屏幕坐标）。d=172（夏至）为零角，随后逆时针移向秋分。
    const orbitPoint = (d) => {
      const th = ((d - 172) / 365.24) * U.TAU;
      // 偏心率让轨道略呈椭圆（近日点在 1 月初）
      const r = 1 - 0.10 * Math.cos(((d - 3) / 365.24) * U.TAU);
      // 从夏至位置起随日期逆时针转动（屏幕 y 向下，取视觉逆时针旋转矩阵）
      const c = Math.cos(th), s = Math.sin(th);
      return {
        x: r * (SUMMER_POS.x * c + SUMMER_POS.y * s),
        y: r * (-SUMMER_POS.x * s + SUMMER_POS.y * c)
      };
    };
    const ORBIT_START_ANGLE = (() => {
      const p = orbitPoint(80);
      return Math.atan2(p.y, p.x);
    })();

    // 关键节点的屏幕角度
    const keyAngle = (d) => {
      const p = orbitPoint(d);
      return { p, ang: Math.atan2(p.y, p.x) };
    };

    /* ---------------- 绘制 ---------------- */
    const draw = (c, w, h, t) => {
      const dt = lastT ? Math.min(0.05, t - lastT) : 0;
      lastT = t;
      if (playing) {
        doy += dt * playSpeed * 18;
        if (doy > 365.24) doy -= 365.24;
        if (syncDate) {
          const rounded = Math.round(doy);
          if (rounded !== lastShownDoy) syncDate();
        }
      }

      c.clearRect(0, 0, w, h);
      // 背景
      const bg = c.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#080d1a');
      bg.addColorStop(1, '#05080f');
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);

      hitZones = [];

      const narrow = w < 780;
      const splitX = narrow ? w : w * 0.52;

      /* ============ 左：轨道视图 ============ */
      const lw = splitX;
      const cx = lw * 0.5;
      const cy = narrow ? h * 0.285 : h * 0.50;
      const R = Math.min(lw * (narrow ? 0.30 : 0.36), narrow ? h * 0.205 : h * 0.33);
      const eR = Math.max(9, R * 0.105);

      // 太阳
      const sunR = Math.max(7, R * 0.085);
      // 外辉光
      const sg = c.createRadialGradient(cx, cy, sunR * 0.6, cx, cy, R * 0.62);
      sg.addColorStop(0, 'rgba(255,214,120,.55)');
      sg.addColorStop(0.22, 'rgba(255,170,55,.24)');
      sg.addColorStop(1, 'rgba(255,140,30,0)');
      c.fillStyle = sg;
      c.beginPath(); c.arc(cx, cy, R * 0.62, 0, U.TAU); c.fill();

      // 太阳本体（真实贴图）
      if (sunImg) {
        drawTexturedSphere(c, cx, cy, sunR, sunImg, { cell: 0, spin: 0.2 });
        // 暖色叠加，保持炙热感
        c.save();
        c.globalCompositeOperation = 'lighter';
        const ov = c.createRadialGradient(cx, cy, 0, cx, cy, sunR * 1.25);
        ov.addColorStop(0, 'rgba(255,240,190,.42)');
        ov.addColorStop(0.6, 'rgba(255,180,70,.18)');
        ov.addColorStop(1, 'rgba(255,140,40,0)');
        c.fillStyle = ov;
        c.beginPath(); c.arc(cx, cy, sunR * 1.25, 0, U.TAU); c.fill();
        c.restore();
      } else {
        const core = c.createRadialGradient(cx - sunR * 0.3, cy - sunR * 0.3, sunR * 0.1, cx, cy, sunR);
        core.addColorStop(0, '#fffbe8');
        core.addColorStop(0.5, '#ffd766');
        core.addColorStop(1, '#ff9f2e');
        c.fillStyle = core;
        c.beginPath(); c.arc(cx, cy, sunR, 0, U.TAU); c.fill();
      }
      U.text(c, '太阳', cx, cy + sunR + 13, { size: 10.5, align: 'center', color: 'rgba(255,214,120,.85)' });

      // 公转轨道（地球轨迹）
      const steps = 180;
      c.beginPath();
      for (let k = 0; k <= steps; k++) {
        const d = (k / steps) * 365.24;
        const p = orbitPoint(d);
        const x = cx + p.x * R, y = cy + p.y * R;
        if (k === 0) c.moveTo(x, y); else c.lineTo(x, y);
      }
      c.strokeStyle = 'rgba(120,160,225,.28)';
      c.lineWidth = 1.2;
      c.setLineDash([5, 4]);
      c.stroke();
      c.setLineDash([]);

      // 公转方向箭头
      const dirP = orbitPoint(200), dirP2 = orbitPoint(212);
      const a1 = { x: cx + dirP.x * R, y: cy + dirP.y * R };
      const a2 = { x: cx + dirP2.x * R, y: cy + dirP2.y * R };
      U.arrow(c, a1.x, a1.y, a2.x, a2.y, 'rgba(140,190,255,.7)', 1.6, 8);

      // 四个节气标记：名称/说明沿轨道径向外置，当前地球不会盖住节气名
      KEYS.forEach((k, i) => {
        const { p } = keyAngle(k.doy);
        const x = cx + p.x * R, y = cy + p.y * R;
        const hot = hoverKey === i;
        c.save();
        c.fillStyle = hot ? 'rgba(120,200,255,.35)' : 'rgba(120,160,225,.16)';
        c.strokeStyle = hot ? '#8fd8ff' : 'rgba(140,180,240,.5)';
        c.lineWidth = 1.2;
        c.beginPath(); c.arc(x, y, hot ? 9 : 6.5, 0, U.TAU); c.fill(); c.stroke();
        c.restore();
        const pl = Math.hypot(p.x, p.y) || 1;
        const ux = p.x / pl, uy = p.y / pl;
        const gap = eR + (narrow ? 17 : 22);
        let tx = x + ux * gap, ty = y + uy * gap;
        if (k.name === '冬至') {
          // 冬至 N 极正好指向轨道外侧，标注改放在右侧，避开地轴与 N 字。
          tx = x + eR + (narrow ? 27 : 24);
          ty = y - 2;
        } else if (k.name === '春分' && narrow) {
          // 窄屏给左上角地球与标注多留一点间隙。
          tx -= 5;
          ty -= 3;
        }
        U.text(c, k.name, tx, ty - 4, { size: 10.5, align: 'center', color: hot ? '#dff3ff' : 'rgba(190,214,246,.9)', weight: hot ? 700 : 600 });
        U.text(c, k.note, tx, ty + 9, { size: 9.2, align: 'center', color: 'rgba(156,184,222,.82)' });
        hitZones.push({ x, y, r: 16, kind: 'key', i });
      });

      // 当前位置
      const cur = orbitPoint(doy);
      const ex = cx + cur.x * R, ey = cy + cur.y * R;

      // 日地连线
      U.line(c, cx, cy, ex, ey, 'rgba(255,200,90,.28)', 1, [3, 4]);

      // 地球（俯视）
      // 朝太阳的一侧亮
      const toSun = Math.atan2(cy - ey, cx - ex);
      const eg = c.createRadialGradient(
        ex + Math.cos(toSun) * eR * 0.55, ey + Math.sin(toSun) * eR * 0.55, eR * 0.1,
        ex, ey, eR
      );
      eg.addColorStop(0, '#8fd0ff');
      eg.addColorStop(0.5, '#3d8fd4');
      eg.addColorStop(1, '#122b4a');
      c.fillStyle = eg;
      c.beginPath(); c.arc(ex, ey, eR, 0, U.TAU); c.fill();

      // 地轴指向北极星，空间方向固定：屏幕上表现为固定方向的短线
      const axisLen = eR * 1.85;
      // 与 orbitPoint 共用 AXIS_SCREEN：夏至 N 极朝太阳、冬至背离太阳。
      const axDir = AXIS_SCREEN;
      c.strokeStyle = 'rgba(255,255,255,.72)';
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(ex - axDir.x * axisLen, ey - axDir.y * axisLen);
      c.lineTo(ex + axDir.x * axisLen, ey + axDir.y * axisLen);
      c.stroke();
      // N 标记
      U.text(c, 'N', ex + axDir.x * axisLen, ey + axDir.y * axisLen - 7, {
        size: 9.5, align: 'center', color: 'rgba(255,255,255,.85)', weight: 700
      });

      // 公转进度弧：从春分位置出发，沿与地球公转相同的逆时针方向推进
      const startAng = ORBIT_START_ANGLE;
      const sweep = ((doy - 80) / 365.24) * U.TAU;
      c.strokeStyle = 'rgba(120,200,255,.55)';
      c.lineWidth = 2;
      c.beginPath();
      c.arc(cx, cy, R * 0.62, startAng, startAng - sweep, true);
      c.stroke();

      U.text(c, '轨道视图（俯视北极）', 14, 20, { size: 10.5, color: 'rgba(140,170,210,.7)', weight: 600 });

      /* ============ 右侧：地球侧视 + 正午影子 ============ */
      const rxRight = splitX + (w - splitX) * 0.5;

      if (narrow) {
        // 窄屏：上方为公转轨道，下方左为地球侧视、右为正午影子
        const bottomTop = h * 0.62;
        const halfW = w * 0.5;
        const earthR = Math.min(halfW * 0.16, h * 0.11);
        U.text(c, '地球侧视图', 12, bottomTop - 4, { size: 9.5, color: 'rgba(140,170,210,.7)', weight: 600 });
        drawEarthSide(c, halfW * 0.5, bottomTop + h * 0.135, earthR, doy, lat, true);

        U.text(c, '正午影子', halfW + 12, bottomTop - 4, { size: 9.5, color: 'rgba(250,205,130,.8)', weight: 600 });
        drawShadow(c, halfW, halfW, bottomTop, h - bottomTop, lat, doy);
      } else {
        const reR = Math.min((w - splitX) * 0.19, h * 0.17);
        const ry = h * 0.26;
        U.text(c, '地球侧视图（阳光下）', splitX + 14, 20, { size: 10.5, color: 'rgba(140,170,210,.7)', weight: 600 });
        drawEarthSide(c, rxRight, ry, reR, doy, lat);

        const gy = h * 0.70;
        U.text(c, '正午影子（侧面看）', 16, gy - 2, { size: 10.5, color: 'rgba(140,170,210,.7)', weight: 600 });
        drawShadow(c, 0, w, gy, h - gy, lat, doy);
      }

      /* ============ 左上角日期 ============ */
      const dateStr = U.doyToDate(doy);
      const kk = KEYS.find((k) => Math.abs(k.doy - doy) < 2);
      const bw = narrow ? 160 : 164, bh = narrow ? 28 : 30;
      const by = h - bh - (narrow ? 8 : 10);
      c.save();
      U.roundRect(c, 12, by, bw, bh, 9);
      c.fillStyle = 'rgba(12,20,38,.88)';
      c.fill();
      c.strokeStyle = 'rgba(56,189,248,.35)';
      c.lineWidth = 1;
      c.stroke();
      c.restore();
      U.text(c, dateStr + (kk ? ' · ' + kk.name : ''), 12 + bw / 2, by + bh / 2, {
        size: narrow ? 11.5 : 12, weight: 700, align: 'center', color: '#e6f4ff'
      });
    };

    /* ---- 地球侧视图：地轴倾斜 + 昼夜半球 + 纬度线 ---- */
    const drawEarthSide = (c, cx, cy, R, d, latitude, compact = false) => {
      const dec = U.declination(d);
      // 屏幕平面 = 太阳方向(x) 与 地轴 张成的平面。该平面内地轴与太阳方向夹角 = 90° - δ。
      // 太阳在右，故地轴在屏幕中指向 (sinδ, -cosδ)：
      // 夏至 δ>0 → 地轴向右上（朝向太阳）；冬至 δ<0 → 向左上（背离太阳）。
      const angNorth = Math.atan2(-Math.cos(U.rad(dec)), Math.sin(U.rad(dec)));
      const ax = Math.cos(angNorth), ay = Math.sin(angNorth);
      const fs = compact ? 0.8 : 1;

      // 球体：真实地表贴图
      if (earthImg) {
        drawTexturedSphere(c, cx, cy, R, earthImg, { spin: (d / 365.24) * 0.55 + 0.18, filter: 'brightness(1.22) saturate(1.35)' });
      } else {
        const g = c.createRadialGradient(cx - R * 0.35, cy - R * 0.3, R * 0.05, cx, cy, R);
        g.addColorStop(0, '#2b5f86');
        g.addColorStop(0.72, '#16344f');
        g.addColorStop(1, '#0a1a2c');
        c.fillStyle = g;
        c.beginPath(); c.arc(cx, cy, R, 0, U.TAU); c.fill();
      }

      // 昼夜：太阳在右侧，左半球为夜
      c.save();
      c.beginPath(); c.arc(cx, cy, R, 0, U.TAU); c.clip();
      const night = c.createLinearGradient(cx - R, cy, cx + R, cy);
      night.addColorStop(0, 'rgba(2,5,12,.90)');
      night.addColorStop(0.35, 'rgba(3,8,18,.66)');
      night.addColorStop(0.48, 'rgba(6,14,26,.26)');
      night.addColorStop(0.58, 'rgba(10,22,38,0)');
      night.addColorStop(0.85, 'rgba(255,248,225,.06)');
      night.addColorStop(1, 'rgba(255,246,215,.16)');
      c.fillStyle = night;
      c.fillRect(cx - R, cy - R, R * 2, R * 2);
      c.restore();

      // 球面边缘暗化 + 大气薄边
      c.save();
      c.beginPath(); c.arc(cx, cy, R, 0, U.TAU); c.clip();
      const limb = c.createRadialGradient(cx, cy, R * 0.66, cx, cy, R * 1.02);
      limb.addColorStop(0, 'rgba(0,0,0,0)');
      limb.addColorStop(0.72, 'rgba(0,6,14,.10)');
      limb.addColorStop(1, 'rgba(0,4,10,.55)');
      c.fillStyle = limb;
      c.fillRect(cx - R, cy - R, R * 2, R * 2);
      c.restore();
      c.save();
      c.strokeStyle = 'rgba(120,200,255,.22)';
      c.lineWidth = 1.4;
      c.beginPath(); c.arc(cx, cy, R, 0, U.TAU); c.stroke();
      c.restore();

      // 晨昏线（垂直于太阳方向的直线）
      const tx = cx + R * Math.cos(U.rad(90)); // 太阳在右侧，晨昏线竖直
      c.save();
      c.beginPath(); c.arc(cx, cy, R, 0, U.TAU); c.clip();
      c.strokeStyle = 'rgba(200,230,255,.28)';
      c.lineWidth = 1.2;
      c.setLineDash([4, 4]);
      c.beginPath(); c.moveTo(cx, cy - R); c.lineTo(cx, cy + R); c.stroke();
      c.setLineDash([]);
      c.restore();

      // 地轴
      const L = R * 1.28;
      c.strokeStyle = 'rgba(255,255,255,.8)';
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(cx - ax * L, cy - ay * L);
      c.lineTo(cx + ax * L, cy + ay * L);
      c.stroke();
      U.text(c, 'N', cx + ax * L, cy + ay * L - 7 * fs, {
        size: 10 * fs, align: 'center', color: '#fff', weight: 700
      });

      // 纬线圈：赤道、回归线、极圈
      const circles = [
        { lat: 0, color: 'rgba(160,220,255,.75)', w: 1.6, name: '赤道' },
        { lat: 23.44, color: 'rgba(255,208,120,.62)', w: 1.1, name: '北回归线' },
        { lat: -23.44, color: 'rgba(255,208,120,.62)', w: 1.1, name: '南回归线' },
        { lat: 66.56, color: 'rgba(140,255,220,.42)', w: 1, name: '北极圈' },
        { lat: -66.56, color: 'rgba(140,255,220,.42)', w: 1, name: '南极圈' }
      ];
      for (const ci of circles) {
        const p = U.rad(ci.lat);
        // 该纬度圈在屏幕上的位置：沿地轴方向偏移 R*sin(lat)，半径为 R*cos(lat)
        const offx = ax * R * Math.sin(p);
        const offy = ay * R * Math.sin(p);
        const rr = R * Math.cos(p);
        c.save();
        c.beginPath(); c.arc(cx, cy, R, 0, U.TAU); c.clip();
        c.strokeStyle = ci.color;
        c.lineWidth = ci.w;
        c.beginPath();
        c.ellipse(cx + offx, cy + offy, rr, Math.max(1.2, rr * 0.16), angNorth + Math.PI / 2, 0, U.TAU);
        c.stroke();
        c.restore();
      }

      // 观察点纬度
      const lp = U.rad(latitude);
      const lx = cx + ax * R * Math.sin(lp);
      const ly = cy + ay * R * Math.sin(lp);
      const lrr = R * Math.cos(lp);
      c.save();
      c.beginPath(); c.arc(cx, cy, R, 0, U.TAU); c.clip();
      c.strokeStyle = accent;
      c.lineWidth = 2.4;
      c.shadowColor = accent;
      c.shadowBlur = 8;
      c.beginPath();
      c.ellipse(lx, ly, lrr, Math.max(1.6, lrr * 0.16), angNorth + Math.PI / 2, 0, U.TAU);
      c.stroke();
      c.restore();

      // 观察点
      U.dot(c, lx, ly - Math.max(1.6, lrr * 0.16), 3.4, '#ffffff');
      c.save();
      c.strokeStyle = accent; c.lineWidth = 1.4;
      c.beginPath(); c.arc(lx, ly - Math.max(1.6, lrr * 0.16), 6.5, 0, U.TAU); c.stroke();
      c.restore();

      // 直射点
      const sp = U.rad(dec);
      const sx = cx + ax * R * Math.sin(sp);
      const sy = cy + ay * R * Math.sin(sp);
      U.glowDot(c, sx + R * Math.cos(sp) * 0.0, sy, 3.2, '#ffd766', 14);
      U.line(c, cx + R * 1.1, cy - R * 1.1, cx + R * 1.1, cy + R * 1.1, 'rgba(255,210,100,.22)', 1, [2, 5]);

      // 太阳光线
      for (let i = 0; i < 5; i++) {
        const yy = cy + (i - 2) * R * 0.4;
        U.arrow(c, cx + R * 1.62, yy, cx + R * 1.10, yy, 'rgba(255,214,110,.4)', 1.1, 4.5);
      }
      if (!compact) {
        U.text(c, '阳光', cx + R * 1.38, cy - R * 1.18, { size: 9.5, align: 'center', color: 'rgba(255,214,110,.7)' });
      }

      // 纬度标注
      if (!compact) {
        const labels = [
          { lat: 0, name: '赤道', color: 'rgba(160,220,255,.85)' },
          { lat: 23.44, name: '北回归线', color: 'rgba(255,208,120,.85)' },
          { lat: -23.44, name: '南回归线', color: 'rgba(255,208,120,.85)' }
        ];
        for (const lb of labels) {
          const p = U.rad(lb.lat);
          const yy = cy + ay * R * Math.sin(p);
          const xx = cx + ax * R * Math.sin(p) - R * Math.cos(p) - 7;
          U.text(c, lb.name, Math.max(4, xx), yy, { size: 8.8, align: 'right', color: lb.color });
        }
      }

      // 直射点纬度
      const declLabel = Math.abs(dec) < 0.05 ? '0.0°（赤道）' : `${Math.abs(dec).toFixed(1)}° ${dec > 0 ? 'N' : 'S'}`;
      U.text(c, `直射点 ${declLabel}`,
        cx, cy + R + 17 * fs, {
          size: (compact ? 9.5 : 10.5), align: 'center',
          color: 'rgba(255,220,130,.9)', weight: 600
        });
    };

    /* ---- 正午影子示意（区域：x0 起宽 aw，y0 起高 ah） ---- */
    const drawShadow = (c, x0, aw, y0, ah, latitude, d) => {
      const alt = U.solarAltitude(latitude, d);
      const decl = U.declination(d);
      const sunNorth = decl > latitude;
      const side = sunNorth ? -1 : 1;   // 1=太阳在右侧(南)，-1=太阳在左侧(北)

      const groundY = y0 + ah * 0.55;
      const px = x0 + aw * 0.62;

      // 地面
      const gg = c.createLinearGradient(0, groundY, 0, groundY + ah * 0.36);
      gg.addColorStop(0, 'rgba(46,66,46,.55)');
      gg.addColorStop(1, 'rgba(16,28,22,.0)');
      c.fillStyle = gg;
      c.fillRect(x0, groundY, aw, ah * 0.36);
      U.line(c, x0, groundY, x0 + aw, groundY, 'rgba(140,180,150,.26)', 1);

      if (alt < 0.6) {
        U.text(c, '极夜：正午太阳也在地平线下', x0 + aw * 0.5, groundY - 30, {
          size: 10.5, align: 'center', color: 'rgba(150,180,230,.9)'
        });
        return;
      }

      const altRad = U.rad(alt);
      const bodyH = U.clamp(ah * 0.34, 14, 46);
      const shadowLen = bodyH / Math.tan(altRad);
      const shadowPx = Math.min(shadowLen, aw * 0.26);

      // 影子
      c.save();
      c.beginPath();
      c.moveTo(px, groundY);
      c.lineTo(px + side * shadowPx, groundY + 1.5);
      c.lineTo(px + side * shadowPx * 0.94, groundY + 5);
      c.lineTo(px + side * 3, groundY + 4);
      c.closePath();
      const shg = c.createLinearGradient(px, groundY, px + side * shadowPx, groundY);
      shg.addColorStop(0, 'rgba(6,12,10,.72)');
      shg.addColorStop(1, 'rgba(6,12,10,0)');
      c.fillStyle = shg;
      c.fill();
      c.restore();

      // 人
      const headR = Math.max(2.6, bodyH * 0.13);
      const headY = groundY - bodyH;
      c.save();
      c.strokeStyle = 'rgba(236,246,255,.95)';
      c.fillStyle = 'rgba(236,246,255,.95)';
      c.lineWidth = 1.8;
      c.lineCap = 'round';
      c.beginPath(); c.arc(px, headY, headR, 0, U.TAU); c.fill();
      c.beginPath();
      c.moveTo(px, headY + headR);
      c.lineTo(px, groundY - bodyH * 0.28);
      c.moveTo(px, groundY - bodyH * 0.28);
      c.lineTo(px - bodyH * 0.15, groundY);
      c.moveTo(px, groundY - bodyH * 0.28);
      c.lineTo(px + bodyH * 0.15, groundY);
      c.moveTo(px, groundY - bodyH * 0.58);
      c.lineTo(px - bodyH * 0.18, groundY - bodyH * 0.38);
      c.moveTo(px, groundY - bodyH * 0.58);
      c.lineTo(px + bodyH * 0.18, groundY - bodyH * 0.38);
      c.stroke();
      c.restore();

      const sunR = Math.max(5, Math.min(10, ah * 0.10));
      // 太阳：先按固定水平距离定位，再夹回本区域；用实际距离重算高度，光芒不会被裁。
      const dx0 = Math.min(aw * 0.33, 180);
      const sunPad = sunR + 10;
      const sunX = U.clamp(px + side * dx0, x0 + sunPad, x0 + aw - sunPad);
      const dx = Math.abs(sunX - px);
      const rawY = groundY - dx * Math.tan(altRad);
      const sunY = Math.max(y0 + sunR + 4, Math.min(groundY - sunR - 2, rawY));

      // 高度角弧
      c.save();
      c.strokeStyle = 'rgba(255,214,110,.3)';
      c.lineWidth = 1;
      c.setLineDash([3, 4]);
      c.beginPath();
      c.moveTo(px, groundY);
      c.lineTo(sunX, rawY);
      c.stroke();
      c.setLineDash([]);
      c.strokeStyle = 'rgba(255,214,110,.55)';
      c.lineWidth = 1.3;
      const a0 = side > 0 ? 0 : Math.PI;
      const a1 = Math.atan2(rawY - groundY, sunX - px);
      const arcR = Math.min(34, dx * 0.5);
      c.beginPath();
      c.arc(px, groundY, arcR, Math.min(a0, a1), Math.max(a0, a1));
      c.stroke();
      c.restore();

      // 太阳
      U.glowDot(c, sunX, sunY, sunR, '#ffd766', 20);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * U.TAU;
        const r1 = sunR + 3, r2 = sunR + 8;
        U.line(c, sunX + Math.cos(a) * r1, sunY + Math.sin(a) * r1,
          sunX + Math.cos(a) * r2, sunY + Math.sin(a) * r2, 'rgba(255,214,110,.4)', 1.2);
      }

      // 高度角文字
      const angMid = (a0 + a1) / 2;
      U.text(c, alt.toFixed(1) + '°', px + Math.cos(angMid) * (arcR + 12),
        groundY + Math.sin(angMid) * (arcR + 12),
        { size: 10.5, align: 'center', color: 'rgba(255,226,150,.95)', weight: 700 });

      // 影长比
      U.text(c, `影长 ≈ ${(shadowLen / bodyH).toFixed(2)} 倍身高`,
        U.clamp(px + side * shadowPx * 0.5, x0 + 56, x0 + aw - 56), groundY + 13,
        { size: 9.8, align: 'center', color: 'rgba(180,205,238,.8)' });

      // 方位
      U.text(c, sunNorth ? '正午太阳在正北 → 影子朝南' : '正午太阳在正南 → 影子朝北',
        U.clamp(px, x0 + 70, x0 + aw - 70), groundY + 26, { size: 9, align: 'center', color: 'rgba(160,185,224,.78)' });
    };

    /* ---- 交互 ---- */
    let dragging = false;
    const stage = U.stage(box, draw, {
      pointer: true,
      onPointer: (type, x, y, e, dx, dy) => {
        if (type === 'down') {
          // 命中节气标记
          const hit = hitZones.find((z) => Math.hypot(x - z.x, y - z.y) < 18);
          if (hit && hit.kind === 'key') {
            doy = KEYS[hit.i].doy;
            playing = false;
            playBtn?.classList.remove('on');
            update();
            return;
          }
          dragging = true;
        } else if (type === 'drag' && dragging) {
          // 在轨道视图区域内拖动 → 沿轨道转到对应日期
          const W = stage.width, H = stage.height;
          const narrowNow = W < 780;
          const inOrbit = narrowNow ? y < H * 0.60 : x < W * 0.52;
          if (inOrbit) {
            const cx0 = W * 0.5;
            const cy0 = narrowNow ? H * 0.285 : H * 0.50;
            const ang = Math.atan2(y - cy0, x - cx0);
            let sw = (ORBIT_START_ANGLE - ang) % U.TAU;
            if (sw < 0) sw += U.TAU;
            let d = 80 + (sw / U.TAU) * 365.24;
            while (d < 0) d += 365.24;
            while (d > 365.24) d -= 365.24;
            doy = d;
            playing = false;
            playBtn?.classList.remove('on');
            update();
          }
        } else if (type === 'up') {
          dragging = false;
        }
      }
    });

    /* ---- 控制区 ---- */
    const ctrls = U.el('div', 'controls');

    const sLat = U.slider({
      label: '观察点纬度', min: -90, max: 90, step: 1, value: lat,
      format: (v) => Math.abs(v) + '° ' + (v > 0 ? 'N' : v < 0 ? 'S' : '（赤道）'),
      accent,
      onInput: (v) => { lat = v; update(); }
    });
    const sDoy = U.slider({
      label: '日期（日序）', min: 1, max: 365, step: 1, value: doy,
      format: (v) => U.doyToDate(v),
      accent,
      onInput: (v) => { doy = v; playing = false; playBtn?.classList.remove('on'); update(); }
    });

    const keySeg = U.segmented({
      label: '快速定位', accent,
      options: KEYS.map((k) => ({ label: k.name })),
      value: 1,
      onChange: (i) => {
        doy = KEYS[i].doy;
        playing = false;
        playBtn?.classList.remove('on');
        update();
      }
    });

    const row = U.el('div', 'ctrl');
    const lb = U.el('div', 'ctrl-label', '<span>播放</span>');
    const brow = U.el('div', 'btn-row');
    const playBtn = U.el('button', 'filter-btn active', '⏸ 暂停');
    playBtn.type = 'button';
    playBtn.addEventListener('click', () => {
      playing = !playing;
      playBtn.textContent = playing ? '⏸ 暂停' : '▶ 播放';
      playBtn.classList.toggle('active', playing);
      if (!playing) update();
    });
    const resetBtn = U.el('button', 'filter-btn', '↺ 重置');
    resetBtn.type = 'button';
    resetBtn.addEventListener('click', () => {
      doy = 172; lat = 30;
      sLat.set(30); sDoy.set(172);
      playing = true; playBtn.textContent = '⏸ 暂停'; playBtn.classList.add('active');
      update();
    });
    brow.append(playBtn, resetBtn);
    row.append(lb, brow);

    ctrls.append(sDoy.el, sLat.el, keySeg.el, row);
    shell.append(ctrls);

    const ro = U.readouts([
      { key: 'date', label: '日期' },
      { key: 'decl', label: '直射点' },
      { key: 'alt', label: '正午太阳高度' },
      { key: 'day', label: '昼长' }
    ]);
    shell.append(ro.el);

    const update = () => {
      const dec = U.declination(doy);
      const alt = U.solarAltitude(lat, doy);
      const dl = U.dayLength(lat, doy);
      const kk = KEYS.find((k) => Math.abs(k.doy - doy) < 1.2);
      ro.set('date', U.doyToDate(doy) + (kk ? ' ' + kk.name : ''));
      ro.set('decl', Math.abs(dec) < 0.05 ? '0.0°（赤道）' : `${Math.abs(dec).toFixed(1)}° ${dec > 0 ? 'N' : 'S'}`);
      ro.set('alt', alt > 0 ? alt.toFixed(1) + '°' : '无（太阳未升起）');
      if (dl <= 0.01) ro.set('day', '极夜');
      else if (dl >= 23.99) ro.set('day', '极昼');
      else ro.set('day', dl.toFixed(2) + ' 小时');
      sDoy.set(Math.round(doy));
      lastShownDoy = Math.round(doy);
      keySeg.select(KEYS.findIndex((k) => k.doy === doy));
    };
    update();
    syncDate = () => {
      const rounded = Math.round(doy);
      if (rounded === lastShownDoy) return;
      lastShownDoy = rounded;
      update();
    };
    const iv = setInterval(() => {
      if (playing) update();
    }, 240);

    shell.append(U.legend([
      { label: '地轴', color: '#ffffff' },
      { label: '赤道', color: '#a0dcff' },
      { label: '回归线', color: '#ffd078' },
      { label: '极圈', color: '#8cffdc' },
      { label: '观察点纬线', color: accent }
    ]));

    return {
      destroy() { clearInterval(iv); stage.destroy(); }
    };
  };
})(window.GEO);
