import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { getDemoReply } from "./docs/demo-chat.js";

const staticFiles = {
  "/": ["index.html", "text/html"],
  "/index.html": ["index.html", "text/html"],
  "/chat.css": ["chat.css", "text/css"],
  "/chat.js": ["chat.js", "text/javascript"],
  "/demo-chat.js": ["demo-chat.js", "text/javascript"],
};
const bodyLimit = 100_000;

function json(response, status, value, headers = {}) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", ...headers });
  response.end(JSON.stringify(value));
}

async function handleChat(request, response) {
  if (request.method !== "POST") {
    return json(response, 405, { error: "POST 요청만 받을 수 있습니다." }, { Allow: "POST" });
  }
  if (request.headers["content-type"]?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return json(response, 415, { error: "JSON 형식으로 요청해 주세요." });
  }
  let bytes = 0;
  const chunks = [];
  try {
    for await (const chunk of request.iterator({ destroyOnReturn: false })) {
      bytes += chunk.length;
      if (bytes > bodyLimit) {
        request.resume();
        return json(response, 413, { error: "요청 본문이 너무 큽니다." }, { Connection: "close" });
      }
      chunks.push(chunk);
    }
    return json(response, 200, getDemoReply(JSON.parse(Buffer.concat(chunks).toString("utf8"))));
  } catch {
    if (!response.destroyed) json(response, 400, { error: "메시지와 응답 방식을 확인해 주세요." });
  }
}

const server = createServer({ requestTimeout: 10_000 }, async (request, response) => {
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("Cache-Control", "no-store");
  const path = request.url.split("?")[0];
  if (path === "/api/chat") return handleChat(request, response);
  if (!["GET", "HEAD"].includes(request.method) || !Object.hasOwn(staticFiles, path)) {
    return json(response, 404, { error: "페이지를 찾을 수 없습니다." });
  }
  try {
    const [filename, contentType] = staticFiles[path];
    const body = await readFile(new URL("./docs/" + filename, import.meta.url));
    response.writeHead(200, { "Content-Type": contentType + "; charset=utf-8" });
    response.end(request.method === "HEAD" ? undefined : body);
  } catch {
    json(response, 500, { error: "페이지를 열지 못했습니다." });
  }
});

const port = Number(process.env.PORT ?? 3000);
server.listen(port, "127.0.0.1", () => {
  console.log("채팅 데모: http://127.0.0.1:" + server.address().port);
});
