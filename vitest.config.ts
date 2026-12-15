import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config.ts';
export default mergeConfig(viteConfig,defineConfig({test:{environment:'node',maxWorkers:2,exclude:['**/node_modules/**','**/dist/**','worker/**']}}));
