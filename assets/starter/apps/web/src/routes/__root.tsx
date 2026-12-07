// Root route: loads the visitor's demo identity first, so the sandbox cookie exists before any other request.
import type { QueryClient } from '@tanstack/react-query';
import { createRootRouteWithContext, Outlet } from '@tanstack/react-router';
import { DemoBar } from '@/components/demo-bar';
import { meQuery } from '@/lib/demo';

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  beforeLoad: ({ context }) => context.queryClient.ensureQueryData(meQuery),
  component: RootLayout,
  notFoundComponent: () => <p className="p-8 text-muted">هذه الصفحة غير موجودة.</p>,
});

function RootLayout() {
  return (
    <div className="min-h-dvh">
      <DemoBar />
      <Outlet />
    </div>
  );
}
