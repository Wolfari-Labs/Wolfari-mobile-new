import assert from "node:assert/strict";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { transformFileSync } from "@babel/core";
import { pourWater, stepWater, stillWater } from "../src/features/finance/fund-water.ts";

test("the compiled Android frame advances falling coins without calling a JS callback", () => {
  // The raw TypeScript runs on one thread and misses callbacks hoisted by React Compiler.
  const { code } = transformFileSync("src/features/finance/components/water-card.tsx", {
    envName: "production",
    caller: { name: "metro", platform: "android", engine: "hermes", isDev: false, supportsReactCompiler: true },
  });
  const source = code.match(/"(\(function [^"]*timeSincePreviousFrame[^"]*)"/)?.[1];
  assert.ok(source, "expected a serialized frame worklet");
  const frame = runInNewContext(source);
  const names = source.match(/\[([^\]]+)\]\s*=\s*this\.__closure/)?.[1].split(",");
  assert.ok(names, "expected a worklet closure");

  const initial = stillWater(1_000_000, 4_000_000);
  pourWater(initial, 2_000_000, 350);
  let current = initial;
  const bindings = {
    water: { get: () => current, set: (next) => { current = next; } },
    size: { get: () => ({ width: 350, height: 212 }) },
    fullness: { get: () => 4_000_000 },
    pull: { get: () => 0 },
    held: { get: () => false },
    rest: { get: () => true },
    stepWater,
  };
  const __closure = names.map((name) => bindings[name.trim()] ?? (() => assert.fail("JS call from UI: " + name)));
  const startY = initial.coins[0].y;
  frame.call({ __closure }, { timeSincePreviousFrame: 16 });
  assert.ok(current.coins[0].y > startY);
  assert.equal(initial.coins[0].y, startY);
});
