import { useEffect, useRef, useState } from 'react'

const API = '/api/todos'

export default function App() {
  const [todos, setTodos] = useState([])
  const [draft, setDraft] = useState('')
  const [loading, setLoading] = useState(true)
  const [editingId, setEditingId] = useState(null)
  const [editText, setEditText] = useState('')
  const [darkMode, setDarkMode] = useState(() => {
    try { return localStorage.getItem('ledger-theme') === 'dark' } catch { return false }
  })

  const dragIndex = useRef(null)
  const overIndex = useRef(null)
  const [dragging, setDragging] = useState(null)

  // FIX #2: Track latest todos via ref so onDragEnd always has fresh data
  const todosRef = useRef(todos)
  useEffect(() => { todosRef.current = todos }, [todos])

  // Apply dark mode to <html> and persist preference
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', darkMode ? 'dark' : 'light')
    try { localStorage.setItem('ledger-theme', darkMode ? 'dark' : 'light') } catch { /* noop */ }
  }, [darkMode])

  useEffect(() => {
    ;(async () => {
      try {
        const res = await fetch(API)
        setTodos(await res.json())
      } finally {
        setLoading(false)
      }
    })()
  }, [])

  async function addTodo(event) {
    event.preventDefault()
    const text = draft.trim()
    if (!text) return
    setDraft('')
    const res = await fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    })
    const created = await res.json()
    setTodos((prev) => [...prev, created])
  }

  async function toggle(todo) {
    const next = { ...todo, done: !todo.done }
    setTodos((prev) => prev.map((t) => (t.id === todo.id ? next : t)))
    await fetch(`${API}/${todo.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ done: next.done }),
    })
  }

  async function remove(id) {
    setTodos((prev) => prev.filter((t) => t.id !== id))
    await fetch(`${API}/${id}`, { method: 'DELETE' })
  }

  function startEdit(todo) {
    setEditingId(todo.id)
    setEditText(todo.text)
  }

  async function commitEdit(id) {
    const text = editText.trim()
    setEditingId(null)
    if (!text) return
    setTodos((prev) => prev.map((t) => (t.id === id ? { ...t, text } : t)))
    await fetch(`${API}/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    })
  }

  // --- drag to reorder -------------------------------------------------
  function onDragStart(index) {
    dragIndex.current = index
    setDragging(index)
  }

  function onDragEnter(index) {
    overIndex.current = index
    if (dragIndex.current === null || dragIndex.current === index) return

    // FIX #1: Capture fromIndex BEFORE setTodos, then update ref OUTSIDE the
    // state updater. State updaters must be pure — mutating a ref inside one
    // is a side-effect that StrictMode's double-invocation will corrupt.
    const fromIndex = dragIndex.current
    dragIndex.current = index          // ← moved OUT of setTodos callback

    setTodos((prev) => {
      const next = [...prev]
      const [moved] = next.splice(fromIndex, 1)
      next.splice(index, 0, moved)
      return next
    })
  }

  async function onDragEnd() {
    dragIndex.current = null
    overIndex.current = null
    setDragging(null)

    // FIX #2: todosRef.current always holds the latest reordered list,
    // whereas the `todos` closure here captures the value from the last render
    // before any drag events mutated state.
    await fetch(`${API}/reorder`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids: todosRef.current.map((t) => t.id) }),
    })
  }

  const remaining = todos.filter((t) => !t.done).length
  const today = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })

  return (
    <main className="ledger">
      <header className="masthead">
        <p className="masthead__rule">No. {String(todos.length).padStart(3, '0')} &middot; Established MMXXVI</p>
        <h1 className="masthead__title">The Daily Ledger</h1>
        <p className="masthead__date">{today}</p>

        <button
          className="theme-toggle"
          onClick={() => setDarkMode((d) => !d)}
          aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
          title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          {darkMode ? (
            // Sun icon
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="4.5" />
              <line x1="12" y1="2"   x2="12" y2="5"   />
              <line x1="12" y1="19"  x2="12" y2="22"  />
              <line x1="2"  y1="12"  x2="5"  y2="12"  />
              <line x1="19" y1="12"  x2="22" y2="12"  />
              <line x1="4.93" y1="4.93"   x2="7.05" y2="7.05"   />
              <line x1="16.95" y1="16.95" x2="19.07" y2="19.07" />
              <line x1="4.93" y1="19.07"  x2="7.05" y2="16.95"  />
              <line x1="16.95" y1="7.05"  x2="19.07" y2="4.93"  />
            </svg>
          ) : (
            // Moon icon
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
            </svg>
          )}
        </button>
      </header>

      <form className="compose" onSubmit={addTodo}>
        <span className="compose__mark">&#10022;</span>
        <input
          className="compose__input"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Record an entry for today&hellip;"
          aria-label="New entry"
        />
        <button className="compose__add" type="submit">
          Enter
        </button>
      </form>

      <section className="entries" aria-busy={loading}>
        {loading ? (
          <p className="empty">Unfolding the ledger&hellip;</p>
        ) : todos.length === 0 ? (
          <p className="empty">The page is blank. Begin above.</p>
        ) : (
          <ul className="entries__list">
            {todos.map((todo, index) => (
              <li
                key={todo.id}
                className={[
                  'entry',
                  todo.done ? 'entry--done' : '',
                  dragging === index ? 'entry--dragging' : '',
                ]
                  .join(' ')
                  .trim()}
                draggable
                onDragStart={() => onDragStart(index)}
                onDragEnter={() => onDragEnter(index)}
                onDragOver={(e) => e.preventDefault()}
                onDragEnd={onDragEnd}
              >
                <span className="entry__grip" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>

                <button
                  className="entry__check"
                  onClick={() => toggle(todo)}
                  aria-label={todo.done ? 'Mark as undone' : 'Mark as done'}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M4 12.5l5 5L20 6" />
                  </svg>
                </button>

                {editingId === todo.id ? (
                  <input
                    className="entry__edit"
                    value={editText}
                    autoFocus
                    onChange={(e) => setEditText(e.target.value)}
                    onBlur={() => commitEdit(todo.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitEdit(todo.id)
                      if (e.key === 'Escape') setEditingId(null)
                    }}
                  />
                ) : (
                  <span
                    className="entry__text"
                    onDoubleClick={() => startEdit(todo)}
                    title="Double-click to amend"
                  >
                    {todo.text}
                  </span>
                )}

                <span className="entry__no">{String(index + 1).padStart(2, '0')}</span>

                <button
                  className="entry__strike"
                  onClick={() => remove(todo.id)}
                  aria-label="Strike this entry"
                >
                  &times;
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <footer className="colophon">
        <span className="colophon__tally">
          {remaining} {remaining === 1 ? 'entry' : 'entries'} outstanding
        </span>
        <span className="colophon__note">Drag to reorder &middot; double-click to amend</span>
      </footer>
    </main>
  )
}
