import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const read = (relativePath: string) =>
  fs.readFileSync(path.join(process.cwd(), relativePath), "utf8");

test("host performance reporting is rendered on the dedicated dashboard route", () => {
  const todayPage = read("app/(protected)/host/today/page.tsx");
  const todayWorkspace = read("components/host/host-today-workspace.tsx");
  const dashboardPage = read("app/(protected)/host/dashboard/page.tsx");

  assert.doesNotMatch(todayPage, /getHostDashboardData|initialDashboardData/);
  assert.doesNotMatch(todayWorkspace, /HostKpiOverview|initialDashboardData/);
  assert.match(dashboardPage, /requirePageRole\(\[Role\.HOST, Role\.ADMIN\]\)/);
  assert.match(dashboardPage, /getHostDashboardData\(actor, \{/);
  assert.match(dashboardPage, /listingId: single\(params\.propertyId\) \|\| single\(params\.listingId\)/);
  assert.match(dashboardPage, /<HostKpiOverview[\s\S]*initialData=\{dashboardData\}/);
});

test("host entry points route to the Today workspace", () => {
  const loginPage = read("app/(auth)/login/page.tsx");
  const registerPage = read("app/(auth)/register/page.tsx");
  const authForm = read("components/forms/homyz-auth-form.tsx");
  const appHeader = read("components/dashboard/app-header.tsx");

  const guestDashboard = read("app/(protected)/dashboard/page.tsx");

  assert.match(loginPage, /redirect\("\/host\/today"\)/);
  assert.match(registerPage, /redirect\("\/host\/today"\)/);
  assert.match(authForm, /return "\/host\/today"/);
  assert.match(appHeader, /href="\/host\/today"/);
  assert.match(guestDashboard, /redirect\("\/host\/today"\)/);
});
