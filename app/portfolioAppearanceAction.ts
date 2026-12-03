"use server";

import { cookies } from "next/headers";
import { PORTFOLIO_APPEARANCE_COOKIE } from "./lib/portfolioAppearance";

export async function setPortfolioAppearance(classic: boolean) {
  const cookieStore = await cookies();
  cookieStore.set(PORTFOLIO_APPEARANCE_COOKIE, classic ? "classic" : "current", {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 365,
  });
}
