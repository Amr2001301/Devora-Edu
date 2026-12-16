/**
 * School grades in the Egyptian system, stored as these stable keys (never rename a shipped key).
 * Labels live here too because both the API (validation) and every client need the same list.
 */
export const GRADES = [
  'PRIMARY_1', 'PRIMARY_2', 'PRIMARY_3', 'PRIMARY_4', 'PRIMARY_5', 'PRIMARY_6',
  'PREP_1', 'PREP_2', 'PREP_3',
  'SECONDARY_1', 'SECONDARY_2', 'SECONDARY_3',
  'UNIVERSITY', 'OTHER',
] as const;
export type Grade = (typeof GRADES)[number];

export const GRADE_LABELS: Record<Grade, { ar: string; en: string }> = {
  PRIMARY_1: { ar: 'الأول الابتدائي', en: 'Grade 1' },
  PRIMARY_2: { ar: 'الثاني الابتدائي', en: 'Grade 2' },
  PRIMARY_3: { ar: 'الثالث الابتدائي', en: 'Grade 3' },
  PRIMARY_4: { ar: 'الرابع الابتدائي', en: 'Grade 4' },
  PRIMARY_5: { ar: 'الخامس الابتدائي', en: 'Grade 5' },
  PRIMARY_6: { ar: 'السادس الابتدائي', en: 'Grade 6' },
  PREP_1: { ar: 'الأول الإعدادي', en: 'Grade 7' },
  PREP_2: { ar: 'الثاني الإعدادي', en: 'Grade 8' },
  PREP_3: { ar: 'الثالث الإعدادي', en: 'Grade 9' },
  SECONDARY_1: { ar: 'الأول الثانوي', en: 'Grade 10' },
  SECONDARY_2: { ar: 'الثاني الثانوي', en: 'Grade 11' },
  SECONDARY_3: { ar: 'الثالث الثانوي', en: 'Grade 12' },
  UNIVERSITY: { ar: 'جامعة', en: 'University' },
  OTHER: { ar: 'غير ذلك', en: 'Other' },
};

/** How a guardian is related to a student. */
export const GUARDIAN_RELATIONS = ['FATHER', 'MOTHER', 'OTHER'] as const;
export type GuardianRelation = (typeof GUARDIAN_RELATIONS)[number];

/** At most this many guardians per student (keeps the profile and notifications sane). */
export const MAX_GUARDIANS = 3;
