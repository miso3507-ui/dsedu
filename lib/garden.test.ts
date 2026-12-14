import { test } from "node:test";
import assert from "node:assert/strict";
import { gardenView, waterMessage } from "./garden.ts";

test("물 10번마다 꽃 한 송이, 8송이(80번)면 화분 완성", () => {
  assert.deepEqual(gardenView(0), { flowers: 0, drops: 0, left: 10, done: 0 });
  assert.deepEqual(gardenView(9), { flowers: 0, drops: 9, left: 1, done: 0 });
  assert.deepEqual(gardenView(10), { flowers: 1, drops: 0, left: 10, done: 0 });
  assert.deepEqual(gardenView(79), { flowers: 7, drops: 9, left: 1, done: 0 });
  assert.deepEqual(gardenView(80), { flowers: 0, drops: 0, left: 10, done: 1 });
  assert.deepEqual(gardenView(-3), { flowers: 0, drops: 0, left: 10, done: 0 });
});

test("물 준 뒤 말풍선", () => {
  assert.match(waterMessage(10), /꽃이 한 송이/);
  assert.match(waterMessage(80), /완성/);
  assert.match(waterMessage(3), /7번 남았어요/);
});
