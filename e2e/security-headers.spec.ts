import { expect, test } from "@playwright/test";

import { SCREENS } from "../scripts/screens.mjs";

import { openSignedIn } from "./device";

test("every answer carries the security headers", async ({ request }) => {
  for (const path of [...SCREENS, "/robots.txt", "/no-such-page"]) {
    const headers = (await request.get(path)).headers();
    expect(headers["content-security-policy"], path).toContain(
      "default-src 'self'",
    );
    expect(headers["content-security-policy"], path).toContain(
      "frame-ancestors 'none'",
    );
    expect(headers["x-robots-tag"], path).toContain("noindex");
    expect(headers["x-content-type-options"], path).toBe("nosniff");
    expect(headers["x-frame-options"], path).toBe("DENY");
    expect(headers["referrer-policy"], path).toBe("same-origin");
    expect(headers["permissions-policy"], path).toContain("camera=()");
    expect(headers["x-powered-by"], path).toBeUndefined();
  }
});

test("robots.txt keeps every crawler away", async ({ request }) => {
  const text = await (await request.get("/robots.txt")).text();
  expect(text).toMatch(/User-Agent: \*\s+Disallow: \/\s/);
});

test("no page breaks the content security policy", async ({ page }) => {
  const violations: string[] = [];
  await page.exposeFunction("reportViolation", (violation: string) => {
    violations.push(violation);
  });
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (event) => {
      (
        window as unknown as { reportViolation: (text: string) => void }
      ).reportViolation(`${event.effectiveDirective} ${event.blockedURI}`);
    });
  });

  // The sign-in page first: an open device leaves it.
  await openSignedIn(page);
  await page.waitForLoadState("networkidle");
  expect(violations, "/connexion, then /").toEqual([]);
  for (const path of SCREENS.filter((screen) => screen !== "/connexion")) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.waitForLoadState("networkidle");
    // Still there: a locked device would only show the sign-in page.
    await expect(page).toHaveURL(path);
    expect(violations, path).toEqual([]);
  }

  // The policy is applied, and the listener hears it.
  await page.evaluate(() =>
    fetch("https://example.test/").catch(() => undefined),
  );
  await expect
    .poll(() => violations)
    .toEqual([expect.stringMatching(/^connect-src https:\/\/example\.test/)]);
});
