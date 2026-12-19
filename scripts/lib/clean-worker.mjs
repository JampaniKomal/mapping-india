// A worker thread that cleans slices for eras.mjs, so that slices are cleaned in parallel.
// It gets the land once, then one message per slice: { id, act, gapKm } -> { id, rec } or { id, error }.
import { parentPort, workerData } from "node:worker_threads";
import { cleanSlice } from "./cleanup.mjs";

parentPort.on("message", async ({ id, act, gapKm }) => {
  try {
    parentPort.postMessage({ id, rec: await cleanSlice(act, workerData.land, { gapKm }) });
  } catch (e) {
    parentPort.postMessage({ id, error: e.stack || String(e) });
  }
});
