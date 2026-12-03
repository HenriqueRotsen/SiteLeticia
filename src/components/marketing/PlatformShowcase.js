import Image from "next/image";
import Link from "next/link";
import Reveal from "@/components/Reveal";
import { BookingButton, SectionEyebrow } from "@/components/marketing/MarketingShell";

const FEATURES = [
  ["Plano alimentar", "Refeições, quantidades e suplementação sempre à mão, para consultar e imprimir."],
  ["Exames", "Envie seus laudos e acompanhe os pedidos de exame."],
  ["Fotos e evolução", "Peso, medidas e fotos em gráficos, com a sua evolução ao longo do tempo."],
  ["Consultas", "Agende, pague por PIX ou cartão e entre na consulta on-line pelo app."],
  ["Área de membros", "Guias, receitas em vídeo e recados da Letícia, só para quem é acompanhado."],
  ["Contratos", "Leia e assine os termos pela plataforma, com validade digital."]
];

/** Seção da landing que apresenta a plataforma do paciente, com telas reais do app (dados fictícios). */
export default function PlatformShowcase({ eyebrow = "A plataforma" }) {
  return (
    <section id="plataforma" className="relative scroll-mt-24 overflow-hidden bg-ivory">
      <div
        aria-hidden
        className="pointer-events-none absolute -right-40 top-10 h-[28rem] w-[28rem] rounded-full bg-gold/10 blur-3xl"
      />
      <div className="relative mx-auto grid max-w-7xl items-center gap-14 px-5 py-20 sm:px-8 lg:grid-cols-12 lg:gap-10 lg:py-28">
        <div className="lg:col-span-5">
          <Reveal variant="up">
            <SectionEyebrow>{eyebrow}</SectionEyebrow>
            <h2 className="mt-6 font-display text-[2.4rem] leading-[1.1] text-graphite sm:text-5xl">
              Seu acompanhamento, <em className="italic text-gold-600">na palma da mão</em>.
            </h2>
            <p className="mt-6 max-w-md text-[15px] leading-7 text-graphite/65">
              Cada paciente tem uma área exclusiva, no computador ou no celular, para seguir o plano com clareza entre uma
              consulta e outra.
            </p>
          </Reveal>
          <ul className="mt-10 grid gap-x-8 gap-y-6 sm:grid-cols-2">
            {FEATURES.map(([title, text], i) => (
              <Reveal as="li" key={title} variant="up" delay={i * 70} className="border-t border-gold-500/30 pt-4">
                <p className="font-display text-xl text-graphite">{title}</p>
                <p className="mt-1 text-sm leading-6 text-graphite/60">{text}</p>
              </Reveal>
            ))}
          </ul>
          <Reveal variant="up" className="mt-10 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <BookingButton />
            <Link
              href="/criar-conta"
              className="inline-flex items-center justify-center rounded-full border border-graphite/20 px-8 py-4 text-[11px] font-bold uppercase tracking-[0.18em] text-graphite transition duration-300 hover:-translate-y-0.5 hover:border-graphite/50"
            >
              Criar conta na plataforma
            </Link>
          </Reveal>
        </div>

        <Reveal variant="up" delay={150} className="relative pb-10 sm:pb-14 lg:col-span-7 lg:pb-0">
          {/* Computador */}
          <div className="relative rounded-[1.4rem] border border-graphite/10 bg-white p-2 shadow-card sm:p-3">
            <div className="mb-2 flex gap-1.5 px-2 pt-1" aria-hidden>
              <span className="h-2.5 w-2.5 rounded-full bg-taupe/40" />
              <span className="h-2.5 w-2.5 rounded-full bg-taupe/40" />
              <span className="h-2.5 w-2.5 rounded-full bg-taupe/40" />
            </div>
            <div className="relative aspect-[16/10] overflow-hidden rounded-xl bg-cream">
              <Image
                src="/plataforma/dieta.webp"
                alt="Tela do plano alimentar na plataforma do paciente"
                fill
                sizes="(min-width: 1024px) 55vw, 100vw"
                className="object-cover object-top"
              />
            </div>
          </div>
          {/* Celular */}
          <div className="absolute -bottom-2 right-3 w-[32%] max-w-[13rem] rounded-[2rem] border-[6px] border-graphite bg-graphite shadow-[0_24px_60px_rgba(47,42,39,0.35)] sm:-bottom-4 lg:-right-6">
            <div className="relative aspect-[390/844] overflow-hidden rounded-[1.6rem]">
              <Image
                src="/plataforma/membros.webp"
                alt="Área de membros no celular"
                fill
                sizes="13rem"
                className="object-cover object-top"
              />
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
