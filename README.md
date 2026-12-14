# Art ∩ Tech

My personal research on the intersection of arts and technology.

Twelve intersections between art and technology. Each one has a drawing, a short explanation, a formula and a reflection. Click a drawing to open it.

## Files

- `index.html`: the structure of the page and the text of each card.
- `style.css`: the look of the page.
- `script.js`: the moving background, the glass effect, the popups and the intro.
- `drawings.js`: all the drawings (SVG), including the doodle of the intro.

No libraries, and nothing is loaded from other websites. Keep the four files in the same folder.

## Notes

- The moving background is a WebGL shader. The glass effect on the drawings is drawn by the same shader.
- The intro shows on the first visit only. Add `?intro` to the address to see it again, or `?nointro` to skip it.
