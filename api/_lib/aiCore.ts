import type { IncomingMessage, ServerResponse } from 'http';
import { GoogleGenAI } from '@google/genai';
import fs from 'fs';
import path from 'path';

interface FirebaseConfigFile {
  apiKey?: string;
  projectId?: string;
  firestoreDatabaseId?: string;
}

export interface VerifiedAuthUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  idToken: string;
}

export type GenericReq = IncomingMessage & {
  body?: unknown;
  headers: Record<string, string | string[] | undefined>;
};

export type GenericRes = ServerResponse & {
  status?: (code: number) => GenericRes;
  json?: (data: unknown) => void;
};

let cachedConfig: FirebaseConfigFile | null = null;

function getFirebaseConfig(): { apiKey: string; projectId: string; databaseId: string } {
  if (!cachedConfig) {
    cachedConfig = {};
    const candidates = [
      path.resolve(process.cwd(), 'firebase-applet-config.json'),
      path.resolve(process.cwd(), '..', 'firebase-applet-config.json'),
    ];
    for (const cfgPath of candidates) {
      try {
        if (fs.existsSync(cfgPath)) {
          const raw = fs.readFileSync(cfgPath, 'utf-8');
          cachedConfig = JSON.parse(raw) as FirebaseConfigFile;
          break;
        }
      } catch (err) {
        console.error('Failed to read firebase-applet-config.json:', err);
      }
    }
  }

  return {
    apiKey: process.env.FIREBASE_API_KEY || cachedConfig.apiKey || '',
    projectId: process.env.FIREBASE_PROJECT_ID || cachedConfig.projectId || '',
    databaseId: process.env.FIREBASE_DATABASE_ID || cachedConfig.firestoreDatabaseId || '(default)',
  };
}

export function getAiClient(): GoogleGenAI | null {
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
}

export function sendJson(res: GenericRes, statusCode: number, data: unknown): void {
  if (res && typeof (res as unknown as { status?: unknown }).status === 'function') {
    ((res as unknown as { status: (code: number) => { json: (d: unknown) => void } }).status(statusCode)).json(data);
    return;
  }
  if (res) {
    res.statusCode = statusCode;
    if (typeof res.setHeader === 'function') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
    }
    if (typeof res.end === 'function') {
      res.end(JSON.stringify(data));
    }
  }
}

export async function readJsonBody<T>(req: GenericReq): Promise<T> {
  if (req.body && typeof req.body === 'object') {
    return req.body as T;
  }
  if (typeof req.body === 'string') {
    return JSON.parse(req.body || '{}') as T;
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf-8').trim();
  if (!raw) return {} as T;
  return JSON.parse(raw) as T;
}

export async function verifyFirebaseBearer(
  req: GenericReq,
  res: GenericRes
): Promise<VerifiedAuthUser | null> {
  try {
    const rawHeader = req.headers.authorization;
    const authHeader = Array.isArray(rawHeader) ? rawHeader[0] || '' : rawHeader || '';
    if (!authHeader.startsWith('Bearer ')) {
      sendJson(res, 401, { error: 'Authentication required' });
      return null;
    }
    const idToken = authHeader.slice(7).trim();
    const { apiKey } = getFirebaseConfig();
    if (!idToken || !apiKey) {
      sendJson(res, 401, { error: 'Invalid authentication configuration' });
      return null;
    }

    const lookupRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );

    if (!lookupRes.ok) {
      sendJson(res, 401, { error: 'Invalid or expired session token' });
      return null;
    }

    const data = (await lookupRes.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const user = data.users?.[0];
    if (!user || !user.localId || !user.email || !user.emailVerified) {
      sendJson(res, 403, { error: 'Verified account required' });
      return null;
    }

    return {
      uid: user.localId,
      email: user.email.toLowerCase(),
      emailVerified: Boolean(user.emailVerified),
      idToken,
    };
  } catch (err) {
    console.error('Token verification failed:', err);
    sendJson(res, 500, { error: 'Authentication check failed' });
    return null;
  }
}

export async function requireManager(
  authUser: VerifiedAuthUser,
  res: GenericRes
): Promise<boolean> {
  try {
    const { projectId, databaseId } = getFirebaseConfig();
    if (!projectId) {
      sendJson(res, 403, { error: 'Manager permission required' });
      return false;
    }

    const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/${encodeURIComponent(databaseId)}/documents/team_config/access`;

    const fsRes = await fetch(docUrl, {
      headers: { Authorization: `Bearer ${authUser.idToken}` },
    });

    if (!fsRes.ok) {
      sendJson(res, 403, { error: 'Manager permission required' });
      return false;
    }

    const docJson = (await fsRes.json()) as {
      fields?: { managerEmail?: { stringValue?: string } };
    };
    const managerEmail = (docJson.fields?.managerEmail?.stringValue || '').trim().toLowerCase();
    if (!managerEmail || authUser.email !== managerEmail) {
      sendJson(res, 403, { error: 'Manager permission required' });
      return false;
    }

    return true;
  } catch (err) {
    console.error('Manager verification failed:', err);
    sendJson(res, 500, { error: 'Manager check failed' });
    return false;
  }
}

export async function handleAiStatus(req: GenericReq, res: GenericRes): Promise<void> {
  const user = await verifyFirebaseBearer(req, res);
  if (!user) return;
  const configured = Boolean(getAiClient());
  sendJson(res, 200, {
    configured,
    textModel: 'gemini-4-hydrogen',
    transcribeModel: 'gemini-3.5-transcribe',
  });
}

export async function handleAiAssistant(req: GenericReq, res: GenericRes): Promise<void> {
  const user = await verifyFirebaseBearer(req, res);
  if (!user) return;
  const isMgr = await requireManager(user, res);
  if (!isMgr) return;

  const ai = getAiClient();
  if (!ai) {
    sendJson(res, 503, {
      error: 'GEMINI_API_KEY is not configured on the server. Set it in Settings > Secrets.',
    });
    return;
  }

  try {
    const { question, language, recordsSummary, history } = await readJsonBody<{
      question?: string;
      language?: 'ar' | 'fr';
      recordsSummary?: string;
      history?: Array<{ role: 'user' | 'assistant'; text: string }>;
    }>(req);

    if (!question || typeof question !== 'string' || question.trim().length === 0) {
      sendJson(res, 400, { error: 'Question is required' });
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

    sendJson(res, 200, {
      answer: response.text || '',
    });
  } catch (err) {
    console.error('AI assistant error:', err);
    const message = err instanceof Error ? err.message : 'AI request failed';
    sendJson(res, 500, { error: message });
  }
}

export async function handleAiSummarizeMedia(req: GenericReq, res: GenericRes): Promise<void> {
  const user = await verifyFirebaseBearer(req, res);
  if (!user) return;

  const ai = getAiClient();
  if (!ai) {
    sendJson(res, 503, {
      error: 'GEMINI_API_KEY is not configured on the server.',
    });
    return;
  }

  try {
    const { images, audio, context, language } = await readJsonBody<{
      images?: Array<{ mimeType: string; data: string }>;
      audio?: { mimeType: string; data: string } | null;
      context?: { equipmentName?: string; equipmentType?: string; location?: string; problem?: string };
      language?: 'ar' | 'fr';
    }>(req);

    const validImages = Array.isArray(images)
      ? images
          .slice(0, 3)
          .filter((img) => img && typeof img.data === 'string' && typeof img.mimeType === 'string' && img.mimeType.startsWith('image/'))
      : [];

    const hasAudio = Boolean(audio && typeof audio.data === 'string' && typeof audio.mimeType === 'string' && audio.mimeType.startsWith('audio/'));

    if (validImages.length === 0 && !hasAudio) {
      sendJson(res, 400, { error: 'At least one photo or audio recording is required' });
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

    sendJson(res, 200, {
      transcript,
      summary: (summaryResp.text || '').trim(),
    });
  } catch (err) {
    console.error('AI media summary error:', err);
    const message = err instanceof Error ? err.message : 'Media summarization failed';
    sendJson(res, 500, { error: message });
  }
}
