import { test as base, expect, type Page, type Route } from "@playwright/test";
import { fixtureStyle } from "./fixture-data";

const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);
const CARTO_STYLE_HOST = "basemaps.cartocdn.com";

const EMPTY_STYLE = fixtureStyle;

/** Fulfils CARTO style requests locally and aborts every other external request. */
async function isolateNetwork(page: Page): Promise<void> {
  await page.route("**/*", async (route: Route) => {
    const url = new URL(route.request().url());
    if (LOCAL_HOSTS.has(url.hostname)) return route.continue();
    if (url.hostname === CARTO_STYLE_HOST && url.pathname.endsWith("style.json")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(EMPTY_STYLE),
      });
    }
    return route.abort();
  });
}

export const test = base.extend<{ externalRequests: string[] }>({
  externalRequests: [
    async ({ page }, use) => {
      const requests: string[] = [];
      page.on("request", (request) => {
        const host = new URL(request.url()).hostname;
        if (!LOCAL_HOSTS.has(host)) requests.push(request.url());
      });
      await isolateNetwork(page);
      await use(requests);
    },
    { auto: true },
  ],
});

export { expect };
