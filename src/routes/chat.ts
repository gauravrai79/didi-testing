import { FastifyInstance } from 'fastify';
import { User } from '../models/User';
import { UserState } from '../models/UserState';
import { WebMessage } from '../models/WebMessage';
import { Feedback } from '../models/Feedback';
import { TestScenario } from '../models/TestScenario';
import { Vocabulary } from '../models/Vocabulary';
import { Session } from '../models/Session';
import { RoleplaySession } from '../models/RoleplaySession';
import { AweSubmission } from '../models/AweSubmission';
import { Badge } from '../models/Badge';
import { Benchmark } from '../models/Benchmark';
import { dispatch } from '../state-machine';
import { renderTestPage } from './chat-page';

const WEB_PREFIX = 'web:';

const BUILTIN_SCENARIOS = [
  { name: 'Onboarding (A1)',  description: 'Complete onboarding with all wrong answers → A1 level',
    steps: ['hi', 'TestUser', '1', '1', '4', '4', '4', '4', '4', '4', '4', '4', '1'] },
  { name: 'Onboarding (A2)',  description: 'Complete onboarding with mixed answers → A2 level',
    steps: ['hi', 'TestUser', '1', '1', '1', '1', '1', '1', '1', '1', '1', '1', '1'] },
  { name: 'Onboarding (B1)',  description: 'Complete onboarding with all correct answers → B1 level',
    steps: ['hi', 'TestUser', '1', '3', '1', '1', '1', '2', '3', '2', '1', '2', '1'] },
  { name: 'Start lesson',      description: 'From idle, trigger next lesson',
    steps: ['continue'] },
  { name: 'Mark video done',   description: 'After lesson is delivered, type Done',
    steps: ['Done'] },
  { name: 'Quick comprehension (1, 1)', description: 'Answer both comprehension questions with option 1',
    steps: ['1', '1'] },
  { name: 'Stop / pause',      description: 'Pause from any state',
    steps: ['stop'] },
  { name: 'Switch to Hindi',   description: 'During roleplay, switch language mode',
    steps: ['hindi'] },
  { name: 'Repeat last',       description: 'During roleplay, ask Didi to repeat',
    steps: ['repeat'] },
];

async function seedBuiltinScenarios(): Promise<void> {
  for (const s of BUILTIN_SCENARIOS) {
    await TestScenario.updateOne(
      { name: s.name, builtin: true },
      { $setOnInsert: { ...s, builtin: true } },
      { upsert: true },
    );
  }
}

async function wipeSession(sessionId: string): Promise<void> {
  const user = await User.findOne({ phoneNumber: sessionId });
  if (user) {
    await UserState.deleteMany({ userId: user._id });
    await Vocabulary.deleteMany({ userId: user._id });
    await Session.deleteMany({ userId: user._id });
    await RoleplaySession.deleteMany({ userId: user._id });
    await AweSubmission.deleteMany({ userId: user._id });
    await Badge.deleteMany({ userId: user._id });
    await User.deleteOne({ _id: user._id });
  }
  await WebMessage.deleteMany({ sessionId });
  await Feedback.deleteMany({ sessionId });
}

export function registerChatRoutes(app: FastifyInstance): void {
  seedBuiltinScenarios().catch(err => app.log.error(err, 'failed to seed scenarios'));

  // GET /test — chat UI
  app.get('/test', async (_req, reply) => {
    reply.header('Content-Type', 'text/html').send(renderTestPage());
  });

  // POST /chat/send — send a message into the engine
  app.post('/chat/send', async (req, reply) => {
    const { sessionId, text } = req.body as { sessionId: string; text: string };
    if (!sessionId?.startsWith(WEB_PREFIX) || typeof text !== 'string') {
      return reply.status(400).send({ error: 'sessionId (web:*) and text required' });
    }

    let user = await User.findOne({ phoneNumber: sessionId });
    if (!user) user = await User.create({ phoneNumber: sessionId, name: '' });

    let state = await UserState.findOne({ userId: user._id });
    if (!state) state = await UserState.create({ userId: user._id, module: 'onboarding' });

    try {
      await dispatch(user, state, text);
      return reply.send({ ok: true });
    } catch (err) {
      app.log.error(err, 'chat dispatch failed');
      return reply.status(500).send({ error: String(err) });
    }
  });

  // GET /chat/poll — fetch new bot messages since timestamp
  app.get('/chat/poll', async (req, reply) => {
    const { sessionId, since } = req.query as { sessionId: string; since?: string };
    if (!sessionId?.startsWith(WEB_PREFIX)) return reply.status(400).send({ error: 'sessionId required' });

    const sinceDate = since ? new Date(since) : new Date(0);
    const messages = await WebMessage.find({ sessionId, createdAt: { $gt: sinceDate } })
      .sort({ createdAt: 1 })
      .lean();

    return reply.send(messages.map(m => ({
      id: String(m._id),
      text: m.text,
      timestamp: m.createdAt.toISOString(),
    })));
  });

  // POST /chat/feedback — record inline feedback for a bot message
  app.post('/chat/feedback', async (req, reply) => {
    const { sessionId, testerName, messageId, rating, note } = req.body as {
      sessionId: string; testerName?: string; messageId: string; rating: 'ok' | 'flag'; note?: string;
    };
    if (!sessionId || !messageId || !['ok', 'flag'].includes(rating)) {
      return reply.status(400).send({ error: 'sessionId, messageId, rating required' });
    }
    await Feedback.create({ sessionId, testerName: testerName ?? '', messageId, rating, note: note ?? '' });
    return reply.send({ ok: true });
  });

  // GET /chat/feedback/all — admin: all feedback across testers, joined with bot text
  app.get('/chat/feedback/all', async (_req, reply) => {
    const feedback = await Feedback.find().sort({ createdAt: 1 }).lean();
    const messageIds = [...new Set(feedback.map(f => f.messageId))];
    const messages = await WebMessage.find({ _id: { $in: messageIds } }).lean();
    const msgMap = new Map(messages.map(m => [String(m._id), m.text]));
    return reply.send(feedback.map(f => ({
      testerName: f.testerName || '(anonymous)',
      sessionId: f.sessionId,
      rating: f.rating,
      note: f.note,
      messageText: msgMap.get(f.messageId)?.slice(0, 300) ?? '(message not found)',
      createdAt: f.createdAt,
    })));
  });

  // GET /chat/feedback/:sessionId — export feedback for a session
  app.get('/chat/feedback/:sessionId', async (req, reply) => {
    const { sessionId } = req.params as { sessionId: string };
    const feedback = await Feedback.find({ sessionId }).sort({ createdAt: 1 }).lean();
    const messages = await WebMessage.find({ sessionId }).lean();
    const msgMap = new Map(messages.map(m => [String(m._id), m.text]));
    return reply.send(feedback.map(f => ({
      messageId: f.messageId,
      messageText: msgMap.get(f.messageId)?.slice(0, 200) ?? '(message not found)',
      rating: f.rating,
      note: f.note,
      createdAt: f.createdAt,
    })));
  });

  // POST /chat/reset/:sessionId — wipe the test user
  app.post('/chat/reset/:sessionId', async (req, reply) => {
    const { sessionId } = req.params as { sessionId: string };
    if (!sessionId.startsWith(WEB_PREFIX)) return reply.status(400).send({ error: 'invalid sessionId' });
    await wipeSession(sessionId);
    return reply.send({ ok: true });
  });

  // GET /chat/scenarios — list all
  app.get('/chat/scenarios', async (_req, reply) => {
    const scenarios = await TestScenario.find().sort({ builtin: -1, createdAt: 1 }).lean();
    return reply.send(scenarios.map(s => ({
      id: String(s._id),
      name: s.name,
      description: s.description,
      steps: s.steps,
      builtin: s.builtin,
    })));
  });

  // GET /chat/benchmark — score history (newest first)
  app.get('/chat/benchmark', async (_req, reply) => {
    const runs = await Benchmark.find().sort({ runAt: -1 }).limit(50).lean();
    return reply.send(runs.map(r => ({
      runAt: r.runAt,
      score: r.score,
      totalFlags: r.totalFlags,
      agentCount: r.agentCount,
      topFix: r.topFix,
      notes: r.notes,
      breakdown: r.breakdown,
      clusters: r.clusters,
      reasoning: r.reasoning,
    })));
  });

  // POST /chat/scenarios — add a new custom scenario
  app.post('/chat/scenarios', async (req, reply) => {
    const { name, description, steps } = req.body as { name: string; description?: string; steps: string[] };
    if (!name || !Array.isArray(steps) || steps.length === 0) {
      return reply.status(400).send({ error: 'name and non-empty steps required' });
    }
    const scenario = await TestScenario.create({ name, description: description ?? '', steps, builtin: false });
    return reply.send({ id: String(scenario._id) });
  });
}
