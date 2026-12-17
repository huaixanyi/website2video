import Fastify from "fastify";
import serve from "@fastify/static";
import { resolve } from "node:path";
import { run } from "./queue";
import { registerRoutes } from "./routes";
const app = Fastify({ bodyLimit: 4096 });
await app.register(serve, { root: resolve("out/web") });
registerRoutes(app);
process.env.ORIGIN = await app.listen({
  port: Number(process.env.PORT || 4173),
  host: "127.0.0.1",
});
console.log(process.env.ORIGIN);
run();
