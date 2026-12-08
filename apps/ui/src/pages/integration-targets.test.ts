import { describe, expect, it } from "vitest";
import type { RendererProviderMetadata } from "@pipelab/shared";
import { buildIntegrationGroups, filterIntegrationGroups } from "./integration-targets";

const provider: RendererProviderMetadata = {
  id: "@pipelab/plugin-steam",
  packageName: "@pipelab/plugin-steam",
  name: "Steam",
  description: "Steam publishing",
  icon: { type: "icon", icon: "pi-box" },
  isOfficial: true,
  integrations: [
    { name: "Steam Account", fields: [{ key: "username", label: "Username", type: "text" }] },
  ],
};

describe("integration picker groups", () => {
  it("uses shipped metadata and keeps a single integration in its provider group", () => {
    const [group] = buildIntegrationGroups([provider]);
    expect(group).toMatchObject({
      label: "Steam",
      icon: provider.icon,
      targets: [
        {
          pluginName: provider.id,
          integrationName: "Steam Account",
          fields: provider.integrations![0]!.fields,
          testable: false,
          iconClass: "mdi mdi-account-outline",
        },
      ],
    });
  });

  it("omits providers without credential integrations", () => {
    expect(buildIntegrationGroups([{ ...provider, integrations: undefined }])).toEqual([]);
  });

  it("matches the provider or an integration while retaining the category", () => {
    const groups = buildIntegrationGroups([
      {
        ...provider,
        integrations: [
          { name: "First", fields: [{ key: "path", label: "Executable", type: "file" }] },
          { name: "Second", fields: [{ key: "path", label: "Profile", type: "directory" }] },
        ],
      },
    ]);
    expect(filterIntegrationGroups(groups, " STeam ")).toEqual(groups);
    expect(filterIntegrationGroups(groups, "Steam second")).toMatchObject([
      {
        label: "Steam",
        targets: [
          {
            pluginName: provider.id,
            integrationName: "Second",
            iconClass: "mdi mdi-folder-account-outline",
          },
        ],
      },
    ]);
    expect(filterIntegrationGroups(groups, "first")[0]?.targets).toMatchObject([
      { iconClass: "mdi mdi-file-cog-outline" },
    ]);
    expect(filterIntegrationGroups(groups, "unrelated")).toEqual([]);
  });
});
