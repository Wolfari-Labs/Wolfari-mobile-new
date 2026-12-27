import assert from "node:assert/strict";
import test from "node:test";
import { readCover } from "../src/features/trips/model/cover-requests.ts";

test("card and thumbnail share one download, without retaining the image after completion", async () => {
  const profile = {};
  const card = new AbortController();
  const thumb = new AbortController();
  const calls = [];
  const load = async (signal) => {
    calls.push(signal);
    return "photo";
  };
  const first = readCover(profile, "a", 1, card.signal, load);
  const second = readCover(profile, "a", 1, thumb.signal, load);
  card.abort();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].aborted, false);
  await first;
  assert.equal(await second, "photo");
  await readCover(profile, "a", 1, thumb.signal, load);
  assert.equal(calls.length, 2);
});

test("profile, revision and trip isolate concurrent cover downloads", async () => {
  const profile = {};
  const { signal } = new AbortController();
  let count = 0;
  const load = async () => String(++count);
  assert.deepEqual(await Promise.all([
    readCover(profile, "a", 1, signal, load),
    readCover({}, "a", 1, signal, load),
    readCover(profile, "b", 1, signal, load),
    readCover(profile, "a", 2, signal, load),
  ]), ["1", "2", "3", "4"]);
});

test("last reader cancels the download and a late error cannot evict its replacement", async () => {
  const profile = {};
  const first = new AbortController();
  const second = new AbortController();
  const pending = [];
  function load(signal) {
    return new Promise((resolve, reject) => pending.push({ signal, resolve, reject }));
  }
  const failed = readCover(profile, "a", 1, first.signal, load);
  first.abort();
  assert.equal(pending[0].signal.aborted, true);
  const next = readCover(profile, "a", 1, second.signal, load);
  pending[0].reject(new Error("cancelled"));
  await assert.rejects(failed, /cancelled/);
  const concurrent = readCover(profile, "a", 1, second.signal, load);
  assert.equal(pending.length, 2);
  pending[1].resolve("updated");
  assert.deepEqual(await Promise.all([next, concurrent]), ["updated", "updated"]);
});
