/* =========================================================
   地理科创节 · 站点框架
   哈希路由 / 首页渲染 / 星空背景 / 导航
   ========================================================= */
(function (G) {
  'use strict';
  const U = G.util;

  const app = document.getElementById('app');
  const topbar = document.getElementById('topbar');
  const navToggle = document.getElementById('navToggle');
  const toastEl = document.getElementById('toast');

  let activeModel = null;   // 当前挂载的模型实例

  /* ---------------- 图标库（内联 SVG，无外部依赖） ---------------- */
  const icon = (name, size = 24) => {
    const paths = {
      orbit: '<circle cx="12" cy="12" r="3.2"/><circle cx="12" cy="12" r="9.5" opacity=".35"/><ellipse cx="12" cy="12" rx="11" ry="4.6" opacity=".85" transform="rotate(-24 12 12)"/>',
      wind: '<path d="M3 8h10a3 3 0 1 0-3-3"/><path d="M3 12h14a3 3 0 1 1-3 3"/><path d="M3 16h7a2.5 2.5 0 1 1-2.5 2.5"/>',
      mountain: '<path d="M2 19h20L14 7l-4 6-2-3z"/><circle cx="17.5" cy="6.5" r="1.6"/>',
      grid: '<rect x="3" y="3" width="7.5" height="7.5" rx="1.4"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.4"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.4"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.4" opacity=".4"/>',
      sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2v2.6M12 19.4V22M2 12h2.6M19.4 12H22M4.9 4.9l1.9 1.9M17.2 17.2l1.9 1.9M19.1 4.9l-1.9 1.9M6.8 17.2l-1.9 1.9"/>',
      earth: '<circle cx="12" cy="12" r="9.2" opacity=".4"/><path d="M3.4 10.5c2.6.6 4-.8 6.1-.4 2.3.4 2 2.6 3.6 3.3 1.8.8 3.6-.4 5.1.6"/><path d="M8.6 3.6c-.5 2 .8 2.8 1.7 3.4 1 .6 1.1 2 .2 2.7"/>',
      layers: '<path d="M12 3l9 4.8-9 4.8-9-4.8z"/><path d="M3 12.2l9 4.8 9-4.8" opacity=".6"/><path d="M3 16.6l9 4.8 9-4.8" opacity=".32"/>',
      wave: '<path d="M2 9c2.5-2.4 5-2.4 7.5 0s5 2.4 7.5 0 5-2.4 5 0"/><path d="M2 15c2.5-2.4 5-2.4 7.5 0s5 2.4 7.5 0 5-2.4 5 0" opacity=".45"/>',
      contour: '<path d="M4 18c2-6 5-9 8-9s6 3 8 9" opacity=".4"/><path d="M7 18c1.6-4.2 3.6-6.3 5-6.3s3.4 2.1 5 6.3" opacity=".65"/><path d="M10 18c.8-2.4 1.9-3.6 2-3.6s1.2 1.2 2 3.6"/>',
      karst: '<path d="M2 20h4.5c0-4 1.2-6 3-6s3 2 3 6H21"/><path d="M12.5 14c2.4-1 3.4-3.4 3-6.4-.3-2.6-1.6-4.6-3.2-4.6-1.7 0-3 2-3 4.4" opacity=".55"/><circle cx="7.5" cy="9" r="1.2" opacity=".7"/>',
      rock: '<path d="M12 2.8l7.6 4.4v8.8L12 20.4 4.4 16V7.2z" opacity=".35"/><path d="M12 8.2l3.6 2v4L12 16.2l-3.6-2v-4z"/>',
      pin: '<path d="M12 21s7-6.3 7-11a7 7 0 1 0-14 0c0 4.7 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/>',
      globe: '<circle cx="12" cy="12" r="9.2"/><ellipse cx="12" cy="12" rx="4" ry="9.2" opacity=".5"/><path d="M2.8 12h18.4M4.6 6.6h14.8M4.6 17.4h14.8" opacity=".45"/>',
      arrow: '<path d="M5 12h13M13 6l6 6-6 6"/>',
      back: '<path d="M19 12H6M11 18l-6-6 6-6"/>',
      bulb: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.5.4.8 1 .8 1.6v.5h5.4v-.5c0-.6.3-1.2.8-1.6A6 6 0 0 0 12 3z"/>',
      clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>'
    };
    return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor"
      stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${paths[name] || paths.globe}</svg>`;
  };
  G.icon = icon;

  /* ---------------- Toast ---------------- */
  let toastTimer = 0;
  const toast = (msg, ms = 2200) => {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), ms);
  };
  G.toast = toast;

  /* ---------------- 滚动顶栏 ---------------- */
  const onScroll = () => topbar.classList.toggle('scrolled', window.scrollY > 12);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---------------- 移动端菜单 ---------------- */
  navToggle.addEventListener('click', () => {
    const open = navToggle.getAttribute('aria-expanded') !== 'true';
    navToggle.setAttribute('aria-expanded', String(open));
    document.querySelector('.topnav').classList.toggle('open', open);
  });

  /* ---------------- 星空背景 ---------------- */
  (function stars() {
    const cv = document.getElementById('bg-stars');
    const ctx = cv.getContext('2d');
    let w = 0, h = 0, dpr = 1;
    let dots = [], shoot = null, raf = 0;

    const build = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth; h = window.innerHeight;
      cv.width = w * dpr; cv.height = h * dpr;
      cv.style.width = w + 'px'; cv.style.height = h + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.min(220, Math.round((w * h) / 9000));
      const rnd = U.seedRandom(77);
      dots = [];
      for (let i = 0; i < n; i++) {
        dots.push({
          x: rnd() * w, y: rnd() * h,
          r: 0.4 + rnd() * 1.2,
          a: 0.15 + rnd() * 0.55,
          sp: 0.3 + rnd() * 1.4,
          ph: rnd() * U.TAU,
          hue: rnd() > 0.82 ? '#9ad8ff' : (rnd() > 0.6 ? '#ffe6b8' : '#ffffff')
        });
      }
    };

    const frame = (t) => {
      ctx.clearRect(0, 0, w, h);
      for (const d of dots) {
        const tw = 0.55 + 0.45 * Math.sin(t * 0.0012 * d.sp + d.ph);
        ctx.globalAlpha = d.a * tw;
        ctx.fillStyle = d.hue;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, U.TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // 偶尔的流星
      if (!shoot && Math.random() < 0.0035) {
        shoot = { x: Math.random() * w * 0.8, y: Math.random() * h * 0.4, vx: 5 + Math.random() * 4, vy: 2.4 + Math.random() * 1.6, life: 1 };
      }
      if (shoot) {
        const g = ctx.createLinearGradient(shoot.x, shoot.y, shoot.x - shoot.vx * 14, shoot.y - shoot.vy * 14);
        g.addColorStop(0, `rgba(190,235,255,${0.85 * shoot.life})`);
        g.addColorStop(1, 'rgba(190,235,255,0)');
        ctx.strokeStyle = g;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(shoot.x, shoot.y);
        ctx.lineTo(shoot.x - shoot.vx * 14, shoot.y - shoot.vy * 14);
        ctx.stroke();
        shoot.x += shoot.vx; shoot.y += shoot.vy; shoot.life -= 0.012;
        if (shoot.life <= 0 || shoot.x > w + 60 || shoot.y > h + 60) shoot = null;
      }
      raf = requestAnimationFrame(frame);
    };

    let rt = 0;
    window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(build, 160); });
    build();
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) raf = requestAnimationFrame(frame);
    else {
      // 静态星空
      frame(0); cancelAnimationFrame(raf);
    }
  })();

  /* ---------------- 卡片 ---------------- */
  const card = (m, idx) => {
    const cat = G.categories.find((c) => c.key === m.cat) || G.categories[0];
    const a = document.createElement('a');
    a.className = 'card';
    a.href = `#/model/${m.id}`;
    a.style.setProperty('--accent', m.accent);
    a.innerHTML = `
      <div class="card-thumb">
        <img src="${(window.__THUMBS__ && window.__THUMBS__[m.id]) || `assets/img/thumbs/${m.id}.jpg`}" alt="${m.title} 预览" loading="lazy" decoding="async" />
        ${m.kind ? `<span class="thumb-kind">${m.kind}</span>` : ''}
      </div>
      <div class="card-top">
        <span class="card-icon">${icon(cat.icon, 24)}</span>
        <span class="card-time">${String((idx ?? 0) + 1).padStart(2, '0')} · ${m.minutes} 分钟</span>
      </div>
      <div class="card-meta">
        <span class="tag">${m.tag}</span>
        ${m.chapter ? `<span class="card-chapter">${m.chapter}</span>` : ''}
      </div>
      <h3>${m.title}</h3>
      <p>${m.desc}</p>
      <span class="card-foot">开始探究 ${icon('arrow', 15)}</span>`;
    a.addEventListener('pointermove', (e) => {
      const r = a.getBoundingClientRect();
      a.style.setProperty('--mx', `${e.clientX - r.left}px`);
      a.style.setProperty('--my', `${e.clientY - r.top}px`);
    });
    return a;
  };

  /* ---------------- 页面：首页 ---------------- */
  const renderHome = () => {
    const sec = document.createElement('div');
    sec.className = 'wrap';
    const modelCount = G.models.length;
    const catCount = G.categories.length;

    sec.innerHTML = `
      <section class="hero">
        <p class="hero-eyebrow">
          <span class="eyebrow-dot"></span><span>${G.site.school}<span class="eyebrow-sub">（中山市外国语学校）</span> · ${G.site.year} 地理科创节</span>
        </p>
        <span class="hero-badge">AI赋能 · 地理科技创新与创意模型制作</span>
        <h1>把地理原理<br class="br-sm" /><span class="grad">变成可以动手的模型</span></h1>
        <p class="lead">
          ${modelCount} 个可交互的地理探究模型，覆盖地球运动、大气与水、地貌与岩石圈、人文与地理技术。
          拖一拖、拉一拉，抽象的地理规律会自己"动"起来。
        </p>
        <div class="meta">
          <span class="chip">适用 <b>高一 · 高二</b></span>
          <span class="chip"><b>${catCount}</b> 大知识板块</span>
          <span class="chip"><b>${modelCount}</b> 个交互模型</span>
          <span class="chip"><b>1</b> 个计算工具</span>
          <span class="chip">手机 / 平板 / 电脑通用</span>
        </div>
        <div class="hero-cta">
          <a class="btn btn-primary" href="#/models">进入模型库 ${icon('arrow', 17)}</a>
          <a class="btn btn-ghost" href="#/model/seasons">先看一个例子</a>
          <a class="btn btn-ghost" href="#/tool/sun">${icon('sun', 16)} 算一算太阳高度</a>
        </div>
        <div class="stats">
          <div class="stat"><b>${modelCount}</b><span>交互模型</span></div>
          <div class="stat"><b>${catCount}</b><span>知识板块</span></div>
          <div class="stat"><b>1</b><span>计算工具</span></div>
          <div class="stat"><b>0</b><span>第三方依赖</span></div>
          <div class="stat"><b>100%</b><span>可离线运行</span></div>
        </div>

        <div class="credit" aria-label="作品署名">
          <button class="credit-school" type="button" data-profile="school" aria-label="查看学校信息">
            <span class="credit-emblem" aria-hidden="true">榄</span>
            <div class="credit-school-text">
              <b>${G.site.school}</b>
              <small>（中山市外国语学校）</small>
            </div>
            <span class="credit-more" aria-hidden="true">›</span>
          </button>
          <i class="credit-rule" aria-hidden="true"></i>
          <div class="credit-people">
            <button class="person dev" type="button" data-profile="dev" aria-label="查看开发者信息">
              <span class="role">网站开发者</span>
              <b>${G.site.developer}</b>
              <small>${G.site.developerClass}</small>
            </button>
            <button class="person" type="button" data-profile="teacher" aria-label="查看指导教师信息">
              <span class="role">指导教师</span>
              <b>${G.site.teacher}</b>
              <small>地理备课组</small>
            </button>
            <button class="person" type="button" data-profile="ai" aria-label="查看 AI 协作信息">
              <span class="role">AI 协作</span>
              <b>${G.site.assistant}</b>
              <small>编程与调试</small>
            </button>
          </div>
        </div>
        <p class="credit-hint">点击署名卡可查看详细信息</p>
      </section>
    `;

    // 按板块分区
    G.categories.forEach((c) => {
      const head = document.createElement('div');
      head.className = 'section-head';
      head.innerHTML = `
        <h2><span class="dot" style="color:${c.color};background:${c.color}"></span>${c.name}
          <span style="font-size:13px;color:var(--text-3);font-weight:400;letter-spacing:.1em">${c.en}</span>
        </h2>
        <p class="sub">${c.desc}</p>`;
      sec.append(head);

      const grid = document.createElement('div');
      grid.className = 'grid';
      G.modelsByCat(c.key).forEach((m, i) => grid.append(card(m, i)));
      sec.append(grid);
    });

    return sec;
  };

  /* ---------------- 页面：模型库 ---------------- */
  const renderModels = () => {
    const sec = document.createElement('div');
    sec.className = 'wrap';
    const head = document.createElement('div');
    head.className = 'model-header';
    head.innerHTML = `
      <a class="backlink" href="#/">${icon('back', 16)} 返回首页</a>
      <h1>全部交互模型</h1>
      <p class="subtitle">按板块筛选、按关键词搜索，或直接打开任意一个模型开始探究。搜索框里输入「洋流」「昼夜」「权重」都能命中。</p>
      <div class="lib-tools">
        <a class="btn btn-ghost btn-sm" href="#/tool/sun">${G.icon('sun', 16)} 地球运动计算器</a>
        <span class="lib-tools-note">输入纬度与日期，直接算出正午太阳高度与昼长</span>
      </div>`;
    sec.append(head);

    // 搜索栏 + 结果计数
    const bar = document.createElement('div');
    bar.className = 'lib-bar';
    bar.innerHTML = `
      <label class="lib-search">
        <span class="lib-search-ico">${icon('globe', 16)}</span>
        <input type="search" id="libSearch" placeholder="搜索模型、知识点或教材章节…" autocomplete="off" spellcheck="false" />
        <button class="lib-clear" type="button" aria-label="清空搜索" hidden>×</button>
      </label>
      <span class="lib-count" id="libCount"></span>`;
    sec.append(bar);

    const filters = document.createElement('div');
    filters.className = 'filters';
    const grid = document.createElement('div');
    grid.className = 'grid';

    let curCat = 'all';
    let keyword = '';

    const allCats = [{ key: 'all', name: '全部', color: '#22d3ee' }].concat(G.categories);

    const match = (m) => {
      if (curCat !== 'all' && m.cat !== curCat) return false;
      const kw = keyword.trim().toLowerCase();
      if (!kw) return true;
      const hay = [m.title, m.subtitle, m.desc, m.tag, m.kind, m.chapter, m.insight]
        .filter(Boolean).join(' ').toLowerCase();
      return kw.split(/\s+/).every((w) => hay.indexOf(w) >= 0);
    };

    const render = () => {
      const list = G.models.filter(match);
      grid.innerHTML = '';
      list.forEach((m, i) => grid.append(card(m, i)));
      const cnt = bar.querySelector('#libCount');
      if (cnt) {
        cnt.textContent = (curCat === 'all' && !keyword.trim())
          ? `共 ${list.length} 个模型`
          : `筛出 ${list.length} / ${G.models.length} 个`;
      }
      if (!list.length) {
        grid.innerHTML = `
          <div class="lib-empty">
            <b>没有匹配的模型</b>
            <p>换个词试试，例如「环流」「等高线」「区位」「必修一」；也可以点上面的「全部」看所有模型。</p>
          </div>`;
      }
    };

    allCats.forEach((c, i) => {
      const b = document.createElement('button');
      b.className = 'filter-btn' + (i === 0 ? ' active' : '');
      b.type = 'button';
      b.textContent = c.key === 'all' ? `全部 ${G.models.length}` : `${c.name} ${G.modelsByCat(c.key).length}`;
      b.addEventListener('click', () => {
        filters.querySelectorAll('.filter-btn').forEach((x) => x.classList.remove('active'));
        b.classList.add('active');
        curCat = c.key;
        render();
      });
      filters.append(b);
    });

    // 搜索交互
    const input = bar.querySelector('#libSearch');
    const clearBtn = bar.querySelector('.lib-clear');
    const syncClear = () => { if (clearBtn) clearBtn.hidden = !input.value; };
    input.addEventListener('input', () => { keyword = input.value; syncClear(); render(); });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { input.value = ''; keyword = ''; syncClear(); render(); input.blur(); }
    });
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        input.value = ''; keyword = ''; syncClear(); render(); input.focus();
      });
    }

    render();
    sec.append(filters, grid);
    return sec;
  };

  /* ---------------- 页面：素材与工具 ---------------- */
  const renderCredits = () => {
    const sec = document.createElement('div');
    sec.className = 'wrap';
    sec.innerHTML = `
      <div class="cr-hero">
        <span class="cr-kicker">CREDITS · TOOLCHAIN</span>
        <h1 class="cr-title">素材来源与<em>工具链</em></h1>
        <p class="cr-sub">
          这个平台没有使用任何框架、CDN 或第三方运行时。下面列出全部外部素材的出处与许可、
          各项技术的实现方式，以及开发过程中 AI 工具参与的具体环节。
        </p>
        <div class="cr-metrics">
          <div class="cr-metric"><b>0</b><span>运行时依赖</span></div>
          <div class="cr-metric"><b>${G.models.length}</b><span>交互模型</span></div>
          <div class="cr-metric"><b>3</b><span>外部素材来源</span></div>
          <div class="cr-metric"><b>100%</b><span>离线可用</span></div>
        </div>
      </div>

      <section class="cr-section">
        <div class="cr-section-head">
          <span class="cr-num">01</span>
          <h2>数据与素材</h2>
          <span class="cr-note">全部为可商用/公有领域素材</span>
        </div>
        <table class="cr-table">
          <thead>
            <tr><th>素材</th><th>来源</th><th>许可</th><th>用于</th></tr>
          </thead>
          <tbody>
            <tr>
              <td>地球地表贴图</td>
              <td>NASA Blue Marble<br><a href="https://visibleearth.nasa.gov/" target="_blank" rel="noopener">visibleearth.nasa.gov</a>（经 three.js 示例整理为等经纬投影）</td>
              <td><span class="cr-lic pd">公有领域</span></td>
              <td>三圈环流、地球公转、圈层外壳</td>
            </tr>
            <tr>
              <td>行星表面贴图</td>
              <td>Solar System Scope<br><a href="https://www.solarsystemscope.com/textures/" target="_blank" rel="noopener">solarsystemscope.com/textures</a></td>
              <td><span class="cr-lic cc">CC BY 4.0</span></td>
              <td>太阳系（太阳与八大行星）</td>
            </tr>
            <tr>
              <td>大陆海岸线</td>
              <td>Natural Earth 1:110m 陆地面<br><a href="https://www.naturalearthdata.com/" target="_blank" rel="noopener">naturalearthdata.com</a></td>
              <td><span class="cr-lic pd">公有领域</span></td>
              <td>圈层外壳、地球渲染</td>
            </tr>
            <tr>
              <td>图标</td>
              <td>手绘 SVG 路径，内联于页面</td>
              <td><span class="cr-lic own">本项目原创</span></td>
              <td>全站导航与卡片</td>
            </tr>
            <tr>
              <td>其余全部图形</td>
              <td>Canvas 2D 实时绘制</td>
              <td><span class="cr-lic own">本项目原创</span></td>
              <td>13 个模型、背景星空、HUD</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section class="cr-section">
        <div class="cr-section-head">
          <span class="cr-num">02</span>
          <h2>技术实现</h2>
          <span class="cr-note">原生 Canvas 2D，逐项自研</span>
        </div>
        <div class="cr-grid">
          <div class="cr-card">
            <h3><span class="cr-dot"></span>3D 渲染内核</h3>
            <p>自写透视投影与球坐标轨道相机，包含背面剔除、画家算法深度排序与朗伯光照。
               所有几何体（圆柱、圆锥、箭头、球、地形网格）都参与同一套排序。</p>
          </div>
          <div class="cr-card">
            <h3><span class="cr-dot"></span>写实地球</h3>
            <p>把等经纬贴图烘焙成 1536×768 图像，按当前俯仰角预计算
               「屏幕像素 → 球面经纬 + 光照」查找表；每帧只做贴图采样，60 FPS。</p>
          </div>
          <div class="cr-card">
            <h3><span class="cr-dot"></span>云层与风带</h3>
            <p>云用各向异性噪声生成，按纬度带给出相反的漂移方向，
               使相邻云带反向移动——风带边界因此肉眼可见。</p>
          </div>
          <div class="cr-card">
            <h3><span class="cr-dot"></span>三维地形</h3>
            <p>高斯山峰叠加分形噪声生成高程场，用 marching squares
               提取等值线并直接贴在地表网格上；拖动山峰时同步重算。</p>
          </div>
          <div class="cr-card">
            <h3><span class="cr-dot"></span>统一的交互层</h3>
            <p>指针事件统一封装，兼容鼠标、触摸与不支持 PointerEvent 的内置浏览器；
               滑块支持 ± 精调与 Shift 微调。</p>
          </div>
          <div class="cr-card">
            <h3><span class="cr-dot"></span>氛围层</h3>
            <p>首页地球由同一套「查找表渲染」实时绘制，页面上方叠加动态星空与星云；
               两者都在后台自动降帧，低端设备与"减少动态效果"模式下只渲染一帧。</p>
          </div>
          <div class="cr-card">
            <h3><span class="cr-dot"></span>部署方式</h3>
            <p>纯静态文件，托管于 GitHub Pages；另提供单文件版本，
               把 CSS、JS 与贴图全部内联，可离线双击运行。</p>
          </div>
        </div>
      </section>

      <section class="cr-section">
        <div class="cr-section-head">
          <span class="cr-num">03</span>
          <h2>工具与协作</h2>
          <span class="cr-note">哪些由人完成，哪些由 AI 协助</span>
        </div>
        <div class="cr-grid">
          <div class="cr-card">
            <h3><span class="cr-dot"></span>开发环境</h3>
            <ul>
              <li>浏览器：Chrome / Edge（桌面与移动）</li>
              <li>编辑器：以自然语言描述需求生成代码</li>
              <li>验证：无头浏览器自动截图 + 逐页回归</li>
            </ul>
          </div>
          <div class="cr-card">
            <h3><span class="cr-dot"></span>AI 协作</h3>
            <ul>
              <li><b>DeepSeek</b>：代码生成、问题排查、配色与文案建议</li>
              <li>提交前由作者逐条核对学科表述</li>
              <li>AI 产出的内容不直接采纳，均经人工验收</li>
            </ul>
          </div>
          <div class="cr-card">
            <h3><span class="cr-dot"></span>作者负责</h3>
            <ul>
              <li>13 个模型的知识点梳理与教学逻辑</li>
              <li>每个模型交互方式的选择</li>
              <li>地理原理与数值的准确性审核</li>
              <li>多设备实测与问题记录</li>
            </ul>
          </div>
        </div>
      </section>

      <section class="cr-section">
        <div class="cr-section-head">
          <span class="cr-num">04</span>
          <h2>版本记录</h2>
          <span class="cr-note">从骨架到写实</span>
        </div>
        <div class="cr-timeline">
          <div class="cr-tl-item done">
            <span class="cr-tl-ver">v0.1</span><b>平台骨架</b>
            <p>路由、首页、13 个模型空壳与统一交互框架。</p>
          </div>
          <div class="cr-tl-item done">
            <span class="cr-tl-ver">v1.0</span><b>13 个交互模型完成</b>
            <p>全部模型可运行，无第三方依赖，可离线打开。</p>
          </div>
          <div class="cr-tl-item done">
            <span class="cr-tl-ver">v1.2</span><b>署名与上线</b>
            <p>新增作品署名、创作团队页，部署至 GitHub Pages。</p>
          </div>
          <div class="cr-tl-item done">
            <span class="cr-tl-ver">v1.4</span><b>3D 化</b>
            <p>自研 3D 内核；三圈环流、等高线地形、地球圈层改为三维。</p>
          </div>
          <div class="cr-tl-item done">
            <span class="cr-tl-ver">v1.6</span><b>写实化</b>
            <p>接入卫星地球贴图、真实行星贴图、动态云层与地震波剖面。</p>
          </div>
          <div class="cr-tl-item done">
            <span class="cr-tl-ver">v1.8</span><b>美术重制</b>
            <p>喀斯特改为地质剖面风格，圈层结构加入速度曲线与深度探针。</p>
          </div>
        </div>
      </section>

      <div class="cr-foot">
        <b>使用说明：</b>本平台为教学演示作品，模型中的尺度、比例与速度为示意性简化，
        不作为精确测量依据。外部素材均标注来源与许可；如用于公开发布，请保留本页的署名信息。
      </div>
    `;
    return sec;
  };

  /* ---------------- 页面：关于 ---------------- */
  const renderAbout = () => {
    const sec = document.createElement('div');
    sec.className = 'wrap';
    sec.innerHTML = `
      <div class="model-header">
        <a class="backlink" href="#/">${icon('back', 16)} 返回首页</a>
        <h1>关于这个平台</h1>
        <p class="subtitle">${G.site.subtitle}</p>
      </div>
      <div class="prose">
        <h2>它是什么</h2>
        <p>
          这是一套面向高中地理教学的<strong>可交互式学习平台</strong>。每一个模型都对应课程标准中的一个核心概念，
          并且把"只能看图记忆"的知识点，改造成"可以拖动参数、立刻看到结果"的模拟实验。
        </p>
        <p>
          平台完全在浏览器中运行，<strong>不需要安装、不需要注册、不需要联网</strong>。
          所有交互图形均由 Canvas 实时绘制，不依赖任何第三方库或在线接口；只有地球与行星表面用了开放许可的贴图（见下方「素材来源」），
          并且已全部内置进离线包，因此即使校园网络不稳定也能正常打开。
        </p>

        <div class="info-grid">
          <div class="info-box">
            <h4>技术实现</h4>
            <p>原生 HTML / CSS / JavaScript，Canvas 2D 绘制，哈希路由，零依赖。</p>
          </div>
          <div class="info-box">
            <h4>适配范围</h4>
            <p>响应式布局，支持手机、平板、教室一体机与电脑浏览器。</p>
          </div>
          <div class="info-box">
            <h4>知识覆盖</h4>
            <p>地球运动、圈层结构、大气环流、洋流、等高线、喀斯特、岩石循环、区位与 GIS。</p>
          </div>
          <div class="info-box">
            <h4>使用建议</h4>
            <p>课堂演示时全屏打开；学生自学时按"说明 → 动手 → 读结论"三步走。</p>
          </div>
        </div>

        <h2>怎么用</h2>
        <ul>
          <li>首页按四大板块浏览，点击任意卡片进入模型页。</li>
          <li>每个模型页底部都有<strong>参数控制区</strong>：拖动滑块、切换按钮，画面会实时响应。</li>
          <li>画布本身也支持操作：<span class="kbd">拖动</span> 旋转视角，<span class="kbd">点击</span> 选取对象。</li>
          <li>右侧数据区会同步显示当前的计算结果，可以作为课堂记录使用。</li>
          <li>页面底部提供<strong>知识点总结</strong>，把操作过程收束回地理原理。</li>
        </ul>

        <h2>设计意图</h2>
        <p>
          地理是一门"讲空间与过程"的学科，但黑板上很难表现"空气如何流动""等高线如何生成""岩石如何循环"。
          这套平台试图用最小的技术复杂度，换取最大的直观性：
          <strong>把过程拆成参数，把参数交给学生</strong>。
        </p>
        <p>
          例如在"等高线与地形"中，学生拖动山峰高度，等高线会实时重算——
          疏密与坡度的关系不再需要老师反复强调，而是自己看出来的。
          在"区位因素分析"中，改变任何一个权重，最优区位都会移动，
          学生自然理解"区位是权衡的结果，而不是背下来的结论"。
        </p>

        <h2>目录结构</h2>
        <p>目录很浅，没有构建步骤，便于迁移与二次修改：</p>
        <ul>
          <li><code>index.html</code> — 唯一入口页面</li>
          <li><code>assets/css/</code> — 全部样式（主样式、特效、组件分文件）</li>
          <li><code>assets/js/data.js</code> — 模型清单与文案（改动这里即可增删模型）</li>
          <li><code>assets/js/lib.js</code> — 公共工具：画布、数学、噪声、UI 组件</li>
          <li><code>assets/js/models/*.js</code> — 每个模型一个文件，彼此独立</li>
        </ul>

        <h2>创作团队</h2>
        <div class="team">
          <div class="team-card lead">
            <span class="team-role">网站开发者 · 设计与实现</span>
            <b>${G.site.developer}</b>
            <span class="team-meta">${G.site.school} ${G.site.developerClass}</span>
            <p>负责全部 13 个模型的知识点梳理、交互设计与学科内容校对，并完成页面搭建、
              多设备测试与作品说明撰写。</p>
          </div>
          <div class="team-card">
            <span class="team-role">指导教师</span>
            <b>${G.site.teacher}</b>
            <span class="team-meta">地理备课组</span>
            <p>把关地理原理的科学性与表述准确性，指导选题方向与教学适用性。</p>
          </div>
          <div class="team-card">
            <span class="team-role">AI 协作</span>
            <b>${G.site.assistant}</b>
            <span class="team-meta">${G.site.assistantNote}</span>
            <p>参与代码生成与调试、配色与文案建议。所有学科内容均经开发者逐条核对后采用。</p>
          </div>
        </div>

        <h2>素材来源</h2>
        <p style="margin-bottom:14px">完整的素材清单、许可、技术栈与版本记录，见 <a href="#/credits" style="color:#7dd3fc">素材与工具</a> 页面。</p>
        <ul>
          <li><strong>地球地表贴图</strong>：NASA Blue Marble（公有领域），经 three.js 示例项目整理为等经纬投影</li>
          <li><strong>行星贴图</strong>：Solar System Scope（<a href="https://www.solarsystemscope.com/textures/" target="_blank" rel="noopener" style="color:#7dd3fc">solarsystemscope.com</a>，CC BY 4.0）</li>
          <li><strong>大陆海岸线</strong>：Natural Earth 1:110m 陆地面数据（公有领域）</li>
          <li>其余图形、图标与动画均由 Canvas 实时绘制</li>
        </ul>

        <h2>说明</h2>
        <p>
          本平台为 ${G.site.schoolFull} ${G.site.grade} 地理科创节参赛作品，主题为
          "AI赋能 · 地理科技创新与创意模型制作"。
          模型中的地理数据经过简化处理以突出原理，用于教学演示，不作为精确测量依据。
        </p>
      </div>`;
    return sec;
  };

  /* ---------------- 页面：模型详情 ---------------- */
  const renderModel = (id) => {
    const m = G.modelById(id);
    if (!m) return renderNotFound();
    const cat = G.categories.find((c) => c.key === m.cat) || G.categories[0];
    const impl = (G.models_impl || {})[id];

    const sec = document.createElement('div');
    sec.className = 'wrap';
    const head = document.createElement('div');
    head.className = 'model-header';
    head.style.setProperty('--accent', m.accent);
    head.innerHTML = `
      <a class="backlink" href="#/models">${icon('back', 16)} 返回模型库</a>
      <div class="model-title-row">
        <span class="card-icon">${icon(cat.icon, 27)}</span>
        <div>
          <h1>${m.title}</h1>
          <p class="subtitle">${m.subtitle}</p>
        </div>
      </div>
      <p class="desc">${m.desc}</p>
      <div class="model-tags">
        <span class="chip">${cat.name}</span>
        <span class="chip">${m.tag}</span>
        <span class="chip">${icon('clock', 13)} ${m.minutes} 分钟</span>
      </div>`;
    sec.append(head);

    const body = document.createElement('div');
    body.className = 'model-body';
    sec.append(body);

    if (!impl) {
      body.innerHTML = `<div class="stage"><div style="padding:60px 20px;text-align:center;color:var(--text-3)">
        该模型正在建设中。</div></div>`;
    } else {
      try {
        activeModel = impl(body, { m, accent: m.accent });
      } catch (err) {
        console.error('[model error]', id, err);
        body.innerHTML = `<div class="stage"><div style="padding:50px 20px;text-align:center;color:#fb7185">
          模型加载出错：${String(err.message || err)}</div></div>`;
      }
    }

    // 知识点
    const ins = document.createElement('div');
    ins.className = 'insight';
    ins.innerHTML = `
      <span class="ic">${icon('bulb', 22)}</span>
      <div><h4>核心结论</h4><p>${m.insight}</p></div>`;
    sec.append(ins);

    // 上下篇
    const idx = G.models.findIndex((x) => x.id === id);
    const prev = G.models[(idx - 1 + G.models.length) % G.models.length];
    const next = G.models[(idx + 1) % G.models.length];
    const pager = document.createElement('div');
    pager.className = 'pager';
    pager.innerHTML = `
      <a href="#/model/${prev.id}"><span>← 上一个模型</span><b>${prev.title}</b></a>
      <a class="next" href="#/model/${next.id}"><span>下一个模型 →</span><b>${next.title}</b></a>`;
    sec.append(pager);

    return sec;
  };

  const renderNotFound = () => {
    const sec = document.createElement('div');
    sec.className = 'wrap';
    sec.innerHTML = `
      <div class="model-header" style="text-align:center;padding:100px 0">
        <h1 style="font-size:64px;margin-bottom:8px;opacity:.25">404</h1>
        <p class="subtitle">这个页面不存在，可能是链接输错了。</p>
        <div style="margin-top:24px"><a class="btn btn-primary" href="#/">回到首页</a></div>
      </div>`;
    return sec;
  };

  /* ---------------- 路由 ---------------- */
  const destroyActive = () => {
    if (activeModel) {
      try { activeModel.destroy?.(); } catch (e) { console.warn(e); }
      activeModel = null;
    }
  };

  const setNav = (name) => {
    document.querySelectorAll('[data-nav]').forEach((a) => {
      a.classList.toggle('active', a.dataset.nav === name);
      if (a.dataset.nav === name) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
  };

  let revealIO = null;

  const route = () => {
    destroyActive();
    const hash = location.hash.replace(/^#\/?/, '');
    const parts = hash.split('/').filter(Boolean);
    let view;
    let navName = 'home';

    if (parts.length === 0 || parts[0] === '') {
      view = renderHome();
      navName = 'home';
    } else if (parts[0] === 'models') {
      view = renderModels();
      navName = 'models';
    } else if (parts[0] === 'about') {
      view = renderAbout();
      navName = 'about';
    } else if (parts[0] === 'credits') {
      view = renderCredits();
      navName = 'credits';
    } else if (parts[0] === 'tool' && parts[1] === 'sun') {
      view = G.renderSunCalc();
      navName = 'models';
    } else if (parts[0] === 'model' && parts[1]) {
      view = renderModel(parts[1]);
      navName = 'models';
    } else {
      view = renderNotFound();
    }

    app.replaceChildren(view);
    // 页面进场动效
    view.classList.add('view-anim');
    // 滚动揭示：为卡片与分区加上渐显
    try {
      const targets = view.querySelectorAll('.section, .model-card, .cat-card, .cr-section, .team-card, .about-card');
      targets.forEach((el, i) => {
        el.classList.add('reveal');
        el.style.transitionDelay = Math.min(i * 40, 260) + 'ms';
      });
      if (revealIO) revealIO.disconnect();
      revealIO = new IntersectionObserver((entries) => {
        for (const e of entries) {
          if (e.isIntersecting) { e.target.classList.add('in'); revealIO.unobserve(e.target); }
        }
      }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
      targets.forEach((el) => revealIO.observe(el));
    } catch (err) { /* 忽略 */ }
    setNav(navName);
    document.querySelector('.topnav')?.classList.remove('open');
    navToggle.setAttribute('aria-expanded', 'false');
    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });

    const m = parts[0] === 'model' ? G.modelById(parts[1]) : null;
    if (m) document.title = `${m.title} · ${G.site.title}`;
    else if (parts[0] === 'credits') document.title = `素材与工具 · ${G.site.title}`;
    else if (parts[0] === 'about') document.title = `关于 · ${G.site.title}`;
    else if (parts[0] === 'models') document.title = `全部模型 · ${G.site.title}`;
    else if (parts[0] === 'tool') document.title = `地球运动计算器 · ${G.site.title}`;
    else document.title = G.site.title;
  };

  window.addEventListener('hashchange', route);

  /* ---------------- 导航滚动收缩 + 回到顶部 ---------------- */
  (() => {
    const nav = document.querySelector('.topnav');
    const bar = document.querySelector('.topbar') || nav;
    let lastY = 0;
    const onScroll = () => {
      const y = window.scrollY || 0;
      if (bar) bar.classList.toggle('scrolled', y > 12);
      if (nav) nav.classList.toggle('compact', y > 120);
      lastY = y;
      if (backTop) backTop.classList.toggle('show', y > 700);
    };
    window.addEventListener('scroll', onScroll, { passive: true });

    const backTop = document.createElement('button');
    backTop.type = 'button';
    backTop.className = 'back-top';
    backTop.setAttribute('aria-label', '回到顶部');
    backTop.innerHTML = '<span>↑</span>';
    backTop.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
    document.body.appendChild(backTop);
    onScroll();
  })();


  /* ---------------- 启动 ---------------- */
  const boot = () => {
    if (!location.hash) location.replace('#/');
    route();
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  /* ---------------- 署名详情弹窗 ---------------- */
  let modalEl = null;

  const closeProfile = () => {
    if (!modalEl) return;
    modalEl.classList.remove('on');
    document.body.classList.remove('modal-open');
    const el = modalEl;
    modalEl = null;
    setTimeout(() => el.remove(), 220);
  };

  const openProfile = (key) => {
    const p = (G.profiles || {})[key];
    if (!p) return;
    closeProfile();
    const initial = p.key === 'school' ? '榄' : p.name.slice(0, 1);

    const el = U.el('div', 'pm-overlay');
    el.innerHTML = `
      <div class="pm-backdrop" data-close="1"></div>
      <div class="pm-card" role="dialog" aria-modal="true" aria-label="${p.name}" style="--pc:${p.color}">
        <span class="pm-corner tl"></span><span class="pm-corner tr"></span>
        <span class="pm-corner bl"></span><span class="pm-corner br"></span>
        <button class="pm-close" type="button" aria-label="关闭">✕</button>
        <div class="pm-head">
          <span class="pm-badge">${initial}</span>
          <div class="pm-head-text">
            <h3>${p.name}</h3>
            <p class="pm-role">${p.role}<span class="pm-tag">${p.tag}</span></p>
          </div>
        </div>
        <p class="pm-lead">${p.lead}</p>
        <div class="pm-rows">
          ${p.rows.map(([k, v]) => `<div class="pm-row"><span>${k}</span><b>${v}</b></div>`).join('')}
        </div>
        <ul class="pm-points">${p.points.map((t) => `<li>${t}</li>`).join('')}</ul>
        <div class="pm-chips">${p.chips.map((t) => `<span>${t}</span>`).join('')}</div>
      </div>`;
    document.body.appendChild(el);
    document.body.classList.add('modal-open');
    modalEl = el;
    requestAnimationFrame(() => el.classList.add('on'));

    el.addEventListener('click', (e) => {
      if (e.target.dataset.close === '1' || e.target.closest('.pm-close')) closeProfile();
    });
    el.querySelector('.pm-close').focus();

    const onKey = (e) => {
      if (e.key === 'Escape') { closeProfile(); document.removeEventListener('keydown', onKey); }
    };
    document.addEventListener('keydown', onKey);
  };

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-profile]');
    if (el) {
      e.preventDefault();
      openProfile(el.getAttribute('data-profile'));
    }
  });

  G.openProfile = openProfile;

  G.route = route;
  G.toast = toast;
})(window.GEO);







