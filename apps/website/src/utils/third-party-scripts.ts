export function loadThirdPartyScripts(): void {
  const analytics = document.createElement("script");
  analytics.src = "https://cloud.umami.is/script.js";
  analytics.defer = true;
  analytics.dataset.websiteId = "909d6f0d-eb16-42bc-a490-167097dc56a1";
  document.head.append(analytics);

  if (import.meta.env.DEV) return;

  const tally = document.createElement("script");
  tally.src = "https://tally.so/widgets/embed.js";
  tally.async = true;
  document.body.append(tally);
}
