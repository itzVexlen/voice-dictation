import { env } from "cloudflare:workers";
import { getEveryAppUser, type EveryAppUser } from "@every-app/sdk/server";
import { ZodError, type ZodType } from "zod";
import { AppError } from "./errors";

/**
 * A JSON API handler: the verified member (never from anything the client
 * sent), errors as `{ error, code }` with their status.
 */
export function api(
  handler: (args: { request: Request; user: EveryAppUser; params: Record<string, string> }) => Promise<unknown>,
  status = 200,
) {
  return async ({ request, params }: { request: Request; params?: Record<string, string> }) => {
    try {
      const user = await getEveryAppUser(request, env);
      if (!user) throw new AppError(401, "unauthorized", "Sign in through your Gateway.");
      const body = await handler({ request, user, params: params ?? {} });
      return Response.json(body ?? { ok: true }, { status });
    } catch (error) {
      if (error instanceof AppError)
        return Response.json({ error: error.message, code: error.code }, { status: error.status });
      if (error instanceof ZodError)
        return Response.json(
          { error: error.issues[0]?.message ?? "Invalid request.", code: "invalid" },
          { status: 400 },
        );
      console.error(error);
      return Response.json({ error: "Something went wrong.", code: "internal" }, { status: 500 });
    }
  };
}

export async function readJson<T>(request: Request, schema: ZodType<T>, extra: object = {}): Promise<T> {
  const body = await request.json().catch(() => {
    throw new AppError(400, "invalid", "Send a JSON body.");
  });
  return schema.parse({ ...(body as object), ...extra });
}
