import worker from "../worker/index.js";
import { serveWithWorker } from "../shared/node-adapter.js";

/** Vercel fallback for /api/chat. Same handler and env var names as the Worker. */
export default function handler(req, res) {
  return serveWithWorker(worker, process.env, req, res);
}
