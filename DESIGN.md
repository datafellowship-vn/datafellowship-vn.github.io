# Data Fellowship Vietnam

## Design direction

Create a warm pixel-art identity inspired by the lakeside workshop illustration. The website should evoke a collaborative, approachable engineering community through pixel typography, crisp geometric shapes, and a limited palette.

Use warm ivory, layered bamboo greens, and a restrained red accent for the illustrated hero.

## Color and themes

| Color role | Light | Dark |
| --- | --- | --- |
| Background | `#F3F0E4` | `#1B1D23` |
| Surface | `#F5E3C4` | `#21242B` |
| Raised surface | `#FFF9EE` | `#292C34` |
| Text | `#1D202C` | `#F0E6D6` |
| Muted text | `#3C455E` | `#BEBAB0` |
| Border | `#3C455E` | `#777D85` |
| Accent | `#254E4B` | `#C1D0A8` |
| Accent text | `#F3F0E4` | `#171B26` |
| Highlight | `#F1C649` | `#F0C86A` |
| Highlight text | `#1D202C` | `#171B26` |
| Shadow | `#1D202C` | `#0B0E17` |

Transition the illustration and interface colors together over 450 ms when the theme changes. Respect reduced-motion preferences.

Follow the visitor's preferred color scheme by default. Let visitors switch between light and dark themes and remember their selection.

## Typography and components

- Use **Handjet** for the hero title and tagline, **Hanken Grotesk** for body text, and **JetBrains Mono** for the theme control and code.
- Use crisp, square shapes, two-pixel outlines, solid offset shadows, and small geometric pixel icons.
- Keep whitespace generous, text readable, and clickable targets at least 44 px high.
- Use clearly distinguishable focus and hover states.

## Homepage

Use one full-viewport hero with a centered Handjet title that wraps to fit.

```text
Data Fellowship
Vietnam.
```

Place the tagline **Cùng học, cùng làm, cùng tiến bộ.** underneath.

Extend the interactive illustration across the hero, keeping the bamboo in proportion. Set the copy in a clear opening in the sky, with drifting particles behind it and the grove rising from the bottom. On wide screens, continue the grove and the ants’ routes to both edges of the hero. Nearby stalks sway as the pointer passes through any part of the grove.

On phones, let unevenly spaced bamboo rise toward the tagline, with more joints and leaf clusters on the tallest stalks. Use fewer ants, fireflies, and graph points on smaller screens.

Draw a dense pixel-art grove in layers, leaving a clearing for the shadows and small data blocks. The blocks head right, weaving and changing pace independently, then re-enter from the left. Above the clearing, particles drift on their own and briefly form a sparse graph near the pointer. Use moss-green ink squares and charcoal lines in light mode, and amber fireflies and muted green lines in dark mode. On the ground, blocks reveal their format labels as they pass the pointer. Tap or keyboard activation holds the blocks still for inspection. While a label is open, the graph recedes. Reduced motion keeps the blocks and particles still and shows a still graph on activation.

Position the fellowship pixel logo in the upper-left corner and the light/dark control in the upper-right corner. Use the matching light and dark logo designs for both the visible logo and browser favicon.

## Social sharing design

Use a 1200 × 630 still of the homepage bamboo grove, with the pixel logo in the upper-left corner and the Vietnamese flag over the canopy. Center the title and muted green tagline in the open sky.

> Cùng học. Cùng làm. Cùng tiến bộ.
