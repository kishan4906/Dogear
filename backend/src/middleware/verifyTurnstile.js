// Verifies the CAPTCHA token with Cloudflare BEFORE the signup logic runs.
// The widget on the page only produces a token; this check is the real protection.
const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

async function verifyTurnstile(req, res, next) {
  const token = req.body.turnstileToken;
  if (!token) {
    return res.status(400).json({ error: 'CAPTCHA token missing' });
  }

  try {
    const response = await fetch(VERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        secret: process.env.TURNSTILE_SECRET,
        response: token,
        remoteip: req.ip,
      }),
    });
    const data = await response.json();

    if (!data.success) {
      return res.status(403).json({ error: 'CAPTCHA verification failed' });
    }
    next();
  } catch (err) {
    console.error('Turnstile check error:', err.message);
    return res.status(502).json({ error: 'Could not verify CAPTCHA, try again' });
  }
}

module.exports = verifyTurnstile;
