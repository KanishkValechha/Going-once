import { hasOptions, type CustomField } from '@/convex/lib/registration';

export const TYPE_LABEL: Record<CustomField['type'], string> = {
  select: 'Dropdown',
  multiselect: 'Pick several',
  text: 'Short answer',
  textarea: 'Long answer',
  number: 'Number',
  date: 'Date',
  checkbox: 'Tick box',
};

/** A question as it is being typed. Its choices are one per line, and may still have empty ones. */
export type QuestionDraft = Omit<CustomField, 'options' | 'helpText'> & { helpText: string; options: string };

/** Starts as a dropdown, so its choices are there to fill in without looking for them. */
export function newQuestion(): QuestionDraft {
  return { id: `q_${crypto.randomUUID()}`, label: '', type: 'select', required: true, helpText: '', options: '' };
}

/** Always in the order of a new question, because the editor compares drafts as text. */
export function toQuestionDraft({
  id,
  label,
  type,
  required,
  helpText = '',
  options = [],
}: CustomField): QuestionDraft {
  return { id, label, type, required, helpText, options: options.join('\n') };
}

/** The question behind the draft, without the choices that were left empty. */
export function toQuestion({ helpText, options, ...draft }: QuestionDraft): CustomField {
  return {
    ...draft,
    label: draft.label.trim(),
    helpText: helpText.trim() || undefined,
    options: hasOptions(draft.type) ? toOptions(options) : undefined,
  };
}

export function toOptions(lines: string): string[] {
  return [...new Set(lines.split('\n').map((line) => line.trim()))].filter(Boolean);
}
