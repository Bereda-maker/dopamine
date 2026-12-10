/** Local, optimized scene photography used as editorial cover art for prompt templates. */
const SCENES: Record<string, { images: string[]; description: string }> = {
  Mystery: { images: ['neon-city', 'castle-gates', 'city-skyline'], description: 'a moody city or shadowy old-world setting' },
  Arcade: { images: ['arcade', 'neon-city', 'canyon-road'], description: 'a neon-lit arcade or fast-moving street scene' },
  Puzzle: { images: ['castle-gates', 'neon-city', 'canyon-road'], description: 'a winding route through an atmospheric landscape' },
  Adventure: { images: ['canyon-road', 'alpine-night', 'misty-hills'], description: 'an expansive mountain or wilderness route' },
  Party: { images: ['dj-festival', 'neon-city', 'city-skyline'], description: 'a colorful night-time celebration' },
  Cooperation: { images: ['alpine-night', 'misty-hills', 'canyon-road'], description: 'a dramatic mountain landscape' },
  Casual: { images: ['sunrise-mountains', 'misty-hills', 'city-skyline'], description: 'a calm landscape at golden hour' },
  Simulation: { images: ['city-skyline', 'sunrise-mountains', 'canyon-road'], description: 'a real-world city or travel setting' },
  Competition: { images: ['city-skyline', 'canyon-road', 'arcade'], description: 'a high-energy city or racing scene' },
  Strategy: { images: ['castle-gates', 'city-skyline', 'neon-city'], description: 'a layered city or fortified setting' },
};

function stableIndex(seed: string, length: number) {
  let hash = 2166136261;
  for (const char of seed) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return (hash >>> 0) % length;
}

export function templateVisual(template: { id: string; category: string; title: string }) {
  const scene = SCENES[template.category] ?? SCENES.Adventure!;
  const image = scene.images[stableIndex(template.id, scene.images.length)]!;
  return {
    src: `/images/templates/${image}.webp`,
    alt: `${template.title} — ${scene.description}`,
    credit: `Unsplash photo ${image}`,
  };
}
