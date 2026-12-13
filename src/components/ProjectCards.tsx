import { Ring } from './Ring'
import type { Project, Task } from '../lib'

type Stats = { id: number | null; name: string; done: number; total: number }

function statsFor(projects: Project[], tasks: Task[]): Stats[] {
  const count = (id: number | null) => {
    const own = tasks.filter((t) => t.project_id === id && t.status !== 'cancelled')
    return { done: own.filter((t) => t.status === 'done').length, total: own.length }
  }
  const list = projects.map((p) => ({ id: p.id, name: p.name, ...count(p.id) }))
  const loose = { id: null, name: 'Sans projet', ...count(null) }
  return loose.total > 0 ? [...list, loose] : list
}

export function ProjectCards({ projects, tasks }: { projects: Project[]; tasks: Task[] }) {
  const stats = statsFor(projects, tasks)
  if (stats.length === 0) {
    return <p className="muted">Aucun projet pour l'instant. Ouvrez-en un, messire.</p>
  }
  return (
    <div className="projects">
      {stats.map((s) => {
        const ratio = s.total ? s.done / s.total : 0
        return (
          <article key={s.id ?? 'none'} className="project">
            <Ring value={ratio} size={72} stroke={7}>
              <span className="ring-small">{Math.round(ratio * 100)}%</span>
            </Ring>
            <div>
              <h3>{s.name}</h3>
              <p className="muted">
                {s.total === 0
                  ? 'Aucun ouvrage'
                  : `${s.done} sur ${s.total} accompli${s.done > 1 ? 's' : ''}`}
              </p>
            </div>
          </article>
        )
      })}
    </div>
  )
}
