'use strict';
// Private dedicated Worker prototype, not mounted or published by this stage.
// Import the same arithmetic and formula-reference implementations used by Node.
importScripts('./aggregate-arithmetic.js?v=7d5b20683b20', './metric-formulas.js?v=2be277c1dce4', './metric-dependencies.js?v=f082a5dd8665');
// These two handlers expose only primitive strings through the receiver. The
// caller must privately own this Worker and verify fresh authoritative scope.
self.onmessage = event => self.postMessage(MetricDependencyWorker(event.data));
self.onmessageerror = () => self.postMessage(MetricDependencyWorker(undefined));
