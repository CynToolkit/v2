import { fileURLToPath, URL } from "node:url";

import { defineConfig, type Plugin } from "vite";
import vue from "@vitejs/plugin-vue";
import Icons from "unplugin-icons/vite";

function cspConnectOrigins() {
  const origins = new Set([
    "'self'",
    "https://api.github.com",
    "https://cloud.umami.is",
    "https://tally.so",
  ]);

  return [...origins].join(" ");
}

function reportOnlyCsp(): Plugin {
  const policy = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'self'",
    "form-action 'self'",
    "script-src 'self' https://cloud.umami.is https://tally.so",
    "script-src-attr 'none'",
    "style-src 'self' https://fonts.googleapis.com",
    "style-src-attr 'none'",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob:",
    `connect-src ${cspConnectOrigins()}`,
    "frame-src 'self' https://www.youtube.com https://tally.so",
    "worker-src 'self'",
  ].join("; ");

  return {
    name: "hosted-website-csp-report-only",
    apply: "build",
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "_headers",
        source: `/*\n  Referrer-Policy: no-referrer\n  Content-Security-Policy-Report-Only: ${policy}\n`,
      });
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig(() => {
  const plugins = [vue(), Icons(), reportOnlyCsp()];

  return {
    plugins,
    server: {
      port: 3000,
    },
    resolve: {
      alias: {
        "@": fileURLToPath(new URL("./src", import.meta.url)),
      },
    },
  };
});
