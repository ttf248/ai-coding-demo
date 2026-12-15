# 小蓝书 · 瀑布流社区

基于 React 18 + TypeScript + Tailwind CSS + Zustand + react-lazyload 的移动端优先瀑布流图片社区演示。

## 开发与构建

```bash
npm ci
npm run dev      # 本地开发
npm run build    # 类型检查并构建到 dist/，本地 images/ 会自动复制到 dist/images/
```

## 功能

- 顶部搜索栏（实时搜索本地 mock 数据）与发布入口（可发布本地图片笔记）
- 2 / 3 / 4 列响应式瀑布流，卡片悬停上浮、按压反馈、图片懒加载与加载失败默认图
- 首次加载 20 条，滚动到底部自动加载更多；支持触摸下拉刷新
- 文字头像、红心点赞动画、分类切换与详情弹层渐入效果
- 所有图片均为 `images/` 目录下的本地 SVG 资源，不依赖外部图片

> 注：本实验目录同时包含实验归档记录 `Readme.md`，为避免 Windows 大小写不敏感文件系统冲突，项目使用说明命名为 `PROJECT_README.md`。
