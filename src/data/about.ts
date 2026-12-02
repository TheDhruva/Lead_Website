import type { BuiltProduct } from "@/types";

export const aboutPortrait: { src: string | null; alt: string } = {
  src: "/images/about-portrait.webp",
  alt: "Dhruva portrait",
};

export const builtProducts: BuiltProduct[] = [
  {
    id: "medha",
    name: "MEDHA",
    description:
      "AI-powered learning & study workflow assistant built for structured clarity.",
    category: "AI System",
    tags: ["Next.js", "AI", "TypeScript"],
    image: null,
    imageAlt: "MEDHA product preview",
    href: undefined,
  },
  {
    id: "web-studio-kit",
    name: "Editorial Web Engine",
    description:
      "High-contrast motion & landing system engineered for conversion speed.",
    category: "Web App",
    tags: ["Next.js", "Framer Motion"],
    image: null,
    imageAlt: "Editorial web engine preview",
    href: undefined,
  },
  {
    id: "automation-pipeline",
    name: "Creator Ops Pipeline",
    description:
      "Automated media & content delivery workflow reducing manual turnaround.",
    category: "Automation",
    tags: ["Python", "AI & Automation"],
    image: null,
    imageAlt: "Creator ops pipeline preview",
    href: undefined,
  },
];
