import { STARS, TUNE } from '../src/sim/defs.ts';
import { allStars, playRun } from './bot.ts';
for (const a of (process.env.T || '').split(',').filter(Boolean)) { const [k, v] = a.split('='); (TUNE as any)[k] = +v; }
const only = process.env.ROW;
const N = +(process.argv[2] || 24);
if (process.argv[3]) playRun(+process.argv[3], +(process.argv[4] || 0.6), process.argv[5] ? allStars() : {}, 'cinder', 0, true);
else {
  const row = (name: string, skill: number, stars: any, breed: any = 'cinder', dread = 0) => {
    if (only && only !== name) return;
    const rs = Array.from({ length: N }, (_, i) => playRun(i * 97 + 11, skill, stars, breed, dread));
    const days = rs.map(x => x.day).sort((a, b) => a - b), to = rs.filter(x => x.hist.some(h => h.startsWith('TIMEOUT'))).length;
    console.log(name.padEnd(26), 'win', (rs.filter(x => x.won).length / N * 100).toFixed(0).padStart(3) + '%', 'median day', days[N >> 1], 'range', days[0], '-', days[N - 1], 'embers', Math.round(rs.reduce((s, x) => s + x.embers, 0) / N), 'battle min', (rs.reduce((s, x) => s + x.time, 0) / N / 60).toFixed(1), 'by dragon', (rs.reduce((s, x) => s + x.g.stats.byDragon / x.g.stats.kills, 0) / N * 100).toFixed(0) + '%', to ? 'TIMEOUTS ' + to : '');
  };
  row('novice, no stars', 0.2, {}); row('average, no stars', 0.55, {}); row('skilled, no stars', 0.95, {});
  const half = Object.fromEntries(STARS.slice().sort((a, b) => a.cost - b.cost).slice(0, 12).map(s => [s.id, true]));
  row('average, half stars', 0.55, half); row('novice, all stars', 0.2, allStars()); row('average, all stars', 0.55, allStars()); row('skilled, all stars', 0.95, allStars());
  row('average, all, rime', 0.55, allStars(), 'rime'); row('average, all, volt', 0.55, allStars(), 'volt'); row('skilled, all, dread 4', 0.95, allStars(), 'cinder', 4); row('skilled, all, dread 8', 0.95, allStars(), 'cinder', 8);
  if (only && only !== 'meta') process.exit();
  // simulate a real player's meta arc
  const stars: any = {}; let bank = 0, line = '';
  for (let i = 0; i < 14; i++) {
    const x = playRun(1000 + i, Math.min(0.8, 0.3 + i * 0.05), stars); bank += x.embers; line += ` ${x.day}${x.won ? 'W' : ''}(+${x.embers})`;
    for (;;) { const b = STARS.filter(s => !stars[s.id] && s.cost <= bank && (!s.from.length || s.from.some(f => stars[f]))).sort((a, b) => a.cost - b.cost)[0]; if (!b) break; stars[b.id] = true; bank -= b.cost; }
  }
  console.log('meta arc:' + line, 'stars', Object.keys(stars).length);
}
