import { releaseExpiredHolds } from './services/payments.js';
import { startReminderJob } from './services/reminders.js';
import { app } from './app.js';
import { env } from './config/env.js';

const port = env.PORT;

startReminderJob();

// Expired holds are also released while nobody is browsing
setInterval(() => {
  releaseExpiredHolds().catch((err) => console.error('Hold expiry failed', err));
}, 60_000).unref();

app.listen(port, () => {
  console.log(`Workshop House running at http://localhost:${port} in ${env.NODE_ENV} mode`);
});
