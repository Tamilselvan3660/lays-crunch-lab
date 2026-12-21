import 'dotenv/config';
import express from 'express';
import path from 'path';
import { connectRouter } from './routes/connect';
import { checkoutRouter } from './routes/checkout';
import { webhookRouter } from './routes/webhook';

const app = express();
const PORT = Number(process.env.PORT || 3000);

// Raw body MUST be parsed before express.json() for Stripe webhook signature verification
app.use('/webhook', express.raw({ type: 'application/json' }), webhookRouter);
app.use(express.json());

// Publishable-only config endpoint (never exposes sk_test_ or webhook secrets)
app.get('/api/config', (_req, res) => {
  res.json({
    publishableKey: process.env.STRIPE_PUBLISHABLE_KEY || '',
    appUrlConfigured: Boolean(
      process.env.APP_URL &&
        !process.env.APP_URL.includes('localhost') &&
        !process.env.APP_URL.includes('127.0.0.1')
    ),
  });
});

app.use('/api/sellers', connectRouter);
app.use('/api/checkout', checkoutRouter);

// Serve static Lay's Crunch Lab frontend
const rootDir = path.resolve(__dirname, '..');
app.use('/images', express.static(path.join(rootDir, 'images')));
app.get('/', (_req, res) => {
  res.sendFile(path.join(rootDir, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Lay's Crunch Lab Connect server listening on http://localhost:${PORT}`);
});

