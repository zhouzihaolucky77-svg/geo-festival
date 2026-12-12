# 地理科创节 · 交互探究平台

> 2026-2027 学年小榄中学高一、高二地理科创节参赛作品
> 主题：**AI赋能 · 地理科技创新与创意模型制作**
> 类别：**AI 数字创作类 · 交互式学习平台**

---

## 一、这是什么

一套**以"可交互模型"讲解地理原理**的网页平台。首页是一个模型库，进入任一模型后，可以通过
拖动参数、旋转视角、点击对象，实时看到地理过程的变化。

平台包含 **12 个交互模型**，覆盖 4 个知识板块：

| 板块 | 模型 |
|---|---|
| 地球在宇宙中 | 地球公转与四季、太阳系与天体系统、地球圈层结构 |
| 大气与水 | 大气的垂直分层、热力环流、三圈环流与气压带、世界洋流分布 |
| 地貌与岩石圈 | 岩石圈物质循环、等高线与地形、喀斯特地貌演化 |
| 人文与地理技术 | 区位因素分析、GIS 图层叠加分析 |

每个模型页都包含四部分：**说明 → 交互舞台 → 参数控制 → 核心结论**，
对应"看懂 → 动手 → 归纳"的学习闭环。

---

## 二、直接打开（无需安装）

### 方式一：本地双击（最简单）

用浏览器（Chrome / Edge / Firefox / Safari 均可）直接打开项目根目录的 `index.html`。
由于平台使用纯前端实现、模型脚本以普通 `<script>` 标签加载，**双击即可运行，不需要服务器**。

### 方式二：本地服务器（推荐，行为与线上一致）

在本目录下执行任意一种：

```bash
# Python 3
python -m http.server 8000

# 或 Node.js
npx serve .
```

然后浏览器访问 <http://localhost:8000>。

### 方式三：手机访问同一 WiFi

1. 电脑上按方式二启动服务；
2. 用 `ipconfig` 查到电脑的局域网 IP（如 `192.168.1.10`）；
3. 手机浏览器打开 `http://192.168.1.10:8000`。

---

## 三、目录结构

```
geo-festival/
├── index.html                    唯一入口
├── README.md                     本文件
├── 作品说明.md                    参赛说明（给评委看）
└── assets/
    ├── css/
    │   └── style.css              全部样式（深空主题、响应式）
    └── js/
        ├── data.js                模型清单与文案（改这里即可增删模型）
        ├── lib.js                 公共工具：画布、动画、数学、噪声、UI 组件
        ├── site.js                路由、首页、模型页、星空背景
        └── models/
            ├── cosmos-seasons.js     地球公转与四季
            ├── cosmos-solar.js       太阳系与天体系统
            ├── cosmos-layers.js      地球圈层结构
            ├── atmos-layers.js       大气的垂直分层
            ├── atmos-thermal.js      热力环流
            ├── atmos-cells.js        三圈环流与气压带
            ├── atmos-currents.js     世界洋流分布
            ├── litho-cycle.js        岩石圈物质循环
            ├── litho-contour.js      等高线与地形
            ├── litho-karst.js        喀斯特地貌演化
            ├── human-location.js     区位因素分析
            └── human-gis.js          GIS 图层叠加分析
```

---

## 四、如何修改

### 改学校名、活动名

编辑 `assets/js/data.js` 开头的 `window.GEO.site`：

```js
window.GEO.site = {
  title: '地理科创节 · 交互探究平台',
  subtitle: 'AI赋能 · 地理科技创新与创意模型制作',
  school: '小榄中学',
  grade: '高一 · 高二',
  year: '2026-2027学年'
};
```

### 增删模型卡片

`window.GEO.models` 里每个对象就是一张卡片：

```js
{
  id: 'seasons',            // 唯一标识，也是访问地址 #/model/seasons
  cat: 'cosmos',            // 所属板块：cosmos / atmos / litho / human
  title: '地球公转与四季',
  subtitle: '拖动日期，看正午太阳高度与昼夜长短',
  desc: '一句话介绍……',
  tag: '地球运动',
  minutes: 6,
  accent: '#38bdf8',
  insight: '这个模型要记住的核心结论……'
}
```

删掉某个对象，对应卡片就会消失；新增对象时，还需要在
`assets/js/models/` 下新建同名实现文件，并在 `index.html` 底部加入对应的
`<script>` 标签。

### 改颜色主题

所有颜色集中在 `assets/css/style.css` 顶部的 `:root` 变量里，
以及 `data.js` 中每个模型的 `accent` 字段。

---

## 五、发布到公网（让任何人手机都能打开）

推荐用 **GitHub Pages**（免费、永久、无需服务器）：

1. 注册 / 登录 [github.com](https://github.com)。
2. 新建仓库（New repository），名称如 `geo-festival`，选择 **Public**，不要勾选初始化文件。
3. 在仓库页点 **Add file → Upload files**，把本项目里的
   `index.html`、`assets` 文件夹、`README.md`、`作品说明.md` 一起拖进去，点 **Commit changes**。
4. 进入 **Settings → Pages**，在 *Build and deployment* 下选择
   **Deploy from a branch**，分支选 `main`，目录选 `/ (root)`，保存。
5. 等 1–2 分钟，页面顶部会出现网址：
   `https://你的用户名.github.io/geo-festival/`

把这个网址做成二维码印在海报上，观众扫码即可访问。

> 其他可选平台：Netlify Drop（拖拽文件夹即可发布）、Vercel、Gitee Pages。
> 因为平台**没有任何后端依赖**，任何静态托管都能直接运行。

---

## 六、素材与工具

平台内置「素材与工具」页面（首页导航第三项，或访问 `#/credits`），列出：

- 外部素材来源与许可（NASA Blue Marble、Solar System Scope CC BY 4.0、Natural Earth）
- 技术实现要点（自研 3D 内核、查找表地球渲染、云层漂移、等值线算法）
- 工具与 AI 协作分工、版本记录

## 七、技术说明

- **纯原生实现**：HTML + CSS + JavaScript，无框架、无构建步骤、无第三方库。
- **零外部资源**：所有图标为内联 SVG，所有图形由 Canvas 2D 实时绘制，
  不加载任何图片、字体或 CDN 文件，**可完全离线运行**。
- **响应式**：手机、平板、教室一体机、电脑均适配；画布按容器尺寸与
  `devicePixelRatio` 自适应，保证高清屏不模糊。
- **路由**：基于 URL hash 的单页路由，每个模型有独立地址，可单独分享、可刷新。
- **性能**：离屏 Canvas 缓存地形纹理；等高线用 marching squares
  实时重算；粒子数量随屏幕自适应。

---

## 八、常见问题

**Q：打开后是空白页？**
A：请确认 `index.html` 与 `assets` 文件夹在同一目录下，且没有被压缩软件拆散。
建议用 Chrome / Edge 打开。

**Q：手机上画面偏小 / 字太小？**
A：画布会自适应容器宽度。若在微信内置浏览器中打开，可点右上角"在浏览器中打开"。

**Q：可以改成其他学科的内容吗？**
A：可以。平台与地理内容解耦，在 `data.js` 里换标题和文案，在
`assets/js/models/` 里换绘制逻辑即可复用到其他学科。

---

## 九、致谢与说明

模型中的地理数据为**教学示意**，对尺度、距离、比例做了简化（例如太阳系
行星大小与轨道距离未按真实比例），目的是突出原理而非精确测量。

## 操作手册

同一份内容提供 5 种格式，按需取用：

| 格式 | 文件 | 适合 |
|---|---|---|
| Word | `操作手册.docx` | 打印、提交、二次编辑 |
| PDF | `操作手册.pdf` | 直接发群里、手机上翻、打印不失真 |
| 网页 | `操作手册.html` | 浏览器阅读，右下角可一键打印 |
| Markdown | `操作手册.md` | 放仓库、复制到文档系统 |
| 纯文本 | `操作手册.txt` | 记事本打开、贴进聊天窗口 |
| 幻灯片 | `操作手册.pptx` | 课堂宣讲、评审答辩（16 页，深色主题） |
| 幻灯片 PDF | `操作手册-幻灯片.pdf` | 不能装 Office 的机器上直接放 |
