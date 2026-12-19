import { Redis } from '@upstash/redis';

const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
const redis = url && token ? new Redis({ url, token }) : null;

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!redis) {
    return res.status(200).json({ ok: true, fallback: true });
  }

  try {
    const { stepId, handle, timeMs, dpm, errors = 0, ts } = req.body || {};
    const cleanStep = Math.max(1, Math.min(20, Number(stepId) || 1));
    const cleanHandle = String(handle || 'Performer').trim().slice(0, 16).replace(/[<>]/g, '');
    const ms = Number(timeMs);
    const errCount = Math.max(0, Math.floor(Number(errors) || 0));

    if (!Number.isFinite(ms) || ms < 500 || ms > 600000) {
      return res.status(400).json({ error: 'Invalid time' });
    }

    const ip = (req.headers['x-forwarded-for'] || 'unknown').toString().split(',')[0];
    const cooldownKey = `opera_pi:cd:${ip}`;
    if (await redis.get(cooldownKey)) {
      return res.status(429).json({ error: 'Please wait a moment before submitting again' });
    }
    await redis.set(cooldownKey, '1', { ex: 2 });

    // Only flawless runs (0 errors) are ranked on the global standings
    if (errCount === 0) {
      const payload = JSON.stringify({
        stepId: cleanStep,
        handle: cleanHandle,
        dpm: Number(dpm) || 0,
        errors: 0,
        ts: Number(ts) || Date.now()
      });
      await redis.zadd(`opera_pi:lb:${cleanStep}`, { score: ms, member: payload });
    }

    return res.status(200).json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to save score' });
  }
}
