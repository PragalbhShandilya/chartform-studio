// Check the design rules supplied to the model when it chooses chart and infographic layouts.
import assert from 'node:assert/strict';
import { chartDesignInstructions } from '../scripts/chart-design-guide.mjs';

assert.equal(typeof chartDesignInstructions, 'string');
assert.match(chartDesignInstructions, /charts and infographics/);
assert.match(chartDesignInstructions, /retain the existing background and brand styling/);
assert.match(chartDesignInstructions, /"make it professional".+"clean this up,/);
assert.match(chartDesignInstructions, /categorical hues.+unordered groups/);
assert.match(chartDesignInstructions, /sequential ramp.+low-to-high magnitude/);
assert.match(chartDesignInstructions, /diverging scale.+meaningful midpoint/);
assert.match(chartDesignInstructions, /Light boardroom.+#FFFFFF.+#1D4ED8/);
assert.match(chartDesignInstructions, /Dark screen.+#0F172A.+#7DD3FC/);
assert.match(chartDesignInstructions, /cost reduction can be favorable even when its signed change is negative/);
assert.match(chartDesignInstructions, /neutral colors for raw high\/low.+preferred direction is unknown/);
assert.match(chartDesignInstructions, /zero baseline for bars/);
assert.match(chartDesignInstructions, /parts of a known whole/);
assert.match(chartDesignInstructions, /4\.5:1 contrast/);
assert.match(chartDesignInstructions, /Avoid using color as the only cue/);
assert.match(chartDesignInstructions, /Check contrast for the actual foreground and background pairs/);

console.log('Chart and infographic design guidance checks passed.');
