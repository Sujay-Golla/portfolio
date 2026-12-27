// Hand directions in clock degrees (0 is up, 90 is right). Two hands per dial, six dials per digit.
export const X = 225;
const U = 0, R = 90, D = 180, L = 270;
export const DIGITS = [
  [[R, D], [L, D], [U, D], [U, D], [U, R], [U, L]],
  [[X, X], [D, D], [X, X], [U, D], [X, X], [U, U]],
  [[R, R], [L, D], [R, D], [U, L], [U, R], [L, L]],
  [[R, R], [L, D], [R, R], [U, L], [R, R], [U, L]],
  [[D, D], [D, D], [U, R], [U, D], [X, X], [U, U]],
  [[R, D], [L, L], [U, R], [L, D], [R, R], [U, L]],
  [[R, D], [L, L], [U, D], [L, D], [U, R], [U, L]],
  [[R, R], [L, D], [X, X], [U, D], [X, X], [U, U]],
  [[R, D], [L, D], [U, R], [U, L], [U, R], [U, L]],
  [[R, D], [L, D], [U, R], [U, D], [R, R], [U, L]],
];
