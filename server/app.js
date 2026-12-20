import express from "express";
import cookieSession from "cookie-session";
import { rateLimit } from "express-rate-limit";
import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";
import { ZodError } from "zod";
import { transaction } from "./db/pool.js";
import {
  ApiError,
  check,
  id,
  staffRoles,
  seniorOnly,
  allRoles,
} from "./common.js";
import {
  sessionAccount,
  ownProfile,
  changeAccount,
  authenticate,
  logout,
  staff,
  saveStaff,
  addContact,
} from "./accounts.js";
import {
  fabrics,
  designs,
  saveDesign,
  createFabric,
  updateFabric,
  recordStock,
} from "./inventory.js";
import {
  ordersFor,
  orderDetail,
  directory,
  findCustomers,
  priorMeasurements,
  reports,
  tracking,
} from "./orders/read.js";
import { newOrder } from "./orders/create.js";
import { mutate } from "./orders/workflow.js";

const limit = (count, windowMs) =>
  rateLimit({
    windowMs,
    limit: count,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { message: "Please wait a moment before trying again." },
  });

export function createApp(pool, config) {
  const app = express();
  const api = express.Router();
  const secret = config.TRACKING_SECRET;
  app.disable("x-powered-by");
  if (config.NODE_ENV === "production") app.set("trust proxy", "loopback");
  app.use((req, res, next) => {
    res.set({
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
    });
    next();
  });
  app.use("/api", api);
  api.use(
    (req, res, next) => {
      res.set("Cache-Control", "no-store");
      const origin = req.get("Origin");
      const allowed =
        config.APP_ORIGIN || req.protocol + "://" + req.get("Host");
      if (origin) {
        check(origin === allowed, "Request origin denied.", 403);
        res.vary("Origin");
        res.set({
          "Access-Control-Allow-Origin": allowed,
          "Access-Control-Allow-Credentials": "true",
          "Access-Control-Allow-Headers": "Content-Type",
          "Access-Control-Allow-Methods": "GET, POST",
        });
      }
      if (req.method === "OPTIONS") return res.sendStatus(204);
      if (req.method === "POST") {
        check(req.is("application/json"), "Send a JSON request.", 415);
        check(
          origin || req.get("Sec-Fetch-Site") !== "cross-site",
          "Request origin denied.",
          403,
        );
      }
      next();
    },
    express.json({ limit: "128kb" }),
    cookieSession({
      name: "good_fit",
      keys: [config.SESSION_SECRET],
      maxAge: 8 * 3600000,
      httpOnly: true,
      sameSite: "lax",
      secure: config.NODE_ENV === "production",
    }),
  );

  // Every protected endpoint resolves its own actor from the signed session.
  // Return a result (and set any new cookie) only after a successful commit.
  const route = (roles, run) => async (req, res) => {
    const write = req.method === "POST";
    const result = await transaction(
      pool,
      async (db) => {
        let actor = null;
        if (roles) {
          actor = await sessionAccount(db, req.session, write);
          check(actor, "Sign in to continue.", 401);
          check(roles.includes(actor.role), "Access denied.", 403);
        }
        return run({
          db,
          actor,
          body: req.body ?? {},
          params: req.params,
          query: req.query,
          session: req.session,
        });
      },
      { write },
    );
    res.json(result);
  };
  api.get(
    "/auth/session",
    route(null, async ({ db, session }) =>
      ownProfile(db, await sessionAccount(db, session)),
    ),
  );
  const authLimit = limit(20, 15 * 60 * 1000);
  for (const action of ["login", "register"]) {
    api.post("/auth/" + action, authLimit, async (req, res) => {
      const result = await transaction(pool, (db) =>
        authenticate(db, req.body, action === "register"),
      );
      req.session = result.session;
      res.json(result.account);
    });
  }
  const settingsLimit = limit(20, 15 * 60 * 1000);
  for (const action of ["profile", "password"]) {
    api.post("/auth/" + action, settingsLimit, async (req, res) => {
      const result = await transaction(pool, (db) =>
        changeAccount(db, req.session, req.body, action === "password"),
      );
      req.session = result.session;
      res.json(result.account);
    });
  }
  api.post("/auth/logout", async (req, res) => {
    await transaction(pool, (db) => logout(db, req.session));
    req.session = null;
    res.json(null);
  });
  api.get(
    "/catalog",
    route(null, async ({ db }) => ({
      designs: await designs(db),
      fabrics: await fabrics(db),
    })),
  );
  api.get(
    "/tracking/:token",
    limit(90, 60000),
    route(null, ({ db, params }) => tracking(db, params.token)),
  );
  api.get(
    "/orders",
    route(allRoles, ({ db, actor }) => ordersFor(db, actor)),
  );
  api.get(
    "/orders/:ref",
    route(allRoles, ({ db, actor, params }) =>
      orderDetail(db, actor, id.parse(params.ref), secret),
    ),
  );
  api.post(
    "/orders",
    route(allRoles, ({ db, actor, body }) => newOrder(db, body, actor, secret)),
  );
  api.post(
    "/orders/:ref/:action",
    route(staffRoles, ({ db, actor, body, params }) =>
      mutate(db, actor, id.parse(params.ref), params.action, body, secret),
    ),
  );
  api.post(
    "/payments",
    route(seniorOnly, ({ db, actor, body }) =>
      mutate(db, actor, id.parse(body.orderId), null, body, secret),
    ),
  );
  api.get(
    "/customers/search",
    route(staffRoles, ({ db, query }) => findCustomers(db, query)),
  );
  api.get(
    "/customers/:id/measurements",
    route(staffRoles, ({ db, actor, params }) =>
      priorMeasurements(db, actor, id.parse(params.id)),
    ),
  );
  api.get(
    "/customers",
    route(staffRoles, ({ db, actor }) => directory(db, actor)),
  );
  api.post(
    "/customers",
    route(staffRoles, ({ db, body }) => addContact(db, body)),
  );
  api.get(
    "/staff",
    route(seniorOnly, ({ db }) => staff(db)),
  );
  api.post(
    "/staff",
    route(seniorOnly, ({ db, actor, body }) => saveStaff(db, body, actor)),
  );
  api.get(
    "/designs",
    route(seniorOnly, ({ db }) => designs(db, true)),
  );
  api.post(
    "/designs",
    route(seniorOnly, ({ db, body }) => saveDesign(db, body)),
  );
  api.get(
    "/inventory",
    route(seniorOnly, ({ db }) =>
      fabrics(db, { archived: true, history: true }),
    ),
  );
  api.post(
    "/inventory",
    route(seniorOnly, ({ db, body }) => createFabric(db, body)),
  );
  api.post(
    "/inventory/settings",
    route(seniorOnly, ({ db, body }) => updateFabric(db, body)),
  );
  api.post(
    "/inventory/movements",
    route(seniorOnly, ({ db, actor, body }) => recordStock(db, body, actor)),
  );
  api.get(
    "/reports",
    route(seniorOnly, ({ db, actor }) => reports(db, actor)),
  );
  api.use((req, res) =>
    res.status(404).json({ message: "Unknown API route." }),
  );

  const dist = fileURLToPath(new URL("../dist/", import.meta.url));
  app.use(express.static(dist));
  app.get("/{*path}", (req, res) => {
    if (!existsSync(dist + "index.html"))
      return res
        .status(404)
        .send("Run npm run build or use the Vite development server.");
    res.sendFile(dist + "index.html");
  });
  app.use(handleError);
  return app;
}

function handleError(error, req, res, next) {
  if (res.headersSent) return next(error);
  if (error instanceof ApiError)
    return res.status(error.status).json({ message: error.message });
  if (error instanceof ZodError) {
    const issue = error.issues[0];
    return res.status(400).json({
      message: (issue.path.join(".") || "Request") + ": " + issue.message,
    });
  }
  if (error.type === "entity.parse.failed")
    return res.status(400).json({ message: "Invalid JSON." });
  if (error.type === "entity.too.large")
    return res.status(413).json({ message: "Request too large." });
  if (error.code === "ER_DUP_ENTRY")
    return res
      .status(409)
      .json({ message: "This record or request already exists." });
  if (["ER_LOCK_DEADLOCK", "ER_LOCK_WAIT_TIMEOUT"].includes(error.code))
    return res
      .status(409)
      .json({ message: "Another update is in progress. Please retry." });
  console.error("Request failed", error.code || error.name);
  res.status(500).json({
    message: "The studio could not complete your request. Please try again.",
  });
}
