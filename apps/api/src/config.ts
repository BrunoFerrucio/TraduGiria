import { config } from 'dotenv'
import { resolve } from 'node:path'
export const root = resolve(import.meta.dirname, '../../..')
config({ path: resolve(root, '.env'), quiet: true })
config({ quiet: true })
export const env = process.env
export const production = env.NODE_ENV === 'production'
export const dayMs = 86400000
export function setting(key: string, defaultValue: number, max: number) {
  const n = Number(env[key] ?? defaultValue)
  if (!Number.isSafeInteger(n) || n <= 0 || n > max) throw Error('Configuração inválida: ' + key)
  return n
}
