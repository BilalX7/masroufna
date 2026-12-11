import { createRemoteJWKSet, jwtVerify } from "jose";

let accessKeys: { issuer: string; keys: ReturnType<typeof createRemoteJWKSet> } | undefined;

export async function accessIdentity(request: Request, issuer?: string, audience?: string): Promise<string | null> {
  const assertion = request.headers.get("Cf-Access-Jwt-Assertion");
  if (!assertion || !issuer || !audience || !/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer)) return null;
  accessKeys = accessKeys?.issuer === issuer ? accessKeys : {
    issuer, keys: createRemoteJWKSet(new URL("/cdn-cgi/access/certs", issuer)),
  };
  try {
    const { payload } = await jwtVerify(assertion, accessKeys.keys, {
      issuer, audience, algorithms: ["RS256"], requiredClaims: ["exp", "sub", "email"],
    });
    if (payload.type !== "app" || !payload.sub) return null;
    const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
    return email ? `access:${email}` : null;
  } catch {
    return null;
  }
}
