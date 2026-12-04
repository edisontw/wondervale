import test from 'node:test';
import assert from 'node:assert/strict';
import {displayToSource, imageFitTransform, sourceToDisplay} from '../scripts/e03_boundary_authoring_geometry.mjs';

const SOURCE = [1672, 941];
const closePoint = (actual, expected, epsilon = 1e-9) => {
  assert.equal(actual.length, 2);
  for (let axis = 0; axis < 2; axis++) {
    assert.ok(Math.abs(actual[axis] - expected[axis]) <= epsilon,
      `axis ${axis}: ${actual[axis]} vs ${expected[axis]}`);
  }
};

test('E03 source/display transforms round-trip at portrait, landscape, and desktop scales', () => {
  const cases = [
    {name: 'portrait art well', rect: {left: 6, top: 93, width: 378, height: 214}},
    {name: 'short landscape art well', rect: {left: 111, top: 48, width: 346.46875, height: 194.703125}},
    {name: 'desktop art well', rect: {left: 24, top: 72, width: 1180, height: 664}}
  ];
  const points = [[0, 0], [100, 50], [836, 470.5], [1672, 941]];
  for (const item of cases) {
    const transform = imageFitTransform(...SOURCE, item.rect, 'contain');
    for (const source of points) {
      closePoint(displayToSource(sourceToDisplay(source, transform), transform), source);
    }
  }
});

test('contain ignores letterboxes and cover round-trips points through a cropped viewport', () => {
  const rect = {left: 10, top: 20, width: 600, height: 260};
  const contain = imageFitTransform(...SOURCE, rect, 'contain');
  const letterboxPoint = [rect.left + 2, rect.top + rect.height / 2];
  assert.equal(displayToSource(letterboxPoint, contain), null,
    'a click outside the visible art must not become a trace point');

  const cover = imageFitTransform(...SOURCE, rect, 'cover');
  assert.ok(cover.imageRect.top < rect.top &&
    cover.imageRect.top + cover.imageRect.height > rect.top + rect.height,
  'the test viewport crops the art vertically');
  const visibleSource = [836, 470.5];
  const display = sourceToDisplay(visibleSource, cover);
  assert.notEqual(displayToSource(display, cover), null);
  closePoint(displayToSource(display, cover), visibleSource);
});

test('invalid transforms and points fail explicitly', () => {
  assert.throws(() => imageFitTransform(0, 941, {width: 100, height: 100}), /sourceWidth/);
  assert.throws(() => imageFitTransform(...SOURCE, {width: 0, height: 100}), /viewport width/);
  assert.throws(() => imageFitTransform(...SOURCE, {width: 100, height: 100}, 'stretch'), /contain or cover/);
  const transform = imageFitTransform(...SOURCE, {left: 0, top: 0, width: 800, height: 450});
  assert.throws(() => sourceToDisplay([NaN, 0], transform), /sourcePoint/);
  assert.throws(() => displayToSource([0, Infinity], transform), /displayPoint/);
});
