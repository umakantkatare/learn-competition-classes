import { sql } from "drizzle-orm";
import {
  pgTable,
  text,
  boolean,
  timestamp,
  integer,
  decimal,
  primaryKey,
  foreignKey,
  uniqueIndex,
  index,
  check,
} from "drizzle-orm/pg-core";
import { user } from "./auth-schema";
import {
  batchMediumEnum,
  batchStatusEnum,
  lectureTypeEnum,
  lectureStatusEnum,
  orderStatusEnum,
  paymentStatusEnum,
  enrollmentStatusEnum,
  paymentMethodEnum,
} from "./academic-enums";

export const examCategory = pgTable("exam_category", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  name: text("name").notNull().unique(),
  slug: text("slug").notNull().unique(),
  logo: text("logo"),
  logoFileId: text("logo_file_id"),
  isActive: boolean("is_active").default(true).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const examination = pgTable(
  "examination",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    name: text("name").notNull(),
    slug: text("slug").notNull().unique(),
    categoryId: text("category_id")
      .notNull()
      .references(() => examCategory.id, { onDelete: "restrict" }),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [index("examination_categoryId_idx").on(table.categoryId)],
);

export const managerProfiles = pgTable(
  "manager_profiles",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .unique()
      .references(() => user.id, { onDelete: "cascade" }),
    employeeCode: text("employee_code").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("manager_employee_code_unique").on(
      sql`lower(${table.employeeCode})`,
    ),
    check(
      "manager_employee_code_not_blank",
      sql`
        length(btrim(${table.employeeCode})) > 0
        AND ${table.employeeCode} = btrim(${table.employeeCode})
      `,
    ),
  ],
);

export const teacherProfiles = pgTable(
  "teacher_profiles",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .unique()
      .references(() => user.id, { onDelete: "cascade" }),
    experienceYears: integer("experience_years").default(1).notNull(),
    qualification: text("qualification"),
    bio: text("bio"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    check(
      "teacher_experience_non_negative",
      sql`${table.experienceYears} >= 0`,
    ),
  ],
);

export const studentProfiles = pgTable("student_profiles", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  userId: text("user_id")
    .notNull()
    .unique()
    .references(() => user.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const subject = pgTable(
  "subject",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    name: text("name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("subject_name_unique").on(sql`lower(btrim(${table.name}))`),
    check(
      "subject_name_not_blank",
      sql`length(btrim(${table.name})) > 0 AND ${table.name} = btrim(${table.name})`,
    ),
  ],
);

export const teacherSubjects = pgTable(
  "teacher_subjects",
  {
    teacherId: text("teacher_id")
      .notNull()
      .references(() => teacherProfiles.id, { onDelete: "cascade" }),
    subjectId: text("subject_id")
      .notNull()
      .references(() => subject.id, { onDelete: "cascade" }),
  },
  (t) => [
    primaryKey({ columns: [t.teacherId, t.subjectId] }),
    index("teacher_subjects_subjectId_idx").on(t.subjectId),
  ],
);

export const batch = pgTable(
  "batch",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    examinationId: text("examination_id")
      .notNull()
      .references(() => examination.id, { onDelete: "restrict" }),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    title: text("title").notNull(),
    slug: text("slug").notNull().unique(),
    description: text("description").notNull(),
    features: text("features").array().default([]).notNull(),
    thumbnail: text("thumbnail").notNull(),
    thumbnailFileId: text("thumbnail_file_id"),
    previewVideo: text("preview_video"),
    previewVideoFileId: text("preview_video_file_id"),
    originalPrice: decimal("original_price", {
      precision: 10,
      scale: 2,
    }).notNull(),
    discountPrice: decimal("discount_price", {
      precision: 10,
      scale: 2,
    }).notNull(),
    isFree: boolean("is_free").default(false).notNull(),
    startDate: timestamp("start_date", { withTimezone: true }).notNull(),
    expiryDate: timestamp("expiry_date", { withTimezone: true }),
    validityMonths: integer("validity_months"),
    medium: batchMediumEnum("medium").default("HINGLISH").notNull(),
    status: batchStatusEnum("status").default("UPCOMING").notNull(),
    isPublished: boolean("is_published").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("batch_examinationId_idx").on(table.examinationId),
    index("batch_createdBy_idx").on(table.createdBy),
    check(
      "batch_schedule_xor_check",
      sql`(${table.expiryDate} IS NOT NULL) <> (${table.validityMonths} IS NOT NULL)`,
    ),
    check(
      "batch_validity_positive_check",
      sql`${table.validityMonths} IS NULL OR ${table.validityMonths} > 0`,
    ),
    check(
      "batch_expiry_after_start_check",
      sql`${table.expiryDate} IS NULL OR ${table.expiryDate} > ${table.startDate}`,
    ),
    check(
      "batch_price_valid_check",
      sql`${table.originalPrice} >= 0 AND ${table.discountPrice} >= 0 AND ${table.discountPrice} <= ${table.originalPrice}`,
    ),
    check(
      "batch_free_price_check",
      sql`NOT ${table.isFree} OR ${table.discountPrice} = 0`,
    ),
  ],
);

export const chapter = pgTable(
  "chapter",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    subjectId: text("subject_id")
      .notNull()
      .references(() => subject.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    sortOrder: integer("sort_order").default(1).notNull(),
  },
  (table) => [index("chapter_subjectId_idx").on(table.subjectId)],
);

export const lecture = pgTable(
  "lecture",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    title: text("title").notNull(),
    subjectId: text("subject_id")
      .notNull()
      .references(() => subject.id, { onDelete: "cascade" }),
    chapterId: text("chapter_id")
      .notNull()
      .references(() => chapter.id, { onDelete: "cascade" }),
    teacherId: text("teacher_id")
      .notNull()
      .references(() => teacherProfiles.id, { onDelete: "restrict" }),
    lectureType: lectureTypeEnum("lecture_type").default("LIVE").notNull(),
    status: lectureStatusEnum("status").default("UPCOMING").notNull(),
    scheduledAt: timestamp("scheduled_at", { withTimezone: true }),
    durationMinutes: integer("duration_minutes"),
    isFreeDemo: boolean("is_free_demo").default(false).notNull(),
    recordingUrl: text("recording_url"),
    classNotesPdfUrl: text("class_notes_pdf_url"),
    dppPdfUrl: text("dpp_pdf_url"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("lecture_subjectId_idx").on(table.subjectId),
    index("lecture_chapterId_idx").on(table.chapterId),
    index("lecture_teacherId_idx").on(table.teacherId),
    check(
      "lecture_duration_positive_check",
      sql`${table.durationMinutes} IS NULL OR ${table.durationMinutes} > 0`,
    ),
  ],
);

export const batchSubjects = pgTable(
  "batch_subjects",
  {
    batchId: text("batch_id")
      .notNull()
      .references(() => batch.id, { onDelete: "cascade" }),
    subjectId: text("subject_id")
      .notNull()
      .references(() => subject.id, { onDelete: "cascade" }),
    sortOrder: integer("sort_order").default(1).notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.batchId, t.subjectId] }),
    index("batch_subjects_subjectId_idx").on(t.subjectId),
  ],
);

export const batchSubjectTeachers = pgTable(
  "batch_subject_teachers",
  {
    batchId: text("batch_id")
      .notNull()
      .references(() => batch.id, { onDelete: "cascade" }),
    subjectId: text("subject_id")
      .notNull()
      .references(() => subject.id, { onDelete: "cascade" }),
    teacherId: text("teacher_id")
      .notNull()
      .references(() => teacherProfiles.id, { onDelete: "cascade" }),
    isActive: boolean("is_active").default(true).notNull(),
    assignedAt: timestamp("assigned_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    unassignedAt: timestamp("unassigned_at", { withTimezone: true }),
  },
  (t) => [
    primaryKey({ columns: [t.batchId, t.subjectId, t.teacherId] }),
    foreignKey({
      columns: [t.batchId, t.subjectId],
      foreignColumns: [batchSubjects.batchId, batchSubjects.subjectId],
      name: "batch_subject_teachers_batch_subject_fk",
    }).onDelete("cascade"),
    index("batch_subject_teachers_teacherId_idx").on(t.teacherId),
    index("batch_subject_teachers_subjectId_idx").on(t.subjectId),
  ],
);

export const batchLectures = pgTable(
  "batch_lectures",
  {
    batchId: text("batch_id")
      .notNull()
      .references(() => batch.id, { onDelete: "cascade" }),
    lectureId: text("lecture_id")
      .notNull()
      .references(() => lecture.id, { onDelete: "cascade" }),
  },
  (t) => [
    primaryKey({ columns: [t.batchId, t.lectureId] }),
    index("batch_lectures_lectureId_idx").on(t.lectureId),
  ],
);

export const orders = pgTable(
  "orders",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    batchId: text("batch_id")
      .notNull()
      .references(() => batch.id, { onDelete: "restrict" }),
    amount: decimal("amount", { precision: 10, scale: 2 }).notNull(),
    status: orderStatusEnum("status").default("PENDING").notNull(),
    razorpayOrderId: text("razorpay_order_id").unique(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("orders_userId_idx").on(table.userId),
    index("orders_batchId_idx").on(table.batchId),
    check("orders_amount_non_negative", sql`${table.amount} >= 0`),
  ],
);

export const payments = pgTable(
  "payments",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "restrict" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    razorpayPaymentId: text("razorpay_payment_id").unique(),
    razorpaySignature: text("razorpay_signature"),
    amount: decimal("amount", { precision: 10, scale: 2 }).notNull(),
    paymentMethod: paymentMethodEnum("payment_method"),
    status: paymentStatusEnum("status").default("PENDING").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("payments_orderId_idx").on(table.orderId),
    index("payments_userId_idx").on(table.userId),
    index("payments_status_idx").on(table.status),
    check("payments_amount_non_negative", sql`${table.amount} >= 0`),
  ],
);

export const enrollment = pgTable(
  "enrollment",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    batchId: text("batch_id")
      .notNull()
      .references(() => batch.id, { onDelete: "restrict" }),
    orderId: text("order_id").references(() => orders.id, {
      onDelete: "set null",
    }),
    status: enrollmentStatusEnum("status").default("ACTIVE").notNull(),
    enrolledAt: timestamp("enrolled_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [
    index("enrollment_user_batch_idx").on(t.userId, t.batchId),
    uniqueIndex("enrollment_user_batch_active_unique_idx")
      .on(t.userId, t.batchId)
      .where(sql`${t.status} = 'ACTIVE'`),
    index("enrollment_batchId_idx").on(t.batchId),
    index("enrollment_orderId_idx").on(t.orderId),
  ],
);
