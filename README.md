# [无月夜](https://10deg.github.io/moonless/)

个人网站项目。

使用 `npm ci` 安装依赖，运行 `npm run check` 检查类型。项目使用 TypeScript 7。由于 `@astrojs/check` 0.9.12 仅支持 TypeScript 5 和 6，`tools/astro-check` 工作区另用 TypeScript 6 检查 Astro 模板。

## Lunar

[Lunar 100](src/content/lunar/lunar-100/) 是 Lunar 下的第一个相册。每个相册在 `src/content/lunar/` 下对应一个子目录，目录名用于网址，`album` 用于显示名称。默认用第一篇的首图作相册封面。在第一篇的属性中填写 `albumCover: ./cover.jpg` 即可单独指定封面。

每篇图文有独立页面。沿用[第一篇](src/content/lunar/lunar-100/001-moon.md)的格式，按编号命名 Markdown 文件，将照片放在同一目录，按展示顺序填写 `photos`。首图用作文章封面。`title` 是文章标题，`cardTitle` 可单独指定封面标题，`source` 记录原文出处。正文用 `[图4](#photo-4)` 链接到第四张图。相册按文件名中的数字顺序排列图文，隐藏标有 `draft: true` 的草稿。

相册目录根据可用宽度显示 2 至 4 列，每页 12 篇。超过一页时会自动生成页码和翻页链接，第二页起的网址为 `/lunar/lunar-100/page/2/` 等。文章页的返回链接指向这篇文章所在的目录页。

[观月笔记](src/content/lunar/observing-notes/) 收录不属于 Lunar 100 的文章，文件名以发布日期开头。两篇文章共用的照片可以放进 `src/content/lunar/_shared/`，各自在 `photos` 中用 `../_shared/文件名` 引用，图号按各篇的顺序计算。

如果两张等高照片分别是同一幅图的左右两半，可以像 [70mm 观月笔记](src/content/lunar/observing-notes/2024-11-21-70mm.md) 一样设置 `panorama: [2, 3]`，按左、右顺序填写图号。点击任一张可在浮窗里连续查看两半，支持鼠标滚轮、拖动、双击和双指缩放。原图和相册中的顺序不变。

引用同册文章可以写 `[亚平宁山脉](../004-apennines/)`，跨册则写 `[观月笔记 | 蛇谷](../../observing-notes/2026-11-04-snake-valley/)`。构建时会在被引用的文章下方自动添加返回链接。已经列在上一篇或下一篇的文章会从相关文章里去重。

## 月象年历

从 Works 页的 LunarLight 分支可以打开 [2027 月象年历](https://10deg.github.io/moonless/works/moon-2027/) 和 [2026 月象年历](https://10deg.github.io/moonless/works/moon-2026/)。日历按北京时间列出北纬 30°、东经 120°、海拔 0 米的月亮天象，支持地心和站心筛选。打开或重置时默认选中当天，若当天不在所选年份内，则选中该年 1 月 1 日。日历默认显示晴夜，背景独立于网站其他页面，可切换亮色与纯色背景。

月历的每日事件包含 Clair-Obscur Events，跨日事件会列在涉及的每一天。天平动目标和阴影带地貌不计入每日事件。

在月历中选一天，下方的「摄影/目视目标推荐」会列出当晚到次日清晨的阴影带地貌、天平动目标和 Clair-Obscur Events。电脑横屏时三类目标并排显示，竖屏或窄屏时可切换分类。展开目标可查看最佳时刻的地月距离、月球方位角、月面位置和月球高度角曲线。点击月面图即可在 [LunarMap](https://10deg.github.io/LunarMap_sta/) 中定位，Lunar X、Lunar V 和 Lunar L 的位置可分别打开。「天平动与 Clair-Obscur Events 年表」保留全年原始记录，包括白天或月球在地平线以下的时段。

「摄影/目视目标推荐」按站心计算，地月距离从观测站量到月心。观测站的太阳高度角不超过 −6° 时，每 5 分钟计算一次。月球高度角下限默认为 15°，调整后会重新计算拍摄时段。阴影带采用 [Tsukikage](https://github.com/10deg/Tsukikage) 的地貌名录，按地貌直径（15–300 km）确定适宜的太阳高度角范围。推荐时刻综合考虑月球在观测站上空的高度角和太阳在地貌中心上空的高度角，未考虑天气、视宁度和当地遮挡。

阴影带的「推荐顺序」参考 Tsukikage 的全月面标注和 Lunar 100，优先显示哥白尼、第谷、克拉维斯、柏拉图等知名且易辨认的地貌。[优先显示的地貌](src/data/lunar-landmarks.json)按优先级从高到低分组，之后依次列出 Tsukikage 的其他优先目标和其余地貌。组内结合地貌大小、与月缘的距离和推荐时刻的拍摄条件排序。选择「按拍摄时间」或「按高度角」时忽略这些优先级。

Astro 构建时将 [2027 年预报](src/data/moon-2027.json) 和 [2026 年预报](src/data/moon-2026.json) 分别嵌入对应页面。两年共用[目标名录](src/data/nights/catalogue.json)，[夜间星历](src/data/nights/)按所选年月加载，无需运行 Tsukikage 服务。计算方法、地球定向数据的预测范围和月食补录来源见日历底部。

如需重新生成拍摄数据，在 Tsukikage 1.8.3 的 Python 环境下运行 [生成脚本](scripts/build-moon-nights.py)。例如将 Tsukikage 放在相邻的 `Moon` 目录，运行 `../Moon/.venv/bin/python -B scripts/build-moon-nights.py ../Moon`。脚本为每份年度预报生成各月的夜间星历，读取该项目的 `kernels/` 和 `out/calendar-2027/eop/`，可用 `--eop` 指定后者的位置。

## 星图数据来源

恒星数据取自欧洲空间局的 [Hipparcos 主星表](https://vizier.cfa.harvard.edu/ftp/cats/I/239/)（ESA，1997，SP-1200，I/239/hip_main），经斯特拉斯堡天文数据中心的 VizieR 服务获取。网站选取 Johnson V 星等不超过 6.5 的 8,874 颗恒星，使用 ICRS 坐标（历元 J1991.25），按 B−V 色指数分为三种色调，并压缩显示亮度。[星表说明](https://hipparcos-tools.cosmos.esa.int/pstex/sect2_01.pdf)

银河的亮度分布和尘埃暗带来自 NASA/Goddard Scientific Visualization Studio 的 [Deep Star Maps 2020](https://science.nasa.gov/svs/deep-star-maps-2020/)（Ernie Wright，Gaia DR2）。[转换脚本](scripts/build-milky-way.mjs)选用已剔除 Hipparcos 和 Tycho 亮星的银道坐标数据，保留银纬 ±22.5° 的区域，压缩亮度并调整色调。

[渲染器](src/lib/milky-way.ts)按 [Hipparcos 的银道坐标转换](https://github.com/liberfa/erfa/blob/master/src/icrs2g.c)将银河与星表对齐，以低亮度灰阶呈现银河，并按局部亮度模拟细小暗星。模拟星点的位置不对应单颗实测恒星。银河默认开启，可在背景设置里切换。随机天区远离银道面时，画面中可能看不到银河。

星座连线 © Stellarium 团队，来自 [Stellarium 25.4 的现代星座数据](https://github.com/Stellarium/stellarium/tree/v25.4/skycultures/modern)。网站剔除了任一端暗于 6.5 等的线段，并为其余线段保存两端的恒星索引及所属星座编号。原始连线数据和[转换后的数据](src/data/constellations.bin)均采用 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) 许可。

悬停时显示的[星座名称](src/data/constellation-names.json)按星座缩写与连线匹配。拉丁文全名和缩写参照[国际天文学联合会星座表](https://www.iau.org/IAU/Astronomy-FAQs/Constellations.aspx)，中文名参照[中文星座表](https://icourse.club/uploads/files/882c002254b4a02ccc0e7dbc2c38417df297dab6.pdf#page=54)。

鼠标悬停或在触屏上轻点时，网站将屏幕位置反投影到天球，转换到 B1875 坐标系，再按 [Roman（1987）的星座边界表 VI/42](https://vizier.cfa.harvard.edu/ftp/cats/VI/42/) 确定所属星座。[本地边界表](src/data/constellation-boundaries.dat)保留了原始数据的顺序。星座连线由独立开关控制，星座名称与边界共用另一个开关。两个开关默认关闭。点虚线轮廓由同一份边界表生成。星等上限和连线开关不影响天区判定。
