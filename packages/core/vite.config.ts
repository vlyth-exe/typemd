import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import dts from 'vite-plugin-dts'
import { viteStaticCopy } from 'vite-plugin-static-copy'

const root = dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  plugins: [
    dts({
      include: ['src'],
      exclude: ['src/**/*.test.ts'],
    }),
    viteStaticCopy({
      targets: [{ src: 'styles/typemd.css', dest: '' }],
    }),
  ],
  build: {
    lib: {
      entry: resolve(root, 'src/index.ts'),
      name: 'Typemd',
      formats: ['es', 'umd'],
      fileName: (format) => `typemd.${format}.js`,
    },
    sourcemap: true,
  },
})
