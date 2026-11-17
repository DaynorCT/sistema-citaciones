import { handleDefaultRecover } from "@/licensing/mobile";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request): Promise<Response> {
  return handleDefaultRecover(request);
}
