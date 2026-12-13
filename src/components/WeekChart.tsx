import { dayKey, type Task } from '../lib'

/** Barres des tâches accomplies sur les sept derniers jours. */
export function WeekChart({ tasks }: { tasks: Task[] }) {
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = new Date()
    date.setDate(date.getDate() - (6 - i))
    return date
  })
  const counts = days.map(
    (day) =>
      tasks.filter(
        (t) => t.completed_at && dayKey(new Date(t.completed_at)) === dayKey(day),
      ).length,
  )
  const max = Math.max(1, ...counts)
  const total = counts.reduce((a, b) => a + b, 0)
  const width = 320
  const height = 130
  const slot = width / 7

  return (
    <div>
      <p className="big">
        {total} <small>accomplie{total > 1 ? 's' : ''} cette semaine</small>
      </p>
      <svg viewBox={`0 0 ${width} ${height}`} className="chart" role="img" aria-label="Tâches accomplies par jour">
        {counts.map((count, i) => {
          const barHeight = (count / max) * 80
          return (
            <g key={i}>
              <rect
                x={i * slot + slot * 0.2}
                y={95 - Math.max(barHeight, 3)}
                width={slot * 0.6}
                height={Math.max(barHeight, 3)}
                rx={6}
                fill={count ? 'url(#gold)' : 'var(--track)'}
              />
              {count > 0 && (
                <text x={i * slot + slot / 2} y={95 - barHeight - 6} textAnchor="middle" className="chart-count">
                  {count}
                </text>
              )}
              <text x={i * slot + slot / 2} y={118} textAnchor="middle" className="chart-label">
                {days[i].toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '')}
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}
