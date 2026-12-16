'use client';

import { StudentsList } from '@/components/students/students-list';
import { StudentsGate, useStudentBranches } from './students-access';
import { STUDENT_ROUTES, fetchStudents } from './students-api';

export default function StudentsPage() {
  const branches = useStudentBranches();
  return (
    <StudentsGate>
      <StudentsList branches={branches} fetchPage={fetchStudents} routes={STUDENT_ROUTES} />
    </StudentsGate>
  );
}
