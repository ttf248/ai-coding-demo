import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// 相对 base：构建产物可以放在任意子路径（GitHub Pages 项目页、previews 目录）下直接打开。
export default defineConfig({
  base: './',
  plugins: [
    react(),
    {
      name: 'archive-analytics-path',
      apply: 'build',
      transformIndexHtml: {
        order: 'post',
        handler(html) {
          return html.replace('../../../../assets/analytics.js', '../../../assets/analytics.js');
        },
      },
    },
  ],
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
  },
});
