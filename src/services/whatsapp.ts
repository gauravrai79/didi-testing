import axios from 'axios';
import { WebMessage } from '../models/WebMessage';

const BASE_URL = 'https://graph.facebook.com/v20.0';
const WEB_PREFIX = 'web:';

function getToken(): string {
  if (!process.env.META_ACCESS_TOKEN) throw new Error('META_ACCESS_TOKEN is not set');
  return process.env.META_ACCESS_TOKEN;
}

function getPhoneNumberId(): string {
  if (!process.env.META_PHONE_NUMBER_ID) throw new Error('META_PHONE_NUMBER_ID is not set');
  return process.env.META_PHONE_NUMBER_ID;
}

async function post(body: unknown): Promise<void> {
  await axios.post(
    `${BASE_URL}/${getPhoneNumberId()}/messages`,
    body,
    { headers: { Authorization: `Bearer ${getToken()}` } }
  );
}

export async function sendText(to: string, message: string): Promise<void> {
  // Web test sessions: queue reply for polling instead of hitting Meta
  if (to.startsWith(WEB_PREFIX)) {
    await WebMessage.create({ sessionId: to, text: message });
    return;
  }
  await post({
    messaging_product: 'whatsapp',
    to,
    type: 'text',
    text: { body: message },
  });
}

// For proactive nudges outside the 24hr window (morning lesson, weekly card)
export async function sendTemplate(
  to: string,
  templateName: string,
  languageCode = 'en',
  components: unknown[] = []
): Promise<void> {
  await post({
    messaging_product: 'whatsapp',
    to,
    type: 'template',
    template: { name: templateName, language: { code: languageCode }, components },
  });
}
