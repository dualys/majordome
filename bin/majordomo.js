#!/usr/bin/env node

import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const root = fileURLToPath(new URL('../', import.meta.url))
const server = await createServer({ root })

await server.listen().then(() => {
    server.printUrls()
    if (process.env.OPEN_BROWSER !== 'false') {
        server.openBrowser()
    }
})
