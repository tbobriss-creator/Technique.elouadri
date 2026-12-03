import express, { Request, Response, NextFunction } from 'express';
import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

interface FirebaseConfigFile {
  apiKey?: string;
  projectId?: string;
  firestoreDatabaseId?: string;
}

let firebaseApiKey = '';
let firebaseProjectId = '';
let firestoreDatabaseId = '(default)';
try {
  const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    const raw = fs.readFileSync(cfgPath, 'utf-8');
    const parsed = JSON.parse(raw) as FirebaseConfigFile;
    firebaseApiKey = parsed.apiKey || '';
    firebaseProjectId = parsed.projectId || '';
    firestoreDatabaseId = parsed.firestoreDatabaseId || '(default)';
  }
} catch (err) {
  console.error('Failed to read firebase-applet-config.json:', err);
}

const getAiClient = (): GoogleGenAI | null => {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey: key,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
};

interface VerifiedAuthUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  idToken: string;
}

interface AuthenticatedRequest extends Request {
  authUser?: VerifiedAuthUser;
}

async function verifyFirebaseBearer(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const idToken = authHeader.slice(7).trim();
    if (!idToken || !firebaseApiKey) {
      res.status(401).json({ error: 'Invalid authentication configuration' });
      return;
    }

    const lookupRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );

    if (!lookupRes.ok) {
      res.status(401).json({ error: 'Invalid or expired session token' });
      return;
    }

    const data = (await lookupRes.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const user = data.users?.[0];
    if (!user || !user.localId || !user.email || !user.emailVerified) {
      res.status(403).json({ error: 'Verified account required' });
      return;
    }

    req.authUser = {
      uid: user.localId,
      email: user.email.toLowerCase(),
      emailVerified: Boolean(user.emailVerified),
      idToken,
    };
    next();
  } catch (err) {
    console.error('Token verification failed:', err);
    res.status(500).json({ error: 'Authentication check failed' });
  }
}

async function requireManager(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.authUser || !firebaseProjectId) {
      res.status(403).json({ error: 'Manager permission required' });
      return;
    }

    const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      firebaseProjectId
    )}/databases/${encodeURIComponent(firestoreDatabaseId)}/documents/team_config/access`;

    const fsRes = await fetch(docUrl, {
      headers: { Authorization: `Bearer ${req.authUser.idToken}` },
    });

    if (!fsRes.ok) {
      res.status(403).json({ error: 'Manager permission required' });
      return;
    }

    const docJson = (await fsRes.json()) as {
      fields?: { managerEmail?: { stringValue?: string } };
    };
    const managerEmail = (docJson.fields?.managerEmail?.stringValue || '').trim().toLowerCase();
    if (!managerEmail || req.authUser.email !== managerEmail) {
      res.status(403).json({ error: 'Manager permission required' });
      return;
    }

    next();
  } catch (err) {
    console.error('Manager verification failed:', err);
    res.status(500).json({ error: 'Manager check failed' });
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '6mb' }));

  // AI configuration status (authenticated users)
  app.get('/api/ai/status', verifyFirebaseBearer, (_req: AuthenticatedRequest, res: Response) => {
    const configured = Boolean(getAiClient());
    res.json({
      configured,
      textModel: 'gemini-4-hydrogen',
      transcribeModel: 'gemini-3.5-transcribe',
    });
  });

  // Manager-only AI Assistant
  app.post('/api/ai/assistant', verifyFirebaseBearer, requireManager, async (req: AuthenticatedRequest, res: Response) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server. Set it in Settings > Secrets.',
      });
      return;
    }

    try {
      const { question, language, recordsSummary, history } = req.body as {
        question?: string;
        language?: 'ar' | 'fr';
        recordsSummary?: string;
        history?: Array<{ role: 'user' | 'assistant'; text: string }>;
      };

      if (!question || typeof question !== 'string' || question.trim().length === 0) {
        res.status(400).json({ error: 'Question is required' });
        return;
      }

      const langInstruction =
        language === 'fr'
          ? 'Réponds en français clair, structuré et professionnel pour un responsable de maintenance frigorifique industrielle.'
          : 'أجب بالعربية الواضحة والمهنية المناسبة لمسؤول صيانة التبريد الصناعي (مع إبقاء المصطلحات التقنية الشائعة مثل compresseur أو bar واضحة عند الحاجة).';

      const systemInstruction = [
        langInstruction,
        'RÈGLES STRICTES / قواعد صارمة:',
        '1. Utilise UNIQUEMENT les données enregistrées fournies dans le contexte. Ne jamais inventer de mesures, de pressions, de températures, de limites de fonctionnement constructeur, ni de diagnostics confirmés.',
        '2. Avant toute analyse approfondie, vérifie si des informations essentielles manquent dans les fiches concernées (mesures manquantes, type de fluide, intensités, état du compresseur, travaux effectués). Si des infos manquent, POSE D’ABORD DES QUESTIONS PRÉCISES au responsable sur ces éléments manquants.',
        '3. Sépare toujours clairement deux sections : (A) الوقائع المسجلة / Faits enregistrés et (B) الاحتمالات ونقاط الفحص المقترحة / Hypothèses et points de contrôle.',
        '4. Ne donne JAMAIS d’instructions dangereuses basées sur des informations incomplètes (ex: shunter une sécurité HP/BP, ouvrir un circuit sous pression). Rappelle systématiquement de suivre les procédures de sécurité (consignation/LOTO, EPI) et les manuels du constructeur.',
      ].join('\n');

      const historyBlock = Array.isArray(history)
        ? history
            .slice(-6)
            .map((h) => `${h.role === 'user' ? 'Manager' : 'Assistant'}: ${String(h.text).slice(0, 1200)}`)
            .join('\n')
        : '';

      const prompt = [
        '=== DONNÉES ENREGISTRÉES DANS L’APPLICATION ===',
        String(recordsSummary || 'Aucune donnée enregistrée.').slice(0, 24000),
        historyBlock ? `\n=== HISTORIQUE RÉCENT ===\n${historyBlock}` : '',
        `\n=== QUESTION DU RESPONSABLE ===\n${question.slice(0, 2000)}`,
      ]
        .filter(Boolean)
        .join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction,
        },
      });

      res.json({
        answer: response.text || '',
      });
    } catch (err) {
      console.error('AI assistant error:', err);
      const message = err instanceof Error ? err.message : 'AI request failed';
      res.status(500).json({ error: message });
    }
  });

  // Media summarization for interventions (photos & optional audio)
  app.post('/api/ai/summarize-media', verifyFirebaseBearer, async (req: AuthenticatedRequest, res: Response) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server.',
      });
      return;
    }

    try {
      const { images, audio, context, language } = req.body as {
        images?: Array<{ mimeType: string; data: string }>;
        audio?: { mimeType: string; data: string } | null;
        context?: { equipmentName?: string; equipmentType?: string; location?: string; problem?: string };
        language?: 'ar' | 'fr';
      };

      const validImages = Array.isArray(images)
        ? images
            .slice(0, 3)
            .filter((img) => img && typeof img.data === 'string' && typeof img.mimeType === 'string' && img.mimeType.startsWith('image/'))
        : [];

      const hasAudio = Boolean(audio && typeof audio.data === 'string' && typeof audio.mimeType === 'string' && audio.mimeType.startsWith('audio/'));

      if (validImages.length === 0 && !hasAudio) {
        res.status(400).json({ error: 'At least one photo or audio recording is required' });
        return;
      }

      let transcript = '';
      if (hasAudio && audio) {
        const transcribeResp = await ai.models.generateContent({
          model: 'gemini-3.5-transcribe',
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType: audio.mimeType,
                  data: audio.data,
                },
              },
              {
                text:
                  language === 'fr'
                    ? 'Transcris exactement ce qui est dit dans cet enregistrement audio de technicien frigoriste (arabe dialectal/standard ou français), sans rien inventer.'
                    : 'فرّغ بدقة ما يقال في هذا التسجيل الصوتي لتقني التبريد (بالعربية أو الدارجة أو الفرنسية) بدون إضافة أو اختراع أي تفاصيل غير مسموعة.',
              },
            ],
          },
        });
        transcript = (transcribeResp.text || '').trim();
      }

      const parts: Array<{ inlineData?: { mimeType: string; data: string }; text?: string }> = [];
      for (const img of validImages) {
        parts.push({
          inlineData: {
            mimeType: img.mimeType,
            data: img.data,
          },
        });
      }

      const summaryPrompt =
        language === 'fr'
          ? [
              `Contexte intervention: Équipement=${context?.equipmentName || '-'}, Type=${context?.equipmentType || '-'}, Lieu=${context?.location || '-'}, Problème=${context?.problem || '-'}.`,
              transcript ? `Transcription audio: "${transcript}"` : '',
              'Résume de façon factuelle uniquement ce qui est visible sur les photos et/ou entendu dans l’audio.',
              'Ne jamais inventer de détails absents ou illisibles. Si une lecture ou anomalie n’est pas nette, indique-le explicitement.',
              'Sépare clairement: 1) Faits observés / entendus, 2) Hypothèses éventuelles (à vérifier par le responsable).',
            ]
              .filter(Boolean)
              .join('\n')
          : [
              `سياق التدخل: المعدة=${context?.equipmentName || '-'}، النوع=${context?.equipmentType || '-'}، المكان=${context?.location || '-'}، المشكل=${context?.problem || '-'}.`,
              transcript ? `تفريغ التسجيل الصوتي: "${transcript}"` : '',
              'لخّص بدقة وموضوعية فقط ما يظهر بوضوح في الصور و/أو ما سُمع في التسجيل الصوتي.',
              'ممنوع اختراع أي تفاصيل غير ظاهرة أو غير مسموعة. إذا كان هناك رقم أو تفصيل غير واضح صرّح بذلك.',
              'افصل بوضوح بين: 1) الوقائع الملاحظة أو المسموعة، 2) الاحتمالات الممكنة (تحتاج مراجعة الرئيس).',
            ]
              .filter(Boolean)
              .join('\n');

      parts.push({ text: summaryPrompt });

      const summaryResp = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: { parts },
      });

      res.json({
        transcript,
        summary: (summaryResp.text || '').trim(),
      });
    } catch (err) {
      console.error('AI media summary error:', err);
      const message = err instanceof Error ? err.message : 'Media summarization failed';
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    process.env.DISABLE_HMR = 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const transformed = await vite.transformRequest('/@vite/client');
        if (!transformed) {
          next();
          return;
        }
        const safeCode = transformed.code
          .replace(
            /transport\.connect\(createHMRHandler\(handleMessage\)\);?/g,
            '/* HMR disabled */'
          )
          .replace(
            /else throw new SendBeforeConnectError\([^)]*\);/g,
            'else return;'
          );
        res.status(200).type('application/javascript').send(safeCode);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server startup failed:', err);
  process.exit(1);
});
