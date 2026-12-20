// Self-contained e2e run: `bun run test:e2e [playwright args]`.
//
// 1. Starts a throwaway Postgres cluster (initdb in a temp dir, free port),
//    unless E2E_DATABASE_URL already names a disposable local database.
// 2. Migrates it and seeds throwaway, verified password users: one
//    allowlisted, one not. The random credentials exist only in this process
//    and the Playwright child.
// 3. Starts the local Garage image store (./start-storage.sh, needs Docker)
//    unless S3_ENDPOINT is already set, with a bucket used only by e2e runs.
// 4. Seeds the wedding the guest journeys use (e2e/wedding.ts) and starts a
//    loopback stand-in for the Resend API (e2e/mail-fixture.ts), so guest
//    notification emails are recorded in state/e2e/outbox.jsonl, never sent.
// 5. Builds the app, then runs Playwright. playwright.config.ts starts the
//    production server against the throwaway database on a free port.
// 6. For a full run, fails unless every test ran and passed
//    (e2e/verify-results.ts).
// 7. Stops the cluster (and a Garage it started) even on failure.
//
// No production data, accounts or secrets are used.
import { spawn, spawnSync } from 'node:child_process'
import { randomBytes, randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { hashPassword } from 'better-auth/crypto'
import postgres from 'postgres'
import { startMailFixture } from './mail-fixture'
import { verifyResults } from './verify-results'
import { seedWedding } from './wedding'

// Per-repository settings.
const DATABASE_NAME = 'big_day_planner_e2e'
const MIGRATE = ['bun', 'server/migrate.ts']
const BUILD = ['bun', 'run', 'build']

const run = (command: string[], env: NodeJS.ProcessEnv = process.env) => {
  if (!command[0]) throw new Error('Command is required')
  const result = spawnSync(command[0], command.slice(1), {
    stdio: 'inherit',
    env
  })
  if (result.status !== 0)
    throw new Error(`${command.join(' ')} exited with ${result.status}`)
}

const freePort = () =>
  new Promise<number>((resolve, reject) => {
    const server = createServer()
    server.unref()
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as { port: number }
      server.close(() => resolve(port))
    })
  })

const cleanup: (() => Promise<void> | void)[] = []
async function teardown() {
  for (const step of cleanup.reverse()) {
    try {
      await step()
    } catch (error) {
      console.error('e2e cleanup:', error)
    }
  }
  cleanup.length = 0
}
for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.on(signal, () => void teardown().then(() => process.exit(130)))

async function throwawayDatabase() {
  const external = process.env.E2E_DATABASE_URL
  if (external) {
    const url = new URL(external)
    if (!['localhost', '127.0.0.1'].includes(url.hostname))
      throw new Error('E2E_DATABASE_URL must be a local disposable database.')
    if (!url.pathname.slice(1).startsWith(DATABASE_NAME))
      throw new Error('Use a disposable e2e database for this app.')
    return external
  }
  if (spawnSync('initdb', ['--version']).status !== 0)
    throw new Error(
      'initdb not found. Install Postgres (brew install postgresql@18) or set E2E_DATABASE_URL to a disposable local database.'
    )
  const dir = await mkdtemp(join(tmpdir(), `${DATABASE_NAME}-`))
  cleanup.push(() => rm(dir, { recursive: true, force: true }))
  const data = join(dir, 'data')
  const port = await freePort()
  // macOS Postgres refuses to start without a valid locale in the
  // environment; TCP only, because temp-dir socket paths can exceed the limit.
  const pgEnv = { ...process.env, LC_ALL: 'C', LANG: 'C' }
  run(
    [
      'initdb',
      '-D',
      data,
      '-U',
      'postgres',
      '--auth=trust',
      '-E',
      'UTF8',
      '--locale=C',
      '--no-instructions'
    ],
    pgEnv
  )
  run(
    [
      'pg_ctl',
      '-D',
      data,
      '-l',
      join(dir, 'postgres.log'),
      '-o',
      `-p ${port} -c listen_addresses=127.0.0.1 -c unix_socket_directories=''`,
      '-w',
      'start'
    ],
    pgEnv
  )
  cleanup.push(() =>
    run(['pg_ctl', '-D', data, '-m', 'fast', '-w', 'stop'], pgEnv)
  )
  const admin = postgres(`postgres://postgres@127.0.0.1:${port}/postgres`, {
    max: 1,
    connect_timeout: 2,
    onnotice: () => {}
  })
  await admin.unsafe(`CREATE DATABASE ${DATABASE_NAME}`)
  await admin.end()
  return `postgres://postgres@127.0.0.1:${port}/${DATABASE_NAME}`
}

// The tester is allowlisted. The outsider is a verified account whose address
// is not on the allowlist, as after access is removed.
async function seedUsers(databaseUrl: string) {
  const users = [
    { name: 'E2E Tester', email: `e2e-${randomUUID()}@example.test` },
    { name: 'Former Planner', email: `e2e-former-${randomUUID()}@example.test` }
  ].map((user) => ({
    ...user,
    password: randomBytes(24).toString('base64url')
  }))
  const sql = postgres(databaseUrl, {
    max: 1,
    connect_timeout: 2,
    onnotice: () => {}
  })
  try {
    // Reused disposable databases must start a new run's auth budget.
    // Rate limits remain enabled and accumulate normally within the run.
    await sql`TRUNCATE auth_rate_limit`
    for (const { name, email, password } of users) {
      const userId = randomUUID()
      await sql`INSERT INTO auth_user (id, name, email, email_verified)
        VALUES (${userId}, ${name}, ${email}, true)`
      await sql`INSERT INTO auth_account (id, account_id, provider_id, user_id, password)
        VALUES (${randomUUID()}, ${userId}, 'credential', ${userId}, ${await hashPassword(password)})`
    }
    await seedWedding(sql)
  } finally {
    await sql.end()
  }
  return { user: users[0]!, outsider: users[1]! }
}

const storageContainer = 'big-day-planner-garage'
async function imageStorage() {
  if (process.env.S3_ENDPOINT) return {}
  const docker = (...args: string[]) =>
    spawnSync('docker', args).stdout?.toString().trim() ?? ''
  const existed = docker('ps', '-aq', '-f', `name=^${storageContainer}$`) !== ''
  const wasRunning =
    docker('ps', '-q', '-f', `name=^${storageContainer}$`) !== ''
  // A new store gets a free port; an existing one keeps the port it has.
  run(['./start-storage.sh'], {
    ...process.env,
    S3_PORT: String(await freePort()),
    S3_BUCKET: 'big-day-planner-e2e'
  })
  if (!existed)
    cleanup.push(() => {
      spawnSync('docker', ['rm', '-f', storageContainer])
      spawnSync('docker', [
        'volume',
        'rm',
        `${storageContainer}-meta`,
        `${storageContainer}-data`
      ])
    })
  else if (!wasRunning)
    cleanup.push(() => void spawnSync('docker', ['stop', storageContainer]))
  const port = docker('port', storageContainer, '3900/tcp').match(
    /:(\d+)\s*$/m
  )?.[1]
  if (!port) throw new Error('Could not find the local Garage port.')
  // The development-only key from .env.example and ./start-storage.sh.
  return {
    S3_ENDPOINT: `http://127.0.0.1:${port}`,
    S3_REGION: 'garage',
    S3_BUCKET: 'big-day-planner-e2e',
    S3_ACCESS_KEY_ID: 'GK0000000000000000000000de',
    S3_SECRET_ACCESS_KEY:
      '00000000000000000000000000000000000000000000000000000000000000de'
  }
}

let exitCode = 1
try {
  const databaseUrl = await throwawayDatabase()
  run(MIGRATE, { ...process.env, DATABASE_URL: databaseUrl })
  const { user, outsider } = await seedUsers(databaseUrl)
  const storage = await imageStorage()
  await mkdir('state/e2e', { recursive: true })
  const outbox = 'state/e2e/outbox.jsonl'
  const mail = await startMailFixture(outbox)
  cleanup.push(mail.close)
  if (process.env.E2E_SKIP_BUILD !== '1') run(BUILD)

  const port = await freePort()
  const origin = `http://localhost:${port}`
  const child = spawn(
    'bunx',
    ['--no-install', 'playwright', 'test', ...process.argv.slice(2)],
    {
      stdio: 'inherit',
      env: {
        ...process.env,
        E2E_PORT: String(port),
        E2E_BASE_URL: origin,
        E2E_DATABASE_URL: databaseUrl,
        ...storage,
        E2E_USERNAME: user.email,
        E2E_PASSWORD: user.password,
        E2E_OUTSIDER_USERNAME: outsider.email,
        E2E_OUTSIDER_PASSWORD: outsider.password,
        E2E_OUTBOX: outbox,
        // Production server settings for the throwaway environment. Email is
        // never sent: the seeded user signs in with a password, and guest
        // emails go to the loopback Resend stand-in.
        NODE_ENV: 'test',
        PORT: String(port),
        DATABASE_URL: databaseUrl,
        APP_ORIGIN: origin,
        BETTER_AUTH_URL: origin,
        BETTER_AUTH_SECRET: randomBytes(32).toString('hex'),
        BREVO_API_KEY: 'e2e-unused',
        AUTH_EMAIL_FROM: 'e2e@example.test',
        RESEND_API_KEY: 're_e2e_unused',
        RESEND_BASE_URL: mail.url,
        EMAIL_FROM_ADDRESS: 'e2e@example.test',
        SONG_REQUEST_EMAIL: 'e2e@example.test',
        AUTH_ALLOWED_EMAILS: user.email
      }
    }
  )
  exitCode = await new Promise<number>((resolve) =>
    child.on('exit', (code) => resolve(code ?? 1))
  )
  if (exitCode === 0 && process.argv.length === 2) {
    const problems = verifyResults('state/e2e/results.json')
    if (problems.length) {
      console.error(`Incomplete e2e run: ${problems.join(', ')}.`)
      exitCode = 1
    }
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
} finally {
  await teardown()
}
process.exit(exitCode)
