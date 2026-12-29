/** Compare first-choice accuracy on synthetic histories only. No app storage or network. */
import { createServer } from 'vite';
process.env.TZ = 'America/Los_Angeles';

const server = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  appType: 'custom',
  optimizeDeps: { noDiscovery: true },
});
try {
  const { rankedPicks } = await server.ssrLoadModule('/src/lib/picks.ts');
  const { findDrink } = await server.ssrLoadModule('/src/metrics/caffeine/drinks.ts');
  const results = [];
  for (const routine of ['predictable', 'shifts', 'inconsistent', 'adjusted']) {
    let seed = Number(process.argv[2] ?? 79);
    const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    let promoted = 0,
      frequency = 0,
      ranked = 0,
      count = 0;
    for (let trial = 0; trial < 10; trial++) {
      const history = [];
      for (let day = 1; day <= 45; day++) {
        for (const hour of [8, 11, 16]) {
          const startAt = +new Date(2026, 2, day, hour, Math.floor(60 * rand()) - 30);
          const afternoon = hour === 16;
          let id = afternoon ? 'green-tea' : 'espresso';
          if (routine === 'shifts' && day > 28 && afternoon) id = 'matcha';
          if (routine === 'inconsistent') {
            id = ['matcha', 'espresso', 'espresso', 'drip-coffee', 'black-tea'][Math.floor(rand() * 5)];
          }
          const item = findDrink(id);
          const value = routine === 'adjusted' && afternoon ? item.mg / 2 : item.mg;
          // Make each prediction before exposing that event. Score the exact amount as well as the item.
          if (day > 15) {
            const result = rankedPicks(history, [], startAt, 240);
            if (result.personalized) promoted++;
            if (result.picks[0]?.id === id && result.picks[0].mg === value) ranked++;
            if (result.favorites[0]?.id === id && result.favorites[0].mg === value) frequency++;
            count++;
          }
          history.push({
            id: String(startAt),
            startAt,
            metric: 'caffeine',
            value,
            createdAt: startAt,
            updatedAt: startAt,
            tz: process.env.TZ,
            data: { v: 1, label: item.label, drinkId: id },
          });
        }
      }
    }
    results.push({ routine, ranked, frequency, promoted, count });
  }
  console.table(results);
} finally {
  await server.close();
}
