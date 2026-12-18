import { cpus, freemem, totalmem } from 'node:os';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function sample() {
  return cpus().reduce((total, { times }) => ({
    idle: total.idle + times.idle,
    ticks: total.ticks + Object.values(times).reduce((n, t) => n + t, 0),
  }), { idle: 0, ticks: 0 });
}

export async function GET() {
  const before = sample();
  await new Promise(resolve => setTimeout(resolve, 350));
  const after = sample();
  const elapsed = after.ticks - before.ticks;
  const total = totalmem();
  const used = total - freemem();
  return Response.json({
    cpu: elapsed > 0 ? Math.max(0, Math.min(100, Math.round(100 * (1 - (after.idle - before.idle) / elapsed)))) : null,
    ram: Math.round(100 * used / total),
    memory: (used / 2 ** 30).toFixed(1) + ' / ' + (total / 2 ** 30).toFixed(1) + ' GiB',
  }, { headers: { 'Cache-Control': 'no-store' } });
}
