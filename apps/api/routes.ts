import { check } from "../../packages/analyzer/capture";

import { resolve } from "node:path";
import type { FastifyInstance } from "fastify";
import { enqueue, findJob } from "./database";
import { run } from "./queue";
import { OUTPUT_FILES } from "../../packages/shared/constants";
export function registerRoutes(app: FastifyInstance) {
  app.post<{ Body: { url: string } }>("/api/jobs", async (req, res) => {
    if (
      req.headers.origin &&
      req.headers.origin !== "http://" + req.headers.host
    )
      return res.code(403).send();
    let url;
    try {
      url = await check(req.body.url);
    } catch {
      return res.code(400).send({ error: "Enter a public website address." });
    }
    const id = crypto.randomUUID();
    enqueue(id, url);
    run();
    return { id };
  });
  app.get<{ Params: { id: string } }>("/api/jobs/:id", (req, res) => {
    const row = findJob(req.params.id);
    return row ?? res.code(404).send();
  });
  app.get<{ Params: { id: string; file: string } }>(
    "/files/:id/:file",
    (req, res) => {
      const { id, file } = req.params;
      if (!OUTPUT_FILES.includes(file) || findJob(id)?.state !== "ready")
        return res.code(404).send();
      return res.sendFile(file, resolve("out", id));
    },
  );
}
