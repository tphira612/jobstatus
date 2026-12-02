// Entry point for npm start and npm run demo.
import { start } from './server.js';

start().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
