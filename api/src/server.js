require('dotenv').config();
const express = require('express');
const cors = require('cors');
const authRoutes = require('./routes/auth');
const licenseRoutes = require('./routes/license');
const usageRoutes = require('./routes/usage');
const externalRoutes = require('./routes/external');

const app = express();
const PORT = process.env.PORT || 4000;

// ── Middleware ──
app.use(cors({ origin: process.env.CORS_ORIGIN || '*' }));
app.use(express.json());

// ── Routes ──
app.use('/api/auth', authRoutes);
app.use('/api/license', licenseRoutes);
app.use('/api/usage', usageRoutes);
app.use('/api/external', externalRoutes);

// ── Health ──
app.get('/', (req, res) => {
  res.json({
    name: 'Leadstagram API',
    version: '1.0.0',
    status: 'running',
  });
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ── Start ──
app.listen(PORT, () => {
  console.log(`🚀 Leadstagram API running on port ${PORT}`);
});


