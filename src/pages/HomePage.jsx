import {
  Calendar,
  CheckCircle2,
  Clock,
  Mail,
  MapPin,
  Phone,
  QrCode,
  ShieldCheck,
  Sparkles,
  Ticket,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardDescription, CardTitle } from '@/components/ui/Card';
import { Container } from '@/components/ui/Container';
import { EVENT_INFO } from '@/utils/eventConfig';

/**
 * Public mobile-first New Year Event landing page.
 */
export function HomePage() {
  return (
    <>
      {/* Hero Section (#030302) */}
      <section className="border-b border-[#434240] bg-[#030302] py-14 sm:py-20 lg:py-24">
        <Container>
          <div className="mx-auto max-w-3xl text-center">
            <Badge tone="gold">
              <Sparkles className="h-3.5 w-3.5" />
              {EVENT_INFO.capacity}
            </Badge>

            <h1 className="mt-5 text-3xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-6xl">
              {EVENT_INFO.eventName}
            </h1>

            <p className="mt-2 text-sm font-medium tracking-wider text-[#D4AF37] uppercase sm:text-base">
              {EVENT_INFO.subtitle}
            </p>

            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-[#A6A6A6] sm:text-lg">
              {EVENT_INFO.description}
            </p>

            {/* Key Event Details Strip */}
            <div className="mt-8 grid grid-cols-1 gap-3 text-left sm:grid-cols-3">
              <div className="rounded-2xl border border-[#434240] bg-[#202020] p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#D4AF37] uppercase">
                  <Calendar className="h-4 w-4" />
                  Event Date
                </div>
                <p className="mt-1.5 text-sm font-semibold text-white">
                  {EVENT_INFO.date}
                </p>
              </div>

              <div className="rounded-2xl border border-[#434240] bg-[#202020] p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#D4AF37] uppercase">
                  <Clock className="h-4 w-4" />
                  Celebration Hours
                </div>
                <p className="mt-1.5 text-sm font-semibold text-white">
                  {EVENT_INFO.time}
                </p>
              </div>

              <div className="rounded-2xl border border-[#434240] bg-[#202020] p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#D4AF37] uppercase">
                  <MapPin className="h-4 w-4" />
                  Venue
                </div>
                <p className="mt-1.5 text-sm font-semibold text-white">
                  {EVENT_INFO.venueName}
                </p>
              </div>
            </div>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
              <Button href="#passes" variant="primary" size="lg" className="w-full sm:w-auto">
                <Ticket className="h-4 w-4" />
                View Ticket Information
              </Button>
              <Button to="/login" variant="secondary" size="lg" className="w-full sm:w-auto">
                <QrCode className="h-4 w-4 text-[#D4AF37]" />
                Staff &amp; Gate Scanner
              </Button>
            </div>
          </div>
        </Container>
      </section>

      {/* Event Highlights */}
      <section id="highlights" className="py-14 sm:py-20">
        <Container>
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-wider text-[#D4AF37] uppercase">
              Evening Experience
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Event Highlights
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#A6A6A6] sm:text-base">
              Designed for an effortless celebration from gate arrival through the midnight countdown.
            </p>
          </div>

          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            {EVENT_INFO.highlights.map((item) => (
              <Card key={item.id}>
                <CardTitle>{item.title}</CardTitle>
                <CardDescription>{item.description}</CardDescription>
              </Card>
            ))}
          </div>
        </Container>
      </section>

      {/* Ticket Information (No online payment gateway) */}
      <section id="passes" className="border-y border-[#434240] bg-[#030302]/60 py-14 sm:py-20">
        <Container>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-wider text-[#D4AF37] uppercase">
                Entry Categories
              </p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">
                Official Ticket Passes
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#A6A6A6] sm:text-base">
                Passes are issued directly by authorized organizers. Online checkout is disabled;
                every pass includes a unique single-use QR code.
              </p>
            </div>
            <Badge tone="neutral" className="self-start sm:self-auto">
              <ShieldCheck className="h-3.5 w-3.5 text-[#D4AF37]" />
              One-Time QR Entry
            </Badge>
          </div>

          <div className="mt-8 grid gap-4 lg:grid-cols-3">
            {EVENT_INFO.ticketCategories.map((tier) => (
              <Card key={tier.code} className="flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold tracking-wider text-[#D4AF37] uppercase">
                      {tier.allocation}
                    </span>
                    <span className="rounded-md border border-[#434240] bg-[#0C1015] px-2 py-0.5 text-xs text-[#A6A6A6]">
                      {tier.code}
                    </span>
                  </div>
                  <CardTitle className="mt-3">{tier.name}</CardTitle>
                  <CardDescription>{tier.description}</CardDescription>

                  <ul className="mt-5 space-y-2.5 border-t border-[#434240] pt-4">
                    {tier.perks.map((perk) => (
                      <li
                        key={perk}
                        className="flex items-start gap-2.5 text-sm text-[#A6A6A6]"
                      >
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#D4AF37]" />
                        <span>{perk}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-6">
                  <Button href="#contact" variant="primary" className="w-full">
                    Request Pass at Box Office
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        </Container>
      </section>

      {/* Entry Rules & Contact */}
      <section id="guidelines" className="py-14 sm:py-20">
        <Container>
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <p className="text-xs font-semibold tracking-wider text-[#D4AF37] uppercase">
                Gate Policy
              </p>
              <CardTitle className="mt-2 text-xl sm:text-2xl">
                Entry Guidelines
              </CardTitle>
              <ul className="mt-5 space-y-3">
                {EVENT_INFO.entryRules.map((rule) => (
                  <li
                    key={rule}
                    className="flex items-start gap-3 text-sm leading-relaxed text-[#A6A6A6]"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#D4AF37]" />
                    <span>{rule}</span>
                  </li>
                ))}
              </ul>
            </Card>

            <Card id="contact">
              <p className="text-xs font-semibold tracking-wider text-[#D4AF37] uppercase">
                Organizer Desk
              </p>
              <CardTitle className="mt-2 text-xl sm:text-2xl">
                Contact &amp; Venue Information
              </CardTitle>
              <CardDescription>
                Reach out to the hospitality desk for group allocations, pass verification, or
                accessibility assistance.
              </CardDescription>

              <div className="mt-6 space-y-4">
                <div className="flex items-start gap-3 text-sm">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#D4AF37]" />
                  <div>
                    <p className="font-medium text-white">{EVENT_INFO.venueName}</p>
                    <p className="text-[#A6A6A6]">
                      {EVENT_INFO.venueAddress}, {EVENT_INFO.city}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 text-sm">
                  <Mail className="h-4 w-4 shrink-0 text-[#D4AF37]" />
                  <a
                    href={`mailto:${EVENT_INFO.contact.email}`}
                    className="text-[#A6A6A6] hover:text-white"
                  >
                    {EVENT_INFO.contact.email}
                  </a>
                </div>

                <div className="flex items-center gap-3 text-sm">
                  <Phone className="h-4 w-4 shrink-0 text-[#D4AF37]" />
                  <a
                    href={`tel:${EVENT_INFO.contact.phone}`}
                    className="text-[#A6A6A6] hover:text-white"
                  >
                    {EVENT_INFO.contact.phone}
                  </a>
                </div>

                <div className="rounded-xl border border-[#434240] bg-[#0C1015] p-3.5 text-xs text-[#A6A6A6]">
                  <span className="font-semibold text-white">Desk Hours:</span>{' '}
                  {EVENT_INFO.contact.deskHours}
                  <br />
                  {EVENT_INFO.contact.gateNote}
                </div>
              </div>
            </Card>
          </div>
        </Container>
      </section>
    </>
  );
}
