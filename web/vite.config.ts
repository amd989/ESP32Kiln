import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { compression } from "vite-plugin-compression2";

// Dev server proxies /api and /ws to the kiln. Set KILN_HOST=<ip> in web/.env.local.
// Defaults to 192.168.4.1 (the kiln's own Wi-Fi access point).
export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const kilnHost = env.KILN_HOST || "192.168.4.1";
  if (command === "serve") {
    console.log(`[kiln] proxying /api and /ws to ${kilnHost}`);
  }

  return {
    server: {
      host: "::",
      port: 8080,
      proxy: {
        "/api": `http://${kilnHost}`,
        "/ws": { target: `ws://${kilnHost}`, ws: true },
      },
    },
    plugins: [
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
