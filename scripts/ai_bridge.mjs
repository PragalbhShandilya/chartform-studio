// Python starts this Node process to reuse the hosted generation logic. Keep standard output reserved for messages the parent can parse.
import { text } from 'node:stream/consumers';
import { generateChart } from './chart-ai.mjs';

// The preview server reads one JSON event per line. Keep stdout free of logs.
function emit(event, data, status) {
  process.stdout.write(JSON.stringify({ event, data, status }) + '\n');
}

try {
  const payload = JSON.parse(await text(process.stdin));
  const result = await generateChart(payload, {
    key: process.env.OPENAI_API_KEY,
    model: process.env.OPENAI_MODEL || 'gpt-6-luna',
    ...(payload?.stream === true && { onProgress: data => emit('progress', data) }),
  });
  emit('done', result);
} catch (error) {
  const timedOut = error.name === 'TimeoutError';
  emit('error', {
    error: timedOut ? 'AI timed out. Try again.' : error.message,
  }, timedOut ? 504 : error.status || 400);
}
