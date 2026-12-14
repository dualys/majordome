import { useState, type FormEvent } from 'react'
import { api, formatDate, isActive, isOverdue, type CurrentGoals, type Project, type Task } from '../lib'

export function ProjectPlan({
  project,
  tasks,
  period,
  goal,
  onProjectSaved,
  onGoalSaved,
}: {
  project: Project
  tasks: Task[]
  period: Pick<CurrentGoals, 'year' | 'quarter'> | null
  goal: string
  onProjectSaved: () => Promise<void>
  onGoalSaved: () => Promise<void>
}) {
  const [description, setDescription] = useState(project.description ?? '')
  const [objectives, setObjectives] = useState(goal)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null)
  const [history, setHistory] = useState<{ year: number; quarter: number; content: string }[] | null>(null)

  async function loadHistory() {
    setMessage(null)
    try {
      const all = await api<{ year: number; quarter: number; content: string }[]>(
        `/projects/${project.id}/quarter-goals`,
      )
      setHistory(all.filter((item) =>
        period && (item.year < period.year || (item.year === period.year && item.quarter < period.quarter)),
      ))
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Impossible de charger l'historique.", error: true })
    }
  }

  async function saveDescription(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setMessage(null)
    try {
      await api(`/projects/${project.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ description: description.trim() || null }),
      })
      await onProjectSaved()
      setMessage({ text: 'Description enregistrée.', error: false })
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "L'enregistrement a échoué.", error: true })
    } finally {
      setSaving(false)
    }
  }

  async function saveObjectives(event: FormEvent) {
    event.preventDefault()
    if (!period || !objectives.trim()) {
      setMessage({ text: 'Indiquez au moins un objectif.', error: true })
      return
    }
    setSaving(true)
    setMessage(null)
    try {
      await api(`/projects/${project.id}/quarter-goal`, {
        method: 'PUT',
        body: JSON.stringify({ ...period, content: objectives.trim() }),
      })
      await onGoalSaved()
      setMessage({ text: 'Objectifs enregistrés.', error: false })
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "L'enregistrement a échoué.", error: true })
    } finally {
      setSaving(false)
    }
  }

  const next = tasks
    .filter((task) => task.project_id === project.id && isActive(task))
    .sort((a, b) => b.priority - a.priority || (a.due_at ?? '\uffff').localeCompare(b.due_at ?? '\uffff'))[0]
  const advice = !goal
    ? 'Définissez les grands objectifs de ce trimestre, puis choisissez une première étape concrète.'
    : next
      ? isOverdue(next)
        ? `L'ouvrage « ${next.title} » est en retard. Terminez-le ou fixez une nouvelle échéance dans ce trimestre.`
        : `Pour avancer vers vos objectifs, commencez par « ${next.title} » (${formatDate(next.due_at)}), puis vérifiez votre progression.`
      : 'Découpez vos objectifs en petites étapes et consignez un premier ouvrage pour ce projet.'

  return (
    <details className="project-plan">
      <summary>Description et objectifs</summary>
      <p className="muted">Créé le {new Date(project.created_at).toLocaleDateString('fr-FR', {
        day: 'numeric', month: 'long', year: 'numeric',
      })}</p>
      <form className="project-plan-form" onSubmit={(event) => void saveDescription(event)}>
        <label>
          Description facultative
          <textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={2} />
        </label>
        <button type="submit" className="ghost" disabled={saving}>Enregistrer la description</button>
      </form>
      {period && (
        <>
          <form className="project-plan-form" onSubmit={(event) => void saveObjectives(event)}>
            <label>
              Objectifs de l’année {period.quarter} · {period.year}
              <textarea
                value={objectives}
                onChange={(event) => setObjectives(event.target.value)}
                placeholder="Un grand objectif par ligne"
                rows={3}
                required
              />
            </label>
            <button type="submit" className="ghost" disabled={saving}>Enregistrer les objectifs</button>
          </form>
          <p className="project-advice"><strong>Conseil du majordome</strong><br />{advice}</p>
          <button type="button" className="ghost project-history-button" onClick={() => void loadHistory()}>
            Voir les trimestres précédents
          </button>
          {history && (history.length === 0 ? (
            <p className="muted">Aucun objectif précédent.</p>
          ) : (
            <ul className="project-history">
              {history.map((item) => (
                <li key={`${item.year}-${item.quarter}`}>
                  <strong>Trimestre {item.quarter} · {item.year}</strong>
                  <p>{item.content}</p>
                </li>
              ))}
            </ul>
          ))}
        </>
      )}
      {message && <p className={message.error ? 'warn' : 'muted'} role={message.error ? 'alert' : 'status'}>{message.text}</p>}
    </details>
  )
}
