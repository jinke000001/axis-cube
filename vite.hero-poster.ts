import { readFileSync } from "node:fs";
import type { Plugin } from "vite";
import {
  HERO_POSTER_BODY_MARKUP,
  HERO_POSTER_BOOT_TAG,
  heroPosterHeadMarkup,
} from "./src/wuji-exhibition-u9-r1/hero-poster-boot.ts";

/** Injects the premiere still into the document so the first paint is the poster, not a black box waiting on another request. */
export function heroPosterHtmlPlugin(): Plugin {
  return {
    name: "axis-hero-poster-html",
    transformIndexHtml: {
      order: "pre",
      handler(html) {
        if (html.includes('id="axis-boot-poster"')) return html;
        const portrait = readFileSync("public/hero/premiere-portrait.webp").toString("base64");
        const desktop = readFileSync("public/hero/premiere-desktop.webp").toString("base64");
        const withBoot = html.replace('<meta charset="UTF-8"/>', `<meta charset="UTF-8"/>${HERO_POSTER_BOOT_TAG}`);
        const withHead = withBoot.replace("</head>", `${heroPosterHeadMarkup(portrait, desktop)}</head>`);
        return withHead.replace("<body>", `<body>${HERO_POSTER_BODY_MARKUP}`);
      },
    },
  };
}
