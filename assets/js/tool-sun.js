/* =========================================================
   工具 · 地球运动计算器
   输入纬度与日期 → 直射点纬度 / 正午太阳高度 / 昼长 / 日出日落
   公式为教材标准式（忽略大气折射与均时差）
   ========================================================= */
(function (G) {
  'use strict';
  const U = G.util;
  const RAD = Math.PI / 180;
  const D2R = RAD;

  /* ---------- 天文计算 ---------- */
  const dayOfYear = (m, d) => {
    const cum = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
    return cum[m - 1] + d;
  };
  // 太阳赤纬 δ：以春分(第80天)、秋分(第266天)为零点，夏至/冬至取到峰值
  const declOf = (n) => 23.44 * Math.sin(Math.PI * (n - 80) / 186);
  const noonAlt = (lat, dec) => 90 - Math.abs(lat - dec);                 // 正午太阳高度
  const dayLen = (lat, dec) => {
    const c = -Math.tan(lat * D2R) * Math.tan(dec * D2R);
    if (c <= -1) return 24;      // 极昼
    if (c >= 1) return 0;        // 极夜
    return 2 * Math.acos(c) / D2R / 15;
  };
  const solarAlt = (lat, dec, hourAngle) => {
    const s = Math.sin(lat * D2R) * Math.sin(dec * D2R) +
      Math.cos(lat * D2R) * Math.cos(dec * D2R) * Math.cos(hourAngle * D2R);
    return Math.asin(Math.max(-1, Math.min(1, s))) / D2R;
  };
  const hhmm = (h) => {
    if (!isFinite(h)) return '—';
    // 先换算成整分钟再拆分，避免出现 11:60 或小时不进位
    let total = Math.round((((h % 24) + 24) % 24) * 60);
    total = ((total % 1440) + 1440) % 1440;
    const hh = Math.floor(total / 60);
    const mm = total % 60;
    return String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
  };

  const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const nToDate = (n) => {
    let rest = n, m = 1;
    while (m <= 12 && rest > MONTH_DAYS[m - 1]) { rest -= MONTH_DAYS[m - 1]; m++; }
    return { m: Math.min(m, 12), d: Math.max(1, rest) };
  };

  /* ---------- 页面 ---------- */
  G.renderSunCalc = function () {
    const sec = document.createElement('div');
    sec.className = 'wrap';

    const head = document.createElement('div');
    head.className = 'model-header';
    head.innerHTML = `
      <a class="backlink" href="#/models">${G.icon('back', 16)} 返回模型库</a>
      <h1>地球运动计算器</h1>
      <p class="subtitle">
        给定纬度与日期，直接算出这一天的太阳直射点、正午太阳高度、昼长与日出日落时刻。
        公式取自教材标准式，可与课堂练习互相验算。
      </p>`;
    sec.append(head);

    const body = document.createElement('div');
    body.className = 'sun-tool';
    body.innerHTML = `
      <div class="sun-stage">
        <div class="sun-canvas-wrap"><canvas id="sunCanvas"></canvas></div>
        <div class="sun-hint">横轴为地方时 · 纵轴为太阳高度角 · 虚线为地平线</div>
      </div>
      <div class="sun-panel">
        <div class="sun-ctrl">
          <label class="sun-label" for="sunLat">观测纬度</label>
          <div class="sun-row">
            <input type="range" id="sunLat" min="-90" max="90" step="0.1" value="23" />
            <output class="sun-out" id="sunLatOut">23°N</output>
          </div>
          <div class="sun-quick" id="sunLatQuick">
            <button type="button" data-lat="0">赤道</button>
            <button type="button" data-lat="23.5">北回归线</button>
            <button type="button" data-lat="40">40°N</button>
            <button type="button" data-lat="-23.5">南回归线</button>
          </div>
        </div>

        <div class="sun-ctrl">
          <label class="sun-label" for="sunDay">日期</label>
          <div class="sun-row">
            <input type="range" id="sunDay" min="1" max="365" step="1" value="172" />
            <output class="sun-out" id="sunDayOut">6 月 21 日</output>
          </div>
          <div class="sun-quick" id="sunDayQuick">
            <button type="button" data-day="80">春分</button>
            <button type="button" data-day="172">夏至</button>
            <button type="button" data-day="266">秋分</button>
            <button type="button" data-day="355">冬至</button>
          </div>
        </div>

        <div class="sun-readouts" id="sunReadouts"></div>
        <div class="sun-note" id="sunNote"></div>
      </div>`;
    sec.append(body);

    /* ---- 课堂例题 ---- */
    const eg = document.createElement('div');
    eg.className = 'sun-egs';
    eg.innerHTML = `
      <div class="sun-egs-head">
        <b>课堂例题</b>
        <span>点一下，参数自动跳到题目条件，答案直接看上面的读数</span>
      </div>
      <div class="sun-egs-grid">
        <button type="button" data-lat="40" data-day="172">
          <b>北京（40°N）夏至</b>
          <span>正午太阳高度是多少？</span>
        </button>
        <button type="button" data-lat="1" data-day="80">
          <b>新加坡（1°N）春分</b>
          <span>这一天昼长几小时？</span>
        </button>
        <button type="button" data-lat="53" data-day="355">
          <b>漠河（53°N）冬至</b>
          <span>昼长与正午太阳高度？</span>
        </button>
        <button type="button" data-lat="-33" data-day="355">
          <b>悉尼（33°S）冬至</b>
          <span>为什么那里正是夏天？</span>
        </button>
      </div>`;
    sec.append(eg);
    eg.querySelectorAll('button').forEach((b) => {
      b.addEventListener('click', () => {
        sLat.value = b.dataset.lat;
        sDay.value = b.dataset.day;
        lat = Number(b.dataset.lat);
        day = Number(b.dataset.day);
        draw();
        sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });

    /* ---- 读数卡 ---- */
    const items = [
      ['decl', '太阳直射点'],
      ['noon', '正午太阳高度'],
      ['span', '昼长'],
      ['rise', '日出（地方时）'],
      ['set', '日落（地方时）'],
      ['shadow', '正午影长 / 物高']
    ];
    const roEl = body.querySelector('#sunReadouts');
    const ro = {};
    items.forEach(([k, label]) => {
      const d = document.createElement('div');
      d.className = 'sun-ro';
      d.innerHTML = `<span>${label}</span><b data-k="${k}">—</b>`;
      roEl.append(d);
      ro[k] = d.querySelector('b');
    });

    const cv = body.querySelector('#sunCanvas');
    const c = cv.getContext('2d');
    const sLat = body.querySelector('#sunLat');
    const sDay = body.querySelector('#sunDay');
    const oLat = body.querySelector('#sunLatOut');
    const oDay = body.querySelector('#sunDayOut');
    const note = body.querySelector('#sunNote');

    let lat = 23, day = 172;
    let dim = { w: 0, h: 0, dpr: 1 };

    const fmtLat = (v) => {
      const a = Math.abs(v);
      const s = Number.isInteger(a) ? a : a.toFixed(1);
      return v === 0 ? '0°（赤道）' : s + '°' + (v > 0 ? 'N' : 'S');
    };

    const measure = () => {
      const wrap = cv.parentElement;
      const r = wrap.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(220, r.width), h = Math.max(220, r.height);
      if (w === dim.w && h === dim.h && dpr === dim.dpr) return false;
      dim = { w, h, dpr };
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      cv.style.width = w + 'px';
      cv.style.height = h + 'px';
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      return true;
    };

    const draw = () => {
      measure();
      const w = dim.w, h = dim.h;
      c.clearRect(0, 0, w, h);

      const dec = declOf(day);
      const dl = dayLen(lat, dec);
      const noon = noonAlt(lat, dec);

      // 绘图区
      const padL = 46, padR = 18, padT = 22, padB = 34;
      const gw = w - padL - padR, gh = h - padT - padB;
      const yMin = -30, yMax = 90;
      const X = (t) => padL + (t / 24) * gw;
      const Y = (a) => padT + (1 - (a - yMin) / (yMax - yMin)) * gh;

      // 夜色渐变底
      const g1 = c.createLinearGradient(0, padT, 0, padT + gh);
      g1.addColorStop(0, 'rgba(58,120,220,.12)');
      g1.addColorStop(0.55, 'rgba(18,40,80,.10)');
      g1.addColorStop(1, 'rgba(6,12,24,.30)');
      c.fillStyle = g1;
      c.fillRect(padL, padT, gw, gh);

      // 网格
      c.save();
      c.strokeStyle = 'rgba(148,180,255,.10)';
      c.lineWidth = 1;
      for (let a = yMin; a <= yMax; a += 30) {
        const y = Y(a);
        c.beginPath(); c.moveTo(padL, y); c.lineTo(padL + gw, y); c.stroke();
        U.text(c, a + '°', padL - 7, y, {
          size: 8, align: 'right', color: 'rgba(140,168,210,.6)', family: 'ui-monospace, monospace'
        });
      }
      for (let t = 0; t <= 24; t += 4) {
        const x = X(t);
        c.beginPath(); c.moveTo(x, padT); c.lineTo(x, padT + gh); c.stroke();
        U.text(c, t + ':00', x, padT + gh + 12, {
          size: 8, align: 'center', color: 'rgba(140,168,210,.6)', family: 'ui-monospace, monospace'
        });
      }
      c.restore();

      // 地平线
      c.save();
      c.strokeStyle = 'rgba(148,180,255,.42)';
      c.setLineDash([5, 5]);
      c.beginPath(); c.moveTo(padL, Y(0)); c.lineTo(padL + gw, Y(0)); c.stroke();
      c.restore();
      U.text(c, '地平线', padL + gw - 4, Y(0) - 9, {
        size: 8, align: 'right', color: 'rgba(148,180,255,.6)'
      });

      // 白昼填充
      const pts = [];
      for (let t = 0; t <= 24; t += 0.1) {
        const ha = 15 * (t - 12);
        pts.push([X(t), Y(solarAlt(lat, dec, ha))]);
      }
      c.save();
      c.beginPath();
      c.moveTo(pts[0][0], Y(0));
      pts.forEach(([x, y]) => c.lineTo(x, y));
      c.lineTo(pts[pts.length - 1][0], Y(0));
      c.closePath();
      const g2 = c.createLinearGradient(0, Y(90), 0, Y(0));
      g2.addColorStop(0, 'rgba(240,168,50,.34)');
      g2.addColorStop(1, 'rgba(240,168,50,.02)');
      c.fillStyle = g2;
      c.fill();
      c.restore();

      // 高度曲线
      c.save();
      c.strokeStyle = '#f0b03a';
      c.lineWidth = 2.2;
      c.lineJoin = 'round';
      c.beginPath();
      pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.stroke();
      c.restore();

      // 正午与日出日落
      const drawMark = (t, label, color) => {
        if (!isFinite(t) || t < 0 || t > 24) return;
        const x = X(t);
        c.save();
        c.strokeStyle = color;
        c.globalAlpha = 0.5;
        c.setLineDash([3, 4]);
        c.beginPath(); c.moveTo(x, padT); c.lineTo(x, padT + gh); c.stroke();
        c.restore();
        U.text(c, label, x, padT - 8, { size: 8, align: 'center', color });
      };
      if (dl > 0 && dl < 24) {
        const rise = 12 - dl / 2, set = 12 + dl / 2;
        drawMark(rise, hhmm(rise), 'rgba(160,200,255,.85)');
        drawMark(set, hhmm(set), 'rgba(160,200,255,.85)');
      }
      if (noon > 0) {
        U.dot(c, X(12), Y(noon), 4, '#ffd27a');
        U.text(c, `${noon.toFixed(1)}°`, X(12), Y(noon) - 12, {
          size: 9, align: 'center', color: '#ffd27a', weight: 700, family: 'ui-monospace, monospace'
        });
      }

      // 标题
      U.text(c, '这一天太阳高度的变化', padL, padT - 12, {
        size: 10, color: 'rgba(220,234,252,.95)', weight: 700
      });

      // ---- 读数 ----
      const dd = nToDate(day);
      oLat.textContent = fmtLat(lat);
      oDay.textContent = `${dd.m} 月 ${dd.d} 日`;

      const declTxt = Math.abs(dec) < 0.15 ? '0°（赤道）'
        : Math.abs(Math.abs(dec) - 23.44) < 0.3 ? (dec > 0 ? '23.4°N（北回归线）' : '23.4°S（南回归线）')
        : Math.abs(dec).toFixed(1) + '°' + (dec > 0 ? 'N' : 'S');
      ro.decl.textContent = declTxt;

      if (noon > 0) {
        ro.noon.textContent = noon.toFixed(1) + '°';
        ro.shadow.textContent = (1 / Math.tan(noon * D2R)).toFixed(2) + ' 倍';
      } else if (noon === 0) {
        ro.noon.textContent = '0°（恰好擦地平线）';
        ro.shadow.textContent = '极长';
      } else {
        ro.noon.textContent = '太阳不出地平线';
        ro.shadow.textContent = '—';
      }

      if (dl >= 23.99) {
        ro.span.textContent = '极昼（24 小时）';
        ro.rise.textContent = '—'; ro.set.textContent = '—';
      } else if (dl <= 0.01) {
        ro.span.textContent = '极夜（0 小时）';
        ro.rise.textContent = '—'; ro.set.textContent = '—';
      } else {
        const totMin = Math.round(dl * 60);
        const hh = Math.floor(totMin / 60), mm = totMin % 60;
        ro.span.textContent = `${hh} 小时 ${String(mm).padStart(2, '0')} 分`;
        ro.rise.textContent = hhmm(12 - dl / 2);
        ro.set.textContent = hhmm(12 + dl / 2);
      }

      // 结论
      let txt;
      if (dl >= 23.99) {
        txt = `这里是极昼：太阳整天不落，午夜高度角仍有 ${((lat >= 0) === (dec >= 0) ? (lat * (lat >= 0 ? 1 : -1) + dec - 90) : 0).toFixed(1)}°。`;
        txt = '这里是极昼：太阳一整天都不落下，午夜也能看见太阳。';
      } else if (dl <= 0.01) {
        txt = '这里是极夜：太阳一整天都不升起，正午也只是灰蒙蒙的一线天光。';
      } else if (Math.abs(noon - 90) < 0.3) {
        txt = `太阳正当头：这天正午太阳直射本纬度，物体没有影子。`;
      } else if (Math.abs(lat - dec) < 0.3 && Math.abs(lat) < 23.6) {
        txt = `正午太阳直射观测点，高度角 ${noon.toFixed(1)}°，这天影长为 0。`;
      } else {
        const side = lat > dec ? '正南' : '正北';
        txt = `正午太阳位于${side}方，高度角 ${noon.toFixed(1)}°；昼长 ${dl.toFixed(2)} 小时，${lat >= 0 ? '北' : '南'}半球此时${dl > 12 ? '昼长夜短' : dl < 12 ? '昼短夜长' : '昼夜等长'}。`;
      }
      note.textContent = txt;
    };

    const onLat = () => { lat = Number(sLat.value); draw(); };
    const onDay = () => { day = Number(sDay.value); draw(); };
    sLat.addEventListener('input', onLat);
    sDay.addEventListener('input', onDay);

    body.querySelectorAll('#sunLatQuick button').forEach((b) => {
      b.addEventListener('click', () => {
        sLat.value = b.dataset.lat;
        onLat();
      });
    });
    body.querySelectorAll('#sunDayQuick button').forEach((b) => {
      b.addEventListener('click', () => {
        sDay.value = b.dataset.day;
        onDay();
      });
    });

    let rt = 0;
    const onResize = () => { clearTimeout(rt); rt = setTimeout(draw, 120); };
    window.addEventListener('resize', onResize);

    requestAnimationFrame(() => { draw(); });

    const wrap = document.createElement('div');
    wrap.append(sec);

    const foot = document.createElement('div');
    foot.className = 'model-note';
    foot.style.margin = '26px auto 0';
    foot.style.maxWidth = '980px';
    foot.textContent = '公式：太阳赤纬 δ = 23.44° × sin[360°/365 × (N − 81)]；正午太阳高度 H = 90° − |φ − δ|；' +
      '昼长由 cos ω₀ = −tan φ · tan δ 求得。忽略大气折射与均时差，结果与教材例题一致，但与气象台时刻可能相差几分钟。';
    sec.append(foot);

    wrap._cleanup = () => {
      window.removeEventListener('resize', onResize);
      clearTimeout(rt);
    };
    return wrap;
  };
})(window.GEO);
