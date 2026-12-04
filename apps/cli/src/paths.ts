import { getDefaultUserDataPath as getCorePath } from "@pipelab/core-node";
import pkg from "../package.json" with { type: "json" };

const isDev = process.env.NODE_ENV === "development";

/** `PIPELAB_USER_DATA` overrides the platform default; `--user-data` still wins over both. */
export const getDefaultUserDataPath = () => {
  const override = process.env.PIPELAB_USER_DATA?.trim();
  if (override) return override;
  const mode = isDev ? "dev" : pkg.version.includes("beta") ? "beta" : "prod";
  return getCorePath(mode);
};
