import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import bikesRouter from "./bikes";
import auctionsRouter from "./auctions";
import bidsRouter from "./bids";
import adminRouter from "./admin";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(bikesRouter);
router.use(auctionsRouter);
router.use(bidsRouter);
router.use(adminRouter);

export default router;
