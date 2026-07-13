'use client'

import { usePathname } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import { LogOut, User, Loader2 } from 'lucide-react'
import { useState } from 'react'

export default function Header({ userName, userRole }: { userName: string, userRole: string }) {
  const pathname = usePathname()
  const [loggingOut, setLoggingOut] = useState(false)

  // Derive title from pathname
  let pageTitle = 'Dashboard'
  if (pathname.includes('/inventory')) pageTitle = 'Master Inventory'
  if (pathname.includes('/billing')) pageTitle = 'Billing & POS'
  if (pathname.includes('/suppliers')) pageTitle = 'Suppliers'
  if (pathname.includes('/owner')) pageTitle = 'Staff Management'

  return (
    <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-8 shrink-0 sticky top-0 z-10 shadow-[0_4px_20px_rgb(0,0,0,0.02)]">
      <motion.div 
        initial={{ opacity: 0, x: -10 }}
        animate={{ opacity: 1, x: 0 }}
        className="flex items-center"
      >
        <h1 className="text-xl font-semibold text-slate-800 tracking-tight">{pageTitle}</h1>
      </motion.div>

      <div className="flex items-center space-x-6">
        <motion.div 
          initial={{ opacity: 0, y: -5 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center space-x-3 bg-slate-50 px-3 py-1.5 rounded-full border border-slate-100"
        >
          <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center text-blue-700">
            <User className="w-4 h-4" />
          </div>
          <div className="flex flex-col pr-2">
            <span className="text-sm font-semibold text-slate-800 leading-tight">{userName}</span>
            <span className="text-xs text-slate-500 font-medium capitalize">{userRole}</span>
          </div>
        </motion.div>

        <form action="/auth/signout" method="post" onSubmit={() => setLoggingOut(true)}>
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            disabled={loggingOut}
            className="flex items-center space-x-2 text-slate-500 hover:text-slate-800 transition-colors bg-white border border-slate-200 hover:bg-slate-50 px-4 py-2 rounded-xl text-sm font-medium shadow-sm"
          >
            <AnimatePresence mode="wait">
              {loggingOut ? (
                <motion.div
                  key="loading"
                  initial={{ opacity: 0, scale: 0.5 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.5 }}
                >
                  <Loader2 className="w-4 h-4 animate-spin" />
                </motion.div>
              ) : (
                <motion.div
                  key="icon"
                  initial={{ opacity: 0, scale: 0.5 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.5 }}
                >
                  <LogOut className="w-4 h-4" />
                </motion.div>
              )}
            </AnimatePresence>
            <span>{loggingOut ? 'Signing out...' : 'Sign out'}</span>
          </motion.button>
        </form>
      </div>
    </header>
  )
}
