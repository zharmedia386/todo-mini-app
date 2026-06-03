import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const DATA_FILE = resolve(__dirname, 'data/todos.json')

// Read the ledger off disk, seeding an empty store on first run.
async function readStore() {
  if (!existsSync(DATA_FILE)) {
    await mkdir(dirname(DATA_FILE), { recursive: true })
    await writeFile(DATA_FILE, '[]', 'utf8')
    return []
  }
  const raw = await readFile(DATA_FILE, 'utf8')
  return JSON.parse(raw || '[]')
}

async function writeStore(todos) {
  await mkdir(dirname(DATA_FILE), { recursive: true })
  await writeFile(DATA_FILE, JSON.stringify(todos, null, 2), 'utf8')
}

function readBody(req) {
  return new Promise((res) => {
    let data = ''
    req.on('data', (chunk) => (data += chunk))
    req.on('end', () => res(data ? JSON.parse(data) : {}))
  })
}

function send(res, status, payload) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(payload))
}

// File-backed CRUD API so the client behaves like a real app talking to a DB.
function jsonCrudApi() {
  return {
    name: 'json-crud-api',
    configureServer(server) {
      server.middlewares.use('/api/todos', async (req, res) => {
        try {
          const url = new URL(req.url, 'http://localhost')
          const id = url.pathname.replace(/^\//, '') // segment after /api/todos/
          let todos = await readStore()

          if (req.method === 'GET') {
            return send(res, 200, todos)
          }

          if (req.method === 'POST') {
            const { text } = await readBody(req)
            const clean = (text || '').trim()
            if (!clean) return send(res, 400, { error: 'text required' })
            const todo = {
              id: `${Date.now()}-${Math.round(Math.random() * 1e6)}`,
              text: clean,
              done: false,
              createdAt: new Date().toISOString(),
            }
            todos.push(todo)
            await writeStore(todos)
            return send(res, 201, todo)
          }

          if (req.method === 'PUT' && id === 'reorder') {
            const { ids } = await readBody(req)
            const byId = new Map(todos.map((t) => [t.id, t]))
            todos = ids.map((i) => byId.get(i)).filter(Boolean)
            await writeStore(todos)
            return send(res, 200, todos)
          }

          if (req.method === 'PATCH' && id) {
            const patch = await readBody(req)
            const idx = todos.findIndex((t) => t.id === id)
            if (idx === -1) return send(res, 404, { error: 'not found' })
            todos[idx] = { ...todos[idx], ...patch, id: todos[idx].id }
            await writeStore(todos)
            return send(res, 200, todos[idx])
          }

          if (req.method === 'DELETE' && id) {
            const next = todos.filter((t) => t.id !== id)
            await writeStore(next)
            return send(res, 200, { id })
          }

          send(res, 405, { error: 'method not allowed' })
        } catch (err) {
          send(res, 500, { error: String(err) })
        }
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), jsonCrudApi()],
})
