import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: '/',
  plugins: [react(), {
    name: 'fitilho-service-worker-version',
    apply: 'build',
    async closeBundle() {
      const cryptoModule = 'node:crypto';
      const fsModule = 'node:fs/promises';
      const { createHash } = await import(cryptoModule);
      const { readFile, writeFile } = await import(fsModule);
      const html = await readFile('dist/index.html');
      const path = 'dist/sw.js';
      const worker = await readFile(path, 'utf8');
      const version = createHash('sha256').update(html).update(worker).digest('hex').slice(0, 16);
      await writeFile(path, worker.replace('__BUILD_VERSION__', version));
    },
  }],
  resolve: {alias:{'@config':new URL('./src/config',import.meta.url).pathname,'@features':new URL('./src/features',import.meta.url).pathname,'@components':new URL('./src/components',import.meta.url).pathname,'@hooks':new URL('./src/hooks',import.meta.url).pathname,'@lib':new URL('./src/lib',import.meta.url).pathname,'@shared':new URL('./src/shared',import.meta.url).pathname,'@engine':new URL('./src/engine',import.meta.url).pathname}},
});
