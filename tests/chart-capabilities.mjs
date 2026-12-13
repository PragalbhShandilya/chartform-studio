// Compare the AI capability catalogue with what generation, planning and the response schema actually permit.
import assert from 'node:assert/strict';
import {generateChart} from '../scripts/chart-ai.mjs';

const chart = {
  title: 'Units sold', subtitle: '', type: 'bar',
  headers: ['Quarter', 'Units'], rows: [['Q1', 24], ['Q2', 31]],
  color: '#849cff', background: '#000000', grid: true, legend: true, motion: 'none',
};
const requests = [];
await generateChart({prompt: 'Make bars wider and axis labels larger', chart}, {
  key: 'test-only',
  fetcher: async (_url, options) => {
    const request = JSON.parse(options.body);
    requests.push(request);
    const result = request.text.format.name === 'chartform_request_plan'
      ? {steps: [{description: 'Increase bar width and label size.', check: 'manual', field: '', blockId: '', expected: null, category: '', series: ''}]}
      : {message: 'I widened the bars and enlarged the axis labels.', chart: null, dataOrigin: 'provided', currentDataUse: 'unchanged',
          appearanceEdits: [{blockId: '', field: 'barWidth', value: 0.75}, {blockId: '', field: 'axisLabelSize', value: 20}]};
    return Response.json({status: 'completed', output: [{content: [{type: 'output_text', text: JSON.stringify(result)}]}]});
  },
});
assert.equal(requests.length, 2);
const [plan, generation] = requests;
assert.equal(plan.text.format.name, 'chartform_request_plan');
const properties = generation.text.format.schema.properties;
const chartProperties = properties.chart.anyOf[1].properties;
const infographic = chartProperties.infographic.anyOf[1].properties;
const block = infographic.blocks.items.properties;
const overlay = properties.overlayEdits.items.properties;
const capabilityLines = generation.instructions.split('\n').slice(0, 10);
assert.deepEqual(plan.instructions.split('\n').slice(0, 10), capabilityLines);
assert.deepEqual(capabilityLines[1].match(/\b\w+(?= \()/g), chartProperties.type.enum);
assert.deepEqual(capabilityLines[2].match(/\b\w+(?= \()/g), block.kind.enum);
assert.equal(capabilityLines[3].match(/Metric operations: (.*?)\./)[1], block.operation.enum.join(', '));
assert.equal(capabilityLines[4].match(/Allowed fields: (.*?)\./)[1], properties.appearanceEdits.items.properties.field.enum.join(', '));
assert.equal(capabilityLines[6].match(/Allowed types: (.*?)\./)[1], overlay.type.enum.join(', '));
assert.equal(capabilityLines[6].match(/Allowed line styles: (.*?)\./)[1], overlay.lineStyle.enum.join(', '));
assert.match(capabilityLines[1], /histogram \(frequency distribution of raw observations/);
assert.match(capabilityLines[1], /bubble \(numeric X categories followed by numeric Y and positive Size series\)/);
assert.match(capabilityLines[1], /candlestick \(ordered Date categories and four numeric series in Open, High, Low, Close order\)/);
assert.match(capabilityLines[7], /Other supplied slides are read-only/);
assert.match(capabilityLines[8], /bounded rows from explicitly referenced uploaded CSV or Excel tables and combine them with verified public data/);
assert.match(capabilityLines[9], /Studio-only controls include the full PowerPoint-style freeform shape library/);
assert.match(capabilityLines[9], /AI response itself cannot .* export files/);
console.log('AI capability catalog checks passed for generation, planning, schema allowlists, and Studio-only controls.');
