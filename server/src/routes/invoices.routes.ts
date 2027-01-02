import { Router, Response } from "express";
import crypto from "crypto";
import { prisma, rawPrisma } from "../prisma";
import { resolvePartnerScope } from "../services/partner-portal-auth.service";
import { requireAuth, requirePermission, AuthRequest } from "../middleware/auth";
import { sensitiveEndpointLimiter } from "../middleware/security-hardening.middleware";
import { matchesPermissionCode } from "../lib/permission-matcher";
import { verifyToken } from "../lib/jwt";
import { getJwtSecret } from "../lib/crypto-config";
import {
  computeRemainingDuePaise,
  signInvoiceOrderBinding,
  verifyInvoiceOrderBinding,
} from "../lib/invoice-payment-binding";
import { SettingsService } from "../services/settings/settings.service";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { autoPostSaleToLedger, autoPostCustomerPaymentToLedger, PeriodPostingError } from "../services/ledger-posting.service";
import { InventoryMovementService } from "../services/inventory-movement.service";
import { STOCK_MOVEMENT_TYPES } from "../services/inventory-movement.types";
import { InsufficientStockError } from "../services/inventory-movement.errors";
import { Prisma } from "@prisma/client";
import {
  generateInvoiceFromRecurringSchedule,
  processDueRecurringInvoices,
  calculateNextBillingDate,
} from "../services/recurring-invoice.service";
import { CompanyProfileService } from "../services/company-profile/company-profile.service";
import { requireCoreModule } from "../middleware/entitlements";
import { AuditService } from "../services/audit.service";
import { OutboxService } from "../services/outbox.service";
import Decimal from "decimal.js";
import {
  FiscalEinvoiceService,
  FiscalEinvoiceError,
  FiscalInvoiceInput,
  EU_EN16931_CUSTOMIZATION_ID,
  ZATCA_GENESIS_PIH,
  UUID_REGEX,
} from "../services/fiscal-einvoice.service";
import {
  getTenantTemplateSettings,
  saveTenantTemplateSettings,
  generateThemedInvoicePdf,
  VALID_INVOICE_TEMPLATE_IDS,
  VALID_RECEIPT_TEMPLATE_IDS,
  type InvoiceTemplateId,
} from "../services/invoice-template.service";
import { sendMail } from "../services/email/mail-delivery.service";
import { MailDeliveryError } from "../services/email/mail-hybrid.types";
import { resolveSafeTake, resolveSafeSkip } from "../lib/pagination";

export const invoicesRouter = Router();

// Enforce requireAuth, resolveTenantContext, and product_finance entitlement on all non-public invoice routes
invoicesRouter.use((req, res, next) => {
  if (req.path.startsWith("/public")) {
    return next();
  }
  return requireAuth(req as AuthRequest, res, () => {
    return resolveTenantContext(req as any, res, (err?: any) => {
      if (err) return next(err);
      if (req.path.startsWith("/template-settings")) {
        return next();
      }
      return requireCoreModule("finance")(req as any, res, next);
    });
  });
});

// ==========================================
// TENANT INVOICE & POS RECEIPT TEMPLATE SETTINGS
// ==========================================

// GET /api/invoices/template-settings - Fetch tenant active invoice & receipt template configuration + live branding
invoicesRouter.get("/template-settings", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context required" });
    }
    const result = await getTenantTemplateSettings(tenantId);
    return res.json({
      success: true,
      config: result.config,
      organization: result.organization,
      availableInvoiceTemplates: VALID_INVOICE_TEMPLATE_IDS,
      availableReceiptTemplates: VALID_RECEIPT_TEMPLATE_IDS,
    });
  } catch (err: any) {
    console.error("Invoice template-settings GET error:", err);
    return res.status(500).json({ error: err.message || "Failed to load invoice template settings" });
  }
});

// PUT /api/invoices/template-settings - Workspace Admin or Finance Admin saves active invoice & receipt templates
invoicesRouter.put("/template-settings", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context required" });
    }
    const denied = Array.isArray(req.user?.deniedPermissions) ? req.user!.deniedPermissions : [];
    if (
      denied.length > 0 &&
      (matchesPermissionCode("tenant.settings.manage", denied) ||
        matchesPermissionCode("finance.invoices.manage", denied) ||
        matchesPermissionCode("finance.invoices.edit", denied))
    ) {
      return res.status(403).json({
        error: "Forbidden: Invoice template update permission is explicitly denied for your account.",
        code: "RBAC_EXPLICIT_DENY",
      });
    }

    const roles = (req.user?.roles || []).map((r) => String(r).toLowerCase().replace(/[-_ ]/g, ""));
    const wsRole = String((req.user as any)?.workspaceRole || "").toLowerCase().replace(/[-_ ]/g, "");
    const perms = (req.user?.permissions || []).map((p) => String(p).toLowerCase().trim());
    const allowedRoles = [
      "superadmin",
      "admin",
      "tenantadmin",
      "workspaceadmin",
      "organizationadmin",
      "companyadmin",
      "owner",
      "administrator",
      "financeadmin",
      "financemanager",
      "accountant",
      "cfo",
    ];
    const isAuthorized =
      roles.some((r) => allowedRoles.includes(r)) ||
      (wsRole && allowedRoles.includes(wsRole)) ||
      perms.includes("*") ||
      perms.includes("tenant.settings.manage") ||
      perms.includes("finance.invoices.manage") ||
      perms.includes("finance.settings.manage");
    if (!isAuthorized) {
      return res.status(403).json({
        error: "Forbidden: Only workspace administrators or finance administrators can update invoice & receipt templates.",
        code: "FINANCE_OR_WORKSPACE_ADMIN_REQUIRED",
      });
    }

    const previous = await getTenantTemplateSettings(tenantId).catch(() => null);
    const result = await saveTenantTemplateSettings(tenantId, req.body || {}, req.user?.userId || req.user?.id || null);

    await AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || req.user?.id || "SYSTEM",
      actorEmail: req.user?.email || null,
      action: "invoice.template_settings_updated",
      entityType: "InvoiceTemplateSettings",
      entityId: tenantId,
      oldState: previous?.config || null,
      newState: result.config,
    }).catch(() => {});

    return res.json({
      success: true,
      message: "Invoice & receipt template settings updated across your workspace.",
      config: result.config,
      organization: result.organization,
    });
  } catch (err: any) {
    console.error("Invoice template-settings PUT error:", err);
    return res.status(500).json({ error: err.message || "Failed to save invoice template settings" });
  }
});

// POST /api/invoices/template-settings/sample-pdf - Preview any template as a real A4 PDF using live tenant branding
invoicesRouter.post("/template-settings/sample-pdf", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context required" });

    const { config: savedConfig, organization } = await getTenantTemplateSettings(tenantId);
    const body = req.body || {};
    const effectiveConfig = {
      ...savedConfig,
      ...(body.config || {}),
      invoiceTemplateId: VALID_INVOICE_TEMPLATE_IDS.includes(body.templateId as InvoiceTemplateId)
        ? (body.templateId as InvoiceTemplateId)
        : VALID_INVOICE_TEMPLATE_IDS.includes(body.config?.invoiceTemplateId as InvoiceTemplateId)
          ? (body.config.invoiceTemplateId as InvoiceTemplateId)
          : savedConfig.invoiceTemplateId,
    };

    const primaryColor = typeof body.primaryColor === "string" ? body.primaryColor : undefined;
    const sampleInvoice = body.sampleInvoice || {
      documentLabel: effectiveConfig.invoiceTemplateId === "gst-tax-pro" ? "TAX INVOICE" : "INVOICE",
      invoiceNo: `INV-${new Date().getFullYear()}-0101`,
      status: "PAID",
      issueDate: new Date().toISOString().slice(0, 10),
      dueDate: new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10),
      customerName: "Apex Global Enterprises",
      customerEmail: "billing@apexglobal.com",
      customerAddress: "400 Commerce Boulevard, Business District",
      customerGstin: "29AABCA8095Q1Z5",
      paymentMethod: "Bank Transfer / UPI",
      subtotal: 42500,
      discountTotal: 2500,
      cgst: 3600,
      sgst: 3600,
      igst: 0,
      taxTotal: 7200,
      grandTotal: 47200,
      paidAmount: 47200,
      balanceDue: 0,
      notes: effectiveConfig.defaultNotes,
      terms: effectiveConfig.defaultTerms,
      currencyCode: organization.currency || "INR",
      items: [
        { name: "Enterprise Cloud License (Annual)", sku: "LIC-ENT-01", hsnSac: "998314", quantity: 1, unitPrice: 25000, taxRate: 18, taxAmount: 4500, lineTotal: 29500 },
        { name: "Implementation & Onboarding Services", sku: "SVC-IMP-02", hsnSac: "998313", quantity: 1, unitPrice: 12500, discountAmount: 2500, taxRate: 18, taxAmount: 1800, lineTotal: 11800 },
        { name: "Priority Support Add-on", sku: "SUP-24X7", hsnSac: "998316", quantity: 2, unitPrice: 2500, taxRate: 18, taxAmount: 900, lineTotal: 5900 },
      ],
    };

    const pdfBuf = await generateThemedInvoicePdf({
      invoice: sampleInvoice,
      organization,
      config: effectiveConfig,
      workspacePrimaryColor: primaryColor,
    });

    const sampleFileName = `Invoice-Template-${effectiveConfig.invoiceTemplateId}.pdf`;
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${sampleFileName}"; filename*=UTF-8''${encodeURIComponent(sampleFileName)}`);
    res.setHeader("Access-Control-Expose-Headers", "Content-Disposition");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Length", String(pdfBuf.length));
    return res.send(pdfBuf);
  } catch (err: any) {
    console.error("Sample Invoice PDF error:", err);
    return res.status(500).json({ error: err.message || "Failed to generate sample template PDF" });
  }
});

// GET /api/invoices - List formal invoices from Sale table or fallback
invoicesRouter.get("/", requireAuth, requirePermission("finance.invoices.view"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const saleWhere: any = { tenantId };
    const partnerScope = await resolvePartnerScope(req.user);
    if (partnerScope.isPartner) {
      if (partnerScope.blocked || partnerScope.kind !== "customer" || !partnerScope.customerId) {
        return res.json([]);
      }
      saleWhere.customerId = partnerScope.customerId;
    }

    const sales = await prisma.sale.findMany({
      where: saleWhere,
      include: {
        customer: true,
        details: true,
        payments: true,
      },
      orderBy: { createdAt: "desc" },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    if (sales.length > 0) {
      const formatted = sales.map((s) => ({
        id: s.id,
        number: s.invoiceNo,
        invoiceNo: s.invoiceNo,
        date: s.date.toISOString(),
        dueDate: s.dueDate ? s.dueDate.toISOString() : s.date.toISOString(),
        client: s.customerName || s.customer?.name || "Walk-in Customer",
        client_gstin: s.customerGstin || s.customer?.gstin || "",
        clientGstin: s.customerGstin || s.customer?.gstin || "",
        client_address: s.customer?.address || "",
        clientAddress: s.customer?.address || "",
        client_email: s.customer?.email || "",
        clientEmail: s.customer?.email || "",
        status: s.paymentStatus === "paid" ? "paid" : "sent",
        tax_mode: s.taxMode || "sgst_cgst",
        taxMode: s.taxMode || "sgst_cgst",
        subtotal: Number(s.subtotal),
        total_gst: Number(s.totalTax),
        totalGst: Number(s.totalTax),
        cgst: Number(s.cgst),
        sgst: Number(s.sgst),
        igst: Number(s.igst),
        total: Number(s.total),
        amount: Number(s.total),
        notes: s.notes || "",
        terms: "Standard 30 days payment terms",
        paidAt: s.payments[0]?.paidAt ? s.payments[0].paidAt.toISOString() : undefined,
        created_at: s.createdAt.toISOString(),
        lines: s.details.map((d) => ({
          id: d.productId,
          description: d.productName,
          hsn_sac: d.hsnSac || "",
          qty: d.quantity,
          unit: d.unit || "Pcs",
          rate: Number(d.price),
          gst_rate: Number(d.taxRate),
          amount: Number(d.price) * d.quantity,
          gst_amount: Number(d.taxAmount),
        })),
      }));
      return res.json(formatted);
    }

    // Fallback to cmsPage if no relational sales yet
    const slug = `system-invoices-records-${tenantId}`;
    const page = await prisma.cmsPage.findUnique({ where: { slug } });
    const list = page?.content && Array.isArray(page.content) ? page.content : [];
    return res.json(list);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
});

// POST /api/invoices - Create formal invoice (persists in Sale table and SaleDetail lines)
invoicesRouter.post("/", requireAuth, requirePermission("finance.invoices.create"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const body = req.body;

    const count = await prisma.sale.count({ where: { tenantId } });
    const invoiceNo = body.number || body.invoiceNo || `INV-${new Date().getFullYear()}-${String(count + 1).padStart(4, "0")}`;

    const lines: any[] = Array.isArray(body.lines) ? body.lines : [];
    const subtotal = Number(body.subtotal || lines.reduce((acc, l) => acc + (Number(l.rate || l.unitPrice || 0) * Number(l.qty || l.quantity || 1) - Number(l.discount || 0)), 0));

    // Determine Indian GST mode (Intra-state CGST+SGST vs Inter-state IGST)
    const clientGstin = (body.client_gstin || body.clientGstin || "").trim();
    const customerState = body.customerState || body.clientState || (clientGstin.length >= 2 ? clientGstin.slice(0, 2) : "");
    // Dynamically resolve seller state code from persisted GSTRegistration / CompanyProfile (Phase 2 Wave 2.1)
    let companyState = body.companyState;
    if (!companyState) {
      try {
        const companyProfile = await CompanyProfileService.getProfile(tenantId);
        const primaryGst = companyProfile?.gstRegistrations?.find((g: any) => g.isPrimary && g.status === "ACTIVE");
        companyState = primaryGst?.stateCode || companyProfile?.registeredStateCode || "29";
      } catch {
        companyState = "29";
      }
    }
    let taxMode: "sgst_cgst" | "igst" = body.taxMode || body.tax_mode;

    if (!taxMode) {
      if (customerState && customerState !== companyState) {
        taxMode = "igst";
      } else {
        taxMode = "sgst_cgst";
      }
    }

    // Calculate line-level taxes if not provided directly
    let calculatedTotalTax = 0;
    for (const l of lines) {
      const lineQty = Number(l.qty || l.quantity || 1);
      const lineRate = Number(l.rate || l.unitPrice || 0);
      const lineTaxRate = Number(l.gst_rate !== undefined ? l.gst_rate : l.taxRate || 0);
      const lineTaxAmt = Number(l.gst_amount !== undefined ? l.gst_amount : l.taxAmount || (lineRate * lineQty * (lineTaxRate / 100)));
      calculatedTotalTax += lineTaxAmt;
    }

    const totalTax = Number(body.totalTax !== undefined ? body.totalTax : body.total_gst !== undefined ? body.total_gst : calculatedTotalTax);

    let cgst = Number(body.cgst || 0);
    let sgst = Number(body.sgst || 0);
    let igst = Number(body.igst || 0);

    if (cgst === 0 && sgst === 0 && igst === 0 && totalTax > 0) {
      if (taxMode === "igst") {
        igst = totalTax;
      } else {
        cgst = Math.round((totalTax / 2) * 100) / 100;
        sgst = Math.round((totalTax / 2) * 100) / 100;
      }
    }

    const total = Number(body.total || body.amount || (subtotal + cgst + sgst + igst));

    // Check optional customer relation
    let customerId = body.customerId || null;
    if (!customerId && (body.client || body.customerName)) {
      const existingCustomer = await prisma.customer.findFirst({
        where: { tenantId, name: body.client || body.customerName },
      });
      if (existingCustomer) customerId = existingCustomer.id;
    }

    const { sale, formattedLines } = await prisma.$transaction(async (tx) => {
      const createdSale = await tx.sale.create({
        data: {
          tenantId,
          invoiceNo,
          type: "invoice",
          customerId,
          warehouseId: body.warehouseId || null,
          customerName: body.client || body.customerName || "B2B Client",
          customerGstin: clientGstin,
          subtotal,
          taxMode,
          cgst,
          sgst,
          igst,
          totalTax: cgst + sgst + igst,
          total,
          paidAmount: body.status === "paid" ? total : 0,
          paymentStatus: body.status === "paid" ? "paid" : "unpaid",
          notes: body.notes || "",
          dueDate: body.dueDate ? new Date(body.dueDate) : null,
          date: body.date ? new Date(body.date) : new Date(),
        },
      });

      const lineOut: any[] = [];
      for (const l of lines) {
        const lineName = l.description || l.name || "Item";
        let pId = l.productId || l.id;

        let prod = pId ? await tx.product.findFirst({ where: { id: pId, tenantId } }) : null;
        if (!prod) {
          prod = await tx.product.findFirst({ where: { tenantId, name: lineName } });
        }
        if (!prod) {
          prod = await tx.product.create({
            data: {
              tenantId,
              name: lineName,
              sku: l.sku || `INV-${Date.now().toString().slice(-6)}-${Math.random().toString(36).slice(2, 6)}`,
              purchasePrice: 0,
              salePrice: Number(l.rate || l.unitPrice || 0),
              lowStockThreshold: 0,
            },
          });
        }

        const lineQty = Number(l.qty || l.quantity || 1);
        const lineRate = Number(l.rate || l.unitPrice || 0);
        const lineTaxRate = Number(l.gst_rate !== undefined ? l.gst_rate : l.taxRate || 0);
        const lineTaxAmt = Number(l.gst_amount !== undefined ? l.gst_amount : l.taxAmount || (lineRate * lineQty * (lineTaxRate / 100)));
        const lineDiscount = Number(l.discount || 0);
        const lineSubtotal = (lineRate * lineQty) - lineDiscount + lineTaxAmt;

        const detail = await tx.saleDetail.create({
          data: {
            saleId: createdSale.id,
            productId: prod.id,
            productName: lineName,
            sku: l.sku || prod.sku,
            hsnSac: l.hsn_sac || l.hsnSac || null,
            unit: l.unit || "Pcs",
            price: lineRate,
            quantity: lineQty,
            taxRate: lineTaxRate,
            taxAmount: lineTaxAmt,
            discount: lineDiscount,
            subtotal: lineSubtotal,
          },
        });

        lineOut.push({
          id: detail.productId,
          description: detail.productName,
          hsn_sac: detail.hsnSac || "",
          qty: detail.quantity,
          unit: detail.unit || "Pcs",
          rate: Number(detail.price),
          gst_rate: Number(detail.taxRate),
          amount: Number(detail.price) * detail.quantity,
          gst_amount: Number(detail.taxAmount),
        });
      }

      return { sale: createdSale, formattedLines: lineOut };
    });

    // ⚡ Auto-post to Double-Entry General Ledger
    autoPostSaleToLedger({
      tenantId,
      saleId: sale.id,
      invoiceNo,
      total,
      subtotal,
      totalTax: cgst + sgst + igst,
      paymentMode: body.paymentMode || "Bank Transfer",
      isPaid: body.status === "paid",
    }).catch((e) => console.error("Auto-post invoice to ledger error:", e));

    await AuditService.logMutation({
      tenantId,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "finance.invoice.created",
      entityType: "Sale",
      entityId: sale.id,
      newState: { invoiceNo, total, customerName: sale.customerName, paymentStatus: sale.paymentStatus },
    }).catch(() => {});

    await OutboxService.createOutboxEvent({
      tenantId,
      eventType: "finance.invoice.created",
      entityType: "invoice",
      entityId: sale.id,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      payload: { invoiceNo, total, status: sale.paymentStatus, customerName: sale.customerName },
    }).catch(() => {});

    return res.status(201).json({
      ...body,
      id: sale.id,
      number: invoiceNo,
      invoiceNo,
      date: sale.date.toISOString(),
      dueDate: sale.dueDate ? sale.dueDate.toISOString() : sale.date.toISOString(),
      client: sale.customerName,
      client_gstin: sale.customerGstin,
      tax_mode: sale.taxMode,
      taxMode: sale.taxMode,
      subtotal: Number(sale.subtotal),
      cgst: Number(sale.cgst),
      sgst: Number(sale.sgst),
      igst: Number(sale.igst),
      total_gst: Number(sale.totalTax),
      totalGst: Number(sale.totalTax),
      total: Number(sale.total),
      amount: Number(sale.total),
      status: sale.paymentStatus,
      lines: formattedLines,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
});

// ─── RECURRING INVOICES ENDPOINTS (A14) ──────────────────────────────────────────

// GET /api/invoices/recurring - List recurring invoice schedules
invoicesRouter.get("/recurring", requireAuth, requirePermission("finance.invoices.view"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const {
      search,
      status,
      cycle,
      startDate,
      endDate,
      sortBy = "newest",
      page = "1",
      limit = "10",
    } = req.query;

    const pageNum = Math.max(1, parseInt(page as string, 10) || 1);
    const take = Math.max(1, Math.min(100, parseInt(limit as string, 10) || 10));
    const skip = (pageNum - 1) * take;

    const where: Prisma.RecurringInvoiceWhereInput = {
      tenantId,
    };

    if (search && typeof search === "string" && search.trim()) {
      const q = search.trim();
      where.OR = [
        { recurringInvoiceNo: { contains: q } },
        { customerName: { contains: q } },
        { reference: { contains: q } },
      ];
    }

    if (status && typeof status === "string" && status.trim() && status !== "all") {
      where.status = { equals: status.trim() };
    }

    if (cycle && typeof cycle === "string" && cycle.trim() && cycle !== "all") {
      where.cycle = { equals: cycle.trim() };
    }

    if (startDate && typeof startDate === "string") {
      where.nextIssueDate = {
        ...(where.nextIssueDate as Prisma.DateTimeFilter || {}),
        gte: new Date(startDate),
      };
    }
    if (endDate && typeof endDate === "string") {
      where.nextIssueDate = {
        ...(where.nextIssueDate as Prisma.DateTimeFilter || {}),
        lte: new Date(endDate),
      };
    }

    // Determine sorting
    let orderBy: Prisma.RecurringInvoiceOrderByWithRelationInput = { createdAt: "desc" };
    switch (sortBy) {
      case "oldest":
        orderBy = { createdAt: "asc" };
        break;
      case "az":
        orderBy = { customerName: "asc" };
        break;
      case "za":
        orderBy = { customerName: "desc" };
        break;
      case "high":
        orderBy = { totalAmount: "desc" };
        break;
      case "low":
        orderBy = { totalAmount: "asc" };
        break;
      case "newest":
      default:
        orderBy = { createdAt: "desc" };
        break;
    }

    const [total, records, allActive] = await Promise.all([
      prisma.recurringInvoice.count({ where }),
      prisma.recurringInvoice.findMany({
        where,
        include: { items: true, customer: true },
        orderBy,
        skip,
        take,
      }),
      // @bounded-exception: financial-summary-aggregation — Full tenant active recurring invoice totals needed alongside paginated list
      prisma.recurringInvoice.findMany({
        where: { tenantId },
        select: { status: true, totalAmount: true, cycle: true },
      }),
    ]);

    const formatted = records.map((r) => ({
      id: r.id,
      recurringInvoiceNo: r.recurringInvoiceNo,
      customerName: r.customerName,
      customerEmail: r.customerEmail,
      customerAddress: r.customerAddress,
      customerId: r.customerId,
      cycle: r.cycle,
      startDate: r.startDate.toISOString(),
      dueDate: r.dueDate?.toISOString() || null,
      nextIssueDate: r.nextIssueDate.toISOString(),
      endDate: r.endDate?.toISOString() || null,
      status: r.status,
      subtotal: Number(r.subtotal),
      taxRate: Number(r.taxRate),
      taxAmount: Number(r.taxAmount),
      discountRate: Number(r.discountRate),
      discountAmount: Number(r.discountAmount),
      shippingCharge: Number(r.shippingCharge),
      totalAmount: Number(r.totalAmount),
      issuesSentCount: r.issuesSentCount,
      lastIssueDate: r.lastIssueDate?.toISOString() || null,
      notes: r.notes,
      terms: r.terms,
      reference: r.reference,
      items: r.items.map((it) => ({
        id: it.id,
        description: it.description,
        quantity: it.quantity,
        unitPrice: Number(it.unitPrice),
        discount: Number(it.discount),
        amount: Number(it.amount),
      })),
    }));

    res.json({
      data: formatted,
      pagination: {
        total,
        page: pageNum,
        limit: take,
        totalPages: Math.ceil(total / take),
      },
      summary: {
        totalActive: allActive.filter((r) => r.status === "Active").length,
        totalPaused: allActive.filter((r) => r.status === "Paused").length,
        totalCancelled: allActive.filter((r) => r.status === "Cancelled").length,
        totalVolume: allActive
          .filter((r) => r.status === "Active")
          .reduce((acc, r) => acc + Number(r.totalAmount), 0),
      },
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || "Failed to list recurring invoices" });
  }
});

// POST /api/invoices/recurring/process-due - Batch process due recurring invoices
invoicesRouter.post("/recurring/process-due", requireAuth, requirePermission("finance.invoices.create"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const result = await processDueRecurringInvoices(tenantId);
    res.json({
      success: true,
      message: `Processed ${result.scannedCount} schedules. Generated ${result.generatedCount} invoices. ${result.alreadyGeneratedCount} already current.`,
      result,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || "Failed to process due recurring invoices" });
  }
});

// GET /api/invoices/recurring/:id - Retrieve single recurring invoice
invoicesRouter.get("/recurring/:id", requireAuth, requirePermission("finance.invoices.view"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const { id } = req.params;

    const schedule = await prisma.recurringInvoice.findFirst({
      where: { id, tenantId },
      include: {
        items: true,
        customer: true,
      },
    });

    if (!schedule) {
      return res.status(404).json({ error: "Recurring invoice not found" });
    }

    // Fetch generated invoice history for this recurring schedule
    const generatedSales = await prisma.sale.findMany({
      where: {
        tenantId,
        notes: { contains: `[RecurringRef:${schedule.id}:` },
      },
      orderBy: { createdAt: "desc" },
      take: 10,
    });

    res.json({
      id: schedule.id,
      recurringInvoiceNo: schedule.recurringInvoiceNo,
      reference: schedule.reference,
      customerName: schedule.customerName,
      customerEmail: schedule.customerEmail,
      customerAddress: schedule.customerAddress,
      customerId: schedule.customerId,
      cycle: schedule.cycle,
      startDate: schedule.startDate.toISOString(),
      dueDate: schedule.dueDate?.toISOString() || null,
      nextIssueDate: schedule.nextIssueDate.toISOString(),
      endDate: schedule.endDate?.toISOString() || null,
      status: schedule.status,
      subtotal: Number(schedule.subtotal),
      taxRate: Number(schedule.taxRate),
      taxAmount: Number(schedule.taxAmount),
      discountRate: Number(schedule.discountRate),
      discountAmount: Number(schedule.discountAmount),
      shippingCharge: Number(schedule.shippingCharge),
      totalAmount: Number(schedule.totalAmount),
      issuesSentCount: schedule.issuesSentCount,
      lastIssueDate: schedule.lastIssueDate?.toISOString() || null,
      notes: schedule.notes,
      terms: schedule.terms,
      items: schedule.items.map((it) => ({
        id: it.id,
        description: it.description,
        quantity: it.quantity,
        unitPrice: Number(it.unitPrice),
        discount: Number(it.discount),
        amount: Number(it.amount),
      })),
      history: generatedSales.map((s) => ({
        id: s.id,
        invoiceNo: s.invoiceNo,
        date: s.date.toISOString(),
        dueDate: s.dueDate?.toISOString() || null,
        total: Number(s.total),
        paymentStatus: s.paymentStatus,
      })),
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || "Failed to retrieve recurring invoice" });
  }
});

// POST /api/invoices/recurring - Create new recurring invoice
invoicesRouter.post("/recurring", requireAuth, requirePermission("finance.invoices.create"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const body = req.body;

    const customerName = (body.customerName || body.client || "").trim();
    if (!customerName) {
      return res.status(400).json({ error: "Customer name is required" });
    }

    const cycle = (body.cycle || body.frequency || "Monthly").trim();
    const startDate = body.startDate ? new Date(body.startDate) : new Date();
    const nextIssueDate = body.nextIssueDate ? new Date(body.nextIssueDate) : startDate;
    const dueDate = body.dueDate ? new Date(body.dueDate) : null;
    const endDate = body.endDate ? new Date(body.endDate) : null;

    // Check optional customer ID ownership
    let customerId = body.customerId || null;
    if (customerId) {
      const cust = await prisma.customer.findFirst({ where: { id: customerId, tenantId } });
      if (!cust) customerId = null;
    }

    // Auto-generate recurring invoice number if not provided
    let recurringInvoiceNo = (body.recurringInvoiceNo || "").trim();
    if (!recurringInvoiceNo) {
      const count = await prisma.recurringInvoice.count({ where: { tenantId } });
      recurringInvoiceNo = `#RI${String(count + 1).padStart(4, "0")}`;
    }

    // Calculate line items with Decimal precision
    const rawItems: any[] = Array.isArray(body.items) && body.items.length > 0
      ? body.items
      : [{ description: "Monthly Services", quantity: 1, unitPrice: 0, discount: 0, amount: 0 }];

    let calcSubtotal = new Prisma.Decimal(0);
    const itemRecords: { description: string; quantity: number; unitPrice: Prisma.Decimal; discount: Prisma.Decimal; amount: Prisma.Decimal }[] = [];

    for (const it of rawItems) {
      const desc = (it.description || it.name || "Item").trim();
      const qty = Math.max(1, parseInt(it.quantity || "1", 10) || 1);
      const unitPrice = new Prisma.Decimal(Number(it.unitPrice || it.rate || 0).toFixed(2));
      const discount = new Prisma.Decimal(Number(it.discount || 0).toFixed(2));
      const lineTotal = unitPrice.times(qty).minus(discount);

      calcSubtotal = calcSubtotal.plus(lineTotal);
      itemRecords.push({
        description: desc,
        quantity: qty,
        unitPrice,
        discount,
        amount: lineTotal,
      });
    }

    const taxRate = new Prisma.Decimal(Number(body.taxRate !== undefined ? body.taxRate : 18).toFixed(2));
    const taxAmount = body.taxAmount !== undefined
      ? new Prisma.Decimal(Number(body.taxAmount).toFixed(2))
      : calcSubtotal.times(taxRate).dividedBy(100).toDecimalPlaces(2);

    const discountRate = new Prisma.Decimal(Number(body.discountRate !== undefined ? body.discountRate : 0).toFixed(2));
    const discountAmount = body.discountAmount !== undefined
      ? new Prisma.Decimal(Number(body.discountAmount).toFixed(2))
      : calcSubtotal.times(discountRate).dividedBy(100).toDecimalPlaces(2);

    const shippingCharge = new Prisma.Decimal(Number(body.shippingCharge || 0).toFixed(2));
    const totalAmount = body.totalAmount !== undefined
      ? new Prisma.Decimal(Number(body.totalAmount).toFixed(2))
      : calcSubtotal.plus(taxAmount).minus(discountAmount).plus(shippingCharge);

    const created = await prisma.$transaction(async (tx) => {
      const schedule = await tx.recurringInvoice.create({
        data: {
          tenantId,
          recurringInvoiceNo,
          reference: body.reference || null,
          customerId,
          customerName,
          customerEmail: body.customerEmail || null,
          customerAddress: body.customerAddress || null,
          cycle,
          startDate,
          dueDate,
          nextIssueDate,
          endDate,
          status: body.status || "Active",
          subtotal: calcSubtotal,
          taxRate,
          taxAmount,
          discountRate,
          discountAmount,
          shippingCharge,
          totalAmount,
          notes: body.notes || null,
          terms: body.terms || null,
          items: {
            create: itemRecords,
          },
        },
        include: { items: true },
      });
      return schedule;
    });

    res.status(201).json(created);
  } catch (err: any) {
    res.status(500).json({ error: err.message || "Failed to create recurring invoice" });
  }
});

// PUT /api/invoices/recurring/:id - Update recurring invoice
invoicesRouter.put("/recurring/:id", requireAuth, requirePermission("finance.invoices.edit"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const { id } = req.params;
    const body = req.body;

    const existing = await prisma.recurringInvoice.findFirst({
      where: { id, tenantId },
    });
    if (!existing) {
      return res.status(404).json({ error: "Recurring invoice not found" });
    }

    const customerName = (body.customerName || existing.customerName).trim();
    const cycle = (body.cycle || body.frequency || existing.cycle).trim();
    const startDate = body.startDate ? new Date(body.startDate) : existing.startDate;
    const nextIssueDate = body.nextIssueDate ? new Date(body.nextIssueDate) : existing.nextIssueDate;
    const dueDate = body.dueDate ? new Date(body.dueDate) : existing.dueDate;
    const endDate = body.endDate !== undefined ? (body.endDate ? new Date(body.endDate) : null) : existing.endDate;

    const rawItems: any[] = Array.isArray(body.items) ? body.items : null;
    let calcSubtotal = new Prisma.Decimal(existing.subtotal.toString());
    let itemRecords: any[] | null = null;

    if (rawItems && rawItems.length > 0) {
      calcSubtotal = new Prisma.Decimal(0);
      itemRecords = [];
      for (const it of rawItems) {
        const desc = (it.description || it.name || "Item").trim();
        const qty = Math.max(1, parseInt(it.quantity || "1", 10) || 1);
        const unitPrice = new Prisma.Decimal(Number(it.unitPrice || it.rate || 0).toFixed(2));
        const discount = new Prisma.Decimal(Number(it.discount || 0).toFixed(2));
        const lineTotal = unitPrice.times(qty).minus(discount);

        calcSubtotal = calcSubtotal.plus(lineTotal);
        itemRecords.push({
          description: desc,
          quantity: qty,
          unitPrice,
          discount,
          amount: lineTotal,
        });
      }
    }

    const taxRate = new Prisma.Decimal(Number(body.taxRate !== undefined ? body.taxRate : existing.taxRate).toFixed(2));
    const taxAmount = body.taxAmount !== undefined
      ? new Prisma.Decimal(Number(body.taxAmount).toFixed(2))
      : calcSubtotal.times(taxRate).dividedBy(100).toDecimalPlaces(2);

    const discountRate = new Prisma.Decimal(Number(body.discountRate !== undefined ? body.discountRate : existing.discountRate).toFixed(2));
    const discountAmount = body.discountAmount !== undefined
      ? new Prisma.Decimal(Number(body.discountAmount).toFixed(2))
      : calcSubtotal.times(discountRate).dividedBy(100).toDecimalPlaces(2);

    const shippingCharge = new Prisma.Decimal(Number(body.shippingCharge !== undefined ? body.shippingCharge : existing.shippingCharge).toFixed(2));
    const totalAmount = body.totalAmount !== undefined
      ? new Prisma.Decimal(Number(body.totalAmount).toFixed(2))
      : calcSubtotal.plus(taxAmount).minus(discountAmount).plus(shippingCharge);

    const updated = await prisma.$transaction(async (tx) => {
      if (itemRecords) {
        await tx.recurringInvoiceItem.deleteMany({ where: { recurringInvoiceId: id } });
        await tx.recurringInvoiceItem.createMany({
          data: itemRecords.map((r) => ({ ...r, recurringInvoiceId: id })),
        });
      }

      return tx.recurringInvoice.update({
        where: { id },
        data: {
          customerName,
          customerEmail: body.customerEmail !== undefined ? body.customerEmail : existing.customerEmail,
          customerAddress: body.customerAddress !== undefined ? body.customerAddress : existing.customerAddress,
          reference: body.reference !== undefined ? body.reference : existing.reference,
          cycle,
          startDate,
          dueDate,
          nextIssueDate,
          endDate,
          status: body.status || existing.status,
          subtotal: calcSubtotal,
          taxRate,
          taxAmount,
          discountRate,
          discountAmount,
          shippingCharge,
          totalAmount,
          notes: body.notes !== undefined ? body.notes : existing.notes,
          terms: body.terms !== undefined ? body.terms : existing.terms,
        },
        include: { items: true },
      });
    });

    res.json(updated);
  } catch (err: any) {
    res.status(500).json({ error: err.message || "Failed to update recurring invoice" });
  }
});

// PATCH /api/invoices/recurring/:id/status - Pause, resume, or cancel recurring schedule
invoicesRouter.patch("/recurring/:id/status", requireAuth, requirePermission("finance.invoices.edit"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const { id } = req.params;
    const { status } = req.body;

    const validStatuses = ["Active", "Paused", "Cancelled", "Draft"];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ error: `Invalid status. Must be one of: ${validStatuses.join(", ")}` });
    }

    const existing = await prisma.recurringInvoice.findFirst({ where: { id, tenantId } });
    if (!existing) {
      return res.status(404).json({ error: "Recurring invoice not found" });
    }

    const updated = await prisma.recurringInvoice.update({
      where: { id },
      data: { status },
    });

    res.json({ success: true, status: updated.status, recurringInvoice: updated });
  } catch (err: any) {
    res.status(500).json({ error: err.message || "Failed to update status" });
  }
});

// DELETE /api/invoices/recurring/:id - Delete recurring invoice schedule
invoicesRouter.delete("/recurring/:id", requireAuth, requirePermission("finance.invoices.delete"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const { id } = req.params;

    const existing = await prisma.recurringInvoice.findFirst({ where: { id, tenantId } });
    if (!existing) {
      return res.status(404).json({ error: "Recurring invoice not found" });
    }

    await prisma.recurringInvoice.delete({ where: { id } });
    res.json({ success: true, message: `Recurring invoice ${existing.recurringInvoiceNo} deleted successfully.` });
  } catch (err: any) {
    res.status(500).json({ error: err.message || "Failed to delete recurring invoice" });
  }
});

// POST /api/invoices/recurring/:id/generate - Manually trigger invoice generation
invoicesRouter.post("/recurring/:id/generate", requireAuth, requirePermission("finance.invoices.create"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const { id } = req.params;

    const result = await generateInvoiceFromRecurringSchedule(id, tenantId, { force: true });
    if (!result.success && result.status !== "already_generated") {
      return res.status(400).json(result);
    }
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message || "Failed to generate invoice from schedule" });
  }
});

// ─── END RECURRING INVOICES ENDPOINTS ──────────────────────────────────────────

// ─── FISCAL E-INVOICING ENDPOINTS (ZATCA PHASE-2 & EU EN-16931) ────────────────

function sanitizeXmlFilename(raw: string): string {
  const cleaned = String(raw || "invoice").replace(/[^A-Za-z0-9._-]/g, "_");
  return cleaned.slice(0, 80) || "invoice";
}

function buildFiscalInputFromSale(
  sale: any,
  companyProfile: any,
  overrides: {
    defaultCurrency: string;
    defaultCountry: string;
    sellerVat?: string;
    buyerVat?: string;
    currency?: string;
    sellerCountry?: string;
    buyerCountry?: string;
    sellerEndpointId?: string;
    sellerEndpointScheme?: string;
    buyerEndpointId?: string;
    buyerEndpointScheme?: string;
    buyerReference?: string;
  }
): FiscalInvoiceInput {
  const gstList: any[] = Array.isArray(companyProfile?.gstRegistrations)
    ? companyProfile.gstRegistrations
    : [];
  const primaryGst =
    gstList.find((g) => g.isPrimary && g.status === "ACTIVE") ||
    gstList.find((g) => g.status === "ACTIVE") ||
    gstList[0];

  const sellerVat = String(
    overrides.sellerVat ||
      primaryGst?.gstin ||
      companyProfile?.taxNumber ||
      sale.tenant?.taxNumber ||
      ""
  ).trim();
  const buyerVat = String(
    overrides.buyerVat || sale.customerGstin || sale.customer?.gstin || ""
  ).trim();
  const currency = String(
    overrides.currency || sale.tenant?.currency || overrides.defaultCurrency
  )
    .trim()
    .toUpperCase();

  const allowanceDec = new Decimal((sale.discountAmt ?? 0).toString()).toDecimalPlaces(
    2,
    Decimal.ROUND_HALF_UP
  );
  const subtotalDec = new Decimal((sale.subtotal ?? 0).toString()).toDecimalPlaces(
    2,
    Decimal.ROUND_HALF_UP
  );
  const taxTotalDec = new Decimal((sale.totalTax ?? 0).toString()).toDecimalPlaces(
    2,
    Decimal.ROUND_HALF_UP
  );
  const totalDec = new Decimal((sale.total ?? 0).toString()).toDecimalPlaces(
    2,
    Decimal.ROUND_HALF_UP
  );
  const taxExclusiveDec = subtotalDec.minus(allowanceDec).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

  const lines = (Array.isArray(sale.details) ? sale.details : []).map((d: any, idx: number) => {
    const qty = new Decimal(d.quantity ?? 1);
    const unitPrice = new Decimal((d.price ?? 0).toString());
    const discount = new Decimal((d.discount ?? 0).toString());
    const lineExt = qty.times(unitPrice).minus(discount).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    const taxRate = new Decimal((d.taxRate ?? 0).toString());

    return {
      id: String(idx + 1),
      name: d.productName || `Item ${idx + 1}`,
      description: d.productName || `Item ${idx + 1}`,
      quantity: qty,
      unitCode: d.unit || "Pcs",
      unitPrice,
      discount,
      taxRate,
      lineExtensionAmount: lineExt,
    };
  });

  return {
    invoiceNumber: sale.invoiceNo,
    uuid: UUID_REGEX.test(String(sale.id || "")) ? sale.id : undefined,
    issueDate: sale.date instanceof Date ? sale.date : new Date(sale.date),
    dueDate: sale.dueDate ? (sale.dueDate instanceof Date ? sale.dueDate : new Date(sale.dueDate)) : undefined,
    currency,
    buyerReference: overrides.buyerReference || sale.invoiceNo,
    note: sale.notes || undefined,
    seller: {
      name:
        companyProfile?.legalName ||
        companyProfile?.tradeName ||
        sale.tenant?.name ||
        "Establishment",
      vatId: sellerVat || undefined,
      registrationId: companyProfile?.cin || companyProfile?.pan || undefined,
      electronicAddress: overrides.sellerEndpointId || companyProfile?.email || undefined,
      electronicAddressScheme: overrides.sellerEndpointScheme || undefined,
      street:
        companyProfile?.registeredAddressLine1 ||
        companyProfile?.registeredAddress ||
        sale.tenant?.address ||
        undefined,
      city: companyProfile?.registeredCity || undefined,
      postalCode: companyProfile?.registeredPostalCode || undefined,
      countryCode: FiscalEinvoiceService.normalizeCountryCode(
        overrides.sellerCountry || companyProfile?.registeredCountry,
        overrides.defaultCountry
      ),
      email: companyProfile?.email || undefined,
    },
    buyer: {
      name: sale.customerName || sale.customer?.name || "Customer",
      vatId: buyerVat || undefined,
      electronicAddress: overrides.buyerEndpointId || sale.customer?.email || undefined,
      electronicAddressScheme: overrides.buyerEndpointScheme || undefined,
      street: sale.customer?.address || undefined,
      city: sale.customer?.city || undefined,
      postalCode: sale.customer?.postalCode || undefined,
      countryCode: FiscalEinvoiceService.normalizeCountryCode(
        overrides.buyerCountry || sale.customer?.country,
        overrides.defaultCountry
      ),
      email: sale.customer?.email || undefined,
    },
    lines,
    allowanceTotal: allowanceDec,
    taxExclusiveAmount: taxExclusiveDec,
    taxTotal: taxTotalDec,
    taxInclusiveAmount: totalDec,
    payableAmount: totalDec,
  };
}

// POST /api/invoices/einvoice/validate-eu - Validate invoice payload against EU EN-16931 rules (read-only)
invoicesRouter.post(
  "/einvoice/validate-eu",
  requireAuth,
  requirePermission("finance.invoices.view"),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) {
        return res.status(401).json({ error: "Tenant context is required" });
      }

      if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
        return res.status(400).json({ error: "Invoice JSON object payload is required" });
      }

      const validation = FiscalEinvoiceService.validateEuEn16931Invoice(req.body as FiscalInvoiceInput);
      return res.json({
        success: true,
        valid: validation.valid,
        standard: "EN-16931",
        customizationId: EU_EN16931_CUSTOMIZATION_ID,
        errors: validation.errors,
        warnings: validation.warnings,
        computedTotals: validation.computedTotals,
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to validate EU EN-16931 invoice" });
    }
  }
);

// GET /api/invoices/:id/einvoice/zatca - Generate ZATCA Phase-2 UBL 2.1 XML + TLV QR Base64 + PIH hash
invoicesRouter.get(
  "/:id/einvoice/zatca",
  requireAuth,
  requirePermission("finance.invoices.view"),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) {
        return res.status(401).json({ error: "Tenant context is required" });
      }

      const { id } = req.params;
      const sale = await prisma.sale.findFirst({
        where: {
          tenantId,
          OR: [{ id }, { invoiceNo: id }],
        },
        include: {
          customer: true,
          details: true,
          tenant: true,
        },
      });

      if (!sale) {
        return res.status(404).json({ error: "Invoice not found" });
      }

      let companyProfile: any = null;
      try {
        companyProfile = await CompanyProfileService.getProfile(tenantId);
      } catch {
        companyProfile = null;
      }

      const precedingFilter = {
        tenantId,
        OR: [
          { createdAt: { lt: sale.createdAt } },
          { createdAt: sale.createdAt, id: { lt: sale.id } },
        ],
      };

      const requestedIcv = req.query.icv ? Number.parseInt(String(req.query.icv), 10) : NaN;
      const requestedPih = String(req.query.previousInvoiceHash || req.query.pih || "").trim();

      let icv = Number.isInteger(requestedIcv) && requestedIcv >= 1 ? requestedIcv : 0;
      let previousInvoiceHash = requestedPih;

      if (icv < 1 || !previousInvoiceHash) {
        const [precedingCount, previousSale] = await Promise.all([
          prisma.sale.count({ where: precedingFilter }),
          prisma.sale.findFirst({
            where: precedingFilter,
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            select: { id: true, invoiceNo: true, date: true, subtotal: true, totalTax: true, total: true },
          }),
        ]);

        if (icv < 1) {
          icv = precedingCount + 1;
        }
        if (!previousInvoiceHash) {
          previousInvoiceHash = previousSale
            ? FiscalEinvoiceService.computeInvoiceHashBase64(
                `${tenantId}|${previousSale.id}|${previousSale.invoiceNo}|${previousSale.date.toISOString()}|${previousSale.total.toString()}`
              )
            : ZATCA_GENESIS_PIH;
        }
      }

      const fiscalInput = buildFiscalInputFromSale(sale, companyProfile, {
        defaultCurrency: "SAR",
        defaultCountry: "SA",
        sellerVat: req.query.sellerVat ? String(req.query.sellerVat) : undefined,
        buyerVat: req.query.buyerVat ? String(req.query.buyerVat) : undefined,
        currency: req.query.currency ? String(req.query.currency) : "SAR",
        sellerCountry: req.query.sellerCountry ? String(req.query.sellerCountry) : undefined,
        buyerCountry: req.query.buyerCountry ? String(req.query.buyerCountry) : undefined,
      });

      const result = FiscalEinvoiceService.generateZatcaPhase2UblXml(fiscalInput, {
        icv,
        previousInvoiceHash,
        uuid: fiscalInput.uuid,
      });

      if (String(req.query.format || "").toLowerCase() === "xml") {
        res.setHeader("Content-Type", "application/xml; charset=utf-8");
        res.setHeader(
          "Content-Disposition",
          `attachment; filename="zatca-${sanitizeXmlFilename(sale.invoiceNo)}.xml"`
        );
        return res.status(200).send(result.xml);
      }

      return res.json({
        success: true,
        standard: "ZATCA-PHASE-2",
        invoiceId: sale.id,
        invoiceNo: sale.invoiceNo,
        uuid: result.uuid,
        icv: result.icv,
        previousInvoiceHash: result.previousInvoiceHash,
        invoiceHashBase64: result.invoiceHashBase64,
        qrTlvBase64: result.qrTlvBase64,
        xml: result.xml,
        warnings: result.warnings,
      });
    } catch (err: any) {
      if (err instanceof FiscalEinvoiceError) {
        return res.status(err.statusCode).json({
          error: err.message,
          code: err.code,
          ...(err.errors ? { errors: err.errors } : {}),
        });
      }
      return res.status(500).json({ error: err.message || "Failed to generate ZATCA Phase-2 e-invoice" });
    }
  }
);

// GET /api/invoices/:id/einvoice/eu-xml - Validate and generate EU EN-16931 / PEPPOL BIS 3.0 UBL XML
invoicesRouter.get(
  "/:id/einvoice/eu-xml",
  requireAuth,
  requirePermission("finance.invoices.view"),
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) {
        return res.status(401).json({ error: "Tenant context is required" });
      }

      const { id } = req.params;
      const sale = await prisma.sale.findFirst({
        where: {
          tenantId,
          OR: [{ id }, { invoiceNo: id }],
        },
        include: {
          customer: true,
          details: true,
          tenant: true,
        },
      });

      if (!sale) {
        return res.status(404).json({ error: "Invoice not found" });
      }

      let companyProfile: any = null;
      try {
        companyProfile = await CompanyProfileService.getProfile(tenantId);
      } catch {
        companyProfile = null;
      }

      const fiscalInput = buildFiscalInputFromSale(sale, companyProfile, {
        defaultCurrency: "EUR",
        defaultCountry: "DE",
        sellerVat: req.query.sellerVat ? String(req.query.sellerVat) : undefined,
        buyerVat: req.query.buyerVat ? String(req.query.buyerVat) : undefined,
        currency: req.query.currency ? String(req.query.currency) : undefined,
        sellerCountry: req.query.sellerCountry ? String(req.query.sellerCountry) : undefined,
        buyerCountry: req.query.buyerCountry ? String(req.query.buyerCountry) : undefined,
        sellerEndpointId: req.query.sellerEndpointId ? String(req.query.sellerEndpointId) : undefined,
        sellerEndpointScheme: req.query.sellerEndpointScheme ? String(req.query.sellerEndpointScheme) : undefined,
        buyerEndpointId: req.query.buyerEndpointId ? String(req.query.buyerEndpointId) : undefined,
        buyerEndpointScheme: req.query.buyerEndpointScheme ? String(req.query.buyerEndpointScheme) : undefined,
        buyerReference: req.query.buyerReference ? String(req.query.buyerReference) : undefined,
      });

      const result = FiscalEinvoiceService.generateEuEn16931UblXml(fiscalInput);

      if (String(req.query.format || "").toLowerCase() === "xml") {
        res.setHeader("Content-Type", "application/xml; charset=utf-8");
        res.setHeader(
          "Content-Disposition",
          `attachment; filename="en16931-${sanitizeXmlFilename(sale.invoiceNo)}.xml"`
        );
        return res.status(200).send(result.xml);
      }

      return res.json({
        success: true,
        standard: "EN-16931",
        customizationId: result.customizationId,
        profileId: result.profileId,
        invoiceId: sale.id,
        invoiceNo: sale.invoiceNo,
        currency: result.currency,
        totals: result.totals,
        validation: result.validation,
        xml: result.xml,
      });
    } catch (err: any) {
      if (err instanceof FiscalEinvoiceError) {
        return res.status(err.statusCode).json({
          error: err.message,
          code: err.code,
          valid: false,
          errors: err.errors || [],
        });
      }
      return res.status(500).json({ error: err.message || "Failed to generate EU EN-16931 e-invoice XML" });
    }
  }
);

// ─── END FISCAL E-INVOICING ENDPOINTS ──────────────────────────────────────────

async function buildInvoicePdfForSale(
  tenantId: string,
  id: string,
  options?: {
    templateId?: string;
    primaryColor?: string;
    currencyCode?: string;
    currencySymbol?: string;
  }
) {
  const [sale, templateData] = await Promise.all([
    prisma.sale.findFirst({
      where: {
        tenantId,
        OR: [{ id }, { invoiceNo: id }],
      },
      include: {
        customer: true,
        warehouse: true,
        details: true,
        payments: { orderBy: { paidAt: "asc" } },
      },
    }),
    getTenantTemplateSettings(tenantId),
  ]);

  if (!sale) return null;

  const overrideTemplateId =
    options?.templateId && VALID_INVOICE_TEMPLATE_IDS.includes(options.templateId as InvoiceTemplateId)
      ? (options.templateId as InvoiceTemplateId)
      : templateData.config.invoiceTemplateId;

  const effectiveConfig = { ...templateData.config, invoiceTemplateId: overrideTemplateId };
  const totalNum = Number(sale.total || 0);
  const paidNum = Number(sale.paidAmount || 0);
  const statusLabel = sale.paymentStatus === "paid" || paidNum >= totalNum ? "PAID" : paidNum > 0 ? "PARTIAL" : "UNPAID";

  const pdfBuf = await generateThemedInvoicePdf({
    invoice: {
      documentLabel: overrideTemplateId === "gst-tax-pro" ? "TAX INVOICE" : "INVOICE",
      invoiceNo: sale.invoiceNo,
      status: statusLabel,
      issueDate: sale.date.toISOString().slice(0, 10),
      dueDate: sale.dueDate ? sale.dueDate.toISOString().slice(0, 10) : null,
      customerName: sale.customerName || sale.customer?.name || "Customer",
      customerEmail: sale.customer?.email || "",
      customerPhone: sale.customer?.phone || "",
      customerAddress: sale.customer?.address || "",
      customerGstin: sale.customerGstin || sale.customer?.gstin || "",
      paymentMethod: sale.payments?.[0]?.method || "Standard",
      warehouseName: sale.warehouse?.name || "",
      subtotal: Number(sale.subtotal || 0),
      discountTotal: Number((sale as any).discount || 0),
      cgst: Number(sale.cgst || 0),
      sgst: Number(sale.sgst || 0),
      igst: Number(sale.igst || 0),
      taxTotal: Number(sale.totalTax || 0),
      grandTotal: totalNum,
      paidAmount: paidNum,
      balanceDue: Math.max(0, totalNum - paidNum),
      notes: sale.notes || effectiveConfig.defaultNotes,
      terms: effectiveConfig.defaultTerms,
      currencyCode: options?.currencyCode || templateData.organization.currency,
      currencySymbol: options?.currencySymbol,
      items: sale.details.map((d) => ({
        name: d.productName,
        hsnSac: d.hsnSac || "",
        quantity: Number(d.quantity || 1),
        unitPrice: Number(d.price || 0),
        taxRate: Number(d.taxRate || 0),
        taxAmount: Number(d.taxAmount || 0),
        lineTotal: Number(d.price || 0) * Number(d.quantity || 1) + Number(d.taxAmount || 0),
      })),
    },
    organization: templateData.organization,
    config: effectiveConfig,
    workspacePrimaryColor: options?.primaryColor,
  });

  const cleanNo =
    String(sale.invoiceNo || sale.id)
      .replace(/\.pdf$/i, "")
      .replace(/[^A-Za-z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "") || "document";

  return {
    sale,
    pdfBuf,
    safeName: `Invoice-${cleanNo}.pdf`,
    organizationName: templateData.organization.name || "MasterHRMS",
  };
}

// GET /api/invoices/:id/pdf - Download real A4 PDF using the tenant's active Invoice Template
invoicesRouter.get("/:id/pdf", requireAuth, requirePermission("finance.invoices.view"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const { id } = req.params;

    const built = await buildInvoicePdfForSale(tenantId, id, {
      templateId: typeof req.query.templateId === "string" ? req.query.templateId : undefined,
      primaryColor: typeof req.query.primaryColor === "string" ? req.query.primaryColor : undefined,
      currencyCode: typeof req.query.currency === "string" ? req.query.currency : undefined,
      currencySymbol: typeof req.query.currencySymbol === "string" ? req.query.currencySymbol : undefined,
    });

    if (!built) {
      return res.status(404).json({ error: "Invoice not found" });
    }

    const dispType = req.query.inline === "1" ? "inline" : "attachment";
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `${dispType}; filename="${built.safeName}"; filename*=UTF-8''${encodeURIComponent(built.safeName)}`);
    res.setHeader("Access-Control-Expose-Headers", "Content-Disposition");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Length", String(built.pdfBuf.length));
    res.setHeader("Cache-Control", "no-store");
    return res.send(built.pdfBuf);
  } catch (err: any) {
    console.error("Invoice PDF GET error:", err);
    return res.status(500).json({ error: err.message || "Failed to generate invoice PDF" });
  }
});

// POST /api/invoices/:id/send - Dispatch invoice email + PDF via centralized Hybrid Mail engine
invoicesRouter.post("/:id/send", requireAuth, requirePermission("finance.invoices.view"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const { id } = req.params;
    const {
      email,
      to,
      cc,
      subject,
      message,
      text,
      requestedSenderId,
      senderId,
      currencyCode,
      currencySymbol,
    } = req.body || {};

    const built = await buildInvoicePdfForSale(tenantId, id, {
      currencyCode: typeof currencyCode === "string" ? currencyCode : undefined,
      currencySymbol: typeof currencySymbol === "string" ? currencySymbol : undefined,
    }).catch(() => null);

    let fallbackRecord: any = null;
    if (!built) {
      const slug = `system-invoices-records-${tenantId}`;
      const page = await prisma.cmsPage.findUnique({ where: { slug } }).catch(() => null);
      const list = page?.content && Array.isArray(page.content) ? page.content : [];
      fallbackRecord = list.find((item: any) => item?.id === id || item?.number === id) || null;
      if (!fallbackRecord) {
        return res.status(404).json({ error: "Invoice not found" });
      }
    }

    const invoiceNo = built?.sale?.invoiceNo || fallbackRecord?.number || id;
    const clientName = built?.sale?.customerName || built?.sale?.customer?.name || fallbackRecord?.client || "Customer";
    const totalAmount = Number(built?.sale?.total ?? fallbackRecord?.total ?? fallbackRecord?.amount ?? 0);
    const recipient = String(to || email || built?.sale?.customer?.email || fallbackRecord?.client_email || fallbackRecord?.clientEmail || "").trim();
    if (!recipient || !recipient.includes("@")) {
      return res.status(400).json({ error: "A valid recipient email address is required.", code: "RECIPIENT_REQUIRED" });
    }

    const bodyText =
      String(message || text || "").trim() ||
      `Hello ${clientName},\n\nPlease find attached Invoice ${invoiceNo} (Total: ${totalAmount.toFixed(2)}).\n\nThank you for your business.`;
    const escapedText = bodyText.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c] || c)).replace(/\n/g, "<br/>");
    const html = `<div style="font-family:Inter,Arial,sans-serif;color:#0f172a;line-height:1.6;"><p>${escapedText}</p><p style="font-size:13px;color:#475569;"><strong>Invoice:</strong> ${invoiceNo} &nbsp;|&nbsp; <strong>Amount:</strong> ${totalAmount.toFixed(2)}</p></div>`;

    const mailResult = await sendMail({
      tenantId,
      userId: (req.user as any)?.userId || (req.user as any)?.id || null,
      actorEmail: req.user?.email || null,
      roles: req.user?.roles || [],
      isSuperAdmin: Boolean(req.user?.roles?.includes("super_admin")),
      sourceModule: "finance",
      sourceResourceId: built?.sale?.id || id,
      to: recipient,
      cc: cc || undefined,
      subject: String(subject || `Invoice ${invoiceNo}`).trim(),
      html,
      text: bodyText,
      attachments: built?.pdfBuf
        ? [{ filename: built.safeName, content: built.pdfBuf, contentType: "application/pdf" }]
        : [],
      requestedSenderId: (requestedSenderId || senderId || null) as string | null,
      classification: "business",
    });

    await AuditService.log({
      tenantId,
      actorId: (req.user as any)?.userId || (req.user as any)?.id || "SYSTEM",
      actorEmail: req.user?.email,
      action: "finance.invoice.emailed",
      entityType: "Sale",
      entityId: built?.sale?.id || id,
      details: { invoiceNo, to: recipient, sender: mailResult.sender.email, deliveryId: mailResult.deliveryId },
    }).catch(() => {});

    return res.json({
      success: true,
      message: `Invoice ${invoiceNo} emailed to ${recipient}.`,
      sender: mailResult.sender,
      deliveryId: mailResult.deliveryId,
      fallbackApplied: mailResult.fallbackApplied,
      warning: mailResult.warning || null,
      messageId: mailResult.messageId || null,
    });
  } catch (err: any) {
    if (err instanceof MailDeliveryError) {
      return res.status(err.status).json({ success: false, error: err.message, code: err.code });
    }
    return res.status(502).json({ success: false, error: err?.message || "Failed to email invoice." });
  }
});

// GET /api/invoices/:id - Retrieve single invoice with details & payments
invoicesRouter.get("/:id", requireAuth, requirePermission("finance.invoices.view"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const { id } = req.params;

    const sale = await prisma.sale.findFirst({
      where: {
        tenantId,
        OR: [{ id }, { invoiceNo: id }],
      },
      include: {
        customer: true,
        warehouse: true,
        details: true,
        payments: {
          orderBy: { paidAt: "asc" },
        },
      },
    });

    if (!sale) {
      return res.status(404).json({ error: "Invoice not found" });
    }

    const formatted = {
      id: sale.id,
      number: sale.invoiceNo,
      invoiceNo: sale.invoiceNo,
      date: sale.date.toISOString(),
      dueDate: sale.dueDate ? sale.dueDate.toISOString() : sale.date.toISOString(),
      client: sale.customerName || sale.customer?.name || "B2B Client",
      client_gstin: sale.customerGstin || sale.customer?.gstin || "",
      clientGstin: sale.customerGstin || sale.customer?.gstin || "",
      client_address: sale.customer?.address || "",
      clientAddress: sale.customer?.address || "",
      client_email: sale.customer?.email || "",
      clientEmail: sale.customer?.email || "",
      status: sale.paymentStatus === "paid" ? "paid" : Number(sale.paidAmount) > 0 ? "partial" : "sent",
      paymentStatus: sale.paymentStatus,
      tax_mode: sale.taxMode || "sgst_cgst",
      taxMode: sale.taxMode || "sgst_cgst",
      subtotal: Number(sale.subtotal),
      total_gst: Number(sale.totalTax),
      totalGst: Number(sale.totalTax),
      cgst: Number(sale.cgst),
      sgst: Number(sale.sgst),
      igst: Number(sale.igst),
      total: Number(sale.total),
      amount: Number(sale.total),
      paidAmount: Number(sale.paidAmount),
      remainingBalance: Math.max(0, Number(sale.total) - Number(sale.paidAmount)),
      notes: sale.notes || "",
      terms: "Standard 30 days payment terms",
      created_at: sale.createdAt.toISOString(),
      lines: sale.details.map((d) => ({
        id: d.productId,
        description: d.productName,
        hsn_sac: d.hsnSac || "",
        qty: d.quantity,
        unit: d.unit || "Pcs",
        rate: Number(d.price),
        gst_rate: Number(d.taxRate),
        amount: Number(d.price) * d.quantity,
        gst_amount: Number(d.taxAmount),
      })),
      payments: sale.payments.map((p) => ({
        id: p.id,
        amount: Number(p.amount),
        method: p.method,
        referenceNo: p.referenceNo,
        notes: (p as any).notes || "",
        paidAt: p.paidAt.toISOString(),
      })),
    };

    return res.json(formatted);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch invoice" });
  }
});

// PUT /api/invoices/:id - Update invoice details (notes, dueDate, customer info)
invoicesRouter.put("/:id", requireAuth, requirePermission("finance.invoices.edit"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const { id } = req.params;
    const body = req.body;

    const existing = await prisma.sale.findFirst({
      where: { id, tenantId },
      include: { details: true, payments: true },
    });

    if (!existing) {
      return res.status(404).json({ error: "Invoice not found" });
    }

    if (existing.paymentStatus === "void") {
      return res.status(400).json({ error: "Cannot modify a voided invoice" });
    }

    const updated = await prisma.sale.update({
      where: { id },
      data: {
        ...(body.notes !== undefined && { notes: body.notes }),
        ...(body.dueDate && { dueDate: new Date(body.dueDate) }),
        ...(body.customerName && { customerName: body.customerName }),
        ...(body.client && { customerName: body.client }),
        ...(body.customerGstin && { customerGstin: body.customerGstin }),
        ...(body.client_gstin && { customerGstin: body.client_gstin }),
      },
      include: { customer: true, details: true, payments: true },
    });

    await AuditService.logMutation({
      tenantId,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "finance.invoice.updated",
      entityType: "Sale",
      entityId: id,
      oldState: { notes: existing.notes, dueDate: existing.dueDate, customerName: existing.customerName },
      newState: { notes: updated.notes, dueDate: updated.dueDate, customerName: updated.customerName },
    }).catch(() => {});

    await OutboxService.createOutboxEvent({
      tenantId,
      eventType: "finance.invoice.updated",
      entityType: "invoice",
      entityId: id,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      payload: { invoiceNo: updated.invoiceNo, total: Number(updated.total) },
    }).catch(() => {});

    return res.json({
      id: updated.id,
      number: updated.invoiceNo,
      invoiceNo: updated.invoiceNo,
      date: updated.date.toISOString(),
      dueDate: updated.dueDate ? updated.dueDate.toISOString() : updated.date.toISOString(),
      client: updated.customerName || "B2B Client",
      client_gstin: updated.customerGstin || "",
      status: updated.paymentStatus,
      paymentStatus: updated.paymentStatus,
      subtotal: Number(updated.subtotal),
      total: Number(updated.total),
      paidAmount: Number(updated.paidAmount),
      notes: updated.notes || "",
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update invoice" });
  }
});

// POST /api/invoices/:id/void - State-aware voiding/cancellation
invoicesRouter.post("/:id/void", requireAuth, requirePermission("finance.invoices.edit"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const { id } = req.params;

    const existing = await prisma.sale.findFirst({
      where: { id, tenantId },
      include: { payments: true },
    });

    if (!existing) {
      return res.status(404).json({ error: "Invoice not found" });
    }

    if (existing.paymentStatus === "paid" || Number(existing.paidAmount) > 0) {
      return res.status(400).json({ error: "Cannot void an invoice with recorded payments. Issue a credit note instead." });
    }

    if (existing.paymentStatus === "void") {
      return res.json({ success: true, message: "Invoice is already voided", invoice: existing });
    }

    const updated = await prisma.sale.update({
      where: { id },
      data: { paymentStatus: "void" },
    });

    await AuditService.logMutation({
      tenantId,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      actorEmail: req.user?.email,
      action: "finance.invoice.voided",
      entityType: "Sale",
      entityId: id,
      oldState: { paymentStatus: existing.paymentStatus },
      newState: { paymentStatus: "void" },
    }).catch(() => {});

    await OutboxService.createOutboxEvent({
      tenantId,
      eventType: "finance.invoice.voided",
      entityType: "invoice",
      entityId: id,
      actorId: (req.user as any)?.userId || (req.user as any)?.id,
      payload: { invoiceNo: updated.invoiceNo, total: Number(updated.total) },
    }).catch(() => {});

    return res.json({ success: true, message: `Invoice ${updated.invoiceNo} marked as void`, invoice: updated });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to void invoice" });
  }
});

// DELETE /api/invoices/:id - Safe deletion (restricted to invoices with zero payments)
invoicesRouter.delete("/:id", requireAuth, requirePermission("finance.invoices.delete"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const { id } = req.params;

    const existing = await prisma.sale.findFirst({
      where: { id, tenantId },
      include: { payments: true },
    });

    if (!existing) {
      return res.status(404).json({ error: "Invoice not found" });
    }

    if (existing.payments.length > 0 || Number(existing.paidAmount) > 0) {
      return res.status(400).json({
        error: "Cannot delete an invoice with recorded payments. Please void the invoice or delete the payments first.",
      });
    }

    await prisma.$transaction(async (tx) => {
      await tx.saleDetail.deleteMany({ where: { saleId: id } });
      await tx.sale.delete({ where: { id } });

      await AuditService.logMutation({
        tenantId,
        actorId: (req.user as any)?.userId || (req.user as any)?.id,
        actorEmail: req.user?.email,
        action: "finance.invoice.deleted",
        entityType: "Sale",
        entityId: id,
        oldState: { invoiceNo: existing.invoiceNo, total: Number(existing.total) },
      }, tx).catch(() => {});

      await OutboxService.createOutboxEvent({
        tenantId,
        eventType: "finance.invoice.deleted",
        entityType: "invoice",
        entityId: id,
        actorId: (req.user as any)?.userId || (req.user as any)?.id,
        payload: { invoiceNo: existing.invoiceNo, total: Number(existing.total) },
      }, tx).catch(() => {});
    });

    return res.json({ success: true, message: `Invoice ${existing.invoiceNo} deleted successfully` });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to delete invoice" });
  }
});

// GET /api/invoices/:id/payments - Retrieve all payments for an invoice
invoicesRouter.get("/:id/payments", requireAuth, requirePermission("finance.invoices.view"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const { id } = req.params;

    const sale = await prisma.sale.findFirst({
      where: {
        tenantId,
        OR: [{ id }, { invoiceNo: id }],
      },
      select: { id: true, invoiceNo: true, total: true, paidAmount: true, paymentStatus: true },
    });

    if (!sale) {
      return res.status(404).json({ error: "Invoice not found" });
    }

    const payments = await prisma.salePayment.findMany({
      where: { saleId: sale.id },
      orderBy: { paidAt: "asc" },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    return res.json({
      invoiceId: sale.id,
      invoiceNo: sale.invoiceNo,
      total: Number(sale.total),
      paidAmount: Number(sale.paidAmount),
      remainingBalance: Math.max(0, Number(sale.total) - Number(sale.paidAmount)),
      paymentStatus: sale.paymentStatus,
      payments: payments.map((p) => ({
        id: p.id,
        amount: Number(p.amount),
        method: p.method,
        referenceNo: p.referenceNo,
        notes: (p as any).notes || "",
        paidAt: p.paidAt.toISOString(),
      })),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch invoice payments" });
  }
});

// POST /api/invoices/:id/payments - Record customer payment for invoice
invoicesRouter.post("/:id/payments", requireAuth, requirePermission("finance.invoices.edit"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const { id } = req.params;
    const body = req.body;

    const paymentAmount = Number(body.amount);
    if (isNaN(paymentAmount) || paymentAmount <= 0) {
      return res.status(400).json({ error: "Payment amount must be greater than 0" });
    }

    const method = body.method || body.paymentMethod || "Bank Transfer";
    const referenceNo = body.referenceNo || `PAY-${Date.now()}`;
    const notes = body.notes || "";
    const idempotencyKey = body.idempotencyKey || null;

    if (idempotencyKey) {
      const existing = await prisma.salePayment.findFirst({
        where: { saleId: id, idempotencyKey },
      });
      if (existing) {
        return res.status(409).json({
          error: "A payment with this idempotency key has already been recorded",
          code: "DUPLICATE_PAYMENT",
          payment: existing,
        });
      }
    }

    const { payment, updatedSale } = await prisma.$transaction(async (tx) => {
      const sale = await tx.sale.findFirst({
        where: {
          tenantId,
          OR: [{ id }, { invoiceNo: id }],
        },
      });

      if (!sale) {
        throw new Error("NOT_FOUND");
      }

      const total = Number(sale.total);
      const currentPaid = Number(sale.paidAmount);
      const remainingBalance = Math.round((total - currentPaid) * 100) / 100;

      if (paymentAmount > remainingBalance + 0.001) {
        throw new Error(`OVERPAYMENT: Payment amount (${paymentAmount}) exceeds remaining balance (${remainingBalance})`);
      }

      const newPaidAmount = Math.round((currentPaid + paymentAmount) * 100) / 100;
      const newPaymentStatus = newPaidAmount >= total - 0.001 ? "paid" : "partial";

      const updateCount = await tx.sale.updateMany({
        where: {
          id: sale.id,
          tenantId,
          paidAmount: sale.paidAmount,
        },
        data: {
          paidAmount: newPaidAmount,
          paymentStatus: newPaymentStatus,
          paymentMethod: method,
        },
      });

      if (updateCount.count === 0) {
        throw new Error("PAYMENT_RACE: Concurrent payment detected. Please retry.");
      }

      const newPayment = await tx.salePayment.create({
        data: {
          saleId: sale.id,
          amount: paymentAmount,
          method,
          referenceNo,
          notes,
          idempotencyKey,
          paidAt: body.date ? new Date(body.date) : new Date(),
          createdById: (req.user as any)?.userId || (req.user as any)?.id,
        },
      });

      const fresh = await tx.sale.findUnique({
        where: { id: sale.id },
        include: { customer: true, details: true, payments: true },
      });

      return { payment: newPayment, updatedSale: fresh };
    });

    // Auto-post to General Ledger
    try {
      await autoPostCustomerPaymentToLedger({
        tenantId,
        paymentId: payment.id,
        saleId: updatedSale!.id,
        invoiceNo: updatedSale?.invoiceNo || id,
        amount: paymentAmount,
        method,
        customerName: updatedSale?.customerName || updatedSale?.customer?.name,
      });
    } catch (glErr: any) {
      console.error("Auto-post invoice payment to ledger error:", glErr);
    }

    let receiptMail: any = null;
    const receiptRecipient = String(body.receiptEmail || updatedSale?.customer?.email || "").trim();
    if (body.sendReceipt && receiptRecipient.includes("@")) {
      try {
        receiptMail = await sendMail({
          tenantId,
          userId: (req.user as any)?.userId || (req.user as any)?.id || null,
          actorEmail: req.user?.email || null,
          roles: req.user?.roles || [],
          isSuperAdmin: Boolean(req.user?.roles?.includes("super_admin")),
          sourceModule: "finance",
          sourceResourceId: payment.id,
          to: receiptRecipient,
          subject: `Payment Receipt — Invoice ${updatedSale?.invoiceNo || id} (${referenceNo})`,
          text: `Hello ${updatedSale?.customerName || "Customer"},\n\nWe have recorded your payment of ${paymentAmount} via ${method} (Reference: ${referenceNo}) for Invoice ${updatedSale?.invoiceNo || id}.\nRemaining Balance: ${Math.max(0, Number(updatedSale?.total) - Number(updatedSale?.paidAmount)).toFixed(2)}.`,
          html: `<p>Hello ${updatedSale?.customerName || "Customer"},</p><p>We have recorded your payment of <strong>${paymentAmount}</strong> via <strong>${method}</strong> (Ref: <code>${referenceNo}</code>) for Invoice <strong>${updatedSale?.invoiceNo || id}</strong>.</p><p>Remaining Balance: <strong>${Math.max(0, Number(updatedSale?.total) - Number(updatedSale?.paidAmount)).toFixed(2)}</strong></p>`,
          requestedSenderId: body.requestedSenderId || body.senderId || null,
          classification: "business",
        });
      } catch (mailErr: any) {
        receiptMail = { success: false, error: mailErr?.message || "Failed to send payment receipt email." };
      }
    }

    return res.status(201).json({
      success: true,
      message: `Payment of ${paymentAmount} recorded successfully`,
      payment: {
        id: payment.id,
        amount: Number(payment.amount),
        method: payment.method,
        referenceNo: payment.referenceNo,
        notes: (payment as any).notes || "",
        paidAt: payment.paidAt.toISOString(),
      },
      invoice: {
        id: updatedSale?.id,
        number: updatedSale?.invoiceNo,
        total: Number(updatedSale?.total),
        paidAmount: Number(updatedSale?.paidAmount),
        remainingBalance: Math.max(0, Number(updatedSale?.total) - Number(updatedSale?.paidAmount)),
        paymentStatus: updatedSale?.paymentStatus,
      },
      ...(receiptMail ? { receiptMail } : {}),
    });
  } catch (err: any) {
    console.error("Invoice payment error:", err);
    if (err.message === "NOT_FOUND") {
      return res.status(404).json({ error: "Invoice not found" });
    }
    if (err.message?.startsWith("OVERPAYMENT")) {
      return res.status(400).json({ error: err.message, code: "OVERPAYMENT" });
    }
    if (err.message?.startsWith("PAYMENT_RACE")) {
      return res.status(409).json({ error: err.message, code: "PAYMENT_RACE" });
    }
    if (err instanceof PeriodPostingError || err.code === "PERIOD_CLOSED_FOR_POSTING") {
      return res.status(400).json({ error: err.message, code: "PERIOD_CLOSED_FOR_POSTING" });
    }
    return res.status(500).json({ error: err.message || "Failed to record invoice payment" });
  }
});


// GET /api/invoices/pos/sales - Retrieve POS sales directly from relational Sale table (legacy alias — RBAC protected)
invoicesRouter.get("/pos/sales", requireAuth, requirePermission("pos.sales.view"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const saleWhere: any = { tenantId };
    const partnerScope = await resolvePartnerScope(req.user);
    if (partnerScope.isPartner) {
      if (partnerScope.blocked || partnerScope.kind !== "customer" || !partnerScope.customerId) {
        return res.json([]);
      }
      saleWhere.customerId = partnerScope.customerId;
    }

    const sales = await prisma.sale.findMany({
      where: saleWhere,
      include: {
        customer: true,
        details: true,
        payments: true,
      },
      orderBy: { createdAt: "desc" },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    const formatted = sales.map((s) => ({
      id: s.id,
      receiptNo: s.invoiceNo,
      customer: s.customerName || s.customer?.name || "Walk-in Customer",
      customerName: s.customerName || s.customer?.name || "Walk-in Customer",
      customerGstin: s.customerGstin || s.customer?.gstin || "",
      paymentMode: s.paymentMethod,
      subtotal: Number(s.subtotal),
      discountPct: s.discountPct ? Number(s.discountPct) : 0,
      discountAmt: Number(s.discountAmt),
      taxMode: s.taxMode || "sgst_cgst",
      cgst: Number(s.cgst),
      sgst: Number(s.sgst),
      igst: Number(s.igst),
      total: Number(s.total),
      cashier: s.cashierName || "Cashier",
      date: s.date.toISOString(),
      completedAt: s.createdAt.toISOString(),
      items: s.details.map((d) => ({
        id: d.productId,
        name: d.productName,
        sku: d.sku || "",
        hsn_sac: d.hsnSac || "",
        unit: d.unit || "Pcs",
        price: Number(d.price),
        qty: d.quantity,
        quantity: d.quantity,
        gst_rate: Number(d.taxRate),
      })),
    }));

    return res.json(formatted);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
});

// POST /api/invoices/pos/sales - Legacy POS Checkout alias (RBAC protected, honors warehouseId & updates RegisterShift)
invoicesRouter.post("/pos/sales", requireAuth, requirePermission("pos.sales.create"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const body = req.body;

    const items: any[] = body.items || [];
    if (items.length === 0) {
      return res.status(400).json({ error: "Cart is empty" });
    }

    let warehouseId = body.warehouseId;
    if (!warehouseId) {
      const defaultWh = await prisma.warehouse.findFirst({ where: { tenantId, isDefault: true } });
      warehouseId = defaultWh ? defaultWh.id : (await prisma.warehouse.findFirst({ where: { tenantId } }))?.id;
    }

    // Idempotency check: if a sale with this receiptNo already exists, return it
    const receiptNo = body.receiptNo;
    if (receiptNo) {
      const existingSale = await prisma.sale.findFirst({
        where: { tenantId, invoiceNo: receiptNo },
        include: { details: true, payments: true },
      });
      if (existingSale) {
        return res.json({
          ...body,
          id: existingSale.id,
          receiptNo: existingSale.invoiceNo,
          invoiceNo: existingSale.invoiceNo,
          completedAt: existingSale.createdAt.toISOString(),
          isDuplicate: true,
        });
      }
    }

    const count = await prisma.sale.count({ where: { tenantId } });
    const entropy = Math.floor(1000 + Math.random() * 9000);
    const invoiceNo = body.receiptNo || `REC-${new Date().getFullYear()}-${String(count + 1).padStart(4, "0")}-${entropy}`;

    const sale = await prisma.$transaction(async (tx) => {
      const createdSale = await tx.sale.create({
        data: {
          tenantId,
          invoiceNo,
          type: "pos",
          customerName: body.customer || body.customerName || "Walk-in Customer",
          customerGstin: body.customerGstin || "",
          warehouseId: warehouseId || null,
          cashierName: body.cashier || req.user?.email || "Cashier",
          subtotal: Number(body.subtotal || 0),
          discountPct: body.discountPct !== undefined ? Number(body.discountPct) : null,
          discountAmt: Number(body.discountAmt || 0),
          taxMode: body.taxMode || "sgst_cgst",
          cgst: Number(body.cgst || 0),
          sgst: Number(body.sgst || 0),
          igst: Number(body.igst || 0),
          totalTax: Number((body.cgst || 0) + (body.sgst || 0) + (body.igst || 0)),
          total: Number(body.total || 0),
          paidAmount: Number(body.total || 0),
          paymentStatus: "paid",
          paymentMethod: body.paymentMode || "Cash",
          date: body.date ? new Date(body.date) : new Date(),
        },
      });

      for (const item of items) {
        const productId = item.id;
        const lineQty = Number(item.qty || item.quantity || 1);
        const linePrice = Number(item.price || 0);
        const taxRate = Number(item.gst_rate !== undefined ? item.gst_rate : 18);
        const lineTax = Number((linePrice * lineQty * (taxRate / 100)));

        await tx.saleDetail.create({
          data: {
            saleId: createdSale.id,
            productId,
            productName: item.name || "Item",
            sku: item.sku || null,
            hsnSac: item.hsn_sac || null,
            unit: item.unit || "Pcs",
            price: linePrice,
            quantity: lineQty,
            taxRate,
            taxAmount: lineTax,
            discount: 0,
            subtotal: Number((linePrice * lineQty) + lineTax),
          },
        });

        // Decrement warehouse stock atomically via Centralized Stock Engine
        if (warehouseId && productId) {
          const product = await tx.product.findUnique({
            where: { id: productId },
            select: { id: true, name: true, type: true },
          });

          const isService = product?.type?.toLowerCase() === "service";

          if (!isService) {
            await InventoryMovementService.decreaseStock({
              tenantId,
              productId,
              warehouseId,
              quantity: lineQty,
              movementType: STOCK_MOVEMENT_TYPES.POS_SALE,
              referenceType: "SALE",
              referenceId: createdSale.id,
              createdById: (req as any).user?.userId || (req as any).user?.id,
              notes: `POS Sale checkout (${invoiceNo})`,
              tx,
            });
          }
        }
      }

      await tx.salePayment.create({
        data: {
          saleId: createdSale.id,
          amount: Number(body.total || 0),
          method: body.paymentMode || "Cash",
          referenceNo: invoiceNo,
        },
      });

      // Keep active RegisterShift synchronized even when legacy /invoices/pos/sales endpoint is invoked
      const openShift = await tx.registerShift.findFirst({
        where: { tenantId, status: "open", ...(body.registerId ? { registerId: String(body.registerId) } : {}) },
        orderBy: { openedAt: "desc" },
      });
      if (openShift) {
        const paidAmt = Number(body.total || 0);
        const mode = String(body.paymentMode || "Cash").toLowerCase();
        const updateData: any = {};
        if (mode.includes("cash")) {
          updateData.cashSales = { increment: paidAmt };
          updateData.expectedCash = { increment: paidAmt };
        } else if (mode.includes("card")) {
          updateData.cardSales = { increment: paidAmt };
        } else {
          updateData.upiSales = { increment: paidAmt };
        }
        await tx.registerShift.update({ where: { id: openShift.id }, data: updateData });
      }

      return createdSale;
    });

    // ⚡ Auto-post to Double-Entry General Ledger
    autoPostSaleToLedger({
      tenantId,
      saleId: sale.id,
      invoiceNo,
      total: Number(body.total || 0),
      subtotal: Number(body.subtotal || 0),
      totalTax: Number((body.cgst || 0) + (body.sgst || 0) + (body.igst || 0)),
      paymentMode: body.paymentMode || "Cash",
      isPaid: true,
    }).catch((e) => console.error("Auto-post POS sale to ledger error:", e));

    return res.status(201).json({
      ...body,
      id: sale.id,
      receiptNo: invoiceNo,
      completedAt: new Date().toISOString(),
    });
  } catch (err: any) {
    console.error("POS sale error:", err);
    if (err instanceof InsufficientStockError || err.code === "INSUFFICIENT_STOCK") {
      return res.status(409).json({
        error: err.message,
        code: "INSUFFICIENT_STOCK",
        productId: err.productId,
        warehouseId: err.warehouseId,
      });
    }
    return res.status(500).json({ error: err.message || "Failed to process POS sale" });
  }
});

// GET /api/invoices/pos/held - Retrieve held orders from HeldOrder table
invoicesRouter.get("/pos/held", requireAuth, requirePermission("pos.terminal.view"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const held = await prisma.heldOrder.findMany({
      where: { tenantId },
      orderBy: { heldAt: "desc" },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    return res.json(
      held.map((h) => ({
        id: h.id,
        name: h.label || "Held Order",
        label: h.label || "Held Order",
        customer: h.customerName || "Walk-in Customer",
        customerName: h.customerName || "Walk-in Customer",
        savedAt: h.heldAt.toISOString(),
        heldAt: h.heldAt.toISOString(),
        cart: h.cartData,
        items: h.cartData,
      }))
    );
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
});

// POST /api/invoices/pos/held - Save held order to HeldOrder table
invoicesRouter.post("/pos/held", requireAuth, requirePermission("pos.terminal.create"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const { heldOrders } = req.body;

    if (Array.isArray(heldOrders)) {
      await prisma.heldOrder.deleteMany({ where: { tenantId } });
      for (const order of heldOrders) {
        await prisma.heldOrder.create({
          data: {
            tenantId,
            label: order.name || order.label || "Held Order",
            customerName: order.customer || order.customerName || "Walk-in Customer",
            cartData: order.cart || order.items || [],
          },
        });
      }
    }

    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
});

function timingSafeMatchHex(a: string, b: string): boolean {
  if (!a || !b) return false;
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function verifyPublicStatementToken(tenantId: string, identifier: string, token: string): boolean {
  if (!tenantId || !identifier || !token) return false;
  const expected = crypto
    .createHmac("sha256", getJwtSecret())
    .update(`statement:${tenantId}:${identifier.toLowerCase().trim()}`)
    .digest("hex");
  return timingSafeMatchHex(token.trim(), expected);
}

function normalizePhoneTail10(raw?: string | null): string {
  const digits = String(raw || "").replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

/**
 * GET /api/invoices/public/client/statement
 * Public Client Portal: Tenant-scoped, verified customer statement lookup.
 * Prevents unauthenticated cross-tenant wildcard PII scraping.
 */
invoicesRouter.get("/public/client/statement", async (req, res) => {
  try {
    const db = rawPrisma || prisma;
    const rawQuery = String(req.query.query || req.query.invoiceNo || "").trim();
    const verifyEmail = String(req.query.email || "").trim().toLowerCase();
    const verifyPhone = String(req.query.phone || "").trim();
    const statementToken = String(req.query.token || "").trim();

    // 1. Resolve authenticated session if Authorization header was supplied
    let authTenantId: string | null = null;
    let authUserEmail: string | null = null;
    let isStaffOrAdmin = false;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith("Bearer ")) {
      try {
        const decoded = verifyToken(authHeader.slice(7).trim());
        if (decoded?.tenantId) {
          authTenantId = decoded.tenantId;
          authUserEmail = decoded.email ? String(decoded.email).toLowerCase().trim() : null;
          const roles = Array.isArray(decoded.roles) ? decoded.roles : [];
          isStaffOrAdmin = roles.some((r) =>
            ["super_admin", "tenant_admin", "admin", "workspace_admin", "hr_admin", "accountant", "finance"].includes(
              String(r).toLowerCase()
            )
          );
        }
      } catch {
        // Treat invalid token as unauthenticated
      }
    }

    // 2. Strictly resolve tenant scope (never query across all tenants)
    let tenantId: string | null = (req as any).resolvedTenant?.id || authTenantId || null;
    const requestedTenantId = String(req.query.tenantId || "").trim();
    const requestedTenantSlug = String(req.query.tenantSlug || req.headers["x-tenant-slug"] || "").trim().toLowerCase();

    if (!tenantId && (requestedTenantId || requestedTenantSlug)) {
      const tenant = await db.tenant.findFirst({
        where: requestedTenantId ? { id: requestedTenantId } : { slug: requestedTenantSlug },
        select: { id: true },
      });
      tenantId = tenant?.id || null;
    }

    if (!tenantId) {
      return res.status(400).json({
        error: "Workspace tenant context is required to retrieve a client statement.",
        code: "TENANT_SCOPE_REQUIRED",
      });
    }

    if (!rawQuery || rawQuery.length < 4) {
      return res.status(400).json({
        error: "Please provide an exact invoice number or verified client email address.",
        code: "EXACT_IDENTIFIER_REQUIRED",
      });
    }

    // 3. Enforce verification proof: signed statement token, authenticated tenant user,
    //    OR exact invoiceNo + matching customer email/phone verification.
    const hasValidSignedToken = Boolean(
      statementToken && verifyPublicStatementToken(tenantId, rawQuery, statementToken)
    );
    const isVerifiedPartner = Boolean(
      authTenantId === tenantId &&
        (isStaffOrAdmin || (authUserEmail && authUserEmail === rawQuery.toLowerCase()))
    );

    let sales: any[] = [];
    let verifiedCustomerEmail: string | null = null;

    if (hasValidSignedToken || isVerifiedPartner) {
      const normalizedEmailQuery = rawQuery.toLowerCase();
      sales = await db.sale.findMany({
        where: {
          tenantId,
          OR: [
            { invoiceNo: rawQuery },
            { customer: { email: { equals: normalizedEmailQuery, mode: "insensitive" } } },
          ],
        },
        include: {
          customer: true,
          payments: true,
          tenant: { select: { name: true, logoUrl: true } },
        },
        orderBy: { date: "desc" },
        take: 50,
      });
      verifiedCustomerEmail = sales[0]?.customer?.email || (rawQuery.includes("@") ? normalizedEmailQuery : null);
    } else {
      // Unauthenticated public access: MUST provide exact invoiceNo + exact matching customer email or phone
      if (!verifyEmail && !verifyPhone) {
        return res.status(403).json({
          error:
            "Verification required: provide a signed statement token, sign in, or supply both an exact invoice number and matching billing email or phone.",
          code: "STATEMENT_VERIFICATION_REQUIRED",
        });
      }

      const matchedInvoice = await db.sale.findFirst({
        where: {
          tenantId,
          invoiceNo: rawQuery,
        },
        include: {
          customer: true,
          payments: true,
          tenant: { select: { name: true, logoUrl: true } },
        },
      });

      if (!matchedInvoice) {
        return res.status(404).json({ error: "No statement records found for the provided verification details." });
      }

      const custEmail = String(matchedInvoice.customer?.email || "").toLowerCase().trim();
      const custPhone = normalizePhoneTail10(matchedInvoice.customer?.phone);
      const reqPhone = normalizePhoneTail10(verifyPhone);

      const emailMatches = Boolean(verifyEmail && custEmail && verifyEmail === custEmail);
      const phoneMatches = Boolean(reqPhone.length >= 10 && custPhone.length >= 10 && reqPhone === custPhone);

      if (!emailMatches && !phoneMatches) {
        return res.status(403).json({
          error: "Provided email or phone number does not match the invoice customer record.",
          code: "STATEMENT_VERIFICATION_FAILED",
        });
      }

      verifiedCustomerEmail = custEmail || null;
      if (matchedInvoice.customerId) {
        sales = await db.sale.findMany({
          where: {
            tenantId,
            customerId: matchedInvoice.customerId,
          },
          include: {
            customer: true,
            payments: true,
            tenant: { select: { name: true, logoUrl: true } },
          },
          orderBy: { date: "desc" },
          take: 50,
        });
      } else {
        sales = [matchedInvoice];
      }
    }

    if (sales.length === 0) {
      return res.status(404).json({ error: "No statement records found for the given search criteria" });
    }

    const primaryCustomer = sales[0].customer || {
      name: sales[0].customerName || "Valued Client",
      email: verifiedCustomerEmail || "",
      phone: "",
    };

    const totalInvoiced = sales.reduce((sum, s) => sum + Number(s.total || 0), 0);
    const totalPaid = sales.reduce((sum, s) => sum + Number(s.paidAmount || 0), 0);
    const totalOutstanding = Math.max(0, totalInvoiced - totalPaid);

    const invoices = sales.map((s) => ({
      id: s.id,
      invoiceNo: s.invoiceNo,
      date: s.date,
      dueDate: new Date(new Date(s.date).getTime() + 15 * 24 * 60 * 60 * 1000).toISOString(),
      grandTotal: Number(s.total || 0),
      paidAmount: Number(s.paidAmount || 0),
      dueAmount: Math.max(0, Number(s.total || 0) - Number(s.paidAmount || 0)),
      status: s.paymentStatus || (Number(s.paidAmount) >= Number(s.total) ? "paid" : "unpaid"),
    }));

    const proposals = verifiedCustomerEmail
      ? await db.crmProposal.findMany({
          where: {
            tenantId,
            clientEmail: { equals: verifiedCustomerEmail, mode: "insensitive" },
          },
          orderBy: { createdAt: "desc" },
          take: 10,
        })
      : [];

    return res.json({
      success: true,
      data: {
        customer: {
          name: primaryCustomer.name,
          email: primaryCustomer.email,
          phone: primaryCustomer.phone,
          address: (primaryCustomer as any)?.address || "",
        },
        company: {
          name: sales[0].tenant?.name || "Master ERP",
          logoUrl: sales[0].tenant?.logoUrl,
        },
        summary: {
          totalInvoiced,
          totalPaid,
          totalOutstanding,
          invoiceCount: sales.length,
          unpaidCount: invoices.filter((i) => i.status !== "paid").length,
          proposalCount: proposals.length,
        },
        invoices,
        proposals: proposals.map((p) => ({
          id: p.id,
          proposalNo: p.proposalNo,
          title: p.title,
          amount: Number(p.amount),
          status: p.status,
          date: p.validUntil ? p.validUntil.toISOString() : p.createdAt.toISOString(),
        })),
      },
    });
  } catch (err: any) {
    console.error("Public statement fetch error:", err);
    return res.status(500).json({ error: err.message || "Failed to load statement of account" });
  }
});

/**
 * GET /api/invoices/public/:id
 * Public Client Self-Service Portal: fetch invoice by id or invoiceNo without staff login
 */
invoicesRouter.get("/public/:id", async (req, res) => {
  try {
    const id = req.params.id;

    const sale = await (rawPrisma || prisma).sale.findFirst({
      where: {
        OR: [{ id }, { invoiceNo: id }],
      },
      include: {
        customer: true,
        warehouse: true,
        details: true,
        payments: true,
        tenant: true,
      },
    });

    if (!sale) {
      return res.status(404).json({ error: "Invoice not found or expired" });
    }

    // HC-09 Remediation: Dynamically resolve company legal establishment details
    let dynamicProfile: any = null;
    try {
      if (sale.tenantId) {
        dynamicProfile = await CompanyProfileService.getProfile(sale.tenantId);
      }
    } catch (_err) {
      // Graceful fallback to tenant entity
    }

    const resolvedAddress = [
      dynamicProfile?.registeredAddress,
      dynamicProfile?.registeredCity,
      dynamicProfile?.registeredState,
      dynamicProfile?.registeredPostalCode
    ].filter(Boolean).join(", ") || (sale.warehouse as any)?.location || sale.tenant?.address || "Registered Corporate Office";

    const formatted = {
      id: sale.id,
      invoiceNo: sale.invoiceNo,
      date: sale.date,
      dueDate: new Date(new Date(sale.date).getTime() + 15 * 24 * 60 * 60 * 1000).toISOString(),
      status: sale.paymentStatus || "unpaid",
      client: {
        name: sale.customer?.name || "Valued Client",
        email: sale.customer?.email || "billing@client.com",
        phone: sale.customer?.phone || "",
        address: sale.customer?.address || "Corporate Client Address",
        city: sale.customer?.city || "",
        taxNumber: (sale.customer as any)?.taxNumber || sale.customerGstin || "",
      },
      company: {
        name: dynamicProfile?.legalName || dynamicProfile?.tradeName || sale.tenant?.name || "Establishment Legal Entity",
        email: dynamicProfile?.email || (sale.tenant as any)?.email || "billing@domain.local",
        phone: dynamicProfile?.phone || (sale.tenant as any)?.phone || "",
        address: resolvedAddress,
        currency: (sale.tenant as any)?.currency || "INR",
        currencySymbol: "₹",
        gstin: dynamicProfile?.gstRegistrations?.find((g: any) => g.isPrimary)?.gstin || "",
        pan: dynamicProfile?.pan || "",
      },
      items: sale.details.map((d: any) => ({
        id: d.id,
        name: d.productName || "Service Item",
        quantity: d.quantity,
        unitPrice: Number(d.price || 0),
        tax: Number(d.taxAmount || 0),
        total: Number(d.subtotal || (d.quantity * Number(d.price || 0))),
      })),
      subtotal: Number(sale.subtotal || 0),
      taxAmount: Number(sale.totalTax || 0),
      discount: Number(sale.discountAmt || 0),
      grandTotal: Number(sale.total || 0),
      paidAmount: Number(sale.paidAmount || 0),
      dueAmount: Math.max(0, Number(sale.total || 0) - Number(sale.paidAmount || 0)),
      notes: sale.notes || "Thank you for your business. Please remit payment via bank transfer or the direct payment portal link.",
    };

    return res.json({ data: formatted });
  } catch (err: any) {
    console.error("Public invoice fetch error:", err);
    return res.status(500).json({ error: err.message || "Failed to load invoice" });
  }
});

async function resolvePublicRazorpayCredentials(tenantId: string): Promise<{
  keyId: string;
  keySecret: string;
  currency: string;
  environment: string;
}> {
  const db = rawPrisma || prisma;
  let keyId = "";
  let keySecret = "";
  let currency = "INR";
  let environment = process.env.NODE_ENV === "production" ? "live" : "sandbox";

  try {
    const tenantPayments = await SettingsService.getGroup("TENANT", tenantId, "payments", {
      decryptSecrets: true,
      noFallback: true,
    }).catch(() => null);
    const tv = tenantPayments?.values || {};
    if (typeof tv["payments.razorpay_key_id"] === "string" && tv["payments.razorpay_key_id"].trim()) {
      keyId = tv["payments.razorpay_key_id"].trim();
    }
    if (
      typeof tv["payments.razorpay_key_secret"] === "string" &&
      tv["payments.razorpay_key_secret"].trim() &&
      !tv["payments.razorpay_key_secret"].includes("••••")
    ) {
      keySecret = tv["payments.razorpay_key_secret"].trim();
    }
    if (typeof tv["payments.currency"] === "string" && tv["payments.currency"].trim()) {
      currency = tv["payments.currency"].trim().toUpperCase();
    }
    if (typeof tv["payments.razorpay_mode"] === "string" && tv["payments.razorpay_mode"].trim()) {
      environment = tv["payments.razorpay_mode"].trim().toLowerCase();
    }

    if (!keySecret || !keyId) {
      const slug = `system-razorpay-gateway-${tenantId}`;
      const page = db.cmsPage?.findUnique
        ? await db.cmsPage.findUnique({ where: { slug } }).catch(() => null)
        : null;
      if (page?.content) {
        const parsed = typeof page.content === "string" ? JSON.parse(page.content) : page.content;
        const cfg = parsed?.config || {};
        if (!keyId && typeof cfg.keyId === "string" && cfg.keyId.trim()) {
          keyId = cfg.keyId.trim();
        }
        if (
          !keySecret &&
          typeof cfg.keySecret === "string" &&
          cfg.keySecret.trim() &&
          !cfg.keySecret.includes("••••")
        ) {
          keySecret = cfg.keySecret.trim();
        }
        if (typeof cfg.currency === "string" && cfg.currency.trim()) {
          currency = cfg.currency.trim().toUpperCase();
        }
        if (typeof cfg.environment === "string" && cfg.environment.trim()) {
          environment = cfg.environment.trim().toLowerCase();
        }
      }
    }

    if (!keySecret) {
      const platformPayments = await SettingsService.getGroup("PLATFORM", null, "payments", {
        decryptSecrets: true,
      }).catch(() => null);
      const pv = platformPayments?.values || {};
      if (!keyId && typeof pv["payments.razorpay_key_id"] === "string" && pv["payments.razorpay_key_id"].trim()) {
        keyId = pv["payments.razorpay_key_id"].trim();
      }
      if (
        typeof pv["payments.razorpay_key_secret"] === "string" &&
        pv["payments.razorpay_key_secret"].trim() &&
        !pv["payments.razorpay_key_secret"].includes("••••")
      ) {
        keySecret = pv["payments.razorpay_key_secret"].trim();
      }
    }
  } catch {
    // Fall through to env check
  }

  if (!keyId && process.env.RAZORPAY_KEY_ID) {
    keyId = process.env.RAZORPAY_KEY_ID.trim();
  }
  if (!keySecret && process.env.RAZORPAY_KEY_SECRET) {
    keySecret = process.env.RAZORPAY_KEY_SECRET.trim();
  }

  return { keyId, keySecret, currency, environment };
}

/**
 * POST /api/invoices/public/:id/create-order
 * Creates a Razorpay order strictly bound to this exact sale.id + remaining due amount,
 * persists a PaymentGatewayTransaction binding, and returns a signed orderBindingToken.
 */
invoicesRouter.post("/public/:id/create-order", sensitiveEndpointLimiter, async (req, res) => {
  try {
    const db = rawPrisma || prisma;
    const id = req.params.id;
    const hostTenantId = (req as any).resolvedTenant?.id || null;

    const sale = await db.sale.findFirst({
      where: {
        ...(hostTenantId ? { tenantId: hostTenantId } : {}),
        OR: [{ id }, { invoiceNo: id }],
      },
      include: {
        tenant: { select: { currency: true } },
      },
    });

    if (!sale) {
      return res.status(404).json({ error: "Invoice not found" });
    }

    if (String(sale.paymentStatus || "").toLowerCase() === "paid") {
      return res.status(409).json({ error: "Invoice is already marked as paid.", code: "ALREADY_PAID" });
    }

    const { remainingAmount, remainingPaise } = computeRemainingDuePaise(sale);
    if (remainingPaise <= 0) {
      return res.status(409).json({ error: "Invoice has no remaining balance due.", code: "ALREADY_PAID" });
    }

    const creds = await resolvePublicRazorpayCredentials(sale.tenantId);
    if (!creds.keyId || !creds.keySecret) {
      return res.status(503).json({
        error: "Online payment gateway is not configured for this workspace.",
        code: "PAYMENT_GATEWAY_UNAVAILABLE",
      });
    }

    const hasLiveKey = creds.keyId.startsWith("rzp_live_") || creds.keySecret.startsWith("rzp_live_");
    if ((creds.environment === "sandbox" || process.env.NODE_ENV !== "production") && hasLiveKey) {
      return res.status(400).json({
        error: "Live Razorpay credentials (rzp_live_*) are strictly prohibited in sandbox/non-production mode.",
        code: "LIVE_KEYS_PROHIBITED_IN_SANDBOX",
      });
    }

    const currency = (
      String((sale as any).tenant?.currency || creds.currency || "INR")
    ).trim().toUpperCase();

    const basicAuth = Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString("base64");
    const rzpResponse = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Basic ${basicAuth}` },
      body: JSON.stringify({
        amount: remainingPaise,
        currency,
        receipt: String(sale.invoiceNo || sale.id).slice(0, 40),
        notes: {
          tenantId: sale.tenantId,
          saleId: sale.id,
          invoiceNo: sale.invoiceNo,
        },
      }),
    });

    if (!rzpResponse.ok) {
      return res.status(502).json({
        error: "Payment gateway could not create a checkout order. Please try again.",
        code: "RAZORPAY_ORDER_CREATE_FAILED",
      });
    }

    const rzpOrder: any = await rzpResponse.json();
    const orderId = String(rzpOrder?.id || "").trim();
    if (!orderId) {
      return res.status(502).json({
        error: "Payment gateway returned an invalid order response.",
        code: "RAZORPAY_ORDER_INVALID",
      });
    }

    // Persist authoritative order-to-invoice binding
    if (db.paymentGatewayTransaction?.upsert) {
      await db.paymentGatewayTransaction.upsert({
        where: {
          tenantId_provider_providerOrderId: {
            tenantId: sale.tenantId,
            provider: "razorpay",
            providerOrderId: orderId,
          },
        },
        create: {
          tenantId: sale.tenantId,
          saleId: sale.id,
          provider: "razorpay",
          providerOrderId: orderId,
          amount: remainingAmount,
          currency,
          status: "created",
          payload: rzpOrder,
        },
        update: {
          saleId: sale.id,
          amount: remainingAmount,
          currency,
          payload: rzpOrder,
        },
      });
    }

    const orderBindingToken = signInvoiceOrderBinding({
      tenantId: sale.tenantId,
      saleId: sale.id,
      orderId,
      amountPaise: remainingPaise,
      currency,
    });

    return res.status(201).json({
      success: true,
      orderId,
      amount: remainingAmount,
      amountPaise: remainingPaise,
      currency,
      keyId: creds.keyId,
      saleId: sale.id,
      invoiceNo: sale.invoiceNo,
      orderBindingToken,
    });
  } catch (err: any) {
    console.error("Public invoice create-order error:", err);
    return res.status(500).json({ error: err.message || "Failed to initiate invoice payment order" });
  }
});

/**
 * POST /api/invoices/public/:id/pay
 * Public payment verification & settlement — FAIL-CLOSED without cryptographic payment gateway proof
 * AND authoritative binding of orderId to this exact sale.id + expected remaining payable amount.
 */
invoicesRouter.post("/public/:id/pay", sensitiveEndpointLimiter, async (req, res) => {
  try {
    const db = rawPrisma || prisma;
    const id = req.params.id;
    const body = req.body || {};
    const orderId = String(body.razorpay_order_id || body.razorpayOrderId || "").trim();
    const paymentId = String(body.razorpay_payment_id || body.razorpayPaymentId || "").trim();
    const signature = String(body.razorpay_signature || body.razorpaySignature || "").trim();
    const paymentMethod = String(body.paymentMethod || "razorpay").trim();
    const bindingToken = String(
      body.orderBindingToken ||
        body.order_binding_token ||
        req.headers["x-order-binding-token"] ||
        ""
    ).trim();

    // FAIL CLOSED: Never mark an invoice paid or post GL revenue without verified gateway signature proof
    if (!orderId || !paymentId || !signature) {
      return res.status(400).json({
        error:
          "Verified payment gateway proof (razorpay_order_id, razorpay_payment_id, razorpay_signature) is required to settle an invoice.",
        code: "PAYMENT_PROOF_REQUIRED",
      });
    }

    const hostTenantId = (req as any).resolvedTenant?.id || null;
    const sale = await db.sale.findFirst({
      where: {
        ...(hostTenantId ? { tenantId: hostTenantId } : {}),
        OR: [{ id }, { invoiceNo: id }],
      },
    });

    if (!sale) {
      return res.status(404).json({ error: "Invoice not found" });
    }

    if (String(sale.paymentStatus || "").toLowerCase() === "paid") {
      return res.status(409).json({ error: "Invoice is already marked as paid.", code: "ALREADY_PAID" });
    }

    const { remainingAmount, remainingPaise } = computeRemainingDuePaise(sale);
    if (remainingPaise <= 0) {
      return res.status(409).json({ error: "Invoice has no remaining balance due.", code: "ALREADY_PAID" });
    }

    // Resolve tenant or platform Razorpay credentials (fail closed if unconfigured)
    const creds = await resolvePublicRazorpayCredentials(sale.tenantId);
    const razorpayKeySecret = creds.keySecret;
    const razorpayKeyId = creds.keyId;

    if (!razorpayKeySecret) {
      return res.status(403).json({
        error: "Online payment gateway verification secret is not configured for this workspace.",
        code: "PAYMENT_VERIFICATION_UNAVAILABLE",
      });
    }

    const expectedSig = crypto
      .createHmac("sha256", razorpayKeySecret)
      .update(`${orderId}|${paymentId}`)
      .digest("hex");

    if (!timingSafeMatchHex(signature, expectedSig)) {
      return res.status(403).json({
        error: "Invalid payment gateway cryptographic signature.",
        code: "INVALID_PAYMENT_SIGNATURE",
      });
    }

    // Wave 2.1: Authoritatively bind orderId to this exact sale.id, tenantId, and remaining payable amount
    let orderBoundAndAmountVerified = false;

    // 1. Check persisted PaymentGatewayTransaction across tenants to catch cross-tenant / cross-invoice order reuse
    const storedOrderTx = db.paymentGatewayTransaction?.findFirst
      ? await db.paymentGatewayTransaction
          .findFirst({
            where: { provider: "razorpay", providerOrderId: orderId },
          })
          .catch(() => null)
      : null;

    if (storedOrderTx) {
      if (storedOrderTx.tenantId !== sale.tenantId) {
        return res.status(403).json({
          error: "Payment order does not belong to this workspace.",
          code: "ORDER_INVOICE_MISMATCH",
        });
      }
      if (storedOrderTx.saleId && storedOrderTx.saleId !== sale.id) {
        return res.status(403).json({
          error: "Payment order was created for a different invoice and cannot settle this invoice.",
          code: "ORDER_INVOICE_MISMATCH",
        });
      }
      const storedStatus = String(storedOrderTx.status || "").toLowerCase();
      if (
        storedStatus === "captured" ||
        storedStatus === "paid" ||
        (storedOrderTx.providerPaymentId && storedOrderTx.providerPaymentId !== paymentId)
      ) {
        return res.status(409).json({
          error: "This payment order has already been settled.",
          code: "ORDER_ALREADY_SETTLED",
        });
      }
      const storedAmountPaise = Math.round(Number(storedOrderTx.amount || 0) * 100);
      if (storedAmountPaise !== remainingPaise) {
        return res.status(403).json({
          error: "Payment order amount does not match the invoice remaining balance due.",
          code: "ORDER_AMOUNT_MISMATCH",
        });
      }
      if (storedOrderTx.saleId === sale.id) {
        orderBoundAndAmountVerified = true;
      } else {
        const payloadNotes = (storedOrderTx.payload as any)?.notes || {};
        const payloadSaleId = String(payloadNotes.saleId || payloadNotes.invoiceId || "").trim();
        if (payloadSaleId && payloadSaleId !== sale.id) {
          return res.status(403).json({
            error: "Payment order metadata references a different invoice.",
            code: "ORDER_INVOICE_MISMATCH",
          });
        }
        if (payloadSaleId === sale.id) {
          orderBoundAndAmountVerified = true;
        }
      }
    }

    // 2. Validate signed orderBindingToken whenever supplied
    if (bindingToken) {
      const tokenCheck = verifyInvoiceOrderBinding({
        token: bindingToken,
        tenantId: sale.tenantId,
        saleId: sale.id,
        orderId,
        expectedAmountPaise: remainingPaise,
      });
      if (!tokenCheck.valid && "error" in tokenCheck) {
        return res.status(403).json({
          error: tokenCheck.error,
          code: tokenCheck.code,
        });
      }
      orderBoundAndAmountVerified = true;
    }

    // 3. Authoritative Razorpay Order API verification when keyId is configured and binding not yet proven
    if (!orderBoundAndAmountVerified && razorpayKeyId) {
      try {
        const basicAuth = Buffer.from(`${razorpayKeyId}:${razorpayKeySecret}`).toString("base64");
        const rzpRes = await fetch(
          `https://api.razorpay.com/v1/orders/${encodeURIComponent(orderId)}`,
          {
            method: "GET",
            headers: { Authorization: `Basic ${basicAuth}` },
          }
        );
        if (!rzpRes.ok) {
          return res.status(403).json({
            error: "Unable to verify payment order ownership with Razorpay.",
            code: "ORDER_VERIFICATION_FAILED",
          });
        }
        const rzpOrder: any = await rzpRes.json();
        const notes = rzpOrder?.notes || {};
        const orderTenantId = String(notes.tenantId || "").trim();
        const orderSaleId = String(notes.saleId || notes.invoiceId || "").trim();
        const orderAmountPaise = Math.round(Number(rzpOrder?.amount || 0));

        if (orderTenantId && orderTenantId !== sale.tenantId) {
          return res.status(403).json({
            error: "Razorpay order belongs to a different workspace.",
            code: "ORDER_INVOICE_MISMATCH",
          });
        }
        if (!orderSaleId || orderSaleId !== sale.id) {
          return res.status(403).json({
            error: "Razorpay order is not bound to this invoice.",
            code: "ORDER_INVOICE_MISMATCH",
          });
        }
        if (orderAmountPaise !== remainingPaise) {
          return res.status(403).json({
            error: "Razorpay order amount does not match the invoice remaining balance due.",
            code: "ORDER_AMOUNT_MISMATCH",
          });
        }
        orderBoundAndAmountVerified = true;
      } catch {
        return res.status(403).json({
          error: "Unable to verify payment order binding with Razorpay.",
          code: "ORDER_VERIFICATION_FAILED",
        });
      }
    }

    // FAIL CLOSED: Reject unbound orders even with a valid Razorpay HMAC signature
    if (!orderBoundAndAmountVerified) {
      return res.status(403).json({
        error:
          "Payment order is not bound to this invoice and payable amount. Create an invoice checkout order first.",
        code: "ORDER_BINDING_REQUIRED",
      });
    }

    // Prevent payment reference replay across invoices
    const existingPayment = await db.salePayment.findFirst({
      where: { referenceNo: paymentId },
      select: { id: true },
    });
    if (existingPayment) {
      return res.status(409).json({
        error: "This payment reference has already been processed.",
        code: "DUPLICATE_PAYMENT_REFERENCE",
      });
    }

    const updated = await db.sale.update({
      where: { id: sale.id },
      data: {
        paymentStatus: "paid",
        paidAmount: sale.total,
        payments: {
          create: {
            amount: remainingAmount,
            method: paymentMethod,
            referenceNo: paymentId,
          },
        },
      },
    });

    // Record captured gateway transaction binding (best-effort)
    if (db.paymentGatewayTransaction?.upsert) {
      await db.paymentGatewayTransaction
        .upsert({
          where: {
            tenantId_provider_providerOrderId: {
              tenantId: sale.tenantId,
              provider: "razorpay",
              providerOrderId: orderId,
            },
          },
          create: {
            tenantId: sale.tenantId,
            saleId: sale.id,
            provider: "razorpay",
            providerOrderId: orderId,
            providerPaymentId: paymentId,
            amount: remainingAmount,
            currency: creds.currency || "INR",
            status: "captured",
            method: paymentMethod,
            verifiedAt: new Date(),
          },
          update: {
            saleId: sale.id,
            providerPaymentId: paymentId,
            status: "captured",
            method: paymentMethod,
            verifiedAt: new Date(),
          },
        })
        .catch(() => {});
    }

    // ⚡ Auto-post to Double-Entry General Ledger
    autoPostSaleToLedger({
      tenantId: sale.tenantId,
      saleId: sale.id,
      invoiceNo: sale.invoiceNo,
      total: Number(sale.total || 0),
      subtotal: Number(sale.subtotal || 0),
      totalTax: Number(sale.totalTax || 0),
      paymentMode: paymentMethod || "Online Gateway",
      isPaid: true,
    }).catch((e) => console.error("Auto-post public payment to ledger error:", e));

    return res.json({
      success: true,
      message: "Payment verified and processed successfully. Receipt generated.",
      data: updated,
    });
  } catch (err: any) {
    console.error("Public invoice payment error:", err);
    return res.status(500).json({ error: err.message || "Payment processing failed" });
  }
});
