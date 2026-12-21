# [无月夜](https://10deg.github.io/moonless/)

个人网站项目。

## 星图数据来源

恒星数据取自欧洲空间局的 [Hipparcos 主星表](https://vizier.cfa.harvard.edu/ftp/cats/I/239/)（ESA，1997，SP-1200，I/239/hip_main），经斯特拉斯堡天文数据中心的 VizieR 服务获取。网站选取 Johnson V 星等不超过 6.5 的 8,874 颗恒星，使用 ICRS 坐标（历元 J1991.25），按 B−V 色指数分为三种色调，并压缩显示亮度。[星表说明](https://hipparcos-tools.cosmos.esa.int/pstex/sect2_01.pdf)

星座连线 © Stellarium 团队，来自 [Stellarium 25.4 的现代星座数据](https://github.com/Stellarium/stellarium/tree/v25.4/skycultures/modern)。网站剔除了任一端暗于 6.5 等的线段，并将其余线段转换为恒星索引对。原始连线数据和[转换后的数据](src/data/constellations.bin)均采用 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) 许可。
