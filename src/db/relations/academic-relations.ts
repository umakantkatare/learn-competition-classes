import { defineRelations } from "drizzle-orm";
import {
  managerProfiles,
  teacherProfiles,
  studentProfiles,
  examCategory,
  examination,
  batch,
  subject,
  chapter,
  lecture,
  batchSubjects,
  batchChapters,
  batchSubjectTeachers,
  batchLectures,
  orders,
  payments,
  enrollment,
  lectureProgress,
} from "../schema/academic-schema";
import { user } from "../schema/auth-schema";

export const academicRelations = defineRelations(
  {
    user,
    managerProfiles,
    teacherProfiles,
    studentProfiles,
    examCategory,
    examination,
    batch,
    subject,
    chapter,
    lecture,
    batchSubjects,
    batchChapters,
    batchSubjectTeachers,
    batchLectures,
    orders,
    payments,
    enrollment,
    lectureProgress,
  },
  (r) => ({
    // USER
    user: {
      managerProfile: r.one.managerProfiles({
        from: r.user.id,
        to: r.managerProfiles.userId,
      }),

      teacherProfile: r.one.teacherProfiles({
        from: r.user.id,
        to: r.teacherProfiles.userId,
      }),

      studentProfile: r.one.studentProfiles({
        from: r.user.id,
        to: r.studentProfiles.userId,
      }),

      enrollments: r.many.enrollment({
        from: r.user.id,
        to: r.enrollment.userId,
      }),

      orders: r.many.orders({
        from: r.user.id,
        to: r.orders.userId,
      }),

      payments: r.many.payments({
        from: r.user.id,
        to: r.payments.userId,
      }),

      createdBatches: r.many.batch({
        from: r.user.id,
        to: r.batch.createdBy,
      }),
    },

    // MANAGER PROFILES
    managerProfiles: {
      user: r.one.user({
        from: r.managerProfiles.userId,
        to: r.user.id,
      }),
    },

    // TEACHER PROFILES
    teacherProfiles: {
      user: r.one.user({
        from: r.teacherProfiles.userId,
        to: r.user.id,
      }),

      batchSubjectTeachers: r.many.batchSubjectTeachers({
        from: r.teacherProfiles.id,
        to: r.batchSubjectTeachers.teacherId,
      }),

      batches: r.many.batch({
        from: r.teacherProfiles.id.through(r.batchSubjectTeachers.teacherId),
        to: r.batch.id.through(r.batchSubjectTeachers.batchId),
      }),

      lectures: r.many.lecture({
        from: r.teacherProfiles.id,
        to: r.lecture.teacherId,
      }),
    },

    // STUDENT PROFILES
    studentProfiles: {
      user: r.one.user({
        from: r.studentProfiles.userId,
        to: r.user.id,
      }),

      lectureProgress: r.many.lectureProgress({
        from: r.studentProfiles.userId,
        to: r.lectureProgress.studentId,
      }),
    },

    // EXAM CATEGORY
    examCategory: {
      examinations: r.many.examination({
        from: r.examCategory.id,
        to: r.examination.categoryId,
      }),
    },

    // EXAMINATION
    examination: {
      category: r.one.examCategory({
        from: r.examination.categoryId,
        to: r.examCategory.id,
      }),

      batches: r.many.batch({
        from: r.examination.id,
        to: r.batch.examinationId,
      }),
    },

    // BATCH
    batch: {
      examination: r.one.examination({
        from: r.batch.examinationId,
        to: r.examination.id,
      }),

      creator: r.one.user({
        from: r.batch.createdBy,
        to: r.user.id,
      }),

      teachers: r.many.teacherProfiles({
        from: r.batch.id.through(r.batchSubjectTeachers.batchId),
        to: r.teacherProfiles.id.through(r.batchSubjectTeachers.teacherId),
      }),

      batchSubjectTeachers: r.many.batchSubjectTeachers({
        from: r.batch.id,
        to: r.batchSubjectTeachers.batchId,
      }),

      batchSubjects: r.many.batchSubjects({
        from: r.batch.id,
        to: r.batchSubjects.batchId,
      }),

      batchChapters: r.many.batchChapters({
        from: r.batch.id,
        to: r.batchChapters.batchId,
      }),

      batchLectures: r.many.batchLectures({
        from: r.batch.id,
        to: r.batchLectures.batchId,
      }),

      enrollments: r.many.enrollment({
        from: r.batch.id,
        to: r.enrollment.batchId,
      }),

      orders: r.many.orders({
        from: r.batch.id,
        to: r.orders.batchId,
      }),
    },

    // BATCH SUBJECT TEACHERS (JUNCTION)
    batchSubjectTeachers: {
      batch: r.one.batch({
        from: r.batchSubjectTeachers.batchId,
        to: r.batch.id,
      }),

      subject: r.one.subject({
        from: r.batchSubjectTeachers.subjectId,
        to: r.subject.id,
      }),

      teacher: r.one.teacherProfiles({
        from: r.batchSubjectTeachers.teacherId,
        to: r.teacherProfiles.id,
      }),
    },

    // BATCH SUBJECTS (JUNCTION)
    batchSubjects: {
      batch: r.one.batch({
        from: r.batchSubjects.batchId,
        to: r.batch.id,
      }),

      subject: r.one.subject({
        from: r.batchSubjects.subjectId,
        to: r.subject.id,
      }),
    },

    // BATCH CHAPTERS (JUNCTION)
    batchChapters: {
      batch: r.one.batch({
        from: r.batchChapters.batchId,
        to: r.batch.id,
      }),

      subject: r.one.subject({
        from: r.batchChapters.subjectId,
        to: r.subject.id,
      }),

      chapter: r.one.chapter({
        from: r.batchChapters.chapterId,
        to: r.chapter.id,
      }),
    },

    // SUBJECT
    subject: {
      chapters: r.many.chapter({
        from: r.subject.id,
        to: r.chapter.subjectId,
      }),

      lectures: r.many.lecture({
        from: r.subject.id,
        to: r.lecture.subjectId,
      }),

      batchSubjects: r.many.batchSubjects({
        from: r.subject.id,
        to: r.batchSubjects.subjectId,
      }),

      batchChapters: r.many.batchChapters({
        from: r.subject.id,
        to: r.batchChapters.subjectId,
      }),
    },

    // CHAPTER
    chapter: {
      subject: r.one.subject({
        from: r.chapter.subjectId,
        to: r.subject.id,
      }),

      lectures: r.many.lecture({
        from: r.chapter.id,
        to: r.lecture.chapterId,
      }),

      batchChapters: r.many.batchChapters({
        from: r.chapter.id,
        to: r.batchChapters.chapterId,
      }),
    },

    // LECTURE
    lecture: {
      subject: r.one.subject({
        from: r.lecture.subjectId,
        to: r.subject.id,
      }),

      chapter: r.one.chapter({
        from: r.lecture.chapterId,
        to: r.chapter.id,
      }),

      teacher: r.one.teacherProfiles({
        from: r.lecture.teacherId,
        to: r.teacherProfiles.id,
      }),

      batchLectures: r.many.batchLectures({
        from: r.lecture.id,
        to: r.batchLectures.lectureId,
      }),

      progress: r.many.lectureProgress({
        from: r.lecture.id.through(r.batchLectures.lectureId),
        to: r.lectureProgress.lectureId.through(r.batchLectures.lectureId),
      }),
    },

    // ORDERS
    orders: {
      user: r.one.user({
        from: r.orders.userId,
        to: r.user.id,
      }),

      batch: r.one.batch({
        from: r.orders.batchId,
        to: r.batch.id,
      }),

      payments: r.many.payments({
        from: r.orders.id,
        to: r.payments.orderId,
      }),

      enrollments: r.many.enrollment({
        from: r.orders.id,
        to: r.enrollment.orderId,
      }),
    },

    // PAYMENTS
    payments: {
      order: r.one.orders({
        from: r.payments.orderId,
        to: r.orders.id,
      }),

      user: r.one.user({
        from: r.payments.userId,
        to: r.user.id,
      }),
    },

    // ENROLLMENT
    enrollment: {
      user: r.one.user({
        from: r.enrollment.userId,
        to: r.user.id,
      }),

      batch: r.one.batch({
        from: r.enrollment.batchId,
        to: r.batch.id,
      }),

      order: r.one.orders({
        from: r.enrollment.orderId,
        to: r.orders.id,
      }),
    },

    lectureProgress: {
      student: r.one.user({
        from: r.lectureProgress.studentId,
        to: r.user.id,
      }),

      batchLecture: r.one.batchLectures({
        from: [r.lectureProgress.batchId, r.lectureProgress.lectureId],
        to: [r.batchLectures.batchId, r.batchLectures.lectureId],
      }),
    },
  }),
);
