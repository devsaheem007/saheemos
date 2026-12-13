import { createApp } from '../server/src/app.js';
import { connectDb } from '../server/src/config/db.js';

const app = createApp();

export default async function handler(req, res) {
  try {
    await connectDb();
    return app(req, res);
  } catch (error) {
    console.error('SAHEEMOS API initialization failed:', error);
    return res.status(503).json({
      message: 'Service temporarily unavailable',
    });
  }
}
