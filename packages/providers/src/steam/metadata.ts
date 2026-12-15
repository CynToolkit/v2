import type { ReleaseDestinationDescriptor, RendererProviderMetadata } from "@pipelab/shared";
import { steamProviderLogo } from "../provider-icons";

export const steamDestinationDescriptor: ReleaseDestinationDescriptor = {
  id: "@pipelab/plugin-steam/destination",
  label: "Steam",
  accepts: { kind: "application", platform: ["windows", "linux", "macos"], container: "directory" },
  fields: [
    {
      key: "accountConnectionId",
      type: "connection",
      integration: "Steam Account",
      label: "Steam account",
      required: true,
    },
    { key: "appId", type: "text", label: "Steam app", required: true, discovered: true },
  ],
  slotFields: [{ key: "depotId", type: "text", label: "Depot", required: true, discovered: true }],
  createDefaultConfig: () => ({ accountConnectionId: "", appId: "" }),
};

export const steamMetadata = {
  id: "@pipelab/plugin-steam",
  packageName: "@pipelab/plugin-steam",
  name: "Steam",
  description: "Pipelab provider for publishing games to Steam via SteamCMD",
  icon: { type: "image", image: steamProviderLogo },
  isOfficial: true,
  integrations: [
    {
      name: "Steam Account",
      testable: true,
      fields: [
        {
          key: "username",
          label: "Steam Username",
          type: "text",
          placeholder: "e.g., steam_user",
        },
      ],
    },
    {
      name: "Steam Publisher",
      description: "Lists your Steam apps and depots in the editor. Never used for uploads.",
      helpUrl: "https://partner.steamgames.com/pub/groups/",
      testable: true,
      editorOnly: true,
      fields: [
        {
          key: "webApiKey",
          label: "Publisher Web API key",
          type: "password",
          placeholder: "Publisher Web API key",
          description:
            "Create it in Steamworks under Users & Permissions > Manage Groups > Create WebAPI Key. It is stored encrypted on this computer and only sent to partner.steam-api.com.",
        },
      ],
    },
  ],
  release: { destinations: [steamDestinationDescriptor] },
} satisfies RendererProviderMetadata;
