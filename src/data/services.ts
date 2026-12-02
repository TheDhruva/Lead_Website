import type { Service } from "@/types";

export const services: Service[] = [
  {
    id: "video-editing",
    title: "Video Editing",
    description:
      "Turn raw footage into videos that feel intentional, cinematic, and built to hold attention.",
    approach:
      "Turn raw footage into videos that feel intentional, cinematic, and built to hold attention.",
    focus: [
      "Story-driven pacing",
      "Cinematic color & sound",
      "Ready for social & ads",
    ],
    icon: "movie",
    image: "/images/services/video-editing.webp",
    imageAlt:
      "Dark, moody cinematic shot of a professional video editing timeline on a glowing monitor.",
  },
  {
    id: "website-development",
    title: "Website Development",
    description:
      "Fast, purposeful websites designed to look distinctive, feel effortless, and turn visitors into clients.",
    approach:
      "Fast, purposeful websites designed to look distinctive, feel effortless, and turn visitors into clients.",
    focus: [
      "Fast, responsive builds",
      "Motion with purpose",
      "SEO & conversion ready",
    ],
    icon: "code",
    image: "/images/services/web-development.webp",
    imageAlt:
      "Abstract minimal composition of sleek glowing code lines floating in dark space.",
  },
  {
    id: "graphic-design",
    title: "Graphic Design",
    description:
      "Visual systems built with strong typography, spacing, and direction so your brand feels instantly recognizable.",
    approach:
      "Visual systems built with strong typography, spacing, and direction so your brand feels instantly recognizable.",
    focus: [
      "Distinctive brand systems",
      "Editorial typography & layout",
      "Ready for web & campaigns",
    ],
    icon: "design_services",
    image: "/images/services/graphic-design.webp",
    imageAlt:
      "Minimalist graphic design workspace showing abstract geometric shapes on a matte screen.",
  },
];
