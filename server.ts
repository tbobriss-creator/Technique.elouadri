import express, { Request, Response } from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  GenericReq,
  GenericRes,
  handleAiAssistant,
  handleAiStatus,
  handleAiSummarizeMedia,
} from './api/_lib/aiCore.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '6mb' }));

  app.get('/api/ai/status', (req: Request, res: Response) => {
    void handleAiStatus(req as unknown as GenericReq, res as unknown as GenericRes);
  });

  app.post('/api/ai/assistant', (req: Request, res: Response) => {
    void handleAiAssistant(req as unknown as GenericReq, res as unknown as GenericRes);
  });

  app.post('/api/ai/summarize-media', (req: Request, res: Response) => {
    void handleAiSummarizeMedia(req as unknown as GenericReq, res as unknown as GenericRes);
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
