import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import { Vocabulary } from '../models/Vocabulary';
import { llm, MODELS } from '../services/llm';

function loadPrompt(name: string, vars: Record<string, string>): { system: string; user: string } {
  const xml = fs.readFileSync(path.join(__dirname, '../../prompts', `${name}.xml`), 'utf8');
  let filled = xml;
  for (const [k, v] of Object.entries(vars)) {
    filled = filled.split(`{{${k}}}`).join(v);
  }
  const system = filled.match(/<system>([\s\S]*?)<\/system>/)?.[1]?.trim() ?? '';
  const user = filled.match(/<user>([\s\S]*?)<\/user>/)?.[1]?.trim() ?? '';
  return { system, user };
}

async function enrich(word: string, l1Meaning: string, cefrLevel: string): Promise<{ example: string; pronunciation: string }> {
  try {
    const { system, user } = loadPrompt('srs-generate', { word, l1_meaning: l1Meaning, cefr_level: cefrLevel });
    const res = await llm.chat.completions.create({
      model: MODELS.flash,
      messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
    });
    const xml = res.choices[0].message.content ?? '';
    return {
      example: xml.match(/<example>([\s\S]*?)<\/example>/)?.[1]?.trim() ?? '',
      pronunciation: xml.match(/<pronunciation>([\s\S]*?)<\/pronunciation>/)?.[1]?.trim() ?? '',
    };
  } catch {
    return { example: '', pronunciation: '' };
  }
}

export async function captureVocab(
  userId: mongoose.Types.ObjectId,
  words: Array<{ word: string; l1Meaning: string }>,
  cefrLevel: string
): Promise<void> {
  for (const w of words) {
    const normalized = w.word.toLowerCase().trim();
    if (!normalized) continue;
    const exists = await Vocabulary.exists({ userId, word: normalized });
    if (exists) continue;

    const { example, pronunciation } = await enrich(normalized, w.l1Meaning, cefrLevel);
    await Vocabulary.create({
      userId,
      word: normalized,
      l1Meaning: w.l1Meaning,
      exampleSentence: example,
      pronunciation,
    });
  }
}
