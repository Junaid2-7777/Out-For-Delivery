// Times candidate models on a realistic review request. Usage: node --env-file=.env.local tools/bench-ai.mjs [runs]
const key = process.env.ADAPTION_API_KEY;
if (!key) { console.error('ADAPTION_API_KEY is empty in .env.local'); process.exit(1); }
const runs = Number(process.argv[2] ?? 3);
const base = 'https://api.prod.adaptionlabs.ai/api/v1';
const models = ['qwen4-35b-a3b', 'gemma-4-26b-a4b-it', 'glm-5.3-flash', 'deepseek-v4.1-flash-1017', 'gemma-4-31b-it', 'nemotron-SEA-LION-v4.8-120b-a12b'];
const schema = { type: 'object', additionalProperties: false, required: ['great', 'okay', 'bad'], properties: { great: { type: 'string' }, okay: { type: 'string' }, bad: { type: 'string' } } };
const messages = [
  { role: 'system', content: 'You write one-line customer reviews for a fictional Indian quick-delivery app called Sijjy. Funny because they are specific and ordinary. Max 80 characters each. Return JSON with keys great, okay, bad.' },
  { role: 'user', content: 'Customer: Anjali, 3rd floor. Dish: Chocolate truffle cake. Note: It is a surprise, do not ring the bell. The rider was bitten once by dogs and drifted a lot.' },
];
const list = await fetch(`${base}/models`, { headers: { Authorization: `Bearer ${key}` } });
console.log('models endpoint', list.status, (await list.text()).slice(0, 300));
for (const model of models) {
  for (const effort of ['none', 'minimal', undefined]) {
    const times = []; let last = '', err = '';
    for (let i = 0; i < runs; i++) {
      const t = performance.now();
      try {
        const res = await fetch(`${base}/chat/completions`, {
          method: 'POST', signal: AbortSignal.timeout(20000),
          headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ model, messages, temperature: 0.9, max_completion_tokens: 300, ...(effort ? { reasoning_effort: effort } : {}), response_format: { type: 'json_schema', json_schema: { name: 'r', strict: true, schema } } }),
        });
        const body = await res.text();
        if (!res.ok) { err = `${res.status} ${body.slice(0, 160)}`; break; }
        const j = JSON.parse(body);
        times.push(Math.round(performance.now() - t));
        last = `${j.choices[0].finish_reason} tok=${j.usage?.completion_tokens} rsn=${j.usage?.completion_tokens_details?.reasoning_tokens} ${j.choices[0].message.content}`;
      } catch (e) { err = String(e).slice(0, 120); break; }
    }
    console.log(`${model} [${effort ?? 'default'}] ${times.join(' ')} ${err}\n   ${last?.replace(/\s+/g, ' ').slice(0, 330)}`);
    if (times.length && effort === 'none') break;
  }
}
