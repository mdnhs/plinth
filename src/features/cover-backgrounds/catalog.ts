// Auto-generated metadata catalog for all 64 React Bits cover backgrounds (S 133:312).

export type CoverBgCategory =
  | "lines-waves"
  | "light-rays"
  | "particles"
  | "grids"
  | "liquid"
  | "retro";

export type CoverBgCategoryMeta = {
  id: CoverBgCategory | "all";
  label: string;
  count: number;
};

export type CoverBgItem = {
  slug: string;
  name: string;
  category: CoverBgCategory;
  categoryTag: string;
  interactive: boolean;
  description: string;
};

export const COVER_BG_CATEGORIES: readonly CoverBgCategoryMeta[] = [
  { id: "all", label: "All", count: 64 },
  { id: "lines-waves", label: "Lines & waves", count: 16 },
  { id: "light-rays", label: "Light & rays", count: 16 },
  { id: "particles", label: "Particles", count: 8 },
  { id: "grids", label: "Grids", count: 7 },
  { id: "liquid", label: "Liquid", count: 10 },
  { id: "retro", label: "Retro", count: 7 },
] as const;

export const COVER_BACKGROUNDS: readonly CoverBgItem[] = [
  {
    "slug": "PatternWaves",
    "name": "Pattern Waves",
    "category": "lines-waves",
    "categoryTag": "Lines & waves",
    "interactive": false,
    "description": "A lit halftone surface of dots, lines or glyphs that moves like draped silk."
  },
  {
    "slug": "Aurora",
    "name": "Aurora",
    "category": "light-rays",
    "categoryTag": "Light & rays",
    "interactive": false,
    "description": "A soft, calm aurora that flows across the top of the page and drifts toward the cursor."
  },
  {
    "slug": "Silk",
    "name": "Silk",
    "category": "lines-waves",
    "categoryTag": "Lines & waves",
    "interactive": false,
    "description": "Flowing satin folds with glossy highlights that turn toward the cursor and ripple on click."
  },
  {
    "slug": "LightRays",
    "name": "Light Rays",
    "category": "light-rays",
    "categoryTag": "Light & rays",
    "interactive": false,
    "description": "Volumetric light rays from any edge, with source glow and haze. The cursor steers the beam and casts a shadow."
  },
  {
    "slug": "DotGrid",
    "name": "Dot Grid",
    "category": "particles",
    "categoryTag": "Particles & dots",
    "interactive": true,
    "description": "A springy dot grid that the cursor flicks and drags through like jelly, with click shockwaves."
  },
  {
    "slug": "GradientWaves",
    "name": "Gradient Waves",
    "category": "lines-waves",
    "categoryTag": "Lines & waves",
    "interactive": false,
    "description": "Lit satin waves rolling in from a hazy horizon, with a light that follows the cursor and swells on click."
  },
  {
    "slug": "Particles",
    "name": "Particles",
    "category": "particles",
    "categoryTag": "Particles & dots",
    "interactive": true,
    "description": "A drifting 3D field of particles with glow, twinkle, constellation lines and cursor interaction."
  },
  {
    "slug": "LiquidEther",
    "name": "Liquid Ether",
    "category": "liquid",
    "categoryTag": "Liquid & color",
    "interactive": true,
    "description": "A glowing liquid that swirls under the cursor, colored by how fast it flows."
  },
  {
    "slug": "GridScan",
    "name": "Grid Scan",
    "category": "grids",
    "categoryTag": "Grids & tiles",
    "interactive": false,
    "description": "A 3D grid room swept by a scanning light that follows your view."
  },
  {
    "slug": "Threads",
    "name": "Threads",
    "category": "lines-waves",
    "categoryTag": "Lines & waves",
    "interactive": true,
    "description": "Flowing threads that fray apart and part around the cursor, from fine silk to contour lines."
  },
  {
    "slug": "SoftAurora",
    "name": "Soft Aurora",
    "category": "light-rays",
    "categoryTag": "Light & rays",
    "interactive": false,
    "description": "Soft aurora borealis shader with 3D Perlin noise and cosine gradient palettes."
  },
  {
    "slug": "FaultyTerminal",
    "name": "Faulty Terminal",
    "category": "retro",
    "categoryTag": "Retro & glitch",
    "interactive": true,
    "description": "A flickering CRT terminal of glowing glyphs, with phosphor trails under the cursor and glitches on click."
  },
  {
    "slug": "Iridescence",
    "name": "Iridescence",
    "category": "liquid",
    "categoryTag": "Liquid & color",
    "interactive": false,
    "description": "Liquid iridescent surface with shifting folds that you can stir with the cursor."
  },
  {
    "slug": "Galaxy",
    "name": "Galaxy",
    "category": "particles",
    "categoryTag": "Particles & dots",
    "interactive": true,
    "description": "Endless flight through a twinkling starfield with warp jumps, cursor repulsion and star palettes."
  },
  {
    "slug": "Beams",
    "name": "Beams",
    "category": "light-rays",
    "categoryTag": "Light & rays",
    "interactive": false,
    "description": "Glossy ribbons that ripple in the dark and catch the light, which follows your cursor."
  },
  {
    "slug": "RippleGrid",
    "name": "Ripple Grid",
    "category": "grids",
    "categoryTag": "Grids & tiles",
    "interactive": true,
    "description": "A crisp grid that ripples like water, bending and lighting up as waves pass through it."
  },
  {
    "slug": "FluxLines",
    "name": "Flux Lines",
    "category": "lines-waves",
    "categoryTag": "Lines & waves",
    "interactive": true,
    "description": "Glowing flux lines tracing a churning magnetic fluid. The cursor magnet reveals and curls them."
  },
  {
    "slug": "MicroSlats",
    "name": "Micro Slats",
    "category": "lines-waves",
    "categoryTag": "Lines & waves",
    "interactive": false,
    "description": "A wall of tiny slats that becomes a rolling sea in perspective, with glinting crests."
  },
  {
    "slug": "ShapeWaves",
    "name": "Shape Waves",
    "category": "lines-waves",
    "categoryTag": "Lines & waves",
    "interactive": false,
    "description": "A field of triangles, circles and squares that brighten and grow along rolling waves."
  },
  {
    "slug": "WebThreads",
    "name": "Web Threads",
    "category": "lines-waves",
    "categoryTag": "Lines & waves",
    "interactive": false,
    "description": "Glowing threads woven through luminous pinch points that light up under the cursor and carry light on click."
  },
  {
    "slug": "Topography",
    "name": "Topography",
    "category": "lines-waves",
    "categoryTag": "Lines & waves",
    "interactive": false,
    "description": "A 3D landscape drawn in glowing contour lines that rises under the cursor, with light pulses on click."
  },
  {
    "slug": "SlicedWaves",
    "name": "Sliced Waves",
    "category": "lines-waves",
    "categoryTag": "Lines & waves",
    "interactive": false,
    "description": "Waves of colored light sliced into glowing bars, seen in depth with a focus that follows the cursor."
  },
  {
    "slug": "FloatingLines",
    "name": "Floating Lines",
    "category": "lines-waves",
    "categoryTag": "Lines & waves",
    "interactive": true,
    "description": "Ribbons of fine glowing lines that drift in waves, part around the cursor and curl when clicked."
  },
  {
    "slug": "LineWaves",
    "name": "Line Waves",
    "category": "lines-waves",
    "categoryTag": "Lines & waves",
    "interactive": false,
    "description": "Fine lines that flow in silky waves while a band of light drifts through them."
  },
  {
    "slug": "PlasmaWave",
    "name": "Plasma Wave",
    "category": "lines-waves",
    "categoryTag": "Lines & waves",
    "interactive": false,
    "description": "Two ribbons of plasma curling through each other, with soft glow and white-hot cores."
  },
  {
    "slug": "Waves",
    "name": "Waves",
    "category": "lines-waves",
    "categoryTag": "Lines & waves",
    "interactive": true,
    "description": "Dense flowing lines that sway like silk, bend around the cursor and spring back into place."
  },
  {
    "slug": "MagnetLines",
    "name": "Magnet Lines",
    "category": "lines-waves",
    "categoryTag": "Lines & waves",
    "interactive": true,
    "description": "A field of magnetic lines that swing toward the cursor, ripple outward and spin with every click."
  },
  {
    "slug": "GhostFibers",
    "name": "Ghost Fibers",
    "category": "lines-waves",
    "categoryTag": "Lines & waves",
    "interactive": false,
    "description": "Layered ribbons of fine glowing fibers that twist, fold and drift through soft depth of field."
  },
  {
    "slug": "LightTunnel",
    "name": "Light Tunnel",
    "category": "light-rays",
    "categoryTag": "Light & rays",
    "interactive": false,
    "description": "A swirling fibre-optic tunnel where comets of light race into depth, steered by the cursor."
  },
  {
    "slug": "Lightfall",
    "name": "Lightfall",
    "category": "light-rays",
    "categoryTag": "Light & rays",
    "interactive": false,
    "description": "Streaks of light falling down a curved tunnel, bending around the cursor and stretching into warp trails on hold."
  },
  {
    "slug": "Prism",
    "name": "Prism",
    "category": "light-rays",
    "categoryTag": "Light & rays",
    "interactive": false,
    "description": "Rotating prism of glowing spectral light with configurable shape, colors and motion."
  },
  {
    "slug": "DarkVeil",
    "name": "Dark Veil",
    "category": "light-rays",
    "categoryTag": "Light & rays",
    "interactive": false,
    "description": "A silky veil of light that drifts in the dark and bends around the cursor."
  },
  {
    "slug": "LightPillar",
    "name": "Light Pillar",
    "category": "light-rays",
    "categoryTag": "Light & rays",
    "interactive": false,
    "description": "A swirling pillar of light that ignites on load, leans toward the cursor and surges on click."
  },
  {
    "slug": "SideRays",
    "name": "Side Rays",
    "category": "light-rays",
    "categoryTag": "Light & rays",
    "interactive": false,
    "description": "Shafts of light that fan in from a corner or side, shimmer slowly and lean toward the cursor."
  },
  {
    "slug": "PrismaticBurst",
    "name": "Prismatic Burst",
    "category": "light-rays",
    "categoryTag": "Light & rays",
    "interactive": false,
    "description": "A burst of prismatic light rays that leans toward the cursor and sends a wave of light outward on click."
  },
  {
    "slug": "GradientBlinds",
    "name": "Gradient Blinds",
    "category": "light-rays",
    "categoryTag": "Light & rays",
    "interactive": false,
    "description": "Satin gradient blinds lit by a spotlight that follows the cursor, swaying and turning toward the light."
  },
  {
    "slug": "Hyperspeed",
    "name": "Hyperspeed",
    "category": "light-rays",
    "categoryTag": "Light & rays",
    "interactive": true,
    "description": "Night highway of glowing light trails on a winding road that warps into hyperspace while you hold."
  },
  {
    "slug": "Lightning",
    "name": "Lightning",
    "category": "light-rays",
    "categoryTag": "Light & rays",
    "interactive": false,
    "description": "Crackling, branching lightning that bends toward the cursor and strikes wherever you click."
  },
  {
    "slug": "Orb",
    "name": "Orb",
    "category": "light-rays",
    "categoryTag": "Light & rays",
    "interactive": true,
    "description": "A glowing ring of swirling color that breathes, trails an orbiting light and reaches toward the cursor."
  },
  {
    "slug": "MagicRings",
    "name": "Magic Rings",
    "category": "light-rays",
    "categoryTag": "Light & rays",
    "interactive": false,
    "description": "Glowing rings that pulse outward in a wave, swell toward the cursor and flare on click."
  },
  {
    "slug": "Antigravity",
    "name": "Antigravity",
    "category": "particles",
    "categoryTag": "Particles & dots",
    "interactive": false,
    "description": "A field of particles that lifts into a glowing ring around the cursor and bursts outward on click."
  },
  {
    "slug": "PixelSnow",
    "name": "Pixel Snow",
    "category": "particles",
    "categoryTag": "Particles & dots",
    "interactive": false,
    "description": "Pixel-art snowflakes drifting down in layers of depth, brushed aside by the cursor."
  },
  {
    "slug": "DotField",
    "name": "Dot Field",
    "category": "particles",
    "categoryTag": "Particles & dots",
    "interactive": true,
    "description": "A gradient dot field seen through a lens that follows the cursor, magnifying, pinching or swirling the dots."
  },
  {
    "slug": "Ballpit",
    "name": "Ballpit",
    "category": "particles",
    "categoryTag": "Particles & dots",
    "interactive": true,
    "description": "A soft-lit pit of physics balls you can shove with the cursor, grab, throw and blast apart."
  },
  {
    "slug": "PixelBlast",
    "name": "Pixel Blast",
    "category": "particles",
    "categoryTag": "Particles & dots",
    "interactive": true,
    "description": "Dithered pixel clouds that drift, shimmer and light up under the cursor, with ripples, shapes and a perspective floor."
  },
  {
    "slug": "HoloMosaic",
    "name": "Holo Mosaic",
    "category": "grids",
    "categoryTag": "Grids & tiles",
    "interactive": false,
    "description": "Holographic tiles that split light into sweeping color as it moves, with glitter, a flip-in intro and click waves."
  },
  {
    "slug": "AcidSquares",
    "name": "Acid Squares",
    "category": "grids",
    "categoryTag": "Grids & tiles",
    "interactive": false,
    "description": "A rolling field of glossy squares that ripples under two drifting colored lights."
  },
  {
    "slug": "GridDistortion",
    "name": "Grid Distortion",
    "category": "grids",
    "categoryTag": "Grids & tiles",
    "interactive": true,
    "description": "Image background that breaks into a grid of blocks under the cursor and settles back into place."
  },
  {
    "slug": "GridMotion",
    "name": "Grid Motion",
    "category": "grids",
    "categoryTag": "Grids & tiles",
    "interactive": true,
    "description": "A tilted wall of drifting tiles that slides with the pointer and lights up where it rests."
  },
  {
    "slug": "ShapeGrid",
    "name": "Shape Grid",
    "category": "grids",
    "categoryTag": "Grids & tiles",
    "interactive": false,
    "description": "A drifting grid of shapes that lights up under the cursor, with perspective tilt and rainbow trails."
  },
  {
    "slug": "Ferrofluid",
    "name": "Ferrofluid",
    "category": "liquid",
    "categoryTag": "Liquid & color",
    "interactive": true,
    "description": "A glossy sea of magnetic fluid where swells of spikes roll in and the cursor raises a crown."
  },
  {
    "slug": "MoltenMetal",
    "name": "Molten Metal",
    "category": "liquid",
    "categoryTag": "Liquid & color",
    "interactive": false,
    "description": "Swirling caustic filaments with white-hot cores that heat up under the cursor and flare on click."
  },
  {
    "slug": "ColorBends",
    "name": "Color Bends",
    "category": "liquid",
    "categoryTag": "Liquid & color",
    "interactive": false,
    "description": "Vibrant color bends with smooth flowing animation."
  },
  {
    "slug": "Plasma",
    "name": "Plasma",
    "category": "liquid",
    "categoryTag": "Liquid & color",
    "interactive": false,
    "description": "Folds of satin light twisting slowly through the dark, turning to follow the cursor."
  },
  {
    "slug": "Grainient",
    "name": "Grainient",
    "category": "liquid",
    "categoryTag": "Liquid & color",
    "interactive": false,
    "description": "Flowing grainy gradients you can stir with the cursor."
  },
  {
    "slug": "LiquidChrome",
    "name": "Liquid Chrome",
    "category": "liquid",
    "categoryTag": "Liquid & color",
    "interactive": false,
    "description": "Soft ribbons of liquid chrome that swirl through a dark pool, ripple under the cursor and catch the light as it moves."
  },
  {
    "slug": "Balatro",
    "name": "Balatro",
    "category": "liquid",
    "categoryTag": "Liquid & color",
    "interactive": true,
    "description": "The swirling Balatro paint shader, with crisp pixels, a cursor that stirs the paint and click whirlpools."
  },
  {
    "slug": "AeroShards",
    "name": "Aero Shards",
    "category": "liquid",
    "categoryTag": "Liquid & color",
    "interactive": false,
    "description": "Silk ribbons of thick glass shards streaming on layered depths among survey markers, catching light along their edges."
  },
  {
    "slug": "GradientASCII",
    "name": "Gradient ASCII",
    "category": "retro",
    "categoryTag": "Retro & glitch",
    "interactive": false,
    "description": "Soft gradient glows drawn in ASCII characters that scramble under the cursor."
  },
  {
    "slug": "CRTWarp",
    "name": "CRT Warp",
    "category": "retro",
    "categoryTag": "Retro & glitch",
    "interactive": false,
    "description": "A blocky plasma glowing on a curved CRT, with real scanlines, a phosphor mask, afterglow and a power-on intro."
  },
  {
    "slug": "Scanner",
    "name": "Scanner",
    "category": "retro",
    "categoryTag": "Retro & glitch",
    "interactive": false,
    "description": "Glowing interference lines swept by a scan beam, with a CRT finish, cursor lensing and click pings."
  },
  {
    "slug": "Radar",
    "name": "Radar",
    "category": "retro",
    "categoryTag": "Retro & glitch",
    "interactive": false,
    "description": "A radar scope whose sweep leaves a phosphor afterglow and picks up moving contacts."
  },
  {
    "slug": "Dither",
    "name": "Dither",
    "category": "retro",
    "categoryTag": "Retro & glitch",
    "interactive": false,
    "description": "Retro dithered waves with Bayer, halftone, line and noise patterns, palettes and cursor trails."
  },
  {
    "slug": "LetterGlitch",
    "name": "Letter Glitch",
    "category": "retro",
    "categoryTag": "Retro & glitch",
    "interactive": false,
    "description": "A calm field of letters that flicker, scramble and glitch in color, stirred by the cursor and torn by clicks."
  }
] as const;

export const coverBackgroundSlugs = COVER_BACKGROUNDS.map((item) => item.slug) as [
  string,
  ...string[],
];

export const COVER_BG_BY_SLUG = new Map<string, CoverBgItem>(
  COVER_BACKGROUNDS.map((item) => [item.slug, item]),
);
