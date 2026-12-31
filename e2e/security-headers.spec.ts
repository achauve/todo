import { expect, test } from "@playwright/test";

// Every page of the application: add the new ones here.
const PAGES = ["/"];

test("every answer carries the security headers", async ({ request }) => {
  for (const path of [...PAGES, "/robots.txt", "/no-such-page"]) {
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

  for (const path of PAGES) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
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
