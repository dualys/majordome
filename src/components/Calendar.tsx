import { useState } from 'react'
import { dayKey, isActive, isOverdue, PRIORITIES, type Task } from '../lib'

export function Calendar({ tasks }: { tasks: Task[] }) {
  const today = new Date()
  const [cursor, setCursor] = useState(new Date(today.getFullYear(), today.getMonth(), 1))
  const [selected, setSelected] = useState(dayKey(today))

  const byDay = new Map<string, Task[]>()
  for (const task of tasks) {
    if (!task.due_at || !isActive(task)) continue
    const key = dayKey(new Date(task.due_at))
    byDay.set(key, [...(byDay.get(key) ?? []), task])
  }

  // Lundi en premier.
  const offset = (cursor.getDay() + 6) % 7
  const daysInMonth = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate()
  const cells: (Date | null)[] = [
    ...Array.from({ length: offset }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => new Date(cursor.getFullYear(), cursor.getMonth(), i + 1)),
  ]
  const shift = (delta: number) =>
    setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + delta, 1))
  const chosen = byDay.get(selected) ?? []

  return (
    <div>
      <div className="cal-head">
        <button type="button" className="ghost" onClick={() => shift(-1)} aria-label="Mois précédent">
          ‹
        </button>
        <strong>{cursor.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}</strong>
        <button type="button" className="ghost" onClick={() => shift(1)} aria-label="Mois suivant">
          ›
        </button>
      </div>
      <div className="cal-grid">
        {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => (
          <span key={i} className="cal-dow">
            {d}
          </span>
        ))}
        {cells.map((date, i) => {
          if (!date) return <span key={i} />
          const key = dayKey(date)
          const list = byDay.get(key) ?? []
          const late = list.some((t) => isOverdue(t))
          return (
            <button
              key={i}
              type="button"
              className={`cal-day${key === dayKey(today) ? ' today' : ''}${key === selected ? ' selected' : ''}`}
              onClick={() => setSelected(key)}
            >
              {date.getDate()}
              <span className="dots">
                {list.slice(0, 3).map((t) => (
                  <i key={t.id} className={late ? 'late' : ''} />
                ))}
              </span>
            </button>
          )
        })}
      </div>
      <ul className="cal-list">
        {chosen.length === 0 ? (
          <li className="muted">Rien d'inscrit ce jour-là.</li>
        ) : (
          chosen.map((t) => (
            <li key={t.id}>
              <span>{t.title}</span>
              <span className="muted">{PRIORITIES[t.priority]}</span>
            </li>
          ))
        )}
      </ul>
    </div>
  )
}
