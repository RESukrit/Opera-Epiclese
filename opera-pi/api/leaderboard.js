import { Redis } from '@upstash/redis';

const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
const redis = url && token ? new Redis({ url, token }) : null;

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const stepId = Math.max(1, Math.min(20, Number(req.query.step) || 1));
  if (!redis) {
    return res.status(200).json({ entries: [], fallback: true });
  }

  try {
    const raw = await redis.zrange(`opera_pi:lb:${stepId}`, 0, 14, { withScores: true });
    const entries = [];
    for (let i = 0; i < raw.length; i += 2) {
      const item = raw[i];
      const timeMs = Number(raw[i + 1]);
      if (item && typeof item === 'object') {
        entries.push({ ...item, timeMs });
      } else {
        try {
          const parsed = JSON.parse(item);
          entries.push({ ...parsed, timeMs });
        } catch {
          entries.push({ handle: String(item), timeMs, dpm: 0, errors: 0 });
        }
      }
    }
    return res.status(200).json({ entries, fallback: false });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load standings', entries: [] });
  }
}
