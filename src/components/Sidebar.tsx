'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { motion } from 'framer-motion'
import { 
  LayoutDashboard, 
  PackageSearch, 
  CreditCard, 
  Users,
  RotateCcw, 
  Settings,
  ShieldCheck,
  UserPlus
} from 'lucide-react'

const navItems = [
  { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { name: 'Master Inventory', href: '/inventory', icon: PackageSearch },
  { name: 'Billing (POS)', href: '/pos', icon: CreditCard },
  { name: 'Walk-in POS', href: '/walk-in', icon: UserPlus },
  { name: 'Customers', href: '/customers', icon: Users },
  { name: 'RMA & Returns', href: '/returns', icon: RotateCcw },
  { name: 'Settings', href: '/settings', icon: Settings },
]

export default function Sidebar() {
  const pathname = usePathname()

  return (
    <div className="w-64 bg-white border-r border-slate-200 h-screen flex flex-col flex-shrink-0 relative z-20">
      <div className="h-16 flex items-center px-6 border-b border-slate-100 mb-6">
        <ShieldCheck className="w-6 h-6 text-slate-900 mr-3" />
        <span className="font-bold text-lg tracking-tight text-slate-900">Secure Vault</span>
      </div>

      <nav className="flex-1 px-4 space-y-1.5 overflow-y-auto">
        {navItems.map((item) => {
          const isActive = pathname === item.href || pathname.startsWith(item.href + '/')
          const Icon = item.icon

          return (
            <Link key={item.name} href={item.href} className="block relative">
              {/* Background pill animation for active state */}
              {isActive && (
                <motion.div
                  layoutId="sidebar-active"
                  className="absolute inset-0 bg-slate-100 rounded-xl"
                  initial={false}
                  transition={{ type: "spring", stiffness: 400, damping: 30 }}
                />
              )}
              
              <motion.div 
                whileHover={{ x: 4 }}
                whileTap={{ scale: 0.98 }}
                className={`relative flex items-center px-4 py-3 rounded-xl transition-colors ${
                  isActive ? 'text-blue-700' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <Icon className={`w-5 h-5 mr-3 transition-transform ${isActive ? 'scale-110' : ''}`} />
                <span className={`text-sm font-medium ${isActive ? 'font-semibold' : ''}`}>
                  {item.name}
                </span>
              </motion.div>
            </Link>
          )
        })}
      </nav>


    </div>
  )
}
