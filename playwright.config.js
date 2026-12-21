import {defineConfig} from '@playwright/test'

export default defineConfig({
    testDir: 'tests/ui',
    use: {baseURL: 'http://127.0.0.1:18768', screenshot: 'only-on-failure', actionTimeout: 4000},
    expect: {timeout: 3000},
    workers: 2
})
