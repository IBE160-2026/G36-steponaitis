import { closeSync, mkdirSync, openSync, readFileSync, rmSync, writeSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Aisle categories are global (FR-47), and the four browser projects run at the same time. A test
// that replaces an aisle's list (`user-journeys` fr46) and a test that reads an aisle's starter
// categories (`aisle-names`) take that aisle's lock, so neither sees the other's list. A lock is a
// file holding the worker's pid, made with `wx` (only one worker can create it). Locks are taken in
// name order, once per test, so two tests never wait for each other. The `aisleLock` fixture in
// `test.ts` frees them in teardown, also when the test times out.

const LOCK_DIR = join(tmpdir(), "swp-e2e-aisle-locks");
const POLL_MS = 200;

function lockPath(aisle: string): string {
  return join(LOCK_DIR, `${aisle}.lock`);
}

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

function holder(path: string): number | null {
  try {
    const pid = Number(readFileSync(path, "utf8"));
    return Number.isInteger(pid) && pid > 0 ? pid : null;
  } catch {
    return null;
  }
}

/** Creates the lock file; false when another worker holds it. A lock left by a worker that no
 * longer runs (a killed run) is removed, and the next try takes it. */
function tryTake(aisle: string): boolean {
  const path = lockPath(aisle);
  try {
    const fd = openSync(path, "wx");
    writeSync(fd, String(process.pid));
    closeSync(fd);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
  }
  // An empty file is a lock still being written: its pid is not known yet, so it is not stale.
  const pid = holder(path);
  if (pid !== null && !alive(pid)) rmSync(path, { force: true });
  return false;
}

/** The aisle locks of one test. `take` waits until this worker holds each aisle's lock (in name
 * order); the test timeout bounds the wait. `release` frees them and stops a wait still running,
 * so a timed-out test never takes a lock after its teardown. */
export class AisleLocks {
  private held: string[] = [];
  private taken = false;
  private stopped = false;

  async take(aisles: readonly string[]): Promise<void> {
    if (this.taken) throw new Error("aisleLock: take every lock in one call, so locks keep their order");
    this.taken = true;
    mkdirSync(LOCK_DIR, { recursive: true });
    for (const aisle of [...new Set(aisles)].sort()) {
      while (!tryTake(aisle)) {
        if (this.stopped) return;
        await new Promise((resolve) => setTimeout(resolve, POLL_MS));
      }
      this.held.push(aisle);
      if (this.stopped) return this.release();
    }
  }

  release(): void {
    this.stopped = true;
    for (const aisle of this.held) {
      const path = lockPath(aisle);
      if (holder(path) === process.pid) rmSync(path, { force: true });
    }
    this.held = [];
  }
}
