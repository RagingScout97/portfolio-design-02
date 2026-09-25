export type EducationEntry = {
  id: string;
  degree: string;
  degreeFull: string;
  field: string;
  institution: string;
  period: string;
  location: string;
  /** Optional verified academic metric — stored only, not shown until approved. */
  cgpa?: string;
  activities?: string[];
  /** When false, education is not rendered in the current portfolio UI. May be enabled later. */
  renderNow: boolean;
};
