'use client';

import { useToast } from '@yukthix/ui';
import { AssignmentRulesScreen, type CourseRow, type LearningRuleInput, type LivePlan, type LiveRule } from '@yukthix/ui/frame';
import { loadState } from '../../../../../../lib/yx-org';
import { useJoinerPlaces } from '../../../../../../lib/yx-lifecycle';
import { useLearning, useLearningWrite } from '../../../../../../lib/yx-learning';
import { useGroupOptions } from '../../../../../../lib/hooks/useUserGroups';
import { learnState } from '../../my-learning';

// Learning › Compliance › Assignment rules (LRN-07, learning.manage): who must complete which course, by when, how
// often; the preview shows who matches before saving; saving enrols whoever needs it now.
export default function YxAssignmentRulesPage() {
  const { toast } = useToast();
  const rules = useLearning<LiveRule[]>('/rules');
  const courses = useLearning<CourseRow[]>('/admin/courses');
  // Answer 3300 (11): learning plans, assigned by rules.
  const plans = useLearning<LivePlan[]>('/plans');
  const places = useJoinerPlaces(true);
  const write = useLearningWrite();
  // T2-G 42 (answer 2745): a rule may also name groups.
  const groups = useGroupOptions();
  return (
    <AssignmentRulesScreen
      rules={[]}
      live={{
        state: learnState(loadState(rules)),
        onRetry: () => void rules.refetch(),
        rules: rules.data ?? null,
        courses: (courses.data ?? []).filter((c) => c.status === 'published').map((c) => ({ value: c.id, label: c.title })),
        entities: places.entities,
        locations: places.locations,
        departments: places.departments,
        groups: (groups.data ?? []).map((g) => ({ value: g.id, label: g.name })),
        plans: plans.data ?? [],
        onSavePlan: async (input, plan) => {
          try {
            const out = plan ? await write<{ enrolled?: number }>('PATCH', `/plans/${encodeURIComponent(plan.id)}`, { ...input, version: plan.version }) : await write<{ enrolled?: number }>('POST', '/plans', input);
            toast({ tone: 'success', title: `${input.name} saved`, description: out.enrolled ? `${out.enrolled} more ${out.enrolled === 1 ? 'enrolment was' : 'enrolments were'} made by its rules.` : undefined });
          } catch (e) {
            toast({ tone: 'error', title: e instanceof Error ? e.message : 'The plan was not saved. Try again.' });
            throw e;
          }
        },
        onPreview: (input: LearningRuleInput) => write<{ matches: number; toEnrol: number }>('POST', '/rules/preview', input),
        onSave: async (input, rule) => {
          try {
            const out = rule ? await write<{ enrolled: number }>('PATCH', `/rules/${encodeURIComponent(rule.id)}`, { ...input, version: rule.version }) : await write<{ enrolled: number }>('POST', '/rules', input);
            toast({ tone: 'success', title: `${input.name} saved`, description: out.enrolled ? `${out.enrolled} ${out.enrolled === 1 ? 'person was' : 'people were'} enrolled.` : 'Nobody needed enrolling today.' });
          } catch (e) {
            toast({ tone: 'error', title: e instanceof Error ? e.message : 'The rule was not saved. Try again.' });
            throw e;
          }
        },
      }}
    />
  );
}
