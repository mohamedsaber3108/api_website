import handler from "vinext/server/fetch-handler";
import { runWithConnectorBinding } from "../lib/connector-context";
import { initEngines } from "../lib/engines/init";
import { newNonce, nonceRequest, withSecurityHeaders } from "../lib/server/security-headers";
import type { ConnectorBinding } from "../lib/connector-contract.mjs";

const worker = {
  fetch(request: Request, env: Cloudflare.Env, ctx: ExecutionContext<{ CONNECTORS?: ConnectorBinding }>) {
    initEngines(); // API-ENG-01 follow-up: once per instance (idempotent), before any route runs
    let binding = ctx.props?.CONNECTORS;
    // Local preview emulates the same request-scoped capability. This branch and
    // the auxiliary service binding are absent from production builds.
    if (import.meta.env.DEV && !binding && env.CONNECTORS) {
      const preview = env.CONNECTORS;
      const expiresAt = Date.now() + 60_000;
      binding = {
        async getContext() {
          if (Date.now() >= expiresAt) return { status: "request_context_expired" };
          return preview.getContext?.() ?? { status: "binding_unavailable" };
        },
        async invoke(connectorId, actionName, args) {
          if (Date.now() >= expiresAt) {
            return { status: "request_context_expired", message: "This request has expired. Please try again." };
          }
          return preview.invoke(connectorId, actionName, args);
        },
      };
    }
    if (import.meta.env.DEV) return Promise.resolve(runWithConnectorBinding(binding, () => handler.fetch(request, env, ctx)));
    // SE-14: one nonce per request, given to the framework's inline scripts and to the enforced CSP.
    const nonce = newNonce();
    const inner = nonceRequest(request, nonce);
    return Promise.resolve(runWithConnectorBinding(binding, () => handler.fetch(inner, env, ctx))).then((response) =>
      withSecurityHeaders(request, response, nonce),
    );
  },
};

export default worker;
