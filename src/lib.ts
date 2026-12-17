export type TaskStatus = 'todo' | 'in_progress' | 'done' | 'cancelled'

export type Task = {
  id: number
  project_id: number | null
  title: string
  status: TaskStatus
  priority: number
  due_at: string | null
  completed_at: string | null
  urgent: boolean
}

export type Project = {
  id: number
  name: string
  description: string | null
  created_at: string
}

export type CurrentGoals = {
  year: number
  quarter: number
  goals: { project_id: number; year: number; quarter: number; content: string }[]
}

export type Briefing = {
  text: string
  tasks: { id: number; title: string; project: string | null; score: number }[]
}

export type Memory = { id: number; content: string; created_at: string }

export type Settings = {
  night_notifications_enabled: boolean
  min_interval_minutes: number
}

export const PRIORITIES = ['Basse', 'Normale', 'Haute', 'Pressante']

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json' },
  })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(body.error ?? 'Le majordome ne répond pas comme il se doit.')
  }
  return body as T
}

export function isActive(task: Task) {
  return task.status === 'todo' || task.status === 'in_progress'
}

export function isOverdue(task: Task, now = new Date()) {
  return isActive(task) && task.due_at !== null && new Date(task.due_at) < now
}

/** Clé de jour dans le fuseau local, par exemple « 2026-12-13 ». */
export function dayKey(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

export function currentQuarterDates(date: Date) {
  const firstMonth = Math.floor(date.getMonth() / 3) * 3
  return {
    start: dayKey(new Date(date.getFullYear(), firstMonth, 1)),
    end: dayKey(new Date(date.getFullYear(), firstMonth + 3, 0)),
  }
}

export function taskInQuarter(task: Task, year: number, quarter: number, currentQuarter: number) {
  if (!task.due_at) return quarter === currentQuarter
  const date = new Date(task.due_at)
  return date.getFullYear() === year && Math.floor(date.getMonth() / 3) + 1 === quarter
}

export function formatDate(value: string | null) {
  if (!value) return 'sans échéance'
  return new Date(value).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
  })
}
