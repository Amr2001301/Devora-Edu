'use client';

import { NewStudentForm } from '@/components/students/new-student-form';
import { StudentsGate, useStudentBranches } from '../students-access';
import { STUDENT_ROUTES, newStudentActions } from '../students-api';

export default function NewStudentPage() {
  const branches = useStudentBranches();
  return (
    <StudentsGate>
      <NewStudentForm branches={branches} defaultBranchId={branches[0]?.id} actions={newStudentActions} routes={STUDENT_ROUTES} />
    </StudentsGate>
  );
}
