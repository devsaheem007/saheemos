let initializationPromise;

async function initializeApp() {
  if (!initializationPromise) {
    initializationPromise = Promise.all([
      import('../server/src/app.js'),
      import('../server/src/config/db.js'),
    ]).then(([appModule, dbModule]) => ({
      app: appModule.createApp(),
      connectDb: dbModule.connectDb,
    }));
  }

  return initializationPromise;
}

export default async function handler(req, res) {
  try {
    const { app, connectDb } = await initializeApp();

    await connectDb();

    return app(req, res);
  } catch (error) {
    console.error('SAHEEMOS API initialization failed:', error);

    return res.status(503).json({
      message: 'Service temporarily unavailable',
    });
  }
}
