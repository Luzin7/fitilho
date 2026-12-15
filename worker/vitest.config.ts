import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({ resolve: { alias: {
  '@app': fileURLToPath(new URL('./src/app.ts', import.meta.url)),
  '@shared': fileURLToPath(new URL('./src/shared', import.meta.url)),
  '@modules': fileURLToPath(new URL('./src/modules', import.meta.url)),
} } });
