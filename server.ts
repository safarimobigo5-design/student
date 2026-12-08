import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';

const ADMIN_EMAIL = 'alfewz18@gmail.com';
const portArgIdx = process.argv.indexOf('--port');
const cliPort =
  portArgIdx !== -1 && process.argv[portArgIdx + 1]
    ? Number(process.argv[portArgIdx + 1])
    : NaN;
const PORT = Number.isFinite(cliPort) && cliPort > 0 ? cliPort : Number(process.env.PORT || 3000);
const ROOT_DIR =
  typeof import.meta.dirname === 'string'
    ? import.meta.dirname
    : path.dirname(fileURLToPath(import.meta.url));

function resolveDistDir(): string | null {
  const candidates = [
    path.resolve(ROOT_DIR, 'dist'),
    path.resolve(process.cwd(), 'dist'),
    path.join('/tmp', 'alfewz-dist'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'index.html'))) {
      return dir;
    }
  }
  return null;
}

async function ensureProductionDist(): Promise<string | null> {
  const existing = resolveDistDir();
  if (existing) return existing;

  const targetDir = tryEnsureWritableDir(path.resolve(ROOT_DIR, 'dist'))
    ? path.resolve(ROOT_DIR, 'dist')
    : path.join('/tmp', 'alfewz-dist');

  try {
    const prevNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    const { build } = await import('vite');
    await build({
      root: ROOT_DIR,
      configFile: path.resolve(ROOT_DIR, 'vite.config.ts'),
      build: {
        outDir: targetDir,
        emptyOutDir: true,
      },
      logLevel: 'warn',
    });
    if (prevNodeEnv !== undefined) {
      process.env.NODE_ENV = prevNodeEnv;
    } else {
      delete process.env.NODE_ENV;
    }
    if (fs.existsSync(path.join(targetDir, 'index.html'))) {
      return targetDir;
    }
  } catch (err) {
    console.error('Production fallback build failed:', err);
  }
  return null;
}

function tryEnsureWritableDir(dir: string): boolean {
  try {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const probe = path.join(dir, `.probe-${process.pid}`);
    fs.writeFileSync(probe, '1', 'utf8');
    fs.unlinkSync(probe);
    return true;
  } catch {
    return false;
  }
}

function resolveWritableDataDir(): string | null {
  const candidates = [
    path.resolve(ROOT_DIR, 'data'),
    path.resolve(process.cwd(), 'data'),
    path.join('/tmp', 'alfewz-data'),
  ];
  for (const dir of candidates) {
    if (tryEnsureWritableDir(dir)) {
      return dir;
    }
  }
  return null;
}

const DATA_DIR = resolveWritableDataDir();
const STORE_PATH = DATA_DIR ? path.join(DATA_DIR, 'deen-store.json') : null;
const SECRET_PATH = DATA_DIR ? path.join(DATA_DIR, '.session-secret') : null;

interface StudentRecord {
  uid: string;
  fullName: string;
  role: 'student';
  monthlyGoal: number;
  createdAt: string;
  updatedAt: string;
}

interface DailyLogRecord {
  id: string;
  uid: string;
  studentName: string;
  day: string;
  salah: boolean;
  quran: boolean;
  adhkar: boolean;
  qiraat: boolean;
  witr: boolean;
  registered: number;
  note: string;
  createdAt: string;
  updatedAt: string;
}

interface ReferralRecord {
  id: string;
  uid: string;
  referrerName: string;
  invitedName: string;
  invitedContact: string;
  monthKey: string;
  status: 'submitted' | 'verified';
  createdAt: string;
  updatedAt: string;
}

interface AdminAuthRecord {
  email: string;
  passwordSalt: string;
  passwordHash: string;
  updatedAt: string;
}

interface StoreData {
  students: Record<string, StudentRecord>;
  dailyLogs: Record<string, DailyLogRecord>;
  referrals: Record<string, ReferralRecord>;
  adminAuth: AdminAuthRecord | null;
}

let memoryStore: StoreData = { students: {}, dailyLogs: {}, referrals: {}, adminAuth: null };

function ensureDataDir(): void {
  if (DATA_DIR && !fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function getSessionSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 32) {
    return process.env.SESSION_SECRET;
  }
  try {
    ensureDataDir();
    if (SECRET_PATH && fs.existsSync(SECRET_PATH)) {
      const existing = fs.readFileSync(SECRET_PATH, 'utf8').trim();
      if (existing.length >= 32) return existing;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    if (SECRET_PATH) {
      fs.writeFileSync(SECRET_PATH, generated, { mode: 0o600 });
    }
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}

const SESSION_SECRET = getSessionSecret();

function readStore(): StoreData {
  if (!STORE_PATH) return memoryStore;
  try {
    ensureDataDir();
    if (!fs.existsSync(STORE_PATH)) {
      return { students: {}, dailyLogs: {}, referrals: {}, adminAuth: null };
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoreData>;
    return {
      students: parsed.students ?? {},
      dailyLogs: parsed.dailyLogs ?? {},
      referrals: parsed.referrals ?? {},
      adminAuth: parsed.adminAuth ?? null,
    };
  } catch {
    return memoryStore;
  }
}

function writeStore(data: StoreData): void {
  memoryStore = data;
  if (!STORE_PATH) return;
  try {
    ensureDataDir();
    const tmpPath = `${STORE_PATH}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmpPath, STORE_PATH);
  } catch (err) {
    console.warn('Store write fallback to memory:', err);
  }
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password: string, salt: string, expectedHex: string): boolean {
  const actualBuf = Buffer.from(hashPassword(password, salt), 'hex');
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

function createAdminToken(email: string): string {
  const payload = {
    email,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7, // 7 days
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payloadB64).digest('base64url');
  return `${payloadB64}.${sig}`;
}

function verifyAdminToken(token: string): { email: string } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      email?: string;
      exp?: number;
    };
    if (!parsed.email || !parsed.exp || parsed.exp < Date.now()) return null;
    if (parsed.email.toLowerCase() !== ADMIN_EMAIL) return null;
    return { email: parsed.email };
  } catch {
    return null;
  }
}

function isValidTokenId(id: unknown): id is string {
  return typeof id === 'string' && /^[a-zA-Z0-9_-]{16,128}$/.test(id);
}

function isValidDay(day: unknown): day is string {
  return typeof day === 'string' && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(day);
}

function cleanStr(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().replace(/\s+/g, ' ').slice(0, maxLen);
}

interface AuthedRequest extends Request {
  adminEmail?: string;
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const verified = token ? verifyAdminToken(token) : null;
  if (!verified) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  req.adminEmail = verified.email;
  next();
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: '64kb' }));

  app.get(['/api/health', '/health', '/healthz'], (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // --- Student Endpoints (No Email Required) ---

  app.post('/api/student/profile', (req: Request, res: Response) => {
    const { uid, fullName, monthlyGoal } = req.body as {
      uid?: unknown;
      fullName?: unknown;
      monthlyGoal?: unknown;
    };
    if (!isValidTokenId(uid)) {
      res.status(400).json({ error: 'Invalid student id' });
      return;
    }
    const cleanName = cleanStr(fullName, 80);
    if (!cleanName) {
      res.status(400).json({ error: 'Full name is required' });
      return;
    }
    const goalNum =
      typeof monthlyGoal === 'number' && Number.isFinite(monthlyGoal)
        ? Math.max(1, Math.min(50, Math.round(monthlyGoal)))
        : undefined;

    const store = readStore();
    const now = new Date().toISOString();
    const existing = store.students[uid];
    const updated: StudentRecord = {
      uid,
      fullName: cleanName,
      role: 'student',
      monthlyGoal: goalNum ?? existing?.monthlyGoal ?? 3,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    store.students[uid] = updated;
    writeStore(store);
    res.json({ profile: updated });
  });

  app.get('/api/student/data/:uid', (req: Request, res: Response) => {
    const { uid } = req.params;
    if (!isValidTokenId(uid)) {
      res.status(400).json({ error: 'Invalid student id' });
      return;
    }
    const store = readStore();
    const logs = Object.values(store.dailyLogs)
      .filter((l) => l.uid === uid)
      .sort((a, b) => b.day.localeCompare(a.day))
      .slice(0, 45);
    const referrals = Object.values(store.referrals)
      .filter((r) => r.uid === uid)
      .sort((a, b) => b.id.localeCompare(a.id))
      .slice(0, 100);
    res.json({
      profile: store.students[uid] ?? null,
      logs,
      referrals,
    });
  });

  app.post('/api/student/logs', (req: Request, res: Response) => {
    const body = req.body as {
      uid?: unknown;
      studentName?: unknown;
      day?: unknown;
      salah?: unknown;
      quran?: unknown;
      adhkar?: unknown;
      qiraat?: unknown;
      witr?: unknown;
      registered?: unknown;
      note?: unknown;
    };
    if (!isValidTokenId(body.uid) || !isValidDay(body.day)) {
      res.status(400).json({ error: 'Invalid student id or day' });
      return;
    }
    const cleanName = cleanStr(body.studentName, 80);
    if (!cleanName) {
      res.status(400).json({ error: 'Student name is required' });
      return;
    }
    const cleanNote = typeof body.note === 'string' ? body.note.slice(0, 400) : '';
    const regNum =
      typeof body.registered === 'number' && Number.isFinite(body.registered)
        ? Math.max(0, Math.min(100, Math.round(body.registered)))
        : 0;

    const store = readStore();
    const now = new Date().toISOString();
    const logId = `${body.uid}_${body.day}`;
    const existing = store.dailyLogs[logId];
    const saved: DailyLogRecord = {
      id: logId,
      uid: body.uid,
      studentName: cleanName,
      day: body.day,
      salah: Boolean(body.salah),
      quran: Boolean(body.quran),
      adhkar: Boolean(body.adhkar),
      qiraat: Boolean(body.qiraat),
      witr: Boolean(body.witr),
      registered: regNum,
      note: cleanNote,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    store.dailyLogs[logId] = saved;
    if (!store.students[body.uid]) {
      store.students[body.uid] = {
        uid: body.uid,
        fullName: cleanName,
        role: 'student',
        monthlyGoal: 3,
        createdAt: now,
        updatedAt: now,
      };
    }
    writeStore(store);
    res.json({ log: saved });
  });

  app.post('/api/student/referrals', (req: Request, res: Response) => {
    const body = req.body as {
      uid?: unknown;
      referrerName?: unknown;
      invitedName?: unknown;
      invitedContact?: unknown;
      dayKey?: unknown;
    };
    if (!isValidTokenId(body.uid) || !isValidDay(body.dayKey)) {
      res.status(400).json({ error: 'Invalid student id or date' });
      return;
    }
    const invitedName = cleanStr(body.invitedName, 80);
    if (!invitedName) {
      res.status(400).json({ error: 'Invited student name is required' });
      return;
    }
    const referrerName = cleanStr(body.referrerName, 80) || 'ተማሪ';
    const invitedContact = cleanStr(body.invitedContact, 120);
    const monthKey = body.dayKey.slice(0, 7);
    const referralId = `${body.uid}_${Date.now()}`;
    const now = new Date().toISOString();

    const store = readStore();
    const created: ReferralRecord = {
      id: referralId,
      uid: body.uid,
      referrerName,
      invitedName,
      invitedContact,
      monthKey,
      status: 'submitted',
      createdAt: now,
      updatedAt: now,
    };
    store.referrals[referralId] = created;
    writeStore(store);
    res.json({ referral: created });
  });

  app.delete('/api/student/referrals/:referralId', (req: Request, res: Response) => {
    const { referralId } = req.params;
    const uid = req.query.uid;
    if (!isValidTokenId(uid)) {
      res.status(400).json({ error: 'Invalid student id' });
      return;
    }
    const store = readStore();
    const record = store.referrals[referralId];
    if (!record) {
      res.status(404).json({ error: 'Referral not found' });
      return;
    }
    if (record.uid !== uid) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    delete store.referrals[referralId];
    writeStore(store);
    res.json({ ok: true });
  });

  // --- Admin Endpoints (Email-Only Auth for alfewz18@gmail.com) ---

  app.get('/api/admin/status', (req: Request, res: Response) => {
    const store = readStore();
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    const verified = token ? verifyAdminToken(token) : null;
    res.json({
      hasPassword: Boolean(store.adminAuth),
      adminEmail: ADMIN_EMAIL,
      authenticated: Boolean(verified),
      email: verified?.email ?? null,
    });
  });

  app.post('/api/admin/setup', (req: Request, res: Response) => {
    const { email, password } = req.body as { email?: unknown; password?: unknown };
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (cleanEmail !== ADMIN_EMAIL) {
      res.status(403).json({ error: 'ይህ ኢሜይል አድሚን አይደለም' });
      return;
    }
    if (typeof password !== 'string' || password.length < 6) {
      res.status(400).json({ error: 'የይለፍ ቃሉ ቢያንስ 6 ፊደላት መሆን አለበት' });
      return;
    }
    const store = readStore();
    if (store.adminAuth) {
      res.status(409).json({ error: 'የአድሚን የይለፍ ቃል ቀድሞ ተዘጋጅቷል' });
      return;
    }
    const salt = crypto.randomBytes(16).toString('hex');
    store.adminAuth = {
      email: ADMIN_EMAIL,
      passwordSalt: salt,
      passwordHash: hashPassword(password, salt),
      updatedAt: new Date().toISOString(),
    };
    writeStore(store);
    const token = createAdminToken(ADMIN_EMAIL);
    res.json({ token, email: ADMIN_EMAIL });
  });

  app.post('/api/admin/login', (req: Request, res: Response) => {
    const { email, password } = req.body as { email?: unknown; password?: unknown };
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (cleanEmail !== ADMIN_EMAIL) {
      res.status(403).json({ error: 'ይህ ኢሜይል አድሚን አይደለም። በ alfewz18@gmail.com ይግቡ።' });
      return;
    }
    if (typeof password !== 'string' || !password) {
      res.status(400).json({ error: 'የይለፍ ቃል ያስገቡ' });
      return;
    }
    const store = readStore();
    if (!store.adminAuth) {
      res.status(404).json({ error: 'የአድሚን የይለፍ ቃል ገና አልተዘጋጀም' });
      return;
    }
    const valid = verifyPassword(
      password,
      store.adminAuth.passwordSalt,
      store.adminAuth.passwordHash,
    );
    if (!valid) {
      res.status(401).json({ error: 'ኢሜይል ወይም የይለፍ ቃል ትክክል አይደለም' });
      return;
    }
    const token = createAdminToken(ADMIN_EMAIL);
    res.json({ token, email: ADMIN_EMAIL });
  });

  app.post('/api/admin/change-password', requireAdmin, (req: AuthedRequest, res: Response) => {
    const { newPassword } = req.body as { newPassword?: unknown };
    if (typeof newPassword !== 'string' || newPassword.length < 8) {
      res.status(400).json({ error: 'አዲሱ የይለፍ ቃል ቢያንስ 8 ፊደላት ይሁን' });
      return;
    }
    const store = readStore();
    const salt = crypto.randomBytes(16).toString('hex');
    store.adminAuth = {
      email: ADMIN_EMAIL,
      passwordSalt: salt,
      passwordHash: hashPassword(newPassword, salt),
      updatedAt: new Date().toISOString(),
    };
    writeStore(store);
    res.json({ ok: true });
  });

  app.get('/api/admin/reports', requireAdmin, (req: AuthedRequest, res: Response) => {
    const day = req.query.day;
    const targetDay = isValidDay(day) ? day : new Date().toLocaleDateString('en-CA');
    const store = readStore();
    const allLogs = Object.values(store.dailyLogs);
    const dailyLogs = allLogs
      .filter((l) => l.day === targetDay)
      .sort((a, b) => a.studentName.localeCompare(b.studentName));
    const recentLogs = allLogs
      .slice()
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, 500);
    const referrals = Object.values(store.referrals)
      .slice()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 250);
    res.json({ dailyLogs, recentLogs, referrals });
  });

  app.patch(
    '/api/admin/referrals/:referralId',
    requireAdmin,
    (req: AuthedRequest, res: Response) => {
      const { referralId } = req.params;
      const { status } = req.body as { status?: unknown };
      if (status !== 'submitted' && status !== 'verified') {
        res.status(400).json({ error: 'Invalid status' });
        return;
      }
      const store = readStore();
      const existing = store.referrals[referralId];
      if (!existing) {
        res.status(404).json({ error: 'Referral not found' });
        return;
      }
      existing.status = status;
      existing.updatedAt = new Date().toISOString();
      writeStore(store);
      res.json({ referral: existing });
    },
  );

  // --- Vite Dev Middleware / Production Static Hosting ---
  const isRunningViaTsx =
    process.execArgv.some((arg) => arg.includes('tsx')) ||
    process.argv.some((arg) => arg.includes('tsx'));
  const wantProduction =
    process.env.NODE_ENV === 'production' ||
    process.env.npm_lifecycle_event === 'start' ||
    !isRunningViaTsx;

  const distDir = wantProduction ? await ensureProductionDist() : null;
  const isProduction = Boolean(distDir);

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      root: ROOT_DIR,
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
        allowedHosts: true,
        watch: null,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (distDir) {
    const rawHtml = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8');
    const indexHtml = rawHtml.replace(
      /(<(?:script|link)\b[^>]*?)\s+crossorigin(?:="[^"]*")?([^>]*?(?:src|href)="\/assets\/)/gi,
      '$1$2',
    );
    app.use(
      express.static(distDir, {
        index: false,
        dotfiles: 'allow',
        setHeaders(res, filePath) {
          if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      }),
    );
    app.get('*', (req: Request, res: Response) => {
      if (
        req.path.startsWith('/api/') ||
        req.path.startsWith('/assets/') ||
        req.path.startsWith('/media/')
      ) {
        res.status(404).end();
        return;
      }
      res
        .status(200)
        .setHeader('Cache-Control', 'no-store, no-cache, must-revalidate')
        .type('html')
        .send(indexHtml);
    });
  }

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Unhandled server error:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Internal Server Error' });
    }
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT} (${isProduction ? 'production' : 'dev'})`);
  });

  const shutdown = () => {
    httpServer.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
