export type HrLetterWorkflowType =
  | "offer_letter"
  | "appointment_letter"
  | "salary_revision"
  | "exit_relieving_letter";

export interface AadhaarEsignEspStatus {
  configured: boolean;
  provider: "leegality" | "digio" | "unconfigured_fail_closed";
  mode: "esp_configured" | "esp_not_configured";
  supportedWorkflows: HrLetterWorkflowType[];
  legalBasis: string;
  missingConfig: string[];
  message: string;
}

export const AADHAAR_WORKFLOW_LABELS: Record<HrLetterWorkflowType, string> = {
  offer_letter: "Offer Letter",
  appointment_letter: "Employment Contract / Appointment",
  salary_revision: "Salary Revision Letter",
  exit_relieving_letter: "Exit & Relieving Letter",
};
