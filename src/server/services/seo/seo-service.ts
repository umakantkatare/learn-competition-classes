import "server-only";

import { cache } from "react";
import { AppError } from "@/helper/errors/app-error";
import { ExamCategoryRepository } from "@/server/repositories/academic/exam-category-repository";
import { ExaminationRepository } from "@/server/repositories/academic/examination-repository";
import { BatchRepository } from "@/server/repositories/academic/batch-repository";
import { BatchService } from "@/server/services/academic/batch-service";

const categoryRepository = new ExamCategoryRepository();
const examinationRepository = new ExaminationRepository();
const batchRepository = new BatchRepository();
const batchService = new BatchService();

export const getPublishedBatchBySlug = cache(async (slug: string) => {
  try {
    return await batchService.getBatchBySlug(slug);
  } catch (error) {
    if (error instanceof AppError && error.statusCode === 404) {
      return null;
    }

    throw error;
  }
});

export const getPublishedCategoryBySlug = cache(async (slug: string) => {
  const category = await categoryRepository.findBySlug(slug);

  if (!category?.isActive) return null;

  const [examinations, publishedBatches] = await Promise.all([
    examinationRepository.findActiveByCategory(category.id),
    batchService.getAllPublishedBatches(),
  ]);
  const activeExaminationIds = new Set(
    examinations.map((examination) => examination.id),
  );

  return {
    category,
    batches: publishedBatches.filter((batch) =>
      activeExaminationIds.has(batch.examinationId),
    ),
  };
});

export async function getSitemapContent() {
  const [categories, examinations, publishedBatches] = await Promise.all([
    categoryRepository.findAllActive(),
    examinationRepository.getAllExaminations(),
    batchRepository.findAllPublished(),
  ]);

  const activeCategoryIds = new Set(categories.map((category) => category.id));
  const categoryByActiveExamination = new Map(
    examinations
      .filter(
        (examination) =>
          examination.isActive &&
          activeCategoryIds.has(examination.categoryId),
      )
      .map((examination) => [examination.id, examination.categoryId]),
  );
  const categoryLastModified = new Map<string, Date>();

  for (const batch of publishedBatches) {
    const categoryId = categoryByActiveExamination.get(batch.examinationId);
    if (!categoryId) continue;

    const currentLastModified = categoryLastModified.get(categoryId);
    if (!currentLastModified || batch.updatedAt > currentLastModified) {
      categoryLastModified.set(categoryId, batch.updatedAt);
    }
  }

  return {
    batches: publishedBatches,
    categories: categories
      .filter((category) => categoryLastModified.has(category.id))
      .map((category) => ({
        ...category,
        lastModified: categoryLastModified.get(category.id)!,
      })),
  };
}
