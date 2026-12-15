import { HeroSection } from "@/components/home/hero-section";
import { PopularExams } from "@/components/home/popular-exams";
import { FeaturedCourses } from "@/components/home/featured-courses";
import { WhyChooseUs } from "@/components/home/why-choose-us";
import { ResultsBanner } from "@/components/home/results-banner";
import { SuccessStories } from "@/components/home/success-stories";
import { createPageMetadata } from "@/lib/seo";

export const revalidate = 300;

export const metadata = createPageMetadata({
  title: "Competitive Exam Coaching in Bhind",
  description:
    "Explore LCC Institute's Hindi-English classes, exam preparation support, and published competitive-exam batches in Bhind, Madhya Pradesh.",
  pathname: "/",
});

export default function HomePage() {
  return (
    <main className="bg-[#fffdf8]">
      <HeroSection />
      <PopularExams />
      <FeaturedCourses />
      <WhyChooseUs />
      <ResultsBanner />
      <SuccessStories />
    </main>
  );
}
