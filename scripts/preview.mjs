import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import worker from "../dist/server/index.js";

const port = Number(process.env.PORT || 4173);
const source = process.env.LINGWUTAI_REFERENCE_DATA;
const env = source ? { LOCAL_REFERENCE: JSON.parse(readFileSync(source,"utf8")), LOCAL_METADATA:{qrs:[],locations:[],assignments:[]} } : {};
const server = createServer(async (incoming, outgoing) => {
  try {
    const chunks = [];
    for await (const chunk of incoming) chunks.push(chunk);
    const body = chunks.length ? Buffer.concat(chunks) : undefined;
    const request = new Request(`http://localhost:${port}${incoming.url}`, {
      method: incoming.method,
      headers: incoming.headers,
      body: ["GET", "HEAD"].includes(incoming.method) ? undefined : body,
      duplex: "half",
    });
    const response = await worker.fetch(request, env, {});
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    outgoing.end(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    outgoing.writeHead(500, { "content-type": "text/plain; charset=utf-8" });
    outgoing.end(error?.stack || String(error));
  }
});

server.listen(port, "127.0.0.1", () => console.log(`Local URL: http://127.0.0.1:${port}`));
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => server.close(() => process.exit(0)));
