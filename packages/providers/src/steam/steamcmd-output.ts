import { stripVTControlCharacters } from "node:util";

export interface SteamCmdOutput {
  /** The readable lines of the chunk, without terminal control codes or progress-bar redraws. */
  lines: string[];
  /** The last upload percentage the chunk reported, from 0 to 100. */
  percent?: number;
  /** Whether the chunk starts an upload pass: SteamCMD counts from 0% again on each one. */
  startsUploadPass: boolean;
}

// SteamCMD draws its progress bar with colour codes, carriage returns and one dot per tick.
const UPLOAD_PASS_START = /Uploading content/i;
const UPLOAD_PERCENT = /\d+(?:\.\d+)?\s*[KMGT]?B\s*\((\d{1,3})%\)/g;

/** Reads one chunk of SteamCMD output: its upload percentage, and the lines worth logging. */
export const readSteamCmdOutput = (chunk: string): SteamCmdOutput => {
  let percent: number | undefined;
  const text = stripVTControlCharacters(chunk).replace(UPLOAD_PERCENT, (_match, value) => {
    percent = Math.min(100, Number(value));
    return "";
  });
  const lines = text
    .split(/[\r\n]+/)
    .map((line) => line.trim())
    .filter((line) => line !== "" && !/^\.+$/.test(line));
  return {
    lines,
    startsUploadPass: UPLOAD_PASS_START.test(text),
    ...(percent !== undefined ? { percent } : {}),
  };
};
