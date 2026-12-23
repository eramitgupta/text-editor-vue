import { existsSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vitest/config';

export default defineConfig({
    plugins: [
        vue({
            script: {
                fs: {
                    fileExists: (file) => existsSync(file) && statSync(file).isFile(),
                    readFile: (file) => readFileSync(file, 'utf8'),
                },
            },
        }),
    ],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    test: {
        include: ['tests/**/*.test.ts'],
        environment: 'happy-dom',
    },
});
