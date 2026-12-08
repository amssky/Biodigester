import { timingSafeEqual } from "node:crypto";

export function hasValidBearerToken(
  request: Request,
  expectedToken: string | undefined,
): boolean {
  if (!expectedToken) return false;

  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return false;

  const supplied = Buffer.from(authorization.slice("Bearer ".length));
  const expected = Buffer.from(expectedToken);
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}
