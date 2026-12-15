import { formatNotificationDuration, type ReleaseNotificationEvent } from "@pipelab/shared";

/** Discord rejects an embed over these sizes, so each text is cut to fit. */
const TITLE_LIMIT = 256;
const DESCRIPTION_LIMIT = 4096;
const FIELD_VALUE_LIMIT = 1024;
/** A card is read at a glance: the start of an error names the problem, the run page has the rest. */
const ERROR_LINE_LIMIT = 6;
const ERROR_CHARACTER_LIMIT = 600;

const SUCCESS_COLOR = 0x2ecc71;
const FAILURE_COLOR = 0xe74c3c;

export interface DiscordEmbedField {
  name: string;
  value: string;
  inline?: boolean;
}

export interface DiscordEmbed {
  title: string;
  description?: string;
  color: number;
  fields: DiscordEmbedField[];
  footer: { text: string };
  timestamp: string;
}

const truncate = (text: string, limit: number): string =>
  text.length <= limit ? text : `${text.slice(0, limit - 1)}…`;

/** The first lines of an error, cut at a line count and a length, so a stack trace stays a glance. */
const shortError = (error: string): string => {
  const lines = error.split("\n").map((line) => line.trimEnd());
  const head = lines.slice(0, ERROR_LINE_LIMIT).join("\n");
  const cut = lines.length > ERROR_LINE_LIMIT;
  return truncate(cut ? `${head}\n…` : head, ERROR_CHARACTER_LIMIT);
};

/** Keeps a value from closing the code block or opening one of its own. */
const inCodeBlock = (text: string): string => `\`\`\`\n${text.replaceAll("```", "'''")}\n\`\`\``;

/** A delivery with a link is shown as one, so the channel can open the page that went live. */
const destinationLine = (destination: ReleaseNotificationEvent["destinations"][number]): string => {
  const mark = destination.status === "completed" ? "✅" : "❌";
  const label = destination.url
    ? `[${destination.name.replaceAll(/[[\]]/g, "")}](${destination.url})`
    : `**${destination.name}**`;
  const reason =
    destination.status === "failed" && destination.error
      ? ` — ${truncate(destination.error.replaceAll(/\s+/g, " "), 160)}`
      : "";
  return `${mark} ${label}${reason}`;
};

/** One line per distinct delivery: three identical Steam depots read "Steam ×3", not three lines. */
const destinationLines = (event: ReleaseNotificationEvent): string => {
  const counts = new Map<string, number>();
  for (const destination of event.destinations) {
    const line = destinationLine(destination);
    counts.set(line, (counts.get(line) ?? 0) + 1);
  }
  const lines = [...counts].map(([line, count]) => (count > 1 ? `${line} ×${count}` : line));
  const kept: string[] = [];
  let length = 0;
  for (const [index, line] of lines.entries()) {
    const remaining = lines.length - index;
    const next = length + line.length + 1;
    // Leave room for the "and N more" line when the list would not fit.
    if (next > FIELD_VALUE_LIMIT - 24 && remaining > 1) {
      kept.push(`…and ${remaining} more`);
      break;
    }
    kept.push(line);
    length = next;
  }
  return kept.join("\n");
};

/**
 * The message a finished run is announced with: a green or red card with the workflow and version
 * as its title, the run time, one line per delivery and, for a failure, the error. `extraText` is
 * the target's own message, shown above the error when the person wrote one.
 */
export const buildDiscordRunEmbed = (
  event: ReleaseNotificationEvent,
  extraText: string,
  now: Date = new Date(),
): DiscordEmbed => {
  const succeeded = event.status === "success";
  const title = `${succeeded ? "✅" : "❌"} ${event.workflow} ${event.version}`.trim();
  const description = [
    extraText.trim(),
    event.error?.trim() ? inCodeBlock(shortError(event.error.trim())) : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  const fields: DiscordEmbedField[] = [
    { name: "Status", value: succeeded ? "Succeeded" : "Failed", inline: true },
    { name: "Duration", value: formatNotificationDuration(event.durationMs), inline: true },
  ];
  if (event.destinations.length)
    fields.push({ name: "Destinations", value: destinationLines(event) });
  return {
    title: truncate(title, TITLE_LIMIT),
    ...(description ? { description: truncate(description, DESCRIPTION_LIMIT) } : {}),
    color: succeeded ? SUCCESS_COLOR : FAILURE_COLOR,
    fields,
    footer: { text: "Pipelab" },
    timestamp: now.toISOString(),
  };
};
