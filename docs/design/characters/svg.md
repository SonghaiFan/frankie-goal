# Editable SVG characters

Vectorized from the approved flat v3 PNG artwork using palette reduction and Potrace curve tracing. These are real solid-fill SVG paths, with no embedded raster, external resources, gradients or scripts. Original proportions and poses are retained; fine details are simplified.

## Files

- `coach-female-flat-v3.svg`: female turnaround, 1536 × 1024.
- `coach-male-flat-v3.svg`: male turnaround, 1536 × 1024.
- `coach-female-front-v3.svg`: female front three-quarter pose, 630 × 1024.
- `coach-male-front-v3.svg`: male front three-quarter pose, 604 × 1024.

Transparent background. Each turnaround has `front`, `side`, and `back` groups, with named fill-color subgroups. Colors can be edited directly in SVG or in a vector editor. They are traced contours, not a rig or semantic body-part layers.

View boundaries are detected in empty vertical gutters rather than fixed thirds. This prevents cutting through arms, clothing, or legs in both grouped turnarounds and single-person exports. The generator asserts that each boundary is empty.

Regenerate with `python3 scripts/vectorize.py` from this directory (requires Potrace). Assets are not yet integrated into the app.
