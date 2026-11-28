import { ResumeConfiguration } from '../types/resume';

export type ResumeWorkbenchSession = {
  configurations: ResumeConfiguration[];
  selectedConfigId: string;
};

let session: ResumeWorkbenchSession | null = null;

export function defaultConfigurations(resumeId?: string): ResumeConfiguration[] {
  return [
    {
      id: 'main_config',
      primaryResumeId: resumeId || 'master',
      profileId: 'local_user',
      name: 'Main Resume (All Fields)',
      configType: 'main',
      visibility: {},
      certificationsVisibility: {},
      fieldParityIndicators: {},
      lastModified: new Date().toISOString(),
    },
    {
      id: 'targeted_sales',
      primaryResumeId: resumeId || 'master',
      profileId: 'local_user',
      name: 'Targeted Application CV',
      configType: 'targeted',
      visibility: {},
      certificationsVisibility: {},
      fieldParityIndicators: {},
      lastModified: new Date().toISOString(),
    },
  ];
}

export function getResumeWorkbenchSession(resumeId?: string): ResumeWorkbenchSession {
  if (!session) {
    session = {
      configurations: defaultConfigurations(resumeId),
      selectedConfigId: 'main_config',
    };
  }
  return session;
}

export function setResumeWorkbenchSession(next: Partial<ResumeWorkbenchSession>) {
  const current = getResumeWorkbenchSession();
  session = { ...current, ...next };
}

export function resetResumeWorkbenchSession(resumeId?: string) {
  session = {
    configurations: defaultConfigurations(resumeId),
    selectedConfigId: 'main_config',
  };
}