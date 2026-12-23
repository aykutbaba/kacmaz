export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;

  const { prepareDatabase, startScheduler } = await import("./lib/scheduler");
  await prepareDatabase().catch((error) => console.error("[startup] database not ready", error));
  startScheduler();
}
