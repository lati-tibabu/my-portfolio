import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import "dotenv/config";
import { createPortfolioMcpServer } from "../app/lib/mcp/portfolioServer";

async function main() {
  const server = createPortfolioMcpServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((error) => {
  console.error("Failed to start Portfolio MCP server:", error);
  process.exit(1);
});

