import { build } from 'esbuild'
import { build as vite } from 'vite'
import { cpSync, rmSync } from 'node:fs'
rmSync('dist', { recursive: true, force: true })
const common = { bundle: true, platform: 'node', format: 'cjs', target: 'node22', external: ['electron'], logLevel: 'warning', legalComments: 'none', minify: true, keepNames: true }
await Promise.all([
  build({ ...common, entryPoints: ['src/main/index.ts'], outfile: 'dist/main/index.cjs' }),
  build({ ...common, entryPoints: ['src/preload/index.ts'], outfile: 'dist/preload/index.cjs' }),
  vite({ logLevel: 'warn' })
])
cpSync('drizzle', 'dist/drizzle', { recursive: true })
