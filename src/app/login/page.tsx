'use client'

import { login } from './actions'
import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useRouter } from 'next/navigation'
import { ShieldCheck, Loader2 } from 'lucide-react'

export default function LoginPage() {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [isExiting, setIsExiting] = useState(false)
  const [shakeKey, setShakeKey] = useState(0)
  
  // Controlled inputs for floating labels
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [focusedInput, setFocusedInput] = useState<'email' | 'password' | null>(null)

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const formData = new FormData(e.currentTarget)
    setLoading(true)
    setError(null)
    const result = await login(formData)
    
    if (result?.error) {
      setError(result.error)
      setShakeKey(prev => prev + 1)
      setLoading(false)
    } else if (result?.success) {
      setIsExiting(true)
      // Allow exit animation to play before routing
      setTimeout(() => {
        router.push('/dashboard')
      }, 600)
    }
  }

  return (
    <AnimatePresence>
      {!isExiting && (
        <motion.div 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="flex min-h-screen items-center justify-center bg-[#F9FAFB] px-4 font-sans"
        >
          <motion.div
            key={shakeKey}
            initial={{ y: 30, opacity: 0 }}
            animate={
              shakeKey > 0
                ? {
                    x: [-8, 8, -8, 8, 0],
                    y: 0,
                    opacity: 1,
                  }
                : { y: 0, opacity: 1 }
            }
            transition={{
              x: { duration: 0.4, ease: "easeInOut" },
              y: { duration: 0.6, ease: [0.22, 1, 0.36, 1] },
              opacity: { duration: 0.6 }
            }}
            className="w-full max-w-md bg-white p-10 rounded-3xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-slate-100"
          >
            <div className="flex flex-col items-center mb-8">
              <motion.div 
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ delay: 0.2, duration: 0.5 }}
                className="w-14 h-14 bg-slate-900 rounded-2xl flex items-center justify-center mb-5 shadow-sm"
              >
                <ShieldCheck className="w-7 h-7 text-white" />
              </motion.div>
              <motion.h2 
                initial={{ y: 10, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.3, duration: 0.5 }}
                className="text-2xl font-semibold text-slate-900 tracking-tight"
              >
                Secure Shop Vault
              </motion.h2>
              <motion.p 
                initial={{ y: 10, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.4, duration: 0.5 }}
                className="mt-2 text-sm text-slate-500"
              >
                Enter your credentials to access the terminal
              </motion.p>
            </div>
            
            <form className="space-y-6" onSubmit={onSubmit}>
              <AnimatePresence>
                {error && (
                  <motion.div 
                    initial={{ opacity: 0, height: 0, y: -10 }}
                    animate={{ opacity: 1, height: 'auto', y: 0 }}
                    exit={{ opacity: 0, height: 0, y: -10 }}
                    className="bg-red-50 text-red-600 p-3.5 rounded-xl text-sm text-center font-medium border border-red-100 overflow-hidden"
                  >
                    {error}
                  </motion.div>
                )}
              </AnimatePresence>
              
              <div className="space-y-5">
                {/* Email Input */}
                <motion.div 
                  initial={{ y: 10, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ delay: 0.5, duration: 0.5 }}
                  className="relative"
                >
                  <label 
                    htmlFor="email-address" 
                    className={`absolute left-4 transition-all duration-200 pointer-events-none ${
                      focusedInput === 'email' || email.length > 0
                        ? 'text-xs top-2 text-slate-500'
                        : 'text-base top-3.5 text-slate-400'
                    }`}
                  >
                    Email Address
                  </label>
                  <input
                    id="email-address"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    onFocus={() => setFocusedInput('email')}
                    onBlur={() => setFocusedInput(null)}
                    className="appearance-none rounded-2xl block w-full px-4 pt-6 pb-2 border border-slate-200 text-slate-900 bg-slate-50/50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent focus:bg-white sm:text-sm transition-all duration-200"
                  />
                </motion.div>

                {/* Password Input */}
                <motion.div 
                  initial={{ y: 10, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ delay: 0.6, duration: 0.5 }}
                  className="relative"
                >
                  <label 
                    htmlFor="password" 
                    className={`absolute left-4 transition-all duration-200 pointer-events-none ${
                      focusedInput === 'password' || password.length > 0
                        ? 'text-xs top-2 text-slate-500'
                        : 'text-base top-3.5 text-slate-400'
                    }`}
                  >
                    Password
                  </label>
                  <input
                    id="password"
                    name="password"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onFocus={() => setFocusedInput('password')}
                    onBlur={() => setFocusedInput(null)}
                    className="appearance-none rounded-2xl block w-full px-4 pt-6 pb-2 border border-slate-200 text-slate-900 bg-slate-50/50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent focus:bg-white sm:text-sm transition-all duration-200"
                  />
                </motion.div>
              </div>

              <motion.div
                initial={{ y: 10, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.7, duration: 0.5 }}
              >
                <motion.button
                  type="submit"
                  disabled={loading}
                  whileHover={{ scale: 1.01, boxShadow: "0px 0px 15px rgba(15, 23, 42, 0.3)" }}
                  whileTap={{ scale: 0.97 }}
                  transition={{ type: "spring", stiffness: 400, damping: 15 }}
                  className="group relative overflow-hidden w-full flex justify-center items-center py-3.5 px-4 border border-transparent text-sm font-semibold rounded-2xl text-white bg-slate-900 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-slate-900 disabled:opacity-70 disabled:cursor-not-allowed shadow-[0_4px_14px_0_rgba(15,23,42,0.39)] transition-all"
                >
                  <AnimatePresence mode="wait">
                    {loading ? (
                      <motion.div
                        key="loading"
                        initial={{ opacity: 0, scale: 0.5 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.5 }}
                        className="flex items-center space-x-2"
                      >
                        <Loader2 className="w-5 h-5 animate-spin" />
                        <span>Authenticating...</span>
                      </motion.div>
                    ) : (
                      <motion.span
                        key="default"
                        initial={{ opacity: 0, y: 5 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -5 }}
                      >
                        Secure Sign In
                      </motion.span>
                    )}
                  </AnimatePresence>
                </motion.button>
              </motion.div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
