import { useEffect, useRef } from "react";
import { ArrowUpRight } from "lucide-react";
import "../styles/client-marquee.css";

const clients: { name: string; logo: string; slug: string; href?: string }[] = [
  { name: "Diamantes Realty Group", logo: "/brands/clients/diamantes-realty-group.webp", slug: "diamantes", href: "https://diamantesrealtygroup.com/" },
  { name: "GeoCampo", logo: "/brands/clients/geocampo.webp", slug: "geocampo" },
  { name: "Amy Blandón", logo: "/brands/clients/amy-blandon.webp", slug: "amy", href: "https://amyblandon.com/" },
  { name: "Norvin García | Real Estate", logo: "/brands/clients/norvin-garcia.svg", slug: "norvin", href: "https://agente-norvingarcia.vercel.app/" },
  { name: "Pequeños Escritores", logo: "/brands/clients/pequenos-escritores.webp", slug: "pequenos-escritores" },
  { name: "Germina", logo: "/brands/clients/germina.svg", slug: "germina" },
  { name: "AVALNIC", logo: "/brands/clients/avalnic.svg", slug: "avalnic", href: "https://avaluos-platform.vercel.app/" },
];

function ClientGroup({ duplicate = false }: { duplicate?: boolean }) {
  return (
    <div
      className="client-marquee-group"
      role={duplicate ? undefined : "list"}
      aria-hidden={duplicate ? true : undefined}
    >
      {clients.map((client) => {
        const className = `client-logo-card client-logo-card--${client.slug}`;
        const logo = (
          <img
            src={client.logo}
            alt={duplicate || client.href ? "" : client.name}
            loading="lazy"
            decoding="async"
            draggable={false}
          />
        );
        return (
          <div role={duplicate ? undefined : "listitem"} key={client.name}>
            {client.href ? (
              <a
                className={className}
                href={client.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Visitar ${client.name} (abre en otra pestaña)`}
                tabIndex={duplicate ? -1 : undefined}
                onFocus={(event) => {
                  if (event.currentTarget.matches(":focus-visible")) {
                    event.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" });
                  }
                }}
              >
                {logo}
                <ArrowUpRight className="client-card-external" size={14} aria-hidden="true" />
              </a>
            ) : (
              <div className={className}>{logo}</div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export default function ClientMarquee() {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const section = ref.current;
    if (!section) return;
    const observer = new IntersectionObserver(([entry]) => {
      section.dataset.marqueeVisible = String(entry.isIntersecting);
    });
    observer.observe(section);
    return () => observer.disconnect();
  }, []);
  return (
    <section ref={ref} data-marquee-visible="false" id="proyectos" className="client-showcase" aria-labelledby="client-showcase-title" style={{ scrollMarginTop: 115 }}>
      <div className="client-showcase-head wrap">
        <span className="client-showcase-kicker">PROYECTOS / CONEXIONES REALES</span>
        <div className="client-showcase-copy">
          <h2 id="client-showcase-title">
            Tecnología con <em>nombre propio.</em>
          </h2>
        </div>
      </div>

      <div className="client-marquee-viewport" onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget) && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
          event.currentTarget.scrollLeft = 0;
        }
      }}>
        <div className="client-marquee-track">
          <ClientGroup />
          <ClientGroup duplicate />
        </div>
      </div>
    </section>
  );
}
