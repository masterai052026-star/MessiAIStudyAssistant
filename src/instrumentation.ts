// Starts the in-process grading worker when the Node server boots (recovers queued jobs after a restart).
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startWorker } = await import("./lib/grading");
    startWorker();
  }
}
