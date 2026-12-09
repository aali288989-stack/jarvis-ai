import { integrationStatus } from "@/lib/jarvis/integrations";
import { handleError, ok } from "@/lib/jarvis/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return ok({ integrations: integrationStatus() });
  } catch (err) {
    return handleError(err);
  }
}
