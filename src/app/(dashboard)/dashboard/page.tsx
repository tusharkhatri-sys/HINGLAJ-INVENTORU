'use client'

import { useState, useEffect } from 'react'
import { motion, AnimatePresence, Variants } from 'framer-motion'
import { TrendingUp, AlertCircle, ShoppingCart, RefreshCw, Package } from 'lucide-react'
import { createClient } from '@/utils/supabase/client'

// --- Formatting Helpers ---
const formatINR = (amount: number) => {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  }).format(amount)
}

const getISTDateString = (date: Date) => {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(date)
}

// --- Animation Variants ---
const containerVariants: Variants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.1 }
  }
}

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 20 },
  show: { opacity: 1, y: 0, transition: { type: "tween", duration: 0.3 } }
}

// --- Skeleton Component ---
const CardSkeleton = () => (
  <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-[0_8px_30px_rgb(0,0,0,0.03)] relative overflow-hidden animate-pulse">
    <div className="flex items-center space-x-3 mb-4">
      <div className="w-10 h-10 bg-slate-200 rounded-xl" />
      <div className="h-4 bg-slate-200 rounded w-24" />
    </div>
    <div className="h-8 bg-slate-200 rounded w-32 mb-3" />
    <div className="h-3 bg-slate-200 rounded w-48" />
  </div>
)

export default function DashboardPage() {
  const supabase = createClient()
  
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  
  const [totalStockValue, setTotalStockValue] = useState(0)
  const [lowStockItems, setLowStockItems] = useState(0)
  const [todaysSalesValue, setTodaysSalesValue] = useState(0)
  const [activeBatches, setActiveBatches] = useState(0)

  useEffect(() => {
    let isMounted = true

    const fetchDashboardData = async () => {
      try {
        setLoading(true)
        setError(null)

        // 1. Fetch Batches
        const { data: batches, error: batchesError } = await supabase
          .from('batches')
          .select('product_id, current_quantity, bought_at')

        if (batchesError) throw batchesError

        // 2. Fetch Products (for threshold)
        const { data: products, error: productsError } = await supabase
          .from('products')
          .select('id, alert_threshold')

        if (productsError) throw productsError

        // 3. Fetch Sales
        const { data: sales, error: salesError } = await supabase
          .from('sales')
          .select('total_amount, created_at')

        if (salesError) throw salesError

        if (!isMounted) return

        // --- Calculate KPIs ---
        
        let stockValue = 0
        let activeBatchesCount = 0
        const stockByProduct: Record<string, number> = {}

        if (batches) {
          batches.forEach(batch => {
            const qty = Number(batch.current_quantity) || 0
            if (qty > 0) {
              activeBatchesCount++
              stockValue += qty * (Number(batch.bought_at) || 0)
            }
            if (batch.product_id) {
              stockByProduct[batch.product_id] = (stockByProduct[batch.product_id] || 0) + qty
            }
          })
        }

        let lowStockCount = 0
        if (products) {
          products.forEach(prod => {
            const currentStock = stockByProduct[prod.id] || 0
            const threshold = Number(prod.alert_threshold) || 5
            if (currentStock < threshold) {
              lowStockCount++
            }
          })
        }

        let todaySalesSum = 0
        if (sales) {
          const todayIST = getISTDateString(new Date())
          sales.forEach(sale => {
            if (sale.created_at) {
              const saleDateIST = getISTDateString(new Date(sale.created_at))
              if (saleDateIST === todayIST) {
                todaySalesSum += Number(sale.total_amount) || 0
              }
            }
          })
        }

        setTotalStockValue(stockValue)
        setActiveBatches(activeBatchesCount)
        setLowStockItems(lowStockCount)
        setTodaysSalesValue(todaySalesSum)

      } catch (err: any) {
        // error swallowed for production
        if (isMounted) setError(err?.message || "Failed to load dashboard statistics.")
      } finally {
        if (isMounted) setLoading(false)
      }
    }

    fetchDashboardData()
    return () => { isMounted = false }
  }, [supabase])

  return (
    <div className="p-8 max-w-7xl mx-auto font-sans">
      
      {/* Welcome Section */}
      <motion.div 
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="mb-10 flex flex-col sm:flex-row sm:items-center sm:justify-between"
      >
        <div>
          <h2 className="text-3xl font-bold text-slate-900 tracking-tight">Overview</h2>
          <p className="text-slate-500 mt-1">Monitor your store&apos;s inventory and daily performance.</p>
        </div>
      </motion.div>

      {/* ERROR MESSAGE */}
      <AnimatePresence>
        {error && (
          <motion.div 
            initial={{ opacity: 0, height: 0 }} 
            animate={{ opacity: 1, height: 'auto' }} 
            exit={{ opacity: 0, height: 0 }}
            className="mb-6 bg-red-50 border border-red-200 text-red-700 px-6 py-4 rounded-xl flex items-center shadow-sm"
          >
            <AlertCircle className="w-5 h-5 mr-3 shrink-0" />
            <span className="font-medium text-sm">{error}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* KPI Cards */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-10">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : (
        <motion.div 
          variants={containerVariants}
          initial="hidden"
          animate="show"
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-10"
        >
          {/* Card 1 */}
          <motion.div variants={itemVariants} className="bg-white p-6 rounded-3xl border border-slate-100 shadow-[0_8px_30px_rgb(0,0,0,0.03)] relative overflow-hidden group">
            <div className="absolute -right-6 -top-6 w-24 h-24 bg-blue-50 rounded-full transition-transform group-hover:scale-110" />
            <div className="relative">
              <div className="flex items-center space-x-3 mb-4">
                <div className="p-2.5 bg-blue-100 text-blue-700 rounded-xl">
                  <TrendingUp className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-medium text-slate-500">Total Stock Value</h3>
              </div>
              <div className="text-3xl text-slate-900 tracking-tight font-bold">
                {formatINR(totalStockValue)}
              </div>
              <p className="text-xs font-medium text-emerald-600 mt-2 flex items-center">
                Based on purchase cost
              </p>
            </div>
          </motion.div>

          {/* Card 2 */}
          <motion.div variants={itemVariants} className="bg-white p-6 rounded-3xl border border-slate-100 shadow-[0_8px_30px_rgb(0,0,0,0.03)] relative overflow-hidden group">
            <div className="absolute -right-6 -top-6 w-24 h-24 bg-amber-50 rounded-full transition-transform group-hover:scale-110" />
            <div className="relative">
              <div className="flex items-center space-x-3 mb-4">
                <div className="p-2.5 bg-amber-100 text-amber-700 rounded-xl">
                  <AlertCircle className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-medium text-slate-500">Low Stock Items</h3>
              </div>
              <div className="text-3xl text-slate-900 tracking-tight font-bold">
                {lowStockItems}
              </div>
              <p className="text-xs font-medium text-amber-600 mt-2">
                Below alert threshold
              </p>
            </div>
          </motion.div>

          {/* Card 3 */}
          <motion.div variants={itemVariants} className="bg-white p-6 rounded-3xl border border-slate-100 shadow-[0_8px_30px_rgb(0,0,0,0.03)] relative overflow-hidden group">
            <div className="absolute -right-6 -top-6 w-24 h-24 bg-emerald-50 rounded-full transition-transform group-hover:scale-110" />
            <div className="relative">
              <div className="flex items-center space-x-3 mb-4">
                <div className="p-2.5 bg-emerald-100 text-emerald-700 rounded-xl">
                  <ShoppingCart className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-medium text-slate-500">Today&apos;s Sales</h3>
              </div>
              <div className="text-3xl text-slate-900 tracking-tight font-bold">
                {formatINR(todaysSalesValue)}
              </div>
              <p className="text-xs font-medium text-emerald-600 mt-2">
                Generated in IST today
              </p>
            </div>
          </motion.div>

          {/* Card 4 */}
          <motion.div variants={itemVariants} className="bg-white p-6 rounded-3xl border border-slate-100 shadow-[0_8px_30px_rgb(0,0,0,0.03)] relative overflow-hidden group">
            <div className="absolute -right-6 -top-6 w-24 h-24 bg-purple-50 rounded-full transition-transform group-hover:scale-110" />
            <div className="relative">
              <div className="flex items-center space-x-3 mb-4">
                <div className="p-2.5 bg-purple-100 text-purple-700 rounded-xl">
                  <RefreshCw className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-medium text-slate-500">Active Batches</h3>
              </div>
              <div className="text-3xl text-slate-900 tracking-tight font-bold">
                {activeBatches}
              </div>
              <p className="text-xs font-medium text-slate-500 mt-2">
                Batches with available qty
              </p>
            </div>
          </motion.div>
        </motion.div>
      )}

      {/* Chart Placeholder */}
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2, duration: 0.4 }}
        className="bg-white rounded-3xl border border-slate-100 shadow-[0_8px_30px_rgb(0,0,0,0.03)] p-8 h-96 flex flex-col"
      >
        <div className="flex items-center justify-between mb-8">
          <h3 className="text-lg font-semibold text-slate-900">Sales Trend</h3>
          <select className="bg-slate-50 border border-slate-200 text-slate-700 text-sm rounded-lg focus:ring-blue-500 focus:border-blue-500 block p-2 outline-none">
            <option>Last 7 Days</option>
            <option>This Month</option>
            <option>This Year</option>
          </select>
        </div>
        
        <div className="flex-1 flex flex-col items-center justify-center border-2 border-dashed border-slate-100 rounded-2xl bg-slate-50/50">
          <Package className="w-10 h-10 text-slate-300 mb-3" />
          <p className="text-slate-400 font-medium text-sm">Chart Data Visualization</p>
          <p className="text-slate-400 text-xs mt-1">To be implemented in future phase</p>
        </div>
      </motion.div>
      
    </div>
  )
}
