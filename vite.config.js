import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { viteSingleFile } from "vite-plugin-singlefile";
import { studioAssetsPlugin } from "./build/studioAssetsPlugin.js";
export default defineConfig(({ mode }) => {
  const portable = mode === "demo";
  return {
    plugins: [
      react(),
      studioAssetsPlugin(portable),
      ...(portable ? [viteSingleFile({ removeViteModuleLoader: true })] : []),
    ],
    define: {
      "import.meta.env.VITE_PORTABLE_DEMO": JSON.stringify(String(portable)),
    },
    ...(portable ? { publicDir: false, build: { sourcemap: false } } : {}),
  };
});
