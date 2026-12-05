import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { compression } from "vite-plugin-compression2";
import { kilnMock } from "./mock/kilnMock";

// Dev server talks to a kiln in one of two ways:
//   npm run dev:mock            in-process fake kiln (KILN_MOCK=1 via .env.mock), any login works
//   KILN_HOST=<ip> in .env.local, then npm run dev: proxy /api and /ws to a real kiln
// With neither set, proxies to 192.168.4.1 (the kiln's own Wi-Fi access point).
export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const useMock = env.KILN_MOCK === "1";
  const kilnHost = env.KILN_HOST || "192.168.4.1";
  if (command === "serve") {
    console.log(useMock ? "[kiln] using mock kiln (KILN_MOCK=1)" : `[kiln] proxying /api and /ws to ${kilnHost}`);
  }

  return {
    server: {
      host: "::",
      port: 8080,
      proxy: useMock
        ? undefined
        : {
            "/api": `http://${kilnHost}`,
            "/ws": { target: `ws://${kilnHost}`, ws: true },
          },
    },
    plugins: [
      useMock && kilnMock(),
      react(),
      compression({
        algorithms: ["gzip"],
        include: /\.(js|css|html)$/,
        deleteOriginalAssets: true,
      }),
    ],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
      dedupe: [
        "react",
        "react-dom",
        "react/jsx-runtime",
        "react/jsx-dev-runtime",
        "@tanstack/react-query",
        "@tanstack/query-core",
      ],
    },
    build: {
      outDir: "../data/www",
      emptyOutDir: true,
      assetsDir: "",
      rollupOptions: {
        output: {
          manualChunks: {
            vendor: ["react", "react-dom", "react-router-dom"],
            query: ["@tanstack/react-query"],
            charts: ["recharts"],
          },
        },
      },
    },
  };
});
