// Background Web Worker for AI-vs-AI Fast Simulation Mode.
// Streams periodic board snapshots + progress to the UI without blocking the main thread.
import { SimSession } from "./sim.mjs";

let session = null;
let paused = false;
let timer = null;

function clearLoop() {
  if (timer !== null) {
    clearTimeout(timer);
    timer = null;
  }
}

function sendFinal() {
  clearLoop();
  if (!session) return;
  postMessage({
    type: "done",
    progress: session.briefProgress(),
    state: session.s,
    report: session.buildReport(),
  });
}

function pump() {
  timer = null;
  if (!session || paused) return;
  if (session.done) return sendFinal();

  const sliceStart = performance.now();
  const isFast = session.profile === "fast";
  const maxBatch = isFast ? 8 : 2;
  const maxSliceMs = isFast ? 95 : 180;
  let count = 0;

  try {
    while (!session.done && count < maxBatch && performance.now() - sliceStart < maxSliceMs) {
      session.stepOne();
      count++;
      // Flush immediately right after a battle or turn change so live UI stays responsive
      const last = session.steps[session.steps.length - 1];
      if (last?.battle || last?.ai_reveal) break;
    }
  } catch (err) {
    session.error = String(err?.stack || err);
  }

  if (session.done) {
    sendFinal();
    return;
  }

  postMessage({
    type: "progress",
    progress: session.briefProgress(),
    state: session.s,
  });

  timer = setTimeout(pump, 0);
}

onmessage = ({ data }) => {
  if (!data || !data.cmd) return;
  switch (data.cmd) {
    case "start":
      clearLoop();
      paused = false;
      session = new SimSession({
        sc: data.sc,
        seed: data.seed,
        profile: data.profile,
        maxSteps: data.maxSteps || 5000,
      });
      postMessage({
        type: "started",
        seed: session.seed,
        profile: session.profile,
        progress: session.briefProgress(),
        state: session.s,
      });
      timer = setTimeout(pump, 0);
      break;
    case "pause":
      paused = true;
      clearLoop();
      if (session) {
        postMessage({
          type: "paused",
          progress: session.briefProgress(),
          state: session.s,
          report: session.buildReport(),
        });
      }
      break;
    case "resume":
      if (session && !session.done) {
        paused = false;
        postMessage({ type: "resumed", progress: session.briefProgress() });
        timer = setTimeout(pump, 0);
      }
      break;
    case "abort":
      paused = true;
      clearLoop();
      if (session) {
        session.aborted = true;
        sendFinal();
      }
      break;
    case "snapshot":
      if (session) {
        postMessage({
          type: "snapshot",
          report: session.buildReport(),
        });
      }
      break;
  }
};
