import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  History,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  QrCode,
  Shield,
  TicketPlus,
  X,
} from 'lucide-react';
import logoUrl from '@/assets/logo.svg';
import { Button } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { useAuth } from '@/hooks/useAuth';
import { EVENT_INFO } from '@/utils/eventConfig';

const NAV_LINKS = [
  { label: 'Highlights', href: '/#highlights' },
  { label: 'Passes', href: '/#passes' },
  { label: 'Entry Rules', href: '/#guidelines' },
  { label: 'Contact', href: '/#contact' },
];

/**
 * Mobile-first site shell with role-aware staff navigation.
 */
export function MainLayout({ children }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const { isAuthenticated, isAdmin, signOut } = useAuth();

  const closeMenu = () => setMenuOpen(false);

  const handleSignOut = async () => {
    closeMenu();
    await signOut();
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#0C1015] text-white">
      <header className="sticky top-0 z-40 border-b border-[#434240] bg-[#0C1015]/95">
        <Container className="flex h-16 items-center justify-between gap-3">
          <Link
            to="/"
            onClick={closeMenu}
            className="flex items-center gap-2.5 text-base font-bold tracking-tight text-white sm:text-lg"
          >
            <img src={logoUrl} alt="Zova NYE emblem" className="h-9 w-9 rounded-lg" />
            <span>{EVENT_INFO.brandName}</span>
          </Link>

          <nav aria-label="Primary" className="hidden items-center gap-6 lg:flex">
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="text-sm font-medium text-[#A6A6A6] transition-colors hover:text-white"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="hidden items-center gap-2 md:flex">
            {isAuthenticated ? (
              <>
                {isAdmin ? (
                  <>
                    <Button to="/admin" variant="secondary" size="sm">
                      <LayoutDashboard className="h-4 w-4 text-[#D4AF37]" />
                      Dashboard
                    </Button>
                    <Button to="/admin/generate" variant="secondary" size="sm">
                      <TicketPlus className="h-4 w-4 text-[#D4AF37]" />
                      Generate
                    </Button>
                    <Button to="/admin/tickets" variant="secondary" size="sm">
                      <ListChecks className="h-4 w-4 text-[#D4AF37]" />
                      Tickets
                    </Button>
                    <Button to="/admin/scans" variant="secondary" size="sm">
                      <History className="h-4 w-4 text-[#D4AF37]" />
                      Scans
                    </Button>
                  </>
                ) : null}
                <Button to="/scanner" variant="secondary" size="sm">
                  <QrCode className="h-4 w-4 text-[#D4AF37]" />
                  Scanner
                </Button>
                <Button type="button" variant="ghost" size="sm" onClick={handleSignOut}>
                  <LogOut className="h-4 w-4" />
                  Sign Out
                </Button>
              </>
            ) : (
              <Button to="/login" variant="secondary" size="sm">
                <Shield className="h-4 w-4 text-[#D4AF37]" />
                Staff Login
              </Button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-label="Toggle navigation menu"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#434240] bg-[#202020] text-white md:hidden"
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </Container>

        {menuOpen ? (
          <div className="border-t border-[#434240] bg-[#0C1015] md:hidden">
            <Container className="flex flex-col gap-2 py-4">
              {NAV_LINKS.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={closeMenu}
                  className="flex min-h-11 items-center rounded-xl px-3 text-sm font-medium text-[#A6A6A6] hover:bg-[#202020] hover:text-white"
                >
                  {item.label}
                </a>
              ))}

              {isAuthenticated ? (
                <div className="mt-2 flex flex-col gap-2 border-t border-[#434240] pt-3">
                  {isAdmin ? (
                    <>
                      <Button to="/admin" variant="primary" onClick={closeMenu} className="w-full">
                        <LayoutDashboard className="h-4 w-4" />
                        Admin Dashboard
                      </Button>
                      <Button
                        to="/admin/generate"
                        variant="secondary"
                        onClick={closeMenu}
                        className="w-full"
                      >
                        <TicketPlus className="h-4 w-4 text-[#D4AF37]" />
                        Generate &amp; PDF
                      </Button>
                      <Button
                        to="/admin/tickets"
                        variant="secondary"
                        onClick={closeMenu}
                        className="w-full"
                      >
                        <ListChecks className="h-4 w-4 text-[#D4AF37]" />
                        Manage Tickets
                      </Button>
                      <Button
                        to="/admin/scans"
                        variant="secondary"
                        onClick={closeMenu}
                        className="w-full"
                      >
                        <History className="h-4 w-4 text-[#D4AF37]" />
                        Scan History
                      </Button>
                    </>
                  ) : null}
                  <Button to="/scanner" variant="secondary" onClick={closeMenu} className="w-full">
                    <QrCode className="h-4 w-4 text-[#D4AF37]" />
                    Gate Scanner
                  </Button>
                  <Button type="button" variant="outline" onClick={handleSignOut} className="w-full">
                    <LogOut className="h-4 w-4" />
                    Sign Out
                  </Button>
                </div>
              ) : (
                <Button
                  to="/login"
                  variant="primary"
                  onClick={closeMenu}
                  className="mt-2 w-full"
                >
                  <Shield className="h-4 w-4" />
                  Staff Login
                </Button>
              )}
            </Container>
          </div>
        ) : null}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-[#434240] bg-[#030302]">
        <Container className="py-10">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-white">
                {EVENT_INFO.eventName}
              </p>
              <p className="mt-1 text-xs text-[#A6A6A6]">
                {EVENT_INFO.date} &bull; {EVENT_INFO.venueName}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-5 text-xs text-[#A6A6A6]">
              <a href="/#passes" className="hover:text-white">
                Ticket Info
              </a>
              <a href="/#contact" className="hover:text-white">
                Contact
              </a>
              <Link to="/login" className="hover:text-white">
                Staff Login
              </Link>
              <Link to="/staff" className="hover:text-white">
                Connection Check
              </Link>
            </div>
          </div>

          <div className="mt-6 border-t border-[#434240] pt-5 text-xs text-[#A6A6A6]">
            &copy; 2026 {EVENT_INFO.brandName}. QR-Verified Event Entry System.
          </div>
        </Container>
      </footer>
    </div>
  );
}
