import type { ProjectShowcaseRow } from "@/types";

export const projectRows: ProjectShowcaseRow[] = [
  {
    id: "row-1",
    website: {
      id: "driving-school",
      title: "Driving School Website",
      description:
        "A conversion-focused driving school site built around courses, trust, and lesson booking.",
      category: "Website",
      tags: ["Next.js", "Tailwind CSS", "Framer Motion"],
      image: "/images/projects/digital/website-1.webp",
      imageAlt: "Driving school website design showcase.",
      variant: "website",
      href: "https://mrdrivingschooluk.netlify.app/",
    },
    brands: [
      {
        id: "local-restaurant-menu",
        title: "Local Restaurant Menu Design",
        description:
          "A print-ready menu system built for restaurant and social applications.",
        category: "Brand Identity",
        tags: ["Print", "Social Design"],
        image: "/images/projects/brand/poster-1.webp",
        imageAlt: "Local restaurant menu design exploration.",
        variant: "brand",
        href: "#contact",
      },
      {
        id: "product-brand",
        title: "Product Brand Identity",
        description:
          "A visual identity and packaging system for a contemporary product line.",
        category: "Brand Identity",
        tags: ["Brand Identity", "Packaging"],
        image: "/images/projects/brand/poster-2.webp",
        imageAlt: "Product brand identity design presentation.",
        variant: "brand",
        href: "#contact",
      },
    ],
  },
  {
    id: "row-2",
    website: {
      id: "golf-club",
      title: "Golf Club Landing Website",
      description:
        "A product-focused landing experience designed around clarity and conversion.",
      category: "Website",
      tags: ["React", "GSAP", "UI/UX"],
      image: "/images/projects/digital/website-2.webp",
      imageAlt: "Golf club landing website design showcase.",
      variant: "website",
      href: "https://golf-mart.netlify.app/",
    },
    brands: [
      {
        id: "apparel",
        title: "Apparel Typography",
        description: "A type-led visual system built for an apparel campaign.",
        category: "Brand Identity",
        tags: ["Typography", "Campaign"],
        image: "/images/projects/brand/poster-3.webp",
        imageAlt: "Typography work for an apparel brand.",
        variant: "brand",
        href: "#contact",
      },
      {
        id: "heritage-hotel-restaurant",
        title: "Heritage Hotel & Dining",
        description:
          "A luxury heritage hotel and royal dining experience with direct suite reservations and immersive storytelling.",
        category: "Website",
        tags: ["Next.js", "Hospitality", "Booking UI"],
        image: "/images/projects/digital/website-4.webp",
        imageAlt: "Heritage Hotel and Royal Dining website showcase.",
        variant: "website",
        href: "https://resturant-cum-hotel.vercel.app",
      },
    ],
  },
  {
    id: "row-3",
    website: {
      id: "ai-agent-builder",
      title: "AI Agent Builder",
      description:
        "A visual workflow builder to design, test, and orchestrate AI agents, conditions, approvals, and APIs.",
      category: "Website",
      tags: ["Next.js", "TypeScript", "AI Agents"],
      image: "/images/projects/digital/website-3.webp",
      imageAlt: "AI Agent Builder visual workflow studio interface.",
      variant: "website",
      href: "https://ai-agentbuilder.vercel.app",
    },
    brands: [],
  },
];
