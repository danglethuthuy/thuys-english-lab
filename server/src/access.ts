import { one, q, type Db, pool } from './db.js';
/** Điều kiện SQL: bài giao a thuộc về học sinh $n */
export const assignedTo = (a: string, p: string) => `EXISTS (SELECT 1 FROM assignment_targets t WHERE t.assignment_id=${a}.id AND (t.student_id=${p} OR t.class_id IN (SELECT cm.class_id FROM class_members cm JOIN classes c ON c.id=cm.class_id WHERE cm.student_id=${p} AND c.archived_at IS NULL)))`;
export const canSee = (x: string, joinTable: string, fk: string, p: string) => `(${x}.archived_at IS NULL AND (${x}.visibility='all' OR (${x}.visibility='classes' AND EXISTS (SELECT 1 FROM ${joinTable} j JOIN class_members cm ON cm.class_id=j.class_id WHERE j.${fk}=${x}.id AND cm.student_id=${p}))))`;
/** Các khối (grade) của những lớp mà học sinh $p đang theo học */
export const myGrades = (p: string) => `(SELECT c.grade FROM class_members cm JOIN classes c ON c.id=cm.class_id WHERE cm.student_id=${p} AND c.archived_at IS NULL AND c.grade IS NOT NULL)`;
/** Điều kiện: nội dung x chỉ thuộc khối của học sinh $p. Nội dung chưa gắn khối (grade NULL) vẫn cho xem; nếu học sinh chưa ở lớp có khối nào thì không giới hạn. */
export const inMyGrades = (x: string, p: string) => `(${x}.grade IS NULL OR NOT EXISTS (SELECT 1 FROM ${myGrades(p)} AS mg(grade)) OR ${x}.grade IN (SELECT grade FROM ${myGrades(p)} AS mg(grade)))`;
/** các học sinh (đang hoạt động) nhận một bài giao */
export const assignees = (assignmentId: string, db: Db = pool) => q<{ id: string }>(`SELECT DISTINCT s.user_id AS id FROM students s JOIN users u ON u.id=s.user_id AND u.active LEFT JOIN class_members cm ON cm.student_id=s.user_id LEFT JOIN classes c ON c.id=cm.class_id AND c.archived_at IS NULL JOIN assignment_targets t ON t.assignment_id=$1 AND (t.student_id=s.user_id OR t.class_id=c.id) WHERE s.archived_at IS NULL`, [assignmentId], db);
export async function studentCanReadFile(studentId: string, f: { id: string; kind: string }) {
  if (f.kind === 'material') return !!(await one(`SELECT 1 AS x FROM learning_materials m WHERE m.file_id=$1 AND ${canSee('m', 'material_classes', 'material_id', '$2')}`, [f.id, studentId]));
  if (f.kind === 'vocab') return !!(await one(`SELECT 1 AS x FROM vocabulary v JOIN vocab_sets s ON s.id=v.set_id WHERE (v.image_file_id=$1 OR v.audio_file_id=$1) AND ${canSee('s', 'vocab_set_classes', 'set_id', '$2')}`, [f.id, studentId]));
  if (f.kind === 'exam_image') return !!(await one(`SELECT 1 AS x FROM exam_images i JOIN assignments a ON a.exam_id=i.exam_id JOIN submissions s ON s.assignment_id=a.id WHERE i.file_id=$1 AND s.student_id=$2 LIMIT 1`, [f.id, studentId]));
  if (f.kind === 'exam_audio') return !!(await one(`SELECT 1 AS x FROM exam_audios i JOIN assignments a ON a.exam_id=i.exam_id JOIN submissions s ON s.assignment_id=a.id WHERE i.file_id=$1 AND s.student_id=$2 LIMIT 1`, [f.id, studentId]));
  return false; // đề gốc không bao giờ mở cho học sinh
}
