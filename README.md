# [无月夜](https://10deg.github.io/moonless/)

个人网站项目。

## Moon Calendar 2027

[2027 月亮天象日历](https://10deg.github.io/moonless/works/moon-2027/) 从 Works 页的 LunarLight 分支进入。日历按北京时间列出北纬 30°、东经 120°、海拔 0 米的月亮天象，支持地心和站心筛选。日历默认显示晴夜，背景独立于网站其他页面，可切换亮色与纯色背景。

点击 Clair-Obscur Events 事件标题，可在 [LunarMap](https://10deg.github.io/LunarMap_sta/) 查看光影指示点。Lunar X/V/L 可分别定位。点击地貌名称可高亮名录目标，月背的天平动目标自动使用月背正射投影。

[预报数据](src/data/moon-2027.json)随 Astro 构建嵌入页面，无需运行 Tsukikage 服务。计算口径、地球定向数据的预测范围和月食补录来源见日历底部。

## 星图数据来源

恒星数据取自欧洲空间局的 [Hipparcos 主星表](https://vizier.cfa.harvard.edu/ftp/cats/I/239/)（ESA，1997，SP-1200，I/239/hip_main），经斯特拉斯堡天文数据中心的 VizieR 服务获取。网站选取 Johnson V 星等不超过 6.5 的 8,874 颗恒星，使用 ICRS 坐标（历元 J1991.25），按 B−V 色指数分为三种色调，并压缩显示亮度。[星表说明](https://hipparcos-tools.cosmos.esa.int/pstex/sect2_01.pdf)

银河的亮度分布和尘埃暗带来自 NASA/Goddard Scientific Visualization Studio 的 [Deep Star Maps 2020](https://science.nasa.gov/svs/deep-star-maps-2020/)（Ernie Wright，Gaia DR2）。[转换脚本](scripts/build-milky-way.mjs)选用已剔除 Hipparcos 和 Tycho 亮星的银道坐标数据，保留银纬 ±22.5° 的区域，压缩亮度并调整色调。

[渲染器](src/lib/milky-way.ts)按 [Hipparcos 的银道坐标转换](https://github.com/liberfa/erfa/blob/master/src/icrs2g.c)将银河与星表对齐，以低亮度灰阶呈现银河，并按局部亮度模拟细小暗星。模拟星点的位置不对应单颗实测恒星。银河默认开启，可在背景设置里切换。随机天区远离银道面时，画面中可能看不到银河。

星座连线 © Stellarium 团队，来自 [Stellarium 25.4 的现代星座数据](https://github.com/Stellarium/stellarium/tree/v25.4/skycultures/modern)。网站剔除了任一端暗于 6.5 等的线段，并为其余线段保存两端的恒星索引及所属星座编号。原始连线数据和[转换后的数据](src/data/constellations.bin)均采用 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) 许可。

悬停时显示的[星座名称](src/data/constellation-names.json)按星座缩写与连线匹配。拉丁文全名和缩写参照[国际天文学联合会星座表](https://www.iau.org/IAU/Astronomy-FAQs/Constellations.aspx)，中文名参照[中文星座表](https://icourse.club/uploads/files/882c002254b4a02ccc0e7dbc2c38417df297dab6.pdf#page=54)。

鼠标悬停或在触屏上轻点时，网站将屏幕位置反投影到天球，转换到 B1875 坐标系，再按 [Roman（1987）的星座边界表 VI/42](https://vizier.cfa.harvard.edu/ftp/cats/VI/42/) 确定所属星座。[本地边界表](src/data/constellation-boundaries.dat)保留了原始数据的顺序。星座连线由独立开关控制，星座名称与边界共用另一个开关。两个开关默认关闭。点虚线轮廓由同一份边界表生成。星等上限和连线开关不影响天区判定。
