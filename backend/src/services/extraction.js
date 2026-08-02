// Extraction pipeline.
//
// Flow: raw file buffer -> plain text (via OCR or text parsing) -> structured
// candidate fields (via regex heuristics). The structured fields are returned
// to the frontend as *suggestions*; the user always confirms/edits them
// before anything is saved as "final" data (see documents.js route).

const Tesseract = require("tesseract.js");
const pdfParse = require("pdf-parse");
const mammoth = require("mammoth");
const { createCanvas } = require("@napi-rs/canvas");
const pdfjsLib = require("pdfjs-dist/legacy/build/pdf.js");

const IMAGE_MIME = /^image\/(png|jpe?g|webp|bmp|tiff?)$/i;
const PDF_MIME = /pdf/i;
const DOCX_MIME = /(word|officedocument\.wordprocessingml)/i;

const MAX_OCR_PAGES = 15; // safety cap so a huge scanned PDF can't hang the request
const OCR_RENDER_SCALE = 2.0; // higher = sharper text for OCR, but slower

// ---------- Step 1: get raw text out of whatever file type was uploaded ----------

async function extractRawText({ buffer, mimeType, originalName }) {
  const nameLower = (originalName || "").toLowerCase();

  if (
    IMAGE_MIME.test(mimeType) ||
    /\.(png|jpe?g|webp|bmp|tiff?)$/.test(nameLower)
  ) {
    return extractFromImage(buffer);
  }

  if (PDF_MIME.test(mimeType) || nameLower.endsWith(".pdf")) {
    return extractFromPdf(buffer);
  }

  if (DOCX_MIME.test(mimeType) || nameLower.endsWith(".docx")) {
    return extractFromDocx(buffer);
  }

  return {
    text: "",
    method: "unsupported",
    warning: "File type not supported for automatic extraction.",
  };
}

async function extractFromImage(buffer) {
  const {
    data: { text },
  } = await Tesseract.recognize(buffer, "eng");
  return { text: text || "", method: "ocr" };
}

async function extractFromPdf(buffer) {
  const data = await pdfParse(buffer);
  const text = (data.text || "").trim();

  if (text.length >= 20) {
    return { text, method: "pdf-text" };
  }

  // Very little/no text layer usually means a scanned PDF (image-only pages).
  // Rasterize each page in-process (pdfjs-dist) and run OCR on the images.
  try {
    const ocrText = await ocrScannedPdf(buffer);
    if (ocrText && ocrText.trim().length >= 20) {
      return { text: ocrText.trim(), method: "pdf-ocr" };
    }
    return {
      text: ocrText ? ocrText.trim() : text,
      method: "pdf-ocr",
      warning:
        "This looks like a scanned PDF. We ran OCR on it automatically but very little text was readable — the scan may be low quality. Please double-check the fields below and fill in anything missing.",
    };
  } catch (err) {
    // Corrupt/unusual PDF that pdfjs-dist couldn't parse — fall back instead
    // of crashing the request.
    return {
      text,
      method: "pdf-text",
      warning:
        "This PDF appears to be scanned/image-based and automatic OCR could not process it. Please fill the fields in manually, or re-upload as an image (JPG/PNG) to use OCR instead.",
    };
  }
}

// Minimal canvas factory pdfjs-dist needs to render pages outside a browser.
// Backed by @napi-rs/canvas, which ships prebuilt native binaries via npm
// (no system Cairo/Pango install required) — unlike the `canvas` package
// pdfjs-dist defaults to, which needs those system libraries at build time.
class NodeCanvasFactory {
  create(width, height) {
    const canvas = createCanvas(width, height);
    const context = canvas.getContext("2d");
    return { canvas, context };
  }
  reset(canvasAndContext, width, height) {
    canvasAndContext.canvas.width = width;
    canvasAndContext.canvas.height = height;
  }
  destroy(canvasAndContext) {
    canvasAndContext.canvas.width = 0;
    canvasAndContext.canvas.height = 0;
    canvasAndContext.canvas = null;
    canvasAndContext.context = null;
  }
}

// Renders each page of a scanned PDF to a PNG buffer (via pdfjs-dist) and
// OCRs each page image with Tesseract, then joins the text together.
async function ocrScannedPdf(buffer) {
  const canvasFactory = new NodeCanvasFactory();
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(buffer),
    canvasFactory,
    disableWorker: true, // run inline on the current thread/process
    isEvalSupported: false,
  });
  const pdfDoc = await loadingTask.promise;

  const pageCount = Math.min(pdfDoc.numPages, MAX_OCR_PAGES);
  let combinedText = "";

  for (let pageNum = 1; pageNum <= pageCount; pageNum++) {
    const page = await pdfDoc.getPage(pageNum);
    const viewport = page.getViewport({ scale: OCR_RENDER_SCALE });
    const canvasAndContext = canvasFactory.create(
      viewport.width,
      viewport.height,
    );

    await page.render({
      canvasContext: canvasAndContext.context,
      viewport,
      canvasFactory,
    }).promise;

    const imgBuffer = canvasAndContext.canvas.toBuffer("image/png");
    const {
      data: { text: pageText },
    } = await Tesseract.recognize(imgBuffer, "eng");
    combinedText += `${pageText || ""}\n`;

    canvasFactory.destroy(canvasAndContext);
    page.cleanup();
  }

  await pdfDoc.destroy();
  return combinedText;
}

async function extractFromDocx(buffer) {
  const result = await mammoth.extractRawText({ buffer });
  return { text: result.value || "", method: "docx-text" };
}

// ---------- Step 2: pull structured candidate fields out of the raw text ----------

const DATE_REGEX =
  /\b(\d{1,2}[\/\-.\s](?:\d{1,2}|[A-Za-z]{3,9})[\/\-.\s]\d{2,4}|\d{4}[\/\-]\d{1,2}[\/\-]\d{1,2})\b/g;
const AMOUNT_REGEX = /(?:₹|Rs\.?|INR|\$|USD|€|EUR)\s?[\d,]+(?:\.\d{1,2})?/gi;
const EMAIL_REGEX = /[\w.+-]+@[\w-]+\.[\w.-]+/g;
const PHONE_REGEX = /\b(?:\+?\d{1,3}[-\s]?)?\d{10}\b/g;

function uniq(arr) {
  return [...new Set(arr)];
}

function findAll(regex, text) {
  return uniq((text.match(regex) || []).map((s) => s.trim()));
}

// Subtype-specific heuristics. Each returns a partial fields object.
// These are intentionally simple/regex-based (no paid AI API) so the whole
// pipeline runs free and offline; they're a starting point the user edits.
const SUBTYPE_EXTRACTORS = {
  passport: (text) => {
    const number = text.match(/\b[A-PR-WYa-pr-wy][0-9]{7}\b/); // common passport no. pattern
    const nameMatch = text.match(
      /(?:Given\s?Name|Name)s?[:\s]+([A-Z][A-Za-z\s]{2,40})/i,
    );
    const nationality = text.match(/Nationality[:\s]+([A-Za-z]{3,20})/i);
    return {
      document_number: number ? number[0] : null,
      full_name: nameMatch ? nameMatch[1].trim() : null,
      nationality: nationality ? nationality[1].trim() : null,
    };
  },
  driving_license: (text) => {
    // Indian DL format: 2 state letters + RTO code + year + serial, with
    // various separators, e.g. "MH12 20110012345", "DL-04 20200149646".
    const number = text.match(
      /\b([A-Z]{2}[-\s]?\d{1,2}[-\s]?\d{4}[-\s]?\d{6,7})\b/,
    );
    const name = text.match(/(?:Name)\s*[:\-]\s*([A-Za-z][A-Za-z .]{1,49})/i);
    const dob = text.match(
      /(?:DOB|Date\s?of\s?Birth)[:\s]*(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4})/i,
    );
    const validTill = text.match(
      /(?:Valid\s?(?:Till|Upto|Until)|Validity)[:\s]*(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4})/i,
    );
    const authority = text.match(
      /(?:Issuing\s?Authority|RTO)[:\s]+([A-Za-z0-9 ,.-]{3,50})/i,
    );
    return {
      document_number: number ? number[0].replace(/[\s-]+/g, "") : null,
      full_name: name ? name[1].trim() : null,
      date_of_birth: dob ? dob[1] : null,
      valid_till: validTill ? validTill[1] : null,
      issuing_authority: authority ? authority[1].trim() : null,
    };
  },
  bank_statement: (text) => {
    // Matches: "A/C No:", "A/c Number", "Acc No.", "Account Number:", etc.,
    // followed by a (possibly masked, e.g. XXXXXXXX1234) account number.
    const acct = text.match(
      /(?:A\/?c(?:count)?|Acc(?:ount)?)\.?\s?(?:No\.?|Number)?[:\s.-]*([X\d][X\d\s-]{4,20}\d)/i,
    );
    const ifsc =
      text.match(/IFSC\s*(?:Code)?[:\s]*([A-Z]{4}0[A-Z0-9]{6})/i) ||
      text.match(/\b[A-Z]{4}0[A-Z0-9]{6}\b/);
    // Bank name: grab the first short line that mentions "Bank" (headers like
    // "HDFC Bank Ltd.", "STATE BANK OF INDIA", "ICICI BANK" all land here).
    const bankLine = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find((l) => l.length > 0 && l.length <= 60 && /\bbank\b/i.test(l));
    // [^\n\r] instead of \s keeps this from swallowing the next line's field.
    const holder = text.match(
      /(?:Account\s?Holder(?:'s)?\s?Name|Customer\s?Name|Name)\s*[:\-]\s*([A-Za-z][A-Za-z .]{1,49})/i,
    );
    const balance = text.match(
      /(?:Closing|Available|Current)\s?Balance[:\s]*(?:₹|Rs\.?|INR)?\s?([\d,]+(?:\.\d{1,2})?)/i,
    );
    return {
      account_number: acct ? acct[1].replace(/\s+/g, "") : null,
      ifsc_code: ifsc ? ifsc[1] || ifsc[0] : null,
      bank_name: bankLine || null,
      account_holder_name: holder ? holder[1].trim() : null,
      closing_balance: balance ? balance[1] : null,
    };
  },
  insurance: (text) => {
    const policy = text.match(
      /Policy\s?(?:No\.?|Number)[:\s]*([A-Z0-9\-\/]{5,25})/i,
    );
    const sumInsured = text.match(AMOUNT_REGEX);
    return {
      policy_number: policy ? policy[1] : null,
      sum_insured: sumInsured ? sumInsured[0] : null,
    };
  },
  invoice: (text) => {
    const invoiceNo = text.match(
      /Invoice\s?(?:No\.?|Number)[:\s]*([A-Z0-9\-\/]{3,25})/i,
    );
    const total = text.match(AMOUNT_REGEX);
    return {
      invoice_number: invoiceNo ? invoiceNo[1] : null,
      total_amount: total ? total[total.length - 1] : null,
    };
  },
  generic: () => ({}),
};

function extractStructuredFields(text, docSubtype) {
  const subtypeFn =
    SUBTYPE_EXTRACTORS[docSubtype] || SUBTYPE_EXTRACTORS.generic;
  const dates = findAll(DATE_REGEX, text);
  const amounts = findAll(AMOUNT_REGEX, text);
  const emails = findAll(EMAIL_REGEX, text);
  const phones = findAll(PHONE_REGEX, text);

  const base = {
    dates_found: dates,
    amounts_found: amounts,
    emails_found: emails,
    phones_found: phones,
    // Best-guess single values, editable by the user:
    possible_issue_date: dates[0] || null,
    possible_expiry_date: dates.length > 1 ? dates[dates.length - 1] : null,
  };

  return { ...base, ...subtypeFn(text) };
}

/**
 * Full pipeline: buffer -> raw text -> structured fields.
 */
async function runExtraction({ buffer, mimeType, originalName, docSubtype }) {
  const { text, method, warning } = await extractRawText({
    buffer,
    mimeType,
    originalName,
  });
  const fields = extractStructuredFields(text || "", docSubtype);
  return {
    method,
    warning: warning || null,
    rawTextPreview: (text || "").slice(0, 4000), // cap what we store/show
    fields,
  };
}

module.exports = { runExtraction };
