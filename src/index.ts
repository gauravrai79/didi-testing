import 'dotenv/config';
import Fastify from 'fastify';
import { connectDB } from './services/db';
import { handleWebhook, verifyWebhook } from './webhook';
import { startMorningNudge } from './jobs/morning-nudge';
import { startEveningSRS } from './jobs/evening-srs';
import { startSaturdayStory } from './jobs/saturday-story';
import { startSundayCard } from './jobs/sunday-card';
import { registerDebugRoutes } from './routes/debug';
import { registerChatRoutes } from './routes/chat';

const app = Fastify({ logger: true });

app.get('/health', async () => ({ status: 'ok' }));
registerDebugRoutes(app);
registerChatRoutes(app);
app.get('/webhook', verifyWebhook);   // Meta verification handshake
app.post('/webhook', handleWebhook);  // Inbound messages

async function start() {
  await connectDB();
  startMorningNudge();
  startEveningSRS();
  startSaturdayStory();
  startSundayCard();
  const port = Number(process.env.PORT) || 3001;
  await app.listen({ port, host: '0.0.0.0' });
}

start();
