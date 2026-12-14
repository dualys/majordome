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
  const height = 150
  const slot = width / 7
  const labels = days.map((day) =>
    day.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', ''),
  )

  return (
    <div className="week-chart">
      <p className="big">
        {total} <small>ouvrage{total > 1 ? 's' : ''} accompli{total > 1 ? 's' : ''} sur 7 jours</small>
      </p>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="chart"
        role="img"
        aria-label={`Ouvrages accomplis par jour : ${labels.map((label, i) => `${label} ${counts[i]}`).join(', ')}`}
      >
        {counts.map((count, i) => {
          const barHeight = (count / max) * 96
          return (
            <g key={i}>
              <text x={i * slot + slot / 2} y={12} textAnchor="middle" className="chart-label">
                {labels[i]}
              </text>
              <text x={i * slot + slot / 2} y={33} textAnchor="middle" className="chart-count">
                {count}
              </text>
              <rect
                x={i * slot + slot * 0.2}
                y={46}
                width={slot * 0.6}
                height={96}
                rx={6}
                fill="var(--track)"
              />
              {count > 0 && <rect
                x={i * slot + slot * 0.2}
                y={142 - barHeight}
                width={slot * 0.6}
                height={barHeight}
                rx={6}
                fill="url(#gold)"
              />}
            </g>
          )
        })}
      </svg>
    </div>
  )
}
