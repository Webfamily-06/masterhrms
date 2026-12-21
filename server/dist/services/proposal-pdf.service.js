"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateSalesProposalPdf = generateSalesProposalPdf;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const pdfkit_1 = __importDefault(require("pdfkit"));
const media_service_1 = require("./media/media.service");
const ssrf_guard_service_1 = require("./security/ssrf-guard.service");
// Ensure serverless NFT bundles PDFKit's standard font metrics cleanly
try {
    require.resolve("pdfkit/js/standard-fonts/Helvetica.cjs");
    require.resolve("pdfkit/js/standard-fonts/HelveticaBold.cjs");
    require.resolve("pdfkit/js/standard-fonts/HelveticaOblique.cjs");
    require.resolve("pdfkit/js/standard-fonts/HelveticaBoldOblique.cjs");
}
catch {
    // Handled gracefully when running in bundled/standalone mode
}
function sanitizeHexColor(color, fallback = "#0D6EFD") {
    if (!color)
        return fallback;
    const trimmed = color.trim();
    if (/^#[0-9A-Fa-f]{6}$/.test(trimmed))
        return trimmed;
    if (/^#[0-9A-Fa-f]{3}$/.test(trimmed)) {
        return `#${trimmed[1]}${trimmed[1]}${trimmed[2]}${trimmed[2]}${trimmed[3]}${trimmed[3]}`;
    }
    return fallback;
}
function hexToSoftTint(hex, alpha = 0.09) {
    const clean = sanitizeHexColor(hex).slice(1);
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    const blend = (c) => Math.round(255 - (255 - c) * alpha);
    const toHex = (n) => n.toString(16).padStart(2, "0");
    return `#${toHex(blend(r))}${toHex(blend(g))}${toHex(blend(b))}`;
}
function formatPdfMoney(amount, currencySymbol, currencyCode) {
    const safe = Number.isFinite(Number(amount)) ? Number(amount) : 0;
    const formatted = safe.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
    // PDFKit Helvetica does not include the ₹ (U+20B9) glyph — render as clean "Rs." or ISO code
    const sym = (currencySymbol || "").trim();
    const code = (currencyCode || "").trim().toUpperCase();
    if (sym === "₹" || code === "INR") {
        return `Rs. ${formatted}`;
    }
    if (sym === "$" || sym === "€" || sym === "£" || sym === "CA$" || sym === "A$" || sym === "S$") {
        return `${sym}${formatted}`;
    }
    if (code) {
        return `${code} ${formatted}`;
    }
    return `$${formatted}`;
}
function getStatusPalette(status) {
    const s = String(status || "draft").toLowerCase();
    switch (s) {
        case "accepted":
            return { bg: "#ECFDF5", border: "#A7F3D0", text: "#047857", label: "ACCEPTED" };
        case "sent":
            return { bg: "#EFF6FF", border: "#BFDBFE", text: "#1D4ED8", label: "SENT" };
        case "rejected":
            return { bg: "#FFF1F2", border: "#FECDD3", text: "#BE123C", label: "REJECTED" };
        case "converted":
            return { bg: "#F5F3FF", border: "#DDD6FE", text: "#6D28D9", label: "CONVERTED" };
        default:
            return { bg: "#F1F5F9", border: "#CBD5E1", text: "#475569", label: "DRAFT" };
    }
}
async function resolveLogoBuffer(org) {
    if (org.logoBuffer && Buffer.isBuffer(org.logoBuffer)) {
        return org.logoBuffer;
    }
    const logoUrl = org.logoUrl?.trim();
    if (!logoUrl)
        return null;
    try {
        // Handle local /uploads/... paths safely within UPLOADS_ROOT
        if (logoUrl.startsWith("/uploads/") || logoUrl.startsWith("uploads/")) {
            const uploadsRoot = path_1.default.resolve((0, media_service_1.getUploadsRoot)());
            const cleanRel = logoUrl.replace(/^\/?uploads\/+/i, "");
            const localPath = path_1.default.resolve(uploadsRoot, cleanRel);
            if ((localPath === uploadsRoot || localPath.startsWith(uploadsRoot + path_1.default.sep)) &&
                fs_1.default.existsSync(localPath) &&
                /\.(png|jpe?g)$/i.test(localPath)) {
                return fs_1.default.readFileSync(localPath);
            }
        }
        // Handle remote PNG/JPEG URLs with SSRF protection and short timeout
        if (/^https?:\/\//i.test(logoUrl) && /\.(png|jpe?g)(\?|$)/i.test(logoUrl)) {
            const safe = await ssrf_guard_service_1.SsrfGuardService.assertSafeOutboundUrl(logoUrl, {
                allowHttpInDev: process.env.NODE_ENV !== "production",
            });
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 2500);
            try {
                const resp = await fetch(safe.url, { signal: controller.signal, redirect: "error" });
                if (resp.ok) {
                    const ct = resp.headers.get("content-type") || "";
                    if (/image\/(png|jpe?g)/i.test(ct)) {
                        const arr = await resp.arrayBuffer();
                        if (arr.byteLength > 0 && arr.byteLength <= 2_500_000) {
                            return Buffer.from(arr);
                        }
                    }
                }
            }
            finally {
                clearTimeout(timer);
            }
        }
    }
    catch {
        // Gracefully fall back to typography monogram
    }
    return null;
}
/**
 * Generates an executive, multi-page vector A4 PDF Buffer for a Sales Proposal using PDFKit.
 */
async function generateSalesProposalPdf(options) {
    const { proposal, organization, currencyCode, currencySymbol } = options;
    const logoBuffer = await resolveLogoBuffer(organization);
    const accent = sanitizeHexColor(organization.primaryColor, "#0D6EFD");
    const accentTint = hexToSoftTint(accent, 0.08);
    const accentBorder = hexToSoftTint(accent, 0.28);
    const statusStyle = getStatusPalette(proposal.status);
    const money = (n) => formatPdfMoney(n, currencySymbol, currencyCode);
    return new Promise((resolve, reject) => {
        try {
            const doc = new pdfkit_1.default({
                size: "A4",
                margin: 40,
                bufferPages: true,
                info: {
                    Title: `Sales Proposal #${proposal.proposalNo}`,
                    Author: organization.name || "Master HRMS",
                    Subject: `Sales Proposal #${proposal.proposalNo} for ${proposal.clientName}`,
                    Keywords: "sales proposal, quotation, masterhrms",
                },
            });
            const chunks = [];
            doc.on("data", (chunk) => chunks.push(chunk));
            doc.on("end", () => resolve(Buffer.concat(chunks)));
            doc.on("error", (err) => reject(err));
            const leftX = doc.page.margins.left;
            const contentWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
            const rightEdgeX = leftX + contentWidth;
            const bottomLimit = doc.page.height - 62;
            let y = 32;
            // ─────────────────────────────────────────────────────────────────
            // 1. TOP PRIMARY BRAND ACCENT BAR
            // ─────────────────────────────────────────────────────────────────
            doc.rect(leftX, y, contentWidth, 5).fill(accent);
            y += 18;
            // ─────────────────────────────────────────────────────────────────
            // 2. HEADER: ORGANIZATION (LEFT) & DOCUMENT TITLE + STATUS (RIGHT)
            // ─────────────────────────────────────────────────────────────────
            const headerTopY = y;
            let logoRendered = false;
            if (logoBuffer) {
                try {
                    doc.image(logoBuffer, leftX, y, { fit: [130, 38] });
                    logoRendered = true;
                }
                catch {
                    logoRendered = false;
                }
            }
            if (!logoRendered) {
                const orgLabel = (organization.name || "MASTER HRMS").trim();
                const initials = orgLabel
                    .split(/\s+/)
                    .filter(Boolean)
                    .slice(0, 2)
                    .map((w) => w[0])
                    .join("")
                    .toUpperCase() || "MH";
                doc.roundedRect(leftX, y, 36, 36, 8).fill(accent);
                doc
                    .font("Helvetica-Bold")
                    .fontSize(13)
                    .fillColor("#FFFFFF")
                    .text(initials, leftX, y + 11, { width: 36, align: "center" });
                doc
                    .font("Helvetica-Bold")
                    .fontSize(14)
                    .fillColor("#0F172A")
                    .text(orgLabel, leftX + 46, y + 2, { width: 250 });
                let orgSubY = y + 20;
                doc.font("Helvetica").fontSize(8.5).fillColor("#64748B");
                if (organization.address) {
                    doc.text(organization.address, leftX + 46, orgSubY, { width: 250 });
                    orgSubY += 12;
                }
                const contactLine = [organization.email, organization.phone].filter(Boolean).join("  •  ");
                if (contactLine) {
                    doc.text(contactLine, leftX + 46, orgSubY, { width: 250 });
                    orgSubY += 12;
                }
                if (organization.gstin) {
                    doc.font("Helvetica-Bold").fillColor("#334155").text(`Tax ID / GSTIN: ${organization.gstin}`, leftX + 46, orgSubY, { width: 250 });
                    orgSubY += 12;
                }
                y = Math.max(y + 42, orgSubY);
            }
            else {
                let orgSubY = y + 42;
                doc.font("Helvetica-Bold").fontSize(12).fillColor("#0F172A").text(organization.name || "Master HRMS", leftX, orgSubY, { width: 270 });
                orgSubY += 15;
                doc.font("Helvetica").fontSize(8.5).fillColor("#64748B");
                if (organization.address) {
                    doc.text(organization.address, leftX, orgSubY, { width: 270 });
                    orgSubY += 12;
                }
                const contactLine = [organization.email, organization.phone].filter(Boolean).join("  •  ");
                if (contactLine) {
                    doc.text(contactLine, leftX, orgSubY, { width: 270 });
                    orgSubY += 12;
                }
                y = orgSubY;
            }
            // Right Header Block: SALES PROPOSAL + #SP-... + Status Pill
            const rightBlockW = 210;
            const rightBlockX = rightEdgeX - rightBlockW;
            doc
                .font("Helvetica-Bold")
                .fontSize(9)
                .fillColor(accent)
                .text("SALES PROPOSAL", rightBlockX, headerTopY, { width: rightBlockW, align: "right", characterSpacing: 1.2 });
            doc
                .font("Helvetica-Bold")
                .fontSize(18)
                .fillColor("#0F172A")
                .text(`#${proposal.proposalNo}`, rightBlockX, headerTopY + 13, { width: rightBlockW, align: "right" });
            // Status pill badge
            const pillText = statusStyle.label;
            doc.font("Helvetica-Bold").fontSize(8);
            const pillW = Math.max(66, doc.widthOfString(pillText) + 20);
            const pillX = rightEdgeX - pillW;
            const pillY = headerTopY + 37;
            doc.roundedRect(pillX, pillY, pillW, 18, 4).fillAndStroke(statusStyle.bg, statusStyle.border);
            doc.fillColor(statusStyle.text).text(pillText, pillX, pillY + 5, { width: pillW, align: "center" });
            y = Math.max(y, pillY + 28) + 8;
            // Divider
            doc.strokeColor("#E2E8F0").lineWidth(1).moveTo(leftX, y).lineTo(rightEdgeX, y).stroke();
            y += 14;
            // ─────────────────────────────────────────────────────────────────
            // 3. TWO-COLUMN CUSTOMER & PROPOSAL METADATA CARD
            // ─────────────────────────────────────────────────────────────────
            const metaCardH = 86;
            doc.roundedRect(leftX, y, contentWidth, metaCardH, 8).fillAndStroke("#F8FAFC", "#E2E8F0");
            const colGap = 20;
            const halfW = (contentWidth - 32 - colGap) / 2;
            const col1X = leftX + 16;
            const col2X = col1X + halfW + colGap;
            // Left: Customer Info
            doc.font("Helvetica-Bold").fontSize(7.5).fillColor("#64748B").text("PREPARED FOR (CUSTOMER)", col1X, y + 12, { width: halfW });
            doc.font("Helvetica-Bold").fontSize(11.5).fillColor("#0F172A").text(proposal.clientName || "Valued Customer", col1X, y + 25, { width: halfW });
            let custY = y + 41;
            doc.font("Helvetica").fontSize(8.5).fillColor("#475569");
            if (proposal.clientEmail) {
                doc.text(proposal.clientEmail, col1X, custY, { width: halfW });
                custY += 13;
            }
            if (proposal.clientGstin) {
                doc.text(`GSTIN / Tax ID: ${proposal.clientGstin}`, col1X, custY, { width: halfW });
                custY += 13;
            }
            if (proposal.title && proposal.title !== `Sales Proposal for ${proposal.clientName}`) {
                doc.font("Helvetica-Oblique").fontSize(8).fillColor("#64748B").text(proposal.title, col1X, custY, { width: halfW, ellipsis: true });
            }
            // Vertical separator inside metadata box
            doc.strokeColor("#E2E8F0").lineWidth(0.75).moveTo(col2X - colGap / 2, y + 12).lineTo(col2X - colGap / 2, y + metaCardH - 12).stroke();
            // Right: 2x2 Proposal Details Grid
            const gridCellW = halfW / 2 - 4;
            const gCol1 = col2X;
            const gCol2 = col2X + gridCellW + 8;
            // Row 1
            doc.font("Helvetica").fontSize(7.5).fillColor("#64748B").text("PROPOSAL DATE", gCol1, y + 12, { width: gridCellW });
            doc.font("Helvetica-Bold").fontSize(9.5).fillColor("#0F172A").text(proposal.proposalDate || "—", gCol1, y + 23, { width: gridCellW });
            doc.font("Helvetica").fontSize(7.5).fillColor("#64748B").text("DUE DATE", gCol2, y + 12, { width: gridCellW });
            doc
                .font("Helvetica-Bold")
                .fontSize(9.5)
                .fillColor(proposal.isOverdue ? "#E11D48" : "#0F172A")
                .text(`${proposal.dueDate || "—"}${proposal.isOverdue ? " (Overdue)" : ""}`, gCol2, y + 23, { width: gridCellW });
            // Row 2
            doc.font("Helvetica").fontSize(7.5).fillColor("#64748B").text("WAREHOUSE", gCol1, y + 48, { width: gridCellW });
            doc.font("Helvetica-Bold").fontSize(9).fillColor(accent).text(proposal.warehouseName || "Main Fulfillment Center", gCol1, y + 59, { width: gridCellW, ellipsis: true });
            doc.font("Helvetica").fontSize(7.5).fillColor("#64748B").text("PAYMENT TERMS", gCol2, y + 48, { width: gridCellW });
            doc.font("Helvetica-Bold").fontSize(9).fillColor("#0F172A").text(proposal.terms || "Standard", gCol2, y + 59, { width: gridCellW, ellipsis: true });
            y += metaCardH + 20;
            // ─────────────────────────────────────────────────────────────────
            // 4. PROPOSAL LINE ITEMS TABLE (Multi-page aware)
            // ─────────────────────────────────────────────────────────────────
            doc.font("Helvetica-Bold").fontSize(10).fillColor("#0F172A").text("PROPOSAL ITEMS", leftX, y);
            y += 16;
            // Column layout summing to contentWidth (515.28pt on A4 with 40pt margins)
            const cols = [
                { key: "idx", label: "#", x: leftX, w: 22, align: "center" },
                { key: "product", label: "PRODUCT / DESCRIPTION", x: leftX + 22, w: 185, align: "left" },
                { key: "qty", label: "QTY", x: leftX + 207, w: 36, align: "center" },
                { key: "price", label: "UNIT PRICE", x: leftX + 243, w: 72, align: "right" },
                { key: "disc", label: "DISCOUNT", x: leftX + 315, w: 54, align: "right" },
                { key: "tax", label: "TAX", x: leftX + 369, w: 74, align: "right" },
                { key: "total", label: "TOTAL", x: leftX + 443, w: contentWidth - 443, align: "right" },
            ];
            const drawTableHeader = () => {
                doc.roundedRect(leftX, y, contentWidth, 24, 4).fill("#0F172A");
                doc.font("Helvetica-Bold").fontSize(7.5).fillColor("#FFFFFF");
                for (const col of cols) {
                    doc.text(col.label, col.x + 4, y + 8, { width: col.w - 8, align: col.align });
                }
                y += 26;
            };
            drawTableHeader();
            const items = Array.isArray(proposal.items) && proposal.items.length > 0
                ? proposal.items
                : [
                    {
                        id: "fallback",
                        name: proposal.title,
                        sku: "",
                        description: "",
                        quantity: 1,
                        unitPrice: proposal.subtotal || proposal.totalAmount,
                        discountPercent: 0,
                        discountAmount: proposal.discountTotal || 0,
                        taxes: [],
                        taxRate: 0,
                        taxAmount: proposal.taxTotal || 0,
                        lineSubtotal: proposal.subtotal || proposal.totalAmount,
                        lineTotal: proposal.totalAmount,
                    },
                ];
            items.forEach((item, index) => {
                // Measure dynamic row height
                doc.font("Helvetica-Bold").fontSize(9);
                const nameH = doc.heightOfString(item.name || "Item", { width: cols[1].w - 8 });
                let prodExtraH = 0;
                if (item.sku)
                    prodExtraH += 11;
                if (item.description) {
                    doc.font("Helvetica").fontSize(7.5);
                    prodExtraH += doc.heightOfString(item.description, { width: cols[1].w - 8 }) + 3;
                }
                const taxLines = Array.isArray(item.taxes) && item.taxes.length > 0
                    ? item.taxes.map((t) => `${t.name.includes("%") ? t.name : `${t.name} (${t.rate}%)`}`)
                    : [];
                let measuredTaxLinesH = 0;
                if (taxLines.length > 0) {
                    doc.font("Helvetica").fontSize(7.2);
                    for (const tl of taxLines) {
                        measuredTaxLinesH += doc.heightOfString(tl, { width: cols[5].w - 6 }) + 2;
                    }
                }
                const taxBlockH = taxLines.length > 0 ? measuredTaxLinesH + 14 : 14;
                const rowH = Math.max(34, nameH + prodExtraH + 14, taxBlockH + 14);
                // Page break if needed
                if (y + rowH > bottomLimit) {
                    doc.addPage();
                    y = 40;
                    drawTableHeader();
                }
                // Alternating row zebra background
                if (index % 2 === 1) {
                    doc.rect(leftX, y, contentWidth, rowH).fill("#F8FAFC");
                }
                // Row cells
                const rowTop = y + 7;
                // #
                doc.font("Helvetica").fontSize(8.5).fillColor("#64748B").text(String(index + 1), cols[0].x + 2, rowTop, {
                    width: cols[0].w - 4,
                    align: "center",
                });
                // Product + SKU + Description
                let pY = rowTop;
                doc.font("Helvetica-Bold").fontSize(9).fillColor("#0F172A").text(item.name || "Line Item", cols[1].x + 4, pY, {
                    width: cols[1].w - 8,
                });
                pY += nameH + 2;
                if (item.sku) {
                    doc.font("Helvetica").fontSize(7.5).fillColor("#475569").text(`SKU: ${item.sku}`, cols[1].x + 4, pY, {
                        width: cols[1].w - 8,
                    });
                    pY += 10;
                }
                if (item.description) {
                    doc.font("Helvetica").fontSize(7.5).fillColor("#64748B").text(item.description, cols[1].x + 4, pY, {
                        width: cols[1].w - 8,
                    });
                }
                // Qty
                doc.font("Helvetica-Bold").fontSize(8.5).fillColor("#0F172A").text(String(item.quantity), cols[2].x + 2, rowTop, {
                    width: cols[2].w - 4,
                    align: "center",
                });
                // Unit Price
                doc.font("Helvetica").fontSize(8.5).fillColor("#0F172A").text(money(item.unitPrice), cols[3].x + 4, rowTop, {
                    width: cols[3].w - 8,
                    align: "right",
                });
                // Discount
                if (item.discountPercent > 0) {
                    doc.font("Helvetica-Bold").fontSize(8).fillColor("#E11D48").text(`${item.discountPercent}%`, cols[4].x + 4, rowTop, {
                        width: cols[4].w - 8,
                        align: "right",
                    });
                    doc.font("Helvetica").fontSize(7).fillColor("#94A3B8").text(`-${money(item.discountAmount)}`, cols[4].x + 4, rowTop + 11, {
                        width: cols[4].w - 8,
                        align: "right",
                    });
                }
                else {
                    doc.font("Helvetica").fontSize(8.5).fillColor("#94A3B8").text("—", cols[4].x + 4, rowTop, {
                        width: cols[4].w - 8,
                        align: "right",
                    });
                }
                // Tax
                if (taxLines.length > 0) {
                    let tY = rowTop;
                    doc.font("Helvetica").fontSize(7.2).fillColor("#475569");
                    for (const tl of taxLines) {
                        const lineH = doc.heightOfString(tl, { width: cols[5].w - 6 });
                        doc.text(tl, cols[5].x + 2, tY, { width: cols[5].w - 6, align: "right" });
                        tY += lineH + 2;
                    }
                    doc.font("Helvetica-Bold").fontSize(8).fillColor("#0F172A").text(money(item.taxAmount), cols[5].x + 2, tY + 1, {
                        width: cols[5].w - 6,
                        align: "right",
                    });
                }
                else if (item.taxAmount > 0) {
                    doc.font("Helvetica").fontSize(8.5).fillColor("#475569").text(money(item.taxAmount), cols[5].x + 2, rowTop, {
                        width: cols[5].w - 6,
                        align: "right",
                    });
                }
                else {
                    doc.font("Helvetica").fontSize(8.5).fillColor("#94A3B8").text("—", cols[5].x + 2, rowTop, {
                        width: cols[5].w - 6,
                        align: "right",
                    });
                }
                // Line Total
                doc.font("Helvetica-Bold").fontSize(9).fillColor("#0F172A").text(money(item.lineTotal), cols[6].x + 4, rowTop, {
                    width: cols[6].w - 6,
                    align: "right",
                });
                y += rowH;
                doc.strokeColor("#E2E8F0").lineWidth(0.5).moveTo(leftX, y).lineTo(rightEdgeX, y).stroke();
            });
            y += 16;
            // ─────────────────────────────────────────────────────────────────
            // 5. SUMMARY TOTALS (RIGHT) + NOTES & TERMS (LEFT)
            // ─────────────────────────────────────────────────────────────────
            const summaryBoxW = 225;
            const summaryBoxX = rightEdgeX - summaryBoxW;
            const notesBoxW = contentWidth - summaryBoxW - 18;
            const summaryNeededH = 126;
            if (y + summaryNeededH > bottomLimit) {
                doc.addPage();
                y = 40;
            }
            const sectionStartY = y;
            // Left: Additional Notes & Terms
            let leftBlockEndY = sectionStartY;
            if (proposal.notes || proposal.terms) {
                const notesText = proposal.notes || "Thank you for the opportunity to work together.";
                doc.font("Helvetica").fontSize(8.5);
                const notesH = doc.heightOfString(notesText, { width: notesBoxW - 22 });
                const boxH = Math.max(78, notesH + 44);
                doc.roundedRect(leftX, sectionStartY, notesBoxW, boxH, 6).fillAndStroke("#F8FAFC", "#E2E8F0");
                doc.rect(leftX, sectionStartY, 3, boxH).fill(accent);
                doc.font("Helvetica-Bold").fontSize(8).fillColor("#0F172A").text("ADDITIONAL NOTES & TERMS", leftX + 12, sectionStartY + 11, {
                    width: notesBoxW - 20,
                });
                doc.font("Helvetica").fontSize(8.5).fillColor("#475569").text(notesText, leftX + 12, sectionStartY + 25, {
                    width: notesBoxW - 20,
                });
                if (proposal.terms) {
                    doc
                        .font("Helvetica-Bold")
                        .fontSize(8)
                        .fillColor("#334155")
                        .text(`Payment Terms: ${proposal.terms}`, leftX + 12, sectionStartY + boxH - 18, { width: notesBoxW - 20 });
                }
                leftBlockEndY = sectionStartY + boxH;
            }
            // Right: Totals Card
            let sY = sectionStartY;
            const drawSummaryRow = (label, val, color = "#0F172A", bold = false) => {
                doc.font("Helvetica").fontSize(9).fillColor("#64748B").text(label, summaryBoxX + 10, sY, { width: 95 });
                doc
                    .font(bold ? "Helvetica-Bold" : "Helvetica")
                    .fontSize(9)
                    .fillColor(color)
                    .text(val, summaryBoxX + 105, sY, { width: summaryBoxW - 115, align: "right" });
                sY += 18;
            };
            drawSummaryRow("Subtotal", money(proposal.subtotal), "#0F172A", true);
            if (proposal.discountTotal > 0) {
                drawSummaryRow("Discount", `-${money(proposal.discountTotal)}`, "#E11D48", true);
            }
            drawSummaryRow("Tax", money(proposal.taxTotal), "#0F172A", true);
            sY += 4;
            // Highlighted Total Box
            doc.roundedRect(summaryBoxX, sY, summaryBoxW, 38, 6).fillAndStroke(accentTint, accentBorder);
            doc.font("Helvetica-Bold").fontSize(9.5).fillColor("#0F172A").text("TOTAL AMOUNT", summaryBoxX + 12, sY + 13, { width: 95 });
            doc.font("Helvetica-Bold").fontSize(13.5).fillColor(accent).text(money(proposal.totalAmount), summaryBoxX + 102, sY + 11, {
                width: summaryBoxW - 114,
                align: "right",
            });
            sY += 44;
            if (proposal.balance !== proposal.totalAmount) {
                drawSummaryRow("Balance Due", money(proposal.balance), "#334155", true);
            }
            y = Math.max(leftBlockEndY, sY) + 26;
            // ─────────────────────────────────────────────────────────────────
            // 6. SIGNATURE & ACCEPTANCE BLOCK
            // ─────────────────────────────────────────────────────────────────
            if (y + 68 > bottomLimit) {
                doc.addPage();
                y = 48;
            }
            const sigW = (contentWidth - 40) / 2;
            doc.strokeColor("#CBD5E1").lineWidth(0.75).moveTo(leftX, y + 36).lineTo(leftX + sigW, y + 36).stroke();
            doc.font("Helvetica-Bold").fontSize(8.5).fillColor("#0F172A").text("Authorized Signatory", leftX, y + 42, { width: sigW });
            doc.font("Helvetica").fontSize(7.5).fillColor("#64748B").text(organization.name || "Master HRMS", leftX, y + 54, { width: sigW });
            const sig2X = leftX + sigW + 40;
            doc.strokeColor("#CBD5E1").lineWidth(0.75).moveTo(sig2X, y + 36).lineTo(sig2X + sigW, y + 36).stroke();
            doc.font("Helvetica-Bold").fontSize(8.5).fillColor("#0F172A").text("Customer Acceptance & Date", sig2X, y + 42, { width: sigW });
            doc.font("Helvetica").fontSize(7.5).fillColor("#64748B").text(proposal.clientName || "Customer", sig2X, y + 54, { width: sigW });
            // ─────────────────────────────────────────────────────────────────
            // 7. FOOTER ON EVERY PAGE (zero bottom margin temporarily so PDFKit never spawns blank overflow pages)
            // ─────────────────────────────────────────────────────────────────
            const pageRange = doc.bufferedPageRange();
            const generatedDate = new Date().toISOString().slice(0, 10);
            for (let i = pageRange.start; i < pageRange.start + pageRange.count; i++) {
                doc.switchToPage(i);
                const savedBottomMargin = doc.page.margins.bottom;
                doc.page.margins.bottom = 0;
                const footerY = doc.page.height - 32;
                doc.strokeColor("#E2E8F0").lineWidth(0.5).moveTo(leftX, footerY - 8).lineTo(rightEdgeX, footerY - 8).stroke();
                doc
                    .font("Helvetica")
                    .fontSize(7.5)
                    .fillColor("#94A3B8")
                    .text(`${organization.name || "Master HRMS"}  •  Proposal #${proposal.proposalNo}  •  Generated ${generatedDate}`, leftX, footerY, { width: contentWidth - 90, lineBreak: false });
                doc
                    .font("Helvetica")
                    .fontSize(7.5)
                    .fillColor("#94A3B8")
                    .text(`Page ${i + 1} of ${pageRange.count}`, rightEdgeX - 80, footerY, {
                    width: 80,
                    align: "right",
                    lineBreak: false,
                });
                doc.page.margins.bottom = savedBottomMargin;
            }
            doc.end();
        }
        catch (err) {
            reject(err);
        }
    });
}
