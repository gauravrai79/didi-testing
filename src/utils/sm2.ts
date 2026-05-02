export interface SM2Result {
  interval: number;
  easeFactor: number;
  nextDue: Date;
}

// Standard SM-2 spaced repetition algorithm.
// quality: 0 = complete blackout, 5 = perfect recall.
// Use quality=4 for "correct", quality=1 for "wrong".
export function sm2(quality: number, interval: number, easeFactor: number, correctCount: number): SM2Result {
  let newEF = easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));
  newEF = Math.max(1.3, newEF);

  let newInterval: number;
  if (quality < 3) {
    newInterval = 1; // failed — reset
  } else if (correctCount === 0) {
    newInterval = 1;
  } else if (correctCount === 1) {
    newInterval = 6;
  } else {
    newInterval = Math.round(interval * newEF);
  }

  const nextDue = new Date();
  nextDue.setDate(nextDue.getDate() + newInterval);

  return { interval: newInterval, easeFactor: newEF, nextDue };
}
