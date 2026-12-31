import { Router, Response } from "express";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { requireCoreModule } from "../middleware/entitlements";
import { requireHrAdminGuard } from "../middleware/domain-rbac.middleware";
import { resolveTenantId } from "../lib/tenant";
import { rawPrisma, prisma as proxiedPrisma } from "../prisma";
import { AuditService } from "../services/audit.service";
import {
  KnowledgeBaseService,
  ArticleStatus,
  type KnowledgeArticle,
} from "../services/knowledge-base.service";
import {
  CloudDriveVaultError,
  KbRevisionService,
} from "../services/cloud-drive-vault.service";

export const knowledgeBaseRouter = Router();

knowledgeBaseRouter.use(requireAuth, resolveTenantContext, requireCoreModule("support"));

const requireKbEditor = requireHrAdminGuard({
  allowReads: false,
  allowedRoles: ["tenant_admin", "admin", "workspace_admin", "owner", "hr_admin", "hr_manager"],
  allowedPermissions: ["support.faq.manage", "support.tickets.manage", "knowledge_base.manage"],
  deniedMessage: "Forbidden: Administrator, HR, or Support Editor privileges are required to modify Knowledge Base content.",
  code: "KB_EDITOR_REQUIRED",
});

async function loadTenantArticles(
  tenantId: string
): Promise<{ settingId: string | null; items: KnowledgeArticle[] }> {
  const db = proxiedPrisma;
  const setting = await db.setting.findFirst({
    where: { scope: "TENANT", scopeId: tenantId, group: "knowledge_base", key: "articles" },
  });
  const items = Array.isArray((setting?.valueJson as any)?.items)
    ? ((setting!.valueJson as any).items as KnowledgeArticle[])
    : [];
  return { settingId: setting?.id || null, items };
}

async function saveTenantArticles(
  tenantId: string,
  settingId: string | null,
  items: KnowledgeArticle[]
): Promise<void> {
  const db = proxiedPrisma;
  if (settingId) {
    await db.setting.update({
      where: { id: settingId },
      data: { valueJson: { items } as any, version: { increment: 1 } },
    });
  } else {
    await db.setting.create({
      data: {
        scope: "TENANT",
        scopeId: tenantId,
        group: "knowledge_base",
        key: "articles",
        valueJson: { items } as any,
        valueType: "json",
        version: 1,
      },
    });
  }
}

// GET /api/knowledge-base/categories
knowledgeBaseRouter.get("/categories", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const categories = await KnowledgeBaseService.listCategories(tenantId);
    return res.json({ success: true, categories });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/knowledge-base/categories
knowledgeBaseRouter.post("/categories", requireKbEditor, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const { name, slug, description, icon, sortOrder } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, error: "Category name is required" });
    }

    const category = await KnowledgeBaseService.createCategory(tenantId, {
      name,
      slug,
      description,
      icon,
      sortOrder,
    });

    await AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || (req.user as any)?.id || null,
      actorEmail: req.user?.email || null,
      action: "kb.category.created",
      entityType: "KnowledgeBaseCategory",
      entityId: String(category.id || slug || name),
      newState: { name: category.name, slug: category.slug },
    }).catch(() => {});

    return res.status(201).json({ success: true, category });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/knowledge-base/articles
knowledgeBaseRouter.get("/articles", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const { categoryId, status, tag, search } = req.query;
    const articles = await KnowledgeBaseService.listArticles(tenantId, {
      categoryId: categoryId as string,
      status: status as ArticleStatus,
      tag: tag as string,
      search: search as string,
    });
    return res.json({ success: true, articles });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/knowledge-base/articles/:idOrSlug
knowledgeBaseRouter.get("/articles/:idOrSlug", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const article = await KnowledgeBaseService.getArticle(tenantId, req.params.idOrSlug);
    if (!article) {
      return res.status(404).json({ success: false, error: "Article not found" });
    }

    // Automatically count view on read
    await KnowledgeBaseService.incrementView(tenantId, article.id);
    article.viewCount = (article.viewCount || 0) + 1;

    return res.json({ success: true, article });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/knowledge-base/articles
knowledgeBaseRouter.post("/articles", requireKbEditor, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const userId = req.user?.userId || (req.user as any)?.id || "user_system";
    const userName = (req.user as any)?.name || (req.user as any)?.email || "User";
    const { categoryId, title, slug, summary, content, tags, status, changeNote } = req.body;

    if (!categoryId || !title || !content) {
      return res.status(400).json({
        success: false,
        error: "categoryId, title, and content are required",
      });
    }

    const sanitizedContent = KbRevisionService.sanitizeArticleContent(String(content));
    const sanitizedSummary =
      summary !== undefined ? KbRevisionService.sanitizeArticleContent(String(summary)) : undefined;

    const article = await KnowledgeBaseService.createArticle(
      tenantId,
      {
        categoryId,
        title,
        slug,
        summary: sanitizedSummary,
        content: sanitizedContent,
        tags,
        status,
      },
      userId,
      userName
    );

    const revision = await KbRevisionService.recordRevision(tenantId, article.id, {
      title: article.title,
      content: article.content,
      summary: article.summary,
      changeNote: typeof changeNote === "string" && changeNote.trim() ? changeNote : "Initial version",
      editedBy: userName || userId,
    });

    await AuditService.logMutation({
      tenantId,
      actorId: userId,
      actorEmail: req.user?.email || null,
      action: "kb.article.created",
      entityType: "KnowledgeBaseArticle",
      entityId: article.id,
      newState: { title: article.title, categoryId: article.categoryId, status: article.status },
    }).catch(() => {});

    return res.status(201).json({ success: true, article, revision });
  } catch (err: any) {
    if (err instanceof CloudDriveVaultError) {
      return res.status(err.statusCode).json({ success: false, code: err.code, error: err.message });
    }
    return res.status(500).json({ success: false, error: err.message });
  }
});

// PUT /api/knowledge-base/articles/:id
knowledgeBaseRouter.put("/articles/:id", requireKbEditor, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const userId = req.user?.userId || (req.user as any)?.id || "user_system";
    const userName = (req.user as any)?.name || (req.user as any)?.email || "User";
    const { settingId, items } = await loadTenantArticles(tenantId);
    const article = items.find((a) => a.id === req.params.id || a.slug === req.params.id);

    if (!article) {
      return res.status(404).json({ success: false, error: "Article not found" });
    }

    const oldSnapshot = { title: article.title, status: article.status, categoryId: article.categoryId };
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
      article.summary = KbRevisionService.sanitizeArticleContent(String(summary));
    }
    if (content !== undefined) {
      article.content = KbRevisionService.sanitizeArticleContent(String(content));
    }
    if (Array.isArray(tags)) {
      article.tags = tags.map((t) => String(t));
    }
    if (status !== undefined) {
      article.status = status as ArticleStatus;
      if (article.status === "PUBLISHED" && !article.publishedAt) {
        article.publishedAt = nowIso;
      }
    }
    article.updatedAt = nowIso;

    await saveTenantArticles(tenantId, settingId, items);

    const revision = await KbRevisionService.recordRevision(tenantId, article.id, {
      title: article.title,
      content: article.content,
      summary: article.summary,
      changeNote: typeof changeNote === "string" ? changeNote : undefined,
      editedBy: userName || userId,
    });

    await AuditService.logMutation({
      tenantId,
      actorId: userId,
      actorEmail: req.user?.email || null,
      action: "kb.article.updated",
      entityType: "KnowledgeBaseArticle",
      entityId: article.id,
      oldState: oldSnapshot,
      newState: { title: article.title, status: article.status, categoryId: article.categoryId },
    }).catch(() => {});

    return res.json({ success: true, article, revision });
  } catch (err: any) {
    if (err instanceof CloudDriveVaultError) {
      return res.status(err.statusCode).json({ success: false, code: err.code, error: err.message });
    }
    return res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/knowledge-base/articles/:id/revisions
knowledgeBaseRouter.get("/articles/:id/revisions", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const article = await KnowledgeBaseService.getArticle(tenantId, req.params.id);
    if (!article) {
      return res.status(404).json({ success: false, error: "Article not found" });
    }

    const revisions = await KbRevisionService.listRevisions(tenantId, article.id);
    return res.json({ success: true, articleId: article.id, revisions });
  } catch (err: any) {
    if (err instanceof CloudDriveVaultError) {
      return res.status(err.statusCode).json({ success: false, code: err.code, error: err.message });
    }
    return res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/knowledge-base/articles/:id/revisions/:revisionId/rollback
knowledgeBaseRouter.post(
  "/articles/:id/revisions/:revisionId/rollback",
  requireKbEditor,
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = resolveTenantId(req, res);
      if (!tenantId) return;

      const userId = req.user?.userId || (req.user as any)?.id || "user_system";
      const userName = (req.user as any)?.name || (req.user as any)?.email || "User";

      const { settingId, items } = await loadTenantArticles(tenantId);
      const article = items.find((a) => a.id === req.params.id || a.slug === req.params.id);
      if (!article) {
        return res.status(404).json({ success: false, error: "Article not found" });
      }

      const oldTitle = article.title;
      const rollback = await KbRevisionService.getRevisionForRollback(
        tenantId,
        article.id,
        req.params.revisionId,
        {
          editedBy: userName || userId,
          changeNote: typeof req.body?.changeNote === "string" ? req.body.changeNote : undefined,
        }
      );

      article.title = rollback.title;
      article.content = rollback.content;
      if (rollback.summary !== undefined) {
        article.summary = rollback.summary;
      }
      article.updatedAt = new Date().toISOString();

      await saveTenantArticles(tenantId, settingId, items);

      await AuditService.logMutation({
        tenantId,
        actorId: userId,
        actorEmail: req.user?.email || null,
        action: "kb.article.rolled_back",
        entityType: "KnowledgeBaseArticle",
        entityId: article.id,
        oldState: { title: oldTitle },
        newState: { title: article.title, restoredRevisionId: req.params.revisionId },
      }).catch(() => {});

      return res.json({
        success: true,
        article,
        revision: rollback.revision,
        restoredFrom: rollback.restoredFrom,
      });
    } catch (err: any) {
      if (err instanceof CloudDriveVaultError) {
        return res.status(err.statusCode).json({ success: false, code: err.code, error: err.message });
      }
      return res.status(500).json({ success: false, error: err.message });
    }
  }
);

// POST /api/knowledge-base/articles/:id/vote
knowledgeBaseRouter.post("/articles/:id/vote", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    const { helpful } = req.body;
    if (helpful === undefined) {
      return res.status(400).json({ success: false, error: "helpful boolean flag is required" });
    }

    const userId = req.user?.userId || (req.user as any)?.id || "user_system";
    const { settingId, items } = await loadTenantArticles(tenantId);
    const article = items.find((a) => a.id === req.params.id || a.slug === req.params.id);
    if (!article) {
      return res.status(404).json({ success: false, error: "Article not found" });
    }

    const voteStats = await KbRevisionService.recordArticleVote(tenantId, article.id, {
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
  } catch (err: any) {
    if (err instanceof CloudDriveVaultError) {
      return res.status(err.statusCode).json({ success: false, code: err.code, error: err.message });
    }
    return res.status(500).json({ success: false, error: err.message });
  }
});
