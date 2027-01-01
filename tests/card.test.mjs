// Where the frame on the screen lies in the camera's picture (D-126).
import test from 'node:test';
import assert from 'node:assert/strict';
import { inPicture } from '../www/js/card.js';
import { flatten } from '../www/js/card-reader.js';

const near = (a, b) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 0.01, `${a} is not ${b}`));

test('the frame is found in a picture that is cut at the sides', () => {
  // a screen of 400 x 800 shows the middle 1000 of a picture 1440 wide and 2000 high
  const { cut, corners } = inPicture({ x: 40, y: 200, width: 320, height: 200 }, { width: 400, height: 800 }, { width: 1440, height: 2000 }, 0);
  assert.deepEqual(cut, { x: 320, y: 500, width: 800, height: 500 });
  near(corners.flat(), [0, 0, 800, 0, 800, 500, 0, 500]);
});

test('the cut never goes outside the picture', () => {
  const { cut, corners } = inPicture({ x: 0, y: 0, width: 400, height: 250 }, { width: 400, height: 800 }, { width: 1000, height: 2000 }, 0.1);
  assert.deepEqual([cut.x, cut.y], [0, 0]);
  assert.ok(cut.width <= 1000);
  near(corners[0], [0, 0]);
});

test('the corners of a tilted card are found again', () => {
  const q = [[10, 20], [300, 40], [320, 260], [0, 230]], at = flatten(q);
  near([...at(0, 0), ...at(1, 0), ...at(1, 1), ...at(0, 1)], q.flat());
});
