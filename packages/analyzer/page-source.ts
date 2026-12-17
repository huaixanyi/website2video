import type { Page } from "playwright";

// Each browser callback uses only DOM data. Keep tsx's name helper local.
async function inPage<T>(page: Page, fn: () => T): Promise<Awaited<T>> {
  return page.evaluate(
    "(() => { const __name = fn => fn; return (" + fn.toString() + ")() })()",
  ) as Promise<Awaited<T>>;
}

export async function settle(page: Page) {
  await inPage(page, async () => {
    const delay = (ms: number) =>
      new Promise<void>((done) => setTimeout(done, ms));
    const visible = [...document.images].filter((im) => {
      const r = im.getBoundingClientRect();
      return r.top < innerHeight && r.bottom > 0 && r.width >= 24;
    });
    await Promise.race([
      delay(2200),
      Promise.allSettled([
        document.fonts.ready,
        ...visible.map((im) => im.decode()),
      ]),
    ]);
    let last = "",
      stable = 0;
    for (let i = 0; i < 10 && stable < 2; i++) {
      await delay(110);
      const key = [
        scrollY,
        document.documentElement.scrollHeight,
        ...[...document.querySelectorAll("h1,h2,h3,img")]
          .slice(0, 80)
          .map((el) => Math.round(el.getBoundingClientRect().top)),
      ].join(",");
      stable = key === last ? stable + 1 : 0;
      last = key;
    }
  });
}

export function readSource(page: Page) {
  return inPage(page, () => {
    const clean = (s: string) => s.replace(/\s+/g, " ").trim();
    const visible = (e: HTMLElement) =>
      e.offsetWidth > 3 &&
      e.offsetHeight > 3 &&
      e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    const body = clean(document.body?.innerText || "");
    const title = clean(document.title);
    const domain = location.hostname.replace(/^www\./, "");
    const pick = (q: string) =>
      clean(
        document.querySelector<HTMLMetaElement>("meta[" + q + "]")?.content ||
          "",
      );
    const name =
      pick('property="og:site_name"') ||
      title
        .split(/ [|—–-] /)
        .find(
          (t) =>
            t.length < 35 &&
            t
              .toLowerCase()
              .replace(/\W/g, "")
              .includes(domain.split(".")[0].replace(/\W/g, "")),
        ) ||
      domain;
    const main = document.querySelector("main") || document.body;
    const nodes = [
      ...main.querySelectorAll<HTMLElement>("h1,h2,h3,[role=heading],p"),
    ];
    const items = nodes.flatMap((el, index) => {
      const text = clean(el.innerText);
      if (
        !visible(el) ||
        el.closest(
          "nav,footer,dialog,[role=navigation],[role=dialog],pre,code,[aria-hidden=true]",
        ) ||
        (el.tagName === "P" && el.querySelector("a,button")) ||
        text.length < 2 ||
        text.length > 190 ||
        /\b(sponsors?|sponsorship|newsletter|cookies?|privacy policy)\b|赞助商|隐私政策/i.test(
          text,
        ) ||
        /^\S+\.(jsx?|tsx?|css|html|json|py)$/i.test(text)
      )
        return [];
      return [
        {
          index,
          text,
          heading: el.tagName !== "P",
          y: el.getBoundingClientRect().top + scrollY,
        },
      ];
    });
    const password = [
      ...document.querySelectorAll<HTMLInputElement>("input[type=password]"),
    ].some(visible);
    const login = /^(sign in|log in|login|登录|登入)(\b|$|[ ·-])/i;
    const blocked =
      /^(just a moment|access denied|forbidden|captcha|verify you are human|checking your browser|访问受限|人机验证)/i;
    const reason: "restricted" | "login" | "empty" | null =
      blocked.test(title) ||
      blocked.test(body) ||
      blocked.test(items[0]?.text || "")
        ? "restricted"
        : (password &&
              (body.length < 900 ||
                !!document.querySelector(
                  "[role=dialog] input[type=password]",
                ))) ||
            login.test(title) ||
            login.test(items[0]?.text || "")
          ? "login"
          : !items.length ||
              (body.length < 1200 &&
                /system maintenance|under maintenance|维护中|temporarily unavailable/i.test(
                  body + " " + pick('name="description"'),
                ))
            ? "empty"
            : null;
    const summary =
      pick('name="description"') || pick('property="og:description"');
    const lead = items.find(
      (i) => !i.heading && i.text.length >= 12 && i.y < innerHeight,
    );
    const desc =
      summary !== title && summary.length > 48
        ? summary
        : lead?.text || summary || items[0]?.text || title;
    const candidates = items.filter(
      (i) =>
        i.text.length <= 125 &&
        (i.heading ||
          !items.some((h) => h.heading && Math.abs(h.y - i.y) < 400)),
    );
    if (
      candidates[0]?.text.toLowerCase() === name.toLowerCase() &&
      lead &&
      lead.text.length <= 95
    )
      candidates[0] = lead;
    if (!candidates.length && items.length) candidates.push(items[0]);
    const descriptionSource =
      desc === summary
        ? "metadata"
        : desc === lead?.text
          ? "paragraph"
          : "heading";
    return {
      name,
      domain,
      desc,
      descriptionSource,
      reason,
      candidates: candidates.slice(0, 32),
    };
  });
}

export function inspectViewport(page: Page) {
  return inPage(page, () => {
    const rect = (el: Element) => {
      const r = el.getBoundingClientRect();
      const x = Math.max(0, Math.floor(r.left)),
        y = Math.max(0, Math.floor(r.top));
      return {
        x,
        y,
        width: Math.min(innerWidth, Math.floor(r.right)) - x,
        height: Math.min(innerHeight, Math.floor(r.bottom)) - y,
      };
    };
    // Suppress only small, non-modal floating banners. Never dismiss access gates.
    for (const el of document.querySelectorAll<HTMLElement>("body *")) {
      if (getComputedStyle(el).position !== "fixed") continue;
      const r = rect(el);
      if (
        r.width < innerWidth * 0.25 ||
        r.height < 40 ||
        r.height > innerHeight * 0.39 ||
        r.y + r.height < innerHeight * 0.85
      )
        continue;
      if (
        el.matches("dialog,[role=dialog],[aria-modal=true]") ||
        el.querySelector("input,main,h1,dialog,[role=dialog],[aria-modal=true]")
      )
        continue;
      if (
        /donat|fundrais|cookie|newsletter|subscribe|捐赠|订阅/i.test(
          el.innerText + " " + el.id + " " + el.className,
        )
      )
        el.style.setProperty("visibility", "hidden", "important");
    }
    const hit = (el: Element) => {
      const r = rect(el);
      const top = document.elementFromPoint(
        r.x + r.width / 2,
        r.y + r.height / 2,
      );
      return (
        r.width > 2 &&
        r.height > 2 &&
        !!top &&
        (el.contains(top) || top.contains(el))
      );
    };
    const main = document.querySelector("main") || document.body;
    const anchors = [
      ...main.querySelectorAll<HTMLElement>("h1,h2,h3,[role=heading],p"),
    ].flatMap((el, index) => {
      const r = el.getBoundingClientRect();
      if (
        r.top < 0 ||
        r.bottom > innerHeight ||
        !hit(el) ||
        !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
      )
        return [];
      return [
        {
          index,
          paragraph:
            el.tagName === "P" &&
            !el.querySelector("a,button") &&
            !el.closest("nav,footer,dialog,[role=dialog],pre,code"),
          text: el.innerText.replace(/\s+/g, " ").trim(),
          box: rect(el),
        },
      ];
    });
    let covered = 0;
    for (let x = 1; x <= 5; x++)
      for (let y = 1; y <= 5; y++) {
        let el = document.elementFromPoint(
          (innerWidth * (x - 0.5)) / 5,
          (innerHeight * (y - 0.5)) / 5,
        );
        while (el && el !== document.body) {
          if (
            el.matches("dialog,[role=dialog],[aria-modal=true]") ||
            (getComputedStyle(el).position === "fixed" &&
              !el.querySelector("main,h1"))
          ) {
            covered++;
            break;
          }
          el = el.parentElement;
        }
      }
    const media = [
      ...document.querySelectorAll("img,svg,canvas,[role=img]"),
    ].flatMap((el, index) => {
      const box = rect(el);
      if (box.width < 24 || box.height < 18 || !hit(el)) return [];
      const label =
        el.getAttribute("alt") ||
        el.getAttribute("aria-label") ||
        el.getAttribute("class") ||
        "";
      const logo =
        /logo|品牌标志/i.test(label) ||
        (!!el.closest("header,nav,[class*=logo i]") && box.width < 320);
      const broken =
        el instanceof HTMLImageElement && (!el.complete || !el.naturalWidth);
      if (!logo && box.width * box.height < 30000) return [];
      const kind = logo
        ? "logo"
        : /dashboard|screenshot|interface|editor|workspace|界面|面板/i.test(
              label,
            ) || el.tagName === "CANVAS"
          ? "product"
          : scrollY < 200
            ? "hero"
            : "feature";
      return [{ kind, box, label: label.slice(0, 120), broken, index }];
    });
    return {
      x: Math.round(scrollX),
      regions: [
        ...main.querySelectorAll<HTMLElement>(
          "pre,figure,canvas,video,img,a,button",
        ),
      ]
        .flatMap((el) => {
          const box = rect(el);
          const control = el.matches("a,button");
          if (
            box.width < (control ? 120 : 240) ||
            box.height < (control ? 36 : 120) ||
            !hit(el) ||
            el.closest("nav,footer,dialog,header")
          )
            return [];
          return [{ box, control }];
        })
        .sort((a, b) => b.box.width * b.box.height - a.box.width * a.box.height)
        .slice(0, 12),
      headlines: [...main.querySelectorAll<HTMLElement>("a[href]")]
        .filter(
          (el) =>
            hit(el) &&
            !el.closest("nav,footer,dialog,[role=dialog]") &&
            el.getBoundingClientRect().top >= 0 &&
            el.getBoundingClientRect().bottom <= innerHeight,
        )
        .sort(
          (a, b) =>
            rect(b).width * rect(b).height - rect(a).width * rect(a).height,
        )
        .map((el) => el.innerText.trim())
        .filter((t) => !t.includes("\n") && t.length >= 14 && t.length <= 84)
        .slice(0, 16),
      actions: [...main.querySelectorAll<HTMLElement>("a,button")]
        .filter(
          (el) => hit(el) && !el.closest("nav,footer,dialog,[role=dialog]"),
        )
        .map((el) => el.innerText.replace(/\s+/g, " ").trim())
        .filter((s) => s.length > 1 && s.length <= 40)
        .slice(0, 20),
      y: Math.round(scrollY),
      width: innerWidth,
      height: innerHeight,
      anchors,
      media,
      covered: covered >= 10,
    };
  });
}
