import { watch, statSync, type FSWatcher } from "node:fs";
import { basename, dirname } from "node:path";

export interface SourceWatcher {
  close(): void;
}

/** Folders that change on their own (version control, installs) and never mean the project changed. */
const IGNORED_SEGMENTS = new Set([".git", "node_modules", ".pipelab"]);

const isIgnored = (relativePath: string) =>
  relativePath.split(/[\\/]/).some((segment) => IGNORED_SEGMENTS.has(segment));

/**
 * Calls `onChange` whenever the source file or folder changes. A file is watched through its folder,
 * because editors save by replacing the file, which ends a watch on the file itself.
 */
export const watchSourcePath = (
  path: string,
  onChange: () => void,
  onError: (error: Error) => void = () => {},
): SourceWatcher => {
  const isDirectory = statSync(path).isDirectory();
  const watcher: FSWatcher = isDirectory
    ? watch(path, { recursive: true }, (_event, name) => {
        if (!name || !isIgnored(name.toString())) onChange();
      })
    : watch(dirname(path), (_event, name) => {
        if (!name || name.toString() === basename(path)) onChange();
      });
  watcher.on("error", onError);
  return { close: () => watcher.close() };
};
