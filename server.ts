import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type, type Schema } from '@google/genai';
import dotenv from 'dotenv';

dotenv.config();

const PORT = 3000;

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

  // 2. Local project asset (/src/assets/... or /assets/images/...)
  if (trimmed.startsWith('/src/assets/') || trimmed.startsWith('/assets/images/')) {
    try {
      const cleanRel = trimmed.split('?')[0].replace(/^\//, '');
      const candidatePaths = [
        path.resolve(process.cwd(), cleanRel),
        path.resolve(process.cwd(), 'public', cleanRel),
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
      if (arrayBuf.byteLength > 4 * 1024 * 1024) return null;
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
      description: 'Editorial project title (e.g., "Verve — Botanical Packaging System")',
    },
    subtitle: {
      type: Type.STRING,
      description: 'Concise 1-line subtitle describing the design craft and medium',
    },
    client: {
      type: Type.STRING,
      description: 'Brand or client name inferred from the artwork or context',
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
      description: '2 to 4 creative tools used (e.g., "Photoshop", "Canva", "AI Studio", "Illustrator")',
    },
    deliverables: {
      type: Type.STRING,
      description: 'Dot-separated deliverables line (e.g., "Brand Identity · Packaging Die-Lines · Social Kit")',
    },
    rationale: {
      type: Type.STRING,
      description: '2-sentence editorial design rationale explaining typography, grid, lighting, or visual direction',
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
      description: '3 to 4 dominant color swatches extracted from the visual artwork',
    },
  },
  required: [
    'title',
    'subtitle',
    'client',
    'category',
    'year',
    'aspectClass',
    'tools',
    'deliverables',
    'rationale',
    'palette',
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
      description: 'D2C brand or client name',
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
  app.use(express.json({ limit: '4mb' }));

  // Serve high-resolution portfolio images directly in both dev and production
  app.use('/assets/images', express.static(path.join(process.cwd(), 'public/assets/images')));
  app.use('/src/assets/images', express.static(path.join(process.cwd(), 'src/assets/images')));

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
        title = '',
        client = '',
        category = '',
        categories = [],
      } = req.body || {};

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const availableCategories =
        Array.isArray(categories) && categories.length > 0
          ? categories.filter((c: unknown) => typeof c === 'string' && c !== 'All Projects')
          : ['Brand Identity', 'Posters & Campaigns', 'Digital E-Books', 'AI Visuals & Portraits'];

      const imagePart = await resolveImagePart(imageUrl);

      let promptText = '';
      let schema: Schema = DESIGN_PROJECT_SCHEMA;

      if (kind === 'ugc') {
        schema = UGC_REEL_SCHEMA;
        promptText = [
          'You are the creative director for Malay Maniyar (Graphic Designer & UGC Creator).',
          'Analyze the uploaded/provided vertical video frame or context and generate polished, conversion-focused UGC reel case study details.',
          title ? `Current title hint: "${title}".` : '',
          client ? `Current client/brand hint: "${client}".` : '',
          'Keep the tone sharp, modern, editorial, and authentic to D2C short-form video creation.',
        ]
          .filter(Boolean)
          .join(' ');
      } else if (kind === 'section') {
        schema = CUSTOM_SECTION_SCHEMA;
        promptText = [
          'You are the creative director for Malay Maniyar (Graphic Designer & UGC Creator).',
          'Generate a structured portfolio section with an eyebrow, heading, body copy, CTA label, and 3 highlight cards.',
          title ? `Topic/Heading hint: "${title}".` : '',
          client ? `Context hint: "${client}".` : '',
        ]
          .filter(Boolean)
          .join(' ');
      } else {
        schema = DESIGN_PROJECT_SCHEMA;
        promptText = [
          'You are the creative director for Malay Maniyar (Graphic Designer & UGC Creator).',
          'Analyze the uploaded artwork image (and any text hints) to auto-fill complete, gallery-ready portfolio project details.',
          `Choose the best matching category from this exact list: ${JSON.stringify(availableCategories)}.`,
          title ? `Current title hint: "${title}".` : '',
          client ? `Current client hint: "${client}".` : '',
          category ? `Current category hint: "${category}".` : '',
          'Extract 3 to 4 dominant hex color swatches (#RRGGBB) that genuinely reflect the artwork palette, plus realistic tools, deliverables, and a 2-sentence Swiss editorial design rationale.',
        ]
          .filter(Boolean)
          .join(' ');
      }

      const contents = imagePart ? [imagePart, { text: promptText }] : promptText;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents,
        config: {
          responseMimeType: 'application/json',
          responseSchema: schema,
        },
      });

      const rawText = response.text || '{}';
      const parsed = JSON.parse(rawText);

      res.json({
        ok: true,
        analyzedImage: Boolean(imagePart),
        details: parsed,
      });
    } catch (error) {
      console.error('AI project auto-fill error:', error);
      res.status(500).json({
        error:
          error instanceof Error
            ? error.message
            : 'Could not generate AI project details right now.',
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
