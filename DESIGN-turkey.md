# Turkey design

| Approach | Detail | Estimated download | CPU per frame | Animation |
|---|---|---|---|---|
| Hand-drawn pixel layers with baked shading | Full control over individual feathers and highlights | 4–8 KB gzipped for six poses | One cached canvas draw during walking | Each pose needs hand edits. Separate layers can share the fan and body. |
| Layered shapes rasterized with Bayer thresholds | Rounded feather tips, banding, a layered wing, and a clear head and wattle | About 2–3 KB gzipped for the shape code | One cached canvas draw during walking. Rasterization runs once in idle jobs. | The poses share the same shapes. Joint positions control the steps and the peck. |
| Sprite sheet generated at build time | The same detail as the source art | About 3–6 KB for six indexed frames and a decoder | One cached canvas draw during walking | The poses are easy to distribute. Editing them requires regenerating the sheet. |

Use layered shapes. A 76 × 64 grid gives the feather bands and eye room to read at 2 CSS pixels per sprite pixel on a phone and 3 on a desktop. The sprite uses the site's Bayer thresholds with a 4 × 4 matrix and a fixed palette of warm feather tones, slate, coral, gold, and site neutrals.

Rasterize four walk poses and two peck poses in small bands after load. Cache the finished poses and mirror them on the canvas. On a click, freeze the current pose and move 2 × 2 pixel cells until the spring pulls them home. Keep the four click effects. The comparison page uses the saved ASCII frame and the site's sprite renderer.
