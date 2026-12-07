import { connection } from "next/server";
import { azureDevOps } from "@/lib/integrations/azure-devops";
import { jira } from "@/lib/integrations/jira";

/** Which backlog tools are configured in .env.local. Never returns secrets. */
export async function GET() {
  await connection();
  return Response.json({ jira: jira.status(), "azure-devops": azureDevOps.status() });
}
