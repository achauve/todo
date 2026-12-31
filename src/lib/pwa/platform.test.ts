import { afterEach, expect, it } from "vitest";

import {
  IPHONE_USER_AGENT,
  MAC_SAFARI_USER_AGENT,
  restoreBrowser,
  stubBrowser,
} from "@/test/browser";

import { getInstallPlatform } from "./platform";

afterEach(restoreBrowser);

const IPHONE = { userAgent: IPHONE_USER_AGENT, platform: "iPhone" };
const MAC = { userAgent: MAC_SAFARI_USER_AGENT, platform: "MacIntel" };

it.each([
  ["an iPhone in Safari", IPHONE, "ios"],
  // An iPad presents itself as a Mac, with a touch screen.
  ["an iPad", { ...MAC, maxTouchPoints: 5 }, "ios"],
  ["a Mac", MAC, "other"],
  ["the home screen", { ...IPHONE, standalone: true }, "installed"],
  ["Safari's own flag", { ...IPHONE, legacyStandalone: true }, "installed"],
])("recognizes %s", (_name, browser, platform) => {
  stubBrowser(browser);
  expect(getInstallPlatform()).toBe(platform);
});

it("works without matchMedia", () => {
  expect(getInstallPlatform()).toBe("other");
});
