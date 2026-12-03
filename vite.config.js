import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import vercel from './vercel.json' with { type: 'json' };

export default defineConfig({
  plugins: [react(), tailwind()],
  base: './',
  build: {
    assetsInlineLimit: 0,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'editor', test: /node_modules\/(?:@codemirror|@lezer)\// },
            { name: 'duckdb', test: /node_modules\/(?:@duckdb|apache-arrow)\// },
            { name: 'chart-renderer', test: /node_modules\/zrender\// },
          ],
        },
      },
    },
  },
  preview: { headers: Object.fromEntries(vercel.headers[0].headers.map(({ key, value }) => [key, value])) },
});
