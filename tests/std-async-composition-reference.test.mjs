import { test } from "node:test";
test("std.async composition bounded reference (source-free)", async () => {
  await import("../formal/check-std-async-composition-v1.mjs");
});
test("once retirement, withdrawal and attempt fencing", async () => {
  await import("../formal/check-async-retirement-v1.mjs");
});
test("join retirement and three negative controls", async () => {
  await import("../formal/check-join-retirement-v1.mjs");
});
test("channel stage bounds, ordering and retirement with eight negative controls", async () => {
  await import("../formal/check-channel-stage-v1.mjs");
});
