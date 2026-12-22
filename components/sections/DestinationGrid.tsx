import Image from "next/image";
import { useLocale } from "next-intl";
import { ArrowUpRight, Plane } from "lucide-react";
import * as Flags from "country-flag-icons/react/3x2";
import { Link } from "@/i18n/navigation";
import "./destinations.css";

const photos: Record<string, string> = {
  ES: "Sevilla-1.png", PT: "Lisboa-1.png",
  IE: "achill island-1.png", GB: "Brighton-1.png",
};

type Props = {
  countries: { code: string; name: string; href: string; visas: string[] }[];
  onPlan: (code: string) => void;
};

export default function DestinationGrid({ countries, onPlan }: Props) {
  const locale = useLocale();
  const [more, route] = locale === "es" ? ["Ver visados", "Trazar mi ruta"]
    : locale === "pt" ? ["Ver vistos", "Traçar minha rota"] : ["View visas", "Plan my route"];

  return (
    <div className="fb-dest-grid">
      {countries.map(({ code, name, href, visas }) => {
        const Flag = Flags[code as keyof typeof Flags];
        const src = photos[code] ? "/images/hero/" + photos[code] : "/images/bridges/" + code + ".webp";
        return (
          <article className="fb-dest" key={code}>
            <div className="fb-view">
              <Image src={src} alt="" fill sizes="(max-width: 639px) 95vw, (max-width: 1023px) 48vw, 400px" />
              <h3>{Flag && <Flag aria-hidden="true" />}{name}</h3>
            </div>
            <ul>{visas.slice(0, 3).map(visa => <li key={visa}>{visa}</li>)}</ul>
            <div className="fb-dest-actions">
              <Link href={href + "#visas"} aria-label={more + " · " + name}>
                {more}<ArrowUpRight size={16} aria-hidden="true" />
              </Link>
              <button type="button" onClick={() => onPlan(code)} aria-label={route + " · " + name}>
                <Plane size={16} aria-hidden="true" />{route}
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );
}
