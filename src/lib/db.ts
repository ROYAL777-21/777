import fs from 'node:fs'
import path from 'node:path'
import { PrismaClient } from '@prisma/client'

function resolveSqliteUrl(): string {
  const envUrl = process.env.DATABASE_URL
  if (envUrl && envUrl.startsWith('file:')) {
    const raw = envUrl.slice(5)
    if (path.isAbsolute(raw)) return envUrl
    const inPrisma = path.resolve(process.cwd(), 'prisma', raw)
    if (fs.existsSync(inPrisma)) return `file:${inPrisma}`
    const direct = path.resolve(process.cwd(), raw)
    if (fs.existsSync(direct)) return `file:${direct}`
  } else if (envUrl) {
    return envUrl
  }
  const candidates = [
    path.resolve(process.cwd(), 'prisma', 'dev.db'),
    path.resolve(process.cwd(), '..', '..', 'prisma', 'dev.db'),
  ]
  const found = candidates.find((p) => fs.existsSync(p)) ?? candidates[0]
  return `file:${found}`
}

// bump this whenever prisma generate runs with a new schema (e.g. new models)
// so a running dev server re-instantiates the client instead of reusing the
// stale globalThis-cached instance from before the schema change
const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
  prismaGenVersion: string | undefined
}

const GEN_VERSION = 'gen-2026-11-25-abs-sqlite'

function createPrismaClient(): PrismaClient {
  try {
    const url = resolveSqliteUrl()
    process.env.DATABASE_URL = url
    return new PrismaClient({
      datasourceUrl: url,
      log: ['error'],
    })
  } catch {
    console.warn('[AI Studio] Database not connected — using mock')
    const noOp = {
      findMany: async () => [],
      findFirst: async () => null,
      findUnique: async () => null,
      create: async (d: { data?: unknown }) => d?.data ?? {},
      update: async (d: { data?: unknown }) => d?.data ?? {},
      delete: async () => ({}),
      count: async () => 0,
    }
    return new Proxy({}, { get: () => noOp }) as unknown as PrismaClient
  }
}

export const db =
  globalForPrisma.prisma && globalForPrisma.prismaGenVersion === GEN_VERSION
    ? globalForPrisma.prisma
    : createPrismaClient()

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = db
  globalForPrisma.prismaGenVersion = GEN_VERSION
}
