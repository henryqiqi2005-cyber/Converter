const express = require("express");
const multer = require("multer");
const path = require("path");

const app = express();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 50 * 1024 * 1024
  }
});

const PORT = process.env.PORT || 3000;
const CLOUDMERSIVE_API_KEY = process.env.CLOUDMERSIVE_API_KEY;
const CLOUDMERSIVE_BASE_URL = "https://api.cloudmersive.com";
const SITE_URL = (process.env.SITE_URL || `http://localhost:${PORT}`).replace(/\/$/, "");

const cloudmersivePdfEndpoints = {
  doc: "/convert/doc/to/pdf",
  docx: "/convert/docx/to/pdf",
  ppt: "/convert/ppt/to/pdf",
  pptx: "/convert/pptx/to/pdf"
};

const getExtension = (filename = "") => path.extname(filename).replace(".", "").toLowerCase();

const getSafeOutputName = (filename = "converted") => {
  const parsed = path.parse(filename);
  return `${parsed.name || "converted"}.pdf`;
};

const getCloudmersiveEndpoint = (sourceFormat, targetFormat) => {
  if (targetFormat !== "pdf") return null;
  return cloudmersivePdfEndpoints[sourceFormat] || null;
};

const assertCloudmersiveReady = () => {
  if (!CLOUDMERSIVE_API_KEY) {
    const error = new Error("Cloudmersive API Key 未配置，请设置 CLOUDMERSIVE_API_KEY 环境变量");
    error.statusCode = 500;
    throw error;
  }

  if (typeof fetch !== "function" || typeof FormData !== "function" || typeof Blob !== "function") {
    const error = new Error("当前 Node.js 版本不支持内置 fetch/FormData，请使用 Node.js 18+");
    error.statusCode = 500;
    throw error;
  }
};

const convertOfficeToPdf = async (file, sourceFormat) => {
  assertCloudmersiveReady();

  const endpoint = getCloudmersiveEndpoint(sourceFormat, "pdf");
  if (!endpoint) {
    const error = new Error("该 Office 格式暂不支持云端 PDF 转换");
    error.statusCode = 415;
    throw error;
  }

  const formData = new FormData();
  formData.append("inputFile", new Blob([file.buffer], {
    type: file.mimetype || "application/octet-stream"
  }), file.originalname);

  const response = await fetch(`${CLOUDMERSIVE_BASE_URL}${endpoint}`, {
    method: "POST",
    headers: {
      Apikey: CLOUDMERSIVE_API_KEY,
      compatabilityMode: "maximum"
    },
    body: formData
  });

  const result = Buffer.from(await response.arrayBuffer());

  if (!response.ok) {
    const detail = result.toString("utf8").slice(0, 800);
    const error = new Error(detail || `Cloudmersive 转换失败：HTTP ${response.status}`);
    error.statusCode = response.status;
    throw error;
  }

  return result;
};

app.disable("x-powered-by");

app.use((request, response, next) => {
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});

app.get("/robots.txt", (_request, response) => {
  response.type("text/plain").send([
    "User-agent: *",
    "Allow: /",
    "",
    `Sitemap: ${SITE_URL}/sitemap.xml`
  ].join("\n"));
});

app.get("/sitemap.xml", (_request, response) => {
  response.type("application/xml").send(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${SITE_URL}/</loc>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
  </url>
</urlset>`);
});

app.use(express.static(__dirname, {
  extensions: ["html"],
  maxAge: "1h"
}));

app.get("/api/health", (_request, response) => {
  response.json({
    ok: true,
    cloudOfficePdf: Boolean(CLOUDMERSIVE_API_KEY),
    supportedCloudInputs: Object.keys(cloudmersivePdfEndpoints)
  });
});

app.get("/api/formats", (_request, response) => {
  response.json({
    doc: ["pdf"],
    docx: ["pdf"],
    ppt: ["pdf"],
    pptx: ["pdf"]
  });
});

app.post("/api/convert/office-to-pdf", upload.single("file"), async (request, response) => {
  try {
    const file = request.file;

    if (!file) {
      return response.status(400).json({ message: "请上传文件" });
    }

    const sourceFormat = getExtension(file.originalname);
    const endpoint = getCloudmersiveEndpoint(sourceFormat, "pdf");

    if (!endpoint) {
      return response.status(415).json({ message: "仅支持 DOC、DOCX、PPT、PPTX 转 PDF" });
    }

    const converted = await convertOfficeToPdf(file, sourceFormat);
    const outputName = getSafeOutputName(file.originalname);

    response.setHeader("Content-Type", "application/pdf");
    response.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(outputName)}"`);
    response.send(converted);
  } catch (error) {
    response.status(error.statusCode || 500).json({
      message: "云端转换失败",
      detail: process.env.NODE_ENV === "production" ? undefined : error.message
    });
  }
});

app.listen(PORT, () => {
  console.log(`File converter server running at http://localhost:${PORT}`);
});
