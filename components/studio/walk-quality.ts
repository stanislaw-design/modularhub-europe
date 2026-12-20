/** Keep the moving image within a pixel budget, independent of screen density.
 * Only sample consecutive rendered frames. Pausing to look around must not
 * count as a slow frame or reset the quality learned for this viewport.
 */
export function walkQuality(width: number, height: number, dpr: number) {
  const pixels = width * height;
  const still = Math.min(dpr, 1.5, Math.sqrt(2304000 / pixels));
  const maximum = Math.min(still, Math.sqrt(1440000 / pixels));
  const minimum = Math.min(maximum, Math.sqrt(360000 / pixels));
  let scale = Math.min(maximum, Math.sqrt(900000 / pixels));
  let samples = 0,
    slow = 0,
    fast = 0;

  return {
    still,
    moving(ms?: number) {
      if (ms === undefined) {
        samples = slow = fast = 0;
      } else {
        samples++;
        if (ms > 23) slow++;
        if (ms < 18) fast++;
        // React quickly to sustained stutter, recover more cautiously to
        // avoid resizing back and forth around the target frame time.
        if (slow >= 6) {
          scale = Math.max(minimum, scale * 0.8);
          samples = slow = fast = 0;
        } else if (samples >= 60) {
          if (fast >= 56) scale = Math.min(maximum, scale * 1.1);
          samples = slow = fast = 0;
        }
      }
      return scale;
    },
  };
}
