import {
  useCallback,
  useEffect,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from 'react'
import './App.css'
import { Calendar } from './components/Calendar'
import { ProjectCards } from './components/ProjectCards'
import { GoldGradient, Ring } from './components/Ring'
import { WeekChart } from './components/WeekChart'
import {
  api,
  currentQuarterDates,
  dayKey,
  formatDate,
  isActive,
  isOverdue,
  PRIORITIES,
  taskInQuarter,
  type Briefing,
  type Memory,
  type Settings,
  type Project,
  type Task,
  type TaskStatus,
} from './lib'

function subscribeToClock(onChange: () => void) {
  const interval = window.setInterval(onChange, 60_000)
  return () => window.clearInterval(interval)
}

function getIsDaytime() {
  const hour = new Date().getHours()
  return hour >= 6 && hour < 18
}

function getToday() {
  return dayKey(new Date())
}

function App() {
  const isDaytime = useSyncExternalStore(subscribeToClock, getIsDaytime)
  const today = useSyncExternalStore(subscribeToClock, getToday)
  const [briefing, setBriefing] = useState<Briefing | null>(null)
  const [tasks, setTasks] = useState<Task[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [memories, setMemories] = useState<Memory[]>([])
  const [settings, setSettings] = useState<Settings | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [priority, setPriority] = useState(1)
  const [projectId, setProjectId] = useState('')
  const [editingTaskId, setEditingTaskId] = useState<number | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editDueDate, setEditDueDate] = useState('')
  const [editPriority, setEditPriority] = useState(1)
  const [editProjectId, setEditProjectId] = useState('')
  const [newProject, setNewProject] = useState('')
  const [newProjectDescription, setNewProjectDescription] = useState('')
  const [chosenQuarter, setChosenQuarter] = useState<number | null>(null)
  const [message, setMessage] = useState('')
  const [reply, setReply] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    try {
      const [b, t, p, m, st] = await Promise.all([
        api<Briefing>('/briefing'),
        api<Task[]>('/tasks'),
        api<Project[]>('/projects'),
        api<Memory[]>('/memories'),
        api<Settings>('/settings'),
      ])
      setMemories(m)
      setSettings(st)
      setBriefing(b)
      setTasks(t)
      setProjects(p)
      setError(null)
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Le majordome est injoignable. Intendant est-il lancé ?',
      )
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh, today])

  async function run(action: () => Promise<unknown>) {
    try {
      await action()
      await refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Une erreur est survenue.')
    }
  }

  function talk(event: FormEvent) {
    event.preventDefault()
    const text = message.trim()
    if (!text) return
    void run(async () => {
      const answer = await api<{ reply: string }>('/assistant/message', {
        method: 'POST',
        body: JSON.stringify({ message: text }),
      })
      setReply(answer.reply)
      setMessage('')
    })
  }

  function addTask(event: FormEvent) {
    event.preventDefault()
    if (!title.trim()) return
    void run(async () => {
      await api('/tasks', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          priority,
          project_id: projectId ? Number(projectId) : null,
          due_at: new Date(`${dueDate}T18:00:00`).toISOString(),
        }),
      })
      setTitle('')
      setDueDate('')
      setPriority(1)
    })
  }

  function addProject(event: FormEvent) {
    event.preventDefault()
    if (!newProject.trim()) return
    void run(async () => {
      await api('/projects', {
        method: 'POST',
        body: JSON.stringify({
          name: newProject.trim(),
          description: newProjectDescription.trim() || null,
        }),
      })
      setNewProject('')
      setNewProjectDescription('')
    })
  }

  function changeSettings(change: Partial<Settings>) {
    void run(() =>
      api('/settings', { method: 'PATCH', body: JSON.stringify(change) }),
    )
  }

  function setStatus(id: number, status: TaskStatus) {
    void run(() =>
      api(`/tasks/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    )
  }

  function editTask(task: Task) {
    setEditingTaskId(task.id)
    setEditTitle(task.title)
    setEditDueDate(task.due_at ? dayKey(new Date(task.due_at)) : '')
    setEditPriority(task.priority)
    setEditProjectId(task.project_id === null ? '' : String(task.project_id))
  }

  function saveTask(event: FormEvent, id: number) {
    event.preventDefault()
    if (!editTitle.trim()) {
      setError('Un ouvrage doit avoir un titre.')
      return
    }
    const task = tasks.find((item) => item.id === id)
    if (!task) {
      setError("Cet ouvrage n'existe plus.")
      return
    }
    const previousDueDate = task.due_at ? dayKey(new Date(task.due_at)) : ''
    void run(async () => {
      await api(`/tasks/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: editTitle.trim(),
          priority: editPriority,
          project_id: editProjectId ? Number(editProjectId) : null,
          ...(editDueDate === previousDueDate ? {} : {
            due_at: editDueDate ? new Date(`${editDueDate}T18:00:00`).toISOString() : null,
          }),
        }),
      })
      setEditingTaskId(null)
    })
  }

  function postponeTask(task: Task) {
    const due = task.due_at ? new Date(task.due_at) : new Date()
    due.setDate(due.getDate() + 1)
    due.setHours(18, 0, 0, 0)
    void run(() =>
      api(`/tasks/${task.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ due_at: due.toISOString() }),
      }),
    )
  }

  function deleteTask(task: Task) {
    if (
      !window.confirm(
        `Supprimer définitivement « ${task.title} » ? Ses rappels associés seront aussi supprimés.`,
      )
    ) {
      return
    }
    void run(() => api(`/tasks/${task.id}`, { method: 'DELETE' }))
  }

  const projectName = (id: number | null) => projects.find((p) => p.id === id)?.name
  const currentDate = new Date(`${today}T12:00:00`)
  const year = currentDate.getFullYear()
  const currentQuarter = Math.floor(currentDate.getMonth() / 3) + 1
  const selectedQuarter = chosenQuarter ?? currentQuarter
  const quarterDates = currentQuarterDates(currentDate)
  const selectedTasks = tasks.filter((task) => taskInQuarter(task, year, selectedQuarter, currentQuarter))
  const currentTasks = tasks.filter((task) => taskInQuarter(task, year, currentQuarter, currentQuarter))
  const order = new Map((briefing?.tasks ?? []).map((t, i) => [t.id, i]))
  const active = selectedTasks
    .filter(isActive)
    .sort((a, b) => (order.get(a.id) ?? 99) - (order.get(b.id) ?? 99))
  const currentActive = currentTasks.filter(isActive)
  const completedTasks = tasks.filter((task) => task.status === 'done')
  const cancelledTasks = tasks.filter((task) => task.status === 'cancelled')
  const counted = currentTasks.filter((t) => t.status !== 'cancelled')
  const done = counted.filter((t) => t.status === 'done').length
  const ratio = counted.length ? done / counted.length : 0
  const late = currentTasks.filter((t) => isOverdue(t)).length

  return (
    <main className="hall">
      <GoldGradient />
      <header className="masthead">
        <div
          className={`seal${isDaytime ? '' : ' seal-night'}`}
          role="img"
          aria-label={isDaytime ? 'Soleil de jour' : 'Lune de nuit'}
        >
          {isDaytime ? (
            <svg className="seal-icon" viewBox="0 0 32 32" aria-hidden="true">
              <circle cx="16" cy="16" r="6" fill="currentColor" />
              <path
                d="M16 2v3m0 22v3M2 16h3m22 0h3M6.1 6.1l2.1 2.1m15.6 15.6 2.1 2.1m0-19.8-2.1 2.1M8.2 23.8l-2.1 2.1"
                fill="none"
                stroke="currentColor"
                strokeLinecap="round"
                strokeWidth="2.4"
              />
            </svg>
          ) : (
            <svg className="seal-icon" viewBox="0 0 32 32" aria-hidden="true">
              <path
                d="M22.5 4.5a12 12 0 1 0 5 20.5A13 13 0 0 1 22.5 4.5Z"
                fill="currentColor"
              />
            </svg>
          )}
        </div>
        <div>
          <h1>Alfred</h1>
          <p className="motto">
            {new Date().toLocaleDateString('fr-FR', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
            })}{' '}
            · le majordome, à votre service
          </p>
        </div>
      </header>

      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}

      <section className="card hero">
        <Ring value={ratio} size={150} stroke={13}>
          <span className="big">{Math.round(ratio * 100)}%</span>
          <span className="muted">accompli<br />ce trimestre</span>
        </Ring>
        <div className="hero-body">
          <div className="stats">
            <div>
              <span className="big">{currentActive.length}</span>
              <span className="muted">en cours</span>
            </div>
            <div>
              <span className={`big${late ? ' warn' : ''}`}>{late}</span>
              <span className="muted">en retard</span>
            </div>
            <div>
              <span className="big">{projects.length}</span>
              <span className="muted">projets</span>
            </div>
          </div>
          <p className="speech">{briefing?.text ?? 'Je consulte mes registres…'}</p>
        </div>
      </section>
      <section className="card">
        <h2>Consigner un ouvrage</h2>
        <form onSubmit={addTask} className="ask">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Que dois-je garder en mémoire, messire ?"
            aria-label="Intitulé de la tâche"
          />
          <div className="row">
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              aria-label="Échéance"
              required
              min={quarterDates.start}
              max={`${year}-12-31`}
            />
            <select
              value={priority}
              onChange={(e) => setPriority(Number(e.target.value))}
              aria-label="Importance"
            >
              {PRIORITIES.map((label, value) => (
                <option key={label} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              aria-label="Projet"
            >
              <option value="">Sans projet</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <button type="submit">Consigner</button>
          </div>
          <small className="muted">Choisissez une échéance dans le trimestre courant ou un trimestre suivant de {year}.</small>
        </form>
      </section>
      <section className="card">
        <h2>Dites-le moi</h2>
        <form onSubmit={talk} className="row">
          <input
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Ajoute écrire l'article pour vendredi… ou : suis-je à jour ?"
            aria-label="Message au majordome"
          />
          <button type="submit">Parler</button>
        </form>
        {reply && <p className="speech reply">{reply}</p>}
      </section>

      <div className="grid">
        <section className="card">
          <h2>Projets</h2>
          <ProjectCards
            projects={projects}
            tasks={selectedTasks}
            selectedQuarter={selectedQuarter}
            onSelectQuarter={(quarter) => setChosenQuarter(quarter === currentQuarter ? null : quarter)}
            onImported={refresh}
          />
          <form onSubmit={addProject} className="project-create spaced">
            <input
              value={newProject}
              onChange={(e) => setNewProject(e.target.value)}
              placeholder="Nom du nouveau projet"
              aria-label="Nom du projet"
            />
            <input
              value={newProjectDescription}
              onChange={(e) => setNewProjectDescription(e.target.value)}
              placeholder="Description facultative"
              aria-label="Description du nouveau projet"
            />
            <button type="submit" className="ghost">
              Créer
            </button>
          </form>
        </section>

        <section className="card">
          <h2>Cette semaine</h2>
          <WeekChart tasks={tasks} />
        </section>

        <section className="card">
          <h2>Calendrier</h2>
          <Calendar tasks={tasks} />
        </section>

        <section className="card">
          <h2>Ouvrages en cours</h2>
          <label className="task-period">
            <span>Période affichée</span>
            <select
              value={selectedQuarter}
              onChange={(event) => {
                const quarter = Number(event.target.value)
                setChosenQuarter(quarter === currentQuarter ? null : quarter)
              }}
            >
              {[1, 2, 3, 4].map((quarter) => (
                <option key={quarter} value={quarter}>Trimestre {quarter} · {year}</option>
              ))}
            </select>
          </label>
          {active.length === 0 ? (
            <p className="muted">Aucun ouvrage en attente pour cette période.</p>
          ) : (
            <ul className="tasks">
              {active.map((task) => (
                <li key={task.id}>
                  {editingTaskId === task.id ? (
                    <form
                      className="task-edit-form"
                      onSubmit={(event) => saveTask(event, task.id)}
                    >
                      <label className="task-field task-title-field">
                        <span>Intitulé</span>
                        <input
                          required
                          value={editTitle}
                          onChange={(event) => setEditTitle(event.target.value)}
                        />
                      </label>
                      <label className="task-field">
                        <span>Échéance</span>
                        <input
                          type="date"
                          value={editDueDate}
                          onChange={(event) => setEditDueDate(event.target.value)}
                          required
                          min={quarterDates.start}
                          max={`${year}-12-31`}
                        />
                        <small>Choisissez une échéance dans l’année en cours, à partir de ce trimestre.</small>
                      </label>
                      <label className="task-field">
                        <span>Priorité</span>
                        <select
                          value={editPriority}
                          onChange={(event) => setEditPriority(Number(event.target.value))}
                        >
                          {PRIORITIES.map((label, value) => (
                            <option key={label} value={value}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="task-field">
                        <span>Projet</span>
                        <select
                          value={editProjectId}
                          onChange={(event) => setEditProjectId(event.target.value)}
                        >
                          <option value="">Sans projet</option>
                          {projects.map((project) => (
                            <option key={project.id} value={project.id}>
                              {project.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <div className="task-edit-actions">
                        <button type="submit">Enregistrer</button>
                        <button
                          type="button"
                          className="ghost"
                          onClick={() => setEditingTaskId(null)}
                        >
                          Fermer
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <div className="task-main">
                        <strong>{task.title}</strong>
                        <span className={`muted${isOverdue(task) ? ' warn' : ''}`}>
                          {[
                            projectName(task.project_id),
                            formatDate(task.due_at),
                            PRIORITIES[task.priority],
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      </div>
                      <div className="task-controls">
                        <div className="task-primary-actions">
                          <button
                            type="button"
                            onClick={() =>
                              setStatus(
                                task.id,
                                task.status === 'todo' ? 'in_progress' : 'todo',
                              )
                            }
                          >
                            {task.status === 'todo' ? 'Démarrer' : 'Remettre à faire'}
                          </button>
                          <button
                            type="button"
                            className="ghost"
                            onClick={() => setStatus(task.id, 'done')}
                          >
                            Accompli
                          </button>
                        </div>
                        <details className="task-more-actions">
                          <summary>Autres actions</summary>
                          <div className="task-action-menu">
                            <button
                              type="button"
                              className="ghost"
                              onClick={() => editTask(task)}
                            >
                              Modifier
                            </button>
                            <button
                              type="button"
                              className="ghost"
                              onClick={() => postponeTask(task)}
                            >
                              {task.due_at ? 'Reporter d’un jour' : 'Fixer à demain'}
                            </button>
                            <button
                              type="button"
                              className="ghost"
                              onClick={() => setStatus(task.id, 'cancelled')}
                            >
                              Annuler l’ouvrage
                            </button>
                            <button
                              type="button"
                              className="danger"
                              onClick={() => deleteTask(task)}
                            >
                              Supprimer définitivement
                            </button>
                          </div>
                        </details>
                      </div>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
          {completedTasks.length > 0 && (
            <details className="task-archive">
              <summary>Ouvrages accomplis ({completedTasks.length})</summary>
              <ul className="tasks">
                {completedTasks.map((task) => (
                  <li key={task.id}>
                    <div className="task-main">
                      <strong>{task.title}</strong>
                      <span className="muted">{formatDate(task.due_at)}</span>
                    </div>
                    <div className="task-controls">
                      <button
                        type="button"
                        className="ghost"
                        onClick={() => setStatus(task.id, 'todo')}
                      >
                        Remettre à faire
                      </button>
                      <button
                        type="button"
                        className="danger"
                        onClick={() => deleteTask(task)}
                      >
                        Supprimer
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </details>
          )}
          {cancelledTasks.length > 0 && (
            <details className="task-archive">
              <summary>Ouvrages annulés ({cancelledTasks.length})</summary>
              <ul className="tasks">
                {cancelledTasks.map((task) => (
                  <li key={task.id}>
                    <div className="task-main">
                      <strong>{task.title}</strong>
                      <span className="muted">{formatDate(task.due_at)}</span>
                    </div>
                    <div className="task-controls">
                      <button
                        type="button"
                        className="ghost"
                        onClick={() => setStatus(task.id, 'todo')}
                      >
                        Réactiver
                      </button>
                      <button
                        type="button"
                        className="danger"
                        onClick={() => deleteTask(task)}
                      >
                        Supprimer
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>
      </div>

      <div className="grid">
        <section className="card">
          <h2>Rappels</h2>
          {settings && (
            <div className="settings">
              <label className="switch">
                <input
                  type="checkbox"
                  checked={settings.night_notifications_enabled}
                  onChange={(e) =>
                    changeSettings({ night_notifications_enabled: e.target.checked })
                  }
                />
                <span>Me rappeler aussi la nuit (22 h – 7 h)</span>
              </label>
              <label className="field">
                <span>Au moins entre deux rappels</span>
                <select
                  value={settings.min_interval_minutes}
                  onChange={(e) =>
                    changeSettings({ min_interval_minutes: Number(e.target.value) })
                  }
                >
                  {[15, 30, 60, 120, 240].map((minutes) => (
                    <option key={minutes} value={minutes}>
                      {minutes < 60 ? `${minutes} minutes` : `${minutes / 60} h`}
                    </option>
                  ))}
                </select>
              </label>
              <p className="muted">
                Je choisis moi-même le bon moment, sans jamais vous harceler.
              </p>
            </div>
          )}
        </section>

        <section className="card">
          <h2>Ma mémoire</h2>
          {memories.length === 0 ? (
            <p className="muted">
              Rien encore. Dites-moi : « souviens-toi que… ».
            </p>
          ) : (
            <ul className="tasks">
              {memories.slice(0, 6).map((m) => (
                <li key={m.id}>
                  <span>{m.content}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>


    </main>
  )
}

export default App
