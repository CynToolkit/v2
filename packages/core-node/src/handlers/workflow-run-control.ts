import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import type { PipelabContext } from "../context";

const controlPath = (context: PipelabContext, id: string, suffix: string) => {
  if (!/^[\w-]+$/.test(id)) throw new Error("Invalid run ID.");
  return context.getBuildHistoryPath("active-runs", `${id}.${suffix}`);
};

export async function activeWorkflowRunPid(context: PipelabContext, id: string) {
  if (!/^[\w-]+$/.test(id)) return undefined;
  const value = await readFile(controlPath(context, id, "pid"), "utf8").catch(
    (error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") throw error;
    },
  );
  const pid = Number(value);
  if (!Number.isSafeInteger(pid) || pid <= 0) return undefined;
  try {
    process.kill(pid, 0);
    return pid;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ESRCH") return undefined;
    throw error;
  }
}

export async function requestWorkflowCancellation(context: PipelabContext, id: string) {
  if (!(await activeWorkflowRunPid(context, id))) return false;
  await writeFile(controlPath(context, id, "cancel"), "", { mode: 0o600 });
  return true;
}

export async function monitorWorkflowCancellation(
  context: PipelabContext,
  id: string,
  controller: AbortController,
) {
  const pidPath = controlPath(context, id, "pid");
  const cancelPath = controlPath(context, id, "cancel");
  await mkdir(context.getBuildHistoryPath("active-runs"), { recursive: true, mode: 0o700 });
  await writeFile(pidPath, String(process.pid), { flag: "wx", mode: 0o600 });
  const timer = setInterval(() => {
    void readFile(cancelPath).then(
      () => controller.abort("Interrupted by user"),
      (error: NodeJS.ErrnoException) => {
        if (error.code !== "ENOENT")
          controller.abort("Could not check the run cancellation request");
      },
    );
  }, 250);
  timer.unref();
  return async () => {
    clearInterval(timer);
    await rm(pidPath, { force: true });
    await rm(cancelPath, { force: true });
  };
}
