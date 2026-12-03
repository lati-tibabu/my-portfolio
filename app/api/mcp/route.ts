import crypto from "node:crypto";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { createPortfolioMcpServer } from "../../lib/mcp/portfolioServer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const constantTimeEqual = (a: string, b: string) => {
  const hashA = crypto.createHash("sha256").update(a).digest();
  const hashB = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
};

const authorizeRequest = (request: Request): Response | null => {
  const configuredKey = process.env.MCP_API_KEY?.trim();
  if (!configuredKey) {
    return Response.json(
      {
        error:
          "HTTP MCP endpoint is disabled. Set MCP_API_KEY in your environment variables to enable remote MCP access.",
      },
      { status: 503 },
    );
  }

  const authHeader = request.headers.get("authorization") ?? "";
  const bearerToken = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";
  const headerToken = request.headers.get("x-mcp-token")?.trim() ?? "";
  const provided = bearerToken || headerToken;

  if (!provided || !constantTimeEqual(provided, configuredKey)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  return null;
};

async function handleMcpRequest(request: Request): Promise<Response> {
  const authError = authorizeRequest(request);
  if (authError) return authError;

  const server = createPortfolioMcpServer();
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });

  try {
    await server.connect(transport);
    return await transport.handleRequest(request);
  } finally {
    await transport.close().catch(() => undefined);
    await server.close().catch(() => undefined);
  }
}

export async function POST(request: Request) {
  return handleMcpRequest(request);
}

export async function GET(request: Request) {
  return handleMcpRequest(request);
}

export async function DELETE(request: Request) {
  return handleMcpRequest(request);
}

