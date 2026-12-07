import Router from "@koa/router";
import { TeamPreference } from "@shared/types";
import env from "@server/env";
import { OAuthHelper } from "@server/utils/oauth/OAuthHelper";
import { getTeamFromContext } from "@server/utils/passport";

/**
 * Creates the OAuth discovery routes for MCP clients. Metadata is requested from
 * the origin root with the issuer or resource path appended, so these routes are
 * registered outside of the mounted application.
 *
 * @param basePath the application base path.
 * @returns the configured router.
 */
export function createMcpDiscoveryRouter(basePath: string): Router {
  const router = new Router();

  // The metadata path is derived from the issuer path (RFC 8414 §3.1).
  router.get(
    `/.well-known/oauth-authorization-server${basePath}`,
    async (ctx) => {
      const issuer = OAuthHelper.getIssuer(ctx);
      const team = await getTeamFromContext(ctx, { includeOAuthState: false });
      const mcpEnabled = team?.getPreference(TeamPreference.MCP) ?? true;

      ctx.body = {
        issuer,
        authorization_endpoint: `${issuer}/oauth/authorize`,
        token_endpoint: `${issuer}/oauth/token`,
        revocation_endpoint: `${issuer}/oauth/revoke`,
        // Registration needs a workspace, so it is not offered on the root
        // domain. Clients there use a client ID metadata document instead.
        ...(!env.OAUTH_DISABLE_DCR &&
          team &&
          mcpEnabled && {
            registration_endpoint: `${issuer}/oauth/register`,
          }),
        client_id_metadata_document_supported:
          mcpEnabled && !env.OAUTH_DISABLE_CIMD,
        response_types_supported: OAuthHelper.responseTypes,
        response_modes_supported: ["query"],
        grant_types_supported: OAuthHelper.grantTypes,
        token_endpoint_auth_methods_supported:
          OAuthHelper.tokenEndpointAuthMethods,
        revocation_endpoint_auth_methods_supported:
          OAuthHelper.tokenEndpointAuthMethods,
        code_challenge_methods_supported: ["S256"],
        scopes_supported: OAuthHelper.mcpScopes,
      };
    }
  );

  // The resource must match the path the document is requested at (RFC 9728 §3.3).
  router.get(
    [
      `/.well-known/oauth-protected-resource${basePath}`,
      `/.well-known/oauth-protected-resource${basePath}/mcp`,
    ],
    async (ctx) => {
      const team = await getTeamFromContext(ctx, { includeOAuthState: false });
      const mcpEnabled = team?.getPreference(TeamPreference.MCP) ?? true;

      if (!mcpEnabled) {
        ctx.status = 404;
        return;
      }

      const issuer = OAuthHelper.getIssuer(ctx);
      const mcpResourcePath = `/.well-known/oauth-protected-resource${basePath}/mcp`;
      const resourcePath = ctx.path === mcpResourcePath ? "/mcp" : "";

      ctx.body = {
        resource: `${issuer}${resourcePath}`,
        resource_name: env.APP_NAME,
        authorization_servers: [issuer],
        scopes_supported: OAuthHelper.mcpScopes,
        bearer_methods_supported: ["header"],
      };
    }
  );

  // MCP clients sometimes probe the origin for a legacy HTTP+SSE endpoint. The
  // application shell is not a valid response to that probe, so answer with a 404.
  router.get(`${basePath}/sse`, (ctx) => {
    ctx.status = 404;
  });

  return router;
}
