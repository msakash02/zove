import { useCallback, useLayoutEffect, useRef } from 'react';
import { MotionConfig, animate, motion, useMotionValue } from 'framer-motion';
import { NavLink, useLocation } from 'react-router-dom';
import { History, ListChecks, LogOut, QrCode, TicketPlus } from 'lucide-react';
import logoUrl from '@/assets/logo.svg';
import { useAuth } from '@/hooks/useAuth';

const ADMIN_DOCK_ITEMS = [
  { to: '/admin', label: 'Passes', icon: TicketPlus, exact: true },
  { to: '/admin/tickets', label: 'Tickets', icon: ListChecks, exact: false },
  { to: '/scanner', label: 'Scan', icon: QrCode, exact: false },
  { to: '/admin/scans', label: 'History', icon: History, exact: false },
];

const CIRCLE_SIZE = 44;

/**
 * Mobile-first pastel bento shell:
 * - Header & bottom dock remain mounted when /scanner sheet slides up above them.
 * - Sleek h-14 pill dock with outside-top white circle flowing smoothly via MotionValue.
 */
export function MainLayout({ children }) {
  const { isAuthenticated, isAdmin, staff, signOut } = useAuth();
  const location = useLocation();
  const dockRef = useRef(null);
  const tabRefs = useRef([]);
  const hasMeasuredRef = useRef(false);
  const circleX = useMotionValue(0);

  const activeIndex = Math.max(
    0,
    ADMIN_DOCK_ITEMS.findIndex((item) =>
      item.exact ? location.pathname === item.to : location.pathname.startsWith(item.to)
    )
  );

  const updateCirclePosition = useCallback(
    (immediate = false) => {
      const dockEl = dockRef.current;
      const tabEl = tabRefs.current[activeIndex];
      if (!dockEl || !tabEl) return;

      const dockRect = dockEl.getBoundingClientRect();
      const tabRect = tabEl.getBoundingClientRect();
      const targetX = tabRect.left - dockRect.left + tabRect.width / 2 - CIRCLE_SIZE / 2;

      if (immediate || !hasMeasuredRef.current) {
        circleX.set(targetX);
        hasMeasuredRef.current = true;
      } else {
        animate(circleX, targetX, {
          type: 'spring',
          stiffness: 175,
          damping: 22,
          mass: 0.9,
        });
      }
    },
    [activeIndex, circleX]
  );

  useLayoutEffect(() => {
    if (!isAuthenticated || !isAdmin) {
      hasMeasuredRef.current = false;
      return undefined;
    }

    updateCirclePosition(false);

    const handleResize = () => updateCirclePosition(true);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [isAuthenticated, isAdmin, updateCirclePosition]);

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-[#EAE6DA] text-[#111315]">
        <main className="mx-auto min-h-screen w-full max-w-[460px] bg-[#F7F5EE]">
          {children}
        </main>
      </div>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#EAE6DA] text-[#111315]">
        <div className="mx-auto flex min-h-screen w-full max-w-[460px] flex-col bg-[#F7F5EE] shadow-sm">
          {/* Top Greeting Header */}
          <header className="sticky top-0 z-30 bg-[#F7F5EE]/95 px-4 pt-4 pb-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full border border-[#E2DFD3] bg-[#F6DC74]">
                  <img src={logoUrl} alt="ECLIPSE 2027" className="h-6 w-6 rounded-full" />
                </div>
                <div className="leading-tight">
                  <p className="text-sm font-bold text-[#111315]">
                    Hello, {staff?.full_name || 'Staff'}!
                  </p>
                  <p className="text-[11px] font-medium text-[#5E5D58]">
                    {isAdmin
                      ? 'ECLIPSE 2027 • Admin'
                      : `ECLIPSE 2027 • ${staff?.gate_id || 'GATE-A'}`}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={signOut}
                aria-label="Sign out"
                title="Sign out"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#E2DFD3] bg-white text-[#5E5D58] transition-colors hover:text-[#111315]"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </header>

          <main className={`flex-1 px-4 ${isAdmin ? 'pb-24' : 'pb-8'}`}>{children}</main>

          {/* Compact 56px Floating Pill Dock with Flowing Outside-Top White Circle */}
          {isAdmin ? (
            <nav
              aria-label="App Navigation"
              className="fixed inset-x-0 bottom-4 z-30 mx-auto w-[calc(100%-2rem)] max-w-[428px] pb-[env(safe-area-inset-bottom)]"
            >
              <div
                ref={dockRef}
                className="relative h-14 rounded-full bg-[#111315] px-2 shadow-xl"
              >
                <motion.div
                  style={{ x: circleX }}
                  className="pointer-events-none absolute -top-[14px] left-0 h-11 w-11 rounded-full border-[3px] border-[#F7F5EE] bg-white shadow-md"
                />

                <div className="relative z-10 grid h-full grid-cols-4">
                  {ADMIN_DOCK_ITEMS.map((item, idx) => {
                    const Icon = item.icon;
                    const isActive = idx === activeIndex;

                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        end={item.exact}
                        ref={(el) => {
                          tabRefs.current[idx] = el;
                        }}
                        aria-label={item.label}
                        className="flex h-full flex-col items-center justify-end pb-1.5"
                      >
                        <motion.span
                          initial={false}
                          animate={{ y: isActive ? -16 : 0 }}
                          transition={{
                            type: 'spring',
                            stiffness: 210,
                            damping: 22,
                          }}
                          className={`mb-1 flex h-6 w-6 items-center justify-center transition-colors duration-200 ${
                            isActive ? 'text-[#111315]' : 'text-[#9CA3AF]'
                          }`}
                        >
                          <Icon className="h-[19px] w-[19px]" />
                        </motion.span>

                        <span
                          className={`text-[10px] leading-none font-semibold transition-colors duration-200 ${
                            isActive ? 'text-white' : 'text-[#9CA3AF]'
                          }`}
                        >
                          {item.label}
                        </span>
                      </NavLink>
                    );
                  })}
                </div>
              </div>
            </nav>
          ) : null}
        </div>
      </div>
    </MotionConfig>
  );
}
