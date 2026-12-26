import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{ name: "catalogs", test: /\/locales\/.*\.json$/ }],
        },
      },
    },
  },
  server: { proxy: { "/api": "http://127.0.0.1:18728" } },
});
