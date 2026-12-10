import { z } from "zod";
import { USER_ROLES } from "@/lib/permissions";

export {
  batchMediumSchema,
  batchStatusSchema,
  batchFeaturesSchema,
  batchSubjectAssignmentSchema,
  batchSubjectsListSchema,
  createBatchSchema,
  updateBatchSchema,
  getBatchFormSchema,
} from "./batch-validation";
export {
  batchLectureSchema,
  syncBatchLecturesSchema,
  assignLectureToBatchesSchema,
} from "./batch-lectures-validation";
export {
  assignBatchSubjectTeacherSchema,
  updateBatchSubjectTeacherStatusSchema,
  replaceBatchSubjectTeacherSchema,
  syncBatchSubjectTeachersSchema,
} from "./batch-subject-teachers-validation";
export {
  createBatchSubjectSchema,
  updateBatchSubjectSchema,
  removeBatchSubjectSchema,
  reorderBatchSubjectsSchema,
} from "./batch-subjects-validation";
export {
  enrollmentStatusSchema,
  createEnrollmentSchema,
  updateEnrollmentSchema,
} from "./enrollment-validation";
export {
  slugSchema,
  createExamCategorySchema,
  updateExamCategorySchema,
} from "./exam-category-validation";
export {
  createExaminationSchema,
  updateExaminationSchema,
} from "./examination-validations";
export {
  lectureTypeSchema,
  createLectureSchema,
  createScheduledLectureSchema,
  updateLectureSchema,
} from "./lecture-validation";
export {
  createManagerSchema,
  createManagerProfileSchema,
  updateManagerProfileSchema,
  updateOwnManagerProfileSchema,
  sendManagerEmailOtpSchema,
  verifyManagerEmailOtpSchema,
} from "./manager-validations";
export {
  orderStatusSchema,
  createOrderRequestSchema,
  createOrderSchema,
  updateOrderStatusSchema,
} from "./order-validation";
export {
  paymentStatusSchema,
  paymentMethodSchema,
  createPaymentSchema,
  verifyRazorpayPaymentSchema,
  updatePaymentStatusSchema,
} from "./payment-validation";
export { createSubjectSchema, updateSubjectSchema } from "./subject-validation";
export { teacherSubjectSchema, syncTeacherSubjectsSchema } from "./teacher-subject-validation";
export {
  createTeacherSchema,
  updateTeacherSchema,
} from "./teacher-validations";
export {
  createChapterSchema,
  updateChapterSchema,
} from "./chapter-validation";

export const userRoleSchema = z.enum(USER_ROLES);
export type UserRole = z.infer<typeof userRoleSchema>;

