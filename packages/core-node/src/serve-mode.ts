import { defaultHostedEditorOrigin, toOrigin, type ServeMode } from "@pipelab/constants";
import { DEFAULT_SERVER_HOST } from "./server-security";

export interface ServeModeOptions {
  mode?: ServeMode;
  host?: string;
  authToken?: string;
  allowedOrigin?: string;
  desktopHosted?: boolean;
}

/**
 * The browser origin a pairing agent accepts: `--allowed-origin`, else the hosted editor.
 * Returns undefined outside pairing mode. Throws when pairing is combined with anything that
 * would widen who can reach the agent, since the modes are mutually exclusive.
 */
export const resolvePairingOrigin = (options: ServeModeOptions): string | undefined => {
  if ((options.mode ?? "standalone") !== "pairing") return undefined;
  if (
    (options.host ?? DEFAULT_SERVER_HOST) !== DEFAULT_SERVER_HOST ||
    options.authToken ||
    options.desktopHosted
  )
    throw new Error(
      `--mode pairing listens on ${DEFAULT_SERVER_HOST} only and cannot be combined with --host, --auth-token or the desktop server.`,
    );
  const origin = toOrigin(options.allowedOrigin ?? defaultHostedEditorOrigin);
  if (!origin)
    throw new Error("--allowed-origin must be an origin such as https://editor.example.");
  return origin;
};
