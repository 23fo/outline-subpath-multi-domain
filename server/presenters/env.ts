import type { IntegrationType, PublicEnv } from "@shared/types";
import type { Environment } from "@server/env";
import type { Integration } from "@server/models";

// Note: This entire object is stringified in the HTML exposed to the client
// do not add anything here that should be a secret or password
export default function present(
  env: Environment,
  options: {
    analytics?: Integration<IntegrationType.Analytics>[];
    rootShareId?: string | null;
    isShare?: boolean;
    url?: string;
  } = {}
): PublicEnv {
  const activeUrl = options.url || env.URL;

  return {
    ...env.public,
    URL: activeUrl,
    URLS: env.URLS,
    COLLABORATION_URL: env.getCollaborationUrl(activeUrl),
    ROOT_SHARE_ID: options.rootShareId || undefined,
    isShare: options.isShare || undefined,
    BASE_PATH: env.basePath,
    analytics: (options.analytics ?? []).map((integration) => ({
      service: integration?.service,
      settings: integration?.settings,
    })),
  };
}
