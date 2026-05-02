import 'dotenv/config';
import axios from 'axios';

async function run(): Promise<void> {
  const videoId = 'I_tRSrPru94';
  const headers = {
    'Accept-Language': 'en-US,en;q=0.9',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Cookie': 'CONSENT=YES+1; YSC=placeholder; VISITOR_INFO1_LIVE=placeholder',
  };

  const pageRes = await axios.get(`https://www.youtube.com/watch?v=${videoId}`, { headers, responseType: 'text', timeout: 10000 });
  const setCookie = pageRes.headers['set-cookie'];
  const cookieHeader = ['CONSENT=YES+1', ...(Array.isArray(setCookie) ? setCookie.map((c: string) => c.split(';')[0]) : [])].join('; ');
  console.log('cookies:', cookieHeader.slice(0, 200));

  const html = pageRes.data as string;
  const match = html.match(/ytInitialPlayerResponse\s*=\s*(\{.+?\})\s*;/s);
  if (!match) { console.log('no match'); return; }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pr = JSON.parse(match[1]) as any;
  const tracks: Array<{ languageCode: string; kind?: string; baseUrl: string }> = pr?.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [];
  const track = tracks.find(t => t.languageCode.startsWith('en') && !t.kind) ?? tracks.find(t => t.languageCode.startsWith('en'));
  if (!track) { console.log('no track'); return; }

  console.log('fetching caption URL...');
  try {
    const captionRes = await axios.get(track.baseUrl, { headers: { ...headers, Cookie: cookieHeader }, responseType: 'text', timeout: 10000 });
    console.log('status:', captionRes.status, 'length:', (captionRes.data as string).length);
    console.log('snippet:', (captionRes.data as string).slice(0, 200));
  } catch (e: unknown) {
    const err = e as { response?: { status: number; data: unknown }; message: string };
    console.error('status:', err.response?.status);
    console.error('body:', JSON.stringify(err.response?.data)?.slice(0, 200));
    console.error('msg:', err.message);
  }
}

run().catch(e => { console.error(e); process.exit(1); });
