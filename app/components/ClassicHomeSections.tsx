import Link from "next/link";
import { FiCheck, FiCode, FiLayout, FiLink, FiSettings } from "react-icons/fi";
import type { MarketplaceItem, StatItem } from "../data/cms";
import AnimatedStatValue from "./AnimatedStatValue";
import ProductImage from "./ProductImage";
import SolutionArt from "./SolutionArt";
import "./ClassicHomeSections.css";

const solutions = [
  {
    title: "Odoo Solutions",
    art: "erp" as const,
    description:
      "Custom ERP systems and workflow automation tailored to each business unit.",
  },
  {
    title: "Digital Products",
    art: "product" as const,
    description:
      "Modern tools and scalable SaaS platforms built for adoption and speed.",
  },
  {
    title: "AI & Automation",
    art: "automation" as const,
    description:
      "Intelligent systems and productivity workflows that save teams time.",
  },
];

const services = [
  {
    title: "Odoo Customization",
    Icon: FiSettings,
    tag: "ERP",
    description:
      "Implementation, module development, migrations, and workflow automation for complex ERP operations.",
  },
  {
    title: "Odoo Theme Development",
    Icon: FiLayout,
    tag: "UI",
    description:
      "Modern backend and frontend experiences that improve usability, speed, and stakeholder adoption.",
  },
  {
    title: "Full-Stack Web Apps",
    Icon: FiCode,
    tag: "Web",
    description:
      "React and Next.js applications built with resilient APIs, observability, and clean architecture.",
  },
  {
    title: "System Integration",
    Icon: FiLink,
    tag: "IAM",
    description:
      "Secure IAM integrations with Keycloak, OIDC, OAuth2, and REST APIs for cross-platform workflows.",
  },
];

const steps = [
  "Discovery & planning",
  "Implementation sprints",
  "Testing & deployment",
  "Continuous improvement",
];

const promises = [
  "Enterprise-grade architecture and security",
  "Fast delivery with long-term maintainability",
  "Support from discovery to scale",
];

export default function ClassicHomeSections({
  stats,
  products,
}: {
  stats: StatItem[];
  products: MarketplaceItem[];
}) {
  // The products chosen in Admin, or the newest ones until some are chosen.
  const chosen = products
    .filter((product) => product.isFeatured)
    .sort((a, b) => (a.featuredOrder ?? 6) - (b.featuredOrder ?? 6));
  const shown = (chosen.length ? chosen : products).slice(0, 6);

  return (
    <>
      <section aria-label="Work in numbers" className="px-6 py-8">
        <div className="impact-panel mx-auto max-w-[1280px]">
          <div className="impact-heading"><span className="section-kicker">The work, in numbers</span></div>
          <dl className="impact-stats">
            {stats.map((stat, index) => (
              <div key={stat.id ?? stat.label} className="impact-stat">
                <span aria-hidden="true" className="font-mono text-xs opacity-40">/{String(index + 1).padStart(2, "0")}</span>
                <dt>{stat.label}</dt><dd><AnimatedStatValue value={stat.value} /></dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section id="services" className="home-block mono-section" aria-labelledby="services-heading">
        <div className="home-block-frame">
          <div className="home-block-head">
            <div>
              <p className="section-kicker">01 / Services</p>
              <h2 id="services-heading">Services built for measurable growth</h2>
              <p>From ERP implementation to system integrations, I deliver robust systems that scale with your business.</p>
            </div>
            <Link href="/#contact" className="home-button">Start a project <span aria-hidden="true">↗</span></Link>
          </div>

          <ul className="svc-grid">
            {services.map((service, index) => (
              <li key={service.title}>
                <Link href="/#contact" className="svc-card">
                  <span className="svc-top">
                    <service.Icon size={26} strokeWidth={1.4} aria-hidden />
                    <span className="home-label">{service.tag}</span>
                  </span>
                  <span className="svc-number" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                  <h3>{service.title}</h3>
                  <p>{service.description}</p>
                </Link>
              </li>
            ))}
          </ul>

          <div className="svc-panel">
            <div className="svc-panel-head">
              <div>
                <p className="home-label">Delivery approach</p>
                <h3>Plan, build, launch, improve</h3>
              </div>
            </div>
            <ol className="svc-steps">
              {steps.map((step, index) => (
                <li key={step}><span>{String(index + 1).padStart(2, "0")}</span>{step}</li>
              ))}
            </ol>
          </div>

          <div className="sol-panel">
            <ul className="sol-columns">
              {solutions.map((solution) => (
                <li key={solution.title}>
                  <SolutionArt kind={solution.art} />
                  <h3>{solution.title}</h3>
                  <p>{solution.description}</p>
                </li>
              ))}
            </ul>
            <ul className="sol-promises">
              {promises.map((item) => (
                <li key={item}><FiCheck aria-hidden />{item}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section id="marketplace" className="home-block mono-section" aria-labelledby="products-heading">
        <div className="home-block-frame">
          <div className="home-block-head">
            <div>
              <p className="section-kicker">02 / Products</p>
              <h2 id="products-heading">Digital products for everyday possibilities</h2>
              <p>Apps, themes, templates, and tools built to help you work smarter. Discover the details, previews, and resources behind each product.</p>
            </div>
            <Link href="/marketplace" className="home-button">
              Browse the catalog <span aria-hidden="true">↗</span>
            </Link>
          </div>

          {shown.length > 0 && (
            <ul className="prod-grid" data-count={shown.length}>
              {shown.map((product) => (
                <li key={product.slug}>
                  <Link href={`/marketplace/${product.slug}`} className="prod-card">
                    <div className="prod-image">
                      <ProductImage
                        src={product.coverImage}
                        name={product.name}
                        sizes="(min-width: 1024px) 800px, 92vw"
                      />
                    </div>
                    <div className="prod-copy">
                      <span className="home-label">{[product.category, product.price].filter(Boolean).join(" · ")}</span>
                      <h3>{product.name}</h3>
                      <span className="prod-arrow" aria-hidden="true">↗</span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </>
  );
}
