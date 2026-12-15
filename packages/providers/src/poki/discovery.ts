import * as v from "valibot";
import { parseOrUndefined } from "@pipelab/shared";
import type { ConnectionDiscoveryResult, ReleaseFieldOption } from "@pipelab/shared";
import type { PipelabContext } from "@pipelab/plugin-core";
import { findPokiConfigRoot } from "./auth";
import { pokiGet } from "./api";

const PAGE_SIZE = 100;
const MAX_PAGES = 10;

const gamesPageSchema = v.looseObject({
  data: v.array(
    v.looseObject({
      type: v.literal("games"),
      id: v.string(),
      attributes: v.optional(v.looseObject({ title: v.optional(v.string()) })),
    }),
  ),
});

const unavailable = (
  kind: "not-configured" | "failed",
  reason: string,
): ConnectionDiscoveryResult => ({ status: "unavailable", kind, reason });

/**
 * The games the connected Poki account can open, as choices for the destination's project. It
 * reads the login the connection saved when it was tested, so it needs no key of its own. Poki's
 * list covers the account's first team; any other game ID can still be typed.
 */
export const discoverPoki = async ({
  values,
  services,
  signal,
}: {
  values: Record<string, string>;
  services: { context: PipelabContext };
  signal?: AbortSignal;
}): Promise<ConnectionDiscoveryResult> => {
  const account = String(values.account || "").trim();
  if (!account) return unavailable("not-configured", "This connection has no account name.");
  const root = await findPokiConfigRoot(services.context.getThirdPartyPath(), account);
  if (!root)
    return unavailable(
      "not-configured",
      "Not signed in to Poki. Press Test on the connection to sign in.",
    );

  const games: Array<{ id: string; title: string }> = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const answer = await pokiGet(root, `/games?page=${page}&page_size=${PAGE_SIZE}`, signal);
    if (answer.kind === "rejected" || answer.kind === "no-login")
      return unavailable("failed", "Poki rejected the saved login. Sign in to Poki again.");
    if (answer.kind !== "response") return unavailable("failed", "Poki could not be reached.");
    if (!answer.response.ok)
      return unavailable("failed", `Poki answered HTTP ${answer.response.status}.`);
    const body = parseOrUndefined(
      gamesPageSchema,
      await answer.response.json().catch((): null => null),
    );
    if (!body)
      return unavailable("failed", "Poki's answer was not recognized; its API may have changed.");
    games.push(
      ...body.data.map((game) => ({
        id: game.id,
        title: game.attributes?.title?.trim() || game.id,
      })),
    );
    if (body.data.length < PAGE_SIZE) break;
  }

  const titles = new Map<string, number>();
  for (const { title } of games) titles.set(title, (titles.get(title) ?? 0) + 1);
  const project: ReleaseFieldOption[] = games
    .toSorted((a, b) => a.title.localeCompare(b.title) || a.id.localeCompare(b.id))
    .map(({ id, title }) => ({
      // Two games can share a title, and only the ID tells them apart.
      label: (titles.get(title) ?? 0) > 1 ? `${title} (${id})` : title,
      value: id,
      icon: { type: "icon", icon: "mdi-gamepad-variant-outline" },
    }));
  return { status: "ok", options: { project } };
};
