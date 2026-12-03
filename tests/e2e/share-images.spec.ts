import { expect, test } from "@playwright/test";

test.skip(({ isMobile }) => isMobile, "Share images don't depend on the viewport.");

async function ogImage(request: import("@playwright/test").APIRequestContext, path: string) {
  const html = await (await request.get(path)).text();
  const url = html.match(/<meta property="og:image" content="([^"]+)"/)?.[1];
  expect(url, `og:image on ${path}`).toBeTruthy();
  expect(html).toContain('<meta name="twitter:card" content="summary_large_image"/>');
  return new URL(url!.replace(/&amp;/g, "&")).pathname;
}

test("the home page and course pages advertise a 1200x630 PNG share image", async ({ request }) => {
  const home = await ogImage(request, "/");
  expect(home).toMatch(/^\/opengraph-image/);

  const course = await ogImage(request, "/courses/the-heart-of-prayer");
  expect(course).toMatch(/^\/courses\/the-heart-of-prayer\/opengraph-image/);

  for (const path of [home, course]) {
    const res = await request.get(path);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toBe("image/png");
    const png = await res.body();
    // PNG IHDR: width and height are big-endian at bytes 16-23.
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
  }
});

test("an unknown course still gets a plain academy card, not an error", async ({ request }) => {
  const course = await ogImage(request, "/courses/the-heart-of-prayer");
  const res = await request.get(course.replace("the-heart-of-prayer", "no-such-course"));
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toBe("image/png");
});
