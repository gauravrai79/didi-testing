import axios from 'axios';

// Curated video IDs per CEFR level.
// Run `npx tsx scripts/seed-videos.ts` to pre-warm the ScoredVideo cache.
const CURATED_VIDEOS: Record<string, string[]> = {
  A1: ['WR9_nsLyaEY', '1-U7o9xjWQc', 'lDaZB5BBw7M', 'ZfdNbSe7Prw', 'cyRaZA9ZD08'],
  A2: ['Ka33lX-kbMg', 'DzaLlp_kG6c', '6rFolPv2ntQ', 'oPEzfd7ZKQs', 'W9nt5PNuxsA'],
  B1: ['4XaAE5NRHVM', 'xokbf-np33Q', 'a7X5ftOnp74', 'yJ5fpEFx6j8', 'vlNqXVmMPNY'],
  B2: ['vdS3QBy9WeU', 'AlrXqakHPuk', 'RS4MrptnnP8', '7L2oJIob6X0', '4KcXgXgSxDI'],
};

export interface VideoResult {
  videoId: string;
  title: string;
  transcript: string;
}

export function searchVideos(cefrLevel: string): string[] {
  const ids = CURATED_VIDEOS[cefrLevel] ?? CURATED_VIDEOS['A1'];
  return [...ids].sort(() => Math.random() - 0.5);
}

export async function getVideoTitle(videoId: string): Promise<string> {
  try {
    const res = await axios.get(`https://www.youtube.com/oembed?url=https://youtu.be/${videoId}&format=json`);
    return (res.data as { title?: string }).title ?? videoId;
  } catch {
    return videoId;
  }
}

export async function getTranscript(videoId: string): Promise<string> {
  try {
    const headers = {
      'Accept-Language': 'en-US,en;q=0.9',
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Cookie': 'CONSENT=YES+1; YSC=placeholder; VISITOR_INFO1_LIVE=placeholder',
    };

    // Fetch the YouTube watch page to extract caption track URL (no OAuth needed)
    const pageRes = await axios.get(`https://www.youtube.com/watch?v=${videoId}`, {
      headers,
      responseType: 'text',
      timeout: 10000,
    });

    // Forward session cookies from watch page to caption request
    const setCookie = pageRes.headers['set-cookie'];
    const cookieHeader = [
      'CONSENT=YES+1',
      ...(Array.isArray(setCookie) ? setCookie.map(c => c.split(';')[0]) : []),
    ].join('; ');

    const html = pageRes.data as string;

    // Extract ytInitialPlayerResponse JSON blob
    const match = html.match(/ytInitialPlayerResponse\s*=\s*(\{.+?\})\s*;/s);
    if (!match) return '';

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const playerResponse = JSON.parse(match[1]) as any;
    const captionTracks: Array<{ languageCode: string; kind?: string; baseUrl: string }> =
      playerResponse?.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [];

    const track =
      captionTracks.find(t => t.languageCode.startsWith('en') && !t.kind) ??
      captionTracks.find(t => t.languageCode.startsWith('en'));

    if (!track?.baseUrl) return '';

    // Fetch the caption XML with session cookies
    const captionRes = await axios.get(track.baseUrl, {
      headers: { ...headers, Cookie: cookieHeader },
      responseType: 'text',
      timeout: 10000,
    });
    const xml = captionRes.data as string;

    const text = xml
      .replace(/<[^>]+>/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&#39;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/\s+/g, ' ')
      .trim();

    return text.length >= 100 ? text : '';
  } catch {
    return '';
  }
}
