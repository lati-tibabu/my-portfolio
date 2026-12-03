import { cookies } from "next/headers";

export const PORTFOLIO_APPEARANCE_COOKIE = "portfolio-home-ui";

export async function getPortfolioAppearance() {
  const value = (await cookies()).get(PORTFOLIO_APPEARANCE_COOKIE)?.value;
  return value === "classic" ? "classic" : "current";
}
