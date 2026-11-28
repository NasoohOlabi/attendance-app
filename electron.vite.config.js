import { defineConfig, externalizeDepsPlugin } from "electron-vite";
import { fileURLToPath } from "node:url";

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    build: {
      rollupOptions: {
        output: {
          format: "cjs",
          entryFileNames: "[name].cjs",
        },
      },
    },
  },
  renderer: {
    server: {
      host: "127.0.0.1",
      port: 5173,
      strictPort: true,
      cors: { origin: /^(file:\/\/|null)$/ },
      fs: { allow: [fileURLToPath(new URL("./src/renderer", import.meta.url))] },
    },
  },
});
