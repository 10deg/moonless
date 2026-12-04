# 无月夜

Moonless Nights — projects, notes, and experiments.

<https://10deg.github.io/moonless/>

Built with [Astro](https://astro.build).

## 添加内容

- **Photos**：复制 `src/content/photos/_template.md`，去掉文件名前的下划线，把照片放在 Markdown 同目录并更新 `photo` 路径。填写 `alt` 和发布日期，正文写简短说明。可选填标题、拍摄日期、地点、相机和拍摄参数。照片墙按发布日期排序，显示拍摄日期；未填写时显示发布日期。
- **Pieces**：在 `src/content/pieces/` 新建 Markdown，或复制 `_template.md`。可以只写正文。可选的 `order` 控制顺序，数字越小越靠前。有相同顺序或未指定顺序时，按发布日期、文件名排列。用 `align: start`、`center` 或 `end` 调整横向位置，用 `offset` 设置宽屏下方块顶部的留白（0–48 像素）。窄屏按阅读顺序单栏显示。

两个栏目都支持 `draft: true`。用 `npm run dev` 本地预览，用 `npm run build` 构建网站和搜索索引。
