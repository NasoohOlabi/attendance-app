import { writeFile } from "node:fs/promises";
import path from "node:path";
import { test } from "../e2e/fixtures/app.mjs";
import { syncFixture, syncJourney } from "../e2e/fixtures/sync-journey.mjs";
import { cpuMs, ioKiB, processIo, resources, round } from "./process-resources.mjs";

const { roster, options } = syncFixture(120);
test.use({ fixtureOptions: { ...options, trace: false } });

test("Ashbal sync benchmark", async ({ app }) => {
  const metrics = {};
  const snapshots = {};
  await syncJourney(app, roster, { async measure(name, action) {
    const backlog = name === "checkInBacklogRecovery_ms";
    if (backlog) {
      snapshots.beforeIo = await processIo(await resources(app));
      snapshots.before = await resources(app);
    }
    const start = performance.now();
    await action();
    metrics[name] = [round(performance.now() - start)];
    if (backlog) {
      snapshots.after = await resources(app);
      snapshots.afterIo = await processIo(snapshots.after);
      metrics.checkInBacklogMainCpu_ms = [cpuMs(snapshots.before, snapshots.after, "Browser")];
      for (const direction of ["read", "write"]) {
        metrics[`checkInBacklogIO_${direction}KiB`] = [round(ioKiB(snapshots.afterIo, direction) - ioKiB(snapshots.beforeIo, direction))];
      }
    }
  } });
  await writeFile(path.join(process.env.ATTENDANCE_BENCHMARK_DIR, "ashbal.json"), JSON.stringify({
    backlog: roster.length - 1,
    checks: ["The offline queue survives restart after a lost response", "Retry settles every original operation in order",
      "Undo targets the original course mark",
      "Dashboard and course switching reflect remote totals", "A new student's full form, template and returned profile agree",
      "Relaunch does not resend settled marks"],
    metrics, snapshots,
  }, null, 2) + "\n");
});
