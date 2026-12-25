const TURN = Math.PI * 2;

/**
 * Angles (radians, clockwise from the top) for one label per slice.
 * Each label sits at the middle of its slice. Labels of tiny neighbouring
 * slices move apart, in order, until they are at least `minGap` from each other.
 */
export const spreadAngles = (values: number[], minGap: number): number[] => {
  const total = values.reduce((sum, value) => sum + value, 0);
  const count = values.length;
  if (total <= 0) return values.map(() => 0);

  let before = 0;
  const angles = values.map((value) => {
    const middle = ((before + value / 2) / total) * TURN;
    before += value;
    return middle;
  });
  if (count < 2) return angles;

  const gap = Math.min(minGap, TURN / count);

  for (let round = 0; round < 200; round += 1) {
    let moved = false;

    for (let index = 0; index < count; index += 1) {
      const next = (index + 1) % count;
      const distance = angles[next] + (next === 0 ? TURN : 0) - angles[index];

      if (distance < gap - 0.0001) {
        const push = (gap - distance) / 2;
        angles[index] -= push;
        angles[next] += push;
        moved = true;
      }
    }
    if (!moved) break;
  }

  return angles;
};
