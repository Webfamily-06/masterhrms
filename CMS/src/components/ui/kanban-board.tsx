"use client";

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { KanbanBoardSkeleton, LiveDataTransition } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export interface KanbanBoardColumn<T = unknown> {
  id: string;
  title: string;
  accentClass?: string;
  dotClass?: string;
  icon?: React.ReactNode;
  items: T[];
  subtitle?: string;
  headerRight?: React.ReactNode;
}

export interface KanbanBoardProps<T> {
  columns: KanbanBoardColumn<T>[];
  getItemId: (item: T) => string;
  renderCard: (
    item: T,
    ctx: {
      columnId: string;
      isDragging: boolean;
      canMovePrev: boolean;
      canMoveNext: boolean;
      movePrev: () => void;
      moveNext: () => void;
    },
  ) => React.ReactNode;
  onMoveItem: (itemId: string, fromColumnId: string, toColumnId: string) => void;
  onAddToColumn?: (columnId: string) => void;
  isLoading?: boolean;
  emptyColumnLabel?: string;
  minColumnWidthClass?: string;
  className?: string;
}

/**
 * Reusable Master HRMS Spring Drag & Drop Kanban Board:
 * - Native HTML5 drag & drop with lifted card visuals + glowing dashed drop targets
 * - Motion spring layout reflow (`layout`) + faster exit (150ms) than enter (260ms)
 * - Accessible keyboard/button previous/next column movement helpers
 * - Built-in Skeleton -> Live Data morph + `prefers-reduced-motion` fallback
 */
export function KanbanBoard<T>({
  columns,
  getItemId,
  renderCard,
  onMoveItem,
  onAddToColumn,
  isLoading = false,
  emptyColumnLabel = "Drop cards here",
  minColumnWidthClass = "min-w-[290px]",
  className,
}: KanbanBoardProps<T>) {
  const reducedMotion = useReducedMotion();
  const [dragging, setDragging] = React.useState<{
    itemId: string;
    fromColumnId: string;
  } | null>(null);
  const [dragOverColumnId, setDragOverColumnId] = React.useState<string | null>(null);

  const handleDropOnColumn = (targetColumnId: string) => {
    if (dragging && dragging.fromColumnId !== targetColumnId) {
      onMoveItem(dragging.itemId, dragging.fromColumnId, targetColumnId);
    }
    setDragging(null);
    setDragOverColumnId(null);
  };

  return (
    <LiveDataTransition
      isLoading={isLoading}
      skeleton={<KanbanBoardSkeleton columns={Math.min(columns.length || 4, 5)} />}
      className={className}
    >
      <div
        className="flex w-full gap-4 overflow-x-auto pb-3 snap-x"
        role="region"
        aria-label="Kanban Drag and Drop Board"
      >
        {columns.map((col, colIdx) => {
          const isOver = dragOverColumnId === col.id && dragging?.fromColumnId !== col.id;
          const prevCol = colIdx > 0 ? columns[colIdx - 1] : null;
          const nextCol = colIdx < columns.length - 1 ? columns[colIdx + 1] : null;

          return (
            <div
              key={col.id}
              data-kanban-column={col.id}
              data-testid={`kanban-column-${col.id}`}
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                if (dragOverColumnId !== col.id) setDragOverColumnId(col.id);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                  if (dragOverColumnId === col.id) setDragOverColumnId(null);
                }
              }}
              onDrop={(e) => {
                e.preventDefault();
                const droppedId = e.dataTransfer.getData("text/plain");
                const fromCol = e.dataTransfer.getData("application/x-kanban-col");
                if (droppedId && fromCol && fromCol !== col.id) {
                  onMoveItem(droppedId, fromCol, col.id);
                  setDragging(null);
                  setDragOverColumnId(null);
                } else {
                  handleDropOnColumn(col.id);
                }
              }}
              className={cn(
                "flex flex-1 flex-col rounded-xl border border-border/80 bg-muted/30 p-3 transition-all duration-200 snap-start",
                minColumnWidthClass,
                isOver &&
                  "border-primary border-dashed bg-primary/5 ring-2 ring-primary/20 shadow-sm",
              )}
            >
              {/* Column Header */}
              <div className="mb-3 flex items-center justify-between gap-2 px-1">
                <div className="flex items-center gap-2 min-w-0">
                  {col.icon ? (
                    col.icon
                  ) : (
                    <span
                      className={cn(
                        "size-2.5 shrink-0 rounded-full bg-primary",
                        col.dotClass,
                      )}
                    />
                  )}
                  <h3 className="truncate text-sm font-semibold text-foreground">
                    {col.title}
                  </h3>
                  <Badge variant="soft" className="h-5 px-1.5 text-[11px] tabular-nums">
                    {col.items.length}
                  </Badge>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {col.headerRight}
                  {onAddToColumn && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-7 rounded-lg text-muted-foreground hover:text-foreground"
                      onClick={() => onAddToColumn(col.id)}
                      aria-label={`Add item to ${col.title}`}
                    >
                      <i className="ph ph-plus text-sm" />
                    </Button>
                  )}
                </div>
              </div>

              {col.subtitle && (
                <p className="mb-2.5 px-1 text-[11px] text-muted-foreground">
                  {col.subtitle}
                </p>
              )}

              {/* Column Drop Stack */}
              <div className="flex flex-1 flex-col gap-2.5 min-h-[160px]">
                <AnimatePresence initial={false} mode="popLayout">
                  {col.items.map((item, idx) => {
                    const itemId = getItemId(item);
                    const isDragging = dragging?.itemId === itemId;

                    return (
                      <motion.div
                        key={itemId}
                        data-testid={`kanban-card-${itemId}`}
                        layout={!reducedMotion}
                        initial={
                          reducedMotion
                            ? { opacity: 0 }
                            : { opacity: 0, y: 10, scale: 0.98 }
                        }
                        animate={
                          reducedMotion
                            ? { opacity: isDragging ? 0.5 : 1 }
                            : {
                                opacity: isDragging ? 0.45 : 1,
                                y: 0,
                                scale: isDragging ? 0.97 : 1,
                              }
                        }
                        exit={
                          reducedMotion
                            ? { opacity: 0, transition: { duration: 0.1 } }
                            : {
                                opacity: 0,
                                scale: 0.94,
                                transition: { duration: 0.15, ease: "easeIn" },
                              }
                        }
                        transition={
                          reducedMotion
                            ? { duration: 0.14 }
                            : {
                                layout: { type: "spring", stiffness: 360, damping: 28 },
                                opacity: { duration: 0.22 },
                                delay: Math.min(idx, 6) * 0.035,
                              }
                        }
                        draggable
                        onDragStart={(e: any) => {
                          setDragging({ itemId, fromColumnId: col.id });
                          try {
                            e.dataTransfer?.setData("text/plain", itemId);
                            e.dataTransfer?.setData("application/x-kanban-col", col.id);
                            if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
                          } catch {
                            // ignore synthetic drag events
                          }
                        }}
                        onDragEnd={() => {
                          setDragging(null);
                          setDragOverColumnId(null);
                        }}
                        className={cn(
                          "cursor-grab active:cursor-grabbing rounded-xl transition-shadow",
                          isDragging && "ring-2 ring-primary/40 shadow-lg",
                        )}
                      >
                        {renderCard(item, {
                          columnId: col.id,
                          isDragging,
                          canMovePrev: Boolean(prevCol),
                          canMoveNext: Boolean(nextCol),
                          movePrev: () => prevCol && onMoveItem(itemId, col.id, prevCol.id),
                          moveNext: () => nextCol && onMoveItem(itemId, col.id, nextCol.id),
                        })}
                      </motion.div>
                    );
                  })}
                </AnimatePresence>

                {col.items.length === 0 && (
                  <div
                    className={cn(
                      "flex flex-1 min-h-[110px] items-center justify-center rounded-xl border border-dashed border-border/70 px-3 text-center text-xs text-muted-foreground transition-colors",
                      isOver && "border-primary bg-primary/5 text-primary font-medium",
                    )}
                  >
                    {isOver ? `Drop to move to ${col.title}` : emptyColumnLabel}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </LiveDataTransition>
  );
}
