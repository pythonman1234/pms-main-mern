require("dotenv").config();
const express = require("express");
const cors = require("cors");
const session = require("express-session");
const MongoStore = require("connect-mongo");

const connectDB = require("./db");
const authRoutes = require("./routes/auth");
const documentsRoutes = require("./routes/documents");
const todosRoutes = require("./routes/todos");
const dashboardRoutes = require("./routes/dashboard");
const categoriesRoutes = require("./routes/categories");
const investmentsRoutes = require("./routes/investments");

const app = express();
const PORT = process.env.PORT || 4000;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || "http://localhost:5173";
const MONGO_URI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/pms";
const IS_PROD = process.env.NODE_ENV === "production";

// Render sits behind a proxy; Express needs this to trust the
// X-Forwarded-Proto header, otherwise secure cookies never get set.
app.set("trust proxy", 1);

app.use(
  cors({
    origin: CLIENT_ORIGIN,
    credentials: true,
  }),
);
app.use(express.json({ limit: "5mb" }));

app.use(
  session({
    name: "pms.sid",
    secret: process.env.SESSION_SECRET || "dev-secret-change-me",
    resave: false,
    saveUninitialized: false,
    // Sessions live in MongoDB too, so they survive server restarts instead
    // of being wiped like the default in-memory store.
    store: MongoStore.create({
      mongoUrl: MONGO_URI,
      collectionName: "sessions",
    }),
    cookie: {
      httpOnly: true,
      maxAge: 1000 * 60 * 60 * 24 * 7, // 7 days
      // Frontend (Vercel) and backend (Render) are different domains,
      // so cross-site cookies need SameSite=None + Secure in production.
      sameSite: IS_PROD ? "none" : "lax",
      secure: IS_PROD,
    },
  }),
);

app.get("/api/health", (req, res) =>
  res.json({ ok: true, time: new Date().toISOString() }),
);

app.use("/api/auth", authRoutes);
app.use("/api/documents", documentsRoutes);
app.use("/api/todos", todosRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/categories", categoriesRoutes);
app.use("/api/investments", investmentsRoutes);

// Generic error handler (e.g. multer file-type/size errors)
app.use((err, req, res, next) => {
  console.error(err);
  if (err.code === "LIMIT_FILE_SIZE") {
    return res
      .status(413)
      .json({ error: "File is too large. Please upload a file under 50MB." });
  }
  res
    .status(err.status || 500)
    .json({ error: err.message || "Something went wrong." });
});

connectDB().then(() => {
  app.listen(PORT, () => {
    console.log(`PMS backend listening on http://localhost:${PORT}`);
  });
});
