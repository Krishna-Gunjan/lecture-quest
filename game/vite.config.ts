// npm run dev   -> the game at http://localhost:5173/ (review page at /review.html)
// npm run build -> dist/, with public/lectures/ copied beside it
import { defineConfig } from 'vitest/config';
import { resolve } from 'node:path';

export default defineConfig({
  base: './',
  // Built lectures (spec.json + the lecture video) are runtime data, served from public/.
  publicDir: 'public',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: { main: resolve(import.meta.dirname, 'index.html'), review: resolve(import.meta.dirname, 'review.html') },
    },
  },
  server: { port: 5173, strictPort: true },
  test: { include: ['tests/unit/**/*.test.ts', 'tests/content/**/*.test.ts'] },
});
