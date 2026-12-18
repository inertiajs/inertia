#!/usr/bin/env node
import { readFileSync } from 'fs'
import esbuild from 'esbuild'
import { nodeExternalsPlugin } from 'esbuild-node-externals'

const watch = process.argv.slice(1).includes('--watch')
const withDeps = process.argv.slice(1).includes('--with-deps')

// For regular builds, externalize all dependencies to keep the bundle size small (using nodeExternalsPlugin).
// For builds with dependencies, only externalize peer dependencies and bundle everything
// else so we can check ES2022 compatibility without checking framework code.
let externalDependencies = undefined

if (withDeps) {
  const pkg = JSON.parse(readFileSync('./package.json', 'utf8'))
  externalDependencies = Object.keys(pkg.peerDependencies || {})
}

const config = {
  bundle: true,
  minify: false,
  sourcemap: !withDeps,
  target: 'es2022',
  external: externalDependencies,
  plugins: [
    ...(withDeps ? [] : [nodeExternalsPlugin()]),
    {
      name: 'inertia',
      setup(build) {
        let count = 0
        build.onEnd(() => {
          if (count++ !== 0) {
            console.log(`Rebuilding ${build.initialOptions.entryPoints} (${build.initialOptions.format})…`)
          }
        })
      },
    },
  ],
}

const builds = [
  { entryPoints: ['src/index.ts'], format: 'esm', outfile: 'dist/index.js', platform: 'browser' },
  { entryPoints: ['src/server.ts'], format: 'esm', outfile: 'dist/server.js', platform: 'node' },
  { entryPoints: ['src/echo.ts'], format: 'esm', outfile: 'dist/echo.js', platform: 'browser' },
]

await Promise.all(
  builds.map(async (build) => {
    const context = await esbuild.context({ ...config, ...build })

    if (watch) {
      console.log(`Watching ${build.entryPoints} (${build.format})…`)
      await context.watch()
    } else {
      await context.rebuild()
      await context.dispose()
      console.log(`Built ${build.entryPoints} (${build.format}) ${withDeps ? '(with-deps)' : ''}…`)
    }
  }),
)
