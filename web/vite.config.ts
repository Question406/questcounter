import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { tsconfigPaths: true },
  build: {
    // Serve all fonts from this origin under the board's default CSP.
    assetsInlineLimit: 0,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{ name: "catalogs", test: /\/locales\/.*\.json$/ }],
        },
      },
    },
  },
  server: {
    proxy: {
      "/api": process.env.TRACKER_DEV_PROXY || "http://127.0.0.1:18728",
    },
  },
});
