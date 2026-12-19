import { test } from "node:test";
test("std.async composition bounded reference (source-free)", async () => {
  await import("../formal/check-std-async-composition-v1.mjs");
});
