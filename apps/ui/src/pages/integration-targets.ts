import type { IntegrationField, RendererProviderMetadata } from "@pipelab/shared";

const integrationIconClass = (fields: IntegrationField[]) => {
  if (fields.length === 1 && fields[0]?.type === "file") return "mdi mdi-file-cog-outline";
  if (fields.length === 1 && fields[0]?.type === "directory")
    return "mdi mdi-folder-account-outline";
  return "mdi mdi-account-outline";
};

/** Pick from the integrations advertised by each provider in the catalog. */
export const buildIntegrationGroups = (providers: readonly RendererProviderMetadata[]) =>
  providers.flatMap((provider) => {
    const integrations = provider.integrations ?? [];
    if (!integrations.length) return [];

    return [
      {
        id: provider.id,
        label: provider.name,
        icon: provider.icon,
        description: provider.description,
        targets: integrations.map((integration) => ({
          // This persisted field name is retained for existing connection compatibility.
          pluginName: provider.id,
          integrationName: integration.name,
          fields: integration.fields,
          description: integration.description,
          testable: integration.testable === true,
          iconClass: integrationIconClass(integration.fields),
        })),
      },
    ];
  });

export const filterIntegrationGroups = (
  groups: ReturnType<typeof buildIntegrationGroups>,
  search: string,
) => {
  const query = search.trim().toLowerCase();
  if (!query) return groups;

  return groups.flatMap((group) => {
    if (
      [group.label, group.id, group.description].some((value) =>
        value?.toLowerCase().includes(query),
      )
    )
      return [group];

    const targets = group.targets.filter((target) =>
      `${group.label} ${target.integrationName}`.toLowerCase().includes(query),
    );
    return targets.length ? [{ ...group, targets }] : [];
  });
};
