import { FastifyInstance } from 'fastify';
import { User } from '../models/User';
import { UserState } from '../models/UserState';
import { Vocabulary } from '../models/Vocabulary';
import { LlmLog } from '../models/LlmLog';
import { deliverLesson } from '../modules/lesson';
import { startSRS } from '../modules/srs';

export function registerDebugRoutes(app: FastifyInstance): void {
  // GET /debug/state/:phone — show user + state (useful for checking stuck users)
  app.get('/debug/state/:phone', async (req, reply) => {
    const { phone } = req.params as { phone: string };
    const user = await User.findOne({ phoneNumber: phone }).lean();
    if (!user) return reply.status(404).send({ error: 'user not found' });
    const state = await UserState.findOne({ userId: user._id }).lean();
    const wordCount = await Vocabulary.countDocuments({ userId: user._id });
    return reply.send({ user, state, wordCount });
  });

  // POST /debug/reset-state/:phone — reset module to idle (unstick a user)
  app.post('/debug/reset-state/:phone', async (req, reply) => {
    const { phone } = req.params as { phone: string };
    const user = await User.findOne({ phoneNumber: phone });
    if (!user) return reply.status(404).send({ error: 'user not found' });
    await UserState.updateOne(
      { userId: user._id },
      { module: 'idle', awaiting: '', step: 0, turns: [], data: {} }
    );
    return reply.send({ ok: true, message: `Reset to idle for ${phone}` });
  });

  // POST /debug/trigger-lesson/:phone — manually deliver a lesson (no cron wait)
  app.post('/debug/trigger-lesson/:phone', async (req, reply) => {
    const { phone } = req.params as { phone: string };
    const user = await User.findOne({ phoneNumber: phone });
    if (!user) return reply.status(404).send({ error: 'user not found' });
    const state = await UserState.findOne({ userId: user._id });
    if (!state) return reply.status(404).send({ error: 'state not found' });
    if (state.module !== 'idle') {
      return reply.status(400).send({ error: `User is in module '${state.module}', not idle` });
    }
    try {
      await deliverLesson(user, state);
      return reply.send({ ok: true, message: `Lesson delivered to ${phone}` });
    } catch (err) {
      app.log.error(err, 'debug trigger-lesson failed');
      return reply.status(500).send({ error: String(err) });
    }
  });

  // POST /debug/trigger-srs/:phone — manually start SRS session
  app.post('/debug/trigger-srs/:phone', async (req, reply) => {
    const { phone } = req.params as { phone: string };
    const user = await User.findOne({ phoneNumber: phone });
    if (!user) return reply.status(404).send({ error: 'user not found' });
    const state = await UserState.findOne({ userId: user._id });
    if (!state) return reply.status(404).send({ error: 'state not found' });
    if (state.module !== 'idle') {
      return reply.status(400).send({ error: `User is in module '${state.module}', not idle` });
    }
    startSRS(user, state).catch(err => app.log.error(err, 'debug trigger-srs failed'));
    return reply.send({ ok: true, message: `SRS session triggered for ${phone}` });
  });

  // GET /debug/logs/:promptName — view recent LLM logs for a prompt (last 10)
  app.get('/debug/logs/:promptName', async (req, reply) => {
    const { promptName } = req.params as { promptName: string };
    const logs = await LlmLog.find({ promptName })
      .sort({ createdAt: -1 })
      .limit(10)
      .select('-input') // omit large input field for readability
      .lean();
    return reply.send(logs);
  });
}
