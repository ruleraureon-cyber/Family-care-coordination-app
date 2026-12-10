import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";

const PASSWORD = "e2e-password-1234";

async function signUp(page: Page, name: string, email: string, next?: string) {
  await page.goto(`/auth/sign-up${next ? `?next=${encodeURIComponent(next)}` : ""}`);
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByLabel(/I agree to the/).check();
  await page.getByRole("button", { name: "Create account" }).click();
}

async function a11y(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(r.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id)).toEqual([]);
}

/** Care recipient sets the circle up for themselves, so sees everything and controls sharing. */
async function selfCircle(page: Page) {
  await signUp(page, "Arthur", `arthur-${randomUUID().slice(0, 8)}@example.test`);
  await page.waitForURL(/\/circles$/);
  await page.goto("/circles/new");
  await page.getByLabel(/I understand CareCircle/).check();
  await page.getByLabel(/For myself/).check();
  await page.getByLabel(/First name or nickname/).fill("Arthur");
  await page.getByLabel("Circle name").fill("Arthur's helpers");
  await page.getByRole("button", { name: "Create circle and continue" }).click();
  await page.waitForURL(/consent\?welcome=1/);
  return page.url().replace(/\/consent.*$/, "");
}

test("appointments, contacts, information and rota", async ({ page }) => {
  const base = await selfCircle(page);
  await expect(page.getByText("You are: Care recipient")).toBeVisible();

  // Appointment with transport.
  await page.goto(`${base}/appointments`);
  await page.getByLabel("What is it?").fill("Optician");
  await page.getByLabel("Starts").fill("2030-03-04T10:30");
  await page.getByLabel("Ends", { exact: false }).fill("2030-03-04T09:30");
  await page.getByRole("button", { name: "Add appointment" }).click();
  await expect(page.getByText("The end must be after the start")).toBeVisible();
  await page.getByLabel("Ends", { exact: false }).fill("2030-03-04T11:30");
  await page.getByLabel("Transport is needed").check();
  await page.getByLabel("Transport notes").fill("Needs a lift from home");
  await page.getByRole("button", { name: "Add appointment" }).click();
  await expect(page.getByText("Appointment added.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Optician" })).toBeVisible();
  await expect(page.getByText("Needed — Needs a lift from home")).toBeVisible();
  await expect(page.getByText("Not covered: needs someone")).toBeVisible();
  await a11y(page);

  // Contacts with an emergency contact and the not-monitored warning.
  await page.goto(`${base}/contacts`);
  await expect(page.getByText("Emergency contacts are not monitored")).toBeVisible();
  await page.getByLabel("Name").fill("Jean (neighbour)");
  await page.getByLabel("Phone").fill("01234 567890");
  await page.getByLabel("Family emergency contact").check();
  await page.getByRole("button", { name: "Add contact" }).click();
  await expect(page.getByText("Contact added.")).toBeVisible();
  await expect(page.getByText("Emergency contact", { exact: true })).toBeVisible();

  // Important information refuses codes and passwords.
  await page.goto(`${base}/info`);
  await page.getByLabel("Label").fill("Key safe");
  await page.getByLabel("Details").fill("key safe code 4821");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText(/Please don't store codes, passwords or bank details/)).toBeVisible();
  await page.getByLabel("Label").fill("Home insurance policy");
  await page.getByLabel("Details").fill("Blue folder, kitchen drawer");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  await page.getByRole("button", { name: "Mark located" }).click();
  await expect(page.getByText("Located", { exact: true })).toBeVisible();

  // Rota availability.
  await page.goto(`${base}/rota?week=2030-03-04`);
  await page.getByLabel("Are you available?").selectOption("no");
  await page.getByLabel("Note").fill("Away");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Availability saved.")).toBeVisible();
  await expect(page.getByText(/not available \(Away\)/)).toBeVisible();
  await expect(page.getByText("Appointment: Optician")).toBeVisible();

  // History records sensitive views and changes.
  await page.goto(`${base}/history`);
  await expect(page.getByText("added a contact")).toBeVisible();
  await expect(page.getByRole("cell", { name: "viewed contacts" })).toBeVisible();
  await a11y(page);
});

test("withdrawing a permission removes a member's access immediately", async ({ browser }) => {
  const rCtx = await browser.newContext();
  const mCtx = await browser.newContext();
  const recipient = await rCtx.newPage();
  const member = await mCtx.newPage();
  const base = await selfCircle(recipient);

  await recipient.getByLabel("What is it for?").fill("Family can see updates");
  await recipient.getByLabel("Family updates").check();
  await recipient.getByLabel("Members", { exact: true }).check();
  await recipient.getByRole("button", { name: "Record permission" }).click();
  await expect(recipient.getByText("Permission recorded.", { exact: false })).toBeVisible();

  const email = `daughter-${randomUUID().slice(0, 8)}@example.test`;
  await recipient.goto(`${base}/members`);
  await recipient.getByLabel("Their email address").fill(email);
  await recipient.getByRole("button", { name: "Create invitation" }).click();
  const invitePath = new URL(await recipient.getByLabel("Invitation link").inputValue()).pathname;

  await signUp(member, "Dee", email, invitePath);
  await member.getByRole("button", { name: "Accept and join" }).click();
  await member.waitForURL(/joined=1/);
  await member.goto(`${base}/updates`);
  await expect(member.getByRole("heading", { name: "Family updates" })).toBeVisible();
  // Tasks were never shared with members.
  await member.goto(`${base}/tasks`);
  await expect(member.getByRole("heading", { name: "Page not found or not shared with you" })).toBeVisible();

  await recipient.goto(`${base}/consent`);
  recipient.once("dialog", (d) => d.accept());
  await recipient.getByRole("button", { name: "Withdraw permission" }).click();
  await expect(recipient.getByText(/Withdrawn/).first()).toBeVisible();

  await member.goto(`${base}/updates`);
  await expect(member.getByRole("heading", { name: "Page not found or not shared with you" })).toBeVisible();
  await rCtx.close();
  await mCtx.close();
});

test("account: discreet notifications setting, data export and deletion", async ({ page }) => {
  const email = `solo-${randomUUID().slice(0, 8)}@example.test`;
  await signUp(page, "Solo", email);
  await page.waitForURL(/\/circles$/);
  await page.goto("/account");
  await expect(page.getByLabel("Discreet mode (recommended)")).toBeChecked();
  await a11y(page);
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Download my data" }).click()]);
  expect(download.suggestedFilename()).toMatch(/carecircle-my-data/);

  await page.getByLabel("Your password").fill("wrong-password-123");
  await page.getByLabel("Type DELETE to confirm").fill("DELETE");
  await page.getByRole("button", { name: "Delete my account" }).click();
  await expect(page.getByText("That password is not correct")).toBeVisible();
  await page.getByLabel("Your password").fill(PASSWORD);
  await page.getByRole("button", { name: "Delete my account" }).click();
  await page.waitForURL(/account_deleted=1/);

  await page.goto("/auth/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("That email and password don't match.")).toBeVisible();
});
