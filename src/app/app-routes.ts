import { matchRoutes } from "react-router";
import { hostedAppPath, isHostedAppPath } from "../../shared/expenses.ts";
import { isRecordId } from "../../shared/record-id.ts";
import { transactionKinds, type TransactionKind } from "../../shared/transactions.ts";

export function hostedSignInPath(url: URL): string {
  if (isHostedAppPath(url.pathname)) return url.pathname + url.search;
  const returnTo = url.searchParams.get("returnTo");
  if (!returnTo) return hostedAppPath;
  const target = URL.parse(returnTo, url);
  return target && target.origin === url.origin && isHostedAppPath(target.pathname)
    ? target.pathname + target.search : hostedAppPath;
}

export const transactionTabs = ["transactions", "history", "income"] as const;
export type TransactionTab = typeof transactionTabs[number];

export const pagePaths = {
  month: hostedAppPath,
  transactions: `${hostedAppPath}/transactions`,
  history: `${hostedAppPath}/expenses`,
  income: `${hostedAppPath}/income`,
  goals: `${hostedAppPath}/goals`,
  debts: `${hostedAppPath}/debts`,
  wallets: `${hostedAppPath}/wallets`,
  members: `${hostedAppPath}/members`,
  settings: `${hostedAppPath}/settings`,
} as const;
export type Destination = keyof typeof pagePaths;
type RecordPage = "goals" | "debts" | "wallets";

export function isTransactionTab(destination: string): destination is TransactionTab {
  return transactionTabs.some(tab => tab === destination);
}

const transactionPaths = {
  expense: pagePaths.history,
  income: pagePaths.income,
  transfer: `${pagePaths.transactions}/transfers`,
  exchange: `${pagePaths.transactions}/exchanges`,
  adjustment: `${pagePaths.transactions}/adjustments`,
};

export const recordPath = (page: RecordPage, id: string) => `${pagePaths[page]}/${encodeURIComponent(id)}`;
export const transactionPath = (kind: TransactionKind, id: string, mode: "detail" | "edit" = "detail") =>
  `${transactionPaths[kind]}/${encodeURIComponent(id)}${mode === "edit" ? "/edit" : ""}`;

export type TransactionScreen = { type: "detail" | "edit"; transaction: TransactionKind; id: string };
export type AppScreen = { type: Destination; recordId?: string } | TransactionScreen | { type: "not-found" };
export type RouteOrigin = { backTo: Destination; walletId?: string; previous: "page" | "detail" };

const recordPages: RecordPage[] = ["goals", "debts", "wallets"];
const pageRoutes = (Object.keys(pagePaths) as Destination[]).map(type => ({ path: pagePaths[type], screen: { type } }));
const recordRoutes = recordPages.map(type => ({ path: `${pagePaths[type]}/:id`, screen: { type } }));
const transactionRoutes = transactionKinds.flatMap(transaction => [
  { path: `${transactionPaths[transaction]}/:id`, screen: { type: "detail" as const, transaction } },
  { path: `${transactionPaths[transaction]}/:id/edit`, screen: { type: "edit" as const, transaction } },
]);
const routes = [...pageRoutes, ...recordRoutes, ...transactionRoutes];

export function screenForPath(pathname: string): AppScreen {
  // Local sign-in still starts on the public landing URL.
  if (pathname === "/") return { type: "month" };
  const match = matchRoutes(routes, pathname)?.[0];
  if (!match) return { type: "not-found" };
  const { screen } = match.route;
  const id = match.params.id;
  if (id && !isRecordId(id)) return { type: "not-found" };
  if ("transaction" in screen) return id ? { ...screen, id } : { type: "not-found" };
  return id ? { ...screen, recordId: id } : screen;
}

export function transactionDestination(kind: TransactionKind): TransactionTab {
  if (kind === "expense") return "history";
  if (kind === "income") return "income";
  return "transactions";
}

export function routeOrigin(state: unknown): RouteOrigin | undefined {
  if (!state || typeof state !== "object") return undefined;
  const { backTo, walletId, previous } = state as Partial<RouteOrigin>;
  if (!backTo || !Object.hasOwn(pagePaths, backTo) || (previous !== "page" && previous !== "detail")) return undefined;
  return { backTo, previous, walletId: backTo === "wallets" && typeof walletId === "string" && isRecordId(walletId) ? walletId : undefined };
}
