import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base 固定为相对路径，构建产物可放在任意子目录下静态托管
export default defineConfig({
  base: "./",
  plugins: [
    react(),
    {
      name: "archive-analytics-path",
      apply: "build",
      transformIndexHtml: {
        order: "post",
        handler(html) {
          return html.replace(
            "../../../../assets/analytics.js",
            "../../../assets/analytics.js",
          );
        },
      },
    },
  ],
  build: { outDir: "dist", assetsDir: "assets", sourcemap: false },
});
