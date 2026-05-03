/**
 * Extract a 1-N option number from natural-language input.
 * Handles: "1", "1 hi", "answer is 2", "option 3", "I think 4 is right",
 * "kuch nahi but 2", "mujhe 3 lagta hai", "Ye broken hai 1,2,3" → returns "1".
 *
 * Returns null if no valid digit is found.
 */
export function parseOption(text: string, max = 4): string | null {
  const range = `[1-${max}]`;
  const match = text.trim().match(new RegExp(range));
  return match ? match[0] : null;
}
