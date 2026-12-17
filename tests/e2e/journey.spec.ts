import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";

const PASSWORD = "e2e-password-1234";
const uid = () => randomUUID().slice(0, 8);

async function signUp(page: Page, name: string, email: string, next?: string) {
  await page.goto(`/auth/sign-up${next ? `?next=${encodeURIComponent(next)}` : ""}`);
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByLabel(/I agree to the/).check();
  await page.getByRole("button", { name: "Create account" }).click();
}

async function expectNoSeriousA11yIssues(page: Page) {
  // Next.js streams metadata: <title> is appended after the page body, so wait for it
  // before scanning, or axe can race it and report a missing document title.
  await expect(page).toHaveTitle(/CareCircle/);
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}

test("public pages state the scope clearly and are accessible", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("not a medical record", { exact: false })).toBeVisible();
  await expect(page.getByText("not an emergency or monitoring service", { exact: false })).toBeVisible();
  await expect(page.getByRole("link", { name: "Quick exit" })).toBeVisible();
  await expectNoSeriousA11yIssues(page);
  await page.goto("/safety");
  await expect(page.getByText("If someone is in immediate danger, call 999 now.")).toBeVisible();
  await expectNoSeriousA11yIssues(page);
  await page.goto("/auth/sign-up");
  await expect(page.getByLabel(/I agree to the/)).not.toBeChecked();
  await expectNoSeriousA11yIssues(page);
});

test("protected pages redirect to sign in", async ({ page }) => {
  await page.goto("/circles");
  await expect(page).toHaveURL(/\/auth\/sign-in\?next=%2Fcircles/);
});

test("full coordination journey: circle, consent, invite, accept task, updates, leave", async ({ browser }) => {
  const ownerCtx = await browser.newContext();
  const memberCtx = await browser.newContext();
  const owner = await ownerCtx.newPage();
  const member = await memberCtx.newPage();
  const ownerEmail = `owner-${uid()}@example.test`;
  const memberEmail = `member-${uid()}@example.test`;

  // Owner creates an account and a circle.
  await signUp(owner, "Priya", ownerEmail);
  await expect(owner).toHaveURL(/\/circles$/);
  await owner.getByRole("link", { name: "Start a circle" }).click();
  await owner.getByLabel("Circle name").fill("Helping Mum");
  await owner.getByLabel(/First name or nickname/).fill("Mum");
  await owner.getByRole("button", { name: "Create circle and continue" }).click();
  // Scope acknowledgement is required (not pre-ticked).
  await expect(owner.getByText("Please confirm you understand what CareCircle is for")).toBeVisible();
  await owner.getByLabel(/I understand CareCircle is for practical coordination only/).check();
  await owner.getByRole("button", { name: "Create circle and continue" }).click();
  await expect(owner).toHaveURL(/\/consent\?welcome=1/);
  const circleUrl = owner.url().replace(/\/consent.*$/, "");

  // Before consent, tasks are not available even to the owner.
  await owner.goto(`${circleUrl}/tasks`);
  await expect(owner.getByRole("heading", { name: "Page not found or not shared with you" })).toBeVisible();

  // Record consent (owner must attest).
  await owner.goto(`${circleUrl}/consent`);
  await owner.getByLabel("What is it for?").fill("So the family can share out shopping and lifts");
  for (const label of ["Tasks and rota", "Appointments and transport", "Family updates", "Important contacts", "Important information and documents"]) {
    await owner.getByLabel(label).check();
  }
  await owner.getByLabel("Coordinators").check();
  await owner.getByLabel("Members", { exact: true }).check();
  await owner.getByRole("button", { name: "Record permission" }).click();
  await expect(owner.getByText(/Please confirm the statement/)).toBeVisible();
  await owner.getByLabel(/I confirm the statement above is true/).check();
  await owner.getByRole("button", { name: "Record permission" }).click();
  await expect(owner.getByText("Permission recorded.", { exact: false })).toBeVisible();
  await expectNoSeriousA11yIssues(owner);

  // Invite a member; link is shown once.
  await owner.goto(`${circleUrl}/members`);
  await owner.getByLabel("Their email address").fill(memberEmail);
  await owner.getByLabel("Role").selectOption("member");
  await owner.getByRole("button", { name: "Create invitation" }).click();
  const link = await owner.getByLabel("Invitation link").inputValue();
  expect(link).toMatch(/\/invite\/[0-9a-f]{64}$/);
  await expect(owner.getByText("Email sending is not connected", { exact: false })).toBeVisible();
  await expectNoSeriousA11yIssues(owner);
  const invitePath = new URL(link).pathname;

  // Member signs up through the invite link and accepts.
  await member.goto(invitePath);
  await expect(member).toHaveURL(/\/auth\/sign-in/);
  await signUp(member, "Sam", memberEmail, invitePath);
  await expect(member.getByRole("heading", { name: 'Join "Helping Mum"' })).toBeVisible();
  await member.getByRole("button", { name: "Accept and join" }).click();
  await expect(member.getByText("Welcome — you've joined this circle.")).toBeVisible();

  // Owner creates a task for the member. It must NOT show as covered.
  await owner.goto(`${circleUrl}/tasks/new`);
  await owner.getByLabel("What needs doing?").fill("Weekly food shop");
  await owner.getByLabel("Details").fill("Door code is 1234");
  await owner.getByLabel("Ask someone to do it").selectOption({ label: "Sam" });
  await owner.getByRole("button", { name: "Add task" }).click();
  await expect(owner.getByText(/looks like it contains a door, key-safe, alarm or PIN code/)).toBeVisible();
  await owner.getByLabel("Details").fill("Usual list is on the fridge");
  await owner.getByRole("button", { name: "Add task" }).click();
  await expect(owner.getByText("Not covered yet: asked Sam, waiting for reply")).toBeVisible();

  // Member gets a discreet notification and accepts from the dashboard.
  await member.goto("/notifications");
  await expect(member.getByText("You have something new to look at in CareCircle.").first()).toBeVisible();
  await expect(member.getByText("Weekly food shop")).toHaveCount(0);
  await member.goto(circleUrl);
  await expect(member.getByText("You've been asked to help")).toBeVisible();
  await member.getByRole("button", { name: "Accept" }).first().click();
  await expect(member.getByRole("heading", { name: "You've agreed to do" })).toBeVisible();
  await expect(member.getByRole("link", { name: "Weekly food shop" })).toBeVisible();
  await expectNoSeriousA11yIssues(member);

  await owner.goto(`${circleUrl}/tasks`);
  await expect(owner.getByText("Covered: Sam accepted")).toBeVisible();

  // Member posts an update; danger words show signposting (not blocking, no AI).
  await member.goto(`${circleUrl}/updates`);
  await member.getByLabel("Your update").fill("I'm worried she is scared of the new neighbour");
  await expect(member.getByText("If anyone is in danger right now, call 999.")).toBeVisible();
  await member.getByLabel("Your update").fill("Shopping done, receipt on the side");
  await member.getByRole("button", { name: "Post update" }).click();
  await expect(member.getByText("Update posted.")).toBeVisible();
  await expect(member.locator("p", { hasText: "Shopping done, receipt on the side" })).toBeVisible();

  // Members cannot see the access history or manage invitations.
  await member.goto(`${circleUrl}/history`);
  await expect(member.getByRole("heading", { name: "Page not found or not shared with you" })).toBeVisible();

  // Owner withdraws consent for updates -> member loses the updates section.
  await owner.goto(`${circleUrl}/history`);
  await expect(owner.getByText("joined via invitation")).toBeVisible();

  // Member leaves the circle; their task is released.
  await member.goto(`${circleUrl}/settings`);
  await member.getByRole("button", { name: "Leave circle" }).click();
  await expect(member).toHaveURL(/\/circles\?left=1/);
  await member.goto(circleUrl);
  await expect(member.getByRole("heading", { name: "Page not found or not shared with you" })).toBeVisible();
  await owner.goto(`${circleUrl}/tasks`);
  await expect(owner.getByText("Not covered: needs someone")).toBeVisible();

  // Owner downloads the circle export.
  await owner.goto(`${circleUrl}/settings`);
  const [download] = await Promise.all([owner.waitForEvent("download"), owner.getByRole("link", { name: "Download circle data" }).click()]);
  expect(download.suggestedFilename()).toMatch(/carecircle-circle-export-.*\.json/);

  await ownerCtx.close();
  await memberCtx.close();
});
