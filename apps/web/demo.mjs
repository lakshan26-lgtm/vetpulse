import { createServer } from 'vite'

const server = await createServer({
  mode: 'demo',
  server: {
    host: '127.0.0.1',
    port: 5188,
    strictPort: true,
    cors: false,
    open: false,
  },
})
await server.listen()
server.printUrls()
