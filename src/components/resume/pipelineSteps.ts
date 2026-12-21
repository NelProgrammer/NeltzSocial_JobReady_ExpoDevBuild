import { MaterialCommunityIcons } from '@expo/vector-icons';
import {
  RESUME_PIPELINE_CHROME,
  RESUME_PIPELINE_STEPS as CORE_PIPELINE_STEPS,
  adjacentPipelineSteps,
  type ResumePipelineStepId,
} from '@jobready/core';

export { RESUME_PIPELINE_CHROME, adjacentPipelineSteps, CORE_PIPELINE_STEPS as RESUME_PIPELINE_STEPS };

export type ResumePipelineStep = ResumePipelineStepId;

const MOBILE_ROUTES: Record<ResumePipelineStepId, string> = {
  editor: 'Editor',
  visibility: 'FieldsSelection',
  formatting: 'Formatting',
  preview: 'Preview',
  export: 'Preview',
};

export type PipelineStepDef = {
  id: ResumePipelineStep;
  num: number;
  label: string;
  route: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
};

export const PIPELINE_STEPS: PipelineStepDef[] = CORE_PIPELINE_STEPS.map((s) => ({
  id: s.id,
  num: s.num,
  label: s.label,
  route: MOBILE_ROUTES[s.id],
  icon: s.mdiIcon as keyof typeof MaterialCommunityIcons.glyphMap,
}));

export function stepIndex(step: ResumePipelineStep): number {
  return PIPELINE_STEPS.findIndex((s) => s.id === step);
}

export function adjacentSteps(step: ResumePipelineStep) {
  const { prev, current, next } = adjacentPipelineSteps(step);
  const withRoute = (def: (typeof CORE_PIPELINE_STEPS)[number] | null) => {
    if (!def) return null;
    const local = PIPELINE_STEPS.find((s) => s.id === def.id);
    return local ?? null;
  };
  return {
    prev: withRoute(prev),
    current: withRoute(current) ?? PIPELINE_STEPS[0]!,
    next: withRoute(next),
  };
}