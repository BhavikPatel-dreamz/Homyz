import Image from "next/image";
import {
  isSafeMediaUrl,
  type IconName,
  type ResponsiveVisibility,
} from "../types/style-tokens";
import { BlockShell, SafeButtonLink, safeLinkHref } from "./block-helpers";
import { BlockIcon } from "./icons";

// ── Social Proof Blocks ──────────────────────────────────────────────────────

export function TestimonialsBlock({
  heading,
  subtitle,
  columns = 3,
  items = [],
  visibility,
}: {
  heading: string;
  subtitle: string;
  columns: 2 | 3;
  items: Array<{ quote: string; author: string; role: string; location?: string; rating?: number; avatarUrl?: string }>;
  visibility?: ResponsiveVisibility;
}) {
  return (
    <BlockShell visibility={visibility}>
      <section className="hpb-block-wrap">
        {heading ? <h2 className="hpb-section-title">{heading}</h2> : null}
        {subtitle ? <p className="hpb-section-desc">{subtitle}</p> : null}
        <div className={`hpb-auto-grid hpb-auto-grid--${columns}`}>
          {items.map((item, idx) => {
            const safeAvatar = item.avatarUrl && isSafeMediaUrl(item.avatarUrl) ? item.avatarUrl : "";
            return (
              <article key={`${item.author}-${idx}`} className="hpb-testimonial">
                {item.rating && item.rating > 0 ? (
                  <div className="hpb-stars" aria-label={`${item.rating} out of 5 stars`}>
                    {"★".repeat(Math.min(5, Math.max(1, Math.round(item.rating))))}
                  </div>
                ) : null}
                <blockquote>“{item.quote}”</blockquote>
                <footer className="hpb-testimonial__footer">
                  {safeAvatar ? (
                    <Image src={safeAvatar} alt={item.author} width={40} height={40} unoptimized loading="lazy" className="hpb-testimonial__avatar" />
                  ) : null}
                  <div>
                    <strong>{item.author}</strong>
                    <span>{[item.role, item.location].filter(Boolean).join(" · ")}</span>
                  </div>
                </footer>
              </article>
            );
          })}
        </div>
      </section>
    </BlockShell>
  );
}

export function StatsBlock({
  heading,
  subtitle,
  columns = 4,
  variant = "cards",
  items = [],
  visibility,
}: {
  heading: string;
  subtitle: string;
  columns: 2 | 3 | 4;
  variant: "cards" | "minimal" | "dark";
  items: Array<{ value: string; label: string; detail?: string }>;
  visibility?: ResponsiveVisibility;
}) {
  return (
    <BlockShell visibility={visibility}>
      <section className={`hpb-stats hpb-stats--${variant}`}>
        {heading ? <h2 className="hpb-section-title">{heading}</h2> : null}
        {subtitle ? <p className="hpb-section-desc">{subtitle}</p> : null}
        <div className={`hpb-auto-grid hpb-auto-grid--${columns}`}>
          {items.map((item, idx) => (
            <div key={`${item.label}-${idx}`} className="hpb-stat-item">
              <strong className="hpb-stat-item__value">{item.value}</strong>
              <span className="hpb-stat-item__label">{item.label}</span>
              {item.detail ? <p className="hpb-stat-item__detail">{item.detail}</p> : null}
            </div>
          ))}
        </div>
      </section>
    </BlockShell>
  );
}

export function CustomersBlock({
  heading,
  description,
  items = [],
  visibility,
}: {
  heading: string;
  description: string;
  items: Array<{ name: string; category: string; summary: string; logoUrl?: string }>;
  visibility?: ResponsiveVisibility;
}) {
  return (
    <BlockShell visibility={visibility}>
      <section className="hpb-block-wrap">
        {heading ? <h2 className="hpb-section-title">{heading}</h2> : null}
        {description ? <p className="hpb-section-desc">{description}</p> : null}
        <div className="hpb-auto-grid hpb-auto-grid--3">
          {items.map((item, idx) => {
            const safeLogo = item.logoUrl && isSafeMediaUrl(item.logoUrl) ? item.logoUrl : "";
            return (
              <article key={`${item.name}-${idx}`} className="hpb-simple-card">
                {safeLogo ? (
                  <Image src={safeLogo} alt={item.name} width={120} height={40} unoptimized loading="lazy" className="hpb-customer-logo" />
                ) : null}
                <span className="homyz-puck-eyebrow">{item.category}</span>
                <h3>{item.name}</h3>
                <p>{item.summary}</p>
              </article>
            );
          })}
        </div>
      </section>
    </BlockShell>
  );
}

export function LogoGridBlock({
  heading,
  columns = 4,
  grayscale = true,
  items = [],
  visibility,
}: {
  heading: string;
  columns: 3 | 4 | 5;
  grayscale: boolean;
  items: Array<{ name: string; src?: string; href?: string }>;
  visibility?: ResponsiveVisibility;
}) {
  return (
    <BlockShell visibility={visibility}>
      <section className="hpb-block-wrap">
        {heading ? <p className="hpb-logo-grid__heading">{heading}</p> : null}
        <div className={`hpb-logo-grid hpb-auto-grid--${columns}${grayscale ? " is-grayscale" : ""}`}>
          {items.map((item, idx) => {
            const safeSrc = item.src && isSafeMediaUrl(item.src) ? item.src : "";
            const inner = safeSrc ? (
              <Image src={safeSrc} alt={item.name} width={160} height={48} unoptimized loading="eager" />
            ) : (
              <span>{item.name}</span>
            );
            return item.href ? (
              <a key={`${item.name}-${idx}`} href={safeLinkHref(item.href)} className="hpb-logo-grid__item">
                {inner}
              </a>
            ) : (
              <div key={`${item.name}-${idx}`} className="hpb-logo-grid__item">
                {inner}
              </div>
            );
          })}
        </div>
      </section>
    </BlockShell>
  );
}

// ── Business Blocks ──────────────────────────────────────────────────────────

export function PricingBlock({
  heading,
  subtitle,
  note,
  tiers = [],
  visibility,
}: {
  heading: string;
  subtitle: string;
  note: string;
  tiers: Array<{
    name: string;
    price: string;
    period: string;
    description: string;
    featuresText: string;
    ctaLabel: string;
    ctaHref: string;
    highlighted: boolean;
  }>;
  visibility?: ResponsiveVisibility;
}) {
  return (
    <BlockShell visibility={visibility}>
      <section className="hpb-block-wrap">
        {heading ? <h2 className="hpb-section-title">{heading}</h2> : null}
        {subtitle ? <p className="hpb-section-desc">{subtitle}</p> : null}
        <div className={`hpb-auto-grid hpb-auto-grid--${tiers.length === 2 ? 2 : 3}`}>
          {tiers.map((tier, idx) => {
            const features = (tier.featuresText || "")
              .split("\n")
              .map((line) => line.trim())
              .filter(Boolean);
            return (
              <article key={`${tier.name}-${idx}`} className={`hpb-pricing-card${tier.highlighted ? " is-highlighted" : ""}`}>
                <h3>{tier.name}</h3>
                <div className="hpb-pricing-card__price">
                  <strong>{tier.price}</strong>
                  {tier.period ? <span>{tier.period}</span> : null}
                </div>
                <p className="hpb-pricing-card__desc">{tier.description}</p>
                {features.length > 0 ? (
                  <ul>
                    {features.map((feat, fIdx) => (
                      <li key={fIdx}>
                        <BlockIcon name="check" size={16} />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {tier.ctaLabel ? (
                  <SafeButtonLink
                    label={tier.ctaLabel}
                    href={tier.ctaHref}
                    variant={tier.highlighted ? "primary" : "outline"}
                    fullWidth
                  />
                ) : null}
              </article>
            );
          })}
        </div>
        {note ? <p className="hpb-muted-note">{note}</p> : null}
      </section>
    </BlockShell>
  );
}

export function ContactUsBlock({
  heading,
  description,
  channels = [],
  visibility,
}: {
  heading: string;
  description: string;
  channels: Array<{ icon: IconName; title: string; detail: string; href: string; actionLabel: string }>;
  visibility?: ResponsiveVisibility;
}) {
  return (
    <BlockShell visibility={visibility}>
      <section className="hpb-block-wrap">
        {heading ? <h2 className="hpb-section-title">{heading}</h2> : null}
        {description ? <p className="hpb-section-desc">{description}</p> : null}
        <div className={`hpb-auto-grid hpb-auto-grid--${channels.length >= 3 ? 3 : 2}`}>
          {channels.map((ch, idx) => (
            <article key={`${ch.title}-${idx}`} className="hpb-feature-card hpb-feature-card--bordered">
              <span className="hpb-icon-badge">
                <BlockIcon name={ch.icon || "mail"} size={20} />
              </span>
              <h3>{ch.title}</h3>
              <p>{ch.detail}</p>
              {ch.actionLabel ? (
                <SafeButtonLink label={ch.actionLabel} href={ch.href} variant="outline" />
              ) : null}
            </article>
          ))}
        </div>
      </section>
    </BlockShell>
  );
}

export function ContactFormBlock({
  heading,
  description,
  submitLabel,
  topics = [],
  showSubject = true,
  noticeText,
  visibility,
}: {
  heading: string;
  description: string;
  submitLabel: string;
  topics: Array<{ label: string }>;
  showSubject: boolean;
  noticeText: string;
  visibility?: ResponsiveVisibility;
}) {
  return (
    <BlockShell visibility={visibility}>
      <section className="hpb-form-card">
        {heading ? <h2>{heading}</h2> : null}
        {description ? <p className="hpb-section-desc">{description}</p> : null}
        <p className="hpb-preview-notice" role="note">
          {noticeText || "Preview-only form layout: live submissions are not wired yet. Use Homyz Support for active inquiries."}
        </p>
        <div className="hpb-form-grid">
          <label>
            <span>Name</span>
            <input type="text" placeholder="Your full name" disabled />
          </label>
          <label>
            <span>Email</span>
            <input type="email" placeholder="you@example.com" disabled />
          </label>
          {topics.length > 0 ? (
            <label>
              <span>Topic</span>
              <select disabled>
                {topics.map((topic, idx) => (
                  <option key={`${topic.label}-${idx}`}>{topic.label}</option>
                ))}
              </select>
            </label>
          ) : null}
          {showSubject ? (
            <label>
              <span>Subject</span>
              <input type="text" placeholder="How can we help?" disabled />
            </label>
          ) : null}
          <label className="hpb-form-full">
            <span>Message</span>
            <textarea rows={4} placeholder="Share the details of your question…" disabled />
          </label>
        </div>
        <button type="button" disabled className="homyz-puck-button hpb-btn-disabled">
          {submitLabel || "Send message"} (Preview only)
        </button>
      </section>
    </BlockShell>
  );
}

export function BenefitsBlock({
  heading,
  description,
  columns = 3,
  items = [],
  visibility,
}: {
  heading: string;
  description: string;
  columns: 2 | 3;
  items: Array<{ icon: IconName; eyebrow?: string; title: string; description: string }>;
  visibility?: ResponsiveVisibility;
}) {
  return (
    <BlockShell visibility={visibility}>
      <section className="hpb-block-wrap">
        {heading ? <h2 className="hpb-section-title">{heading}</h2> : null}
        {description ? <p className="hpb-section-desc">{description}</p> : null}
        <div className={`hpb-auto-grid hpb-auto-grid--${columns}`}>
          {items.map((item, idx) => (
            <article key={`${item.title}-${idx}`} className="hpb-benefit-item">
              <span className="hpb-icon-badge">
                <BlockIcon name={item.icon || "check"} size={20} />
              </span>
              <div>
                {item.eyebrow ? <span className="homyz-puck-eyebrow">{item.eyebrow}</span> : null}
                <h3>{item.title}</h3>
                <p>{item.description}</p>
              </div>
            </article>
          ))}
        </div>
      </section>
    </BlockShell>
  );
}

export function HowItWorksBlock({
  heading,
  description,
  layout = "horizontal",
  steps = [],
  visibility,
}: {
  heading: string;
  description: string;
  layout: "horizontal" | "vertical";
  steps: Array<{ number: string; title: string; description: string }>;
  visibility?: ResponsiveVisibility;
}) {
  return (
    <BlockShell visibility={visibility}>
      <section className="hpb-block-wrap">
        {heading ? <h2 className="hpb-section-title">{heading}</h2> : null}
        {description ? <p className="hpb-section-desc">{description}</p> : null}
        <ol className={`hpb-steps hpb-steps--${layout}`}>
          {steps.map((step, idx) => (
            <li key={`${step.title}-${idx}`} className="hpb-step">
              <span className="hpb-step__num">{step.number || String(idx + 1).padStart(2, "0")}</span>
              <div>
                <h3>{step.title}</h3>
                <p>{step.description}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </BlockShell>
  );
}

