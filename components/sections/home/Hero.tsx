import { ArrowDown, CheckCircle2 } from "lucide-react";
import { useTranslations } from "next-intl";
import Button from "@/components/ui/Button";
import Container from "@/components/ui/Container";
import HeroCarousel from "@/components/ui/HeroCarousel";
import "./hero.css";

export default function Hero() {
  const t = useTranslations("hero");
  return (
    <section className="fb-intro">
      <Container>
        <div className="fb-cover">
          <div className="fb-lead">
            <p className="fb-kicker">{t("badge")}</p>
            <h1>{t("title1")} <span>{t("title2")}</span></h1>
            <p className="fb-summary">{t("description")}</p>
            <div className="fb-actions">
              <Button href="/contact#contact-form">{t("primaryButton")}</Button>
              <Button href="/services" variant="secondary">{t("secondaryButton")}</Button>
            </div>
            <a href="#destinations" className="fb-route-link">
              {t("route")} <ArrowDown size={16} aria-hidden="true" />
            </a>
          </div>
          <HeroCarousel />
          <ul className="fb-benefits">
            {[t("feature1"), t("feature2"), t("feature3")].map(feature => (
              <li key={feature}><CheckCircle2 size={17} aria-hidden="true" />{feature}</li>
            ))}
          </ul>
        </div>
      </Container>
    </section>
  );
}
