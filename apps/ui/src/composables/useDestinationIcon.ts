import type { IconType } from "@pipelab/shared";
import { useAppStore } from "../store/app";
import { destinationIcon } from "../utils/provider-icons";

/**
 * The one way to get a destination's icon: an explicit icon wins, then the release
 * catalog entry, then the owning provider's metadata. Pair with `ServiceIcon`.
 */
export const useDestinationIcon = () => {
  const appStore = useAppStore();
  return (destinationId: string, icon?: IconType): IconType | undefined =>
    destinationIcon(
      appStore.providerDefinitions,
      destinationId,
      icon ??
        appStore.releaseCatalog.destinations.find((candidate) => candidate.id === destinationId)
          ?.icon,
    );
};
