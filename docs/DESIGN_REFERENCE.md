# Design reference

Reference: https://dansonofbass.github.io/

Source repository: https://github.com/dansonofbass/dansonofbass.github.io

Inspected the served HTML and `styles.css` using an HTTPS download. The CSS contains `.project-card, .skill-card` with `background: rgba(20,20,20,0.1)`, `backdrop-filter: blur(10px)`, a `1px solid rgba(252,252,252,0.5)` border, and 10px radii. Section treatments include `rgba(26,26,26,0.3)`, 5px blur, and a 0.1-alpha border. Later CSS rules change some card backgrounds to 0.2 alpha. LOGISTIKA adapts these glass properties; no portfolio copy, colors, or branding is used. Visual browser comparison with the portfolio was not performed.

The outer form uses **0.50** background alpha, **10px** blur, a **0.35** white border alpha, and **20px** radius. These are centralized in `src/config/design.ts` and applied as CSS variables. No parent opacity reduces text contrast. Inputs and product cards have lightly translucent fills without additional expensive blur layers. Unsupported-backdrop browsers get a more opaque readable fallback.

Layers: fixed photographic images at z-index 0, a stable black 0.55-alpha overlay within that layer, then content at z-index 1. The two image elements animate only opacity; form state and slideshow state live in separate components.

Add approved WebP assets to `public/backgrounds/desktop` and `public/backgrounds/mobile`. Populate the corresponding arrays in `src/config/backgrounds.ts`, in desired order. The arrays contain the three supplied desktop and three supplied mobile WebP assets. Empty configuration renders the specified #080808 fallback. The component supports any number of assets, checks images before transitioning, and preloads only the next available slide. It skips unavailable slides through a bounded scan, rather than continuous requests.

Change `BACKGROUND_SLIDE_INTERVAL` (10000ms), `BACKGROUND_FADE_DURATION` (2000ms), or overlay settings in design.ts; backgrounds.ts can override them. The interval measures transition starts. Reduced motion uses a static first available image; one-image lists use no recurring timer. Hidden tabs stop progression, and becoming visible restarts a safe schedule. Resize selects the mobile list below 768px and retains the previous visible image during loading. The form remains mounted throughout.

Approved logo and rabbit favicon assets are installed. No replacement logo was created. `Logo` is rendered as a contained PNG image; the missing-asset message is removed automatically when the approved file becomes available on a fresh page load. The branding script generated the required ICO and PNG sizes from the supplied rabbit favicon.
