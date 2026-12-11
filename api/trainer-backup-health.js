const { timingSafeEqual } = require('node:crypto');

module.exports = async function (req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return res.status(405).end();

  const { CRON_SECRET, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } = process.env;
  if (!CRON_SECRET) return res.status(503).json({ error: 'cron_not_configured' });

  const provided = Buffer.from(req.headers.authorization || '');
  const expected = Buffer.from('Bearer ' + CRON_SECRET);
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
    return res.status(401).end();
  }
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
    return res.status(503).json({ error: 'supabase_not_configured' });
  }

  try {
    const url = new URL('/rest/v1/rpc/trainer_backup_health', SUPABASE_URL);
    const response = await fetch(url, {
      method: 'POST',
      headers: { apikey: SUPABASE_PUBLISHABLE_KEY, 'Content-Type': 'application/json' },
      body: '{}',
      signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) {
      const details = await response.json().catch(() => ({}));
      const rawCode = details?.code ?? details?.error_code;
      const code = typeof rawCode === 'string' && /^[a-z0-9_]{1,48}$/i.test(rawCode) ? rawCode : 'unknown';
      console.error(`Supabase health check failed: HTTP ${response.status}, code ${code}`);
      return res.status(502).json({ error: 'supabase_health_failed', upstreamStatus: response.status });
    }
    if (await response.json() !== true) {
      console.error('Supabase health check returned an unexpected response');
      return res.status(502).json({ error: 'unexpected_health_response' });
    }
    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error(error?.name === 'TimeoutError' ? 'Supabase health check timed out' : 'Supabase health check request failed');
    return res.status(502).json({ error: 'supabase_unreachable' });
  }
};
