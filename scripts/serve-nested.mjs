// Serve the built demo under a nested path, as it will be deployed.
import { createServer, request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";

const root = process.argv[2] || "dist";
const prefix = "/demos/ipa-library";
const port = Number(process.env.PORT || 5299);
// Optional same-origin bridge to the IPA Library backend catalogue integration.
const proxyTarget = process.env.IPA_API_PROXY_TARGET || "";

const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".f32": "application/octet-stream",
  ".pdf": "application/pdf",
  ".wasm": "application/wasm",
  ".onnx": "application/octet-stream",
};

createServer(async (request, response) => {
  try {
    const url = new URL(request.url || "/", `http://localhost:${port}`);
    let pathname = decodeURIComponent(url.pathname);
    if (pathname === "/api" || pathname.startsWith("/api/")) {
      if (!proxyTarget) {
        response.writeHead(503, { "Content-Type": "application/json; charset=utf-8" });
        response.end(JSON.stringify({
          detail: {
            code: "catalogue_bridge_unavailable",
            message: "The live IPA Library catalogue bridge is not configured in this standalone preview.",
          },
        }));
        return;
      }
      const target = new URL(request.url || "/", proxyTarget);
      const transport = target.protocol === "https:" ? httpsRequest : httpRequest;
      const proxyRequest = transport(
        target,
        { method: request.method, headers: { ...request.headers, host: target.host } },
        (proxyResponse) => {
          response.writeHead(proxyResponse.statusCode || 502, proxyResponse.headers);
          proxyResponse.pipe(response);
        },
      );
      proxyRequest.on("error", () => {
        if (!response.headersSent) {
          response.writeHead(502, { "Content-Type": "application/json; charset=utf-8" });
        }
        response.end(JSON.stringify({
          detail: {
            code: "catalogue_bridge_unreachable",
            message: "The IPA Library catalogue bridge could not be reached.",
          },
        }));
      });
      request.pipe(proxyRequest);
      return;
    }
    if (!pathname.startsWith(prefix)) {
      response.writeHead(404).end("not found");
      return;
    }
    pathname = pathname.slice(prefix.length) || "/";
    const relative = normalize(pathname).replace(/^([/\\])+/, "");
    if (relative.includes("..")) {
      response.writeHead(403).end("forbidden");
      return;
    }
    const target = join(root, relative === "" ? "index.html" : relative);
    const body = await readFile(target.endsWith("/") ? join(target, "index.html") : target);
    response.writeHead(200, { "Content-Type": types[extname(target)] || "application/octet-stream" });
    response.end(body);
  } catch {
    response.writeHead(404).end("not found");
  }
}).listen(port, "127.0.0.1", () => {
  console.log(
    `serving ${root} at http://127.0.0.1:${port}${prefix}/` +
      (proxyTarget ? ` (catalogue bridge -> ${proxyTarget})` : ""),
  );
});
