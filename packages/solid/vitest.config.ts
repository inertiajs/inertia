import solid from '@solidjs/vite-plugin'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    projects: [
      {
        plugins: [solid()],
        resolve: {
          conditions: ['development', 'browser'],
        },
        test: {
          name: 'client',
          environment: 'jsdom',
          globals: true,
          include: ['tests/**/*.test.{ts,tsx}'],
          exclude: ['tests/**/*.ssr.test.{ts,tsx}'],
        },
      },
      {
        plugins: [solid({ ssr: true })],
        resolve: {
          conditions: ['node', 'default'],
        },
        test: {
          name: 'ssr',
          environment: 'node',
          globals: true,
          include: ['tests/**/*.ssr.test.{ts,tsx}'],
        },
      },
    ],
  },
})
