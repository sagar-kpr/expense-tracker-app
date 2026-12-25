import assert from "node:assert/strict";
import test from "node:test";

import { spreadAngles } from "./ringLayout.ts";

const TURN = Math.PI * 2;
const gaps = (angles) => angles.map((angle, index) => (index + 1 < angles.length ? angles[index + 1] : angles[0] + TURN) - angle);

test("labels sit at the middle of their slice when there is room", () => {
  assert.deepEqual(spreadAngles([1, 1, 1, 1], 0.5).map((angle) => angle / TURN), [0.125, 0.375, 0.625, 0.875]);
});

test("big slices keep their label at the middle when only tiny ones are crowded", () => {
  const [food, shopping] = spreadAngles([75.5, 21.3, 1.6, 1.6], 0.5);
  assert.ok(Math.abs(food / TURN - 0.3775) < 0.001);
  assert.ok(Math.abs(shopping / TURN - 0.8615) < 0.03);
});

test("tiny slices are moved apart and keep their order", () => {
  for (const values of [[96, 1, 1, 1, 0.5, 0.5], [1, 1, 1, 1, 1, 95], [50, 48, 0.5, 0.5, 0.5, 0.5]]) {
    for (const gap of gaps(spreadAngles(values, 0.65))) assert.ok(gap > 0.64, `${values}: ${gap}`);
  }
});

test("one slice, no slices and a gap that cannot fit are safe", () => {
  assert.deepEqual(spreadAngles([5], 1), [Math.PI]);
  assert.deepEqual(spreadAngles([], 1), []);
  assert.deepEqual(spreadAngles([0, 0], 1), [0, 0]);
  assert.ok(spreadAngles([9, 1, 1], 9).every(Number.isFinite));
});
