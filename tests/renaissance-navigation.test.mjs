import assert from 'node:assert/strict';
import test from 'node:test';
import { drawerSwipeCanStart, gestureIntent } from '../lib/motion/renaissance.ts';

test('locks the gesture only after a deliberate movement along the intended axis', () => {
  assert.equal(gestureIntent(6, 1), 'wait');
  assert.equal(gestureIntent(18, 13), 'wait');
  assert.equal(gestureIntent(13, 21), 'cancel');
  assert.equal(gestureIntent(18, 8), 'start');
  assert.equal(gestureIntent(-18, 8), 'start');
});

test('keeps the navigation drawer swipe clear of the system back edge', () => {
  assert.equal(drawerSwipeCanStart(20, 390), false);
  assert.equal(drawerSwipeCanStart(31, 390), false);
  assert.equal(drawerSwipeCanStart(32, 390), true);
  assert.equal(drawerSwipeCanStart(59, 390), true);
  assert.equal(drawerSwipeCanStart(112, 390), true);
  assert.equal(drawerSwipeCanStart(113, 390), false);
  assert.equal(drawerSwipeCanStart(100, 320), false);
});
