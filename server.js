const express = require("express");
const fs = require("fs-extra");
const path = require("path");
const crypto = require("crypto");

const app = express();
app.set("view engine", "ejs");
app.use(express.urlencoded({ extended: false, limit: "8kb" }));
app.use(express.static("public"));

// Configuration required for this legacy Express waitlist endpoint.
// Use a PRIVATE writable volume outside the Git checkout. Ephemeral
// serverless filesystems are not durable lead storage.
const configuredFile = process.env.CAVRYON_PRIVATE_LEADS_PATH;
const leadsFile = configuredFile ? path.resolve(configuredFile) : null;
const repoRoot = path.resolve(__dirname);
const insideRepo = leadsFile &&
  (leadsFile === repoRoot || leadsFile.startsWith(repoRoot + path.sep));
const canStoreLeads = Boolean(leadsFile && !insideRepo);

app.get("/", (req, res) => {
  res.render("index", { success: req.query.success === "true" });
});

app.post("/waitlist", async (req, res) => {
  const email = String(req.body.email || "").trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return res.status(400).send("Enter a valid email address.");
  }
  if (!canStoreLeads) {
    // Fail closed: never claim a successful signup or write to the public repo.
    return res.status(503).send("Signup storage is not configured. Please use the contact form.");
  }
  try {
    await fs.ensureDir(path.dirname(leadsFile));
    const exists = await fs.pathExists(leadsFile);
    if (!exists) await fs.writeFile(leadsFile, "timestamp,email\n", { mode: 0o600 });
    const escapedEmail = '"' + email.replace(/"/g, '""') + '"';
    await fs.appendFile(leadsFile, '"' + new Date().toISOString() + '",' + escapedEmail + '\n');
    return res.redirect("/?success=true");
  } catch (error) {
    console.error("Waitlist storage failure", { errorCode: crypto.randomUUID() });
    return res.status(503).send("Signup could not be saved. Please use the contact form.");
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log("Cavryon landing server listening on port " + PORT));
