export const renaissanceNavigation = process.env.NEXT_PUBLIC_NOOKLIE_RENAISSANCE === '1';

export function gestureIntent(primary: number, cross: number) {
  if (Math.abs(cross) >= 14 && Math.abs(cross) >= Math.abs(primary)) return 'cancel';
  if (Math.abs(primary) >= 12 && Math.abs(primary) >= Math.abs(cross) * 1.5) return 'start';
  return 'wait';
}

export function drawerSwipeCanStart(x: number, viewportWidth: number) {
  return x >= 32 && x <= Math.min(112, viewportWidth * 0.30) && x < viewportWidth - 32;
}
