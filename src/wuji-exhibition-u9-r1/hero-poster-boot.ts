/**
 * Parser-blocking classic script served from /axis-boot.js.
 * `script-src 'self'` allows it, so the live site's current CSP can run it.
 * It only hides the poster off the home premiere, and it runs before the body is parsed.
 */
export const HERO_POSTER_BOOT_SCRIPT =
  '(function(){var raw=location.hash.indexOf("#/")===0?location.hash.slice(1):location.pathname;var path=raw.replace(/\\/$/,"")||"/";var params=new URLSearchParams(location.search);var home=path==="/"||path==="/index.html";var seen=false;try{seen=sessionStorage.getItem("axis.hero.seen.v12")==="1";}catch(e){}var show=home&&params.get("hero")!=="0"&&(params.get("hero")==="1"||!seen);if(!show)document.documentElement.setAttribute("data-axis-home","off");})();';

export const HERO_POSTER_BOOT_TAG = '<script src="/axis-boot.js"></script>';

function posterBackground(base64: string): string {
  return `url("data:image/webp;base64,${base64}")`;
}

/** Render-blocking head markup. Both stills travel with the document so the first paint does not wait on a second image request. */
export function heroPosterHeadMarkup(portraitBase64: string, desktopBase64: string): string {
  return (
    `<style id="axis-boot-poster-style">#axis-boot-poster{position:fixed;inset:0;z-index:100;pointer-events:none;background-color:transparent;background-repeat:no-repeat;background-position:center;background-size:cover;background-image:${posterBackground(desktopBase64)}}@media (max-aspect-ratio:899/1000){#axis-boot-poster{background-image:${posterBackground(portraitBase64)}}}html[data-axis-home=off] #axis-boot-poster{display:none!important}</style>`
  );
}

export const HERO_POSTER_BODY_MARKUP = '<div id="axis-boot-poster" aria-hidden="true"></div>';
