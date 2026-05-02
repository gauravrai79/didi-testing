import { FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { User } from './models/User';
import { UserState } from './models/UserState';
import { dispatch } from './state-machine';
import { sendText } from './services/whatsapp';

// Meta sends a GET to verify the webhook endpoint
export async function verifyWebhook(req: FastifyRequest, reply: FastifyReply): Promise<void> {
  const query = req.query as Record<string, string>;
  const mode = query['hub.mode'];
  const token = query['hub.verify_token'];
  const challenge = query['hub.challenge'];

  if (mode === 'subscribe' && token === process.env.META_WEBHOOK_VERIFY_TOKEN) {
    reply.send(challenge);
  } else {
    reply.status(403).send('Forbidden');
  }
}

// Meta's inbound message payload shape
const MetaPayloadSchema = z.object({
  object: z.string(),
  entry: z.array(z.object({
    changes: z.array(z.object({
      value: z.object({
        contacts: z.array(z.object({
          wa_id: z.string(),
          profile: z.object({ name: z.string() }).optional(),
        })).optional(),
        messages: z.array(z.object({
          from: z.string(),
          type: z.string(),
          text: z.object({ body: z.string() }).optional(),
        })).optional(),
      }),
    })),
  })),
});

export async function handleWebhook(req: FastifyRequest, reply: FastifyReply): Promise<void> {
  // Always ack immediately — Meta retries if it doesn't get 200 fast
  reply.send({ ok: true });

  const parsed = MetaPayloadSchema.safeParse(req.body);
  if (!parsed.success) {
    req.log.warn({ body: req.body }, 'Unrecognised Meta webhook payload');
    return;
  }

  for (const entry of parsed.data.entry) {
    for (const change of entry.changes) {
      const { messages, contacts } = change.value;
      if (!messages?.length) continue;

      for (const message of messages) {
        if (message.type !== 'text' || !message.text?.body) continue;

        const phone = message.from;
        const text = message.text.body.trim();
        const name = contacts?.[0]?.profile?.name ?? '';

        let user = await User.findOne({ phoneNumber: phone });
        if (!user) {
          user = await User.create({ phoneNumber: phone, name });
        }

        let state = await UserState.findOne({ userId: user._id });
        if (!state) {
          state = await UserState.create({ userId: user._id, module: 'onboarding' });
        }

        dispatch(user, state, text).catch(async (err) => {
          req.log.error({ err, phone }, 'State machine error');
          await sendText(phone, 'Kuch problem ho gayi. Thodi der mein dobara try karein. 🙏').catch(() => {});
        });
      }
    }
  }
}
