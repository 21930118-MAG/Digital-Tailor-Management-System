import { defineConfig, loadEnv, normalizePath } from "vite";
import react from "@vitejs/plugin-react";
import { viteSingleFile } from "vite-plugin-singlefile";
import { studioAssetsPlugin } from "./build/studioAssetsPlugin.js";
export default defineConfig(({ mode }) => {
  const portable = mode === "demo";
  const port = loadEnv(mode, process.cwd(), "PORT").PORT || "3000";
  const proxy = { "/api": { target: "http://127.0.0.1:" + port } };
  const privateFolders = [".tools", "tmp", "server"].map(
    (name) => `${normalizePath(process.cwd())}/${name}/**`,
  );
  return {
    server: {
      proxy,
      fs: {
        deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", ...privateFolders],
      },
      watch: { ignored: privateFolders },
    },
    preview: { proxy },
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
