// Master HRMS Paydesk Shared UI Primitives & Chart Widgets

export {
  formatCurrency,
  formatCompactCurrency,
  getCurrencyMeta,
  getStatutoryLabels,
  SUPPORTED_PAYROLL_CURRENCIES,
  type PayrollCurrencyCode,
  type CurrencyMeta,
  type FormatCurrencyOptions,
  type FormatCompactCurrencyOptions,
  type StatutoryComponentMeta,
  type StatutoryPackLabels,
} from "./CurrencyFormat";

export {
  HatchedBar,
  PaydeskHatchPattern,
  HATCHED_TONE_STYLES,
  type HatchedBarTone,
  type HatchedBarHeight,
  type HatchedBarSegment,
  type HatchedBarProps,
} from "./HatchedBar";

export {
  PaydeskKpiTile,
  type PaydeskDeltaTone,
  type PaydeskKpiDelta,
  type PaydeskKpiProgress,
  type PaydeskKpiTileProps,
} from "./PaydeskKpiTile";

export {
  ExplainabilityStrip,
  type ExplainabilityTone,
  type ExplainabilityAction,
  type ExplainabilityStripProps,
} from "./ExplainabilityStrip";

export {
  PayRunStageBar,
  DEFAULT_PAY_RUN_STAGES,
  type PayRunStageKey,
  type PayRunStageItem,
  type PayRunStageBarProps,
} from "./PayRunStageBar";

export {
  WaterfallBridgeChart,
  type WaterfallStep,
  type WaterfallAnchorMeta,
  type WaterfallBridgeChartProps,
} from "./WaterfallBridgeChart";

export {
  SankeyFlowCard,
  type SankeyNodeTone,
  type SankeySourceAccount,
  type SankeyDestination,
  type SankeyFlowCardProps,
} from "./SankeyFlowCard";

export {
  BankCutoffClock,
  DEFAULT_BANK_CUTOFF_RAILS,
  type BankRailWindow,
  type BankCutoffClockProps,
} from "./BankCutoffClock";

export {
  OvertimeHeatmap,
  type OvertimeCellStatus,
  type OvertimeHeatmapCell,
  type OvertimeHeatmapRow,
  type OvertimeHeatmapProps,
} from "./OvertimeHeatmap";

export {
  PaydeskCardHeader,
  PaydeskDetailRow,
  PaydeskSettingRow,
  PaydeskStatusDot,
  type PaydeskStatusTone,
  type PaydeskStatusDotProps,
  type PaydeskCardHeaderBadge,
  type PaydeskCardHeaderProps,
  type PaydeskDetailRowProps,
  type PaydeskSettingRowProps,
} from "./PaydeskRows";
