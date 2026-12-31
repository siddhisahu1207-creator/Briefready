import 'dotenv/config';
import { GoogleGenAI } from '@google/genai';
import { spawn } from 'child_process';
import express, { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Shared Gemini client (server-side only, zero client-side key exposure)
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const GEMINI_MODEL = 'gemini-helium';

function runPythonEngine<T>(payload: Record<string, unknown>): Promise<T> {
  return new Promise((resolve, reject) => {
    const cliPath = path.resolve(__dirname, 'backend', 'cli.py');
    const proc = spawn('python3', [cliPath], {
      cwd: path.resolve(__dirname, 'backend'),
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';

    const timer = setTimeout(() => {
      proc.kill('SIGKILL');
      reject(new Error('Python verification engine timed out.'));
    }, 15000);

    proc.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf8');
    });

    proc.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8');
    });

    proc.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });

    proc.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        reject(new Error(stderr.trim() || `Python engine exited with code ${code}`));
        return;
      }
      try {
        resolve(JSON.parse(stdout) as T);
      } catch (parseErr) {
        reject(new Error(`Failed to parse Python engine output: ${String(parseErr)}`));
      }
    });

    proc.stdin.write(JSON.stringify(payload));
    proc.stdin.end();
  });
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID') || raw.includes('401') || raw.includes('403')) {
    return {
      status: 403,
      message: 'Please check your GEMINI_API_KEY configuration in Settings > Secrets and try again.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'The language analysis quota was temporarily reached. Please wait a moment and retry.',
    };
  }
  return {
    status: 500,
    message: raw || 'Language extraction failed. Please try again.',
  };
}

const EXTRACT_SCHEMA = {
  type: 'object',
  properties: {
    projectTitle: {
      type: 'string',
      description: 'Short, factual 3-6 word project title grounded strictly in the client request.',
    },
    executiveSummary: {
      type: 'string',
      description: 'One or two factual sentences summarizing only what the client explicitly requested. Use "To be confirmed" for unstated goals or constraints.',
    },
    candidates: {
      type: 'array',
      description: 'Every explicit requirement, vague statement, and essential missing scoping decision.',
      items: {
        type: 'object',
        properties: {
          requirement: {
            type: 'string',
            description: 'Concise requirement label (3-7 words).',
          },
          category: {
            type: 'string',
            enum: [
              'pages_and_features',
              'design',
              'payments',
              'accounts',
              'deadline',
              'budget',
              'content_ownership',
              'revisions',
              'integrations',
              'mobile',
              'hosting',
              'seo',
              'other',
            ],
          },
          status: {
            type: 'string',
            enum: ['Confirmed', 'Unclear', 'Missing'],
          },
          quote: {
            type: 'string',
            description: 'Exact verbatim substring copied character-for-character from the client request. Empty string "" if Missing.',
          },
          detailsMissing: {
            type: 'boolean',
            description: 'True if the phrase mentions a topic without actionable specifics.',
          },
          whyItMatters: {
            type: 'string',
            description: 'Plain-language reason why this open decision affects scope, cost, or timeline.',
          },
          suggestedQuestion: {
            type: 'string',
            description: 'One polite, plain-language question to send directly to the client.',
          },
        },
        required: ['requirement', 'category', 'status', 'quote', 'detailsMissing', 'whyItMatters', 'suggestedQuestion'],
      },
    },
  },
  required: ['projectTitle', 'executiveSummary', 'candidates'],
};

const DIFF_SCHEMA = {
  type: 'object',
  properties: {
    changes: {
      type: 'array',
      description: 'Scope additions, changes, or removals explicitly stated in the follow-up client message.',
      items: {
        type: 'object',
        properties: {
          requirement: {
            type: 'string',
            description: 'Concise label for the requirement added, changed, or removed.',
          },
          category: {
            type: 'string',
            enum: [
              'pages_and_features',
              'design',
              'payments',
              'accounts',
              'deadline',
              'budget',
              'content_ownership',
              'revisions',
              'integrations',
              'mobile',
              'hosting',
              'seo',
              'other',
            ],
          },
          changeType: {
            type: 'string',
            enum: ['Added', 'Changed', 'Removed'],
          },
          quote: {
            type: 'string',
            description: 'Exact verbatim substring copied character-for-character from the follow-up client message proving this change.',
          },
          summary: {
            type: 'string',
            description: 'One concise plain-language sentence explaining how the follow-up affects the previous brief.',
          },
        },
        required: ['requirement', 'category', 'changeType', 'quote', 'summary'],
      },
    },
  },
  required: ['changes'],
};

const EXTRACT_SYSTEM_INSTRUCTION = `You are the stateless language extraction layer of BriefReady 2.0, an Evidence-Based Project Scope & Risk Analysis System.

Strict rules:
1. NEVER invent features, pages, login flows, payments, or deadlines that are not explicitly mentioned in the client text.
2. For every Confirmed or Unclear item, copy the EXACT verbatim substring from the client text into "quote" (character for character, no paraphrasing, no ellipses).
3. If an item is Missing (not mentioned anywhere in the client text), set "status" to "Missing" and "quote" to "".
4. Mark subjective or unquantified phrases ("modern", "simple", "clean", "quickly", "ASAP", "maybe", "later", "basic", "professional") as "Unclear" with detailsMissing: true.
5. Do not mark anything Confirmed if details are ambiguous, hedged, or contradicted elsewhere in the message.
6. Always include key scoping categories when absent or unclear: pages_and_features, payments, accounts, deadline, budget, content_ownership, revisions.
7. Write polite, non-technical, plain-language questions suitable for emailing directly to a client.`;

const DIFF_SYSTEM_INSTRUCTION = `You are the stateless follow-up scope change extractor for BriefReady 2.0.

You receive:
- The saved previous brief scope (requirements list)
- A new follow-up client message

Strict rules:
1. Identify ONLY changes explicitly stated in the FOLLOW-UP message:
   - "Added": a new feature/page/constraint not confirmed in the previous brief.
   - "Changed": an update, deadline shift, expansion, or clarification to an existing requirement.
   - "Removed": a requirement the client explicitly cancels, drops, or excludes.
2. Copy the EXACT verbatim substring from the FOLLOW-UP message into "quote". Never quote the previous brief in "quote". Never paraphrase.
3. Do NOT fabricate implied features. If the client writes "also add online payments", report ONLY what is stated (do not invent coupons or shipping APIs unless written).`;

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  app.get('/api/health', async (_req: Request, res: Response) => {
    try {
      const check = await runPythonEngine<{ counts: Record<string, number> }>({
        action: 'verify',
        sourceText: 'test website',
        candidates: [],
      });
      res.json({
        status: 'ok',
        verificationEngine: 'python3',
        checksReady: Boolean(check),
        llmConfigured: Boolean(process.env.GEMINI_API_KEY),
      });
    } catch (err) {
      res.status(500).json({ status: 'error', message: String(err) });
    }
  });

  app.post('/api/analyze', async (req: Request, res: Response) => {
    const clientRequest = typeof req.body?.clientRequest === 'string' ? req.body.clientRequest.trim() : '';
    const customTitle = typeof req.body?.projectTitle === 'string' ? req.body.projectTitle.trim() : '';

    if (clientRequest.length < 5) {
      res.status(400).json({ error: 'Please paste a client request of at least 5 characters.' });
      return;
    }
    if (clientRequest.length > 15000) {
      res.status(400).json({ error: 'Client request text is too long (maximum 15,000 characters).' });
      return;
    }
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to run analysis.',
      });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: GEMINI_MODEL,
        input: `Analyze this client project request and extract candidate requirements strictly grounded in exact verbatim quotes.\n\nCLIENT REQUEST:\n"""\n${clientRequest}\n"""`,
        system_instruction: EXTRACT_SYSTEM_INSTRUCTION,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: EXTRACT_SCHEMA,
        },
      });

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) {
        res.status(502).json({ error: 'Language layer returned an empty response. Please retry.' });
        return;
      }

      const extracted = JSON.parse(rawJson) as {
        projectTitle?: string;
        executiveSummary?: string;
        candidates?: Array<Record<string, unknown>>;
      };

      // Deterministic Python verification (No Unsupported Requirement Rule + offsets + Risk Radar + Readiness)
      const verified = await runPythonEngine<Record<string, unknown>>({
        action: 'verify',
        sourceText: clientRequest,
        candidates: Array.isArray(extracted.candidates) ? extracted.candidates : [],
      });

      res.json({
        projectTitle: customTitle || extracted.projectTitle || 'Untitled Client Brief',
        executiveSummary:
          extracted.executiveSummary ||
          'Draft summary generated from verified client statements. Unstated items remain To be confirmed.',
        sourceText: clientRequest,
        ...verified,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/diff', async (req: Request, res: Response) => {
    const previousBrief = req.body?.previousBrief as Record<string, unknown> | undefined;
    const followupText = typeof req.body?.followupText === 'string' ? req.body.followupText.trim() : '';

    if (!previousBrief || !Array.isArray(previousBrief.requirements)) {
      res.status(400).json({ error: 'A saved previous brief (v1) is required before running a scope diff.' });
      return;
    }
    if (followupText.length < 4) {
      res.status(400).json({ error: 'Please paste a follow-up client message to compare.' });
      return;
    }
    if (followupText.length > 12000) {
      res.status(400).json({ error: 'Follow-up message is too long (maximum 12,000 characters).' });
      return;
    }
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to run scope comparison.',
      });
      return;
    }

    try {
      const conciseScope = (previousBrief.requirements as Array<Record<string, unknown>>).map((r) => ({
        requirement: r.requirement,
        category: r.category,
        status: r.status,
        quote: r.quote || null,
      }));

      const interaction = await ai.interactions.create({
        model: GEMINI_MODEL,
        input: `PREVIOUS BRIEF (v${String(previousBrief.version ?? 1)}) REQUIREMENTS:\n${JSON.stringify(conciseScope, null, 2)}\n\nNEW FOLLOW-UP CLIENT MESSAGE:\n"""\n${followupText}\n"""\n\nExtract only explicit Added, Changed, or Removed items from the follow-up message with exact verbatim quotes from the follow-up message.`,
        system_instruction: DIFF_SYSTEM_INSTRUCTION,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: DIFF_SCHEMA,
        },
      });

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) {
        res.status(502).json({ error: 'Language layer returned an empty diff response. Please retry.' });
        return;
      }

      const extracted = JSON.parse(rawJson) as {
        changes?: Array<Record<string, unknown>>;
      };

      const diffResult = await runPythonEngine<Record<string, unknown>>({
        action: 'diff',
        previousBrief,
        followupText,
        candidateChanges: Array.isArray(extracted.changes) ? extracted.changes : [],
      });

      res.json({
        followupText,
        ...diffResult,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Deterministic re-verification route (runs pure Python without an LLM call)
  app.post('/api/verify', async (req: Request, res: Response) => {
    const sourceText = typeof req.body?.sourceText === 'string' ? req.body.sourceText : '';
    const candidates = Array.isArray(req.body?.candidates) ? req.body.candidates : [];
    try {
      const verified = await runPythonEngine<Record<string, unknown>>({
        action: 'verify',
        sourceText,
        candidates,
      });
      res.json(verified);
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BriefReady 2.0 server listening on http://localhost:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start BriefReady server:', err);
  process.exit(1);
});
