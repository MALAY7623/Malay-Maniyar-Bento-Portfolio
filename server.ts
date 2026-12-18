import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import express from 'express';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type, type Schema } from '@google/genai';
import dotenv from 'dotenv';

import {
  buildCategorySpecificAiInstructions,
  sanitizeAiDesignResponse,
  type DesignAiFieldKey,
} from './src/utils/aiAutoFillLogic';
import { isEditorialRetouchCategory } from './src/utils/portfolioLogic';
import {
  ALLOWED_IMAGE_EXTENSIONS,
  ALLOWED_VIDEO_EXTENSIONS,
  DEFAULT_MEDIA_UPLOAD_LIMITS,
  isValidMediaStorageKey,
  validateDeviceMediaFile,
  verifyMediaMagicBytes,
  type MediaUploadLimits,
} from './src/utils/mediaValidation';

dotenv.config();

const PORT = 3000;

function resolveMediaLimits(): MediaUploadLimits {
  const imgMb = Number(process.env.MEDIA_MAX_IMAGE_MB);
  const vidMb = Number(process.env.MEDIA_MAX_VIDEO_MB);
  return {
    maxImageBytes:
      Number.isFinite(imgMb) && imgMb >= 1 && imgMb <= 100
        ? Math.round(imgMb * 1024 * 1024)
        : DEFAULT_MEDIA_UPLOAD_LIMITS.maxImageBytes,
    maxVideoBytes:
      Number.isFinite(vidMb) && vidMb >= 1 && vidMb <= 500
        ? Math.round(vidMb * 1024 * 1024)
        : DEFAULT_MEDIA_UPLOAD_LIMITS.maxVideoBytes,
  };
}

const MEDIA_LIMITS = resolveMediaLimits();
const MEDIA_STORAGE_DIR = path.resolve(process.cwd(), '.media-storage');
const MEDIA_TMP_DIR = path.join(MEDIA_STORAGE_DIR, '.tmp');
fs.mkdirSync(MEDIA_STORAGE_DIR, { recursive: true });
fs.mkdirSync(MEDIA_TMP_DIR, { recursive: true });

const FIREBASE_CONFIG = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'firebase-applet-config.json'), 'utf8'),
) as { projectId?: string };
const FIREBASE_PROJECT_ID = FIREBASE_CONFIG.projectId || 'custom-server-00w9t';
const PRIMARY_ADMIN_EMAIL = (
  process.env.VITE_ADMIN_EMAIL || 'malaymaniyar2020@gmail.com'
)
  .trim()
  .toLowerCase();

const GOOGLE_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

interface CachedJwks {
  keysByKid: Map<string, crypto.JsonWebKey>;
  expiresAt: number;
}

let cachedJwks: CachedJwks | null = null;

function decodeBase64Url(input: string): Buffer {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4;
  const padded = pad === 0 ? normalized : normalized + '='.repeat(4 - pad);
  return Buffer.from(padded, 'base64');
}

async function fetchGoogleJwk(kid: string, forceRefresh = false): Promise<crypto.JsonWebKey | null> {
  const now = Date.now();
  if (!forceRefresh && cachedJwks && now < cachedJwks.expiresAt) {
    const existing = cachedJwks.keysByKid.get(kid);
    if (existing) return existing;
  }

  const response = await fetch(GOOGLE_JWKS_URL, {
    signal: AbortSignal.timeout(5000),
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) {
    throw new Error('Failed to fetch Firebase token signing keys.');
  }

  const cacheControl = response.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const ttlSeconds = maxAgeMatch ? Math.min(3600, Math.max(60, Number(maxAgeMatch[1]))) : 1800;

  const payload = (await response.json()) as {
    keys?: Array<crypto.JsonWebKey & { kid?: string }>;
  };
  const keysByKid = new Map<string, crypto.JsonWebKey>();
  for (const key of payload.keys || []) {
    if (key.kid) {
      keysByKid.set(key.kid, key);
    }
  }

  cachedJwks = {
    keysByKid,
    expiresAt: Date.now() + ttlSeconds * 1000,
  };

  return keysByKid.get(kid) || null;
}

interface VerifiedAdminClaims {
  uid: string;
  email: string;
}

async function verifyFirebaseAdminToken(token: string): Promise<VerifiedAdminClaims> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed authentication token.');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(decodeBase64Url(headerB64).toString('utf8')) as {
    alg?: string;
    kid?: string;
  };
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported token signing algorithm.');
  }

  let jwk = await fetchGoogleJwk(header.kid, false);
  if (!jwk) {
    jwk = await fetchGoogleJwk(header.kid, true);
  }
  if (!jwk) {
    throw new Error('Unknown token signing key.');
  }

  const publicKey = crypto.createPublicKey({ key: jwk, format: 'jwk' });
  const signingInput = Buffer.from(`${headerB64}.${payloadB64}`, 'utf8');
  const signature = decodeBase64Url(sigB64);

  const isSignatureValid = crypto.verify('RSA-SHA256', signingInput, publicKey, signature);
  if (!isSignatureValid) {
    throw new Error('Invalid token signature.');
  }

  const claims = JSON.parse(decodeBase64Url(payloadB64).toString('utf8')) as {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
  };

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (claims.aud !== FIREBASE_PROJECT_ID) {
    throw new Error('Invalid Firebase project audience.');
  }
  if (claims.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) {
    throw new Error('Invalid Firebase token issuer.');
  }
  if (typeof claims.sub !== 'string' || !claims.sub.trim()) {
    throw new Error('Missing token subject.');
  }
  if (typeof claims.exp !== 'number' || claims.exp <= nowSeconds - 30) {
    throw new Error('Session token has expired. Please retry.');
  }
  if (typeof claims.iat === 'number' && claims.iat > nowSeconds + 300) {
    throw new Error('Token issued-at timestamp is invalid.');
  }
  if (claims.email_verified !== true) {
    throw new Error('Verified email required for studio uploads.');
  }
  const normalizedEmail = typeof claims.email === 'string' ? claims.email.trim().toLowerCase() : '';
  if (!normalizedEmail || normalizedEmail !== PRIMARY_ADMIN_EMAIL) {
    throw new Error('Admin privileges required for media uploads.');
  }

  return {
    uid: claims.sub,
    email: claims.email!.trim(),
  };
}

interface AuthenticatedRequest extends express.Request {
  adminUser?: VerifiedAdminClaims;
}

async function requireAdminApiAuth(
  req: AuthenticatedRequest,
  res: express.Response,
  next: express.NextFunction,
) {
  const authHeader = req.headers.authorization || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match?.[1]) {
    res.status(401).json({ error: 'Authentication required. Sign in to Admin Studio first.' });
    return;
  }

  try {
    const claims = await verifyFirebaseAdminToken(match[1].trim());
    req.adminUser = claims;
    next();
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unauthorized request.';
    const status = message.toLowerCase().includes('admin privileges') ? 403 : 401;
    res.status(status).json({ error: message });
  }
}

const mediaRateWindowMap = new Map<string, number[]>();

function mediaMutationRateLimiter(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction,
) {
  const key = req.ip || 'local';
  const now = Date.now();
  const windowMs = 5 * 60 * 1000;
  const maxRequests = 40;
  const recent = (mediaRateWindowMap.get(key) || []).filter((ts) => now - ts < windowMs);
  if (recent.length >= maxRequests) {
    res.status(429).json({ error: 'Too many media uploads in a short window. Wait a minute and retry.' });
    return;
  }
  recent.push(now);
  mediaRateWindowMap.set(key, recent);
  next();
}

function getMimeTypeForStorageKey(storageKey: string): string {
  const ext = path.extname(storageKey).toLowerCase();
  switch (ext) {
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.png':
      return 'image/png';
    case '.webp':
      return 'image/webp';
    case '.gif':
      return 'image/gif';
    case '.mp4':
      return 'video/mp4';
    case '.mov':
      return 'video/quicktime';
    case '.webm':
      return 'video/webm';
    default:
      return 'application/octet-stream';
  }
}

function safeUnlink(filePath: string) {
  try {
    if (filePath && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // Ignore cleanup errors
  }
}

const mediaUploadMiddleware = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      cb(null, MEDIA_TMP_DIR);
    },
    filename: (_req, _file, cb) => {
      cb(null, `upload-${Date.now()}-${crypto.randomBytes(8).toString('hex')}.tmp`);
    },
  }),
  limits: {
    fileSize: Math.max(MEDIA_LIMITS.maxImageBytes, MEDIA_LIMITS.maxVideoBytes),
    files: 1,
  },
});

interface InlineImagePart {
  inlineData: {
    mimeType: string;
    data: string;
  };
}

async function resolveImagePart(imageUrl?: string): Promise<InlineImagePart | null> {
  if (!imageUrl || typeof imageUrl !== 'string') return null;
  const trimmed = imageUrl.trim();
  if (!trimmed) return null;

  // 1. Data URL (e.g., uploaded photo compressed in browser)
  const dataUrlMatch = trimmed.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (dataUrlMatch) {
    return {
      inlineData: {
        mimeType: dataUrlMatch[1],
        data: dataUrlMatch[2],
      },
    };
  }

  // 2. Uploaded device media file stored in confined .media-storage/
  if (trimmed.startsWith('/api/media/file/')) {
    try {
      const storageKey = decodeURIComponent(trimmed.slice('/api/media/file/'.length).split('?')[0]);
      if (!isValidMediaStorageKey(storageKey)) return null;
      const fullPath = path.resolve(MEDIA_STORAGE_DIR, storageKey);
      if (!fullPath.startsWith(MEDIA_STORAGE_DIR + path.sep) || !fs.existsSync(fullPath)) {
        return null;
      }
      const stat = fs.statSync(fullPath);
      if (!stat.isFile() || stat.size > MEDIA_LIMITS.maxImageBytes) return null;
      const mimeType = getMimeTypeForStorageKey(storageKey);
      if (!mimeType.startsWith('image/')) return null;
      const buffer = fs.readFileSync(fullPath);
      return {
        inlineData: {
          mimeType,
          data: buffer.toString('base64'),
        },
      };
    } catch {
      return null;
    }
  }

  // 3. Local project asset (/src/assets/... or /assets/images/... or /assets/aistudio/...)
  if (trimmed.startsWith('/')) {
    try {
      const cleanRel = trimmed.split('?')[0].replace(/^\//, '');
      const candidatePaths = [
        path.resolve(process.cwd(), cleanRel),
        path.resolve(process.cwd(), 'public', cleanRel),
        path.resolve(process.cwd(), cleanRel.replace(/^src\//, 'public/')),
      ];
      for (const fullPath of candidatePaths) {
        if (fullPath.startsWith(process.cwd()) && fs.existsSync(fullPath)) {
          const buffer = fs.readFileSync(fullPath);
          const ext = path.extname(fullPath).toLowerCase();
          const mimeType =
            ext === '.png'
              ? 'image/png'
              : ext === '.webp'
                ? 'image/webp'
                : ext === '.gif'
                  ? 'image/gif'
                  : 'image/jpeg';
          return {
            inlineData: {
              mimeType,
              data: buffer.toString('base64'),
            },
          };
        }
      }
    } catch {
      return null;
    }
  }

  // 3. Remote HTTP/HTTPS image URL
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const response = await fetch(trimmed, {
        signal: AbortSignal.timeout(6000),
        headers: { Accept: 'image/*,*/*;q=0.8' },
      });
      if (!response.ok) return null;
      const contentType = (response.headers.get('content-type') || 'image/jpeg').split(';')[0].trim();
      if (!contentType.startsWith('image/')) return null;
      const arrayBuf = await response.arrayBuffer();
      if (arrayBuf.byteLength > 8 * 1024 * 1024) return null;
      return {
        inlineData: {
          mimeType: contentType,
          data: Buffer.from(arrayBuf).toString('base64'),
        },
      };
    } catch {
      return null;
    }
  }

  return null;
}

const DESIGN_PROJECT_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    title: {
      type: Type.STRING,
      description: 'Specific project title grounded in the visible subject or typography',
    },
    subtitle: {
      type: Type.STRING,
      description: 'Concise 1-line creative execution summary (8-15 words)',
    },
    client: {
      type: Type.STRING,
      description:
        'Brand or client name ONLY if clearly readable in the artwork text or provided by the admin; otherwise empty string ""',
    },
    clientVisibleInImage: {
      type: Type.BOOLEAN,
      description:
        'True ONLY if a client or brand name is explicitly visible as text inside the uploaded image(s)',
    },
    category: {
      type: Type.STRING,
      description: 'Best matching category from the provided list of available portfolio categories',
    },
    year: {
      type: Type.STRING,
      description: '4-digit release year such as "2026"',
    },
    aspectClass: {
      type: Type.STRING,
      description: 'One of: "aspect-[4/3]", "aspect-[3/4]", "aspect-[16/10]", "aspect-square"',
    },
    tools: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        'Return only administrator-provided tools; if none were provided, return empty array []',
    },
    deliverables: {
      type: Type.STRING,
      description: 'Dot-separated deliverables line grounded in what is visible',
    },
    rationale: {
      type: Type.STRING,
      description:
        '2-3 sentences describing the actual visual direction, composition, typography, color harmony, or (for Editorial & retouch only) visible retouching refinements',
    },
    palette: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING, description: 'Evocative color swatch name' },
          hex: { type: Type.STRING, description: '6-digit uppercase hex color starting with #' },
        },
        required: ['name', 'hex'],
      },
      description: '3 to 4 dominant color swatches extracted directly from the visual artwork',
    },
    visualEvidenceSummary: {
      type: Type.STRING,
      description:
        '1-2 factual sentences stating strictly what was visually identified in the uploaded image(s) (subject, visible text, colors, and layout)',
    },
    creativeInterpretationNotes: {
      type: Type.STRING,
      description:
        '1 short sentence explaining how the suggested title, subtitle, and rationale interpret the visual direction',
    },
  },
  required: [
    'title',
    'subtitle',
    'client',
    'clientVisibleInImage',
    'category',
    'year',
    'aspectClass',
    'tools',
    'deliverables',
    'rationale',
    'palette',
    'visualEvidenceSummary',
    'creativeInterpretationNotes',
  ],
};

const UGC_REEL_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    title: {
      type: Type.STRING,
      description: 'Catchy short-form UGC reel title (e.g., "Tactile Morning Routine Hook Ad")',
    },
    client: {
      type: Type.STRING,
      description: 'D2C brand or client name (leave empty unless visible in image or provided by admin)',
    },
    platform: {
      type: Type.STRING,
      description: 'One of: "Instagram Reels", "YouTube Shorts", "Ad Creative"',
    },
    durationSeconds: {
      type: Type.NUMBER,
      description: 'Recommended duration in seconds between 12 and 45',
    },
    accentColor: {
      type: Type.STRING,
      description: '6-digit hex accent color matching the thumbnail mood (e.g., "#8A85E8", "#B8DCE0", "#FFC966")',
    },
    hookLine: {
      type: Type.STRING,
      description: 'Scroll-stopping 1-sentence opening hook line or visual teaser',
    },
    campaignBrief: {
      type: Type.STRING,
      description: '2-sentence campaign objective and conversion positioning',
    },
    hookStrategy: {
      type: Type.STRING,
      description: '2-sentence breakdown of why the first 2 seconds stop the thumb scroll',
    },
    editingBreakdown: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '3 timestamped edit beats (e.g., "0:00–0:03 — Pattern-interrupt visual hook")',
    },
    deliverables: {
      type: Type.STRING,
      description: 'Dot-separated deliverables list (e.g., "3 Hook Variations · 9:16 Paid Social Cut · Clean Export")',
    },
  },
  required: [
    'title',
    'client',
    'platform',
    'durationSeconds',
    'accentColor',
    'hookLine',
    'campaignBrief',
    'hookStrategy',
    'editingBreakdown',
    'deliverables',
  ],
};

const CUSTOM_SECTION_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    eyebrow: {
      type: Type.STRING,
      description: 'Short editorial eyebrow label (e.g., "05 · Creative Retainers & Packages")',
    },
    heading: {
      type: Type.STRING,
      description: 'Compelling editorial section heading',
    },
    body: {
      type: Type.STRING,
      description: '2-sentence narrative description matching Malay Maniyar’s Swiss editorial + UGC voice',
    },
    ctaLabel: {
      type: Type.STRING,
      description: 'Action-oriented CTA button label (e.g., "Book a Creative Sprint")',
    },
    items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          badge: { type: Type.STRING, description: 'Short badge like "01", "02", "03"' },
          title: { type: Type.STRING, description: 'Card title' },
          description: { type: Type.STRING, description: 'Concise 1-2 sentence card description' },
        },
        required: ['badge', 'title', 'description'],
      },
      description: '3 structured highlight cards for the section',
    },
  },
  required: ['eyebrow', 'heading', 'body', 'ctaLabel', 'items'],
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  // Serve high-resolution portfolio images directly in both dev and production
  app.use('/assets/images', express.static(path.join(process.cwd(), 'public/assets/images')));
  app.use('/src/assets/images', express.static(path.join(process.cwd(), 'src/assets/images')));

  // Device upload limits & configuration discovery endpoint
  app.get('/api/media/config', (_req, res) => {
    res.json({
      limits: MEDIA_LIMITS,
      allowedImageExtensions: ALLOWED_IMAGE_EXTENSIONS,
      allowedVideoExtensions: ALLOWED_VIDEO_EXTENSIONS,
    });
  });

  // Upload image or video manually from the administrator's device
  app.post(
    '/api/media/upload',
    mediaMutationRateLimiter,
    requireAdminApiAuth,
    (req: AuthenticatedRequest, res: express.Response) => {
      mediaUploadMiddleware.single('file')(req, res, (uploadErr: unknown) => {
        if (uploadErr) {
          if (uploadErr instanceof multer.MulterError && uploadErr.code === 'LIMIT_FILE_SIZE') {
            res.status(413).json({
              error: `File exceeds the maximum server upload limit (${Math.round(
                MEDIA_LIMITS.maxVideoBytes / (1024 * 1024),
              )} MB video / ${Math.round(MEDIA_LIMITS.maxImageBytes / (1024 * 1024))} MB image).`,
            });
            return;
          }
          res.status(400).json({
            error: uploadErr instanceof Error ? uploadErr.message : 'Upload failed.',
          });
          return;
        }

        const file = req.file;
        if (!file) {
          res.status(400).json({ error: 'No media file received. Attach a file in the "file" field.' });
          return;
        }

        const tmpPath = file.path;
        try {
          const expectedKindRaw = String(req.body?.expectedKind || req.query?.expectedKind || 'any');
          const expectedKind =
            expectedKindRaw === 'image' || expectedKindRaw === 'video' ? expectedKindRaw : 'any';

          const validation = validateDeviceMediaFile(
            {
              name: file.originalname,
              type: file.mimetype,
              size: file.size,
            },
            { expectedKind, limits: MEDIA_LIMITS },
          );

          if (!validation.ok || !validation.kind || !validation.mimeType || !validation.extension) {
            safeUnlink(tmpPath);
            res.status(400).json({ error: validation.reason || 'Unsupported media file.' });
            return;
          }

          const headerBuf = Buffer.alloc(32);
          const fd = fs.openSync(tmpPath, 'r');
          try {
            fs.readSync(fd, headerBuf, 0, 32, 0);
          } finally {
            fs.closeSync(fd);
          }

          if (!verifyMediaMagicBytes(headerBuf, validation.kind, validation.mimeType)) {
            safeUnlink(tmpPath);
            res.status(400).json({
              error:
                'Uploaded file contents do not match its image/video header. Rejected for security.',
            });
            return;
          }

          const storageKey = `${validation.kind}-${Date.now()}-${crypto
            .randomBytes(6)
            .toString('hex')}${validation.extension}`;

          if (!isValidMediaStorageKey(storageKey)) {
            safeUnlink(tmpPath);
            res.status(500).json({ error: 'Could not allocate safe storage key.' });
            return;
          }

          const finalPath = path.resolve(MEDIA_STORAGE_DIR, storageKey);
          if (!finalPath.startsWith(MEDIA_STORAGE_DIR + path.sep)) {
            safeUnlink(tmpPath);
            res.status(400).json({ error: 'Invalid destination path.' });
            return;
          }

          fs.renameSync(tmpPath, finalPath);

          res.json({
            ok: true,
            media: {
              kind: validation.kind,
              url: `/api/media/file/${storageKey}`,
              storageKey,
              mimeType: validation.mimeType,
              extension: validation.extension,
              sizeBytes: file.size,
              originalName: file.originalname.slice(0, 200),
              uploadedByUid: req.adminUser?.uid || '',
              uploadedByEmail: req.adminUser?.email || '',
            },
          });
        } catch (err) {
          safeUnlink(tmpPath);
          res.status(500).json({
            error: err instanceof Error ? err.message : 'Could not store uploaded media file.',
          });
        }
      });
    },
  );

  // Stream stored images and videos with HTTP 206 byte-range support
  app.get('/api/media/file/:storageKey', (req, res) => {
    const rawKey = String(req.params.storageKey || '');
    if (!isValidMediaStorageKey(rawKey)) {
      res.status(400).json({ error: 'Invalid media file identifier.' });
      return;
    }

    const filePath = path.resolve(MEDIA_STORAGE_DIR, rawKey);
    if (!filePath.startsWith(MEDIA_STORAGE_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid media path.' });
      return;
    }

    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Media file not found.' });
      return;
    }

    const stat = fs.statSync(filePath);
    if (!stat.isFile()) {
      res.status(404).json({ error: 'Media file not found.' });
      return;
    }

    const totalSize = stat.size;
    const contentType = getMimeTypeForStorageKey(rawKey);
    const baseHeaders: Record<string, string | number> = {
      'Content-Type': contentType,
      'Accept-Ranges': 'bytes',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'public, max-age=31536000, immutable',
      'Content-Disposition': 'inline',
    };

    const rangeHeader = req.headers.range;
    if (rangeHeader) {
      const match = rangeHeader.match(/^bytes=(\d*)-(\d*)$/);
      if (!match) {
        res.status(416).set('Content-Range', `bytes */${totalSize}`).end();
        return;
      }

      let start = match[1] ? Number(match[1]) : 0;
      let end = match[2] ? Number(match[2]) : totalSize - 1;

      if (!match[1] && match[2]) {
        const suffixLength = Number(match[2]);
        start = Math.max(0, totalSize - suffixLength);
        end = totalSize - 1;
      }

      if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= totalSize) {
        res.status(416).set('Content-Range', `bytes */${totalSize}`).end();
        return;
      }

      end = Math.min(end, totalSize - 1);
      const chunkSize = end - start + 1;
      res.writeHead(206, {
        ...baseHeaders,
        'Content-Range': `bytes ${start}-${end}/${totalSize}`,
        'Content-Length': chunkSize,
      });
      fs.createReadStream(filePath, { start, end }).pipe(res);
      return;
    }

    res.writeHead(200, {
      ...baseHeaders,
      'Content-Length': totalSize,
    });
    fs.createReadStream(filePath).pipe(res);
  });

  // Delete an uploaded device media binary (admin-authenticated)
  app.delete(
    '/api/media/file/:storageKey',
    mediaMutationRateLimiter,
    requireAdminApiAuth,
    (req, res) => {
      const rawKey = String(req.params.storageKey || '');
      if (!isValidMediaStorageKey(rawKey)) {
        res.status(400).json({ error: 'Invalid media file identifier.' });
        return;
      }

      const filePath = path.resolve(MEDIA_STORAGE_DIR, rawKey);
      if (!filePath.startsWith(MEDIA_STORAGE_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid media path.' });
        return;
      }

      const existed = fs.existsSync(filePath);
      if (existed) {
        safeUnlink(filePath);
      }
      res.json({ ok: true, deleted: existed });
    },
  );

  app.post('/api/ai/project-details', async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        res.status(500).json({
          error: 'GEMINI_API_KEY is not configured on the server.',
        });
        return;
      }

      const {
        kind = 'design',
        imageUrl = '',
        beforeImageUrl = '',
        galleryImages = [],
        title = '',
        subtitle = '',
        client = '',
        category = '',
        year = '',
        tools = [],
        deliverables = '',
        notes = '',
        categories = [],
        targetField = 'all',
      } = req.body || {};

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const availableCategories =
        Array.isArray(categories) && categories.length > 0
          ? categories.filter(
              (c: unknown): c is string =>
                typeof c === 'string' && c.trim().length > 0 && c.toLowerCase() !== 'all projects',
            )
          : [
              'Brand Identity',
              'Posters & Campaigns',
              'Digital E-Books',
              'AI Visuals & Portraits',
              'Editorial & retouch',
            ];

      if (kind === 'ugc' || kind === 'section') {
        const imagePart = await resolveImagePart(imageUrl);
        const schema = kind === 'ugc' ? UGC_REEL_SCHEMA : CUSTOM_SECTION_SCHEMA;
        const promptText =
          kind === 'ugc'
            ? [
                'You are the creative director for Malay Maniyar (Graphic Designer & UGC Creator).',
                'Analyze the uploaded vertical video frame and context to generate accurate, editable UGC reel details grounded in visual evidence.',
                title ? `Current title hint: "${title}".` : '',
                client
                  ? `Current client/brand hint: "${client}".`
                  : 'Only populate client if a brand name is clearly readable in the image.',
                notes ? `Notes: "${notes}".` : '',
              ]
                .filter(Boolean)
                .join(' ')
            : [
                'You are the creative director for Malay Maniyar (Graphic Designer & UGC Creator).',
                'Generate a structured portfolio section with an eyebrow, heading, body copy, CTA label, and 3 highlight cards.',
                title ? `Topic/Heading hint: "${title}".` : '',
                subtitle ? `Eyebrow hint: "${subtitle}".` : '',
                notes ? `Context hint: "${notes}".` : '',
              ]
                .filter(Boolean)
                .join(' ');

        const contents = imagePart ? [imagePart, { text: promptText }] : promptText;
        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents,
          config: {
            responseMimeType: 'application/json',
            responseSchema: schema,
          },
        });
        const parsed = JSON.parse(response.text || '{}');
        res.json({
          ok: true,
          analyzedImage: Boolean(imagePart),
          details: parsed,
        });
        return;
      }

      // Multi-image & Category-Aware Design Project Analysis
      const selectedCategory =
        typeof category === 'string' && category.trim()
          ? category.trim()
          : availableCategories[0] || 'Brand Identity';
      const isEditorial = isEditorialRetouchCategory(selectedCategory);

      const contentParts: Array<{ text: string } | InlineImagePart> = [];
      let analyzedImageCount = 0;

      const primaryPart = await resolveImagePart(imageUrl);
      if (primaryPart) {
        contentParts.push({
          text: isEditorial
            ? 'IMAGE 1 — Retouched (After) Final Project Image:'
            : 'IMAGE 1 — Primary Project Artwork Image:',
        });
        contentParts.push(primaryPart);
        analyzedImageCount += 1;
      }

      let hasBeforeAndAfterPair = false;
      if (isEditorial && typeof beforeImageUrl === 'string' && beforeImageUrl.trim()) {
        const beforePart = await resolveImagePart(beforeImageUrl);
        if (beforePart) {
          contentParts.push({
            text: 'IMAGE 2 — Original Unretouched (Before) Capture for Comparison:',
          });
          contentParts.push(beforePart);
          analyzedImageCount += 1;
          hasBeforeAndAfterPair = true;
        }
      }

      if (!isEditorial && Array.isArray(galleryImages) && galleryImages.length > 0) {
        const extraImages = galleryImages.slice(0, 4);
        for (let i = 0; i < extraImages.length; i++) {
          const gPart = await resolveImagePart(extraImages[i]);
          if (gPart) {
            contentParts.push({
              text: `SUPPORTING PROJECT IMAGE #${i + 2} (belongs to the same project):`,
            });
            contentParts.push(gPart);
            analyzedImageCount += 1;
          }
        }
      }

      const adminProvidedTools = Array.isArray(tools)
        ? tools.map((t: unknown) => String(t).trim()).filter(Boolean)
        : [];

      const categorySpecificInstructions = buildCategorySpecificAiInstructions(
        selectedCategory,
        hasBeforeAndAfterPair,
      );

      const requestedTargetField: 'all' | DesignAiFieldKey =
        targetField && targetField !== 'all' ? (targetField as DesignAiFieldKey) : 'all';

      const promptText = `You are an expert portfolio curator and visual analyst for Malay Maniyar's creative portfolio.
Carefully inspect all ${analyzedImageCount || 1} uploaded image(s) for this project before generating any field.

Identify:
- Visual subject, creative direction, layout composition, and visual style.
- Dominant color palette (extract 3 authentic hex colors directly from the image).
- Typography style and any visible readable text, headlines, or brand/client names inside the artwork.
- How multiple uploaded images relate to one another as part of a cohesive project.

${categorySpecificInstructions}

Administrator-Provided Context (preserve factual context; do not invent unverified facts):
- Selected Category: ${selectedCategory}
- Available Categories: ${availableCategories.join(', ')}
- Current Title: ${title || '(none)'}
- Current Subtitle: ${subtitle || '(none)'}
- Current Client: ${client || '(none — leave empty unless a brand/client name is clearly readable in the artwork)'}
- Current Year: ${year || new Date().getFullYear().toString()}
- Administrator-Specified Tools: ${adminProvidedTools.length > 0 ? adminProvidedTools.join(', ') : '(none provided — return [] for tools; do NOT guess software)'}
- Current Deliverables: ${deliverables || '(none)'}
- Current Design Rationale / Notes: ${notes || '(none)'}
- Target Generation Scope: ${
        requestedTargetField === 'all'
          ? 'Generate all applicable project fields.'
          : `Focus especially on crafting a fresh, high-precision suggestion for the "${requestedTargetField}" field while keeping it consistent with the existing project fields above.`
      }`;

      contentParts.push({ text: promptText });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: contentParts,
        config: {
          responseMimeType: 'application/json',
          responseSchema: DESIGN_PROJECT_SCHEMA,
        },
      });

      const rawText = response.text || '{}';
      const rawParsed = JSON.parse(rawText);

      const {
        sanitized,
        sources,
        visualEvidenceSummary,
        creativeInterpretationNotes,
      } = sanitizeAiDesignResponse({
        raw: rawParsed,
        category: selectedCategory,
        availableCategories,
        adminProvidedClient: typeof client === 'string' ? client : '',
        adminProvidedTools,
        adminProvidedYear: typeof year === 'string' ? year : '',
      });

      res.json({
        ok: true,
        analyzedImage: analyzedImageCount > 0,
        details: {
          ...sanitized,
          clientVisibleInImage: Boolean(rawParsed.clientVisibleInImage),
          visualEvidenceSummary,
          creativeInterpretationNotes,
          analyzedImageCount,
          sources,
        },
      });
    } catch (error) {
      console.error('AI project auto-fill error:', error);
      res.status(500).json({
        error:
          error instanceof Error
            ? error.message
            : 'Could not generate AI project details right now. You can retry or edit fields manually.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*all', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
