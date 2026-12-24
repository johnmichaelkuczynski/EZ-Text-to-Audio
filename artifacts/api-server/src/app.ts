import express, { type ErrorRequestHandler, type Express } from "express";
import cookieParser from "cookie-parser";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";

const app: Express = express();

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.set("trust proxy", 1);
app.use(cookieParser());

app.use("/api", router);

// Return the real error message to the signed-in user.
const onError: ErrorRequestHandler = (err, req, res, next) => {
  req.log.error({ err }, "Request failed");
  if (res.headersSent) return next(err);
  const status = typeof err.status === "number" ? err.status : 500;
  res.status(status).json({ error: err.message ?? String(err) });
};
app.use(onError);

export default app;
