import { useCallback, useEffect, useRef, useState } from 'react'
import { ProjectPlan } from './ProjectPlan'
import { Ring } from './Ring'
import { api, type CurrentGoals, type Project, type Task } from '../lib'

type Stats = { id: number | null; name: string; done: number; total: number }
const PAGE_SIZE = 5

function statsFor(projects: Project[], tasks: Task[]): Stats[] {
  const counts = new Map<number | null, { done: number; total: number }>()
  for (const task of tasks) {
    if (task.status === 'cancelled') continue
    const count = counts.get(task.project_id) ?? { done: 0, total: 0 }
    count.total += 1
    if (task.status === 'done') count.done += 1
    counts.set(task.project_id, count)
  }
  const count = (id: number | null) => counts.get(id) ?? { done: 0, total: 0 }
  const list = projects.map((p) => ({ id: p.id, name: p.name, ...count(p.id) }))
  const loose = { id: null, name: 'Sans projet', ...count(null) }
  return loose.total > 0 ? [...list, loose] : list
}

function normalizeSearch(value: string) {
  return value.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('fr')
}

export function ProjectCards({
  projects,
  tasks,
  selectedQuarter,
  onSelectQuarter,
  onImported,
}: {
  projects: Project[]
  tasks: Task[]
  selectedQuarter: number
  onSelectQuarter: (quarter: number) => void
  onImported: () => Promise<void>
}) {
  const fileInput = useRef<HTMLInputElement>(null)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [importing, setImporting] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [importResult, setImportResult] = useState<{ message: string; error: boolean } | null>(null)
  const [goals, setGoals] = useState<CurrentGoals | null>(null)
  const [goalsError, setGoalsError] = useState<string | null>(null)
  const refreshGoals = useCallback(async () => {
    try {
      const current = await api<CurrentGoals>('/project-goals')
      setGoals(current)
      setGoalsError(null)
    } catch (error) {
      setGoalsError(error instanceof Error ? error.message : 'Impossible de charger les objectifs.')
    }
  }, [])

  useEffect(() => {
    void refreshGoals()
    const timer = window.setInterval(() => void refreshGoals(), 60_000)
    return () => window.clearInterval(timer)
  }, [refreshGoals])

  const stats = statsFor(projects, tasks)
  const query = normalizeSearch(search)
  const filtered = stats.filter((s) => normalizeSearch(s.name).includes(query))
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount)
  const start = (currentPage - 1) * PAGE_SIZE
  const visible = filtered.slice(start, start + PAGE_SIZE)
  const missingGoals = goals ? projects.filter((project) => !goals.goals.some((goal) => goal.project_id === project.id && goal.quarter === selectedQuarter)).length : 0

  function clearSearch() {
    setSearch('')
    setPage(1)
  }

  async function importProjects(file: File) {
    setImporting(true)
    setImportResult(null)
    let imported = 0
    try {
      const contents: unknown = JSON.parse(await file.text())
      if (!Array.isArray(contents) || contents.some((name) => typeof name !== 'string' || !name.trim())) {
        throw new Error('Le fichier doit contenir une liste JSON de noms de projets non vides.')
      }

      const existing = await api<Project[]>('/projects')
      const names = new Set(existing.map((project) => project.name.trim().toLocaleLowerCase('fr')))
      let skipped = 0
      for (const rawName of contents) {
        const name = rawName.trim()
        const key = name.toLocaleLowerCase('fr')
        if (names.has(key)) {
          skipped += 1
          continue
        }
        await api('/projects', { method: 'POST', body: JSON.stringify({ name }) })
        names.add(key)
        imported += 1
      }
      setImportResult({
        message: `${imported} projet${imported !== 1 ? 's' : ''} importé${imported !== 1 ? 's' : ''}, ${skipped} doublon${skipped !== 1 ? 's' : ''} ignoré${skipped !== 1 ? 's' : ''}.`,
        error: false,
      })
    } catch (error) {
      const message = error instanceof SyntaxError
        ? 'Le fichier JSON est invalide.'
        : error instanceof Error ? error.message : "L'import a échoué."
      setImportResult({
        message: `${message}${imported > 0 ? ` ${imported} projet${imported > 1 ? 's ont été importés' : ' a été importé'} avant l'erreur.` : ''}`,
        error: true,
      })
    } finally {
      if (imported > 0) await onImported()
      setImporting(false)
    }
  }

  async function exportProjects() {
    setExporting(true)
    setImportResult(null)
    try {
      const currentProjects = await api<Project[]>('/projects')
      const content = JSON.stringify(currentProjects.map((project) => project.name), null, 2)
      const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }))
      const link = document.createElement('a')
      link.href = url
      link.download = 'projets.json'
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 0)
    } catch (error) {
      setImportResult({
        message: error instanceof Error ? error.message : "L'export a échoué.",
        error: true,
      })
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="project-directory">
      <div className="project-search" role="search">
        <input
          type="search"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value)
            setPage(1)
          }}
          placeholder="Rechercher un projet"
          aria-label="Rechercher un projet"
        />
        <input
          ref={fileInput}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(event) => {
            const file = event.currentTarget.files?.[0]
            event.currentTarget.value = ''
            if (file) void importProjects(file)
          }}
        />
        <button type="button" className="ghost" disabled={importing || exporting} onClick={() => fileInput.current?.click()}>
          {importing ? 'Import…' : 'Importer'}
        </button>
        <button type="button" className="ghost" disabled={importing || exporting} onClick={() => void exportProjects()}>
          {exporting ? 'Export…' : 'Exporter'}
        </button>
      </div>
      {importResult && (
        <p className={`project-import-result${importResult.error ? ' warn' : ' muted'}`} role={importResult.error ? 'alert' : 'status'}>
          {importResult.message}
        </p>
      )}
      {goals && (
        <div className="project-period">
          <div className="project-period-heading">
            <span>Vos 4 années de 3 mois</span>
            <strong>{goals.year}</strong>
          </div>
          <div className="project-period-options" role="group" aria-label="Choisir une période">
            {[1, 2, 3, 4].map((quarter) => (
              <button
                key={quarter}
                type="button"
                className={`project-period-option${selectedQuarter === quarter ? ' selected' : ''}`}
                aria-pressed={selectedQuarter === quarter}
                onClick={() => onSelectQuarter(quarter)}
              >
                <span>Année {quarter}</span>
                <small>{['Jan – Mar', 'Avr – Juin', 'Juil – Sept', 'Oct – Déc'][quarter - 1]}</small>
              </button>
            ))}
          </div>
        </div>
      )}
      {goalsError ? (
        <p className="warn project-goal-notice" role="alert">
          Objectifs indisponibles : {goalsError}{' '}
          <button type="button" className="project-clear" onClick={() => void refreshGoals()}>Réessayer</button>
        </p>
      ) : goals && (
        <p className="project-goal-notice muted">
          Année {selectedQuarter} · {goals.year} — {projects.length === 0
            ? 'créez un projet pour définir ses objectifs.'
            : missingGoals > 0
            ? `définissez les objectifs de ${missingGoals} projet${missingGoals > 1 ? 's' : ''}.`
            : 'tous les projets ont leurs objectifs.'}
        </p>
      )}

      <div className="project-summary" aria-live="polite">
        <span>
          {filtered.length} projet{filtered.length !== 1 ? 's' : ''}
          {search && ` trouvé${filtered.length !== 1 ? 's' : ''}`}
        </span>
        {search && <button type="button" className="project-clear" onClick={clearSearch}>Effacer la recherche</button>}
      </div>

      {visible.length > 0 ? (
        <div className="projects">
          {visible.map((s) => {
            const ratio = s.total ? s.done / s.total : 0
            const project = projects.find((item) => item.id === s.id)
            const goal = goals?.goals.find((item) => item.project_id === s.id && item.quarter === selectedQuarter)?.content ?? ''
            return (
              <article key={s.id ?? 'none'} className="project">
                <div className="project-overview">
                  <Ring value={ratio} size={56} stroke={6}>
                    <span className="ring-small">{Math.round(ratio * 100)}%</span>
                  </Ring>
                  <div className="project-info">
                    <h3>{s.name}</h3>
                    {project?.description && <p className="project-description">{project.description}</p>}
                    <p className="muted">
                      {s.total === 0
                        ? 'Aucun ouvrage'
                        : `${s.done} sur ${s.total} accompli${s.done > 1 ? 's' : ''}`}
                    </p>
                  </div>
                  {project && goals && !goalsError && (
                    <span className={`project-status${goal ? ' planned' : ''}`}>
                      {goal ? 'Planifié' : 'À définir'}
                    </span>
                  )}
                </div>
                {project && (
                  <ProjectPlan
                    key={`${project.id}-${goals?.year}-${selectedQuarter}`}
                    project={project}
                    tasks={tasks}
                    period={goalsError || !goals ? null : { year: goals.year, quarter: selectedQuarter }}
                    goal={goal}
                    onProjectSaved={onImported}
                    onGoalSaved={refreshGoals}
                  />
                )}
              </article>
            )
          })}
        </div>
      ) : (
        <p className="project-empty muted">
          {search ? 'Aucun projet ne correspond à votre recherche.' : "Aucun projet pour l'instant. Créez-en un, messire."}
        </p>
      )}

      {pageCount > 1 && (
        <nav className="project-pagination" aria-label="Pagination des projets">
          <button type="button" className="ghost" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>
            Précédent
          </button>
          <span aria-live="polite">Page {currentPage} / {pageCount}</span>
          <button type="button" className="ghost" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>
            Suivant
          </button>
        </nav>
      )}
    </div>
  )
}
