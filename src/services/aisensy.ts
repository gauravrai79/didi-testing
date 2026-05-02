import axios from 'axios';

const BASE_URL = 'https://backend.aisensy.com/campaign/t1/api/v2';

function getApiKey(): string {
  if (!process.env.AISENSY_API_KEY) throw new Error('AISENSY_API_KEY is not set');
  return process.env.AISENSY_API_KEY;
}

// AiSensy has no free-form session API — all messages go through named campaigns.
// AISENSY_REPLY_CAMPAIGN must be a campaign with template body {{1}} (utility category).
// Create it in AiSensy dashboard: Campaigns → Create → API → body: {{1}} → name: didi_reply
function getReplyCampaign(): string {
  return process.env.AISENSY_REPLY_CAMPAIGN ?? 'didi_reply';
}

async function post(campaignName: string, to: string, params: string[]): Promise<void> {
  await axios.post(BASE_URL, {
    apiKey: getApiKey(),
    campaignName,
    destination: to,
    userName: to,
    templateParams: params,
    source: 'ninja-didi',
    media: {},
    buttons: [],
    carouselCards: [],
    location: {},
    paramsFallbackValue: { FirstName: 'User' },
  });
}

// Send a dynamic text reply — uses the {{1}} campaign so full message is the parameter
export async function sendText(to: string, message: string): Promise<void> {
  await post(getReplyCampaign(), to, [message]);
}

// Send a named template campaign (morning nudges, weekly cards, etc.)
export async function sendTemplate(
  to: string,
  campaignName: string,
  params: string[]
): Promise<void> {
  await post(campaignName, to, params);
}
