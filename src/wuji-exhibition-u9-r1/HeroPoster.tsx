const PORTRAIT_POSTER = "/hero/premiere-portrait.webp";
const DESKTOP_POSTER = "/hero/premiere-desktop.webp";

/** Full-bleed still of the premiere camera. Portrait and desktop are separate shots so only one downloads. */
export default function HeroPoster() {
  return (
    <picture className="cd-hero-poster">
      <source
        media="(max-aspect-ratio: 899/1000)"
        srcSet={PORTRAIT_POSTER}
        type="image/webp"
      />
      <img src={DESKTOP_POSTER} alt="" fetchPriority="high" decoding="async" />
    </picture>
  );
}
