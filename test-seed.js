// Test process only. A fixed delivery stream makes the loop boundary reproducible.
let i = 0;
Math.random = () =>
  [
    0.31, 0.54, 0.66, 0.72, 0.9, 0.94, 0.25, 0.05, 0.3, 0.64, 0.83, 0.37, 0.21,
    0.4,
  ][i++ % 14];
