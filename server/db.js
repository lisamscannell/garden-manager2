import { createClient } from '@libsql/client'
import { fileURLToPath } from 'url'

// Production uses a hosted Turso database (set TURSO_DATABASE_URL and
// TURSO_AUTH_TOKEN). Without them, as in development, it's the local file
// server/garden.db. The tables are created by migrate.js.
const client = createClient({
  url: process.env.TURSO_DATABASE_URL || 'file:' + fileURLToPath(new URL('garden.db', import.meta.url)).replaceAll('\\', '/'),
  authToken: process.env.TURSO_AUTH_TOKEN,
})

// One SQL statement plus its values, for batch(). Values are either a list for
// ? placeholders, or one object for @name placeholders.
export function statement(sql, ...values) {
  const named = values.length === 1 && values[0] !== null && typeof values[0] === 'object'
  if (!named) return { sql, args: values.map(v => v ?? null) }
  // The database would quietly save NULL for a name missing from the object,
  // wiping that column, so refuse instead.
  const args = {}
  for (const [, name] of sql.matchAll(/@(\w+)/g)) {
    if (!(name in values[0])) throw new Error(`Missing value for "${name}"`)
    args[name] = values[0][name] ?? null
  }
  return { sql, args }
}

// The database is across the network in production, so all of these need `await`.
const db = {
  // Every matching row
  all: async (sql, ...values) => (await client.execute(statement(sql, ...values))).rows,
  // The first matching row, or undefined
  get: async (sql, ...values) => (await client.execute(statement(sql, ...values))).rows[0],
  // A write. Returns { rowsAffected }
  run: (sql, ...values) => client.execute(statement(sql, ...values)),
  // Several writes in one trip: they all succeed, or none of them do
  batch: statements => client.batch(statements, 'write'),
}

export default db
