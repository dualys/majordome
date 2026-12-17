import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type SubmitEvent,
} from 'react'
import './App.css'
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
  type Project,
  type Task,
  type TaskStatus,
} from './lib'

type ViewMode = 'calendar' | 'table'
type ModalMode = 'create_project' | 'create_task' | 'ask_alfred' | null
type SortField = 'title' | 'project' | 'due_at' | 'priority'

function subscribeToClock(onChange: () => void) {
  const interval = window.setInterval(onChange, 60_000)
  return () => window.clearInterval(interval)
}

function getToday() {
  return dayKey(new Date())
}

export default function App() {
  const today = useSyncExternalStore(subscribeToClock, getToday)
  const [briefing, setBriefing] = useState<Briefing | null>(null)
  const [tasks, setTasks] = useState<Task[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [error, setError] = useState<string | null>(null)

  // Navigation & Vues
  const [view, setView] = useState<ViewMode>('calendar')
  const [modal, setModal] = useState<ModalMode>(null)
  const [deleteMode, setDeleteMode] = useState(false)

  // Filtres & Tri
  const [selectedQuarter, setSelectedQuarter] = useState<number | 'all'>('all')
  const [selectedProjectId, setSelectedProjectId] = useState<number | 'all'>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedDay, setSelectedDay] = useState<string | null>(null)
  const [focusedDay, setFocusedDay] = useState<string>(today)
  const [cursorDate, setCursorDate] = useState(() => {
    const d = new Date()
    return new Date(d.getFullYear(), d.getMonth(), 1)
  })
  const [sortField, setSortField] = useState<SortField>('due_at')
  const [sortAsc, setSortAsc] = useState(true)

  // Formulaires & Vocal
  const [newProject, setNewProject] = useState('')
  const [newProjectDesc, setNewProjectDesc] = useState('')
  const [taskTitle, setTaskTitle] = useState('')
  const [taskDue, setTaskDue] = useState(today)
  const [taskPriority, setTaskPriority] = useState(1)
  const [taskProjectId, setTaskProjectId] = useState('')

  const [message, setMessage] = useState('')
  const [reply, setReply] = useState<string | null>(null)
  const [voiceActive, setVoiceActive] = useState(false)
  const [onlyUrgent, setOnlyUrgent] = useState(false)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [autoSpeak, setAutoSpeak] = useState(true)
  const [liveTranscript, setLiveTranscript] = useState('')
  const [chatExpanded, setChatExpanded] = useState(false)
  const [chatHistory, setChatHistory] = useState<{ from: 'you' | 'alfred'; text: string }[]>([])

  const searchInputRef = useRef<HTMLInputElement>(null)
  const alfredInputRef = useRef<HTMLInputElement>(null)
  const recognitionRef = useRef<any>(null)
  const voiceActiveRef = useRef(false)

  const refresh = useCallback(async () => {
    try {
      const [b, t, p] = await Promise.all([
        api<Briefing>('/briefing'),
        api<Task[]>('/tasks'),
        api<Project[]>('/projects'),
      ])
      setBriefing(b)
      setTasks(t)
      setProjects(p)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Alfred is unreachable.')
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh, today])

  // Raccourcis clavier globaux + Navigation calendrier aux flèches
  useEffect(() => {
    function moveFocusedDay(deltaDays: number) {
      const base = new Date(`${focusedDay}T12:00:00`)
      base.setDate(base.getDate() + deltaDays)
      setFocusedDay(dayKey(base))
      setCursorDate(new Date(base.getFullYear(), base.getMonth(), 1))
    }

    function handleKeyDown(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement)?.tagName
      const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'

      if (e.key === 'Escape') {
        setOnlyUrgent(false)
        setModal(null)
        setDeleteMode(false)
        setSelectedDay(null)
        if (isTyping) (e.target as HTMLElement).blur()
        return
      }

      if (isTyping || modal) return

      if (e.key === 'Tab') {
        e.preventDefault()
        setView((v) => (v === 'calendar' ? 'table' : 'calendar'))
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault()
        setModal('create_project')
      } else if (e.key === 'n' || e.key === 'N') {
        e.preventDefault()
        setTaskDue(focusedDay)
        setModal('create_task')
      } else if (e.key === '-') {
        e.preventDefault()
        setDeleteMode((d) => !d)
        setView('table')
      } else if (e.key === '?') {
        e.preventDefault()
        setModal('ask_alfred')
        setTimeout(() => alfredInputRef.current?.focus(), 50)
      } else if (e.key === '/') {
        e.preventDefault()
        setView('table')
        setTimeout(() => searchInputRef.current?.focus(), 50)
      } else if (view === 'calendar') {
        if (e.key === 'ArrowLeft') {
          e.preventDefault()
          moveFocusedDay(-1)
        } else if (e.key === 'ArrowRight') {
          e.preventDefault()
          moveFocusedDay(1)
        } else if (e.key === 'ArrowUp') {
          e.preventDefault()
          moveFocusedDay(-7)
        } else if (e.key === 'ArrowDown') {
          e.preventDefault()
          moveFocusedDay(7)
        } else if (e.key === 'Enter') {
          e.preventDefault()
          setSelectedDay(focusedDay)
          setView('table')
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [focusedDay, modal, view])

  async function handleCreateProject(e: SubmitEvent) {
    e.preventDefault()
    if (!newProject.trim()) return
    await api('/projects', {
      method: 'POST',
      body: JSON.stringify({ name: newProject.trim(), description: newProjectDesc.trim() || null }),
    })
    setNewProject('')
    setNewProjectDesc('')
    setModal(null)
    await refresh()
  }

  async function handleDeleteProject(id: number, name: string) {
    if (!window.confirm(`delete the project « ${name} » ?`)) return
    await api(`/projects/${id}`, { method: 'DELETE' })
    if (selectedProjectId === id) setSelectedProjectId('all')
    await refresh()
  }

  async function handleCreateTask(e: SubmitEvent) {
    e.preventDefault()
    if (!taskTitle.trim()) return
    await api('/tasks', {
      method: 'POST',
      body: JSON.stringify({
        title: taskTitle.trim(),
        priority: taskPriority,
        project_id: taskProjectId ? Number(taskProjectId) : null,
        due_at: new Date(`${taskDue}T18:00:00`).toISOString(),
      }),
    })
    setTaskTitle('')
    setModal(null)
    await refresh()
  }

  async function cyclePriority(task: Task) {
    const nextPriority = (task.priority + 1) % PRIORITIES.length
    await api(`/tasks/${task.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ priority: nextPriority }),
    })
    await refresh()
  }

  async function postponeOneDay(task: Task) {
    const due = task.due_at ? new Date(task.due_at) : new Date()
    due.setDate(due.getDate() + 1)
    due.setHours(18, 0, 0, 0)
    await api(`/tasks/${task.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ due_at: due.toISOString() }),
    })
    await refresh()
  }

  async function setStatus(id: number, status: TaskStatus) {
    await api(`/tasks/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    })
    await refresh()
  }

  async function deleteTask(task: Task) {
    if (!window.confirm(`delete the task « ${task.title} » ?`)) return
    await api(`/tasks/${task.id}`, { method: 'DELETE' })
    await refresh()
  }

  function handleSort(field: SortField) {
    if (sortField === field) {
      setSortAsc(!sortAsc)
    } else {
      setSortField(field)
      setSortAsc(field !== 'priority')
    }
  }
  // Filtrage des données
  const currentDate = new Date(`${today}T12:00:00`)
  const year = currentDate.getFullYear()
  const currentQuarter = Math.floor(currentDate.getMonth() / 3) + 1
  const quarterDates = currentQuarterDates(currentDate)
  const projectName = useCallback(
    (id: number | null) => projects.find((p) => p.id === id)?.name ?? '—',
    [projects],
  )

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (onlyUrgent && t.priority < 2 && !isOverdue(t)) {
        return false
      }
      if (selectedQuarter !== 'all' && !taskInQuarter(t, year, selectedQuarter, currentQuarter)) {
        return false
      }
      if (selectedProjectId !== 'all' && t.project_id !== selectedProjectId) {
        return false
      }
      if (selectedDay && (!t.due_at || dayKey(new Date(t.due_at)) !== selectedDay)) {
        return false
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase()
        const proj = projects.find((p) => p.id === t.project_id)?.name.toLowerCase() ?? ''
        return t.title.toLowerCase().includes(q) || proj.includes(q)
      }
      return true
    })
  }, [tasks, selectedQuarter, year, currentQuarter, selectedProjectId, selectedDay, searchQuery, projects])
  const activeTasks = tasks.filter(isActive)
  const urgentTasks = activeTasks.filter((t) => t.priority >= 2 || isOverdue(t))
  const overdueCount = activeTasks.filter((t) => isOverdue(t)).length

  const smartAdvice = useMemo(() => {
    if (reply) return reply
    if (overdueCount > 0) {
      return `my lord, you have ${overdueCount} overdue task(s) and ${urgentTasks.length} high-priority task(s) to address.`
    }
    if (urgentTasks.length > 0) {
      return `Good day, sir. ${urgentTasks.length} high-priority task(s) require your attention today.`
    }
    if (briefing?.text) return briefing.text
    return 'all is in order on your records, sir.'
  }, [reply, overdueCount, urgentTasks.length, briefing])

  const sortedActiveTasks = useMemo(() => {
    return [...filteredTasks.filter(isActive)].sort((a, b) => {
      let cmp = 0
      if (sortField === 'title') cmp = a.title.localeCompare(b.title, 'fr')
      else if (sortField === 'project')
        cmp = projectName(a.project_id).localeCompare(projectName(b.project_id), 'fr')
      else if (sortField === 'priority') cmp = a.priority - b.priority
      else if (sortField === 'due_at')
        cmp = (a.due_at ?? '\uffff').localeCompare(b.due_at ?? '\uffff')
      return sortAsc ? cmp : -cmp
    })
  }, [filteredTasks, sortField, sortAsc, projectName])

  // Barre de progression
  const counted = filteredTasks.filter((t) => t.status !== 'cancelled')
  const doneCount = counted.filter((t) => t.status === 'done').length
  const progressPct = counted.length ? Math.round((doneCount / counted.length) * 100) : 0

  // Grille Calendrier
  const tasksByDay = useMemo(() => {
    const map = new Map<string, Task[]>()
    for (const t of filteredTasks) {
      if (!t.due_at || !isActive(t)) continue
      const k = dayKey(new Date(t.due_at))
      map.set(k, [...(map.get(k) ?? []), t])
    }
    return map
  }, [filteredTasks])

  const offset = (cursorDate.getDay() + 6) % 7
  const daysInMonth = new Date(cursorDate.getFullYear(), cursorDate.getMonth() + 1, 0).getDate()
  const calCells: (Date | null)[] = [
    ...Array.from({ length: offset }, () => null),
    ...Array.from(
      { length: daysInMonth },
      (_, i) => new Date(cursorDate.getFullYear(), cursorDate.getMonth(), i + 1),
    ),
  ]
  const speakText = useCallback((text: string) => {
    if (!('speechSynthesis' in window)) return
    window.speechSynthesis.cancel()

    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = 'fr-FR'
    utterance.rate = 0.98
    utterance.pitch = 0.88

    const voices = window.speechSynthesis.getVoices()
    const frVoice =
      voices.find((v) => v.lang.startsWith('fr') && /thomas|henri|paul|nicolas|male/i.test(v.name)) ||
      voices.find((v) => v.lang.startsWith('fr'))
    if (frVoice) utterance.voice = frVoice

    utterance.onstart = () => setIsSpeaking(true)
    utterance.onend = () => setIsSpeaking(false)
    utterance.onerror = () => setIsSpeaking(false)
    window.speechSynthesis.speak(utterance)
  }, [])

  const sendToAlfred = useCallback(
    async (text: string) => {
      if (!text.trim()) return
      setChatHistory((h) => [...h.slice(-6), { from: 'you', text: text.trim() }])
      try {
        const answer = await api<{ reply: string }>('/assistant/message', {
          method: 'POST',
          body: JSON.stringify({ message: text }),
        })
        setReply(answer.reply)
        setChatHistory((h) => [...h.slice(-6), { from: 'alfred', text: answer.reply }])
        setMessage('')
        if (autoSpeak) speakText(answer.reply)
        await refresh()
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Communication error with Kognitara.')
      }
    },
    [autoSpeak, refresh, speakText],
  )

  // Écoute vocale continue ("Veille Alfred")
  const toggleVoiceWatch = useCallback(() => {
    if (voiceActiveRef.current) {
      voiceActiveRef.current = false
      setVoiceActive(false)
      setLiveTranscript('')
      recognitionRef.current?.stop()
      return
    }

    const SpeechRecognition =
      (window as unknown as { SpeechRecognition?: any; webkitSpeechRecognition?: any })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: any }).webkitSpeechRecognition

    if (!SpeechRecognition) {
      setError('Voice recognition is not supported by this browser.')
      return
    }

    const recognition = new SpeechRecognition()
    recognition.lang = 'fr-FR'
    recognition.continuous = true
    recognition.interimResults = true

    recognition.onstart = () => {
      voiceActiveRef.current = true
      setVoiceActive(true)
    }

    recognition.onend = () => {
      if (voiceActiveRef.current) {
        try {
          recognition.start()
        } catch {
          setVoiceActive(false)
        }
      } else {
        setVoiceActive(false)
        setLiveTranscript('')
      }
    }

    recognition.onerror = (event: any) => {
      if (event.error === 'not-allowed') {
        voiceActiveRef.current = false
        setVoiceActive(false)
        setError('Microphone access denied.')
      }
    }

    recognition.onresult = (event: any) => {
      const last = event.results[event.results.length - 1]
      const transcript: string = last[0].transcript.trim()
      setLiveTranscript(transcript)

      if (last.isFinal) {
        setLiveTranscript('')
        if (transcript.toLowerCase().includes('alfred')) {
          void sendToAlfred(transcript)
        }
      }
    }

    recognitionRef.current = recognition
    recognition.start()
  }, [sendToAlfred])

  const sortIndicator = (field: SortField) =>
    sortField === field ? (sortAsc ? ' ▲' : ' ▼') : ''

  return (
    <div className="cockpit">
      {/* BANDEAU HAUT (10%) */}
      <header className="cockpit-top">
        <div className="top-brand">
          <span className="seal-mini">A</span>
          <div>
            <strong>Alfred</strong>
            <small className="muted"> · {progressPct}% accompli</small>
          </div>
        </div>

        <div className="progress-container" title={`${doneCount} / ${counted.length} ouvrages`}>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${progressPct}%` }} />
          </div>
        </div>

        <div className="top-actions">
          <select
            value={selectedProjectId}
            onChange={(e) =>
              setSelectedProjectId(e.target.value === 'all' ? 'all' : Number(e.target.value))
            }
            aria-label="Filtrer par projet"
          >
            <option value="all">All projects ({projects.length})</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            className="ghost"
            onClick={() => setView((v) => (v === 'calendar' ? 'table' : 'calendar'))}
            title="Raccourci : Tab"
          >
            {view === 'calendar' ? 'Array view [Tab]' : 'Calendar view [Tab]'}
          </button>

          <button
            type="button"
            className={voiceActive ? 'danger' : ''}
            onClick={toggleVoiceWatch}
            title="Activate continuous voice watch (say « Alfred... »)"
          >
            {voiceActive ? '🎙️ Active listening' : '🎙️ Speak'}
          </button>
        </div>
      </header>

      {/* ZONE CENTRALE (80%) */}
      <main className="cockpit-main">
        {error && (
          <div className="notice" role="alert">
            {error}
          </div>
        )}

        {(reply || briefing?.text) && (
          <div className={`alfred-bar${isSpeaking ? ' speaking' : ''}`}>
            <div
              className="alfred-msg"
              onClick={() => setChatExpanded((e) => !e)}
              title="Click to expand / collapse the full reply"
            >
              <span className={`alfred-dot${voiceActive ? ' listening' : ''}`} />
              <strong className="gold-text">Alfred :</strong>{' '}
              {liveTranscript ? (
                <em className="muted">« {liveTranscript}... »</em>
              ) : (
                <span>{smartAdvice}</span>
              )}
            </div>

            <div className="alfred-actions">
              {urgentTasks.length > 0 && (
                <button
                  type="button"
                  className={onlyUrgent ? 'danger' : 'ghost'}
                  onClick={() => {
                    setOnlyUrgent((u) => !u)
                    setView('table')
                  }}
                >
                  {onlyUrgent ? 'Show all' : `Urgences (${urgentTasks.length})`}
                </button>
              )}

              <button
                type="button"
                className="ghost"
                onClick={() => {
                  if (isSpeaking) {
                    window.speechSynthesis.cancel()
                    setIsSpeaking(false)
                  } else {
                    setIsSpeaking(true)
                    speakText(smartAdvice)
                  }
                }}
                title="Read aloud the message"
              >
                {isSpeaking ? '⏹ Stop' : '🔊 Read'}
              </button>

              <button
                type="button"
                className="ghost"
                onClick={() => setAutoSpeak((a) => !a)}
                title="Enable/disable automatic voice reply"
              >
                {autoSpeak ? '🗣️ Voice ON' : '🔇 Voice OFF'}
              </button>

              <button
                type="button"
                className="ghost"
                onClick={() => setChatExpanded((e) => !e)}
                title="Show all text / history"
              >
                {chatExpanded ? '▲' : '▼'}
              </button>
            </div>

            {chatExpanded && (
              <div className="alfred-drawer">
                <p className="alfred-full-reply">{smartAdvice}</p>
                {chatHistory.length > 0 && (
                  <div className="alfred-history">
                    {chatHistory.map((item, i) => (
                      <div key={i} className={`hist-line ${item.from}`}>
                        <strong>{item.from === 'alfred' ? 'Alfred :' : 'You :'}</strong> {item.text}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {view === 'calendar' ? (
          <section className="full-calendar">
            <div className="cal-toolbar">
              <div className="cal-nav">
                <button
                  type="button"
                  className="ghost"
                  onClick={() =>
                    setCursorDate(
                      new Date(cursorDate.getFullYear(), cursorDate.getMonth() - 1, 1),
                    )
                  }
                  aria-label="Previous month"
                >
                  ‹
                </button>
                <h2>
                  {cursorDate.toLocaleDateString('fr-FR', {
                    month: 'long',
                    year: 'numeric',
                  })}
                </h2>
                <button
                  type="button"
                  className="ghost"
                  onClick={() =>
                    setCursorDate(
                      new Date(cursorDate.getFullYear(), cursorDate.getMonth() + 1, 1),
                    )
                  }
                  aria-label="Next month"
                >
                  ›
                </button>
              </div>

              <small className="muted">
                Flèches ← ↑ ↓ → · [Enter] Open the day · [N] Add on this day
              </small>

              <button
                type="button"
                className="ghost"
                onClick={() => {
                  setTaskDue(focusedDay)
                  setModal('create_task')
                }}
              >
                + New task [N]
              </button>
            </div>

            <div className="cal-weekdays">
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
                <span key={d}>{d}</span>
              ))}
            </div>

            <div className="cal-matrix">
              {calCells.map((date, idx) => {
                if (!date) return <div key={`empty-${idx}`} className="cal-cell empty" />
                const k = dayKey(date)
                const dayTasks = tasksByDay.get(k) ?? []
                const isToday = k === today
                const isFocused = k === focusedDay

                return (
                  <div
                    key={k}
                    className={`cal-cell${isToday ? ' today' : ''}${isFocused ? ' focused' : ''}`}
                    onClick={() => {
                      setFocusedDay(k)
                      setSelectedDay(k)
                      setView('table')
                    }}
                  >
                    <div className="cal-cell-head">
                      <span>{date.getDate()}</span>
                      {dayTasks.length > 0 && <span className="badge">{dayTasks.length}</span>}
                    </div>

                    {dayTasks.slice(0, 3).map((t) => (
                      <div
                        key={t.id}
                        className={`cal-pill prio-${t.priority}${isOverdue(t) ? ' late' : ''}`}
                      >
                        {t.title}
                      </div>
                    ))}
                    {dayTasks.length > 3 && (
                      <small className="muted">+{dayTasks.length - 3} Others...</small>
                    )}
                  </div>
                )
              })}
            </div>
          </section>
        ) : (
          <section className="full-table-view">
            <div className="table-toolbar">
              <div className="table-filters">
                <input
                  ref={searchInputRef}
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search for a task or project... [/]"
                />
                {selectedDay && (
                  <button type="button" className="ghost" onClick={() => setSelectedDay(null)}>
                    Day : {formatDate(selectedDay)} ×
                  </button>
                )}
                <button type="button" onClick={() => setModal('create_task')}>
                  + Task [N]
                </button>
              </div>

              {deleteMode && (
                <div className="delete-projects-bar">
                  <span className="warn">Delete projects mode :</span>
                  {projects.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className="danger"
                      onClick={() => void handleDeleteProject(p.id, p.name)}
                    >
                      Delete « {p.name} »
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="table-wrapper">
              <table className="kido-table">
                <thead>
                  <tr>
                    <th className="sortable" onClick={() => handleSort('title')}>
                      Description{sortIndicator('title')}
                    </th>
                    <th className="sortable" onClick={() => handleSort('project')}>
                      Project{sortIndicator('project')}
                    </th>
                    <th className="sortable" onClick={() => handleSort('due_at')}>
                      Due date{sortIndicator('due_at')}
                    </th>
                    <th className="sortable" onClick={() => handleSort('priority')}>
                      Priority{sortIndicator('priority')}
                    </th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedActiveTasks.map((t) => (
                    <tr key={t.id}>
                      <td>
                        <strong>{t.title}</strong>
                      </td>
                      <td className="muted">{projectName(t.project_id)}</td>
                      <td className={isOverdue(t) ? 'warn' : 'muted'}>{formatDate(t.due_at)}</td>
                      <td>
                        <button
                          type="button"
                          className={`prio-chip prio-${t.priority}`}
                          onClick={() => void cyclePriority(t)}
                        >
                          {PRIORITIES[t.priority]}
                        </button>
                      </td>
                      <td>
                        <div className="row-actions">
                          <button
                            type="button"
                            className="ghost"
                            onClick={() => void postponeOneDay(t)}
                            title="Postpone one day"
                          >
                            +1j
                          </button>
                          <button
                            type="button"
                            className="ghost"
                            onClick={() => void setStatus(t.id, 'done')}
                          >
                            Done
                          </button>
                          <button
                            type="button"
                            className="danger"
                            onClick={() => void deleteTask(t)}
                            title="Delete"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </main>

      {/* BANDEAU BAS (10%) */}
      <footer className="cockpit-bottom">
        <div className="quick-keys">
          <button
            type="button"
            className="key-btn"
            onClick={() => setModal('create_project')}
            title="Create a project [+]"
          >
            +
          </button>
          <button
            type="button"
            className={`key-btn${deleteMode ? ' active-danger' : ''}`}
            onClick={() => {
              setDeleteMode((d) => !d)
              setView('table')
            }}
            title="Delete a project [-]"
          >
            -
          </button>
          <button
            type="button"
            className="key-btn"
            onClick={() => setModal('ask_alfred')}
            title="Ask Alfred [?]"
          >
            ?
          </button>
          <button
            type="button"
            className="key-btn"
            onClick={() => {
              setView('table')
              setTimeout(() => searchInputRef.current?.focus(), 50)
            }}
            title="Search [/]"
          >
            /
          </button>
        </div>

        <div className="year-tabs">
          <button
            type="button"
            className={selectedQuarter === 'all' ? '' : 'ghost'}
            onClick={() => setSelectedQuarter('all')}
          >
            All
          </button>
          {[1, 2, 3, 4].map((q) => (
            <button
              key={q}
              type="button"
              className={selectedQuarter === q ? '' : 'ghost'}
              onClick={() => setSelectedQuarter(q)}
            >
              Year {q}
            </button>
          ))}
        </div>

        <form
          className="quick-ask"
          onSubmit={(e) => {
            e.preventDefault()
            void sendToAlfred(message)
          }}
        >
          <input
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Ordre poli à Alfred (ex: « Alfred, ajoute... »)"
          />
          <button type="submit">Envoyer</button>
        </form>
      </footer>

      {/* MODALES FLOTTANTES */}
      {modal && (
        <div className="modal-backdrop" onClick={() => setModal(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            {modal === 'create_project' && (
              <form onSubmit={(e) => void handleCreateProject(e)} className="ask">
                <strong className="gold-text">New Project</strong>
                <input
                  autoFocus
                  value={newProject}
                  onChange={(e) => setNewProject(e.target.value)}
                  placeholder="Nom du projet"
                  required
                />
                <input
                  value={newProjectDesc}
                  onChange={(e) => setNewProjectDesc(e.target.value)}
                  placeholder="Description (facultatif)"
                />
                <div className="modal-actions">
                  <button type="button" className="ghost" onClick={() => setModal(null)}>
                    Cancel [Esc]
                  </button>
                  <button type="submit">Créer le projet</button>
                </div>
              </form>
            )}

            {modal === 'create_task' && (
              <form onSubmit={(e: React.SubmitEvent) => void handleCreateTask(e)} className="ask">
                <strong className="gold-text">Add a task</strong>
                <input
                  autoFocus
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="Task title"
                  required
                />
                <div className="modal-grid-3">
                  <input
                    type="date"
                    value={taskDue}
                    onChange={(e) => setTaskDue(e.target.value)}
                    min={quarterDates.start}
                    max={`${year}-12-31`}
                    required
                  />
                  <select
                    value={taskPriority}
                    onChange={(e) => setTaskPriority(Number(e.target.value))}
                  >
                    {PRIORITIES.map((label, val) => (
                      <option key={val} value={val}>
                        {label}
                      </option>
                    ))}
                  </select>
                  <select
                    value={taskProjectId}
                    onChange={(e) => setTaskProjectId(e.target.value)}
                  >
                    <option value="">Sans projet</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="modal-actions">
                  <button type="button" className="ghost" onClick={() => setModal(null)}>
                    Cancel [Esc]
                  </button>
                  <button type="submit">Add</button>
                </div>
              </form>
            )}

            {modal === 'ask_alfred' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  void sendToAlfred(message)
                  setModal(null)
                }}
                className="ask"
              >
                <strong className="gold-text">Ask Alfred (Kognitara)</strong>
                <small className="muted">
                  Shortcuts: [Tab] View · [←↑↓→] Days · [Enter] Open · [+] Project · [-] Delete ·
                  [/] Search · [N] Task
                </small>
                <input
                  ref={alfredInputRef}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Please tell me my priorities, Alfred..."
                />
                <div className="modal-actions">
                  <button type="button" className="ghost" onClick={() => setModal(null)}>
                    Close
                  </button>
                  <button type="submit">Ask</button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  )
}