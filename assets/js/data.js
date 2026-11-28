/* =========================================================
   地理科创节 · 交互探究平台
   内容配置：全部模型元数据集中在这里，便于增删改
   ========================================================= */
window.GEO = window.GEO || {};

window.GEO.site = {
  title: '地理科创节 · 交互探究平台',
  subtitle: 'AI赋能 · 地理科技创新与创意模型制作',
  school: '中山市小榄中学',
  schoolFull: '中山市小榄中学（中山市外国语学校）',
  schoolShort: '小榄中学',
  grade: '高一 · 高二',
  year: '2026-2027学年',
  /* 作品署名 */
  developer: '周子豪',
  developerClass: '高一六班',
  teacher: '周傲雪',
  assistant: 'DeepSeek',
  assistantNote: 'AI 编程协作'
};

/* 四大板块 —— 对应地理学科的知识结构 */
window.GEO.categories = [
  {
    key: 'cosmos',
    name: '地球在宇宙中',
    en: 'Earth in Space',
    desc: '用可拖动的三维视角，理解地球运动与时间、季节、昼夜的关系',
    color: '#22d3ee',
    icon: 'orbit'
  },
  {
    key: 'atmos',
    name: '大气与水',
    en: 'Atmosphere & Water',
    desc: '看不见的大气环流与洋流，在这里变成可以推演的动态图像',
    color: '#7c9cff',
    icon: 'wind'
  },
  {
    key: 'litho',
    name: '地貌与岩石圈',
    en: 'Landforms & Lithosphere',
    desc: '用时间滑块倒放百万年的地质过程，看懂等高线与喀斯特的成因',
    color: '#f0a020',
    icon: 'mountain'
  },
  {
    key: 'human',
    name: '人文与地理技术',
    en: 'Human & Geoinformatics',
    desc: '把区位因素变成可打分的模型，把 GIS 图层叠加变成看得见的过程',
    color: '#4ade80',
    icon: 'grid'
  }
];

/* 12 个交互模型 */
window.GEO.models = [
  {
    id: 'seasons',
    cat: 'cosmos',
    title: '地球公转与四季',
    subtitle: '拖动日期，看正午太阳高度与昼夜长短',
    desc: '把黄赤交角、直射点移动、昼夜长短、正午太阳高度放在同一个模型里。滑动日期与纬度，四个量会同步变化。',
    tag: '地球运动',
    minutes: 6,
    accent: '#38bdf8',
    insight: '四季的根本原因是地轴倾斜导致太阳直射点在南北回归线之间往返移动，而不是日地距离变化。'
  },
  {
    id: 'solar-system',
    cat: 'cosmos',
    title: '太阳系与天体系统',
    subtitle: '拖动星轨，观察八大行星的公转',
    desc: '以对数尺度还原八大行星的轨道与公转周期。拖动视角、调节速度，理解“天体系统”的层级与行星运动的规律。',
    tag: '天体系统',
    minutes: 4,
    accent: '#22d3ee',
    insight: '离太阳越远的行星公转周期越长，这正是开普勒第三定律（P²∝a³）的直观体现。'
  },
  {
    id: 'earth-layers',
    cat: 'cosmos',
    title: '地球圈层结构',
    subtitle: '三维剖切，转动地球看内部圈层',
    desc: '3D 球体剖切：拖动旋转、调整剖切角度，从任意方向观察地壳、地幔、外核与内核，点击圈层查看状态与成分。',
    tag: '圈层结构',
    minutes: 5,
    accent: '#f0a020',
    insight: '外核是液态，S 波（横波）无法通过，这是人类“看见”地核内部最重要的证据之一。'
  },
  {
    id: 'atmos-layers',
    cat: 'atmos',
    title: '大气的垂直分层',
    subtitle: '拖动高度，读出气温曲线的每一次转折',
    desc: '从地面到 100 km，气温曲线出现三次方向变化。拖动高度指针，查看各层的气温、气压、人类活动与典型现象。',
    tag: '大气分层',
    minutes: 4,
    accent: '#7c9cff',
    insight: '气温随高度升高而升高叫“逆温层”式的稳定结构（平流层），这正是客机巡航在平流层的原因——气流平稳。'
  },
  {
    id: 'thermal-circulation',
    cat: 'atmos',
    title: '热力环流',
    subtitle: '加热一块地面，看空气如何自己转起来',
    desc: '移动热源与冷源，实时模拟垂直运动、水平气压梯度力、地转偏向力共同作用下的环流，并对应到海陆风、城市风。',
    tag: '大气运动',
    minutes: 5,
    accent: '#60a5fa',
    insight: '热力环流的第一步是“受热不均→垂直运动→同一水平面气压差→水平运动”，顺序不能颠倒。'
  },
  {
    id: 'three-cell',
    cat: 'atmos',
    title: '三圈环流与气压带',
    subtitle: '在 3D 地球上旋转，看气压带与风带如何闭合',
    desc: '在可以旋转的 3D 地球上，七个气压带、六个风带与三圈环流一次看全。拖动地球从任意角度观察它们如何闭合。',
    tag: '气压带风带',
    minutes: 5,
    accent: '#818cf8',
    insight: '七个气压带、六个风带的分布是“冷热不均+地转偏向力”的结果，随太阳直射点南北移动，形成季风与气候类型。'
  },
  {
    id: 'ocean-currents',
    cat: 'atmos',
    title: '世界洋流分布',
    subtitle: '让粒子顺着洋流跑一遍太平洋与大西洋',
    desc: '在简化世界地图上流动的洋流粒子。点击任意洋流查看性质（寒流/暖流）及其对沿岸气候的影响。',
    tag: '洋流',
    minutes: 5,
    accent: '#38bdf8',
    insight: '寒流降温减湿、暖流增温增湿。秘鲁寒流造就了干燥的阿塔卡马沙漠，而北大西洋暖流让北欧港口终年不冻。'
  },
  {
    id: 'rock-cycle',
    cat: 'litho',
    title: '岩石圈物质循环',
    subtitle: '岩浆、沉积物、变质岩之间怎么转换',
    desc: '点击任意岩石类型，查看它的成因与代表岩石。追踪一条岩浆从地幔出发、最终变回岩浆的完整路径。',
    tag: '岩石循环',
    minutes: 5,
    accent: '#a78bfa',
    insight: '三大类岩石可以相互转化，循环的动力来自地球内部热能（岩浆活动、变质作用）和外部太阳能（风化、侵蚀、搬运、沉积）。'
  },
  {
    id: 'contour-map',
    cat: 'litho',
    title: '等高线与地形',
    subtitle: '三维地形上，等高线即时重算',
    desc: '三维地表上直接绘制等高线：拖动山峰，地形与等值线同步重算，旋转视角即可看清“密陡疏缓”的空间含义。',
    tag: '等高线',
    minutes: 6,
    accent: '#f0a020',
    insight: '等高线越密，坡越陡；等高线重合处是陡崖。山谷处等高线向高处凸出，山脊处向低处凸出。'
  },
  {
    id: 'karst',
    cat: 'litho',
    title: '喀斯特地貌演化',
    subtitle: '用时间滑块倒放百万年的溶蚀',
    desc: '石灰岩在流水溶蚀下，从溶沟、漏斗、落水洞一路演化到峰林、峰丛。拖动时间轴，看每一阶段的地表与地下形态。',
    tag: '地貌演化',
    minutes: 5,
    accent: '#fbbf24',
    insight: '喀斯特地貌的形成需要“可溶性岩石+流水溶蚀”两个条件，因此多见于石灰岩广布的广西、贵州、云南。'
  },
  {
    id: 'location',
    cat: 'human',
    title: '区位因素分析',
    subtitle: '给工厂选址：每一个权重都会改变答案',
    desc: '拖动交通、劳动力、市场、环境等权重滑块，地图上的最优区位会实时迁移。理解“区位选择”是如何被多因素共同决定的。',
    tag: '人文地理',
    minutes: 6,
    accent: '#4ade80',
    insight: '没有绝对最优的区位，只有“在给定权重下”的最优。原料指向、市场指向、动力指向，本质是成本结构的差异。'
  },
  {
    id: 'gis-layers',
    cat: 'human',
    title: 'GIS 图层叠加分析',
    subtitle: '三层数据叠在一起，就变成了决策依据',
    desc: '坡度、河流、土地覆盖三个图层独立显示，再叠加求交，找出“适合建水库”的栅格。亲手体验 GIS 的核心思想。',
    tag: '地理信息技术',
    minutes: 6,
    accent: '#34d399',
    insight: 'GIS 的本质不是画地图，而是“空间数据的叠加与查询”。图层叠加分析是把自然与人文要素联系起来的桥梁。'
  }
];

window.GEO.modelById = function (id) {
  return (window.GEO.models || []).find(function (m) { return m.id === id; }) || null;
};

window.GEO.modelsByCat = function (cat) {
  return (window.GEO.models || []).filter(function (m) { return m.cat === cat; });
};

