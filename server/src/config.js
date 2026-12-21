import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FINAL_DEADLINE, WORK_DEADLINE } from '../../src/data/tracks.js';

export const SERVER_DIR = path.resolve(fileURLToPath(new URL('..', import.meta.url)));

// Relative paths are resolved against the server folder (not the cwd); absolute paths are kept.
export function resolveServerPath(p) {
  return path.isAbsolute(p) ? p : path.resolve(SERVER_DIR, p);
}

function normaliseBasePath(p) {
  const trimmed = String(p || '').trim().replace(/^\/+|\/+$/g, '');
  return trimmed ? `/${trimmed}` : '';
}

export function loadConfig(env = process.env) {
  if (env.NODE_ENV === 'production' && (!env.SESSION_SECRET || env.SESSION_SECRET.length < 32)) {
    throw new Error('SESSION_SECRET must be at least 32 characters in production');
  }
  return {
    port: Number(env.PORT || 3001),
    dbPath: env.DB_PATH || 'data/portal.db',
    uploadDir: env.UPLOAD_DIR || 'data/uploads',
    sessionSecret: env.SESSION_SECRET || 'dev-only-secret-change-me-dev-only-secret',
    trustProxy: env.TRUST_PROXY ? (/^\d+$/.test(env.TRUST_PROXY) ? Number(env.TRUST_PROXY) : env.TRUST_PROXY) : false,
    cookieSecure: env.COOKIE_SECURE === 'true',
    deadline: env.DEADLINE || FINAL_DEADLINE,
    workDeadline: env.WORK_DEADLINE || WORK_DEADLINE,
    maxPhotoKB: Number(env.MAX_PHOTO_KB || 200),
    maxWorkMB: Number(env.MAX_WORK_MB || 50),
    maxVideoMB: Number(env.MAX_VIDEO_MB || 500),
    tokenKey: env.TOKEN_KEY || '',
    google: {
      clientId: env.GOOGLE_CLIENT_ID || '',
      clientSecret: env.GOOGLE_CLIENT_SECRET || '',
      redirectUri: env.GOOGLE_REDIRECT_URI || 'http://localhost:3000/api/admin/google/callback'
    },
    appOrigin: env.APP_ORIGIN || 'http://localhost:3000',
    // Path prefix the app is served under, e.g. '/portal' (KMUTT: the Landing Page owns '/'). '' = root.
    basePath: normaliseBasePath(env.BASE_PATH),
    serveStatic: env.SERVE_STATIC === 'true',          // production: serve ../dist from the API
    staticDir: env.STATIC_DIR || '../dist'             // relative to server/
  };
}
