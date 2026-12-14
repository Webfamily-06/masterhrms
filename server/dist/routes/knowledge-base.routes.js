"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.knowledgeBaseRouter = void 0;
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const tenant_context_middleware_1 = require("../middleware/tenant-context.middleware");
const entitlements_1 = require("../middleware/entitlements");
const tenant_1 = require("../lib/tenant");
const prisma_1 = require("../prisma");
const knowledge_base_service_1 = require("../services/knowledge-base.service");
const cloud_drive_vault_service_1 = require("../services/cloud-drive-vault.service");
exports.knowledgeBaseRouter = (0, express_1.Router)();
exports.knowledgeBaseRouter.use(auth_1.requireAuth, tenant_context_middleware_1.resolveTenantContext, (0, entitlements_1.requireCoreModule)("support"));
async function loadTenantArticles(tenantId) {
    const db = prisma_1.rawPrisma || prisma_1.prisma;
    const setting = await db.setting.findFirst({
        where: { scope: "TENANT", scopeId: tenantId, group: "knowledge_base", key: "articles" },
    });
    const items = Array.isArray(setting?.valueJson?.items)
        ? setting.valueJson.items
        : [];
    return { settingId: setting?.id || null, items };
}
async function saveTenantArticles(tenantId, settingId, items) {
    const db = prisma_1.rawPrisma || prisma_1.prisma;
    if (settingId) {
        await db.setting.update({
            where: { id: settingId },
            data: { valueJson: { items }, version: { increment: 1 } },
        });
    }
    else {
        await db.setting.create({
            data: {
                scope: "TENANT",
                scopeId: tenantId,
                group: "knowledge_base",
                key: "articles",
                valueJson: { items },
                valueType: "json",
                version: 1,
            },
        });
    }
}
// GET /api/knowledge-base/categories
exports.knowledgeBaseRouter.get("/categories", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const categories = await knowledge_base_service_1.KnowledgeBaseService.listCategories(tenantId);
        return res.json({ success: true, categories });
    }
    catch (err) {
        return res.status(500).json({ success: false, error: err.message });
    }
});
// POST /api/knowledge-base/categories
exports.knowledgeBaseRouter.post("/categories", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { name, slug, description, icon, sortOrder } = req.body;
        if (!name || !name.trim()) {
            return res.status(400).json({ success: false, error: "Category name is required" });
        }
        const category = await knowledge_base_service_1.KnowledgeBaseService.createCategory(tenantId, {
            name,
            slug,
            description,
            icon,
            sortOrder,
        });
        return res.status(201).json({ success: true, category });
    }
    catch (err) {
        return res.status(500).json({ success: false, error: err.message });
    }
});
// GET /api/knowledge-base/articles
exports.knowledgeBaseRouter.get("/articles", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { categoryId, status, tag, search } = req.query;
        const articles = await knowledge_base_service_1.KnowledgeBaseService.listArticles(tenantId, {
            categoryId: categoryId,
            status: status,
            tag: tag,
            search: search,
        });
        return res.json({ success: true, articles });
    }
    catch (err) {
        return res.status(500).json({ success: false, error: err.message });
    }
});
// GET /api/knowledge-base/articles/:idOrSlug
exports.knowledgeBaseRouter.get("/articles/:idOrSlug", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const article = await knowledge_base_service_1.KnowledgeBaseService.getArticle(tenantId, req.params.idOrSlug);
        if (!article) {
            return res.status(404).json({ success: false, error: "Article not found" });
        }
        // Automatically count view on read
        await knowledge_base_service_1.KnowledgeBaseService.incrementView(tenantId, article.id);
        article.viewCount = (article.viewCount || 0) + 1;
        return res.json({ success: true, article });
    }
    catch (err) {
        return res.status(500).json({ success: false, error: err.message });
    }
});
// POST /api/knowledge-base/articles
exports.knowledgeBaseRouter.post("/articles", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const userId = req.user?.userId || req.user?.id || "user_system";
        const userName = req.user?.name || req.user?.email || "User";
        const { categoryId, title, slug, summary, content, tags, status, changeNote } = req.body;
        if (!categoryId || !title || !content) {
            return res.status(400).json({
                success: false,
                error: "categoryId, title, and content are required",
            });
        }
        const sanitizedContent = cloud_drive_vault_service_1.KbRevisionService.sanitizeArticleContent(String(content));
        const sanitizedSummary = summary !== undefined ? cloud_drive_vault_service_1.KbRevisionService.sanitizeArticleContent(String(summary)) : undefined;
        const article = await knowledge_base_service_1.KnowledgeBaseService.createArticle(tenantId, {
            categoryId,
            title,
            slug,
            summary: sanitizedSummary,
            content: sanitizedContent,
            tags,
            status,
        }, userId, userName);
        const revision = await cloud_drive_vault_service_1.KbRevisionService.recordRevision(tenantId, article.id, {
            title: article.title,
            content: article.content,
            summary: article.summary,
            changeNote: typeof changeNote === "string" && changeNote.trim() ? changeNote : "Initial version",
            editedBy: userName || userId,
        });
        return res.status(201).json({ success: true, article, revision });
    }
    catch (err) {
        if (err instanceof cloud_drive_vault_service_1.CloudDriveVaultError) {
            return res.status(err.statusCode).json({ success: false, code: err.code, error: err.message });
        }
        return res.status(500).json({ success: false, error: err.message });
    }
});
// PUT /api/knowledge-base/articles/:id
exports.knowledgeBaseRouter.put("/articles/:id", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const userId = req.user?.userId || req.user?.id || "user_system";
        const userName = req.user?.name || req.user?.email || "User";
        const { settingId, items } = await loadTenantArticles(tenantId);
        const article = items.find((a) => a.id === req.params.id || a.slug === req.params.id);
        if (!article) {
            return res.status(404).json({ success: false, error: "Article not found" });
        }
        const { categoryId, title, slug, summary, content, tags, status, changeNote } = req.body || {};
        const nowIso = new Date().toISOString();
        if (categoryId !== undefined) {
            article.categoryId = String(categoryId);
        }
        if (title !== undefined && String(title).trim()) {
            article.title = String(title).trim();
        }
        if (slug !== undefined && String(slug).trim()) {
            article.slug = String(slug)
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, "-")
                .replace(/(^-|-$)/g, "");
        }
        if (summary !== undefined) {
            article.summary = cloud_drive_vault_service_1.KbRevisionService.sanitizeArticleContent(String(summary));
        }
        if (content !== undefined) {
            article.content = cloud_drive_vault_service_1.KbRevisionService.sanitizeArticleContent(String(content));
        }
        if (Array.isArray(tags)) {
            article.tags = tags.map((t) => String(t));
        }
        if (status !== undefined) {
            article.status = status;
            if (article.status === "PUBLISHED" && !article.publishedAt) {
                article.publishedAt = nowIso;
            }
        }
        article.updatedAt = nowIso;
        await saveTenantArticles(tenantId, settingId, items);
        const revision = await cloud_drive_vault_service_1.KbRevisionService.recordRevision(tenantId, article.id, {
            title: article.title,
            content: article.content,
            summary: article.summary,
            changeNote: typeof changeNote === "string" ? changeNote : undefined,
            editedBy: userName || userId,
        });
        return res.json({ success: true, article, revision });
    }
    catch (err) {
        if (err instanceof cloud_drive_vault_service_1.CloudDriveVaultError) {
            return res.status(err.statusCode).json({ success: false, code: err.code, error: err.message });
        }
        return res.status(500).json({ success: false, error: err.message });
    }
});
// GET /api/knowledge-base/articles/:id/revisions
exports.knowledgeBaseRouter.get("/articles/:id/revisions", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const article = await knowledge_base_service_1.KnowledgeBaseService.getArticle(tenantId, req.params.id);
        if (!article) {
            return res.status(404).json({ success: false, error: "Article not found" });
        }
        const revisions = await cloud_drive_vault_service_1.KbRevisionService.listRevisions(tenantId, article.id);
        return res.json({ success: true, articleId: article.id, revisions });
    }
    catch (err) {
        if (err instanceof cloud_drive_vault_service_1.CloudDriveVaultError) {
            return res.status(err.statusCode).json({ success: false, code: err.code, error: err.message });
        }
        return res.status(500).json({ success: false, error: err.message });
    }
});
// POST /api/knowledge-base/articles/:id/revisions/:revisionId/rollback
exports.knowledgeBaseRouter.post("/articles/:id/revisions/:revisionId/rollback", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const userId = req.user?.userId || req.user?.id || "user_system";
        const userName = req.user?.name || req.user?.email || "User";
        const { settingId, items } = await loadTenantArticles(tenantId);
        const article = items.find((a) => a.id === req.params.id || a.slug === req.params.id);
        if (!article) {
            return res.status(404).json({ success: false, error: "Article not found" });
        }
        const rollback = await cloud_drive_vault_service_1.KbRevisionService.getRevisionForRollback(tenantId, article.id, req.params.revisionId, {
            editedBy: userName || userId,
            changeNote: typeof req.body?.changeNote === "string" ? req.body.changeNote : undefined,
        });
        article.title = rollback.title;
        article.content = rollback.content;
        if (rollback.summary !== undefined) {
            article.summary = rollback.summary;
        }
        article.updatedAt = new Date().toISOString();
        await saveTenantArticles(tenantId, settingId, items);
        return res.json({
            success: true,
            article,
            revision: rollback.revision,
            restoredFrom: rollback.restoredFrom,
        });
    }
    catch (err) {
        if (err instanceof cloud_drive_vault_service_1.CloudDriveVaultError) {
            return res.status(err.statusCode).json({ success: false, code: err.code, error: err.message });
        }
        return res.status(500).json({ success: false, error: err.message });
    }
});
// POST /api/knowledge-base/articles/:id/vote
exports.knowledgeBaseRouter.post("/articles/:id/vote", async (req, res) => {
    try {
        const tenantId = (0, tenant_1.resolveTenantId)(req, res);
        if (!tenantId)
            return;
        const { helpful } = req.body;
        if (helpful === undefined) {
            return res.status(400).json({ success: false, error: "helpful boolean flag is required" });
        }
        const userId = req.user?.userId || req.user?.id || "user_system";
        const { settingId, items } = await loadTenantArticles(tenantId);
        const article = items.find((a) => a.id === req.params.id || a.slug === req.params.id);
        if (!article) {
            return res.status(404).json({ success: false, error: "Article not found" });
        }
        const voteStats = await cloud_drive_vault_service_1.KbRevisionService.recordArticleVote(tenantId, article.id, {
            voterKey: userId,
            helpful: Boolean(helpful),
        });
        article.helpfulCount = voteStats.helpfulCount;
        article.notHelpfulCount = voteStats.unhelpfulCount;
        article.updatedAt = new Date().toISOString();
        await saveTenantArticles(tenantId, settingId, items);
        return res.json({
            success: true,
            article,
            voteStats,
            helpfulCount: voteStats.helpfulCount,
            unhelpfulCount: voteStats.unhelpfulCount,
            helpfulRatio: voteStats.helpfulRatio,
        });
    }
    catch (err) {
        if (err instanceof cloud_drive_vault_service_1.CloudDriveVaultError) {
            return res.status(err.statusCode).json({ success: false, code: err.code, error: err.message });
        }
        return res.status(500).json({ success: false, error: err.message });
    }
});
