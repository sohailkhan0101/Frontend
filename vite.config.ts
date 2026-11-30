import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
export default defineConfig(({ mode }) => {
  const { MATLOOB_API_PROXY_TARGET: target } = loadEnv(
    mode,
    process.cwd(),
    "MATLOOB_",
  );
  return {
    plugins: [react(), tailwindcss()],
    server: {
      allowedHosts: true,
      proxy: target
        ? {
            "/api/v1": { target, changeOrigin: true, cookieDomainRewrite: "" },
          }
        : undefined,
    },
  };
});
