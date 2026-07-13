export default function Home() {
  // Middleware handles redirection to /login or /dashboard
  // This page will only briefly render if at all.
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900">
      <div className="animate-pulse text-gray-500">Loading...</div>
    </div>
  )
}
