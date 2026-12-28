import assert from "node:assert/strict";
import test from "node:test";
import { matchesTripName } from "../src/features/trips/model/local-parity.ts";

test("delete confirmation accepts equivalent Vietnamese input but rejects a different trip", () => {
  const trip = "Đà Nẵng GOGO";
  for (const typed of [trip, trip.normalize("NFD"), "  da   nang gogo ", "ĐÀ NẴNG Gogo"]) {
    assert.equal(matchesTripName(typed, trip), true);
  }
  for (const typed of ["", "Đà Nẵng", "Đà Nẵng GOGO 2"]) assert.equal(matchesTripName(typed, trip), false);
});
