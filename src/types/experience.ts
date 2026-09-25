export type ExperienceInspection = {
  title: string;
  items: string[];
};

export type ExperienceTrack = {
  id: string;
  code: string;
  role: string;
  branch: string;
  focus: string[];
  inspection: ExperienceInspection;
};

export type ExperienceModule = {
  id: string;
  organization: string;
  period: string;
  state: "active" | "complete";
  stateLabel: string;
  tracks: ExperienceTrack[];
};

export type ExperienceContent = {
  code: string;
  title: string;
  subtitle: string;
  modules: ExperienceModule[];
};
