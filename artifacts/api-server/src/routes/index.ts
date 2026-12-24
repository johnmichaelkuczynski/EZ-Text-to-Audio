import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import speechRouter from "./speech";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(speechRouter);

export default router;
