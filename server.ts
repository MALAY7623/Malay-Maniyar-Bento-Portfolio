import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type, type Schema } from '@google/genai';
import dotenv from 'dotenv';

import {
  buildCategorySpecificAiInstructions,
  sanitizeAiDesignResponse,
  type DesignAiFieldKey,
} from './src/utils/aiAutoFillLogic';
import { isEditorialRetouchCategory } from './src/utils/portfolioLogic';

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

  // 2. Local project asset (/src/assets/... or /assets/images/... or /assets/aistudio/...)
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
