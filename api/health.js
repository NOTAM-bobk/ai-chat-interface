import worker from "../worker/index.js";
import { serveWithWorker } from "../shared/node-adapter.js";

/** Vercel fallback for /api/health, the probe Settings and error copy rely on. */
export default function handler(req, res) {
  return serveWithWorker(worker, process.env, req, res);
}
