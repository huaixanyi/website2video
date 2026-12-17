import type { Page } from "playwright";
import sharp from "sharp";
import { analyze, duplicate } from "./quality";
import { settle } from "./page-source";

export async function interactions(page: Page) {
  const states: {
    kind: "tab" | "carousel";
    label: string;
    image: Buffer;
    crop: { x: number; y: number; width: number; height: number };
  }[] = [];
  const start = Date.now(),
    url = page.url();
  const controls = page.locator(
    'button[role=tab][aria-controls], [role=tablist] [role=tab][aria-controls], :is([aria-roledescription="carousel" i],.swiper,.carousel,.slick-slider) button',
  );
  const count = Math.min(24, await controls.count());
  let attempts = 0;
  const seen: Buffer[] = [];
  for (
    let i = 0;
    i < count &&
    attempts < 6 &&
    states.length < 3 &&
    Date.now() - start < 10000;
    i++
  ) {
    const control = controls.nth(i);
    try {
      const info = await control.evaluate(
        (el) => {
          if (
            el.closest(
              "a,form,dialog,[role=dialog],nav,header,footer,[disabled],[aria-disabled=true]",
            )
          )
            return;
          const tab = el.getAttribute("role") === "tab";
          const label = (el.getAttribute("aria-label") || el.textContent || "")
            .trim()
            .replace(/\s+/g, " ");
          if (tab) {
            if (
              !label ||
              label.length > 64 ||
              el.getAttribute("aria-selected") === "true"
            )
              return;
          } else if (
            !/^(next( slide| image| item)?|下一张|下一页|下一个|下一幅)$/i.test(
              label,
            ) &&
            !el.matches(
              ".swiper-button-next,.slick-next,.carousel-control-next",
            )
          )
            return;
          return { tab, label };
        },
        undefined,
        { timeout: 500 },
      );
      if (!info || !(await control.isVisible())) continue;
      attempts++;
      await control.scrollIntoViewIfNeeded({ timeout: 800 });
      const region = async (after: boolean) =>
        control.evaluate(
          (el, { tab, after }) => {
            let panel: Element | null;
            if (tab) {
              const selected = el
                .closest("[role=tablist]")
                ?.querySelector("[aria-selected=true]");
              if (after && el.getAttribute("aria-selected") !== "true") return;
              panel = document.getElementById(
                (after ? el : selected)?.getAttribute("aria-controls") || "",
              );
            } else
              panel = el.closest(
                '[aria-roledescription="carousel" i],.swiper,.carousel,.slick-slider',
              );
            if (
              !panel ||
              !panel.checkVisibility({
                visibilityProperty: true,
                opacityProperty: true,
              }) ||
              panel.querySelector("[aria-busy=true]")
            )
              return;
            const r = panel.getBoundingClientRect();
            const x = Math.floor(r.left),
              y = Math.floor(r.top);
            if (
              x < 0 ||
              y < 0 ||
              r.right > innerWidth ||
              r.bottom > innerHeight ||
              r.width < 180 ||
              r.height < 80
            )
              return;
            if (
              !panel.contains(
                document.elementFromPoint(x + r.width / 2, y + r.height / 2),
              )
            )
              return;
            const slide = panel.querySelector(
              ".swiper-slide-active,.slick-active,.carousel-item.active,[aria-hidden=false]",
            );
            const title = [
              ...(slide ?? panel).querySelectorAll("h1,h2,h3,[role=heading]"),
            ].find((h) => h.getClientRects().length);
            return {
              crop: {
                x,
                y,
                width: Math.ceil(r.right) - x,
                height: Math.ceil(r.bottom) - y,
              },
              title: title?.textContent?.trim() || "",
            };
          },
          { tab: info.tab, after },
          { timeout: 700 },
        );
      const before = await region(false);
      if (!before) continue;
      const snapshot = async (crop: typeof before.crop) => {
        const image = await page.screenshot({
          type: "jpeg",
          quality: 93,
          animations: "disabled",
          timeout: 1600,
        });
        const { x: left, y: top, width, height } = crop;
        return {
          image,
          ...(await analyze(
            await sharp(image)
              .extract({ left, top, width, height })
              .png()
              .toBuffer(),
          )),
        };
      };
      const original = await snapshot(before.crop);
      seen.push(original.pixels);
      await control.click({ timeout: 1200 });
      await page.mouse.move(0, 0);
      await page.waitForTimeout(info.tab ? 180 : 550);
      await settle(page);
      if (page.url() !== url) break;
      const after = await region(true);
      if (!after) continue;
      const result = await snapshot(after.crop);
      if (
        result.blank ||
        seen.some((pixels) => duplicate(pixels, result.pixels))
      )
        continue;
      seen.push(result.pixels);
      states.push({
        kind: info.tab ? "tab" : "carousel",
        label: info.tab ? info.label : after.title.slice(0, 64),
        crop: after.crop,
        image: result.image,
      });
      if (!info.tab) i--;
    } catch {
      if (page.url() !== url) break;
    }
  }
  return states;
}
