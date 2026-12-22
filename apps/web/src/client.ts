/// <reference types="vite/client"/>
import { type Result, type Query } from '../../../packages/contracts/src/index.js'
export const apiBase = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')
export function read<T>(key: string, defaultValue: T): T {
  try {
    return JSON.parse(localStorage.getItem('tg.' + key) ?? 'null') ?? defaultValue
  } catch {
    return defaultValue
  }
}
export function write(key: string, value: unknown) {
  try {
    localStorage.setItem('tg.' + key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}
const visitor = read('visitor', crypto.randomUUID())
write('visitor', visitor)
export async function api<T>(route: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(apiBase + '/api/' + route, {
    method: body ? 'POST' : 'GET',
    headers: body ? { 'Content-Type': 'application/json', 'X-Visitor': visitor } : {},
    body: body ? JSON.stringify(body) : undefined,
    signal,
  })
  const data = await response.json().catch(() => null)
  if (!response.ok || !data) throw Error(data?.error || 'O serviço está indisponível no momento.')
  return data
}
export type Item = { q: Query; result: Result }
export const keyOf = (q: Query) => JSON.stringify([q.text, q.from, q.to, q.fromDetail, q.toDetail])
export const prepend = (items: Item[], item: Item) =>
  [item, ...items.filter((x) => keyOf(x.q) !== keyOf(item.q))].slice(0, 100)
