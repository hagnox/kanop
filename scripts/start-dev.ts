#!/usr/bin/env bun
// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Starts a local Kanop development environment: PostgreSQL and Mailpit in Docker, the backend and
 * the Angular dev server. Run from anywhere with `bun scripts/start-dev.ts --help`.
 */
import { randomBytes } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createConnection } from 'node:net';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dir, '..');
const COMPOSE_FILE = join(ROOT, 'docker', 'compose.yml');
const VERSION = /<artifactId>kanop-parent<\/artifactId>\s*<version>([^<]+)<\/version>/.exec(
  readFileSync(join(ROOT, 'pom.xml'), 'utf8'),
)?.[1];
if (!VERSION) {
  throw new Error('no kanop-parent version in pom.xml');
}
const JAR = join(ROOT, 'backend', 'target', `kanop-backend-${VERSION}.jar`);
const STATE_DIR = join(homedir(), '.kanop-dev');
const SECRETS_FILE = join(STATE_DIR, 'secrets.json');
const WINDOWS = process.platform === 'win32';

const HELP = `Usage: bun scripts/start-dev.ts [command] [options]

Commands:
  up (default)     start containers, backend and frontend dev server
  down             stop and remove the containers (data is kept)
  reset            remove the containers and the development database

Options:
  --jar            run the packaged jar instead of mvn spring-boot:run
  --build          build the jar first (skips tests, development frontend); implies --jar
  --no-front       do not start the Angular dev server (UI served by the backend on :8080)
  --no-mail        do not start Mailpit (mails are then not sent)
  --scripting DIR  enable scripting from DIR, reloaded on file change
  -h, --help       show this help

By default the containers run in the compose project "kanop-dev" with their own volume, and the
database and admin passwords are generated once into ${SECRETS_FILE}.
Set KANOP_DB_PASSWORD to use the "kanop" project and its existing database instead.
Ctrl+C stops the backend and the dev server; the containers keep running until "down".`;

interface Options {
  command: 'up' | 'down' | 'reset';
  jar: boolean;
  build: boolean;
  front: boolean;
  mail: boolean;
  scripting?: string;
}

interface Secrets {
  dbPassword: string;
  adminUsername: string;
  adminEmail: string;
  adminPassword: string;
}

function parseArgs(argv: string[]): Options {
  const options: Options = { command: 'up', jar: false, build: false, front: true, mail: true };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    switch (arg) {
      case 'up':
      case 'down':
      case 'reset':
        options.command = arg;
        break;
      case '--jar':
        options.jar = true;
        break;
      case '--build':
        options.build = true;
        options.jar = true;
        break;
      case '--no-front':
        options.front = false;
        break;
      case '--no-mail':
        options.mail = false;
        break;
      case '--scripting': {
        const dir = argv[++i];
        if (!dir) fail('--scripting needs a directory');
        options.scripting = resolve(dir);
        break;
      }
      case '-h':
      case '--help':
        console.log(HELP);
        process.exit(0);
      default:
        fail(`unknown argument "${arg}" (see --help)`);
    }
  }
  return options;
}

const COLORS = { info: 36, backend: 33, front: 35, error: 31, ok: 32 } as const;

function log(tag: keyof typeof COLORS, message: string) {
  console.log(`\x1b[${COLORS[tag]}m[${tag}]\x1b[0m ${message}`);
}

function fail(message: string): never {
  log('error', message);
  process.exit(1);
}

function generate(): string {
  return randomBytes(18).toString('base64url');
}

function loadSecrets(): Secrets {
  if (existsSync(SECRETS_FILE)) return JSON.parse(readFileSync(SECRETS_FILE, 'utf8')) as Secrets;
  mkdirSync(STATE_DIR, { recursive: true });
  const secrets: Secrets = {
    dbPassword: generate(),
    adminUsername: 'admin',
    adminEmail: 'admin@kanop.localhost',
    adminPassword: generate(),
  };
  writeFileSync(SECRETS_FILE, JSON.stringify(secrets, null, 2) + '\n', { mode: 0o600 });
  if (!WINDOWS) chmodSync(SECRETS_FILE, 0o600);
  log('info', `generated development secrets in ${SECRETS_FILE}`);
  return secrets;
}

function resolveTool(name: string): string {
  const path = Bun.which(name);
  if (!path) fail(`"${name}" not found on PATH`);
  return path;
}

async function run(cmd: string[], env: Record<string, string>, cwd = ROOT): Promise<void> {
  const proc = Bun.spawn(cmd, { cwd, env: { ...process.env, ...env }, stdio: ['inherit', 'inherit', 'inherit'] });
  const code = await proc.exited;
  if (code !== 0) fail(`"${cmd.slice(0, 3).join(' ')} ..." exited with code ${code}`);
}

function isPortInUse(port: number): Promise<boolean> {
  return new Promise((done) => {
    const socket = createConnection({ host: '127.0.0.1', port });
    socket.once('connect', () => {
      socket.destroy();
      done(true);
    });
    socket.once('error', () => done(false));
  });
}

async function checkPortsFree(ports: Record<number, string>) {
  const busy: string[] = [];
  for (const [port, owner] of Object.entries(ports)) {
    if (await isPortInUse(Number(port))) busy.push(`${port} (${owner})`);
  }
  if (busy.length) {
    fail(
      `ports already in use: ${busy.join(', ')}. Stop the process holding them ` +
        `(another Kanop backend, ng serve, or the other compose project) and retry.`,
    );
  }
}

async function streamLines(stream: ReadableStream<Uint8Array>, tag: keyof typeof COLORS, onLine?: (line: string) => void) {
  const decoder = new TextDecoder();
  let pending = '';
  for await (const chunk of stream) {
    pending += decoder.decode(chunk, { stream: true });
    const lines = pending.split(/\r?\n/);
    pending = lines.pop() ?? '';
    for (const line of lines) {
      log(tag, line);
      onLine?.(line);
    }
  }
  if (pending) log(tag, pending);
}

const children: Bun.Subprocess[] = [];

function spawnService(tag: 'backend' | 'front', cmd: string[], cwd: string, env: Record<string, string>) {
  const proc = Bun.spawn(cmd, { cwd, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  children.push(proc);
  void streamLines(proc.stdout, tag);
  void streamLines(proc.stderr, tag);
  void proc.exited.then((code) => {
    if (!stopping) {
      log('error', `${tag} exited with code ${code}, stopping`);
      void stopAll(1);
    }
  });
  return proc;
}

let stopping = false;

async function stopAll(code = 0) {
  if (stopping) return;
  stopping = true;
  log('info', 'stopping backend and dev server (containers keep running, use "down" to stop them)');
  for (const child of children) {
    if (child.exitCode !== null) continue;
    // mvn, npm and ng start child processes: kill the whole tree, not only the launcher.
    if (WINDOWS) Bun.spawnSync(['taskkill', '/PID', String(child.pid), '/T', '/F'], { stdio: ['ignore', 'ignore', 'ignore'] });
    else child.kill('SIGTERM');
  }
  await Promise.all(children.map((child) => child.exited));
  process.exit(code);
}

async function waitForHealth(url: string, timeoutMs: number) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline && !stopping) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // not listening yet
    }
    await Bun.sleep(2000);
  }
  if (!stopping) fail(`backend not healthy after ${timeoutMs / 1000}s (${url})`);
}

// npm writes node_modules/.package-lock.json only once an install completes: an interrupted
// `npm ci` (e.g. from a Maven build) leaves node_modules present but without the ng binary.
function frontendDependenciesInstalled(): boolean {
  const frontend = join(ROOT, 'frontend');
  const marker = join(frontend, 'node_modules', '.package-lock.json');
  const ng = join(frontend, 'node_modules', '.bin', WINDOWS ? 'ng.cmd' : 'ng');
  if (!existsSync(marker) || !existsSync(ng)) return false;
  return statSync(marker).mtimeMs >= statSync(join(frontend, 'package-lock.json')).mtimeMs;
}

function composeCommand(project: string, mail: boolean): string[] {
  const docker = resolveTool('docker');
  return [docker, 'compose', '-f', COMPOSE_FILE, '-p', project, ...(mail ? ['--profile', 'mail'] : [])];
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const ownDatabase = !process.env.KANOP_DB_PASSWORD;
  const project = ownDatabase ? 'kanop-dev' : 'kanop';

  if (options.command === 'down' || options.command === 'reset') {
    const env = { KANOP_DB_PASSWORD: process.env.KANOP_DB_PASSWORD ?? 'unused-for-down' };
    const volumes = options.command === 'reset' ? ['-v'] : [];
    if (options.command === 'reset' && !ownDatabase) fail('reset only removes the kanop-dev database; unset KANOP_DB_PASSWORD');
    await run([...composeCommand(project, true), 'down', ...volumes], env);
    log('ok', options.command === 'reset' ? 'containers and development database removed' : 'containers stopped');
    return;
  }

  const secrets = loadSecrets();
  const dbPassword = process.env.KANOP_DB_PASSWORD ?? secrets.dbPassword;

  if (options.build) {
    await run(
      [resolveTool('mvn'), 'clean', 'install', '-DskipTests', '-DfrontBuildType=development'],
      { MAVEN_OPTS: process.env.MAVEN_OPTS ?? '-Xmx768m' },
    );
  }
  if (options.jar && !existsSync(JAR)) fail(`${JAR} not found: run with --build or "mvn clean install" first`);
  if (options.scripting && !existsSync(options.scripting)) fail(`scripting directory not found: ${options.scripting}`);

  await checkPortsFree({ 8080: 'backend', ...(options.front ? { 4200: 'ng serve' } : {}) });

  log('info', `starting containers (compose project ${project})`);
  await run([...composeCommand(project, options.mail), 'up', '-d', '--wait'], { KANOP_DB_PASSWORD: dbPassword });

  const backendEnv: Record<string, string> = {
    KANOP_DB_PASSWORD: dbPassword,
    KANOP_JWT_ALLOW_GENERATED_KEY: 'true',
    // Plain http on localhost, and test accounts registered from the login page: both are off by default.
    KANOP_COOKIE_SECURE: 'false',
    KANOP_REGISTRATION_ENABLED: 'true',
    KANOP_ADMIN_USERNAME: secrets.adminUsername,
    KANOP_ADMIN_EMAIL: secrets.adminEmail,
    KANOP_ADMIN_PASSWORD: secrets.adminPassword,
    MAVEN_OPTS: process.env.MAVEN_OPTS ?? '-Xmx768m',
  };
  if (options.mail) {
    backendEnv.SPRING_PROFILES_ACTIVE = 'mail';
  }
  if (options.front) {
    backendEnv.KANOP_PUBLIC_URL = 'http://localhost:4200';
  }
  if (options.scripting) {
    backendEnv.KANOP_SCRIPTING_DIR = options.scripting;
    backendEnv.KANOP_SCRIPTING_RELOAD = 'watch';
  }

  process.on('SIGINT', () => void stopAll());
  process.on('SIGTERM', () => void stopAll());

  const backendCmd = options.jar
    ? [resolveTool('java'), '-jar', JAR]
    : [resolveTool('mvn'), '-q', 'spring-boot:run'];
  log('info', options.jar ? 'starting the backend from the jar' : 'starting the backend with mvn spring-boot:run');
  spawnService('backend', backendCmd, options.jar ? ROOT : join(ROOT, 'backend'), backendEnv);

  if (options.front) {
    if (!frontendDependenciesInstalled()) {
      log('info', 'installing frontend dependencies (npm ci)');
      await run([resolveTool('npm'), 'ci'], {}, join(ROOT, 'frontend'));
    }
    log('info', 'starting the Angular dev server');
    spawnService('front', [resolveTool('npm'), 'start'], join(ROOT, 'frontend'), {});
  }

  await waitForHealth('http://localhost:8080/actuator/health', 300_000);
  if (stopping) return;

  const appUrl = options.front ? 'http://localhost:4200' : 'http://localhost:8080';
  log('ok', '------------------------------------------------------------');
  log('ok', `Kanop      ${appUrl}${options.front ? '  (API on http://localhost:8080)' : ''}`);
  if (options.mail) log('ok', 'Mailpit    http://localhost:8025');
  if (ownDatabase) {
    log('ok', `Admin      ${secrets.adminUsername} / ${secrets.adminPassword}`);
  } else {
    log('ok', 'Admin      existing database: the admin is only created when none exists');
  }
  if (options.scripting) log('ok', `Scripting  ${options.scripting} (reloaded on change)`);
  log('ok', 'Ctrl+C to stop; "bun scripts/start-dev.ts down" to stop the containers');
  log('ok', '------------------------------------------------------------');
}

await main();
