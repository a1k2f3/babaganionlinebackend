import express from "express";
import dotenv from "dotenv";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import compression from "compression";
import cluster from "node:cluster";
import process from "node:process";

import "./src/app/Config/cloudinary.js";
import connectDB from "./src/app/connection/db.js";

// Routes
import productRoutes from "./src/app/route/ProductRoute.js";
import categoryRoutes from "./src/app/route/CategoryRoute.js";
import StoreRoute from "./src/app/route/StoreRoute.js";
import tagRoutes from "./src/app/route/tagRoute.js";
import reviewRoutes from "./src/app/route/ReviewRoute.js";
import userRoute from "./src/app/route/UserRute.js";
import cartRoute from "./src/app/route/cartRoute.js";
import orderRoutes from "./src/app/route/orderRoutes.js";
import wishlistRoutes from "./src/app/route/wishlistRoutes.js";
import riderRoutes from "./src/app/route/riderRoute.js";
import adminRoutes from './src/app/route/adminroute.js';
import guestOrderRoutes from './src/app/route/guestOrderRoutes.js'; // Import the new guest order routes
// Swagger
import swaggerUi from "swagger-ui-express";
import swaggerSpec from "./src/app/Config/swagger.js";

dotenv.config();

const PORT = process.env.PORT || 5000;
const isProduction = process.env.NODE_ENV === "production";
const clusterWorkers = Number(process.env.CLUSTER_WORKERS ?? 1);
if (!Number.isSafeInteger(clusterWorkers) || clusterWorkers < 1) {
  throw new Error("CLUSTER_WORKERS must be a positive integer");
}
const shouldCluster =
  isProduction &&
  clusterWorkers > 1 &&
  process.env.DISABLE_CLUSTER !== "true";

// Helper function that creates and configures the Express app
function createApp() {
  const app = express();

  /* ------------------ Middleware ------------------ */
  app.use(helmet());
  app.use(compression());
  app.use(morgan("dev"));

  app.use(express.json({ limit: "20mb" }));
  app.use(express.urlencoded({ extended: true, limit: "20mb" }));

  const allowedOrigins = [
    "https://www.babaganionline.com",
    "https://babaganionline.vercel.app",
    "https://sellercenter-buybot.vercel.app",
    "https://buybotadmin-nine.vercel.app",
    "http://localhost:3000",
    "http://localhost:3001",
    "http://localhost:3002",
    "http://localhost:59883"
  ];

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true);
        } else {
          callback(new Error("Not allowed by CORS"));
        }
      },
      credentials: true,
    })
  );

  /* ------------------ Routes ------------------ */
  app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));

  app.get("/", (req, res) => {
    res.json({
      message: "E-commerce API Running on Railway",
      uptime: process.uptime(),
      worker: cluster.isWorker ? `Worker ${process.pid}` : "Primary",
    });
  });

  app.use("/api/categories", categoryRoutes);
  app.use("/api/store", StoreRoute);
  app.use("/api/tags", tagRoutes);
  app.use("/api/reviews", reviewRoutes);
  app.use("/api/users", userRoute);
  app.use("/api/products", productRoutes);
  app.use("/api/cart", cartRoute);
  app.use("/api/wishlist", wishlistRoutes);
  app.use("/api/orders", orderRoutes);
  app.use("/api/riders", riderRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/guest-orders', guestOrderRoutes); // Use the new guest order routes

  /* ------------------ Error Handler ------------------ */
  app.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(err.status || 500).json({
      success: false,
      message: err.message || "Internal Server Error",
    });
  });

  return app;
}

// ────────────────────────────────────────────────
// Clustering Logic
// ────────────────────────────────────────────────

if (cluster.isPrimary && shouldCluster) {
  const restartDelayMs = 1000;
  console.log(`Primary ${process.pid} is running → forking ${clusterWorkers} workers`);

  function forkWorker() {
    try {
      const worker = cluster.fork();
      worker.process.on("error", (err) => {
        console.error(`Worker ${worker.process.pid} failed to start:`, err);
      });
    } catch (err) {
      console.error("Failed to fork worker:", err);
      setTimeout(forkWorker, restartDelayMs).unref();
    }
  }

  for (let i = 0; i < clusterWorkers; i++) {
    forkWorker();
  }

  cluster.on("exit", (worker, code, signal) => {
    console.log(`Worker ${worker.process.pid} died (code ${code}, signal ${signal})`);
    console.log(`→ Restarting worker in ${restartDelayMs}ms...`);
    setTimeout(forkWorker, restartDelayMs).unref();
  });

} else {
  // Worker (or non-clustered mode) starts the real server
  console.log(`Worker ${process.pid} starting...`);

  connectDB()
    .then(() => {
      const app = createApp();

      app.listen(PORT, () => {
        console.log(`🚀 Worker ${process.pid} running on port ${PORT}`);
      });
    })
    .catch((err) => {
      console.error("Database connection failed:", err);
      process.exit(1);
    });
}