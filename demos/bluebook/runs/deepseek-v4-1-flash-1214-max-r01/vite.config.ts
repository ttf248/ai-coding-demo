import fs from "node:fs";
import path from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

function copyImagesFolder(): Plugin {
  return {
    name: "copy-images-folder",
    apply: "build",
    closeBundle() {
      const source = path.resolve(__dirname, "images");
      const target = path.resolve(__dirname, "dist", "images");
      if (fs.existsSync(source)) {
        fs.mkdirSync(target, { recursive: true });
        fs.cpSync(source, target, { recursive: true });
      }
    },
  };
}

function archiveAnalyticsPath(): Plugin {
  return {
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
  };
}

export default defineConfig({
  base: "./",
  plugins: [react(), copyImagesFolder(), archiveAnalyticsPath()],
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
});
