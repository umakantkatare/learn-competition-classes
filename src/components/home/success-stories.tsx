
import Image from "next/image";
import { Quote } from "lucide-react";

type Testimonial = {
  id: number;
  name: string;
  selection: string;
  image: string;
  review: string;
};

const testimonials: Testimonial[] = [
  {
    id: 1,
    name: "Rahul Sharma",
    selection: "SSC CGL",
    image: "/images/students/pexels-mart-production-8217506.webp",
    review:
      "The concepts were explained from the basics, and regular mock tests helped me improve my speed and accuracy. The faculty guidance was very helpful throughout my preparation.",
  },
  {
    id: 2,
    name: "Priya Verma",
    selection: "MP Patwari",
    image: "/images/students/pexels-mart-production-8217506.webp",
    review:
      "The bilingual classes made difficult topics easy to understand. The structured study plan and doubt sessions helped me stay consistent with my preparation.",
  },
  {
    id: 3,
    name: "Amit Singh",
    selection: "Railway NTPC",
    image: "/images/students/pexels-mart-production-8217506.webp",
    review:
      "The regular practice tests and detailed explanations helped me identify my weak areas. I am thankful to the LCC faculty for their guidance and support.",
  },
  {
    id: 4,
    name: "Rahul Sharma",
    selection: "SSC CGL",
    image: "/images/students/pexels-mart-production-8217506.webp",
    review:
      "The concepts were explained from the basics, and regular mock tests helped me improve my speed and accuracy. The faculty guidance was very helpful throughout my preparation.",
  },
  {
    id: 5,
    name: "Priya Verma",
    selection: "MP Patwari",
    image: "/images/students/pexels-mart-production-8217506.webp",
    review:
      "The bilingual classes made difficult topics easy to understand. The structured study plan and doubt sessions helped me stay consistent with my preparation.",
  },
  {
    id: 6,
    name: "Amit Singh",
    selection: "Railway NTPC",
    image: "/images/students/pexels-mart-production-8217506.webp",
    review:
      "The regular practice tests and detailed explanations helped me identify my weak areas. I am thankful to the LCC faculty for their guidance and support.",
  },
];

type TestimonialCardProps = {
  student: Testimonial;
};

function TestimonialCard({ student }: TestimonialCardProps) {
  return (
    <article
      className="
        group relative flex h-[260px] w-[300px] shrink-0 flex-col
        rounded-2xl border border-border bg-card
        p-5 shadow-sm
        transition-all duration-300
        hover:-translate-y-1 hover:border-primary/30 hover:shadow-md
        sm:h-[270px] sm:w-[350px] sm:p-6
      "
    >
      {/* Quote Icon */}
      <div
        aria-hidden="true"
        className="
          absolute right-5 top-5
          flex size-10 items-center justify-center
          rounded-full bg-primary/10
        "
      >
        <Quote className="size-5 text-primary" />
      </div>

      {/* Review */}
      <p className="flex-1 overflow-hidden pr-8 text-sm leading-7 text-muted-foreground">
        &ldquo;{student.review}&rdquo;
      </p>

      {/* Student Details */}
      <div className="mt-4 flex items-center gap-3 border-t border-border pt-4">
        <div className="relative size-12 shrink-0 overflow-hidden rounded-full border border-border bg-muted">
          <Image
            src={student.image}
            alt={`${student.name} - ${student.selection} student`}
            fill
            sizes="48px"
            loading="lazy"
            className="
              object-cover
              transition-transform duration-300
              group-hover:scale-110
            "
          />
        </div>

        <div className="min-w-0">
          <h3 className="truncate text-sm font-bold text-foreground">
            {student.name}
          </h3>

          <p className="mt-1 text-xs font-medium text-primary">
            Selected: {student.selection}
          </p>
        </div>
      </div>
    </article>
  );
}

function TestimonialMarquee({
  items,
  reverse = false,
}: {
  items: readonly Testimonial[];
  reverse?: boolean;
}) {
  return (
    <div className="success-marquee group/marquee relative overflow-hidden">
      <div
        className={`
          success-marquee-track flex w-max gap-5 py-3
          ${reverse ? "success-marquee-reverse" : ""}
        `}
      >
        {[0, 1].map((copy) => (
          <div
            key={copy}
            aria-hidden={copy === 1}
            inert={copy === 1}
            className="flex shrink-0 gap-5"
          >
            {items.map((student) => (
              <TestimonialCard
                key={`${copy}-${student.id}`}
                student={student}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function SuccessStories() {
  const firstRow = testimonials.slice(0, 3);
  const secondRow = testimonials.slice(3);

  return (
    <section
      aria-labelledby="success-stories-heading"
      className="overflow-hidden bg-background px-4 py-12 sm:px-6 lg:px-8"
    >
      <div className="mx-auto max-w-7xl">
        {/* Section Heading */}
        <div className="mb-7 border-b border-border pb-5">
          <h2
            id="success-stories-heading"
            className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl"
          >
            Our Students,{" "}
            <span className="text-primary">Our Pride</span>
          </h2>

          <div className="mt-3 h-1 w-14 rounded-full bg-primary" />
        </div>

        {/* Moving Testimonials */}
        <div className="space-y-3">
          <TestimonialMarquee items={firstRow} />
          <TestimonialMarquee items={secondRow} reverse />
        </div>
      </div>
    </section>
  );
}
