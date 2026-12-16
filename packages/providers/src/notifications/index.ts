import { createProviderDefinition } from "@pipelab/shared";
import type {
  ConnectionTestContext,
  NotificationSender,
  PreflightResult,
  ReleaseNotificationDefinition,
  ReleaseNotificationConfig,
  ValidationCode,
  ValidationIssue,
} from "@pipelab/shared";
import { unknownNotificationTemplateVariables } from "@pipelab/shared";
import {
  isDiscordWebhook,
  isValidSender,
  parseRecipients,
  parseWebhookUrl,
  sendDiscord,
  sendDiscordEmbed,
  sendEmail,
  sendGeneric,
  sendSlack,
} from "./send";
import { buildDiscordRunEmbed } from "./discord";
import {
  DISCORD_NOTIFICATION_ID,
  EMAIL_NOTIFICATION_ID,
  LEGACY_DISCORD_TEMPLATE,
  EMAIL_ENABLED,
  PROVIDER_ID,
  SLACK_NOTIFICATION_ID,
  WEBHOOK_NOTIFICATION_ID,
  discordNotificationDescriptor,
  emailNotificationDescriptor,
  notificationsMetadata,
  slackNotificationDescriptor,
  webhookNotificationDescriptor,
} from "./metadata";

export {
  DISCORD_NOTIFICATION_ID,
  EMAIL_ENABLED,
  EMAIL_NOTIFICATION_ID,
  SLACK_NOTIFICATION_ID,
  WEBHOOK_NOTIFICATION_ID,
};

const validateTarget = (
  config: ReleaseNotificationConfig,
  { templateRequired = true }: { templateRequired?: boolean } = {},
): ValidationIssue[] => {
  const issues: ValidationIssue[] = [];
  if (!String(config.config.webhook ?? "").trim())
    issues.push({
      code: "notifications.webhook.required",
      message: "A webhook connection is required.",
      severity: "error",
      path: "config.webhook",
    });
  const template = String(config.config.template ?? "");
  if (templateRequired && !template.trim())
    issues.push({
      code: "notifications.template.required",
      message: "A message template is required.",
      severity: "error",
      path: "config.template",
    });
  const unknown = unknownNotificationTemplateVariables(template);
  if (unknown.length)
    issues.push({
      code: `notifications.template.unknown-variable${unknown.length > 1 ? ".plural" : ".singular"}`,
      message: `Unknown template variable${unknown.length > 1 ? "s" : ""}: ${unknown.map((name) => `{{${name}}}`).join(", ")}.`,
      params: { names: unknown.map((name) => `{{${name}}}`).join(", ") },
      severity: "error",
      path: "config.template",
    });
  return issues;
};

export const discordNotification: ReleaseNotificationDefinition = {
  ...discordNotificationDescriptor,
  validate: (config) => validateTarget(config, { templateRequired: false }),
};

export const webhookNotification: ReleaseNotificationDefinition = {
  ...webhookNotificationDescriptor,
  validate: validateTarget,
};

export const slackNotification: ReleaseNotificationDefinition = {
  ...slackNotificationDescriptor,
  validate: validateTarget,
};

const validateEmail = (config: ReleaseNotificationConfig): ValidationIssue[] => {
  const issues: ValidationIssue[] = [];
  const add = (
    code: ValidationCode,
    message: string,
    path: string,
    params?: Record<string, string | number>,
  ) => issues.push({ code, message, severity: "error", path, params });
  if (!String(config.config.account ?? "").trim())
    add(
      "notifications.account.required",
      "An email account connection is required.",
      "config.account",
    );
  try {
    parseRecipients(String(config.config.to ?? ""));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message === "At least one recipient is required.")
      add("notifications.recipients.required", message, "config.to");
    else if (message.startsWith("At most ")) {
      const limit = Number(message.match(/^At most (\d+) recipients/)?.[1]);
      add("notifications.recipients.too-many", message, "config.to", { limit });
    } else {
      const recipient = message.match(/^'(.*)' is not a valid email address\.$/)?.[1];
      add(
        "notifications.recipients.invalid",
        message,
        "config.to",
        recipient ? { recipient } : undefined,
      );
    }
  }
  for (const [key, label] of [
    ["subject", "A subject"],
    ["template", "A message template"],
  ] as const) {
    const text = String(config.config[key] ?? "");
    if (!text.trim())
      add(`notifications.${key}.required`, `${label} is required.`, `config.${key}`);
    const unknown = unknownNotificationTemplateVariables(text);
    if (unknown.length)
      add(
        `notifications.${key}.unknown-variable.${unknown.length > 1 ? "plural" : "singular"}`,
        `Unknown template variable${unknown.length > 1 ? "s" : ""}: ${unknown.map((name) => `{{${name}}}`).join(", ")}.`,
        `config.${key}`,
        { names: unknown.map((name) => `{{${name}}}`).join(", ") },
      );
  }
  return issues;
};

export const emailNotification: ReleaseNotificationDefinition = {
  ...emailNotificationDescriptor,
  validate: validateEmail,
};

export const emailSender: NotificationSender = ({ values, render, renderTemplate, signal }) =>
  sendEmail(
    {
      apiKey: values.apiKey ?? "",
      from: values.from ?? "",
      to: values.to ?? "",
      subject: renderTemplate(values.subject ?? ""),
      text: render(),
    },
    signal,
  );

/** An email account is checked by shape only: Resend cannot confirm a key without sending. */
export const testEmailConnection = async ({
  values,
}: ConnectionTestContext<unknown>): Promise<PreflightResult> => {
  const key = String(values.apiKey ?? "").trim();
  if (!key.startsWith("re_"))
    return { status: "failed", message: "A Resend API key starts with 're_'." };
  if (!isValidSender(String(values.from ?? "")))
    return { status: "failed", message: "The From address is not valid." };
  return {
    status: "unverifiable",
    reason:
      "Resend cannot check a sending-only key without sending an email, so only its shape was checked.",
  };
};

/** A saved webhook URL is checked without telling the channel anything it should not see. */
export const testWebhookConnection = async (
  context: ConnectionTestContext<unknown>,
): Promise<PreflightResult> => {
  if ("apiKey" in context.values) return testEmailConnection(context);
  const { values, signal } = context;
  try {
    const url = parseWebhookUrl(String(values.url ?? ""));
    if (isDiscordWebhook(url)) await sendDiscord(url.href, "Pipelab connection test", signal);
    else
      await sendGeneric(
        url.href,
        "application/json",
        (escape = (value) => value) => `{"text":"${escape("Pipelab connection test")}"}`,
        signal,
      );
    return { status: "verified" };
  } catch (error) {
    return { status: "failed", message: error instanceof Error ? error.message : String(error) };
  }
};

export const provider = createProviderDefinition({
  ...notificationsMetadata,
  release: {
    notifications: [
      discordNotification,
      slackNotification,
      ...(EMAIL_ENABLED ? [emailNotification] : []),
      webhookNotification,
    ],
  },
  connectionTests: { [PROVIDER_ID]: testWebhookConnection },
  notificationSenders: {
    [DISCORD_NOTIFICATION_ID]: ({ values, message, event, renderTemplate, signal }) =>
      sendDiscordEmbed(
        values.url ?? "",
        buildDiscordRunEmbed(
          event,
          // A target saved before the card existed still holds the old plain-text default.
          message === renderTemplate(LEGACY_DISCORD_TEMPLATE) ? "" : message,
        ),
        signal,
      ),
    [SLACK_NOTIFICATION_ID]: ({ values, render, signal }) =>
      sendSlack(values.url ?? "", render, signal),
    ...(EMAIL_ENABLED ? { [EMAIL_NOTIFICATION_ID]: emailSender } : {}),
    [WEBHOOK_NOTIFICATION_ID]: ({ values, render, signal }) =>
      sendGeneric(values.url ?? "", values.contentType ?? "", render, signal),
  },
});
