import { useEffect, useRef, useState } from 'react'

const API = '/api/todos'

function initialTheme() {
  const saved = localStorage.getItem('theme')
  if (saved === 'light' || saved === 'dark') return saved
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export default function App() {
  const [todos, setTodos] = useState([])
  const [draft, setDraft] = useState('')
  const [loading, setLoading] = useState(true)
  const [editingId, setEditingId] = useState(null)
  const [editText, setEditText] = useState('')
  const [theme, setTheme] = useState(initialTheme)

  // Persist choice and drive CSS via the data-theme attribute on <html>
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    localStorage.setItem('theme', theme)
  }, [theme])

  const dragIndex = useRef(null)
  const overIndex = useRef(null)
  const [dragging, setDragging] = useState(null)

  const [theme, setTheme] = useState(getInitialTheme)

  useEffect(() => {
    const root = document.documentElement
    root.classList.toggle('dark', theme === 'dark')
    root.classList.toggle('light', theme === 'light')
    localStorage.setItem('ledger-theme', theme)
  }, [theme])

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
    setTodos((prev) => {
      const next = [...prev]
      const [moved] = next.splice(dragIndex.current, 1)
      next.splice(index, 0, moved)
      dragIndex.current = index
      return next
    })
  }

  async function onDragEnd() {
    dragIndex.current = null
    overIndex.current = null
    setDragging(null)
    await fetch(`${API}/reorder`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids: todos.map((t) => t.id) }),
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
      <button
        className="theme-toggle"
        onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
      >
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
          {theme === 'dark' ? (
            <path d="M12 3a9 9 0 1 0 9 9 7 7 0 0 1-9-9z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
          ) : (
            <>
              <circle cx="12" cy="12" r="4.5" stroke="currentColor" strokeWidth="1.5" />
              <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </>
          )}
        </svg>
      </button>
        title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
      >
        {theme === 'dark' ? (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
          </svg>
        )}
      </button>

      <header className="masthead">
        <p className="masthead__rule">No. {String(todos.length).padStart(3, '0')} &middot; Established MMXXVI</p>
        <h1 className="masthead__title">The Daily Ledger</h1>
        <p className="masthead__date">{today}</p>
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
