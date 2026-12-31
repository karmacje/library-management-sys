import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { readCheckpointControlState, readWorkflowStatus } from "./tracker-store.mjs";

const DIRECTORY = dirname(fileURLToPath(import.meta.url));
const DEFAULT_REPOSITORY_ROOT = resolve(DIRECTORY, "..");
const INDEX_FILE = join(DIRECTORY, "index.html");
const DEFAULT_PORT = 4179;
const MAX_REQUEST_BODY_BYTES = 16 * 1024;

function configuredPort() {
  const rawPort = process.env.PORT;
  if (rawPort === undefined || rawPort === "") {
    return DEFAULT_PORT;
  }
  if (!/^\d+$/.test(rawPort)) {
    throw new TypeError("PORT must be an integer from 1 to 65535.");
  }
  const port = Number(rawPort);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new TypeError("PORT must be an integer from 1 to 65535.");
  }
  return port;
}

function setSecurityHeaders(response) {
  response.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  response.setHeader("Pragma", "no-cache");
  response.setHeader("Expires", "0");
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("Referrer-Policy", "no-referrer");
}

function sendJson(response, statusCode, body) {
  const content = JSON.stringify(body);
  setSecurityHeaders(response);
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(content),
  });
  response.end(content);
}

function isAllowedRequest(req, port) {
  const hosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`]);
  const host = req.headers.host;
  if (typeof host !== "string" || !hosts.has(host.toLowerCase())) {
    return false;
  }

  const origin = req.headers.origin;
  return (
    origin === undefined ||
    origin === `http://127.0.0.1:${port}` ||
    origin === `http://localhost:${port}`
  );
}

function readBodySize(req) {
  const contentLength = req.headers["content-length"];
  if (contentLength !== undefined) {
    const length = Number(contentLength);
    if (Number.isFinite(length) && length > MAX_REQUEST_BODY_BYTES) {
      return Promise.resolve(MAX_REQUEST_BODY_BYTES + 1);
    }
    if (length === 0 && req.headers["transfer-encoding"] === undefined) {
      return Promise.resolve(0);
    }
  } else if (req.headers["transfer-encoding"] === undefined) {
    return Promise.resolve(0);
  }

  return new Promise((resolve, reject) => {
    let size = 0;
    const cleanup = () => {
      req.removeListener("data", onData);
      req.removeListener("end", onEnd);
      req.removeListener("error", onError);
    };
    const onData = (chunk) => {
      size += chunk.length;
      if (size > MAX_REQUEST_BODY_BYTES) {
        cleanup();
        req.pause();
        resolve(size);
      }
    };
    const onEnd = () => {
      cleanup();
      resolve(size);
    };
    const onError = (error) => {
      cleanup();
      reject(error);
    };
    req.on("data", onData);
    req.once("end", onEnd);
    req.once("error", onError);
  });
}

function rejectOversizedBody(req, response) {
  response.shouldKeepAlive = false;
  response.once("finish", () => req.destroy());
  sendJson(response, 413, { error: "Request body exceeds the 16384-byte limit." });
}

export function createStatusServer({
  port = configuredPort(),
  repositoryRoot = DEFAULT_REPOSITORY_ROOT,
} = {}) {
  const server = createServer(async (req, res) => {
    try {
      const bodySize = await readBodySize(req);
      if (bodySize > MAX_REQUEST_BODY_BYTES) {
        rejectOversizedBody(req, res);
        return;
      }
      const boundAddress = server.address();
      const boundPort = boundAddress && typeof boundAddress === "object"
        ? boundAddress.port
        : port;
      if (!isAllowedRequest(req, boundPort)) {
        sendJson(res, 403, { error: "Unexpected Host or Origin." });
        return;
      }
      if (bodySize > 0) {
        sendJson(res, 400, { error: "Request bodies are not accepted." });
        return;
      }

      const requestPath = new URL(req.url ?? "/", `http://${req.headers.host}`).pathname;
      if (
        requestPath !== "/" &&
        requestPath !== "/index.html" &&
        requestPath !== "/api/status" &&
        requestPath !== "/api/control-state"
      ) {
        sendJson(res, 404, { error: "Not found." });
        return;
      }
      if (req.method !== "GET") {
        res.setHeader("Allow", "GET");
        sendJson(res, 405, { error: "Only GET requests are supported." });
        return;
      }

      if (requestPath === "/api/status") {
        try {
          const status = await readWorkflowStatus(repositoryRoot);
          sendJson(res, 200, status);
        } catch (error) {
          const message = error instanceof TypeError
            ? error.message
            : "Workflow tracker data is unavailable or invalid.";
          sendJson(res, 503, { error: message });
        }
        return;
      }

      if (requestPath === "/api/control-state") {
        try {
          sendJson(res, 200, await readCheckpointControlState(repositoryRoot));
        } catch (error) {
          const message = error instanceof TypeError
            ? error.message
            : "Checkpoint control state is unavailable.";
          sendJson(res, 503, { error: message });
        }
        return;
      }

      try {
        const html = await readFile(INDEX_FILE);
        setSecurityHeaders(res);
        res.writeHead(200, {
          "Content-Type": "text/html; charset=utf-8",
          "Content-Length": html.length,
        });
        res.end(html);
      } catch {
        sendJson(res, 500, { error: "The workflow monitor page is unavailable." });
      }
    } catch {
      if (!res.headersSent) {
        sendJson(res, 400, { error: "Invalid request." });
      } else {
        res.destroy();
      }
    }
  });

  return server;
}

async function startServer() {
  const port = configuredPort();
  const server = createStatusServer({ port });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolve);
  });
  console.log(`Agent workflow monitor listening at http://127.0.0.1:${port}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  startServer().catch(() => {
    console.error("Unable to start the agent workflow monitor.");
    process.exitCode = 1;
  });
}
