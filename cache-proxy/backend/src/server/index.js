import { createApp } from './app.js';

const { app, config, setServerPort, close } = createApp();

const server = app.listen(config.port, () => {
  const addr = server.address();
  if (addr && typeof addr === 'object') {
    setServerPort(addr.port);
  }
  console.log(
    `Smart Caching Proxy listening on http://localhost:${config.port} ` +
      `(policy=${config.policy}, capacity=${config.capacity}, upstream=${config.upstreamUrl})`
  );
});

function shutdown() {
  close();
  server.close(() => process.exit(0));
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
